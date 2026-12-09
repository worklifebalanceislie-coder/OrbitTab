/* ============================================================
   OrbitTab · core.js — хранилище, конфиг, темы, цвета, фон
   ============================================================ */
"use strict";

/* ------------------------------------------------------------
   1. Хранилище
   ------------------------------------------------------------ */
const LS = {
  get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch (e) {} },
  del(key) { try { localStorage.removeItem(key); } catch (e) {} },
};

const CFG_KEY = "orbitCfg";
const APP_VERSION = "1.5";

const DEFAULT_CFG = {
  version: 2,
  /* Язык интерфейса — код из реестра LANGS (см. i18n.js).
     Дефолт — английский (язык магазина); свои настройки сохраняются,
     обновления не меняют язык тем, кто уже пользовался расширением. */
  lang: "en",
  theme: "dark",
  accent: "#6c8cff",
  /* Строка поиска видна по умолчанию; подсказки выключены — их
     включают сами (настройки → Внешний вид), при включении Firefox
     запрашивает разрешение на передачу поисковых запросов */
  showSearch: true,
  searchSuggest: false,
  bg: "",
  bgName: "",
  tileShape: "square",
  /* Масштаб плиток (0.7…1.5) */
  tileScale: 1,
  tileColorMode: "auto",
  tileColor: "#4f7cff",
  siteColors: {},
  /* "column" — все рельс-виджеты справа; "split" — по сторонам (w.side) */
  railLayout: "split",
  /* Порядок виджетов в настройках и внутри рельсов */
  widgetOrder: ["clock", "calendar", "weather", "notes", "calc", "currency", "timer"],
  /* Слоты центра (над поиском): до двух виджетов в порядке слотов.
     Любой виджет можно поставить в центр перетаскиванием. */
  heroSlots: ["clock", "weather"],
  uiSections: {},
  /* Все виджеты выключены по умолчанию: чистая страница с плитками
     и поиском, виджеты пользователь включает сам в настройках */
  widgets: {
    clock:    { on: false, mode: "digital", h24: true, seconds: true, showDate: true },
    calendar: { on: false, weekStart: 1, side: "left" },
    weather:  { on: false, city: "", lat: null, lon: null, units: "c", refreshMin: 30, data: null, fetchedAt: 0 },
    notes:    { on: false, autosave: true, text: "", side: "right" },
    calc:     { on: false, prec: 0, expr: "", side: "left" },
    currency: { on: false, side: "right", amount: "100", from: "USD", to: "RUB",
                prec: 2, refreshMin: 24, cache: { rates: {}, fetchedAt: 0, ts: 0 } },
    timer:    { on: false, totalSec: 1500, sound: true, side: "right" },
  },
};

let cfg = null;
let _saveTimer = null;

function cloneDefaults() { return JSON.parse(JSON.stringify(DEFAULT_CFG)); }

