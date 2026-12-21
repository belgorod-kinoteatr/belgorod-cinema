const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json());
app.use(cors());

const ORDERS_FILE = path.join(__dirname, 'orders.json');
let orders = {};
try { orders = JSON.parse(fs.readFileSync(ORDERS_FILE, 'utf8')); } catch {}

function save() { fs.writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2)); }

const CARD = process.env.MONOBANK_CARD || '4441111145963314';

app.post('/api/order', (req, res) => {
  const { movie, time, seats, total, name, phone, comment } = req.body;
  if (!total || !seats || !seats.length) {
    return res.status(400).json({ error: 'Немає даних замовлення' });
  }
  const id = 'ORD_' + Date.now();
  const seatsStr = Array.isArray(seats) ? seats.join(',') : seats;
  const c = comment || `Билет: ${movie} | ${time} | ${seatsStr} | ${name} ${phone}`;
  const amount = Math.round(total * 100) / 100;

  orders[id] = {
    movie, time, seats: seatsStr, total: amount, name, phone, comment: c,
    status: 'created', receiptPhoto: null, adminChatId: null, createdAt: new Date().toISOString()
  };
  save();
  res.json({ orderId: id, total: amount });
});

app.get('/api/order/:id', (req, res) => {
  const o = orders[req.params.id];
  if (!o) return res.status(404).json({ error: 'Не знайдено' });
  res.json({ orderId: req.params.id, status: o.status, total: o.total, movie: o.movie, time: o.time, seats: o.seats, name: o.name, phone: o.phone, adminChatId: o.adminChatId || null });
});

// Оновлення статусу замовлення (викликається ботом або адміном)
app.patch('/api/order/:id/status', (req, res) => {
  const { status, adminChatId } = req.body;
  const o = orders[req.params.id];
  if (!o) return res.status(404).json({ error: 'Не знайдено' });
  o.status = status;
  if (adminChatId) o.adminChatId = adminChatId;
  save();
  res.json({ ok: true, orderId: req.params.id, status: o.status });
});

// Зберегти посилання на фото квитанції (бот надсилає file_id)
app.post('/api/order/:id/receipt', (req, res) => {
  const { fileId, adminChatId } = req.body;
  const o = orders[req.params.id];
  if (!o) return res.status(404).json({ error: 'Не знайдено' });
  o.receiptPhoto = fileId;
  o.status = 'pending_receipt';
  if (adminChatId) o.adminChatId = adminChatId;
  save();
  res.json({ ok: true, orderId: req.params.id, status: o.status });
});

app.post('/api/webhook', (req, res) => {
  const { orderId, status } = req.body;
  if (orders[orderId]) { orders[orderId].status = status; save(); }
  res.sendStatus(200);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Backend listening on', PORT));
