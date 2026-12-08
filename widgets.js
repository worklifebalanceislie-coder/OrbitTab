/* ============================================================
   OrbitTab · widgets.js — система виджетов
   Часы, Календарь, Погода, Заметки, Калькулятор, Конвертер валют, Таймер
   ============================================================ */
"use strict";

const WIDGETS = [];
let _widgetTickerStarted = false;
const _calState = { offset: 0, dayKey: "" };
const _timerState = { left: 0, running: false, endAt: 0, total: 0, finished: false };
let _wxLoading = false;
let _wxFailAt = 0;
let _curLoading = false;
let _curFailAt = 0;
let _curMenuClose = null; /* закрыть открытое меню конвертера (перерисовка виджета) */
let _clockRefs = null;
let _timerAudio = null;

/* ------------------------------------------------------------
   Общее
   ------------------------------------------------------------ */
function widgetCfg(id) { return cfg.widgets[id]; }

function rerenderWidget(id) {
  const def = WIDGETS.find(d => d.id === id);
  const card = document.querySelector('.widget[data-widget="' + id + '"]');
  if (!def || !card) return;
  const body = card.querySelector(".w-body");
  def._body = body;
  def.render(body, cfg.widgets[id]);
}

/* ------------------------------------------------------------
   Drag & drop карточек — общий движок (рельсы и настройки).

   Тянем за шапку карточки: движение за порогом (6px) запускает
   перетаскивание — сама карточка едет по месту (сразу видно, куда
   именно упадёт), за курсором летит полупрозрачная копия. Рельсы
   прокручиваются, когда курсор у их края. Отмена (pointercancel)
   возвращает раскладку как была.
   ------------------------------------------------------------ */
let _dnd = null;

function _dndBlockDrag(e) { e.preventDefault(); }

/* Случайный click после броска не должен раскрывать карточку */
function _dndGuardClick() {
  const swallow = e => {
    e.stopPropagation();
    e.preventDefault();
    document.removeEventListener("click", swallow, true);
  };
  document.addEventListener("click", swallow, true);
  setTimeout(() => document.removeEventListener("click", swallow, true), 400);
}

function _dndFinish(commit) {
  const d = _dnd;
  if (!d) return;
  _dnd = null;
  window.removeEventListener("pointermove", _dndMove);
  window.removeEventListener("pointerup", _dndUp);
  window.removeEventListener("pointercancel", _dndCancel);
  document.removeEventListener("dragstart", _dndBlockDrag, true);
  document.body.classList.remove("dnd-active");
  if (d.ghost) d.ghost.remove();
  d.card.classList.remove("dnd-dragging");
  if (d.over) { d.over.classList.remove("dnd-over"); d.over = null; }
  if (!d.active) return; /* не успели начать — ничего не меняли */
  if (commit && d.opts.onDrop) d.opts.onDrop(d.card, d.container);
  else if (!commit && d.opts.onCancel) d.opts.onCancel();
}

function _dndUp() { _dndFinish(true); }
function _dndCancel() { _dndFinish(false); }

function _dndBegin(x, y) {
  const d = _dnd;
  if (!d || d.active) return;
  d.active = true;
  /* Пустые зоны сброса (левый/правый рельс, центр) показываем заранее:
     у пустого рельса display:none — бросать в него пока нечего */
  if (d.opts.onBegin) d.opts.onBegin();
  const ghost = d.card.cloneNode(true);
  ghost.classList.add("dnd-ghost");
  ghost.style.width = d.rect.width + "px";
  ghost.setAttribute("aria-hidden", "true");
  document.body.appendChild(ghost);
  d.ghost = ghost;
  d.card.classList.add("dnd-dragging");
  document.body.classList.add("dnd-active");
  document.addEventListener("dragstart", _dndBlockDrag, true);
  _dndGuardClick();
  _dndPlace(x, y);
}

/* Указатель внутри прямоугольника видимого контейнера? */
function _dndInZone(el, x, y) {
  if (!el || el.classList.contains("hidden")) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 &&
    x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

/* Положение «призрака» + вставка карточки в точку указателя */
function _dndPlace(x, y) {
  const d = _dnd;
  if (!d || !d.active) return;
  d.ghost.style.left = (x - d.dx) + "px";
  d.ghost.style.top = (y - d.dy) + "px";

  /* Зона сброса — по геометрии: левый и правый рельсы никогда не
     пересекаются, а хит-тест (elementFromPoint) легко ошибается:
     призрак, наложенная панель, скрытый рельс. */
  const zones = d.opts.containers();
  let cont = null;
  for (const z of zones) { if (_dndInZone(z, x, y)) { cont = z; break; } }

  /* Над зоной лежит что-то постороннее (например, открытая панель
     настроек) — в неё не бросаем */
  if (cont) {
    const el = document.elementFromPoint(x, y);
    if (el && !zones.some(z => z.contains(el))) cont = null;
  }
  d.container = cont;
  /* Единая подсветка цели: под указателем рельс или слот центра —
     одинаковый синий контур (.dnd-over в style.css), пока тащишь.
     Сам hero не подсвечиваем: он на всю ширину — вместо него светится
     конкретный слот, в который упадёт карточка (как при броске) */
  let over = cont;
  if (cont && cont.id === "hero" && !cont.classList.contains("dnd-zone")) {
    const els = [document.getElementById("hero-clock"), document.getElementById("hero-weather")];
    let slot = null;
    for (const el of els) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) { slot = el; break; }
    }
    if (!slot) {
      const hr = cont.getBoundingClientRect();
      if (hr.width) slot = (x < hr.left + hr.width / 2) ? els[0] : els[1];
    }
    if (slot) over = slot;
  }
  if (d.over !== over) {
    if (d.over) d.over.classList.remove("dnd-over");
    d.over = over;
    if (over) over.classList.add("dnd-over");
  }
  if (!cont) return;

  /* Зона-приёмник без перестановки внутри (центр): часы и погода всегда
     возвращаются в свой слот — решает сам бросок */
  if (d.opts.insertable && !d.opts.insertable(cont)) return;

  let ref = null;
  for (const n of cont.children) {
    if (n === d.card) continue;
    if (!n.classList.contains("widget") && !n.classList.contains("wset")) continue;
    const r = n.getBoundingClientRect();
    if (y < r.top + r.height / 2) { ref = n; break; }
  }
  if (ref) {
    if (d.card.nextElementSibling !== ref) cont.insertBefore(d.card, ref);
  } else if (cont.lastElementChild !== d.card) {
    cont.appendChild(d.card);
  }
}

/* Прокрутка окна и внутренняя прокрутка рельса у края указателя */
function _dndAutoScroll(x, y) {
  const d = _dnd;
  if (!d) return;
  if (y < 70) window.scrollBy(0, -24);
  else if (y > window.innerHeight - 70) window.scrollBy(0, 24);
  const cont = d.container;
  if (cont && cont.scrollHeight > cont.clientHeight + 4) {
    const r = cont.getBoundingClientRect();
    if (y < r.top + 48) cont.scrollTop -= 16;
    else if (y > r.bottom - 48) cont.scrollTop += 16;
  }
}

function _dndMove(e) {
  const d = _dnd;
  if (!d || e.pointerId !== d.pid) return;
  /* Последняя позиция указателя — dropWidgetCard выбирает по ней слот
     центра, если карточку бросили в центр, а не в конкретный слот */
  window.__dndLast = { x: e.clientX, y: e.clientY };
  if (!d.active) {
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 6) return;
    _dndBegin(e.clientX, e.clientY);
  }
  e.preventDefault();
  _dndAutoScroll(e.clientX, e.clientY);
  _dndPlace(e.clientX, e.clientY);
}

/* opts: containers() — куда можно бросать; onDrop(card, container);
   onCancel(card) — отмена, раскладку надо вернуть как была. */