function deepMerge(base, over) {
  const out = {};
  for (const k of Object.keys(base)) out[k] = base[k];
  for (const k of Object.keys(over || {})) {
    const v = over[k];
    const b = out[k];
    if (v && typeof v === "object" && !Array.isArray(v) &&
        b && typeof b === "object" && !Array.isArray(b)) {
      out[k] = deepMerge(b, v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

async function loadCfg() {
  let remote = null, legacyShape = null, legacyBg = null;
  try {
    if (typeof browser !== "undefined" && browser.storage && browser.storage.local) {
      const data = await browser.storage.local.get([CFG_KEY, "tileShape", "customBg"]);
      remote = data[CFG_KEY] || null;
      legacyShape = data.tileShape || null;
      legacyBg = data.customBg || null;
    }
  } catch (e) {}

  let local = null;
  const raw = LS.get("orbit_cfg");
  if (raw) { try { local = JSON.parse(raw); } catch (e) {} }

  const stored = remote || local;
  cfg = deepMerge(cloneDefaults(), stored || {});

  // Миграция настроек старых версий
  if (!stored || !stored.tileShape) {
    const s = legacyShape || LS.get("tile_shape");
    if (s) cfg.tileShape = s;
  }
  if (!stored || !("bg" in stored)) {
    const b = legacyBg || LS.get("custom_bg");
    if (b) cfg.bg = b;
  }
  if (!cfg.siteColors || typeof cfg.siteColors !== "object") cfg.siteColors = {};

  // Миграция: неизвестная форма плиток и некорректный масштаб
  const TILE_SHAPES = ["square", "circle", "hex", "orbit3d", "bubble"];
  if (!TILE_SHAPES.includes(cfg.tileShape)) cfg.tileShape = "square";
  cfg.tileScale = typeof cfg.tileScale === "number" && isFinite(cfg.tileScale)
    ? clamp(cfg.tileScale, 0.7, 1.5) : 1;

  // Миграция: неизвестный язык интерфейса
  if (!isLang(cfg.lang)) cfg.lang = BASE_LANG;

  // Миграция: город погоды раньше сохранялся уже переведённой строкой
  const wc = cfg.widgets && cfg.widgets.weather;
  if (wc && (wc.city === "Моё местоположение" || wc.city === "My location")) wc.city = "";

  // Миграция: переключатель «Колонка/По сторонам» убран — сторона и порядок
  // задаются перетаскиванием, поэтому всегда режим «По сторонам»
  cfg.railLayout = "split";

  // Миграция: порядок виджетов — полный список из дефолтов
  const wIds = Object.keys(DEFAULT_CFG.widgets);
  if (!Array.isArray(cfg.widgetOrder)) cfg.widgetOrder = [];
  /* Цитата заменена калькулятором — сохраняем позицию в порядке */
  cfg.widgetOrder = [...new Set(cfg.widgetOrder.map(x => (x === "quote" ? "calc" : x))
    .filter(x => wIds.includes(x)))];
  wIds.forEach(id => { if (!cfg.widgetOrder.includes(id)) cfg.widgetOrder.push(id); });
  /* Настройки удалённых виджетов (quote) убираем */
  Object.keys(cfg.widgets || {}).forEach(k => { if (!wIds.includes(k)) delete cfg.widgets[k]; });
  /* Конвертер валют ставим перед таймером, как в дефолтах */
  const ci = cfg.widgetOrder.indexOf("currency");
  const ti = cfg.widgetOrder.indexOf("timer");
  if (ci >= 0 && ti >= 0 && ci > ti) {
    cfg.widgetOrder.splice(ci, 1);
    cfg.widgetOrder.splice(ti, 0, "currency");
  }

  // Миграция: слоты центра. Раньше в центре жили только часы и погода
  // (флаг w.hero) — переносим их в новый список слотов.
  if (!stored || !Array.isArray(stored.heroSlots)) {
    cfg.heroSlots = ["clock", "weather"].filter(id => {
      const w = cfg.widgets && cfg.widgets[id];
      return !!w && w.hero !== false;
    });
  }
  cfg.heroSlots = (Array.isArray(cfg.heroSlots) ? cfg.heroSlots : [])
    .slice(0, 2)
    .filter((id, i, a) => id && wIds.includes(id) && a.indexOf(id) === i);

  // Миграция: таймер «минуты» → «секунды точно»
  const tw = stored && stored.widgets && stored.widgets.timer;
  if (tw && typeof tw.totalSec !== "number" && typeof tw.minutes === "number") {
    cfg.widgets.timer.totalSec = clamp(tw.minutes, 1, 99 * 60) * 60;
  }

  trimSiteColors();
  return cfg;
}

function trimSiteColors() {
  const keys = Object.keys(cfg.siteColors || {});
  if (keys.length <= 500) return;
  for (const k of keys.slice(0, keys.length - 500)) delete cfg.siteColors[k];
}

function saveCfg(immediate) {
  if (_saveTimer) { clearTimeout(_saveTimer); _saveTimer = null; }
  const write = () => {
    _saveTimer = null;
    trimSiteColors();
    LS.set("orbit_cfg", JSON.stringify(cfg));
    try {
      if (typeof browser !== "undefined" && browser.storage && browser.storage.local) {
        const p = browser.storage.local.set({ [CFG_KEY]: cfg });
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
    } catch (e) {}
  };
  if (immediate) write();
  else _saveTimer = setTimeout(write, 300);
}

/* ------------------------------------------------------------
   Согласия на передачу данных (Firefox built-in consent, FF 140+).
   optional-типы объявлены в manifest.json (data_collection_permissions):
   locationInfo — погода, searchTerms — подсказки поиска.
   Система согласий отсутствует на старых Firefox и на обычных
   страницах (тесты) — считаем передачу разрешённой, как и раньше.
   ------------------------------------------------------------ */
let _dcSystem = false;   /* подтверждена ли система согласий (getAll().data_collection) */
/* По умолчанию всё разрешено: значение становится «настоящим» только
   после того, как initDataConsent() увидел систему согласий */
const _dcGranted = { locationInfo: true, searchTerms: true };
/* Выданные host-права (origins из permissions.getAll()) — нужны для
   эндпоинтов подсказок: без них браузер блокирует fetch по CORS.
   Обновляется при старте и после каждого успешного запроса. */
let _dcOrigins = [];

/* Стартовая проверка (без запроса): ключ data_collection в ответе
   getAll() есть только в Firefox 140+ — по нему и определяем систему */
async function initDataConsent() {
  try {
    if (typeof browser === "undefined" || !browser.permissions || !browser.permissions.getAll) return;
    const p = await browser.permissions.getAll();
    if (p && Array.isArray(p.data_collection)) {
      _dcSystem = true;
      _dcGranted.locationInfo = p.data_collection.indexOf("locationInfo") >= 0;
      _dcGranted.searchTerms = p.data_collection.indexOf("searchTerms") >= 0;
    }
    if (p && Array.isArray(p.origins)) _dcOrigins = p.origins.slice();
  } catch (e) {}
}

/* Запросить согласие при необходимости. ВАЖНО: внутри функции нет
   await до самого request() — browser.permissions.request() разрешено
   вызывать только синхронно, внутри обработчика пользовательского
   действия (MDN), иначе Firefox отклоняет запрос без диалога.
   Поэтому вызывать ensureDataConsent() нужно прямо из клика/ввода,
   а не после await. Возвращает Promise<boolean>.
   origins (опционально) — host-права, которые нужно получить вместе с
   согласием одним диалогом (эндпоинты подсказок: без них браузер
   блокирует fetch по CORS; при обновлении Firefox не выдаёт новые
   host-права сам). */
function ensureDataConsent(type, origins) {
  if (!_dcSystem) return Promise.resolve(true);          /* системы нет — разрешено */
  const dataOk = !!_dcGranted[type];
  const needOrigins = (origins || []).filter(o => _dcOrigins.indexOf(o) < 0);
  if (dataOk && !needOrigins.length) return Promise.resolve(true); /* всё выдано */
  if (typeof browser === "undefined" || !browser.permissions || !browser.permissions.request) {
    return Promise.resolve(true);
  }
  const obj = {};
  if (!dataOk) obj.data_collection = [type];
  if (needOrigins.length) obj.origins = needOrigins;
  let req;
  try {
    req = browser.permissions.request(obj);
  } catch (e) {
    return Promise.resolve(false);
  }
  return Promise.resolve(req).then(ok => {
    ok = !!ok;
    if (ok) {
      if (!dataOk) _dcGranted[type] = true;
      needOrigins.forEach(o => { if (_dcOrigins.indexOf(o) < 0) _dcOrigins.push(o); });
    }
    return ok;
  }).catch(() => false);
}

/* ------------------------------------------------------------
   2. Цвета
   ------------------------------------------------------------ */
function clamp(n, a, b) { return Math.min(b, Math.max(a, n)); }

/* Сдвигаем элемент так, чтобы он встал на целые пиксели экрана.
   Позиция с дробной частью (например left:50% от нечётной ширины)
   заставляет браузер растрировать текст и иконки в полупикселе — они размываются. */
function snapToInt(el) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return;
  const dx = Math.round(r.x) - r.x;
  const dy = Math.round(r.y) - r.y;
  if (dx || dy) el.style.transform = "translate(" + dx + "px, " + dy + "px)";
  else el.style.transform = "";
}

/* Дробная позиция блока — вертикальное центрирование по нечётной высоте,
   padding при открытой панели настроек — растрирует текст и иконки в
   полупикселе. Выравниваем блоки страницы, от которых зависит положение
   плиток и рельсов. */
const PAGE_SNAP_SELECTORS = ["#bookmarks-grid", ".hero", "#search-form", "#widget-rail", "#widget-rail-left"];
function snapPageLayout() {
  const isBubble = typeof currentShape !== "undefined" && currentShape === "bubble";

  PAGE_SNAP_SELECTORS.forEach(sel => {
    const el = document.querySelector(sel);
    if (!el) return;
    if (isBubble) {
      el.style.transform = ""; // Снимаем родительский transform, чтобы не ломать сглаживание в Firefox
    } else {
      snapToInt(el);
    }
  });

  if (isBubble) return;

  /* Сцены выравниваем после блоков страницы — их отсчёт зависит от них */
  const grid = document.getElementById("bookmarks-grid");
  if (grid) {
    snapToInt(grid.querySelector(".orbit3d-scene"));
    snapToInt(grid.querySelector(".orbit-scene"));
  }
}

function normHex(value) {
  if (typeof value !== "string") return null;
  let v = value.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(v)) v = v.split("").map(c => c + c).join("");
  if (!/^[0-9a-fA-F]{6}$/.test(v)) return null;
  return "#" + v.toLowerCase();
}

function hexToRgb(hex) {
  const h = normHex(hex) || "#000000";
  return { r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) };
}

function rgbToHex(r, g, b) {
  const to = v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0");
  return "#" + to(r) + to(g) + to(b);
}

function mixHex(hex, target, t) {
  const a = hexToRgb(hex), b = hexToRgb(target);
  return rgbToHex(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t);
}

function shade(hex, amount) {
  return mixHex(hex, amount >= 0 ? "#ffffff" : "#000000", Math.abs(clamp(amount, -1, 1)));
}

function relLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrastText(hex, threshold) {
  return relLuminance(hex) > (threshold == null ? 0.42 : threshold) ? "#141821" : "#ffffff";
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return { h, s, l };
}

/* Градиент плитки из одного цвета */
function tileGradient(hex) {
  const c = normHex(hex) || "#4f7cff";
  return "linear-gradient(135deg, " + shade(c, 0.12) + " 0%, " + c + " 45%, " + shade(c, -0.3) + " 100%)";
}

/* ------------------------------------------------------------
   3. Тема интерфейса и фон страницы
   ------------------------------------------------------------ */
const BG_PRESETS = [
  { name: "Ночь",    value: "linear-gradient(135deg, #12131a, #1a1d2b 45%, #241a33)" },
  { name: "Индиго",  value: "linear-gradient(135deg, #1a1a2e, #16213e)" },
  { name: "Космос",  value: "linear-gradient(135deg, #2b1055, #7597de)" },
  { name: "Лес",     value: "linear-gradient(135deg, #134e5e, #71b280)" },
  { name: "Закат",   value: "linear-gradient(135deg, #3a1c71, #d76d77, #ffaf7b)" },
  { name: "Океан",   value: "linear-gradient(135deg, #1f4037, #99f2c8)" },
  { name: "Магма",   value: "linear-gradient(135deg, #42122b, #b3123c, #f77f00)" },
  { name: "Миднайт", value: "linear-gradient(140deg, #0f2027, #2c5364)" },
];

const ACCENT_PRESETS = [
  "#6c8cff", "#8b5cf6", "#ec4899", "#f43f5e", "#f59e0b",
  "#eab308", "#22c55e", "#14b8a6", "#06b6d4", "#3b82f6",
];

const TILE_COLOR_PRESETS = [
  "#4f7cff", "#8b5cf6", "#d946ef", "#ec4899", "#f43f5e", "#f97316",
  "#eab308", "#22c55e", "#14b8a6", "#0ea5e9", "#64748b", "#334155",
];

function isColorValue(v) {
  return typeof v === "string" && /^(#|rgb|hsl)/i.test(v.trim()) && !/gradient|url\(/i.test(v);
}

function cssBgValue(value) {
  if (!value) return "";
  if (/^data:image|^https?:|^blob:/i.test(value)) return 'url("' + value + '")';
  if (isColorValue(value)) return "linear-gradient(180deg, " + value + ", " + value + ")";
  return value; // готовый gradient
}

function applyTheme() {
  const root = document.documentElement;
  const accent = normHex(cfg.accent) || "#6c8cff";
  root.dataset.theme = (cfg.theme === "light" || cfg.theme === "glass") ? cfg.theme : "dark";
  root.style.setProperty("--accent", accent);
  const { r, g, b } = hexToRgb(accent);
  root.style.setProperty("--accent-rgb", r + "," + g + "," + b);
  root.style.setProperty("--accent-contrast", contrastText(accent, 0.5));
  applyBackground();
}

function applyBackground() {
  const body = document.body;
  if (!body) return;
  if (cfg.bg) body.style.setProperty("--page-bg", cssBgValue(cfg.bg));
  else body.style.removeProperty("--page-bg");
}

/* ------------------------------------------------------------
   4. Иконки (SVG)
   ------------------------------------------------------------ */
const ICONS = {
  gear: '<path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 00.12-.61l-1.92-3.32a.49.49 0 00-.59-.22l-2.39.96a7.05 7.05 0 00-1.62-.94l-.36-2.54a.48.48 0 00-.48-.41h-3.84a.48.48 0 00-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.49.49 0 00-.59.22L2.74 8.87a.49.49 0 00.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 00-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.49.49 0 00-.12-.61l-2.03-1.58zM12 15.6A3.6 3.6 0 1112 8.4a3.6 3.6 0 010 7.2z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  search: '<circle cx="11" cy="11" r="6.6"/><path d="M16 16l4.7 4.7"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  chevronLeft: '<path d="M15 6l-6 6 6 6"/>',
  chevronRight: '<path d="M9 6l6 6-6 6"/>',
  plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.3V12l3.3 2"/>',
  calendar: '<rect x="3.5" y="5.2" width="17" height="15.3" rx="2.6"/><path d="M3.5 9.8h17M8.2 3.2v3.6M15.8 3.2v3.6"/>',
  weather: '<path d="M7.2 18.5h9.6a4.1 4.1 0 000-8.2 5.6 5.6 0 00-10.7 1.4 3.4 3.4 0 001.1 6.8z"/><path d="M8.6 5.2l.7 1.5M4.4 8.4l1.5.6M14.6 4.6l-.7 1.5M17.9 7.9l-1.4.7"/>',
  notes: '<rect x="4.6" y="3.4" width="14.8" height="17.2" rx="2.6"/><path d="M8.2 8.2h7.6M8.2 12h7.6M8.2 15.8h4.8"/>',
  calc: '<rect x="5" y="3.4" width="14" height="17.2" rx="2.6"/><rect x="7.7" y="6.2" width="8.6" height="3.4" rx="1.2"/><circle cx="8.7" cy="13.4" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="13.4" r="1" fill="currentColor" stroke="none"/><circle cx="15.3" cy="13.4" r="1" fill="currentColor" stroke="none"/><circle cx="8.7" cy="16.8" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="16.8" r="1" fill="currentColor" stroke="none"/><circle cx="15.3" cy="16.8" r="1" fill="currentColor" stroke="none"/>',
  exchange: '<ellipse cx="12" cy="6.3" rx="7.5" ry="3"/><path d="M4.5 6.3v4.2c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3V6.3"/><path d="M4.5 10.5v4.2c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3v-4.2"/>',
  swap: '<path d="M4 9h13l-3.4-3.4M20 15H7l3.4 3.4"/>',
  timer: '<circle cx="12" cy="13.6" r="7.4"/><path d="M12 9.8v3.8l2.6 1.6M9.4 2.6h5.2M12 2.6v3.6"/>',
  upload: '<path d="M12 16.2V4.4M7.6 8.8L12 4.4l4.4 4.4M4.6 16.4v2.1a2 2 0 002 2h10.8a2 2 0 002-2v-2.1"/>',
  refresh: '<path d="M19.4 12a7.4 7.4 0 11-2.2-5.2M19.6 4.4v4.4h-4.4"/>',
  palette: '<circle cx="12" cy="12" r="7.6"/><path d="M12 4.4a7.6 7.6 0 010 15.2z" fill="currentColor" stroke="none"/>',
  trash: '<path d="M5 7h14M10 7V5.4A1.4 1.4 0 0111.4 4h1.2A1.4 1.4 0 0114 5.4V7M6.6 7l.8 12a2 2 0 002 1.9h5.2a2 2 0 002-1.9l.8-12"/>',
  play: '<path d="M7.5 5.6v12.8L18.5 12z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M9 5.5v13M15 5.5v13" stroke-width="2.6"/>',
  location: '<path d="M12 21s6.4-5.6 6.4-10.4A6.4 6.4 0 105.6 10.6C5.6 15.4 12 21 12 21z"/><circle cx="12" cy="10.4" r="2.4"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="2.6"/><circle cx="8.6" cy="10" r="1.6"/><path d="M4.2 17.2l4.6-4.6 3.4 3.4 3-3 4.6 4.6"/>',
  edit: '<path d="M4 20h4L19.4 8.6a2.1 2.1 0 00-3-3L5 17v3z"/><path d="M14.6 7.6l2.9 2.9"/>',
};

function icon(name, size) {
  const s = size || 18;
  return '<svg class="ic ic-' + name + '" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" ' +
    'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ' +
    'aria-hidden="true">' + (ICONS[name] || "") + "</svg>";
}

/* ------------------------------------------------------------
   5. Мелкие утилиты UI
   ------------------------------------------------------------ */
/* Экранирование текста из внешних/пользовательских источников
   (названия городов из API, текст пользователя) для innerHTML */
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function h(tag, cls, html) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (html != null) el.innerHTML = html;
  return el;
}

function mapLimit(items, limit, worker) {
  const queue = items.slice();
  const runners = Array.from({ length: Math.max(1, Math.min(limit, queue.length)) }, async () => {
    while (queue.length) {
      const item = queue.shift();
      try { await worker(item); } catch (e) {}
    }
  });
  return Promise.all(runners);
}

let _toastTimer = null;
function toast(msg) {
  let t = document.getElementById("toast");
  if (!t) { t = h("div", "toast hidden"); t.id = "toast"; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.remove("hidden");
  if (_toastTimer) clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => t.classList.add("hidden"), 2600);
}

/* ------------------------------------------------------------
   6. Авто-цвет плитки: цвет из иконки сайта (фавиконки)
   Прямая загрузка часто блокируется CORS, поэтому используется
   изображение-прокси images.weserv.nl (отдаёт заголовок ACAO *).
   ------------------------------------------------------------ */
function faviconSources(url) {
  let origin = "", host = "";
  try {
    const u = new URL(url);
    origin = u.origin;
    host = u.hostname;
  } catch (e) { return []; }
  if (!host) return [];
  const list = [
    "https://icons.duckduckgo.com/ip3/" + host + ".ico",
    "https://www.google.com/s2/favicons?domain=" + encodeURIComponent(host) + "&sz=64",
  ];
  if (origin) list.push(origin + "/favicon.ico");
  return list;
}

function viaProxy(src) {
  return "https://images.weserv.nl/?url=" + encodeURIComponent(src) + "&output=png&w=96&h=96&fit=inside";
}

function loadImage(src, timeoutMs) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => { try { img.src = ""; } catch (e) {} reject(new Error("timeout")); }, timeoutMs || 7000);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); reject(new Error("load")); };
    img.src = src;
  });
}

