/* ============================================================
   OrbitTab · newtab.js — поиск, плитки, настройки, инициализация
   ============================================================ */
"use strict";

/* ============================================================
   1. ПОИСК
   ============================================================ */
const engineBtn = document.getElementById("engine-btn");
const currentEngineIcon = document.getElementById("current-engine-icon");
const currentEngineLetter = document.getElementById("current-engine-letter");
const engineDropdown = document.getElementById("engine-dropdown");
const searchInput = document.getElementById("search-input");
const suggestMenu = document.getElementById("suggest-menu");

let currentEngineName = "Google";

const ENGINE_SEARCH_URL = [
  { match: "yandex", url: "https://yandex.com/search/?text=" },
  { match: "duck", url: "https://duckduckgo.com/?q=" },
  { match: "bing", url: "https://www.bing.com/search?q=" },
  { match: "google", url: "https://www.google.com/search?q=" },
  { match: "wiki", url: "https://{wiki}.wikipedia.org/w/index.php?search=" },
  { match: "github", url: "https://github.com/search?q=" },
  { match: "brave", url: "https://search.brave.com/search?q=" },
  { match: "ecosia", url: "https://www.ecosia.org/search?q=" },
  { match: "startpage", url: "https://www.startpage.com/sp/search?query=" },
  { match: "qwant", url: "https://www.qwant.com/?q=" },
  { match: "mail", url: "https://go.mail.ru/search?q=" },
];

/* Эндпоинты автодополнения для подсказок. Введённый префикс уходит
   выбранному поисковику — передача объявлена в манифесте
   (optional: searchTerms), а доступ к самим эндпоинтам — в
   optional_host_permissions; и то и другое запрашивается одним согласием
   Firefox при включении (настройки → Внешний вид → «Подсказки поиска»).
   У поисковиков без публичного эндпоинта подсказки не показываются. */
const ENGINE_SUGGEST = [
  { match: "google", url: "https://suggestqueries.google.com/complete/search?client=firefox&hl={lang}&q=", type: "pair" },
  { match: "duck", url: "https://duckduckgo.com/ac/?q=", type: "ddg" },
  { match: "yandex", url: "https://suggest.yandex.ru/suggest-ff.cgi?part=", type: "pair" },
  { match: "wiki", url: "https://{wiki}.wikipedia.org/w/api.php?action=opensearch&limit=8&format=json&search=", type: "pair" },
  { match: "bing", url: "https://api.bing.com/osjson.aspx?query=", type: "pair" },
];

/* Host-права на эндпоинты подсказок (optional_host_permissions в манифесте):
   без них браузер блокирует запрос по CORS. Запрашиваются одним диалогом
   вместе с согласием searchTerms при включении подсказок. */
const SUGGEST_ORIGINS = [
  "https://suggestqueries.google.com/*",
  "https://duckduckgo.com/*",
  "https://suggest.yandex.ru/*",
  "https://api.bing.com/*",
  "https://*.wikipedia.org/*",
];

function matchEngine(list, name) {
  const lower = String(name || "").toLowerCase();
  return list.find(e => lower.includes(e.match)) || null;
}

/* Иконки поисковиков — только локальные: Firefox отдаёт favIconUrl
   (data:URL) из browser.search. Сторонние сервисы фавиконок не
   используем — не нужно передавать список поисковиков третьим лицам
   (правила AMO о передаче данных). */

function engineLetter(name) {
  return (String(name || "?").trim()[0] || "?").toUpperCase();
}

/* Устанавливает иконку, перебирая список URL при ошибках загрузки */
function setEngineIcon(srcs, name) {
  const list = Array.isArray(srcs) ? srcs : (srcs ? [srcs] : []);
  currentEngineLetter.textContent = engineLetter(name);
  let i = 0;

  const tryNext = () => {
    if (i >= list.length) {
      currentEngineIcon.hidden = true;
      currentEngineIcon.removeAttribute("src");
      currentEngineLetter.hidden = false;
      return;
    }
    currentEngineIcon.hidden = false;
    currentEngineLetter.hidden = true;
    currentEngineIcon.src = list[i++];
  };

  currentEngineIcon.onerror = tryNext;
  tryNext();
}

function makeEngineIcon(eng) {
  const wrap = h("span", "engine-ico");
  const img = document.createElement("img");
  img.alt = "";
  const letter = h("span", "engine-letter", engineLetter(eng.name));
  letter.hidden = true;

  const list = (eng.favIconUrl ? [eng.favIconUrl] : [])
    .filter((v, i, a) => v && a.indexOf(v) === i);
  let i = 0;

  const tryNext = () => {
    if (i >= list.length) {
      img.hidden = true;
      letter.hidden = false;
      return;
    }
    img.hidden = false;
    letter.hidden = true;
    img.src = list[i++];
  };

  if (list.length) {
    img.addEventListener("error", tryNext);
    tryNext();
  } else {
    img.hidden = true;
    letter.hidden = false;
  }
  wrap.append(img, letter);
  return wrap;
}

function selectEngine(engineObj) {
  if (!engineObj) return;
  currentEngineName = engineObj.name;
  setEngineIcon(engineObj.favIconUrl ? [engineObj.favIconUrl] : [], engineObj.name);
  engineBtn.title = tr("Поисковик: {0}", engineObj.name);
  searchInput.placeholder = tr("Поиск в {0}…", engineObj.name);
  try { hideSuggest(); } catch (e) {}   /* у другого поисковика свой эндпоинт */
  engineDropdown.querySelectorAll(".engine-item").forEach(item => {
    item.classList.toggle("active", item.dataset.name === engineObj.name);
  });
}

async function initSearchEngines() {
  let engines = [];
  let savedEngineName = null;

  try {
    if (typeof browser !== "undefined" && browser.search && browser.search.get) {
      engines = await browser.search.get();
      const savedData = await browser.storage.local.get("selectedEngine");
      savedEngineName = savedData.selectedEngine;
    }
  } catch (e) {}

  if (!engines || engines.length === 0) {
    engines = [
      { name: "Google", isDefault: true, favIconUrl: "" },
      { name: "DuckDuckGo", isDefault: false, favIconUrl: "" },
      { name: "Yandex", isDefault: false, favIconUrl: "" },
    ];
  }

  engineDropdown.innerHTML = "";
  let activeEngine = engines[0];

  engines.forEach(eng => {
    if (savedEngineName && eng.name === savedEngineName) activeEngine = eng;
    else if (!savedEngineName && eng.isDefault) activeEngine = eng;

    const item = h("button", "engine-item");
    item.type = "button";
    item.dataset.name = eng.name;
    item.setAttribute("role", "option");
    item.append(makeEngineIcon(eng), h("span", "", eng.name));

    item.addEventListener("click", async () => {
      selectEngine(eng);
      engineDropdown.classList.add("hidden");
      engineBtn.setAttribute("aria-expanded", "false");
      searchInput.focus();
      try {
        if (typeof browser !== "undefined" && browser.storage) {
          await browser.storage.local.set({ selectedEngine: eng.name });
        }
      } catch (e) {}
    });

    engineDropdown.appendChild(item);
  });

  selectEngine(activeEngine);
}

engineBtn.addEventListener("click", e => {
  e.stopPropagation();
  const open = engineDropdown.classList.toggle("hidden");
  engineBtn.setAttribute("aria-expanded", String(!open));
});

document.addEventListener("click", e => {
  const selector = document.getElementById("engine-selector");
  if (selector && !selector.contains(e.target)) {
    engineDropdown.classList.add("hidden");
    engineBtn.setAttribute("aria-expanded", "false");
  }
});

document.getElementById("search-form").addEventListener("submit", function (e) {
  e.preventDefault();
  hideSuggest();
  const query = searchInput.value.trim();
  if (!query) return;

  if (typeof browser !== "undefined" && browser.search && browser.search.search) {
    Promise.resolve(browser.search.search({ query: query, engine: currentEngineName }))
      .catch(() => { window.location.href = fallbackSearchUrl(query); });
  } else {
    window.location.href = fallbackSearchUrl(query);
  }
});

function fallbackSearchUrl(query) {
  const hit = matchEngine(ENGINE_SEARCH_URL, currentEngineName);
  const base = hit ? hit.url : "https://duckduckgo.com/?q=";
  /* {wiki} — википедия на текущем языке интерфейса */
  return base.replace("{wiki}", wikipediaLang()) + encodeURIComponent(query);
}

/* ============================================================
   ПОДСКАЗКИ ПОИСКА
   Работают только при cfg.searchSuggest (настройки → Внешний вид →
   «Подсказки поиска»; при включении Firefox запрашивает согласие
   searchTerms). Настройку «показывать подсказки» самого Firefox
   расширениям не отдают (API нет), поэтому переключатель свой.
   ============================================================ */
let _suggestTimer = null;
let _suggestSeq = 0;
let _suggestItems = [];
let _suggestActive = -1;

const SUGGEST_ICON =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
  '<circle cx="11" cy="11" r="6.6"/><path d="M16 16l4.7 4.7"/></svg>';

function hideSuggest() {
  clearTimeout(_suggestTimer);
  if (!suggestMenu) return;
  suggestMenu.classList.add("hidden");
  suggestMenu.innerHTML = "";
  _suggestItems = [];
  _suggestActive = -1;
}

function suggestEndpoint(query) {
  const hit = matchEngine(ENGINE_SUGGEST, currentEngineName);
  if (!hit) return null;
  const url = hit.url
    .replace("{wiki}", wikipediaLang())
    .replace("{lang}", (cfg && cfg.lang) || "en");
  return { url: url + encodeURIComponent(query), type: hit.type };
}

async function fetchSuggestions(q) {
  const ep = suggestEndpoint(q);
  if (!ep || !_dcGranted.searchTerms) return null;
  try {
    const res = await fetch(ep.url);
    if (!res.ok) return null;
    const j = await res.json();
    let list = [];
    if (ep.type === "ddg") {
      list = Array.isArray(j) ? j.map(x => x && x.phrase).filter(Boolean) : [];
    } else if (Array.isArray(j) && Array.isArray(j[1])) {
      list = j[1].filter(x => typeof x === "string");
    }
    return list.slice(0, 8);
  } catch (e) {
    return null;   /* CORS или сеть — подсказок нет, молча */
  }
}

function renderSuggest(items) {
  if (!items || !items.length) { hideSuggest(); return; }
  suggestMenu.innerHTML = "";
  _suggestItems = items;
  _suggestActive = -1;
  items.forEach(text => {
    const b = h("button", "suggest-item", SUGGEST_ICON);
    b.type = "button";
    b.setAttribute("role", "option");
    const label = h("span", "suggest-text");
    label.textContent = text;   /* внешний текст — только через textContent */
    b.appendChild(label);
    /* mousedown не даёт инпуту потерять фокус до клика */
    b.addEventListener("mousedown", e => e.preventDefault());
    b.addEventListener("click", () => {
      searchInput.value = text;
      hideSuggest();
      document.getElementById("search-form").requestSubmit();
    });
    suggestMenu.appendChild(b);
  });
  suggestMenu.classList.remove("hidden");
}

searchInput.addEventListener("input", () => {
  clearTimeout(_suggestTimer);
  const q = searchInput.value.trim();
  if (!cfg.searchSuggest || q.length < 2) { hideSuggest(); return; }
  _suggestTimer = setTimeout(async () => {
    const seq = ++_suggestSeq;
    const items = await fetchSuggestions(q);
    if (seq !== _suggestSeq) return;                  /* устаревший ответ */
    if (document.activeElement !== searchInput) { hideSuggest(); return; }
    renderSuggest(items);
  }, 160);
});