function enableCardDnD(card, handle, opts) {
  if (!handle) return;
  handle.addEventListener("pointerdown", e => {
    if (_dnd) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target.closest("button, a, input, textarea, select, label, .switch, [contenteditable]")) return;
    const r = card.getBoundingClientRect();
    _dnd = {
      card, opts, pid: e.pointerId,
      x0: e.clientX, y0: e.clientY,
      dx: e.clientX - r.left, dy: e.clientY - r.top,
      rect: r, active: false, container: null, ghost: null,
    };
    window.addEventListener("pointermove", _dndMove, { passive: false });
    window.addEventListener("pointerup", _dndUp);
    window.addEventListener("pointercancel", _dndCancel);
  });
}

/* Пустой рельс/центр имеют display:none — на время перетаскивания
   показываем их пунктирным «карманом» (position:fixed, вёрстку не двигает).
   Снимает само renderWidgets(). */
function dndShowZone(el) {
  if (!el || !el.classList.contains("hidden")) return;
  el.classList.remove("hidden");
  el.classList.add("dnd-zone");
}

function dndShowHero() {
  const hero = document.getElementById("hero");
  if (!hero) return;
  const s1 = document.getElementById("hero-clock");
  const s2 = document.getElementById("hero-weather");
  const wasHidden = hero.classList.contains("hidden");
  if (s1) s1.classList.remove("hidden");
  if (s2) s2.classList.remove("hidden");
  dndShowZone(hero);
  /* Центр пуст (display:none) — карман появляется фиксированным.
     Ставим его туда, где центр стоял бы: над строкой поиска,
     по её центру, а не на условные 96px от края окна. */
  if (wasHidden && hero.classList.contains("dnd-zone")) {
    const sf = document.getElementById("search-form");
    if (sf) {
      const r = sf.getBoundingClientRect();
      if (r.width) {
        hero.style.left = Math.round(r.left + r.width / 2) + "px";
        hero.style.top = Math.max(84, Math.round(r.top - 140 - 16)) + "px";
      }
    }
  }
}

function renderWidgets() {
  const railR = document.getElementById("widget-rail");
  const railL = document.getElementById("widget-rail-left");
  if (!railR || !cfg) return;
  railR.innerHTML = "";
  if (railL) railL.innerHTML = "";
  WIDGETS.forEach(def => { def._body = null; });

  /* Центр (над поиском): до двух любых виджетов из cfg.heroSlots,
     остальные — в рельсах */
  const hero = document.getElementById("hero");
  const heroClock = document.getElementById("hero-clock");
  const heroWeather = document.getElementById("hero-weather");
  if (heroClock) heroClock.innerHTML = "";
  if (heroWeather) heroWeather.innerHTML = "";

  /* Следы «карманов» от незавершённого перетаскивания */
  railR.classList.remove("dnd-zone");
  railR.classList.remove("dnd-over");
  if (railL) { railL.classList.remove("dnd-zone"); railL.classList.remove("dnd-over"); }
  if (hero) {
    hero.classList.remove("dnd-zone");
    hero.classList.remove("dnd-over");
    hero.style.left = "";
    hero.style.top = "";
  }
  [heroClock, heroWeather].forEach(s => { if (s) s.classList.remove("dnd-over"); });

  const split = (cfg.railLayout || "split") === "split";

  /* Порядок задаётся в настройках (cfg.widgetOrder) */
  const defs = (typeof orderedWidgets === "function" ? orderedWidgets() : WIDGETS);

  defs.forEach(def => {
    const w = cfg.widgets[def.id];
    if (!w || !w.on) return;

    const card = h("section", "widget widget-" + def.id);
    card.dataset.widget = def.id;
    card.innerHTML =
      '<div class="widget-head">' +
        '<span class="w-icon">' + icon(def.icon, 17) + "</span>" +
        '<span class="w-name">' + tr(def.name) + "</span>" +
      "</div>" +
      '<div class="w-body"></div>';

    /* Перетаскивание: тянем карточку за шапку. Зоны сброса — левый и
       правый рельс и оба слота центра: в центр можно поставить любой
       виджет (размеры разные — слот растягивается под карточку).
       Порядок и сторона меняются прямо здесь. */
    if (typeof enableCardDnD === "function") {
      enableCardDnD(card, card.querySelector(".widget-head"), {
        containers: () => {
          const zones = [];
          /* Слоты центра — раньше самого центра, чтобы бросок был в
             конкретный слот; центр — последний (карман на случай зазора
             между слотами) */
          if (hero) {
            const s1 = document.getElementById("hero-clock");
            const s2 = document.getElementById("hero-weather");
            if (s1) zones.push(s1);
            if (s2) zones.push(s2);
          }
          zones.push(railR);
          if (railL && split) zones.push(railL);
          if (hero) zones.push(hero);
          return zones.filter(Boolean);
        },
        onBegin: () => {
          if (split) { dndShowZone(railL); dndShowZone(railR); }
          dndShowHero();
        },
        /* Ни центр, ни слоты — приёмники без физической вставки во время
           перетаскивания: занятый слот вытесняет своего жильца в рельс
           при самом броске (см. dropWidgetCard) */
        insertable: c => c !== hero && !c.classList.contains("hero-slot"),
        onDrop: (c, cont) => { if (typeof dropWidgetCard === "function") dropWidgetCard(c, cont); },
        onCancel: () => {
          renderWidgets();
          if (typeof syncWidgetSettingsOrder === "function") syncWidgetSettingsOrder();
        },
      });
    }

    let target = null;
    const heroSlots = Array.isArray(cfg.heroSlots) ? cfg.heroSlots : [];
    const slotIdx = heroSlots.indexOf(def.id);
    const slotEls = [heroClock, heroWeather];
    if (slotIdx >= 0 && slotIdx < slotEls.length && slotEls[slotIdx]) {
      target = slotEls[slotIdx];
    }
    if (!target) {
      if (!split) target = railR;
      else if (w.side === "left" && railL) target = railL;
      else target = railR;
    }
    if (!target) return;
    target.appendChild(card);

    const body = card.querySelector(".w-body");
    def._body = body;
    try { def.render(body, w); } catch (e) {}
  });

  /* Пустые слоты и пустой рельс скрываем — иначе остаётся пустое место,
     а плитки с поиском смещаются от центра */
  if (heroClock) heroClock.classList.toggle("hidden", heroClock.children.length === 0);
  if (heroWeather) heroWeather.classList.toggle("hidden", heroWeather.children.length === 0);
  if (hero) {
    hero.classList.toggle("hidden",
      (!heroClock || heroClock.children.length === 0) &&
      (!heroWeather || heroWeather.children.length === 0));
  }
  railR.classList.toggle("hidden", railR.children.length === 0);
  if (railL) {
    railL.classList.toggle("hidden",
      !split || railL.children.length === 0);
  }

  /* Hero мог появиться/скрыться — положение плиток сместилось, выравниваем */
  if (typeof snapPageLayout === "function") snapPageLayout();
}

function startWidgetTicker() {
  if (_widgetTickerStarted) return;
  _widgetTickerStarted = true;
  tickWidgets();
  setInterval(tickWidgets, 1000);
}

function tickWidgets() {
  if (!cfg) return;
  const now = new Date();
  const dayKey = now.toDateString();
  const needDayRerender = _calState.dayKey && _calState.dayKey !== dayKey;
  _calState.dayKey = dayKey;

  WIDGETS.forEach(def => {
    if (!def.tick) return;
    const w = cfg.widgets[def.id];
    if (!w || !w.on || !def._body || !def._body.isConnected) return;
    try { def.tick(w, now); } catch (e) {}
  });

  if (needDayRerender) rerenderWidget("calendar");
  weatherTick();
}

/* ============================================================
   1. ЧАСЫ
   ============================================================ */
function clockTimeString(now, w) {
  const hh = now.getHours();
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  if (w.h24) {
    return { main: String(hh).padStart(2, "0") + ":" + mm, sec: ":" + ss, suffix: "" };
  }
  const h12 = hh % 12 || 12;
  return { main: String(h12).padStart(2, "0") + ":" + mm, sec: ":" + ss, suffix: hh < 12 ? " AM" : " PM" };
}

