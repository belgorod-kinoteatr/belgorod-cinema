import os
import logging
import aiohttp

from aiogram import Bot, Dispatcher, types
from aiogram.filters import Command
from aiogram.types import InlineKeyboardMarkup, InlineKeyboardButton, FSInputFile
from aiogram import F

logging.basicConfig(level=logging.INFO)

BOT_TOKEN = os.getenv("BOT_TOKEN", "")
ADMIN_CHAT_ID = int(os.getenv("ADMIN_CHAT_ID", "0"))  # ID чата владельца кинотеатра
BACKEND_URL = os.getenv("BACKEND_URL", "https://cinema-bilhorod-api.onrender.com")

CARD_NUMBER = "4441 1111 4596 3314"

if not BOT_TOKEN:
    raise RuntimeError("BOT_TOKEN не задан. Установите змінну оточення BOT_TOKEN.")

bot = Bot(token=BOT_TOKEN)
dp = Dispatcher()

# --- helpers ---

async def get_order(order_id: str):
    async with aiohttp.ClientSession() as session:
        async with session.get(f"{BACKEND_URL}/api/order/{order_id}") as r:
            if r.status == 200:
                return await r.json()
    return None

async def patch_status(order_id: str, status: str, admin_chat_id: int = None):
    payload = {"status": status}
    if admin_chat_id:
        payload["adminChatId"] = admin_chat_id
    async with aiohttp.ClientSession() as session:
        async with session.patch(f"{BACKEND_URL}/api/order/{order_id}/status", json=payload) as r:
            return r.status == 200

async def save_receipt(order_id: str, file_id: str, admin_chat_id: int = None):
    payload = {"fileId": file_id}
    if admin_chat_id:
        payload["adminChatId"] = admin_chat_id
    async with aiohttp.ClientSession() as session:
        async with session.post(f"{BACKEND_URL}/api/order/{order_id}/receipt", json=payload) as r:
            return r.status == 200

# --- handlers ---

@dp.message(Command("start"))
async def cmd_start(message: types.Message):
    args = message.text.split(" ")
    if len(args) > 1 and args[1].startswith("order_"):
        order_id = args[1][6:]
        order = await get_order(order_id)
        if not order:
            await message.answer("Заказ не найден. Обратитесь в кинотеатр.")
            return

        text = (
            f"🎬 <b>Кинотеатр «Белгород»</b>\n\n"
            f"<b>Заказ:</b> #{order_id}\n"
            f"<b>Фильм:</b> {order['movie']}\n"
            f"<b>Сеанс:</b> {order['time']}\n"
            f"<b>Места:</b> {order['seats']}\n"
            f"<b>Сумма к оплате:</b> {order['total']} руб.\n"
            f"<b>Имя:</b> {order.get('name', '')}\n"
            f"<b>Телефон:</b> {order.get('phone', '')}\n\n"
            f"💳 <b>Реквизиты для оплаты:</b>\n"
            f"<code>{CARD_NUMBER}</code>\n\n"
            f"После перевода на эту карту пришлите, пожалуйста, фото квитанции об оплате.\n"
            f"Ваш запрос будет передан в обработку."
        )

        kb = InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(text="Я оплатил, отправляю квитанцию", callback_data=f"pay_receipt:{order_id}")]
        ])
        await message.answer(text, reply_markup=kb, parse_mode="HTML")
    else:
        await message.answer(
            "Добро пожаловать в кинотеатр «Белгород»!\n"
            "Перейдите на сайт, выберите фильм и места, затем нажмите «Перейти к оплате»."
        )

@dp.callback_query(F.data.startswith("pay_receipt:"))
async def cb_pay_receipt(callback: types.CallbackQuery):
    order_id = callback.data.split(":", 1)[1]
    await callback.message.answer(
        "📎 Пришлите, пожалуйста, фото квитанции об оплате на карту.\n"
        "После получения фото ваш запрос будет передан в обработку."
    )
    await callback.answer()