searchInput.addEventListener("keydown", e => {
  if (suggestMenu.classList.contains("hidden")) return;
  const n = _suggestItems.length;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    _suggestActive += e.key === "ArrowDown" ? 1 : -1;
    if (_suggestActive >= n) _suggestActive = 0;
    if (_suggestActive < 0) _suggestActive = n - 1;
    Array.from(suggestMenu.children).forEach((el, i) =>
      el.classList.toggle("active", i === _suggestActive));
    const act = suggestMenu.children[_suggestActive];
    if (act && act.scrollIntoView) act.scrollIntoView({ block: "nearest" });
  } else if (e.key === "Enter" && _suggestActive >= 0) {
    e.preventDefault();
    searchInput.value = _suggestItems[_suggestActive];
    hideSuggest();
    document.getElementById("search-form").requestSubmit();
  } else if (e.key === "Escape") {
    hideSuggest();
  }
});

searchInput.addEventListener("blur", () => { setTimeout(hideSuggest, 120); });

/* Строка поиска включается/выключается в настройках */
function applySearchVisibility() {
  const form = document.getElementById("search-form");
  if (form) form.classList.toggle("hidden", cfg.showSearch === false);
}

/* ============================================================
   2. ЦВЕТА ПЛИТОК
   ============================================================ */
function generateTileGradient(str) {
  let hash = 0;
  for (let i = 0; i < String(str).length; i++) {
    hash = String(str).charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue1 = Math.abs(hash % 360);
  const hue2 = (hue1 + 45) % 360;
  return "linear-gradient(135deg, hsl(" + hue1 + ", 65%, 46%), hsl(" + hue2 + ", 70%, 32%))";
}

function effectiveTileColor(site) {
  if (site && site.color) return normHex(site.color);
  if (cfg.tileColorMode === "custom") return normHex(cfg.tileColor);
  const auto = cfg.siteColors[site ? site.url : ""];
  return auto ? normHex(auto) : null;
}

function tileBackground(site) {
  const color = effectiveTileColor(site);
  return color ? tileGradient(color) : generateTileGradient(site.url);
}

function tileTextColor(site) {
  const color = effectiveTileColor(site);
  if (!color) return "#ffffff";
  return contrastText(shade(color, -0.08), 0.4);
}

function applyTileVars(el, site) {
  const color = effectiveTileColor(site);
  const text = tileTextColor(site);
  el.style.setProperty("--tile-text", text);
  el.style.setProperty("--tile-shadow", text === "#ffffff" ? "0 1px 3px rgba(0,0,0,.45)" : "none");
  el.style.background = tileBackground(site);
}

const colorFailures = {};
let colorScanRunning = false;

function applyColorToTiles(siteUrl) {
  const site = sites.find(s => s.url === siteUrl);
  if (!site) return;
  document.querySelectorAll("#bookmarks-grid .tile[data-site-url]").forEach(el => {
    if (el.dataset.siteUrl === siteUrl) applyTileVars(el, site);
  });
}

async function ensureSiteColors() {
  if (!cfg || colorScanRunning) return;
  const pending = sites.filter(s => !cfg.siteColors[s.url] && !colorFailures[s.url]);
  if (!pending.length) return;

  colorScanRunning = true;
  try {
    await mapLimit(pending, 4, async site => {
      const color = await detectSiteColor(site.url);
      if (color) {
        cfg.siteColors[site.url] = color;
        applyColorToTiles(site.url);
      } else {
        colorFailures[site.url] = 1;
      }
    });
    saveCfg();
  } finally {
    colorScanRunning = false;
  }
}

/* ============================================================
   3. ЗАКЛАДКИ: ХРАНИЛИЩЕ
   ============================================================ */
const defaultSites = [
  { title: "YouTube", url: "https://youtube.com" },
  { title: "Google", url: "https://google.com" },
  { title: "GitHub", url: "https://github.com" },
  { title: "Wikipedia", url: "https://wikipedia.org" },
];

let sites = [];
let currentShape = "square";

function makeSiteId() {
  return "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function normalizeSites(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).filter(s => s && s.url).map(s => {
    /* Дубликаты id недопустимы: два сайта с одним ключом делят одно
       состояние орбиты и садятся друг на друга точь-в-точь */
    let id = s.id || makeSiteId();
    if (seen.has(id)) id = makeSiteId();
    seen.add(id);
    const out = { id, title: s.title || s.url, url: s.url };
    if (s.color) out.color = normHex(s.color) || null;
    if (!out.color) delete out.color;
    return out;
  });
}

async function loadSites() {
  let loaded = null;
  try {
    if (typeof browser !== "undefined" && browser.storage) {
      const data = await browser.storage.local.get("sites");
      if (data.sites) loaded = data.sites;
    }
  } catch (e) {}

  if (!loaded) {
    try {
      const raw = LS.get("custom_sites");
      if (raw) loaded = JSON.parse(raw);
    } catch (e) {}
  }

  sites = normalizeSites(loaded && loaded.length ? loaded : defaultSites);
  renderSites();
}

async function saveSites() {
  renderSites();
  try { LS.set("custom_sites", JSON.stringify(sites)); } catch (e) {}
  try {
    if (typeof browser !== "undefined" && browser.storage) {
      const p = browser.storage.local.set({ sites });
      if (p && typeof p.catch === "function") p.catch(() => {});
    }
  } catch (e) {}
}

/* ============================================================
   4. МОДАЛКА ДОБАВЛЕНИЯ САЙТА
   ============================================================ */
let newSiteColor = null;
let editingSiteId = null;

/* Открытие модалки: без аргумента — добавление, с сайтом — редактирование */
function openAddModal(site) {
  const isEdit = !!(site && site.id);
  const modal = document.getElementById("add-modal");
  editingSiteId = isEdit ? site.id : null;
  modal.classList.remove("hidden");
  modal.querySelector("h3").textContent = tr(isEdit ? "Редактировать сайт" : "Добавить сайт");
  document.getElementById("site-title").value = isEdit ? (site.title || "") : "";
  document.getElementById("site-url").value = isEdit ? (site.url || "") : "";
  newSiteColor = isEdit ? (site.color || null) : null;
  buildTileColorPicker(document.getElementById("site-color"), {
    get: () => newSiteColor,
    set: v => { newSiteColor = v; },
  });
  document.getElementById(isEdit ? "site-url" : "site-title").focus();
}

function closeAddModal() {
  const modal = document.getElementById("add-modal");
  modal.classList.add("hidden");
  modal.querySelector("h3").textContent = tr("Добавить сайт");
  document.getElementById("site-title").value = "";
  document.getElementById("site-url").value = "";
  newSiteColor = null;
  editingSiteId = null;
}

/* ============================================================
   5. ПЕРЕТАСКИВАНИЕ ПЛИТОК (2D) И FLIP-АНИМАЦИЯ
   ============================================================ */
let draggedIndex = null;
let isSwapping = false;
const iconCache = {};

/* Плавная перестановка плиток — «догоняющий» rAF-цикл.
   Почему не transition/WAAPI: при живом перетаскивании свапы идут
   каждые ~140мс, и каждый перезапуск анимации сбрасывал скорость
   заново — плитка тормозила и снова разгонялась, что выглядело как
   дёрганые «прыжки по пикселю». Здесь смещение переносится на новый
   элемент после пересборки сетки и экспоненциально сходится к нулю:
   скорость сохраняется между свапами, движение непрерывное. */
let _flipLoop = null;
let _flipLastT = 0;
const _flipOffsets = new Map();   /* el -> { x, y } — текущее смещение */

function _flipApply(el, off) {
  /* Всегда через `translate`: покачивание пузырьков живёт на transform,
     ховер у пузырьков — на translate/scale, у остальных — на transform.
     Inline-translate перекрывает ховер на время погони и складывается
     с покачиванием; после очистки всё возвращается из CSS */
  el.style.translate = off.x.toFixed(2) + "px " + off.y.toFixed(2) + "px";
}

function _flipTick(now) {
  const dt = _flipLastT ? Math.min(64, now - _flipLastT) : 16;
  _flipLastT = now;
  const k = 1 - Math.exp(-dt / 65);   /* τ≈65мс: быстрый старт, мягкая посадка */
  for (const [el, off] of _flipOffsets) {
    if (!el.isConnected) { _flipOffsets.delete(el); continue; }
    off.x *= 1 - k;
    off.y *= 1 - k;
    if (Math.abs(off.x) < 0.15 && Math.abs(off.y) < 0.15) {
      /* Достигли цели — снимаем inline-стили, чтобы ховер и анимация
         покачивания снова шли из CSS, а не «залипли» */
      el.style.translate = "";
      el.style.transform = "";
      el.style.transition = "";
      _flipOffsets.delete(el);
    } else {
      _flipApply(el, off);
    }
  }
  if (_flipOffsets.size) {
    _flipLoop = requestAnimationFrame(_flipTick);
  } else {
    _flipLoop = null;
    _flipLastT = 0;
  }
}

function animateGridReorder(mutateSitesCallback) {
  const oldRects = new Map();
  document.querySelectorAll("#bookmarks-grid .tile").forEach(el => {
    if (!el.dataset.key) return;
    oldRects.set(el.dataset.key, el.getBoundingClientRect());
  });

  mutateSitesCallback();
  renderSites();

  /* У пузырьков ховер-подъём анимируется через translate (см. style.css) —
     на время погони гасим этот переход, иначе каждая запись смещения
     «догоняла бы» сама себя; box-shadow/scale оставляем плавными */
  const suppressFlipTransition = currentShape === "bubble";
  document.querySelectorAll("#bookmarks-grid .tile").forEach(el => {
    const key = el.dataset.key;
    if (!key) return;
    const oldRect = oldRects.get(key);
    if (!oldRect) return;

    const newRect = el.getBoundingClientRect();
    const dx = oldRect.left - newRect.left;
    const dy = oldRect.top - newRect.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;

    /* Продолжаем с текущего визуального смещения (gBCR уже учитывает
       inline-стили незавершённой анимации) — непрерывность между свапами */
    const prev = _flipOffsets.get(el);
    const off = {
      x: dx + (prev ? prev.x : 0),
      y: dy + (prev ? prev.y : 0)
    };
    _flipOffsets.set(el, off);
    if (suppressFlipTransition) {
      el.style.transition = "scale 0.22s ease, box-shadow 0.22s ease, filter 0.22s ease";
    }
    /* Стартовое состояние — сразу, до первого кадра: иначе плитка один
       кадр стояла бы на новом месте, а потом «отпрыгивала» назад */
    _flipApply(el, off);
  });

  if (!_flipOffsets.size) return;
  if (!_flipLoop) {
    _flipLastT = 0;
    _flipLoop = requestAnimationFrame(_flipTick);
  }
}

function checkLiveSwap(clientX, clientY) {
  if (draggedIndex === null || isSwapping) return;

  const tiles = Array.from(document.querySelectorAll("#bookmarks-grid .tile[data-index]"));
  for (const tileEl of tiles) {
    const targetIdx = Number(tileEl.dataset.index);
    if (targetIdx === draggedIndex) continue;

    const rect = tileEl.getBoundingClientRect();
    const padX = rect.width * 0.18;
    const padY = rect.height * 0.18;

    if (
      clientX >= rect.left + padX && clientX <= rect.right - padX &&
      clientY >= rect.top + padY && clientY <= rect.bottom - padY
    ) {
      isSwapping = true;
      animateGridReorder(() => {
        const movedItem = sites.splice(draggedIndex, 1)[0];
        sites.splice(targetIdx, 0, movedItem);
        draggedIndex = targetIdx;
      });
      setTimeout(() => { isSwapping = false; }, 140);
      break;
    }
  }
}

/* ============================================================
   6. ПАЛИТРА ЦВЕТА ПЛИТКИ (кнопка на самой плитке)
   ============================================================ */
