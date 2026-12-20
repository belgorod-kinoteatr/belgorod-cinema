/* Cinema Bilhorod - App Logic */
const BACKEND_URL = "https://cinema-bilhorod-api.onrender.com";
const BOT_LINK = "https://t.me/belgorod_cinema_bot";

const state = { day: "today", movieId: "dune2", time: "19:30", selected: new Set() };

function $(s) { return document.querySelector(s); }

async function openPayment() {
  if (state.selected.size === 0) { alert("Выберите хотя бы одно место."); return; }
  const orderId = "ORD_" + Date.now();
  try {
    const r = await fetch(`${BACKEND_URL}/api/order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ movie: "Фильм", time: state.time, seats: [...state.selected].join(","), total: state.selected.size * 140, name: "", phone: "" })
    });
    const data = await r.json();
    if (data.orderId) {
      window.open(`${BOT_LINK}?start=order_${data.orderId}`, "_blank");
    }
  } catch (e) {
    alert("Ошибка сервера: " + e.message);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const btn = document.getElementById("payBtn");
  if (btn) btn.addEventListener("click", openPayment);
});