@dp.message(F.photo)
async def handle_photo(message: types.Message):
    file_id = message.photo[-1].file_id

    if message.reply_to_message and "Заказ:" in message.reply_to_message.text:
        import re
        m = re.search(r"#(\w+)", message.reply_to_message.text)
        if m:
            order_id = m.group(1)
            await save_receipt(order_id, file_id, message.chat.id)
            await patch_status(order_id, "pending_receipt", message.chat.id)

            if ADMIN_CHAT_ID:
                await bot.send_photo(
                    ADMIN_CHAT_ID,
                    file_id,
                    caption=(
                        f"🧾 <b>Квитанция об оплате</b>\n"
                        f"<b>Заказ:</b> #{order_id}\n"
                        f"<b>От:</b> {message.from_user.full_name} (@{message.from_user.username or '—'})\n"
                        f"<b>Статус:</b> В обработке"
                    ),
                    parse_mode="HTML",
                    reply_markup=InlineKeyboardMarkup(inline_keyboard=[
                        [
                            InlineKeyboardButton(text="✅ Подтвердить оплату", callback_data=f"admin_paid:{order_id}"),
                            InlineKeyboardButton(text="❌ Отклонить", callback_data=f"admin_reject:{order_id}"),
                        ]
                    ])
                )

            await message.answer("Ваш запрос на обработке. Ожидайте подтверждения от кинотеатра.")
            return

    await message.answer(
        "Пожалуйста, пришлите фото квитанции, ответив на сообщение с вашим заказом (нажмите «Ответить» на сообщение бота с данными заказа)."
    )

@dp.callback_query(F.data.startswith("admin_paid:"))
async def admin_paid(callback: types.CallbackQuery):
    if not ADMIN_CHAT_ID or callback.from_user.id != ADMIN_CHAT_ID:
        await callback.answer("Нет прав.", show_alert=True)
        return
    order_id = callback.data.split(":", 1)[1]
    await patch_status(order_id, "paid")
    order = await get_order(order_id)
    if order and order.get("adminChatId"):
        try:
            await bot.send_message(order["adminChatId"], f"✅ Оплата по заказу #{order_id} подтверждена! Бронь активна.")
        except Exception as e:
            logging.warning(f"Не удалось уведомить пользователя: {e}")
    await callback.message.edit_caption(caption=callback.message.caption + "\n\n✅ <b>Оплата подтверждена администратором.</b>", parse_mode="HTML")
    await callback.answer("Подтверждено.")

@dp.callback_query(F.data.startswith("admin_reject:"))
async def admin_reject(callback: types.CallbackQuery):
    if not ADMIN_CHAT_ID or callback.from_user.id != ADMIN_CHAT_ID:
        await callback.answer("Нет прав.", show_alert=True)
        return
    order_id = callback.data.split(":", 1)[1]
    await patch_status(order_id, "rejected")
    order = await get_order(order_id)
    if order and order.get("adminChatId"):
        try:
            await bot.send_message(order["adminChatId"], f"❌ Оплата по заказу #{order_id} отклонена. Пришлите фото квитанции повторно.")
        except Exception as e:
            logging.warning(f"Не удалось уведомить пользователя: {e}")
    await callback.message.edit_caption(caption=callback.message.caption + "\n\n❌ <b>Оплата отклонена администратором.</b>", parse_mode="HTML")
    await callback.answer("Отклонено.")

@dp.message(Command("paid"))
async def cmd_paid(message: types.Message):
    if not ADMIN_CHAT_ID or message.from_user.id != ADMIN_CHAT_ID:
        return
    args = message.text.split(" ")
    if len(args) < 2:
        await message.answer("Использование: /paid ORDER_ID")
        return
    order_id = args[1]
    await patch_status(order_id, "paid")
    order = await get_order(order_id)
    if order and order.get("adminChatId"):
        try:
            await bot.send_message(order["adminChatId"], f"✅ Оплата по заказу #{order_id} подтверждена! Бронь активна.")
        except Exception as e:
            logging.warning(str(e))
    await message.answer(f"Заказ #{order_id} подтвержден.")

@dp.message(Command("reject"))
async def cmd_reject(message: types.Message):
    if not ADMIN_CHAT_ID or message.from_user.id != ADMIN_CHAT_ID:
        return
    args = message.text.split(" ")
    if len(args) < 2:
        await message.answer("Использование: /reject ORDER_ID")
        return
    order_id = args[1]
    await patch_status(order_id, "rejected")
    order = await get_order(order_id)
    if order and order.get("adminChatId"):
        try:
            await bot.send_message(order["adminChatId"], f"❌ Оплата по заказу #{order_id} отклонена. Пришлите фото квитанции повторно.")
        except Exception as e:
            logging.warning(str(e))
    await message.answer(f"Заказ #{order_id} отклонен.")

async def main():
    await dp.start_polling(bot)

if __name__ == "__main__":
    import asyncio
    asyncio.run(main())