function buildTileColorPicker(container, api) {
  container.innerHTML = "";
  const wrap = h("div", "tile-color-picker");

  const autoBtn = h("button", "btn btn-ghost tp-auto", tr("Как у сайта"));
  autoBtn.type = "button";
  autoBtn.title = tr("Автоматический цвет сайта");
  autoBtn.classList.toggle("active", !api.get());
  autoBtn.addEventListener("click", () => {
    api.set(null);
    api.onChange && api.onChange(null);
    wrap.querySelectorAll(".swatch").forEach(s => s.classList.remove("active"));
    autoBtn.classList.add("active");
  });
  wrap.appendChild(autoBtn);

  const sw = swatches(TILE_COLOR_PRESETS, api.get() || "", c => {
    api.set(c);
    autoBtn.classList.remove("active");
    api.onChange && api.onChange(c);
  }, 6);
  wrap.appendChild(sw);

  const well = colorWell("Свой цвет", api.get() || cfg.tileColor, c => {
    api.set(normHex(c));
    autoBtn.classList.remove("active");
    api.onChange && api.onChange(normHex(c));
  });
  wrap.appendChild(well);

  container.appendChild(wrap);
}

function openTilePalette(tileEl, site) {
  const pop = document.getElementById("tile-palette");
  pop.innerHTML = '<div class="tp-title">' + icon("palette", 15) + "<span>" + tr("Цвет плитки") + "</span></div>";
  const holder = h("div", "tp-holder");
  pop.appendChild(holder);

  buildTileColorPicker(holder, {
    get: () => site.color || null,
    set: v => {
      if (v) site.color = v;
      else delete site.color;
      saveSites();
      closeTilePalette();
    },
  });

  const rect = tileEl.getBoundingClientRect();
  pop.classList.remove("hidden");
  const popW = pop.offsetWidth || 230;
  const popH = pop.offsetHeight || 180;
  let left = clamp(rect.left + rect.width / 2 - popW / 2, 10, window.innerWidth - popW - 10);
  let top = rect.bottom + 10;
  if (top + popH > window.innerHeight - 10) top = Math.max(10, rect.top - popH - 10);
  pop.style.left = left + "px";
  pop.style.top = top + "px";

  setTimeout(() => {
    document.addEventListener("pointerdown", paletteOutside, true);
    document.addEventListener("keydown", paletteEsc, true);
  }, 0);
}

function paletteOutside(e) {
  const pop = document.getElementById("tile-palette");
  if (!pop.contains(e.target)) closeTilePalette();
}
function paletteEsc(e) {
  if (e.key === "Escape") closeTilePalette();
}
function closeTilePalette() {
  const pop = document.getElementById("tile-palette");
  if (pop) pop.classList.add("hidden");
  document.removeEventListener("pointerdown", paletteOutside, true);
  document.removeEventListener("keydown", paletteEsc, true);
}

/* ============================================================
   7. СОЗДАНИЕ ПЛИТКИ
   ============================================================ */
function createSiteTile(site, index) {
  const a = document.createElement("a");
  a.className = "tile";
  a.href = site.url;
  a.dataset.index = String(index);
  a.dataset.key = site.id;
  a.dataset.siteUrl = site.url;
  a.draggable = false;
  applyTileVars(a, site);

  if (draggedIndex === index && currentShape !== "orbit3d") {
    a.classList.add("live-placeholder");
  }

  /* --- РЕЖИМ 1: ЖИВОЕ ПЕРЕТАСКИВАНИЕ ДЛЯ 2D --- */
  if (currentShape !== "orbit3d") {
    a.addEventListener("pointerdown", e => {
      if (e.button !== 0 || e.target.closest(".tile-act")) return;

      const startX = e.clientX;
      const startY = e.clientY;
      let lastX = startX;
      const rect = a.getBoundingClientRect();
      const offsetX = startX - rect.left;
      const offsetY = startY - rect.top;

      let isDragging = false;
      let floatingClone = null;

      function onPointerMove(moveEvent) {
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;

        if (!isDragging && Math.hypot(dx, dy) > 6) {
          isDragging = true;
          draggedIndex = index;
          document.body.classList.add("is-dragging");
          if (window.getSelection) window.getSelection().removeAllRanges();

          floatingClone = a.cloneNode(true);
          floatingClone.classList.add("live-dragging", "clone-" + currentShape);
          floatingClone.style.width = rect.width + "px";
          floatingClone.style.height = rect.height + "px";
          floatingClone.style.left = rect.left + "px";
          floatingClone.style.top = rect.top + "px";
          document.body.appendChild(floatingClone);

          renderSites();
        }

        if (isDragging && floatingClone) {
          floatingClone.style.left = (moveEvent.clientX - offsetX) + "px";
          floatingClone.style.top = (moveEvent.clientY - offsetY) + "px";

          const velocityX = Math.max(-15, Math.min(15, (moveEvent.clientX - lastX) * 0.6));
          lastX = moveEvent.clientX;
          floatingClone.style.transform = "scale(1.08) rotate(" + velocityX.toFixed(1) + "deg)";

          checkLiveSwap(moveEvent.clientX, moveEvent.clientY);
        }
      }

      function onPointerUp() {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        document.body.classList.remove("is-dragging");

        if (isDragging) {
          if (floatingClone) { floatingClone.remove(); floatingClone = null; }
          draggedIndex = null;
          isSwapping = false;
          saveSites();

          const preventClick = ev => { ev.preventDefault(); ev.stopPropagation(); };
          window.addEventListener("click", preventClick, { capture: true, once: true });
          setTimeout(() => window.removeEventListener("click", preventClick, { capture: true }), 50);
        }
      }

      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
    });
  }
  /* В3D-режиме нативный HTML5 drag-and-drop НЕ включаем (раньше был
     «Режим 2» с draggable=true + drop): он конфликтовал с
     pointer-перетаскиванием орбит в orbit3d.js — браузер при старте
     нативного перетаскивания шлёт pointercancel, из-за чего pointerup
     не доходил: обмен не срабатывал, планета не следовала за курсором,
     приходилось «зажимать, увести в сторону, отпустить и пробовать
     снова». Всё перетаскивание в 3D делает orbit3d.js. */

  /* --- ЛОГОТИП С КЭШИРОВАНИЕМ И ЗАПАСНЫМИ ИСТОЧНИКАМИ --- */
  let origin = "", domain = "", rootDomain = "", proto = "";
  try {
    const urlObj = new URL(site.url);
    origin = urlObj.origin;
    domain = urlObj.hostname;
    proto = urlObj.protocol;
    const parts = domain.split(".");
    rootDomain = parts.length > 2 ? parts.slice(-2).join(".") : domain;
  } catch (e) {
    domain = site.url;
    rootDomain = site.url;
  }

  /* Иконка — только с самого сайта (или его корневого домена):
     сторонние сервисы фавиконок (Google, DuckDuckGo) не используем,
     иначе список ваших сайтов уходил бы третьим лицам — по правилам AMO
     каждая передача данных должна быть объявлена и согласована.
     Файла нет — рисуем букву (см. addLetter). */
  const iconSources = [];
  if (origin && (proto === "http:" || proto === "https:")) {
    iconSources.push(origin + "/favicon.ico");
    if (rootDomain && rootDomain !== domain) {
      iconSources.push(proto + "//" + rootDomain + "/favicon.ico");
    }
  }

  function addLetter() {
    const letterBox = h("div", "tile-letter", (site.title || domain || "?").charAt(0));
    a.appendChild(letterBox);
  }

  if (iconCache[site.url] === "LETTER" || !iconSources.length) {
    if (!iconSources.length) iconCache[site.url] = "LETTER";
    addLetter();
  } else {
    let attempt = 0;
    const img = document.createElement("img");
    img.alt = "";
    img.draggable = false;
    img.src = iconCache[site.url] || iconSources[0];

    img.addEventListener("load", () => { iconCache[site.url] = img.src; });
    img.addEventListener("error", () => {
      attempt++;
      if (attempt < iconSources.length) {
        img.src = iconSources[attempt];
      } else {
        iconCache[site.url] = "LETTER";
        addLetter();
        img.remove();
      }
    });

    a.appendChild(img);
  }

  /* --- КНОПКИ НА ПЛИТКЕ --- */
  const actions = h("span", "tile-actions");

  const editBtn = h("button", "tile-act edit-btn", icon("edit", 12));
  editBtn.type = "button";
  editBtn.title = tr("Редактировать: название, ссылка, цвет");
  editBtn.setAttribute("aria-label", tr("Редактировать плитку"));
  editBtn.addEventListener("click", e => {
    e.preventDefault();
    e.stopPropagation();
    openAddModal(site);
  });

  const delBtn = h("button", "tile-act delete-btn", icon("close", 12));
  delBtn.type = "button";
  delBtn.title = tr("Удалить");
  delBtn.addEventListener("click", e => {
    e.preventDefault();
    e.stopPropagation();
    sites.splice(index, 1);
    saveSites();
  });

  actions.append(editBtn, delBtn);
  a.appendChild(actions);
  const title = h("div", "tile-title");
  title.textContent = site.title;
  a.appendChild(title);
  return a;
}

/* ============================================================
   8. ОТРИСОВКА СЕТКИ
   ============================================================ */
function renderOrbitSystem(grid, allElements) {
  const scene = h("div", "orbit-scene");

  const centerEl = allElements[0];
  centerEl.classList.add("orbit-center");
  scene.appendChild(centerEl);

  const orbitingElements = allElements.slice(1);
  if (orbitingElements.length === 0) {
    scene.style.width = "170px";
    scene.style.height = "170px";
    grid.appendChild(scene);
    snapToInt(scene);
    return;
  }

  const baseRadius = 155;
  const radiusStep = 118;
  /* Чётный «запас» под центральную плитку: ширина сцены становится чётной,
     а значит left:50% даёт целые пиксели */
  const CHROME = 116;

  /* Сколько колец нужно под это число плиток */
  let ringsNeeded = 0, ringCap = 0;
  while (ringCap < orbitingElements.length) { ringsNeeded++; ringCap += ringsNeeded * 6; }

  /* Вписываем кольца в доступную ширину самих размерами. Раньше применялся
     transform: scale() — он растрирует содержимое в неполном разрешении
     и размывает плитки (та же болезнь, что была в 3D-режиме). */
  const avail = grid.clientWidth || 900;
  let base = baseRadius, step = radiusStep;
  const maxRadiusNeeded = baseRadius + (ringsNeeded - 1) * radiusStep;
  let fitK = 1;
  if (2 * maxRadiusNeeded + CHROME > avail && avail > 0) {
    fitK = (avail - CHROME) / (2 * maxRadiusNeeded);
    base = Math.max(70, Math.round(baseRadius * fitK / 2) * 2);
    step = Math.max(60, Math.round(radiusStep * fitK / 2) * 2);
  }

  let cursor = 0;
  let orbitIndex = 0;
  let maxRadiusUsed = base;

  while (cursor < orbitingElements.length) {
    const capacity = (orbitIndex + 1) * 6;
    const ringItems = orbitingElements.slice(cursor, cursor + capacity);
    const radius = base + orbitIndex * step;
    maxRadiusUsed = radius;

    const ring = h("div", "orbit-ring");
    ring.style.width = radius * 2 + "px";
    ring.style.height = radius * 2 + "px";
    scene.appendChild(ring);

    const count = ringItems.length;
    const angleStep = (2 * Math.PI) / count;
    const startAngle = -Math.PI / 2 + orbitIndex * 0.35;

    ringItems.forEach((el, i) => {
      const angle = startAngle + i * angleStep;
      el.classList.add("orbit-planet");
      el.style.left = "calc(50% + " + Math.round(Math.cos(angle) * radius) + "px)";
      el.style.top = "calc(50% + " + Math.round(Math.sin(angle) * radius) + "px)";
      if (fitK < 1) {
        const ps = Math.max(52, Math.round(88 * fitK / 2) * 2);
        el.style.width = ps + "px";
        el.style.height = ps + "px";
        const img = el.querySelector("img, .tile-letter");
        if (img) {
          const is = Math.max(18, Math.round(30 * fitK / 2) * 2);
          img.style.width = is + "px";
          img.style.height = is + "px";
        }
      }
      scene.appendChild(el);
    });

    cursor += capacity;
    orbitIndex++;
  }

  const totalSize = maxRadiusUsed * 2 + CHROME; /* всегда чётное */
  scene.style.width = totalSize + "px";
  scene.style.height = totalSize + "px";

  if (fitK < 1) {
    const cs = Math.max(56, Math.round(112 * fitK / 2) * 2);
    centerEl.style.width = cs + "px";
    centerEl.style.height = cs + "px";
  }

  grid.appendChild(scene);
  snapToInt(scene);
}

