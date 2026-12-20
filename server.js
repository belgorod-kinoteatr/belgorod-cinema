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
const JAR_LINK = process.env.MONOBANK_JAR_LINK || ''; // https://send.monobank.ua/jar/XXXX

app.post('/api/order', (req, res) => {
  const { movie, time, seats, total, name, phone } = req.body;
  if (!total || !seats || !seats.length) {
    return res.status(400).json({ error: 'Немає даних замовлення' });
  }
  const id = 'ORD_' + Date.now();
  const comment = `Кінотеатр «Білгород»: ${movie} | ${time} | ${seats} | ${name} ${phone}`;
  const amount = Math.round(total * 100) / 100;

  let paymentUrl = '';
  if (JAR_LINK) {
    try {
      const u = new URL(JAR_LINK);
      u.searchParams.set('a', String(amount));
      u.searchParams.set('t', comment.slice(0, 140));
      paymentUrl = u.toString();
    } catch { paymentUrl = JAR_LINK; }
  } else {
    paymentUrl = `https://send.monobank.ua/${CARD}?amount=${amount}&comment=${encodeURIComponent(comment)}`;
  }

  orders[id] = {
    movie, time, seats, total: amount, name, phone, comment,
    status: 'created', paymentUrl, createdAt: new Date().toISOString()
  };
  save();
  res.json({ orderId: id, paymentUrl, total: amount });
});

app.get('/api/order/:id', (req, res) => {
  const o = orders[req.params.id];
  if (!o) return res.status(404).json({ error: 'Не знайдено' });
  res.json({ orderId: req.params.id, status: o.status, total: o.total, movie: o.movie, time: o.time, seats: o.seats });
});

app.post('/api/webhook', (req, res) => {
  const { orderId, status } = req.body;
  if (orders[orderId]) { orders[orderId].status = status; save(); }
  res.sendStatus(200);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Backend listening on', PORT));