function imageToData(img) {
  const size = 48;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, size, size);
  return ctx.getImageData(0, 0, size, size); // может бросить SecurityError
}

/* Доминирующий «фирменный» цвет из пикселей иконки */
function dominantColor(data) {
  if (!data) return null;
  const px = data.data;
  const bins = new Map();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 160) continue;
    const r = px[i], g = px[i + 1], b = px[i + 2];
    if (r > 242 && g > 242 && b > 242) continue;   // белая подложка
    if (r < 18 && g < 18 && b < 18) continue;      // чёрная подложка
    const { s, l } = rgbToHsl(r, g, b);
    if (s < 0.06 && (l < 0.18 || l > 0.88)) continue; // бесцветный шум
    const key = (r >> 4) + "," + (g >> 4) + "," + (b >> 4);
    let bin = bins.get(key);
    if (!bin) { bin = { r: 0, g: 0, b: 0, n: 0, sat: 0, lum: 0 }; bins.set(key, bin); }
    bin.r += r; bin.g += g; bin.b += b; bin.n++; bin.sat += s; bin.lum += l;
  }
  if (!bins.size) return null;

  let best = null, bestScore = -1;
  bins.forEach(bin => {
    const sat = bin.sat / bin.n;
    const lum = bin.lum / bin.n;
    const score = Math.sqrt(bin.n) * (0.35 + sat * 1.7) * (lum > 0.1 && lum < 0.95 ? 1 : 0.22);
    if (score > bestScore) { bestScore = score; best = bin; }
  });
  if (!best) return null;

  let hex = rgbToHex(best.r / best.n, best.g / best.n, best.b / best.n);
  const l = relLuminance(hex);
  if (l < 0.09) hex = shade(hex, 0.3);
  else if (l > 0.9) hex = shade(hex, -0.3);
  return hex;
}

async function detectSiteColor(url) {
  const sources = faviconSources(url);
  if (!sources.length) return null;

  // 1) Через прокси (с CORS) — обычно работает с первого раза
  for (const src of sources) {
    try {
      const img = await loadImage(viaProxy(src), 8000);
      const color = dominantColor(imageToData(img));
      if (color) return color;
    } catch (e) {}
  }
  // 2) Прямая загрузка — для серверов, отдающих ACAO
  for (const src of sources) {
    try {
      const img = await loadImage(src, 5000);
      const color = dominantColor(imageToData(img));
      if (color) return color;
    } catch (e) {}
  }
  return null;
}