function renderSites() {
  const grid = document.getElementById("bookmarks-grid");
  if (!grid || !cfg) return;

  if (typeof stopOrbit3D === "function") stopOrbit3D();
  grid.innerHTML = "";

  const allElements = sites.map((site, index) => createSiteTile(site, index));

  const addTile = h("button", "tile add-tile");
  addTile.type = "button";
  addTile.dataset.key = "__add";
  addTile.innerHTML = '<span class="add-plus">' + icon("plus", 26) + '</span><span class="add-text">' + tr("Добавить") + '</span>';
  addTile.addEventListener("click", () => openAddModal());
  allElements.push(addTile);

  if (currentShape === "orbit3d" && typeof renderOrbit3D === "function") {
    renderOrbit3D(grid, allElements);
    snapPageLayout();
    snapToInt(grid.querySelector(".orbit3d-scene"));
    return;
  }

  if (currentShape === "circle") {
    renderOrbitSystem(grid, allElements);
    snapPageLayout();
    snapToInt(grid.querySelector(".orbit-scene"));
    return;
  }

  /* Квадраты, шестигранники и пузырьки — ряды. Размер плитки и зазор
     замеряем по факту (медиазапросы и --tile-scale меняют CSS), поэтому
     на узких окнах плитки переносятся по строкам ровно столько, сколько
     помещается, — ничего не налезает и не «лоснится» рядами по три */
  const isStaggered = currentShape === "hex";

  /* Пробная плитка: снимаем реальную ширину до раскладки */
  const probe = allElements[0];
  if (probe) grid.appendChild(probe);
  const probeW = probe ? probe.getBoundingClientRect().width : 0;
  if (probe && probe.parentElement === grid) grid.removeChild(probe);

  /* Зазор между плитками в ряду — из стилей текущей формы */
  const probeRow = h("div", "grid-row");
  grid.appendChild(probeRow);
  const rowGap = parseFloat(getComputedStyle(probeRow).columnGap) || 0;
  grid.removeChild(probeRow);

  const avail = grid.clientWidth || Math.min(window.innerWidth - 48, 860);
  const tileW = probeW || 118;
  const maxPerRow = Math.max(1, Math.floor((avail + rowGap + 1) / (tileW + rowGap)));

  let cursor = 0;
  let rowIndex = 0;
  while (cursor < allElements.length) {
    /* Соты: нечётный ряд на одну соту меньше — «шахматный» сдвиг;
       при узком окне (одна сота в ряд) сдвиг не нужен */
    const rowLimit = (isStaggered && rowIndex % 2 === 1)
      ? (maxPerRow > 1 ? maxPerRow - 1 : 1)
      : maxPerRow;
    const rowEl = h("div", "grid-row");
    if (!isStaggered) {
      /* Квадраты и пузырьки: ряды одинаковой ширины (по вместимости
         строки) и с выключкой влево — блок плиток остаётся
         прямоугольным, короткая последняя строка не уезжает в центр */
      const rowW = Math.min(avail, maxPerRow * tileW + (maxPerRow - 1) * rowGap);
      rowEl.style.width = rowW + "px";
      rowEl.style.justifyContent = "flex-start";
    }
    const rowItems = allElements.slice(cursor, cursor + rowLimit);
    rowItems.forEach(el => rowEl.appendChild(el));

    if (isStaggered && rowItems.length < rowLimit) {
      for (let i = 0; i < rowLimit - rowItems.length; i++) {
        const ghost = h("div", "tile ghost");
        ghost.setAttribute("aria-hidden", "true");
        rowEl.appendChild(ghost);
      }
    }
    grid.appendChild(rowEl);
    cursor += rowLimit;
    rowIndex++;
  }

  // В самом конце функции renderSites() замените snapPageLayout(); на:
  if (currentShape !== "bubble") {
    snapPageLayout();
  }
}

let _resizeTimer = null;
window.addEventListener("resize", () => {
  if (_resizeTimer) clearTimeout(_resizeTimer);
  _resizeTimer = setTimeout(() => {
    if (draggedIndex !== null) return;
    renderSites();
  }, 160);
});

/* ============================================================
   9. МОДАЛКА: СОХРАНЕНИЕ САЙТА
   ============================================================ */
document.getElementById("cancel-site").addEventListener("click", closeAddModal);

function handleSaveSite() {
  const titleInput = document.getElementById("site-title");
  const urlInput = document.getElementById("site-url");
  let title = titleInput.value.trim();
  let url = urlInput.value.trim();
  if (!url) return;
  if (!url.startsWith("http://") && !url.startsWith("https://")) url = "https://" + url;
  if (!title) {
    try { title = new URL(url).hostname.replace("www.", ""); } catch (e) { title = url; }
  }

  /* Редактирование существующей плитки */
  if (editingSiteId) {
    const site = sites.find(s => s.id === editingSiteId);
    if (site) {
      site.title = title;
      site.url = url;
      if (newSiteColor) site.color = normHex(newSiteColor) || site.color;
      else delete site.color;
      saveSites();
      closeAddModal();
      ensureSiteColors();
      toast(tr("Плитка обновлена"));
      return;
    }
  }

  const site = { id: makeSiteId(), title, url };
  if (newSiteColor) site.color = newSiteColor;
  sites.push(site);
  saveSites();
  closeAddModal();
  ensureSiteColors();
}

document.getElementById("save-site").addEventListener("click", handleSaveSite);
["site-url", "site-title"].forEach(id => {
  document.getElementById(id).addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); handleSaveSite(); }
  });
});

document.getElementById("add-modal").addEventListener("click", e => {
  if (e.target.id === "add-modal") closeAddModal();
});

/* ============================================================
   10. ФОРМА ПЛИТОК
   ============================================================ */
function applyTileShape(shape) {
  const valid = ["square", "circle", "hex", "orbit3d", "bubble"];
  currentShape = valid.includes(shape) ? shape : "square";
  cfg.tileShape = currentShape;

  const grid = document.getElementById("bookmarks-grid");
  if (grid) grid.className = "grid shape-" + currentShape;

  if (drawerRefs.shape) drawerRefs.shape.setValue(currentShape);
  renderSites();
}

async function saveTileShape(shape) {
  applyTileShape(shape);
  saveCfg();
}

/* Масштаб плиток: живо меняет CSS-переменную, сетку перерисовываем
   с дебаунсом (пересчёт плиток в ряд зависит от ширины) */
let _tileScaleTimer = null;
function applyTileScale(v) {
  const n = Math.max(0.7, Math.min(1.5, Number(v) || 1));
  cfg.tileScale = n;
  document.documentElement.style.setProperty("--tile-scale", String(n));
  saveCfg();
  if (_tileScaleTimer) clearTimeout(_tileScaleTimer);
  _tileScaleTimer = setTimeout(() => {
    _tileScaleTimer = null;
    renderSites();
  }, 160);
}

/* ============================================================
   11. ЭЛЕМЕНТЫ УПРАВЛЕНИЯ В НАСТРОЙКАХ
   ============================================================ */
const drawerRefs = {};
/* Открытое меню выбора языка — закрывается при пересборке панели
   (смена языка перестраивает весь drawer) */
let _langMenuClose = null;

function sectionTitle(text) { return h("div", "sec-title", text); }

/* Открытие/закрытие секции с синхронизацией cfg */
function setSectionOpen(sec, open) {
  if (!sec) return;
  sec.classList.toggle("closed", !open);
  const head = sec.querySelector(".sec-head");
  if (head) head.setAttribute("aria-expanded", String(!!open));
  if (!cfg || !sec.dataset.section) return;
  cfg.uiSections = cfg.uiSections || {};
  cfg.uiSections[sec.dataset.section] = !!open;
}

/* Аккордеон: открыт может быть только один раздел */
function openSectionExclusive(sec) {
  document.querySelectorAll("#drawer-body .sec").forEach(other => {
    if (other !== sec) setSectionOpen(other, false);
  });
  setSectionOpen(sec, true);
  saveCfg();
}

/* Сворачиваемая секция настроек (аккордеон) */
function sectionBlock(id, title) {
  const sec = h("section", "sec");
  sec.dataset.section = id;

  const head = h("button", "sec-head");
  head.type = "button";
  head.setAttribute("aria-expanded", "true");
  head.innerHTML =
    '<span class="sec-title">' + tr(title) + "</span>" +
    '<svg class="sec-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"' +
    ' stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M6 9l6 6 6-6"/></svg>';

  const bodyEl = h("div", "sec-body");
  /* Все разделы свёрнуты по умолчанию — раскрываются по клику */
  const open = !!(cfg.uiSections && cfg.uiSections[id] === true);
  sec.classList.toggle("closed", !open);
  head.setAttribute("aria-expanded", String(open));

  head.addEventListener("click", () => {
    if (sec.classList.contains("closed")) openSectionExclusive(sec);
    else { setSectionOpen(sec, false); saveCfg(); }
  });

  sec.append(head, bodyEl);
  return { sec, body: bodyEl };
}

function field(labelText, control, hint) {
  const f = h("div", "field");
  if (labelText) f.appendChild(h("div", "field-label", tr(labelText)));
  f.appendChild(control);
  if (hint) f.appendChild(h("div", "field-hint", tr(hint)));
  return f;
}

function segment(options, value, onChange) {
  const wrap = h("div", "seg");
  const btns = [];
  options.forEach(o => {
    const b = h("button", "seg-btn", tr(o.t));
    b.type = "button";
    b.addEventListener("click", () => {
      btns.forEach(x => x.classList.remove("active"));
      b.classList.add("active");
      onChange(o.v);
    });
    btns.push(b);
    wrap.appendChild(b);
  });
  wrap.setValue = v => {
    btns.forEach((b, i) => b.classList.toggle("active", options[i].v === v));
  };
  wrap.setValue(value);
  return wrap;
}

/* Ползунок с живым значением справа */
function rangeSlider(value, min, max, step, onChange) {
  const wrap = h("div", "range-row");
  const input = document.createElement("input");
  input.type = "range";
  input.className = "range-slider";
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  const out = h("span", "range-out");
  const show = v => {
    const n = Number(v);
    out.textContent = Math.round(n * 100) + "%";
    const pct = ((n - min) / (max - min)) * 100;
    input.style.setProperty("--fill", pct.toFixed(1) + "%");
  };
  show(value);
  input.addEventListener("input", () => {
    show(input.value);
    onChange(Number(input.value));
  });
  wrap.append(input, out);
  wrap.setValue = v => { input.value = String(v); show(v); };
  return wrap;
}