function analogClockSvg() {
  let ticks = "";
  for (let i = 0; i < 12; i++) {
    const a = (i * 30) * Math.PI / 180;
    const r1 = i % 3 === 0 ? 62 : 67;
    const x1 = 80 + Math.sin(a) * r1, y1 = 80 - Math.cos(a) * r1;
    const x2 = 80 + Math.sin(a) * 73, y2 = 80 - Math.cos(a) * 73;
    ticks += '<line class="ac-tick' + (i % 3 === 0 ? " major" : "") + '" x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) +
      '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '"/>';
  }
  return '<div class="cw-analog-wrap">' +
    '<svg class="cw-analog" viewBox="0 0 160 160" role="img" aria-label="' + tr("Аналоговые часы") + '">' +
      '<circle class="ac-face" cx="80" cy="80" r="76"/>' + ticks +
      '<line class="cw-hand ac-hour" x1="80" y1="80" x2="80" y2="42"/>' +
      '<line class="cw-hand ac-min" x1="80" y1="80" x2="80" y2="26"/>' +
      '<line class="cw-hand ac-sec" x1="80" y1="80" x2="80" y2="20"/>' +
      '<circle class="ac-cap" cx="80" cy="80" r="4.5"/>' +
    "</svg></div>";
}

WIDGETS.push({
  id: "clock",
  name: "Часы",
  icon: "clock",
  settings: [
    { type: "segment", key: "mode", label: "Вид", options: [{ v: "digital", t: "Цифровые" }, { v: "analog", t: "Аналоговые" }] },
    { type: "segment", key: "h24", label: "Формат времени", options: [{ v: true, t: "24 часа" }, { v: false, t: "12 часов" }] },
    { type: "toggle", key: "seconds", label: "Секунды (для цифровых)" },
    { type: "toggle", key: "showDate", label: "Показывать дату" },
  ],
  render(body, w) {
    _clockRefs = null;
    if (w.mode === "analog") {
      body.innerHTML = analogClockSvg() + (w.showDate ? '<div class="cw-date"></div>' : "");
      _clockRefs = {
        mode: "analog",
        hour: body.querySelector(".ac-hour"),
        min: body.querySelector(".ac-min"),
        sec: body.querySelector(".ac-sec"),
        date: body.querySelector(".cw-date"),
      };
    } else {
      body.innerHTML = '<div class="cw-time"></div>' + (w.showDate ? '<div class="cw-date"></div>' : "");
      _clockRefs = {
        mode: "digital",
        time: body.querySelector(".cw-time"),
        date: body.querySelector(".cw-date"),
      };
    }
    this.tick(w, new Date());
  },
  tick(w, now) {
    if (!_clockRefs || !_clockRefs.mode) return;

    if (_clockRefs.mode === "analog") {
      const s = now.getSeconds(), m = now.getMinutes(), hh = now.getHours();
      if (_clockRefs.sec) _clockRefs.sec.style.transform = "rotate(" + (s * 6) + "deg)";
      if (_clockRefs.min) _clockRefs.min.style.transform = "rotate(" + (m * 6 + s * 0.1) + "deg)";
      if (_clockRefs.hour) _clockRefs.hour.style.transform = "rotate(" + ((hh % 12) * 30 + m * 0.5) + "deg)";
    } else {
      const t = clockTimeString(now, w);
      const secPart = w.seconds && w.mode !== "analog" ? '<span class="cw-sec">' + t.sec + "</span>" : "";
      const suf = t.suffix ? '<span class="cw-suffix">' + t.suffix + "</span>" : "";
      const html = t.main + secPart + suf;
      if (_clockRefs.time && _clockRefs.time.dataset.v !== html) {
        _clockRefs.time.innerHTML = html;
        _clockRefs.time.dataset.v = html;
      }
    }

    if (_clockRefs.date) {
      const text = now.toLocaleDateString(langTag(), { weekday: "long", day: "numeric", month: "long" });
      if (_clockRefs.date.textContent !== text) _clockRefs.date.textContent = text;
    }
  },
});

/* ============================================================
   2. КАЛЕНДАРЬ
   ============================================================ */
const CAL_DOW = {
  1: ["пн", "вт", "ср", "чт", "пт", "сб", "вс"],
  0: ["вс", "пн", "вт", "ср", "чт", "пт", "сб"],
};

WIDGETS.push({
  id: "calendar",
  name: "Календарь",
  icon: "calendar",
  settings: [
    { type: "segment", key: "weekStart", label: "Неделя начинается", options: [{ v: 1, t: "С понедельника" }, { v: 0, t: "С воскресенья" }] },
  ],
  render(body, w) {
    const now = new Date();
    _calState.dayKey = now.toDateString();
    const view = new Date(now.getFullYear(), now.getMonth() + _calState.offset, 1);
    const month = view.getMonth(), year = view.getFullYear();
    const weekStart = w.weekStart === 0 ? 0 : 1;
    const labels = CAL_DOW[weekStart];

    const firstDow = new Date(year, month, 1).getDay();       // 0=вс
    const lead = (firstDow - weekStart + 7) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevDays = new Date(year, month, 0).getDate();

    let cells = "";
    for (let i = 0; i < 42; i++) {
      const dayNum = i - lead + 1;
      let cls = "cal-day", label;
      if (dayNum < 1) { cls += " dim"; label = prevDays + dayNum; }
      else if (dayNum > daysInMonth) { cls += " dim"; label = dayNum - daysInMonth; }
      else {
        label = dayNum;
        const isToday = now.getFullYear() === year && now.getMonth() === month && now.getDate() === dayNum;
        if (isToday) cls += " today";
        const dow = new Date(year, month, dayNum).getDay();
        if (dow === 0 || dow === 6) cls += " weekend";
      }
      cells += '<div class="' + cls + '">' + label + "</div>";
    }

    const title = view.toLocaleDateString(langTag(), { month: "long", year: "numeric" });

    body.innerHTML =
      '<div class="cal-head">' +
        '<button type="button" class="cal-nav" data-dir="-1" aria-label="' + tr("Предыдущий месяц") + '">' + icon("chevronLeft", 14) + "</button>" +
        '<span class="cal-title">' + title + "</span>" +
        '<button type="button" class="cal-nav" data-dir="1" aria-label="' + tr("Следующий месяц") + '">' + icon("chevronRight", 14) + "</button>" +
      "</div>" +
      '<div class="cal-grid cal-dow">' + labels.map(l => "<span>" + tr(l) + "</span>").join("") + "</div>" +
      '<div class="cal-grid cal-days">' + cells + "</div>" +
      '<div class="cal-foot"><span class="cal-dot"></span> ' + tr("сегодня") + "</div>";

    body.querySelectorAll(".cal-nav").forEach(btn => {
      btn.addEventListener("click", () => {
        _calState.offset += Number(btn.dataset.dir);
        rerenderWidget("calendar");
      });
    });
  },
});

/* ============================================================
   3. ПОГОДА (Open-Meteo — без ключа API)
   ============================================================ */
const WMO = {
  0: ["☀️", "Ясно"], 1: ["🌤", "Малооблачно"], 2: ["⛅", "Облачно"], 3: ["☁️", "Пасмурно"],
  45: ["🌫", "Туман"], 48: ["🌫", "Изморозь"],
  51: ["🌦", "Морось"], 53: ["🌦", "Морось"], 55: ["🌦", "Сильная морось"],
  56: ["🌧", "Ледяная морось"], 57: ["🌧", "Ледяная морось"],
  61: ["🌧", "Небольшой дождь"], 63: ["🌧", "Дождь"], 65: ["🌧", "Сильный дождь"],
  66: ["🌧", "Ледяной дождь"], 67: ["🌧", "Сильный ледяной дождь"],
  71: ["❄️", "Небольшой снег"], 73: ["❄️", "Снег"], 75: ["❄️", "Сильный снег"],
  77: ["❄️", "Снежные зёрна"],
  80: ["🌦", "Ливень"], 81: ["🌧", "Сильный ливень"], 82: ["🌧", "Очень сильный ливень"],
  85: ["🌨", "Снегопад"], 86: ["🌨", "Сильный снегопад"],
  95: ["⛈", "Гроза"], 96: ["⛈", "Гроза с градом"], 99: ["⛈", "Сильная гроза с градом"],
};

