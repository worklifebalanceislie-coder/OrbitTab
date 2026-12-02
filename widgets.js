/* ============================================================
   OrbitTab · widgets.js — система виджетов
   Часы, Календарь, Погода, Заметки, Цитата, Таймер
   ============================================================ */
"use strict";

const WIDGETS = [];
let _widgetTickerStarted = false;
const _calState = { offset: 0, dayKey: "" };
const _timerState = { left: 0, running: false, endAt: 0, total: 0, finished: false };
const _quoteState = { lastAt: 0 };
let _wxLoading = false;
let _wxFailAt = 0;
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

function renderWidgets() {
  const rail = document.getElementById("widget-rail");
  if (!rail || !cfg) return;
  rail.innerHTML = "";
  WIDGETS.forEach(def => { def._body = null; });

  /* Часы и погода живут над поиском (hero), остальные — в рельсе справа */
  const hero = document.getElementById("hero");
  const heroClock = document.getElementById("hero-clock");
  const heroWeather = document.getElementById("hero-weather");
  if (heroClock) heroClock.innerHTML = "";
  if (heroWeather) heroWeather.innerHTML = "";

  WIDGETS.forEach(def => {
    const w = cfg.widgets[def.id];
    if (!w || !w.on) return;

    const card = h("section", "widget widget-" + def.id);
    card.dataset.widget = def.id;
    card.innerHTML =
      '<div class="widget-head">' +
        '<span class="w-icon">' + icon(def.icon, 17) + "</span>" +
        '<span class="w-name">' + def.name + "</span>" +
      "</div>" +
      '<div class="w-body"></div>';

    const target = def.id === "clock" ? heroClock
                 : def.id === "weather" ? heroWeather
                 : rail;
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
  rail.classList.toggle("hidden", rail.children.length === 0);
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
    '<svg class="cw-analog" viewBox="0 0 160 160" role="img" aria-label="Аналоговые часы">' +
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
      const text = now.toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" });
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

    const title = view.toLocaleDateString("ru-RU", { month: "long", year: "numeric" });

    body.innerHTML =
      '<div class="cal-head">' +
        '<button type="button" class="cal-nav" data-dir="-1" aria-label="Предыдущий месяц">' + icon("chevronLeft", 14) + "</button>" +
        '<span class="cal-title">' + title + "</span>" +
        '<button type="button" class="cal-nav" data-dir="1" aria-label="Следующий месяц">' + icon("chevronRight", 14) + "</button>" +
      "</div>" +
      '<div class="cal-grid cal-dow">' + labels.map(l => "<span>" + l + "</span>").join("") + "</div>" +
      '<div class="cal-grid cal-days">' + cells + "</div>" +
      '<div class="cal-foot"><span class="cal-dot"></span> сегодня</div>';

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
  return WMO[code] || ["🌡", "Погода"];
}

async function fetchWeather() {
  const w = cfg.widgets.weather;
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
      if (!w.city) w.city = "Моё местоположение";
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

    if (w.lat == null) {
      body.innerHTML =
        '<div class="w-empty">' +
          '<div class="w-empty-icon">' + icon("location", 22) + "</div>" +
          "<p>Город не выбран</p>" +
          '<button type="button" class="btn btn-ghost" data-act="open-weather-settings">Выбрать город</button>' +
        "</div>";
      const b = body.querySelector("[data-act=open-weather-settings]");
      if (b) b.addEventListener("click", () => { openDrawer("weather"); });
      return;
    }

    if (!w.data) {
      body.innerHTML = '<div class="w-loading"><span class="spinner"></span> Загружаем погоду…</div>';
      fetchWeather();
      return;
    }

    const info = wmoInfo(w.data.code);
    const city = w.city || "Ваше местоположение";
    const t = w.data;
    const minmax = (t.min != null && t.max != null)
      ? '<span class="wx-chip">' + t.min + "° / " + t.max + "°</span>"
      : "";

    body.innerHTML =
      '<div class="wx-top">' +
        '<span class="wx-icon" aria-hidden="true">' + info[0] + "</span>" +
        '<div class="wx-main">' +
          '<div class="wx-temp">' + t.temp + "<span>" + unit + "</span></div>" +
          '<div class="wx-city" title="' + city + '">' + city + "</div>" +
        "</div>" +
      "</div>" +
      '<div class="wx-desc">' + info[1] + "</div>" +
      '<div class="wx-meta">' +
        '<span class="wx-chip">Ощущается ' + t.feels + "°</span>" +
        minmax +
        '<span class="wx-chip">💧 ' + t.humidity + "%</span>" +
        '<span class="wx-chip">💨 ' + t.wind + "</span>" +
      "</div>";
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
      '<textarea class="notes-area" spellcheck="true" placeholder="Быстрая заметка…&#10;Список дел, идеи, ссылки"></textarea>' +
      '<div class="notes-foot"><span class="notes-status">Сохранено</span></div>';

    const area = body.querySelector(".notes-area");
    const status = body.querySelector(".notes-status");
    area.value = w.text || "";
    if ((w.text || "").length) status.textContent = area.value.split("\n").length + " стр.";

    let timer = null;
    const persist = () => {
      w.text = area.value;
      status.textContent = w.autosave ? "Сохранено" : "Не сохранено (авто выкл.)";
      if (w.autosave) saveCfg();
    };
    area.addEventListener("input", () => {
      status.textContent = "Ввод…";
      if (timer) clearTimeout(timer);
      timer = setTimeout(persist, 500);
    });
    area.addEventListener("blur", () => {
      if (timer) clearTimeout(timer);
      w.text = area.value;
      status.textContent = "Сохранено";
      saveCfg(true);
    });
  },
});