function toggleSwitch(value, onChange) {
  const t = h("button", "switch" + (value ? " on" : ""));
  t.type = "button";
  t.setAttribute("role", "switch");
  t.setAttribute("aria-checked", String(!!value));
  t.addEventListener("click", () => {
    const on = !t.classList.contains("on");
    t.classList.toggle("on", on);
    t.setAttribute("aria-checked", String(on));
    onChange(on);
  });
  t.setValue = v => {
    t.classList.toggle("on", !!v);
    t.setAttribute("aria-checked", String(!!v));
  };
  return t;
}

function swatches(colors, value, onChange, perRow) {
  const wrap = h("div", "swatches" + (perRow ? " cols-" + perRow : ""));
  const btns = [];
  colors.forEach(c => {
    const b = h("button", "swatch");
    b.type = "button";
    b.style.background = c;
    b.title = c;
    b.setAttribute("aria-label", tr("Цвет {0}", c));
    b.addEventListener("click", () => {
      btns.forEach(x => x.classList.remove("active"));
      b.classList.add("active");
      onChange(c);
    });
    btns.push(b);
    wrap.appendChild(b);
  });
  wrap.setValue = v => {
    const n = normHex(v);
    btns.forEach((b, i) => b.classList.toggle("active", !!n && normHex(colors[i]) === n));
  };
  wrap.setValue(value);
  return wrap;
}

function colorWell(label, value, onChange) {
  const wrap = h("button", "color-well");
  wrap.type = "button";
  const chip = h("span", "chip");
  const text = h("span", "cw-label", tr(label));
  const hexLabel = h("span", "cw-hex", "");
  const input = document.createElement("input");
  input.type = "color";
  input.className = "hidden-input";
  input.value = normHex(value) || "#6c8cff";

  wrap.append(chip, text, hexLabel, input);
  wrap.addEventListener("click", e => {
    if (e.target !== input) input.click();
  });
  input.addEventListener("input", () => {
    wrap.setValue(input.value);
    onChange(input.value);
  });
  wrap.setValue = v => {
    const n = normHex(v);
    chip.style.setProperty("--c", n || "transparent");
    hexLabel.textContent = n || "—";
    if (n) input.value = n;
  };
  wrap.setValue(value);
  return wrap;
}

function actionButton(s) {
  const b = h("button", "btn btn-ghost btn-block", icon(s.icon || "refresh", 15) + "<span>" + tr(s.label) + "</span>");
  b.type = "button";
  b.addEventListener("click", () => runAction(s.act));
  return b;
}

/* Зона загрузки изображения фона (кнопка + перетаскивание) */
function fileZone() {
  const wrap = h("div", "file-wrap");
  const value = cfg.bg;

  if (value && /^data:image|^blob:|^https?:/i.test(value)) {
    const prev = h("div", "filepreview");
    const img = document.createElement("img");
    img.src = value;
    img.alt = tr("Предпросмотр фона");
    const info = h("div", "fp-info");
    info.appendChild(h("div", "fp-name", cfg.bgName || tr("Своё изображение")));
    info.appendChild(h("div", "fp-hint", tr("Изображение фона")));

    /* Новое изображение можно выбрать, не убирая старое — замена
       на месте (та же зона загрузки + перетаскивание на превью) */
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.className = "hidden-input";
    input.addEventListener("change", () => {
      const f = input.files && input.files[0];
      input.value = "";
      if (f) pickBackgroundImage(f);
    });
    const replace = h("button", "btn btn-ghost", icon("upload", 14) + "<span>" + tr("Заменить") + "</span>");
    replace.type = "button";
    replace.addEventListener("click", () => input.click());

    prev.addEventListener("dragover", e => { e.preventDefault(); prev.classList.add("drag"); });
    prev.addEventListener("dragleave", () => prev.classList.remove("drag"));
    prev.addEventListener("drop", e => {
      e.preventDefault();
      prev.classList.remove("drag");
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f && f.type.indexOf("image/") === 0) pickBackgroundImage(f);
    });

    const remove = h("button", "btn btn-ghost", icon("trash", 14) + "<span>" + tr("Убрать") + "</span>");
    remove.type = "button";
    remove.addEventListener("click", () => {
      cfg.bg = "";
      cfg.bgName = "";
      saveCfg(true);
      applyBackground();
      refreshBgSection();
      toast(tr("Фон сброшен на тему по умолчанию"));
    });
    const actions = h("div", "fp-actions");
    actions.append(replace, remove);
    prev.append(img, info, actions, input);
    wrap.appendChild(prev);
    return wrap;
  }

  const zone = h("label", "filezone");
  zone.innerHTML = icon("upload", 22) + "<span><b>" + tr("Выберите изображение") + "</b><br>" + tr("или перетащите файл сюда") + "</span>";
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.className = "hidden-input";
  zone.appendChild(input);

  input.addEventListener("change", () => {
    const f = input.files && input.files[0];
    input.value = "";
    if (f) pickBackgroundImage(f);
  });
  zone.addEventListener("dragover", e => { e.preventDefault(); zone.classList.add("drag"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("drag"));
  zone.addEventListener("drop", e => {
    e.preventDefault();
    zone.classList.remove("drag");
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f && f.type.indexOf("image/") === 0) pickBackgroundImage(f);
  });

  wrap.appendChild(zone);
  return wrap;
}

/* Оптимизация картинки перед сохранением (иначе не влезет в storage) */
async function fileToDataUrl(file) {
  if (file.size <= 400 * 1024) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url, 15000);
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no ctx");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function pickBackgroundImage(file) {
  if (!file || file.type.indexOf("image/") !== 0) {
    toast(tr("Нужен файл изображения"));
    return;
  }
  toast(tr("Обрабатываем изображение…"));
  try {
    const data = await fileToDataUrl(file);
    cfg.bg = data;
    cfg.bgName = file.name;
    saveCfg(true);
    applyBackground();
    refreshBgSection();
    toast(tr("Фон обновлён"));
  } catch (e) {
    toast(tr("Не удалось загрузить изображение"));
  }
}

/* Поиск города (Open-Meteo geocoding, без ключа) */
function buildCityControl() {
  const w = cfg.widgets.weather;
  const wrap = h("div", "city-ctl");
  const row = h("div", "city-row");
  const input = h("input", "input");
  input.type = "text";
  input.placeholder = tr("Например, Казань");
  input.value = w.city || "";
  input.setAttribute("aria-label", tr("Город"));

  const btn = h("button", "btn btn-ghost", tr("Найти"));
  btn.type = "button";

  const results = h("div", "city-results");
  const cityNow = w.city || (w.lat != null ? tr("Ваше местоположение") : "");
  const status = h("div", "field-hint",
    cityNow ? tr("Сейчас: <b>{0}</b>", esc(cityNow)) : tr("Введите название и выберите из списка"));

  async function search() {
    const q = input.value.trim();
    if (q.length < 2) return;
    /* Поиск города отправляет запрос в Open-Meteo — согласие запрашиваем
       здесь, из обработчика клика (жест пользователя) */
    if (!(await ensureDataConsent("locationInfo"))) {
      status.textContent = tr("Нет разрешения на передачу местоположения");
      return;
    }
    const reqId = (search.reqId = (search.reqId || 0) + 1);
    btn.disabled = true;
    btn.textContent = "…";
    results.innerHTML = "";
    try {
      const res = await fetch(
        "https://geocoding-api.open-meteo.com/v1/search?count=10&language=" +
        searchLangCode() + "&format=json&name=" + encodeURIComponent(q)
      );
      const j = await res.json();
      if (reqId !== search.reqId) return; /* устаревший запрос — его результат не нужен */
      const list = (j.results || []).slice(0, 8);
      if (!list.length) { status.textContent = tr("Ничего не найдено"); return; }
      /* У одинаковых названий разные координаты, но подпись одна — дедупликация */
      const seen = new Set();
      let shown = 0;
      for (const item of list) {
        if (shown >= 6) break;
        const label = [item.name, item.admin1, item.country].filter(Boolean).slice(0, 3).join(", ");
        const key = label.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        shown++;
        const b = h("button", "city-item", esc(label));
        b.type = "button";
        b.addEventListener("click", () => {
          w.city = item.name;
          w.lat = Number(item.latitude.toFixed(4));
          w.lon = Number(item.longitude.toFixed(4));
          w.data = null;
          w.fetchedAt = 0;
          saveCfg(true);
          results.innerHTML = "";
          status.innerHTML = tr("Сохранено: <b>{0}</b>", esc(label));
          fetchWeather().then(() => rerenderWidget("weather"));
        });
        results.appendChild(b);
      }
      status.textContent = tr("Выберите из списка:");
    } catch (e) {
      status.textContent = tr("Сервис недоступен — проверьте подключение");
    } finally {
      if (reqId === search.reqId) {
        btn.disabled = false;
        btn.textContent = tr("Найти");
      }
    }
  }

  btn.addEventListener("click", search);
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); search(); }
  });

  row.append(input, btn);
  wrap.append(row, status, results);
  return wrap;
}

/* ============================================================
   12. ПАНЕЛЬ НАСТРОЕК
   ============================================================ */
function bgSection(container) {
  container.innerHTML = "";
  container.appendChild(field("Готовые темы", drawerRefs.presets =
    swatches(BG_PRESETS.map(p => p.value), cfg.bg, v => {
      cfg.bg = v;
      cfg.bgName = "";
      saveCfg(true);
      applyBackground();
      syncDrawer();
    }, 4)));
  drawerRefs.presets.querySelectorAll(".swatch").forEach((b, i) => {
    b.title = tr(BG_PRESETS[i].name);
    b.setAttribute("aria-label", tr(BG_PRESETS[i].name));
  });

  container.appendChild(field("Свой цвет", drawerRefs.bgWell = colorWell(
    "Выбрать цвет фона",
    isColorValue(cfg.bg) ? cfg.bg : "",
    v => { cfg.bg = v; cfg.bgName = ""; saveCfg(true); applyBackground(); syncDrawer(); }
  )));

  container.appendChild(field("Изображение", fileZone()));

  const reset = h("button", "btn btn-ghost btn-block", icon("refresh", 15) + "<span>" + tr("Сбросить фон") + "</span>");
  reset.type = "button";
  reset.addEventListener("click", () => {
    cfg.bg = "";
    cfg.bgName = "";
    saveCfg(true);
    applyBackground();
    refreshBgSection();
    toast(tr("Фон сброшен"));
  });
  container.appendChild(reset);
}

function refreshBgSection() {
  const box = document.getElementById("bg-section");
  if (box) bgSection(box);
  syncDrawer();
}

function tileColorSection(container) {
  container.innerHTML = "";

  container.appendChild(field("Цвет", drawerRefs.tileMode = segment(
    [{ v: "auto", t: "Цвет сайта" }, { v: "custom", t: "Свой цвет" }],
    cfg.tileColorMode,
    v => { cfg.tileColorMode = v; saveCfg(true); renderSites(); tileColorSection(container); syncDrawer(); }
  ), "Авто — фирменный цвет сайта из его иконки"));

  if (cfg.tileColorMode === "custom") {
    container.appendChild(field("Цвет плиток", drawerRefs.tileSw = swatches(
      TILE_COLOR_PRESETS, cfg.tileColor,
      v => { cfg.tileColor = v; saveCfg(true); renderSites(); syncDrawer(); }, 6
    )));
    container.appendChild(drawerRefs.tileWell = colorWell(
      "Свой цвет", cfg.tileColor,
      v => { cfg.tileColor = normHex(v) || cfg.tileColor; saveCfg(true); renderSites(); syncDrawer(); }
    ));
  } else {
    const reset = h("button", "btn btn-ghost btn-block", icon("refresh", 15) + "<span>" + tr("Сбросить определённые цвета") + "</span>");
    reset.type = "button";
    reset.addEventListener("click", () => {
      cfg.siteColors = {};
      Object.keys(colorFailures).forEach(k => delete colorFailures[k]);
      saveCfg(true);
      renderSites();
      ensureSiteColors();
      toast(tr("Цвета сайтов будут определены заново"));
    });
    container.appendChild(reset);
  }
}

