/* Cinema Bilhorod - app */
(() => {
  const cfg = window.CINEMA_CONFIG || {};
  const $ = (s, r=document) => r.querySelector(s);
  const $$ = (s, r=document) => [...r.querySelectorAll(s)];

  const MOVIES = [
    {
      id: "dune2",
      title: "Дюна: Часть вторая",
      genre: "Фантастика / Приключения",
      age: "12+",
      duration: "166 мин",
      rating: "8.8",
      tag: "Хит",
      poster: "https://images.unsplash.com/photo-1534447677768-be436bb09401?q=80&w=1200&auto=format&fit=crop",
      desc: "Эпическая сага о выборе, власти и пустынной планете Арракис.",
      prices: { std: 140, vip: 220 },
      times: ["11:20", "15:40", "19:30"]
    },
    {
      id: "insideout2",
      title: "Вернуть наизнанку 2",
      genre: "Анимация / Комедия",
      age: "0+",
      duration: "96 мин",
      rating: "8.1",
      tag: "Семейный",
      poster: "https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=1200&auto=format&fit=crop",
      desc: "Новая история об эмоциях, которые взрослеют вместе с нами.",
      prices: { std: 120, vip: 180 },
      times: ["10:00", "12:30", "16:10"]
    },
    {
      id: "godzilla",
      title: "Годзилла и Конг",
      genre: "Боевик / Фантастика",
      age: "12+",
      duration: "115 мин",
      rating: "7.6",
      tag: "Премьера",
      poster: "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?q=80&w=1200&auto=format&fit=crop",
      desc: "Масштабное противостояние титанов на большом экране.",
      prices: { std: 150, vip: 230 },
      times: ["13:10", "17:50", "21:00"]
    },
    {
      id: "quiet",
      title: "Тихое место: День первый",
      genre: "Триллер / Ужасы",
      age: "16+",
      duration: "100 мин",
      rating: "7.4",
      tag: "Новинка",
      poster: "https://images.unsplash.com/photo-1478720568477-152d9b164e26?q=80&w=1200&auto=format&fit=crop",
      desc: "История выживания, где каждый звук может стать последним.",
      prices: { std: 140, vip: 210 },
      times: ["18:20", "20:40", "22:30"]
    }
  ];

  const state = {
    day: "today",
    movieId: MOVIES[0].id,
    time: MOVIES[0].times[2],
    selected: new Set(),
  };

  // --- helpers ---
  const fmtMoney = (n) => `${n} ${cfg.currency || "руб"}`;
  const dayLabel = (d) => ({today:"сегодня", tomorrow:"завтра", weekend:"на выходных"}[d] || d);
  const dateForDay = (d) => {
    const dt = new Date();
    if (d === "tomorrow") dt.setDate(dt.getDate()+1);
    if (d === "weekend") {
      const add = (6 - dt.getDay() + 7) % 7 || 7;
      dt.setDate(dt.getDate()+add);
    }
    return dt.toLocaleDateString("ru-RU", {day:"2-digit", month:"2-digit", year:"numeric"});
  };
  const getMovie = () => MOVIES.find(m => m.id === state.movieId) || MOVIES[0];
  const seatKey = (row, seat) => `R${row}S${seat}`;
  const parseSeat = (k) => { const m = k.match(/R(\d+)S(\d+)/); return m?{row:+m[1], seat:+m[2]}:null; };
  const isVip = (row) => row >= 5;

  // Backend URL
  const BACKEND_URL = "https://cinema-bilhorod-api.onrender.com";

  // Bot link for payment
  const BOT_LINK = (cfg.telegramBotLink || "").trim();

  // deterministic "taken" seats per movie/day/time
  function takenSet(movieId, day, time) {
    const seedStr = `${movieId}|${day}|${time}`;
    let h = 2166136261;
    for (let i=0;i<seedStr.length;i++) { h ^= seedStr.charCodeAt(i); h = Math.imul(h, 16777619); }
    const rnd = () => { h += 0x6D2B79F5; let t = Math.imul(h ^ h>>>15, 1|h); t ^= t + Math.imul(t ^ t>>>7, 61|t); return ((t ^ t>>>14)>>>0) / 4294967296; };
    const s = new Set();
    const count = 10 + Math.floor(rnd()*10);
    for (let i=0;i<count;i++) {
      const row = 1 + Math.floor(rnd()*6);
      const seat = 1 + Math.floor(rnd()*10);
      s.add(seatKey(row, seat));
    }
    return s;
  }

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._tm);
    toast._tm = setTimeout(() => t.classList.remove("show"), 2600);
  }

  // --- render movies ---
  function renderMovies() {
    const grid = $("#moviesGrid");
    grid.innerHTML = MOVIES.map(m => {
      const active = m.id === state.movieId ? " active" : "";
      return `
      <article class="movie-card${active}" data-movie="${m.id}">
        <div class="movie-poster">
          <img src="${m.poster}" alt="${m.title}" loading="lazy">
          <div class="movie-poster-overlay"></div>
          <span class="movie-tag">${m.tag}</span>
          <span class="movie-age">${m.age}</span>
        </div>
        <div class="movie-body">
          <div class="movie-top">
            <div>
              <p class="movie-genre">${m.genre}</p>
              <h3 class="movie-title">${m.title}</h3>
            </div>
            <div class="movie-rating" title="Рейтинг">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>
              ${m.rating}
            </div>
          </div>
          <p class="movie-desc">${m.desc}</p>
          <div class="movie-meta">
            <span>${m.duration}</span>
            <span class="dot"></span>
            <span>от ${m.prices.std} ${cfg.currency || "руб"}</span>
          </div>
          <div class="movie-times">
            ${m.times.map(t => {
              const sel = (m.id===state.movieId && t===state.time) ? " selected" : "";
              return `<button class="time-btn${sel}" data-movie="${m.id}" data-time="${t}">${t}</button>`;
            }).join("")}
          </div>
        </div>
      </article>`;
    }).join("");

    grid.onclick = (e) => {
      const tbtn = e.target.closest(".time-btn");
      if (tbtn) {
        selectShow(tbtn.dataset.movie, tbtn.dataset.time);
        document.querySelector("#hall").scrollIntoView({behavior:"smooth", block:"start"});
        return;
      }
      const card = e.target.closest(".movie-card");
      if (card) selectShow(card.dataset.movie, state.movieId === card.dataset.movie ? state.time : getMovieById(card.dataset.movie).times[0]);
    };
  }

  function getMovieById(id){ return MOVIES.find(m=>m.id===id) || MOVIES[0]; }

  function renderSchedule() {
    const wrap = $("#scheduleTable");
    wrap.innerHTML = `
      <div class="schedule-head">
        <div>Фильм</div><div>Время сеансов (${dayLabel(state.day)})</div><div>Цена</div>
      </div>
      ${MOVIES.map(m => `
        <div class="schedule-row">
          <div class="schedule-movie">
            <span class="schedule-age">${m.age}</span>
            <div>
              <strong>${m.title}</strong>
              <span>${m.genre} • ${m.duration}</span>
            </div>
          </div>
          <div class="schedule-times">
            ${m.times.map(t => {
              const sel = (m.id===state.movieId && t===state.time) ? " selected" : "";
              return `<button class="time-btn${sel}" data-movie="${m.id}" data-time="${t}">${t}</button>`;
            }).join("")}
          </div>
          <div class="schedule-price">от <strong>${m.prices.std}</strong> ${cfg.currency || "руб"}</div>
        </div>
      `).join("")}
    `;
    wrap.onclick = (e) => {
      const tbtn = e.target.closest(".time-btn");
      if (tbtn) {
        selectShow(tbtn.dataset.movie, tbtn.dataset.time);
        document.querySelector("#hall").scrollIntoView({behavior:"smooth", block:"start"});
      }
    };
  }

  // --- seats ---
  function renderSeats() {
    const m = getMovie();
    const taken = takenSet(state.movieId, state.day, state.time);
    const wrap = $("#seats");
    let html = "";
    for (let r=1; r<=6; r++) {
      html += `<div class="seat-row" aria-label="Ряд ${r}">`;
      html += `<span class="row-label">${r}</span>`;
      for (let s=1; s<=10; s++) {
        const id = seatKey(r,s);
        const vip = isVip(r);
        const isTaken = taken.has(id);
        const isSel = state.selected.has(id);
        const cls = ["seat", vip?"vip":"std", isTaken?"taken":"free", isSel?"selected":""].filter(Boolean).join(" ");
        const price = vip ? m.prices.vip : m.prices.std;
        const label = `Ряд ${r}, место ${s}, ${vip?"VIP":"стандарт"}, ${price} ${cfg.currency || "руб"}${isTaken?", занято":""}`;
        html += `<button type="button" class="${cls}" data-seat="${id}" ${isTaken?"disabled":""} aria-label="${label}" aria-pressed="${isSel}">
          <span>${s}</span>
        </button>`;
      }
      html += `<span class="row-label row-label-r">${r}</span>`;
      html += `</div>`;
    }
    wrap.innerHTML = html;

    wrap.onclick = (e) => {
      const btn = e.target.closest(".seat:not(.taken)");
      if (!btn) return;
      const id = btn.dataset.seat;
      if (state.selected.has(id)) state.selected.delete(id);
      else {
        if (state.selected.size >= 8) { toast("Можно выбрать не более 8 мест за раз."); return; }
        state.selected.add(id);
      }
      renderSeats();
      renderOrder();
    };
  }

  function renderOrder() {
    const m = getMovie();
    const seats = [...state.selected].map(parseSeat).filter(Boolean).sort((a,b)=>a.row-b.row||a.seat-b.seat);
    const total = seats.reduce((sum, s) => sum + (isVip(s.row) ? m.prices.vip : m.prices.std), 0);
    $("#orderMovie").textContent = m.title;
    $("#orderMeta").textContent = `${cap(dayLabel(state.day))}, ${dateForDay(state.day)} • ${state.time} • ${m.duration}`;
    $("#orderSeats").textContent = seats.length ? seats.map(s => `Ряд ${s.row}, место ${s.seat}${isVip(s.row)?" VIP":""}`).join(", ") : "—";
    $("#orderCount").textContent = String(seats.length);
    $("#orderPrice").textContent = seats.length ? fmtMoney(total) : `0 ${cfg.currency || "руб"}`;
    $("#orderTotal").textContent = fmtMoney(total);
    $("#bookingHint").textContent = `${m.title} • ${state.time} • ${dayLabel(state.day)}. Нажмите на свободные места, чтобы добавить их в заказ.`;
  }

  function cap(s){ return s ? s.charAt(0).toUpperCase()+s.slice(1) : s; }

  function selectShow(movieId, time) {
    const changed = movieId !== state.movieId || time !== state.time;
    state.movieId = movieId;
    state.time = time;
    if (changed) state.selected.clear();
    syncHero();
    renderMovies();
    renderSchedule();
    renderSeats();
    renderOrder();
  }

  function syncHero() {
    const m = getMovie();
    $("#heroTitle").innerHTML = m.title.replace(": ", ":<br>");
    $("#heroGenre").textContent = m.genre.toUpperCase();
    $("#heroTime").textContent = state.time;
    $("#heroArt").style.backgroundImage = `linear-gradient(180deg, rgba(10,10,10,.15) 0%, rgba(10,10,10,.15) 30%, rgba(10,10,10,.85) 100%), url('${m.poster}')`;
  }

  // --- payment ---
  function buildOrder() {
    const m = getMovie();
    const seats = [...state.selected].map(parseSeat).filter(Boolean).sort((a,b)=>a.row-b.row||a.seat-b.seat);
    const total = seats.reduce((sum, s) => sum + (isVip(s.row) ? m.prices.vip : m.prices.std), 0);
    const name = $("#customerName").value.trim();
    const phone = $("#customerPhone").value.trim();
    const seatText = seats.map(s => `Ряд ${s.row}, место ${s.seat}${isVip(s.row)?" (VIP)":""}`).join("; ");
    const shortSeats = seats.map(s => `R${s.row}M${s.seat}`).join(",");
    const comment = `Билет: ${m.title} | ${dateForDay(state.day)} ${state.time} | ${shortSeats} | ${name} ${phone}`.trim();
    return { movie: m, seats, total, name, phone, seatText, shortSeats, comment };
  }

  async function openPayment() {
    const order = buildOrder();
    if (!order.seats.length) { toast("Выберите хотя бы одно место."); return; }
    if (order.name.length < 2) { toast("Вкажите ваше имя."); $("#customerName").focus(); return; }
    const phoneDigits = order.phone.replace(/\D/g, "");
    if (phoneDigits.length < 9) { toast("Вкажите номер телефона."); $("#customerPhone").focus(); return; }

    // 1. Создать заказ на бэкенде
    let orderId;
    try {
      const r = await fetch(`${BACKEND_URL}/api/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          movie: order.movie.title,
          time: state.time,
          seats: order.shortSeats,
          total: order.total,
          name: order.name,
          phone: order.phone,
          comment: order.comment
        })
      });
      const data = await r.json();
      if (!data.orderId) throw new Error(data.error || 'Ошибка заказа');
      orderId = data.orderId;
    } catch (e) {
      toast("Ошибка сервера: " + e.message);
      return;
    }

    // 2. Перейти в Telegram бота с параметром заказа
    const botUrl = BOT_LINK ? `${BOT_LINK}?start=order_${orderId}` : `https://t.me/belgorod_cinema_bot?start=order_${orderId}`;
    window.open(botUrl, '_blank');

    // 3. Показать модалку с инструкцией
    $("#modalAmount").textContent = fmtMoney(order.total);
    $("#modalSummary").innerHTML = `
      <div class="summary-row"><span>Фильм</span><strong>${order.movie.title}</strong></div>
      <div class="summary-row"><span>Сеанс</span><strong>${cap(dayLabel(state.day))}, ${dateForDay(state.day)} в ${state.time}</strong></div>
      <div class="summary-row"><span>Места</span><strong>${order.seatText}</strong></div>
      <div class="summary-row"><span>Заказ</span><strong>#${orderId}</strong></div>
    `;

    const details = $("#modalDetails");
    const payBtn = $("#confirmPayLink");
    const copyBtn = $("#copyCardBtn");
    const hint = $("#modalHint");

    details.innerHTML = `
      <p class="details-label">Вы перешли в Telegram-бот для оплаты.</p>
      <p class="details-value small">В боте нажмите «Оплатить», отправьте фото квитанции — и ваш заказ перейдет в обработку.</p>
    `;
    payBtn.href = botUrl;
    payBtn.target = "_blank";
    payBtn.rel = "noopener";
    payBtn.classList.remove("disabled");
    payBtn.textContent = "Перейти в бота для оплаты";
    copyBtn.style.display = "none";
    hint.textContent = "После оплаты в боте нажмите «Проверить статус», чтобы подтвердить бронь.";

    // Кнопка проверки статуса
    const modalCard = document.querySelector('.modal-card');
    const old = modalCard.querySelector('.status-check-btn');
    if (old) old.remove();
    const checkBtn = document.createElement('button');
    checkBtn.textContent = "Проверить статус оплаты";
    checkBtn.className = "btn btn-primary btn-full status-check-btn";
    checkBtn.style.marginTop = "12px";
    checkBtn.onclick = async () => {
      try {
        const r = await fetch(`${BACKEND_URL}/api/order/${orderId}`);
        const o = await r.json();
        if (o.status === 'paid') {
          toast("Оплата подтверждена! Бронь #${orderId}");
          closeModal();
          state.selected.clear();
          renderSeats(); renderOrder();
        } else if (o.status === 'rejected') {
          toast("Оплата отклонена. Пришлите фото квитанции повторно.");
        } else {
          toast("Статус: в обработке. Ожидайте подтверждения.");
        }
      } catch (err) {
        toast("Ошибка проверки статуса.");
      }
    };
    modalCard.appendChild(checkBtn);

    openModal();
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  function openModal() {
    const m = $("#payModal");
    m.classList.add("open");
    m.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }
  function closeModal() {
    const m = $("#payModal");
    m.classList.remove("open");
    m.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  // --- contacts/config ---
  function applyConfig() {
    const name = cfg.name || "Кинотеатр «Белгород»";
    document.title = `${name} — афиша, бронирование, оплата`;
    $("#contactAddress").textContent = cfg.address || "г. Белгород";
    const phone = cfg.phone || "";
    const phoneA = $("#contactPhone");
    phoneA.textContent = phone;
    phoneA.href = "tel:" + phone.replace(/[^\d+]/g, "");
    $("#year").textContent = new Date().getFullYear();

    const note = $("#paymentNote");
    if (BOT_LINK) {
      note.innerHTML = `<span class="note-ok">Оплата через Telegram-бот подключена.</span> После оплаты пришлите фото квитанции в боте.`;
    } else {
      note.innerHTML = `<span class="note-warn">Бот не настроен.</span> Владельцу: добавьте ссылку на бота в <code>config.js</code> → <code>telegramBotLink</code>.`;
    }
  }

  function setupNav() {
    const btn = $("#navToggle");
    const nav = $("#nav");
    btn.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      btn.setAttribute("aria-expanded", String(open));
    });
    nav.addEventListener("click", (e) => {
      if (e.target.closest("a")) { nav.classList.remove("open"); btn.setAttribute("aria-expanded","false"); }
    });
  }

  function setupFilters() {
    $("#dayFilters").addEventListener("click", (e) => {
      const btn = e.target.closest(".filter");
      if (!btn) return;
      $$.(".filter").forEach(b => b.classList.toggle("active", b === btn));
      state.day = btn.dataset.day;
      state.selected.clear();
      renderSchedule();
      renderSeats();
      renderOrder();
    });
  }

  function setupModal() {
    $("#payBtn").addEventListener("click", openPayment);
    $("#modalClose").addEventListener("click", closeModal);
    $("#modalBackdrop").addEventListener("click", closeModal);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });
    $("#confirmPayLink").addEventListener("click", (e) => {
      if (e.currentTarget.classList.contains("disabled")) e.preventDefault();
    });
    $("#payModal").addEventListener("click", (e) => { e.stopPropagation(); });
  }

  // --- init ---
  document.addEventListener("DOMContentLoaded", () => {
    applyConfig();
    setupNav();
    setupFilters();
    setupModal();
    $("#heroBuy").addEventListener("click", () => {
      selectShow(state.movieId, state.time);
      document.querySelector("#hall").scrollIntoView({behavior:"smooth", block:"start"});
    });
    selectShow(state.movieId, state.time);
  });
})();