function wmoInfo(code) {
  const e = WMO[code] || ["🌡", "Погода"];
  return [e[0], tr(e[1])];
}

async function fetchWeather() {
  const w = cfg.widgets.weather;
  /* Нет согласия на передачу координат (см. core.js) — в сеть не ходим */
  if (!_dcGranted.locationInfo) return;
  if (w.lat == null || w.lon == null || _wxLoading) return;
  _wxLoading = true;
  try {
    const params = new URLSearchParams({
      latitude: w.lat,
      longitude: w.lon,
      current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m",
      daily: "temperature_2m_max,temperature_2m_min",
      timezone: "auto",
      forecast_days: "1",
    });
    if (w.units === "f") params.set("temperature_unit", "fahrenheit");
    if (w.units === "f") params.set("wind_speed_unit", "mph");

    const res = await fetch("https://api.open-meteo.com/v1/forecast?" + params.toString());
    const j = await res.json();
    if (!j || !j.current) return;
    const c = j.current;
    const d = j.daily || {};
    w.data = {
      temp: Math.round(c.temperature_2m),
      feels: Math.round(c.apparent_temperature),
      code: c.weather_code,
      wind: Math.round(c.wind_speed_10m),
      humidity: Math.round(c.relative_humidity_2m),
      min: d.temperature_2m_min ? Math.round(d.temperature_2m_min[0]) : null,
      max: d.temperature_2m_max ? Math.round(d.temperature_2m_max[0]) : null,
    };
    w.fetchedAt = Date.now();
    _wxFailAt = 0;
    saveCfg();
    rerenderWidget("weather");
  } catch (e) {
    /* сеть недоступна — показываем прошлые данные, повтор не чаще раза в минуту */
    _wxFailAt = Date.now();
  } finally {
    _wxLoading = false;
  }
}

function weatherTick() {
  const w = cfg.widgets.weather;
  if (!w || !w.on) return;
  if (w.lat == null) return;
  const stale = !w.data || (w.refreshMin > 0 && Date.now() - (w.fetchedAt || 0) > w.refreshMin * 60000);
  if (stale && !_wxLoading && Date.now() - _wxFailAt > 60000) fetchWeather();
}

async function initWeather() {
  const w = cfg.widgets.weather;
  if (!w || !w.on) return;
  if (w.lat != null) { fetchWeather(); return; }
  if (!navigator.permissions || !navigator.permissions.query) return;
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    if (status.state !== "granted") return;
    navigator.geolocation.getCurrentPosition(pos => {
      w.lat = Number(pos.coords.latitude.toFixed(4));
      w.lon = Number(pos.coords.longitude.toFixed(4));
      saveCfg();
      fetchWeather();
    }, () => {}, { timeout: 8000, maximumAge: 600000 });
  } catch (e) {}
}

WIDGETS.push({
  id: "weather",
  name: "Погода",
  icon: "weather",
  settings: [
    { type: "city", key: "city", label: "Город" },
    { type: "action", act: "weather-geo", label: "Моё местоположение", icon: "location" },
    { type: "segment", key: "units", label: "Единицы", options: [{ v: "c", t: "°C" }, { v: "f", t: "°F" }] },
    { type: "segment", key: "refreshMin", label: "Обновлять", options: [{ v: 15, t: "15 мин" }, { v: 30, t: "30 мин" }, { v: 60, t: "1 час" }, { v: 0, t: "Вручную" }] },
  ],
  render(body, w) {
    const unit = w.units === "f" ? "°F" : "°C";

    /* Город не выбран — или нет согласия на передачу координат */
    const needConsent = w.lat != null && !_dcGranted.locationInfo;
    if (w.lat == null || needConsent) {
      const msg = needConsent
        ? tr("Погода запрашивает разрешение на передачу местоположения")
        : tr("Город не выбран");
      const act = needConsent ? "weather-consent" : "open-weather-settings";
      const label = needConsent ? tr("Разрешить") : tr("Выбрать город");
      body.innerHTML =
        '<div class="w-empty">' +
          '<div class="w-empty-icon">' + icon("location", 22) + "</div>" +
          "<p>" + msg + "</p>" +
          '<button type="button" class="btn btn-ghost" data-act="' + act + '">' + label + "</button>" +
        "</div>";
      const b = body.querySelector("[data-act=" + act + "]");
      if (b) b.addEventListener("click", () => {
        if (!needConsent) { openDrawer("weather"); return; }
        /* Жест пользователя — здесь можно запросить согласие */
        ensureDataConsent("locationInfo").then(ok => {
          if (ok) fetchWeather().then(() => rerenderWidget("weather"));
          else toast(tr("Нет разрешения на передачу местоположения"));
        });
      });
      return;
    }

    if (!w.data) {
      body.innerHTML = '<div class="w-loading"><span class="spinner"></span> ' + tr("Загружаем погоду…") + "</div>";
      fetchWeather();
      return;
    }

    const info = wmoInfo(w.data.code);
    /* Город — пользовательский текст (без перевода), геолокация — на текущем
       языке; esc() — название приходит из внешнего API геокодирования */
    const city = esc(w.city || tr("Ваше местоположение"));
    const t = w.data;
    const minmax = (t.min != null && t.max != null)
      ? '<span class="wx-chip">' + t.min + "° / " + t.max + "°</span>"
      : "";

    body.innerHTML =
      '<div class="wx-wrap">' +
        '<button type="button" class="wx-refresh" title="' + tr("Обновить погоду") + '" aria-label="' + tr("Обновить погоду") + '">' +
          icon("refresh", 15) + "</button>" +
        '<div class="wx-top">' +
          '<span class="wx-icon" aria-hidden="true">' + info[0] + "</span>" +
          '<div class="wx-main">' +
            '<div class="wx-temp">' + t.temp + "<span>" + unit + "</span></div>" +
            '<div class="wx-city" title="' + city + '">' + city + "</div>" +
          "</div>" +
        "</div>" +
        '<div class="wx-desc">' + info[1] + "</div>" +
        '<div class="wx-meta">' +
          '<span class="wx-chip">' + tr("Ощущается {0}°", t.feels) + "</span>" +
          minmax +
          '<span class="wx-chip">💧 ' + t.humidity + "%</span>" +
          '<span class="wx-chip">💨 ' + t.wind + "</span>" +
        "</div>" +
      "</div>";

    /* Ручное обновление: главный смысл при refreshMin = 0 («Вручную») */
    const wxBtn = body.querySelector(".wx-refresh");
    wxBtn.addEventListener("click", async () => {
      if (_wxLoading) return;
      wxBtn.classList.add("loading");
      /* Согласие на передачу координат — запрашиваем из клика (жест) */
      if (!(await ensureDataConsent("locationInfo"))) {
        wxBtn.classList.remove("loading");
        toast(tr("Нет разрешения на передачу местоположения"));
        return;
      }
      /* fetchWeather сам перерисует виджет при успехе; при ошибке
         (см. catch внутри) снимаем спиннер, чтобы кнопка не зависла */
      fetchWeather().then(() => wxBtn.classList.remove("loading"));
    });
  },
});

/* ============================================================
   4. ЗАМЕТКИ
   ============================================================ */