/* ============================================================
   5. ЦИТАТА ДНЯ
   ============================================================ */
const QUOTES = [
  { t: "Техника — это когда вместо «ой, всё пропало» работает «а, теперь я знаю».", a: "Народная мудрость" },
  { t: "Лучший способ предсказать будущее — создать его.", a: "Питер Друкер" },
  { t: "Простота — это высшая степень совершенства.", a: "Леонардо да Винчи" },
  { t: "Не бойся тех, кто критикует работу, бойся тех, кто не делает ничего.", a: "Элизабет Боуэн" },
  { t: "Путешествие в тысячу миль начинается с одного шага.", a: "Лао-цзы" },
  { t: "Всё гениальное просто. И чрезвычайно просто.", a: "Антуан де Сент-Экзюпери" },
  { t: "Ошибка — это ещё один способ сделать что-то правильно.", a: "Генри Форд" },
  { t: "Цель без плана — это просто желание.", a: "Ларри Уилсон" },
  { t: "Код читают чаще, чем пишут.", a: "Роберт Мартин" },
  { t: "Оптимизируй после того, как заработает. Сначала — чтобы работало.", a: "Кент Бек" },
  { t: "Лучшее — враг хорошего.", a: "Вольтер" },
  { t: "Делай меньше, но лучше.", a: "Дитер Рамс" },
  { t: "Время — самый ценный ресурс, который нельзя вернуть.", a: "Уоррен Баффет" },
  { t: "Дисциплина — это мост между целями и достижениями.", a: "Джим Рон" },
  { t: "Сначала пойми, потом будь понятым.", a: "Стивен Кови" },
  { t: "Скука — это мать изобретательности.", a: "Жан Кокто" },
  { t: "Всё, что можно вообразить, реально.", a: "Пабло Пикассо" },
  { t: "Не откладывай на завтра то, что можно отложить на послезавтра.", a: "Марк Твен" },
  { t: "Знание — это сила. Но знание без действия — просто информация.", a: "Фрэнсис Бэкон" },
  { t: "Упрощай до предела, но не до примитивизма.", a: "Антуан де Сент-Экзюпери" },
  { t: "Каждый эксперт когда-то был новичком.", a: "Хелен Хейс" },
  { t: "Совершенство достигается не тогда, когда нечего добавить, а когда нечего убрать.", a: "Антуан де Сент-Экзюпери" },
];

WIDGETS.push({
  id: "quote",
  name: "Цитата",
  icon: "quote",
  settings: [
    { type: "segment", key: "autoMin", label: "Автосмена", options: [{ v: 0, t: "Выкл" }, { v: 15, t: "15 мин" }, { v: 30, t: "30 мин" }, { v: 60, t: "1 час" }] },
  ],
  render(body, w) {
    const idx = ((w.index || 0) % QUOTES.length + QUOTES.length) % QUOTES.length;
    const q = QUOTES[idx];
    body.innerHTML =
      '<blockquote class="q-text">«' + q.t + "»</blockquote>" +
      '<div class="q-foot"><span class="q-author">— ' + q.a + "</span>" +
      '<button type="button" class="icon-btn tiny" title="Другая цитата">' + icon("refresh", 15) + "</button></div>";
    body.querySelector(".icon-btn").addEventListener("click", () => {
      w.index = (idx + 1) % QUOTES.length;
      _quoteState.lastAt = Date.now();
      saveCfg(true);
      rerenderWidget("quote");
    });
  },
  tick(w) {
    if (!w.autoMin) return;
    if (Date.now() - (_quoteState.lastAt || 0) < w.autoMin * 60000) return;
    _quoteState.lastAt = Date.now();
    w.index = ((w.index || 0) + 1) % QUOTES.length;
    saveCfg();
    rerenderWidget("quote");
  },
});

/* ============================================================
   6. ТАЙМЕР
   ============================================================ */
function timerTotalSec(w) { return Math.max(1, Number(w.minutes) || 25) * 60; }

function timerFormat(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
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
  if (toggle) toggle.innerHTML = _timerState.running ? icon("pause", 15) + "<span>Пауза</span>" : icon("play", 15) + "<span>Старт</span>";
}

WIDGETS.push({
  id: "timer",
  name: "Таймер",
  icon: "timer",
  settings: [
    { type: "segment", key: "minutes", label: "Длительность", options: [{ v: 15, t: "15 мин" }, { v: 25, t: "25 мин" }, { v: 45, t: "45 мин" }, { v: 60, t: "1 час" }] },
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
      '<div class="tmr-time">' + timerFormat(_timerState.left) + "</div>" +
      '<div class="tmr-bar"><div class="tmr-fill" style="width:100%"></div></div>' +
      '<div class="tmr-actions">' +
        '<button type="button" class="btn btn-accent" data-act="toggle"></button>' +
        '<button type="button" class="btn btn-ghost" data-act="reset">Сброс</button>' +
      "</div>";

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
      toast("Таймер завершён");
      const card = document.querySelector('.widget[data-widget="timer"]');
      if (card) { card.classList.add("tmr-done"); setTimeout(() => card.classList.remove("tmr-done"), 3000); }
    }
    timerPaint(w);
  },
});
