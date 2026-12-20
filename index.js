/* Cinema Bilhorod - Frontend */
const BACKEND_URL = "https://cinema-bilhorod-api.onrender.com";
const BOT_LINK = "https://t.me/belgorod_cinema_bot";

const MOVIES = [
  { id: "dune2", title: "Дюна: Часть вторая", prices: { std: 140, vip: 220 }, times: ["11:20", "15:40", "19:30"] },
  { id: "insideout2", title: "Вернуть наизнанку 2", prices: { std: 120, vip: 180 }, times: ["10:00", "12:30", "16:10"] },
  { id: "godzilla", title: "Годзилла и Конг", prices: { std: 150, vip: 230 }, times: ["13:10", "17:50", "21:00"] },
  { id: "quiet", title: "Тихое место: День первый", prices: { std: 140, vip: 210 }, times: ["18:20", "20:40", "22:30"] }
];

let state = { day: "today", movieId: MOVIES[0].id, time: MOVIES[0].times[2], selected: new Set() };

function $ (s) { return document.querySelector(s); }
function $$ (s) { return [...document.querySelectorAll(s)]; }

function fmtMoney(n) { return n + " руб"; }

function renderMovies() {
  const grid = $("#moviesGrid");
  grid.innerHTML = MOVIES.map(m => {
    const active = m.id === state.movieId ? " active" : "";
    return `<article class="movie-card${active}" data-movie="${m.id}">
      <div class="movie-body">
        <h3 class="movie-title">${m.title}</h3>
        <div class="movie-meta">${m.duration} • от ${m.prices.std} руб</div>
        <div class="movie-times">
          ${m.times.map(t => `<button class="time-btn" data-movie="${m.id}" data-time="${t}">${t}</button>`).join("")}
        </div>
      </div>
    </article>`;
  }).join("");
}

function renderSeats() {
  const wrap = $("#seats");
  wrap.innerHTML = "";
  for (let r = 1; r <= 6; r++) {
    const row = document.createElement("div");
    row.className = "seat-row";
    row.innerHTML = `<span class="row-label">${r}</span>`;
    for (let s = 1; s <= 10; s++) {
      const btn = document.createElement("button");
      btn.className = "seat free";
      btn.dataset.seat = `R${r}S${s}`;
      btn.textContent = s;
      row.appendChild(btn);
    }
    wrap.appendChild(row);
  }
}

function renderOrder() {
  const total = state.selected.size * 140;
  $("#orderTotal").textContent = fmtMoney(total);
}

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
  renderMovies();
  renderSeats();
  renderOrder();
  $("#payBtn")?.addEventListener("click", openPayment);
});