/* Порядок виджетов из cfg.widgetOrder (новые id — в конец списка) */
function orderedWidgets() {
  const order = Array.isArray(cfg.widgetOrder) ? cfg.widgetOrder : [];
  return WIDGETS.slice().sort((a, b) => {
    const ia = order.indexOf(a.id), ib = order.indexOf(b.id);
    return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib);
  });
}

/* Сторона рельса виджета в текущем раскладке (null — виджет в центре,
   в одном из слотов cfg.heroSlots) */
function widgetRailSide(id) {
  if (Array.isArray(cfg.heroSlots) && cfg.heroSlots.indexOf(id) >= 0) return null;
  const w = cfg.widgets[id];
  if ((cfg.railLayout || "split") !== "split") return "right";
  return w && w.side === "left" ? "left" : "right";
}

/* Какой слот центра имеется в виду при броске: сам слот — точно по нему;
   центр целиком — по позиции указателя, иначе первый свободный слот */
function heroSlotIndexFor(cont) {
  if (!cont) return -1;
  if (cont.id === "hero-clock") return 0;
  if (cont.id === "hero-weather") return 1;
  if (cont.id !== "hero") return -1;

  const els = [document.getElementById("hero-clock"), document.getElementById("hero-weather")];
  const p = window.__dndLast;
  if (p) {
    for (let i = 0; i < els.length; i++) {
      const el = els[i];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width && r.height && p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom) return i;
    }
    const hr = cont.getBoundingClientRect();
    if (hr.width && p.x < hr.left + hr.width / 2) return 0;
    if (hr.width) return 1;
  }
  const slots = Array.isArray(cfg.heroSlots) ? cfg.heroSlots : [];
  for (let i = 0; i < els.length; i++) if (els[i] && !slots[i]) return i;
  return els[0] ? 0 : -1;
}

/* Бросок карточки: центр (слот) или рельс. Карточка уже стоит в нужном
   месте DOM — переносим это в cfg (слот/сторону и порядок) и перестраиваем.
   Любой виджет можно поставить в любой слот центра; занятый слот
   вытесняет своего жильца в рельс. */
function dropWidgetCard(card, container) {
  const id = card && card.dataset ? card.dataset.widget : null;
  if (!id) return;
  const w = cfg.widgets[id];
  const cont = container || (card && card.parentElement);
  if (!cont) return;

  let slots = (Array.isArray(cfg.heroSlots) ? cfg.heroSlots : []).slice(0, 2);
  while (slots.length < 2) slots.push(null);

  const slotIdx = heroSlotIndexFor(cont);
  if (slotIdx >= 0 && slots.indexOf(id) !== slotIdx) {
    const old = slots.indexOf(id);
    const occupant = slots[slotIdx];
    if (old >= 0) {
      /* Оба виджета в центре — меняются слотами: вытесненный занимает
         освободившийся слот, а не улетает в рельс */
      slots[old] = occupant || null;
    } else if (occupant) {
      /* Пришли из рельса — вытесненный встаёт на место перетащённого
         в том же рельсе (та же сторона и позиция в порядке), а не
         уезжает на противоположную сторону */
      const fromSide = widgetRailSide(id);
      const ow = cfg.widgets[occupant];
      if (ow) {
        ow.hero = false;
        if ((cfg.railLayout || "split") === "split") ow.side = fromSide;
      }
      const order = cfg.widgetOrder;
      const ia = order.indexOf(id), ib = order.indexOf(occupant);
      if (ia >= 0 && ib >= 0) { order[ia] = occupant; order[ib] = id; }
    }
    slots[slotIdx] = id;
    cfg.heroSlots = slots;
    if (w) w.hero = true;                      /* legacy-флаг для старых версий */
    saveCfg(true);
    renderWidgets();
    syncWidgetSettingsOrder();
    return;
  }
  if (slotIdx >= 0) {                          /* встали в свой же слот */
    cfg.heroSlots = slots;
    saveCfg(true);
    renderWidgets();
    return;
  }

  const side = cont.id === "widget-rail-left" ? "left" : "right";
  const hi = slots.indexOf(id);
  if (hi >= 0) { slots[hi] = null; cfg.heroSlots = slots; }  /* вышли из центра */
  if (w) {
    w.hero = false;
    if ((cfg.railLayout || "split") === "split") w.side = side;
  }

  /* Перед какой карточкой встала — тот id и ищем в списке своей стороны */
  let nextId = null;
  for (let n = card.nextElementSibling; n; n = n.nextElementSibling) {
    if (n.classList.contains("widget") && n.dataset.widget) { nextId = n.dataset.widget; break; }
  }
  const order = cfg.widgetOrder;
  const ids = order.filter(x => widgetRailSide(x) === side && x !== id);
  const at = nextId && ids.indexOf(nextId) >= 0 ? ids.indexOf(nextId) : ids.length;
  ids.splice(at, 0, id);
  let k = 0;
  for (let i = 0; i < order.length; i++) {
    if (widgetRailSide(order[i]) === side) order[i] = ids[k++];
  }
  saveCfg(true);
  renderWidgets();
  syncWidgetSettingsOrder();
}

/* Переставляем карточки настроек по новому порядку (панель может быть открыта) */
function syncWidgetSettingsOrder() {
  const list = document.querySelector(".widget-settings");
  if (!list) return;
  cfg.widgetOrder
    .map(id => list.querySelector('.wset[data-widget="' + id + '"]'))
    .filter(Boolean)
    .forEach(card => list.appendChild(card));
}

/* Редактор точной длительности: часы / минуты / секунды + быстрые пресеты */
function durationEditor(totalSec, onChange) {
  const wrap = h("div", "dur");
  const PRESETS = [300, 900, 1500, 2700, 3600];
  const mkInput = (label, max) => {
    const box = h("div", "dur-box");
    const inp = document.createElement("input");
    inp.type = "number";
    inp.className = "input dur-in";
    inp.min = "0";
    inp.max = String(max);
    inp.step = "1";
    inp.inputMode = "numeric";
    inp.setAttribute("aria-label", label);
    box.append(inp, h("span", "dur-lbl", label));
    wrap.appendChild(box);
    return inp;
  };
  const hIn = mkInput(tr("часов"), 99);
  const mIn = mkInput(tr("минут"), 59);
  const sIn = mkInput(tr("секунд"), 59);

  const presets = h("div", "dur-presets");
  const chips = PRESETS.map(v => {
    const b = h("button", "dur-chip", v >= 3600 ? tr("{0} час", v / 3600) : tr("{0} мин", v / 60));
    b.type = "button";
    b.addEventListener("click", () => {
      totalSec = v;
      sync();
      onChange(v);
    });
    presets.appendChild(b);
    return b;
  });
  wrap.appendChild(presets);

  const current = () => Math.max(1, Math.round(Number(totalSec) || 1500));
  function sync() {
    const t = current();
    hIn.value = String(Math.floor(t / 3600));
    mIn.value = String(Math.floor((t % 3600) / 60));
    sIn.value = String(t % 60);
    chips.forEach((c, i) => c.classList.toggle("active", PRESETS[i] === t));
  }

  const apply = () => {
    /* Пока печатаем — режем мусор: «9999 минут» не пройдёт (максимум 99) */
    if (Number(hIn.value) > 99) hIn.value = "99";
    if (Number(mIn.value) > 99) mIn.value = "99";
    if (Number(sIn.value) > 99) sIn.value = "99";
    const raw = (Number(hIn.value) || 0) * 3600 + (Number(mIn.value) || 0) * 60 + (Number(sIn.value) || 0);
    if (raw <= 0) return; /* поле очищено — ждём ввода, на blur восстановится */
    const t = clamp(raw, 1, 99 * 3600 + 59 * 60 + 59);
    if (t === totalSec) return;
    totalSec = t;
    chips.forEach((c, i) => c.classList.toggle("active", PRESETS[i] === t));
    onChange(t);
  };
  /* При уходе из поля нормализуем: 90 минут → 1:30:00, 90 секунд → 1:30 */
  const commit = () => {
    let hh = Number(hIn.value) || 0;
    let mm = Number(mIn.value) || 0;
    let ss = Number(sIn.value) || 0;
    if (hh <= 0 && mm <= 0 && ss <= 0) { sync(); return; }
    mm += Math.floor(ss / 60); ss %= 60;
    hh += Math.floor(mm / 60); mm %= 60;
    hh = clamp(hh, 0, 99);
    const t = clamp(hh * 3600 + mm * 60 + ss, 1, 99 * 3600 + 59 * 60 + 59);
    if (t !== totalSec) { totalSec = t; onChange(t); }
    sync();
  };
  [hIn, mIn, sIn].forEach(inp => {
    inp.addEventListener("input", apply);
    inp.addEventListener("blur", commit);
  });

  sync();
  return wrap;
}

function buildWidgetSettings(def) {
  const wcfg = cfg.widgets[def.id];
  const frag = document.createDocumentFragment();

  def.settings.forEach(s => {
    if (s.type === "toggle") {
      frag.appendChild(field(s.label, toggleSwitch(!!wcfg[s.key], v => {
        wcfg[s.key] = v;
        saveCfg(true);
        onWidgetSetting(def.id, s.key, v);
      })));
    } else if (s.type === "segment") {
      frag.appendChild(field(s.label, segment(s.options, wcfg[s.key], v => {
        wcfg[s.key] = v;
        saveCfg(true);
        onWidgetSetting(def.id, s.key, v);
      })));
    } else if (s.type === "duration") {
      frag.appendChild(field(s.label, durationEditor(wcfg.totalSec || 1500, v => {
        wcfg.totalSec = v;
        saveCfg(true);
        onWidgetSetting(def.id, "totalSec", v);
      }), s.hint));
    } else if (s.type === "city") {
      frag.appendChild(field(s.label, buildCityControl()));
    } else if (s.type === "action") {
      frag.appendChild(actionButton(s));
    }
  });

  return frag;
}

/* Синхронизация редактора длительности таймера в настройках
   (если панель уже построена, а время задано прямо на виджете) */
function syncTimerDurationEditor() {
  const wrap = document.querySelector('.wset[data-widget="timer"] .dur');
  if (!wrap) return;
  const t = timerTotalSec(cfg.widgets.timer);
  const ins = wrap.querySelectorAll(".dur-in");
  if (ins.length === 3) {
    ins[0].value = String(Math.floor(t / 3600));
    ins[1].value = String(Math.floor((t % 3600) / 60));
    ins[2].value = String(t % 60);
  }
  const PRESETS = [300, 900, 1500, 2700, 3600];
  wrap.querySelectorAll(".dur-chip").forEach((c, i) => {
    c.classList.toggle("active", PRESETS[i] === t);
  });
}

function onWidgetSetting(id, key, value) {
  if (id === "clock") rerenderWidget("clock");
  else if (id === "calendar") { _calState.offset = 0; rerenderWidget("calendar"); }
  else if (id === "notes") { /* текст хранится в обработчиках */ }
  else if (id === "weather") {
    if (key === "units") {
      cfg.widgets.weather.data = null;
      cfg.widgets.weather.fetchedAt = 0;
      saveCfg(true);
      fetchWeather();
    }
    rerenderWidget("weather");
  } else if (id === "timer") {
    if (key === "totalSec" || key === "minutes") {
      _timerState.running = false;
      _timerState.left = timerTotalSec(cfg.widgets.timer);
      _timerState.total = _timerState.left;
      _timerState.finished = false;
    }
    rerenderWidget("timer");
  } else if (id === "calc") {
    rerenderWidget("calc");
  } else if (id === "currency") {
    /* Перерисовка только перерисовывает — не ворёт фокус из поля суммы */
    if (key === "refreshMin") fetchCurRates(false);
    curPaint();
  }
}