WIDGETS.push({
  id: "notes",
  name: "Заметки",
  icon: "notes",
  settings: [
    { type: "toggle", key: "autosave", label: "Автосохранение" },
    { type: "action", act: "notes-clear", label: "Очистить заметки", icon: "trash" },
  ],
  render(body, w) {
    body.innerHTML =
      '<textarea class="notes-area" spellcheck="true"></textarea>' +
      '<div class="notes-foot"><span class="notes-status">' + tr("Сохранено") + "</span></div>";

    const area = body.querySelector(".notes-area");
    area.placeholder = tr("Быстрая заметка…\nСписок дел, идеи, ссылки");
    const status = body.querySelector(".notes-status");
    area.value = w.text || "";
    if ((w.text || "").length) status.textContent = tr("{0} стр.", area.value.split("\n").length);

    let timer = null;
    const persist = () => {
      w.text = area.value;
      status.textContent = tr(w.autosave ? "Сохранено" : "Не сохранено (авто выкл.)");
      if (w.autosave) saveCfg();
    };
    area.addEventListener("input", () => {
      status.textContent = tr("Ввод…");
      if (timer) clearTimeout(timer);
      timer = setTimeout(persist, 500);
    });
    area.addEventListener("blur", () => {
      if (timer) clearTimeout(timer);
      w.text = area.value;
      status.textContent = tr("Сохранено");
      saveCfg(true);
    });
  },
});

/* ============================================================
   5. КАЛЬКУЛЯТОР
   ============================================================ */
/* Разбор и вычисление выражения без eval: + − × ÷, постфиксный %,
   унарный минус. Разделители — текущие локали (см. numSeparators).
   Возвращает null, если выражение неполное/неверное. */
function calcEval(str) {
  let s = String(str == null ? "" : str)
    .replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
  /* Разделители разрядов (в т.ч. неразрывные пробелы) убираем */
  s = s.replace(/[\s\u00A0\u2007\u202F]/g, "");
  if (numSeparators().decimal === ",") {
    s = s.replace(/,/g, ".");
  } else {
    /* В этой локали запятая — разделитель тысяч: 1,234 → 1234,
       оставшиеся (непарные) запятые считаем десятичным разделителем */
    s = s.replace(/,(?=\d{3}(?!\d))/g, "").replace(/,/g, ".");
  }
  if (!s) return null;
  let i = 0;
  const peek = () => s[i];

  function parseExpr() {
    let v = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = s[i++];
      const r = parseTerm();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  }
  function parseTerm() {
    let v = parseFactor();
    while (peek() === "*" || peek() === "/") {
      const op = s[i++];
      const r = parseFactor();
      v = op === "*" ? v * r : v / r;
    }
    return v;
  }
  function parseFactor() {
    if (peek() === "-") { i++; return -parseFactor(); }
    if (peek() === "+") { i++; return parseFactor(); }
    const m = /^\d*\.?\d+/.exec(s.slice(i));
    if (!m) throw new Error("syntax");
    i += m[0].length;
    let n = Number(m[0]);
    if (peek() === "%") { i++; n /= 100; } /* 50% → 0.5 */
    return n;
  }

  try {
    const v = parseExpr();
    if (i !== s.length || !isFinite(v)) return null;
    return v;
  } catch (e) { return null; }
}

/* 1234.5 → «1 234,5» (ru) / “1,234.5” (en) — формат текущей локали */
function calcFormat(n) {
  if (!isFinite(n)) return "";
  const sign = n < 0 ? "−" : "";
  const raw = String(Number(Math.abs(n).toPrecision(12)));
  if (raw.includes("e")) return sign + raw;
  return sign + new Intl.NumberFormat(langTag(), { maximumFractionDigits: 12 }).format(Number(raw));
}

WIDGETS.push({
  id: "calc",
  name: "Калькулятор",
  icon: "calc",
  settings: [
    { type: "segment", key: "prec", label: "Знаков после запятой",
      options: [{ v: 0, t: "Авто" }, { v: 2, t: "2" }, { v: 4, t: "4" }] },
  ],
  render(body, w) {
    const KEYS = [
      ["C", "danger"], ["\u232B"], ["%", ""], ["\u00F7", "op"],
      ["7"], ["8"], ["9"], ["\u00D7", "op"],
      ["4"], ["5"], ["6"], ["\u2212", "op"],
      ["1"], ["2"], ["3"], ["+", "op"],
      ["0", "zero"], ["."], ["=", "eq"],
    ];

    body.innerHTML =
      '<div class="calc">' +
        '<div class="calc-disp" tabindex="0" role="group" aria-label="' + tr("Калькулятор") + '">' +
          '<div class="calc-expr"></div>' +
          '<div class="calc-res"></div>' +
        "</div>" +
        '<div class="calc-keys">' +
          KEYS.map(k =>
            '<button type="button" class="calc-key' + (k[1] ? " " + k[1] : "") +
            '" data-k="' + k[0] + '" aria-label="' + k[0] + '">' + k[0] + "</button>"
          ).join("") +
        "</div>" +
      "</div>";

    let expr = w.expr || "";
    let justEq = false;
    const exprEl = body.querySelector(".calc-expr");
    const resEl = body.querySelector(".calc-res");

    function paint() {
      exprEl.textContent = expr || "0";
      exprEl.classList.toggle("empty", !expr);
      const v = justEq ? null : calcEval(expr);
      const txt = v === null ? "" : calcFormat(w.prec > 0 ? Number(v.toFixed(w.prec)) : v);
      resEl.textContent = txt ? "= " + txt : "";
      resEl.classList.toggle("hidden", !txt);
    }

    const lastNum = () => expr.split(/[+\u2212\u00D7\u00F7%]/).pop();

    function press(k) {
      if (/^[0-9]$/.test(k)) {
        if (justEq) { expr = ""; justEq = false; }
        if (lastNum() === "0" && k !== "0") expr = expr.slice(0, -1);
        if ((expr.match(/[0-9]/g) || []).length >= 15) return;
        expr += k;
      } else if (k === ".") {
        if (justEq) { expr = ""; justEq = false; }
        if (lastNum().includes(".")) return;
        expr += lastNum() === "" ? "0." : ".";
      } else if (k === "C") {
        expr = ""; justEq = false;
      } else if (k === "\u232B") { /* ⌫ */
        if (justEq) justEq = false;
        expr = expr.slice(0, -1);
      } else if (k === "%") {
        if (justEq) justEq = false;
        if (!/[0-9]$/.test(expr)) return;
        expr += "%";
      } else if (k === "=") {
        const v = calcEval(expr);
        if (v === null || !expr) return;
        expr = calcFormat(w.prec > 0 ? Number(v.toFixed(w.prec)) : v);
        justEq = true;
      } else { /* операторы + − × ÷ */
        if (justEq) justEq = false;
        if (!expr) return;
        if (/[+\u2212\u00D7\u00F7]$/.test(expr)) expr = expr.slice(0, -1) + k;
        else expr += k;
      }
      w.expr = expr;
      saveCfg();
      paint();
    }

    body.querySelectorAll(".calc-key").forEach(b => {
      b.addEventListener("click", () => press(b.dataset.k));
    });

    /* Клавиатура — пока фокус внутри виджета */
    body.addEventListener("keydown", e => {
      if (e.target.closest(".calc-key") && (e.key === "Enter" || e.key === " ")) return;
      const k = e.key;
      if (/^[0-9.]$/.test(k)) press(k);
      else if (k === "+") press("+");
      else if (k === "-") press("\u2212");
      else if (k === "*") press("\u00D7");
      else if (k === "/") press("\u00F7");
      else if (k === "%") press("%");
      else if (k === "Enter" || k === "=") press("=");
      else if (k === "Backspace") press("\u232B");
      else if (k === "Escape" || k === "Delete") press("C");
      else return;
      e.preventDefault();
    });

    paint();
  },
});

/* ============================================================
   6. КОНВЕРТЕР ВАЛЮТ
   ============================================================ */
const CUR_CODES = [
  "USD", "EUR", "RUB", "GBP", "CNY", "JPY", "CHF", "CAD", "AUD", "NZD",
  "PLN", "UAH", "KZT", "BYN", "AMD", "GEL", "TRY", "AZN", "UZS", "KGS",
  "TJS", "TMT", "MDL", "INR", "KRW", "SGD", "HKD", "THB", "MYR", "IDR",
  "VND", "PKR", "BDT", "SEK", "NOK", "DKK", "CZK", "HUF", "RON", "BGN",
  "ILS", "SAR", "AED", "EGP", "ZAR", "BRL", "MXN", "ARS", "CLP", "COP",
];

let _curNames = null;
function curName(code) {
  if (_curNames === null) {
    try { _curNames = new Intl.DisplayNames([langTag()], { type: "currency" }); }
    catch (e) { _curNames = false; }
  }
  if (!_curNames) return code;
  let n = "";
  try { n = _curNames.of(code) || ""; } catch (e) { n = ""; }
  if (!n || n === code) return code;
  /* Intl в ru даёт «доллар США» — в списке с заглавной буквы */
  return n.charAt(0).toUpperCase() + n.slice(1);
}

/* «1 234,56» / «1234.56» / «.5» → число; null — мусор */
function curParseAmount(str) {
  const s = String(str == null ? "" : str).trim().replace(/\s+/g, "").replace(/,/g, ".");
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return isFinite(n) ? n : null;
}

/* Результат — через Intl, чтобы был символ валюты (₽, $, €).
   В части локалей (en-* для RUB, KZT, THB, TRY…) символа у валюты нет и Intl
   печатает ISO-код рядом с суммой: «RUB 8 282,12». Так быть не должно —
   в этом случае берём узкий символ («₽8 282,12»), он есть почти у всех.
   Если и узкого нет — оставляем код, но с пробелом. */
function curFormat(n, code, prec) {
  if (!isFinite(n)) return "";
  const opt = { style: "currency", currency: code };
  if (prec > 0) { opt.minimumFractionDigits = prec; opt.maximumFractionDigits = prec; }
  else { opt.minimumFractionDigits = 0; opt.maximumFractionDigits = 4; }
  try {
    let out = new Intl.NumberFormat(langTag(), opt).format(n);
    if (out.indexOf(code) >= 0) {
      try {
        const narrow = new Intl.NumberFormat(
          langTag(), Object.assign({}, opt, { currencyDisplay: "narrowSymbol" })
        ).format(n);
        if (narrow.indexOf(code) < 0) out = narrow;
      } catch (e2) { /* старый Intl без narrowSymbol — оставляем как есть */ }
    }
    return out;
  } catch (e) {
    return calcFormat(prec > 0 ? Number(n.toFixed(prec)) : n) + " " + code;
  }
}

/* Курс для строки «1 USD = 92,34 RUB» — без хвостов мусора */
function curRateFmt(r) {
  if (!isFinite(r)) return "";
  if (r >= 1000) return calcFormat(Number(r.toFixed(0)));
  if (r >= 1) return calcFormat(Number(r.toFixed(2)));
  return calcFormat(Number(r.toPrecision(4)));
}

/* Перерисовка без rerenderWidget — не ворёт фокус из поля суммы */
function curPaint() {
  const b = document.querySelector('.widget[data-widget="currency"] .w-body');
  if (b && b._curPaint) b._curPaint();
}

/* Курсы: open.er-api.com (без ключа), базовая валюта USD.
   Кэш в cfg.widgets.currency.cache, TTL — refreshMin часов (0 = вручную). */
async function fetchCurRates(force) {
  const w = cfg && cfg.widgets && cfg.widgets.currency;
  if (!w || _curLoading) return;
  const rates = w.cache && w.cache.rates;
  const have = !!(rates && rates.USD);
  if (!force) {
    const fresh = have && w.refreshMin > 0 &&
      Date.now() - (w.cache.fetchedAt || 0) < w.refreshMin * 3600000;
    if (fresh) return;
    if (!have && Date.now() - _curFailAt < 60000) return; /* после сбоя — не чаще раза в минуту */
    if (have && !(w.refreshMin > 0)) return;               /* «Вручную» — только по кнопке */
  }
  _curLoading = true;
  curPaint();
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD");
    const j = await res.json();
    if (!j || j.result !== "success" || !j.rates || !j.rates.USD) throw new Error("bad payload");
    w.cache = {
      rates: j.rates,
      fetchedAt: Date.now(),
      ts: j.time_last_update_unix || Math.floor(Date.now() / 1000),
    };
    _curFailAt = 0;
    saveCfg(true);
  } catch (e) {
    _curFailAt = Date.now(); /* сеть недоступна — показываем кэш, повтор через минуту */
  } finally {
    _curLoading = false;
    curPaint();
  }
}