function buildDrawer() {
  const body = document.getElementById("drawer-body");
  if (!body || !cfg) return;
  if (_langMenuClose) { try { _langMenuClose(); } catch (e) {} }
  body.innerHTML = "";
  for (const k of Object.keys(drawerRefs)) delete drawerRefs[k];

  /* --- Внешний вид --- */
  const sLook = sectionBlock("appearance", "Внешний вид");
  body.appendChild(sLook.sec);
  sLook.body.appendChild(field("Тема интерфейса", drawerRefs.theme = segment(
    [{ v: "dark", t: "Тёмная" }, { v: "light", t: "Светлая" }, { v: "glass", t: "Стекло" }],
    cfg.theme,
    v => { cfg.theme = v; saveCfg(true); applyTheme(); }
  ), "Влияет на панели, виджеты и эту панель настроек"));

  sLook.body.appendChild(field("Строка поиска", drawerRefs.showSearch =
    toggleSwitch(cfg.showSearch !== false, on => {
      cfg.showSearch = on;
      saveCfg(true);
      applySearchVisibility();
    }), "Скрыть, если страница нужна только для плиток"));

  /* Подсказки: при включении Firefox запрашивает разрешение на передачу
     поисковых запросов (searchTerms). ensureDataConsent() вызывается
     синхронно из клика — иначе Firefox не показывает диалог */
  const suggestTgl = toggleSwitch(!!cfg.searchSuggest, on => {
    if (on) {
      ensureDataConsent("searchTerms", SUGGEST_ORIGINS).then(ok => {
        if (ok) {
          cfg.searchSuggest = true;
          saveCfg(true);
        } else {
          suggestTgl.setValue(false);
          toast(tr("Нет разрешения на передачу поисковых запросов"));
        }
      });
      return;
    }
    cfg.searchSuggest = false;
    saveCfg(true);
    hideSuggest();
  });
  sLook.body.appendChild(field("Подсказки поиска", suggestTgl,
    "Автодополнение: введённый запрос отправляется выбранному поисковику"));

  const accentField = h("div", "field");
  accentField.appendChild(h("div", "field-label", tr("Акцентный цвет")));
  const accentSw = swatches(ACCENT_PRESETS, cfg.accent, v => setAccent(v), 5);
  const accentWell = colorWell("Свой цвет", cfg.accent, v => setAccent(v));
  accentField.append(accentSw, accentWell);
  drawerRefs.accentSw = accentSw;
  drawerRefs.accentWell = accentWell;
  sLook.body.appendChild(accentField);

  function setAccent(v) {
    const n = normHex(v);
    if (!n) return;
    cfg.accent = n;
    saveCfg(true);
    applyTheme();
    syncDrawer();
  }

  /* --- Фон --- */
  const sBg = sectionBlock("bg", "Фон страницы");
  body.appendChild(sBg.sec);
  const bgBox = h("div", "stack");
  bgBox.id = "bg-section";
  sBg.body.appendChild(bgBox);
  bgSection(bgBox);

  /* --- Плитки --- */
  const sTiles = sectionBlock("tiles", "Плитки");
  body.appendChild(sTiles.sec);
  sTiles.body.appendChild(field("Форма", drawerRefs.shape = segment(
    [{ v: "square", t: "Квадраты" }, { v: "circle", t: "Орбиты" },
     { v: "hex", t: "Соты" }, { v: "bubble", t: "Пузырьки" },
     { v: "orbit3d", t: "Космос 3D" }],
    cfg.tileShape,
    v => saveTileShape(v)
  )));
  sTiles.body.appendChild(field("Размер", drawerRefs.tileScale = rangeSlider(
    cfg.tileScale || 1, 0.7, 1.5, 0.05,
    v => applyTileScale(v)
  ), "Масштаб плиток: от 70% до 150% от базового размера"));
  const tileBox = h("div", "stack");
  tileBox.id = "tile-color-section";
  sTiles.body.appendChild(tileBox);
  tileColorSection(tileBox);

  /* --- Виджеты --- */
  const sW = sectionBlock("widgets", "Виджеты");
  body.appendChild(sW.sec);

  const widgetList = h("div", "widget-settings");

  /* Порядок и сторона задаются перетаскиванием карточек на самой
     странице (в рельсах и в центре), здесь — только настройки.
     Клавиатура: Alt+←/→ — сторона. */
  /* Аккордеон: раскрыт может быть только один виджет за раз */
  const wsetSetters = [];
  orderedWidgets().forEach(def => {
    const w = cfg.widgets[def.id];
    if (!w) return;

    /* Аккордеон: настройки каждого виджета по умолчанию свёрнуты —
       иначе десятки кнопок и сегментов смешиваются в одну кашу */
    let open = false;
    const card = h("div", "wset");
    card.dataset.widget = def.id;
    const head = h("div", "wset-head");
    head.innerHTML = '<span class="w-icon">' + icon(def.icon, 16) + '</span><span class="wset-name">' + tr(def.name) + "</span>";
    head.setAttribute("role", "button");
    head.setAttribute("tabindex", "0");
    head.setAttribute("aria-expanded", "false");

    /* Раскрытие через общий реестр: перед открытием этого виджета
       закрываются все остальные */
    const setOpen = v => { open = v; syncOpen(); };
    wsetSetters.push(setOpen);

    const tgl = toggleSwitch(!!w.on, async on => {
      /* Погода отправляет координаты в Open-Meteo — отдельное согласие
         (optional-тип в манифесте); без него виджет не включается */
      if (on && def.id === "weather" && !(await ensureDataConsent("locationInfo"))) {
        tgl.setValue(false);
        toast(tr("Нет разрешения на передачу местоположения"));
        return;
      }
      w.on = on;
      saveCfg(true);
      renderWidgets();
      if (on) { /* включил — сразу раскрываем, остальные закрываем */
        wsetSetters.forEach(fn => { if (fn !== setOpen) fn(false); });
        open = true;
      }
      syncOpen();
    });
    /* Тумблер — отдельная зона: клик по нему не раскрывает карточку */
    tgl.addEventListener("click", e => e.stopPropagation());
    head.appendChild(tgl);

    const chev = h("span", "wset-chev");
    chev.innerHTML = icon("chevron", 16);
    head.appendChild(chev);
    card.appendChild(head);

    const bodyEl = h("div", "wset-body");
    bodyEl.appendChild(buildWidgetSettings(def));

    const syncOpen = () => {
      const show = open && !!w.on;
      bodyEl.classList.toggle("hidden", !show);
      card.classList.toggle("open", show);
      head.setAttribute("aria-expanded", show ? "true" : "false");
    };
    head.addEventListener("click", e => {
      if (e.target.closest(".switch")) return;
      const next = !open;
      if (next) wsetSetters.forEach(fn => { if (fn !== setOpen) fn(false); });
      open = next;
      syncOpen();
    });
    head.addEventListener("keydown", e => {
      if (e.target.closest(".switch")) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const next = !open;
        if (next) wsetSetters.forEach(fn => { if (fn !== setOpen) fn(false); });
        open = next;
        syncOpen();
      }
    });
    syncOpen();

    /* Порядок в списке настроек не перетаскиваем — менять его здесь
       неудобно и незачем; порядок рельсов и центра задаётся на странице */

    /* Клавиатура: Alt+←/→ — сторона в рельсе (часы/погоду и любые другие
       виджеты из центра — убрать в рельс) */
    head.setAttribute("aria-keyshortcuts", "Alt+ArrowLeft Alt+ArrowRight");
    head.addEventListener("keydown", e => {
      if (e.target.closest(".switch")) return;
      if (!e.altKey) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        if ((cfg.railLayout || "split") !== "split") return;
        const side = e.key === "ArrowLeft" ? "left" : "right";
        const hs = Array.isArray(cfg.heroSlots) ? cfg.heroSlots : [];
        const hi = hs.indexOf(def.id);
        const inHero = hi >= 0;
        if (!inHero && w.side === side) return;
        e.preventDefault();
        w.side = side;
        if (inHero) {
          hs[hi] = null;
          cfg.heroSlots = hs;
          w.hero = false;
        }
        saveCfg(true);
        renderWidgets();
      }
    });

    card.appendChild(bodyEl);
    widgetList.appendChild(card);
  });
  sW.body.appendChild(widgetList);

  /* --- Язык --- */
  /* Отдельная секция в самом низу: выпадающий список в стиле конвертера
     валют — свой, а не нативный select (нативный popup на тёмной теме
     выглядит белым инородным окном). Опции — самоназвания языков (nativeName
     из LANGS, без перевода); список растёт вверх/вниз по мере добавления
     языков, пилюлями-сегментом на 10+ языков это было бы нечитаемо. */
  const sLang = sectionBlock("lang", "Язык");
  body.appendChild(sLang.sec);

  const langBtn = h("button", "cur-sel lang-sel");
  langBtn.type = "button";
  langBtn.setAttribute("aria-haspopup", "listbox");
  langBtn.setAttribute("aria-expanded", "false");
  const langVal = h("span", "cur-sel-val");
  const langCaret = h("span", "cur-sel-caret");
  langCaret.innerHTML = icon("chevron", 14);
  langBtn.append(langVal, langCaret);

  const syncLangBtn = () => {
    const cur = langOptions().find(o => o.code === (cfg.lang || BASE_LANG));
    langVal.textContent = cur ? cur.name : (cfg.lang || BASE_LANG);
  };
  syncLangBtn();

  let langMenuEl = null;
  const closeLangMenu = () => {
    if (!langMenuEl) return;
    langMenuEl.remove();
    langMenuEl = null;
    langBtn.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", onLangDocDown, true);
    window.removeEventListener("resize", closeLangMenu);
    window.removeEventListener("scroll", onLangScroll, true);
    if (_langMenuClose === closeLangMenu) _langMenuClose = null;
  };
  const onLangDocDown = e => {
    if (langMenuEl && !langMenuEl.contains(e.target) &&
        !(e.target.closest && e.target.closest(".lang-sel"))) closeLangMenu();
  };
  const onLangScroll = e => {
    if (langMenuEl && !langMenuEl.contains(e.target)) closeLangMenu();
  };

  const applyLang = code => {
    closeLangMenu();
    if (code === (cfg.lang || BASE_LANG)) return;
    cfg.lang = code;
    saveCfg(true);
    setLang(code);
    applyLangEverywhere();   /* пересборка панели закроет меню — уже закрыто */
  };

  const openLangMenu = () => {
    closeLangMenu();
    const opts = langOptions();
    const cur = cfg.lang || BASE_LANG;
    langBtn.setAttribute("aria-expanded", "true");
    _langMenuClose = closeLangMenu;

    const menu = h("div", "cur-menu lang-menu");
    menu.setAttribute("role", "listbox");
    menu.setAttribute("aria-label", tr("Язык интерфейса"));
    menu.tabIndex = -1;   /* фокус для клавиатуры, когда поиска нет */

    /* Поиск — только при большом списке языков, на двух пунктах он мешает */
    let find = null;
    if (opts.length > 6) {
      find = h("input", "input cur-menu-find");
      find.type = "text";
      find.placeholder = tr("Поиск языка…");
      find.setAttribute("aria-label", tr("Поиск языка"));
      find.autocomplete = "off";
      menu.appendChild(find);
    }

    const list = h("div", "cur-menu-list");
    menu.appendChild(list);
    document.body.appendChild(menu);
    langMenuEl = menu;

    let items = [];
    let active = -1;
    const markActive = () => {
      items.forEach((it, i) => it.classList.toggle("active", i === active));
      if (items[active]) items[active].scrollIntoView({ block: "nearest" });
    };

    const build = () => {
      const q = find ? find.value.trim().toLowerCase() : "";
      list.innerHTML = "";
      items = [];
      opts.forEach(o => {
        if (q && o.code.toLowerCase().indexOf(q) < 0 && o.name.toLowerCase().indexOf(q) < 0) return;
        const it = h("button", "cur-opt" + (o.code === cur ? " sel" : ""));
        it.type = "button";
        it.setAttribute("role", "option");
        it.setAttribute("aria-selected", o.code === cur ? "true" : "false");
        const nameEl = h("span", "cur-opt-code", o.name);
        const codeEl = h("span", "cur-opt-name", o.code.toUpperCase());
        it.append(nameEl, codeEl);
        it.addEventListener("click", () => applyLang(o.code));
        list.appendChild(it);
        items.push(it);
      });
      if (!items.length) {
        list.appendChild(h("div", "cur-menu-empty", tr("Ничего не найдено")));
        active = -1;
      } else {
        active = items.findIndex(it => it.classList.contains("sel"));
        if (active < 0) active = 0;
      }
      markActive();
    };

    build();
    if (find) find.addEventListener("input", build);

    menu.addEventListener("keydown", e => {
      if (e.key === "Escape") { e.preventDefault(); closeLangMenu(); langBtn.focus(); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!items.length) return;
        active = (active + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        markActive();
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (items[active]) items[active].click();
      } else if (e.key === "Tab") closeLangMenu();
    });

    /* Позиция: под кнопкой, а если внизу не влезает — над ней;
       ширина — по кнопке */
    const r = langBtn.getBoundingClientRect();
    menu.style.left = Math.round(r.left) + "px";
    menu.style.width = Math.round(r.width) + "px";
    const mh = menu.offsetHeight;
    let top = r.bottom + 6;
    if (top + mh > window.innerHeight - 6) {
      top = r.top - 6 - mh;
      if (top < 6) top = Math.max(6, window.innerHeight - mh - 6);
    }
    menu.style.top = Math.round(top) + "px";

    document.addEventListener("pointerdown", onLangDocDown, true);
    window.addEventListener("resize", closeLangMenu);
    window.addEventListener("scroll", onLangScroll, true);
    if (find) find.focus(); else menu.focus();
  };

  langBtn.addEventListener("click", () => {
    if (langMenuEl) closeLangMenu(); else openLangMenu();
  });

  sLang.body.appendChild(field("Язык интерфейса", langBtn, "Интерфейс и форматы дат"));

  /* --- О проекте --- */
  const sAbout = sectionBlock("about", "О проекте");
  body.appendChild(sAbout.sec);
  sAbout.body.appendChild(h("div", "field-hint about",
    tr("OrbitTab {0} — новая вкладка с виджетами, авто-цветом плиток и 4 режимами сетки.", APP_VERSION)));

  const resetAll = h("button", "btn btn-ghost btn-block", icon("trash", 15) + "<span>" + tr("Сбросить все настройки") + "</span>");
  resetAll.type = "button";
  resetAll.addEventListener("click", () => {
    if (!confirm(tr("Сбросить все настройки OrbitTab? Закладки останутся."))) return;
    cfg = cloneDefaults();
    saveCfg(true);
    applyTheme();
    applyRailLayout();
    buildDrawer();
    renderWidgets();
    renderSites();
    ensureSiteColors();
    toast(tr("Настройки сброшены"));
  });
  sAbout.body.appendChild(resetAll);

  /* Аккордеон: из сохранённых настроек может «приехать» несколько открытых
     разделов — оставляем открытым только один */
  const openedSecs = body.querySelectorAll(".sec:not(.closed)");
  if (openedSecs.length > 1) {
    for (let i = 1; i < openedSecs.length; i++) setSectionOpen(openedSecs[i], false);
    saveCfg();
  }
}