WIDGETS.push({
  id: "currency",
  name: "Конвертер",
  icon: "exchange",
  settings: [
    { type: "segment", key: "prec", label: "Знаков после запятой",
      options: [{ v: 0, t: "Авто" }, { v: 2, t: "2" }, { v: 4, t: "4" }] },
    { type: "segment", key: "refreshMin", label: "Обновление курсов",
      options: [{ v: 0, t: "Вручную" }, { v: 6, t: "6 ч" }, { v: 24, t: "24 ч" }] },
  ],
  render(body, w) {
    if (_curMenuClose) { try { _curMenuClose(); } catch (e) {} }
    const codes = CUR_CODES.slice();
    [w.from, w.to].forEach(c => { if (c && codes.indexOf(c) < 0) codes.unshift(c); });

    body.innerHTML =
      '<div class="cur">' +
        '<input class="input cur-amt" type="text" inputmode="decimal" aria-label="' + tr("Сумма") + '">' +
        '<div class="cur-pair">' +
          '<div class="cur-selwrap">' +
            '<button type="button" class="cur-sel" data-kind="from" aria-haspopup="listbox" aria-expanded="false" aria-label="' + tr("Из какой валюты") + '">' +
              '<span class="cur-sel-val"></span><span class="cur-sel-caret">' + icon("chevron", 14) + "</span>" +
            "</button>" +
          "</div>" +
          '<button type="button" class="icon-btn tiny cur-swap" title="' + tr("Поменять местами") + '" aria-label="' + tr("Поменять местами") + '">' +
            icon("swap", 15) + "</button>" +
          '<div class="cur-selwrap">' +
            '<button type="button" class="cur-sel" data-kind="to" aria-haspopup="listbox" aria-expanded="false" aria-label="' + tr("В какую валюту") + '">' +
              '<span class="cur-sel-val"></span><span class="cur-sel-caret">' + icon("chevron", 14) + "</span>" +
            "</button>" +
          "</div>" +
        "</div>" +
        '<div class="cur-out">' +
          '<div class="cur-res"></div>' +
          '<div class="cur-meta"><span class="cur-rate"></span>' +
            '<button type="button" class="icon-btn tiny cur-refresh" title="' + tr("Обновить курс") + '">' +
              icon("refresh", 15) + "</button>" +
          "</div>" +
        "</div>" +
      "</div>";

    const amtEl = body.querySelector(".cur-amt");
    const pair = body.querySelector(".cur-pair");
    const fromBtn = body.querySelector('.cur-sel[data-kind="from"]');
    const toBtn = body.querySelector('.cur-sel[data-kind="to"]');
    const fromVal = fromBtn.querySelector(".cur-sel-val");
    const toVal = toBtn.querySelector(".cur-sel-val");
    const resEl = body.querySelector(".cur-res");
    const rateEl = body.querySelector(".cur-rate");
    const refreshEl = body.querySelector(".cur-refresh");

    if (!w.from) w.from = "USD";
    if (!w.to) w.to = "RUB";
    amtEl.value = curParseAmount(w.amount) !== null ? w.amount : "100";

    /* Код на кнопке, полное имя — в подсказке */
    const syncSel = () => {
      fromVal.textContent = w.from;
      toVal.textContent = w.to;
      fromBtn.title = curName(w.from);
      toBtn.title = curName(w.to);
    };
    syncSel();

    function paint() {
      const rates = (w.cache && w.cache.rates) || {};
      const amt = curParseAmount(amtEl.value);
      const rf = rates[w.from];
      const rt = rates[w.to];
      if (amt === null || !rf || !rt) {
        resEl.textContent = "—";
        resEl.classList.add("empty");
      } else {
        resEl.textContent = curFormat(amt / rf * rt, w.to, w.prec | 0);
        resEl.classList.remove("empty");
      }
      if (rf && rt) {
        rateEl.textContent = "1 " + w.from + " = " + curRateFmt(rt / rf) + " " + w.to;
        const ts = w.cache.ts;
        rateEl.title = ts > 0
          ? tr("Курс на {0}, обновлён в {1}",
            new Date(ts * 1000).toLocaleDateString(langTag()),
            new Date(ts * 1000).toLocaleTimeString(langTag(), { hour: "2-digit", minute: "2-digit" }))
          : "";
      } else {
        rateEl.textContent = tr("курсы пока не загружены");
        rateEl.title = "";
      }
      refreshEl.disabled = _curLoading;
      refreshEl.classList.toggle("loading", _curLoading);
    }
    body._curPaint = paint;

    amtEl.addEventListener("input", () => {
      w.amount = amtEl.value;
      saveCfg();
      paint();
    });
    amtEl.addEventListener("keydown", e => { if (e.key === "Enter") amtEl.blur(); });
    amtEl.addEventListener("blur", () => {
      if (curParseAmount(amtEl.value) === null) {
        amtEl.value = curParseAmount(w.amount) !== null ? w.amount : "0";
        w.amount = amtEl.value;
      }
      saveCfg(true);
      paint();
    });

    /* --- Выпадающий список: свой, в общем стиле (нативный popup на тёмной
           теме выглядит белым инородным окном). Живёт на body с position:fixed,
           т.к. у карточки виджета overflow:hidden. --- */
    let openKind = null;
    let menuEl = null;

    const closeMenu = () => {
      if (!openKind) return;
      openKind = null;
      fromBtn.setAttribute("aria-expanded", "false");
      toBtn.setAttribute("aria-expanded", "false");
      if (menuEl) { menuEl.remove(); menuEl = null; }
      document.removeEventListener("pointerdown", onDocDown, true);
      window.removeEventListener("resize", closeMenu);
      window.removeEventListener("scroll", onScroll, true);
      if (_curMenuClose === closeMenu) _curMenuClose = null;
    };

    const onDocDown = e => {
      if (menuEl && !menuEl.contains(e.target) &&
          !(e.target.closest && e.target.closest(".cur-sel"))) closeMenu();
    };
    const onScroll = e => {
      /* прокрутка внутри списка меню не должна его закрывать */
      if (menuEl && !menuEl.contains(e.target)) closeMenu();
    };

    const applyValue = (kind, code) => {
      if (kind === "from") w.from = code; else w.to = code;
      saveCfg(true);
      syncSel();
      paint();
    };

    const openMenu = kind => {
      closeMenu();
      openKind = kind;
      const btn = kind === "from" ? fromBtn : toBtn;
      const cur = kind === "from" ? w.from : w.to;
      btn.setAttribute("aria-expanded", "true");
      _curMenuClose = closeMenu;

      const menu = document.createElement("div");
      menu.className = "cur-menu";
      menu.setAttribute("role", "listbox");
      menu.setAttribute("aria-label", tr(kind === "from" ? "Из какой валюты" : "В какую валюту"));

      const find = document.createElement("input");
      find.className = "input cur-menu-find";
      find.type = "text";
      find.placeholder = tr("Поиск валюты…");
      find.setAttribute("aria-label", tr("Поиск валюты"));
      find.autocomplete = "off";

      const list = document.createElement("div");
      list.className = "cur-menu-list";

      menu.append(find, list);
      document.body.appendChild(menu);
      menuEl = menu;

      let items = [];
      let active = -1;

      const markActive = () => {
        items.forEach((it, i) => it.classList.toggle("active", i === active));
        if (items[active]) items[active].scrollIntoView({ block: "nearest" });
      };

      const build = () => {
        const q = find.value.trim().toLowerCase();
        list.innerHTML = "";
        items = [];
        codes.forEach(c => {
          const name = curName(c);
          if (q && c.toLowerCase().indexOf(q) < 0 && name.toLowerCase().indexOf(q) < 0) return;
          const it = document.createElement("button");
          it.type = "button";
          it.className = "cur-opt" + (c === cur ? " sel" : "");
          it.setAttribute("role", "option");
          it.setAttribute("aria-selected", c === cur ? "true" : "false");
          const codeEl = document.createElement("span");
          codeEl.className = "cur-opt-code";
          codeEl.textContent = c;
          const nameEl = document.createElement("span");
          nameEl.className = "cur-opt-name";
          nameEl.textContent = name;
          it.append(codeEl, nameEl);
          it.addEventListener("click", () => {
            applyValue(kind, c);
            closeMenu();
            btn.focus();
          });
          list.appendChild(it);
          items.push(it);
        });
        if (!items.length) {
          const em = document.createElement("div");
          em.className = "cur-menu-empty";
          em.textContent = tr("Ничего не найдено");
          list.appendChild(em);
          active = -1;
        } else {
          active = items.findIndex(it => it.classList.contains("sel"));
          if (active < 0) active = 0;
        }
        markActive();
      };

      build();
      find.addEventListener("input", build);

      menu.addEventListener("keydown", e => {
        if (e.key === "Escape") { e.preventDefault(); closeMenu(); btn.focus(); }
        else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          if (!items.length) return;
          active = (active + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
          markActive();
        } else if (e.key === "Enter") {
          e.preventDefault();
          if (items[active]) items[active].click();
        } else if (e.key === "Tab") closeMenu();
      });

      /* Позиция: под кнопкой, а если внизу не влезает — над ней;
         ширина — на всю пару (как у двух селектов вместе) */
      const r = btn.getBoundingClientRect();
      const pr = pair.getBoundingClientRect();
      menu.style.left = Math.round(pr.left) + "px";
      menu.style.width = Math.round(pr.width) + "px";
      const h = menu.offsetHeight;
      let top = r.bottom + 6;
      if (top + h > window.innerHeight - 6) {
        top = r.top - 6 - h;
        if (top < 6) top = Math.max(6, window.innerHeight - h - 6);
      }
      menu.style.top = Math.round(top) + "px";

      document.addEventListener("pointerdown", onDocDown, true);
      window.addEventListener("resize", closeMenu);
      window.addEventListener("scroll", onScroll, true);
      find.focus();
    };

    fromBtn.addEventListener("click", () => {
      if (openKind === "from") closeMenu(); else openMenu("from");
    });
    toBtn.addEventListener("click", () => {
      if (openKind === "to") closeMenu(); else openMenu("to");
    });

    body.querySelector(".cur-swap").addEventListener("click", () => {
      const t = w.from; w.from = w.to; w.to = t;
      syncSel();
      saveCfg(true);
      paint();
    });
    refreshEl.addEventListener("click", () => fetchCurRates(true));

    paint();
    fetchCurRates(false);
  },
  tick() {
    const w = cfg.widgets.currency;
    if (!w || !w.on || !(w.refreshMin > 0) || _curLoading) return;
    const rates = w.cache && w.cache.rates;
    const have = !!(rates && rates.USD);
    const stale = have
      ? Date.now() - (w.cache.fetchedAt || 0) > w.refreshMin * 3600000
      : true;
    if (stale && Date.now() - _curFailAt > 60000) fetchCurRates(false);
  },
});

/* ============================================================
   7. ТАЙМЕР
   ============================================================ */
function timerTotalSec(w) {
  const s = Number(w && w.totalSec);
  if (isFinite(s) && s > 0) return Math.min(99 * 3600, Math.round(s));
  return Math.max(1, Number(w && w.minutes) || 25) * 60; /* старый формат настроек */
}

function timerFormat(sec) {
  const s = Math.max(0, Math.round(sec));
  const hh = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return (hh ? hh + ":" : "") + mm + ":" + ss;
}

/* «25:00» / «1:05:00» / «90» (просто минуты) → секунды; null — ошибка ввода */
function parseTimerText(str) {
  const parts = String(str == null ? "" : str).trim().split(":").map(p => p.trim());
  if (!parts.length || parts.some(p => p !== "" && !/^\d+$/.test(p))) return null;
  let sec;
  if (parts.length === 1) sec = (Number(parts[0]) || 0) * 60;
  else if (parts.length === 2) sec = (Number(parts[0]) || 0) * 60 + (Number(parts[1]) || 0);
  else if (parts.length === 3) {
    sec = (Number(parts[0]) || 0) * 3600 + (Number(parts[1]) || 0) * 60 + (Number(parts[2]) || 0);
  } else return null;
  if (sec <= 0) return null;
  return Math.min(sec, 99 * 3600 + 59 * 60 + 59);
}

function timerBeep() {
  try {
    if (!_timerAudio) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      _timerAudio = new Ctx();
    }
    const ctx = _timerAudio;
    const now = ctx.currentTime;
    [0, 0.28].forEach((delay, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = i === 0 ? 880 : 1174;
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.22, now + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + 0.25);
    });
  } catch (e) {}
}

function timerPaint(w) {
  const card = document.querySelector('.widget[data-widget="timer"]');
  if (!card) return;
  const timeEl = card.querySelector(".tmr-time");
  const fill = card.querySelector(".tmr-fill");
  const toggle = card.querySelector('[data-act="toggle"]');
  const total = _timerState.total || timerTotalSec(w);
  const left = _timerState.running
    ? Math.max(0, Math.round((_timerState.endAt - Date.now()) / 1000))
    : _timerState.left;

  if (timeEl) timeEl.textContent = timerFormat(left);
  if (fill) fill.style.width = (total > 0 ? clamp(left / total, 0, 1) * 100 : 0) + "%";
  if (toggle) toggle.innerHTML = _timerState.running ? icon("pause", 15) + "<span>" + tr("Пауза") + "</span>" : icon("play", 15) + "<span>" + tr("Старт") + "</span>";
}

WIDGETS.push({
  id: "timer",
  name: "Таймер",
  icon: "timer",
  settings: [
    { type: "duration", key: "totalSec", label: "Длительность",
      hint: "Точно: часы, минуты и секунды — или время можно ввести прямо на виджете (клик по цифрам)" },
    { type: "toggle", key: "sound", label: "Звуковой сигнал" },
  ],
  render(body, w) {
    const total = timerTotalSec(w);
    if (!_timerState.running && (_timerState.left === 0 || _timerState.total !== total)) {
      _timerState.left = total;
      _timerState.finished = false;
    }
    _timerState.total = total;

    body.innerHTML =
      '<div class="tmr-time-wrap">' +
        '<div class="tmr-time" role="button" tabindex="0" title="' + tr("Клик — задать время вручную") + '"></div>' +
        '<div class="tmr-edits hidden" role="group" aria-label="' + tr("Длительность таймера") + '">' +
          '<label class="tmr-ebox"><input class="tmr-ein" data-u="h" type="number" min="0" max="99" ' +
            'inputmode="numeric" spellcheck="false" aria-label="' + tr("часов") + '"><span class="tmr-elbl">' + tr("ч") + "</span></label>" +
          '<label class="tmr-ebox"><input class="tmr-ein" data-u="m" type="number" min="0" max="99" ' +
            'inputmode="numeric" spellcheck="false" aria-label="' + tr("минут") + '"><span class="tmr-elbl">' + tr("мин") + "</span></label>" +
          '<label class="tmr-ebox"><input class="tmr-ein" data-u="s" type="number" min="0" max="99" ' +
            'inputmode="numeric" spellcheck="false" aria-label="' + tr("секунд") + '"><span class="tmr-elbl">' + tr("сек") + "</span></label>" +
        "</div>" +
      "</div>" +
      '<div class="tmr-bar"><div class="tmr-fill" style="width:100%"></div></div>' +
      '<div class="tmr-actions">' +
        '<button type="button" class="btn btn-accent" data-act="toggle"></button>' +
        '<button type="button" class="btn btn-ghost" data-act="reset">' + tr("Сброс") + "</button>" +
      "</div>";

    const timeEl = body.querySelector(".tmr-time");
    const editsEl = body.querySelector(".tmr-edits");
    const hIn = editsEl.querySelector('[data-u="h"]');
    const mIn = editsEl.querySelector('[data-u="m"]');
    const sIn = editsEl.querySelector('[data-u="s"]');
    const fields = [hIn, mIn, sIn];

    const showTime = () => {
      editsEl.classList.add("hidden");
      timeEl.classList.remove("hidden");
    };
    const startEdit = () => {
      const t = _timerState.total || timerTotalSec(w);
      hIn.value = Math.floor(t / 3600);
      mIn.value = Math.floor((t % 3600) / 60);
      sIn.value = t % 60;
      timeEl.classList.add("hidden");
      editsEl.classList.remove("hidden");
      hIn.focus();
      try { hIn.select(); } catch (e) {}
    };
    const cancelEdit = () => { showTime(); timerPaint(w); };
    const commitEdit = () => {
      if (editsEl.classList.contains("hidden")) return;
      /* Пока печатаем — ограничиваем: 9999 минут не бывает */
      let hh = clamp(Number(hIn.value) || 0, 0, 99);
      let mm = clamp(Number(mIn.value) || 0, 0, 99);
      let ss = clamp(Number(sIn.value) || 0, 0, 99);
      /* Избыток переносим в старшую единицу: 90 мин → 1:30:00 */
      mm += Math.floor(ss / 60); ss %= 60;
      hh += Math.floor(mm / 60); mm %= 60;
      hh = clamp(hh, 0, 99);
      const t = hh * 3600 + mm * 60 + ss;
      if (t <= 0) {
        showTime();
        timerPaint(w);
        toast(tr("Укажите время: часы, минуты или секунды"));
        return;
      }
      w.totalSec = t;
      saveCfg(true);
      _timerState.running = false;
      _timerState.left = t;
      _timerState.total = t;
      _timerState.finished = false;
      showTime();
      timerPaint(w);
      if (typeof syncTimerDurationEditor === "function") syncTimerDurationEditor();
    };

    /* Ввод: держим каждое поле в пределах 99, пока печатаем */
    fields.forEach(inp => inp.addEventListener("input", () => {
      if (Number(inp.value) > 99) inp.value = "99";
    }));

    timeEl.addEventListener("click", startEdit);
    timeEl.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); startEdit(); }
    });
    editsEl.addEventListener("keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); commitEdit(); }
      else if (e.key === "Escape") { e.preventDefault(); cancelEdit(); }
    });
    editsEl.addEventListener("focusout", e => {
      if (!editsEl.contains(e.relatedTarget)) commitEdit();
    });

    body.querySelector('[data-act="toggle"]').addEventListener("click", () => {
      if (_timerState.running) {
        _timerState.left = Math.max(0, Math.round((_timerState.endAt - Date.now()) / 1000));
        _timerState.running = false;
      } else {
        if (_timerState.left <= 0) _timerState.left = timerTotalSec(w);
        _timerState.endAt = Date.now() + _timerState.left * 1000;
        _timerState.running = true;
        _timerState.finished = false;
        if (w.sound && !_timerAudio) { try { _timerAudio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
      }
      timerPaint(w);
    });

    body.querySelector('[data-act="reset"]').addEventListener("click", () => {
      _timerState.running = false;
      _timerState.left = timerTotalSec(w);
      _timerState.total = _timerState.left;
      _timerState.finished = false;
      timerPaint(w);
    });

    timerPaint(w);
  },
  tick(w) {
    if (!_timerState.running) return;
    const left = Math.max(0, Math.round((_timerState.endAt - Date.now()) / 1000));
    _timerState.left = left;
    if (left <= 0) {
      _timerState.running = false;
      _timerState.finished = true;
      if (w.sound) timerBeep();
      toast(tr("Таймер завершён"));
      const card = document.querySelector('.widget[data-widget="timer"]');
      if (card) { card.classList.add("tmr-done"); setTimeout(() => card.classList.remove("tmr-done"), 3000); }
    }
    timerPaint(w);
  },
});