/* Расположение виджетов: колонка справа или по сторонам (левый+правый рельсы) */
function applyRailLayout() {
  const split = (cfg.railLayout || "split") === "split";
  document.body.classList.toggle("layout-split", split);
  const left = document.getElementById("widget-rail-left");
  if (left) left.classList.toggle("hidden", !split);
}

/* Синхронизация элементов управления с текущим cfg */
function syncDrawer() {
  const r = drawerRefs;
  if (r.theme) r.theme.setValue(cfg.theme);
  if (r.accentSw) r.accentSw.setValue(cfg.accent);
  if (r.accentWell) r.accentWell.setValue(cfg.accent);
  if (r.presets) r.presets.setValue(cfg.bg);
  if (r.bgWell) r.bgWell.setValue(isColorValue(cfg.bg) ? cfg.bg : "");
  if (r.shape) r.shape.setValue(cfg.tileShape);
  if (r.tileScale) r.tileScale.setValue(cfg.tileScale || 1);
  if (r.tileMode) r.tileMode.setValue(cfg.tileColorMode);
  if (r.tileSw) r.tileSw.setValue(cfg.tileColor);
  if (r.tileWell) r.tileWell.setValue(cfg.tileColor);
}

/* Открытие панели с автоскроллом к нужной секции */
function openDrawer(scrollTo) {
  const panel = document.getElementById("settings-panel");
  const backdrop = document.getElementById("drawer-backdrop");
  panel.classList.add("open");
  backdrop.classList.add("open");
  document.body.classList.add("drawer-open");
  panel.setAttribute("aria-hidden", "false");
  scheduleOrbit3dFit();
  scheduleSnap();
  if (scrollTo) {
    setTimeout(() => {
      const card = panel.querySelector('.widget-settings .wset[data-widget="' + scrollTo + '"]');
      if (!card) return;
      /* Разделы свёрнуты по умолчанию — раскрываем нужный перед прокруткой */
      const sec = card.closest(".sec");
      if (sec && sec.classList.contains("closed")) openSectionExclusive(sec);
      /* Аккордеон: сама карточка виджета тоже свёрнута — раскрываем её,
         иначе пользователь попадает на закрытый блок и не видит настройки */
      if (!card.classList.contains("open")) {
        const head = card.querySelector(".wset-head");
        if (head) head.click();
      }
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      /* Сразу ставим курсор в поле города, если оно есть */
      setTimeout(() => {
        const inp = card.querySelector(".city-ctl input, .wset-body input");
        if (inp) inp.focus({ preventScroll: true });
      }, 380);
    }, 220);
  }
}

function closeDrawer() {
  const panel = document.getElementById("settings-panel");
  document.getElementById("drawer-backdrop").classList.remove("open");
  panel.classList.remove("open");
  document.body.classList.remove("drawer-open");
  panel.setAttribute("aria-hidden", "true");
  scheduleOrbit3dFit();
  scheduleSnap();
}

/* Ширина колонки меняется при открытии/закрытии панели (отступ
   контента) — пересобираем сетку: пересчёт рядов плиток зависит от
   ширины, иначе после открытия настройек ряды остаются под старую
   ширину и «вылезают». Заодно выравниваем блоки по целым пикселям. */
let _orbitFitTimer = null;
function scheduleOrbit3dFit() {
  clearTimeout(_orbitFitTimer);
  _orbitFitTimer = setTimeout(() => { try { renderSites(); } catch (e) {} }, 430);
}

let _snapTimer = null;
function scheduleSnap() {
  clearTimeout(_snapTimer);
  _snapTimer = setTimeout(() => { try { snapPageLayout(); } catch (e) {} }, 430);
}

async function runAction(act) {
  if (act === "weather-geo") {
    if (!navigator.geolocation) { toast(tr("Геолокация не поддерживается")); return; }
    /* Координаты уйдут в Open-Meteo — согласие запрашиваем до геолокации */
    if (!(await ensureDataConsent("locationInfo"))) {
      toast(tr("Нет разрешения на передачу местоположения"));
      return;
    }
    toast(tr("Запрашиваем местоположение…"));
    navigator.geolocation.getCurrentPosition(pos => {
      const w = cfg.widgets.weather;
      w.lat = Number(pos.coords.latitude.toFixed(4));
      w.lon = Number(pos.coords.longitude.toFixed(4));
      /* Город не сохраняем — при рендере подписывается «Ваше местоположение»
         на текущем языке (сохранённый текст менять язык уже не умеет) */
      w.city = "";
      w.data = null;
      w.fetchedAt = 0;
      saveCfg(true);
      buildDrawer();
      fetchWeather().then(() => rerenderWidget("weather"));
    }, () => toast(tr("Доступ к геолокации запрещён")), { timeout: 10000 });
    return;
  }
  if (act === "notes-clear") {
    cfg.widgets.notes.text = "";
    saveCfg(true);
    rerenderWidget("notes");
    toast(tr("Заметки очищены"));
    return;
  }
}

/* ============================================================
   13. ОБОЛОЧКА И ИНИЦИАЛИЗАЦИЯ
   ============================================================ */

/* Заголовок и плейсхолдер поиска — от текущего поисковика и языка */
function syncSearchLang() {
  if (engineBtn && searchInput) {
    engineBtn.title = tr("Поисковик: {0}", currentEngineName);
    searchInput.placeholder = tr("Поиск в {0}…", currentEngineName);
  }
}

/* Переводим всё, что построено скриптов: статика уже применена
   в setLang(), здесь — плитки, виджеты и панель настроек */
function applyLangEverywhere() {
  /* Какая карточка виджета была раскрыта — откроем её снова после пересборки */
  const openCard = document.querySelector(".wset.open");

  buildDrawer();
  if (openCard) {
    const head = document.querySelector('.wset[data-widget="' + openCard.dataset.widget + '"] .wset-head');
    if (head) head.click();
  }

  renderSites();
  renderWidgets();
  syncSearchLang();

  /* Открытые попапы собирались под старый язык — закрываем */
  closeTilePalette();
  const modal = document.getElementById("add-modal");
  if (modal && !modal.classList.contains("hidden")) {
    modal.querySelector("h3").textContent = tr(editingSiteId ? "Редактировать сайт" : "Добавить сайт");
  }
}

function bindShell() {
  const panel = document.getElementById("settings-panel");
  document.getElementById("settings-btn").addEventListener("click", () => {
    if (panel.classList.contains("open")) closeDrawer();
    else openDrawer();
  });
  document.getElementById("close-settings").addEventListener("click", closeDrawer);
  document.getElementById("drawer-backdrop").addEventListener("click", closeDrawer);

  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    closeTilePalette();
    const modal = document.getElementById("add-modal");
    if (modal && !modal.classList.contains("hidden")) closeAddModal();
    else if (panel.classList.contains("open")) closeDrawer();
  });
}

(async function init() {
  try {
    await loadCfg();
  } catch (e) {
    cfg = cloneDefaults();
  }

  /* Язык интерфейса — из конфига, до первой отрисовки (дефолт — английский) */
  try { setLang((cfg && cfg.lang) || BASE_LANG); } catch (e) {}
  /* Согласия Firefox на передачу данных (погода → Open-Meteo, подсказки) */
  try { await initDataConsent(); } catch (e) {}
  /* Видимость строки поиска — из конфига */
  try { applySearchVisibility(); } catch (e) {}

  applyTheme();
  bindShell();
  applyRailLayout();
  buildDrawer();

  try { await initSearchEngines(); } catch (e) {}
  try { await loadSites(); } catch (e) { sites = normalizeSites(defaultSites); renderSites(); }

  applyTileShape(cfg.tileShape);
  document.documentElement.style.setProperty("--tile-scale", String(cfg.tileScale || 1));
  renderWidgets();
  startWidgetTicker();
  initWeather();
  ensureSiteColors();
})();



