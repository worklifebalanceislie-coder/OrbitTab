/* ============================================================
   OrbitTab · i18n.js — интерфейсные языки (русский, английский)

   Ключ перевода — сама русская строка:
   - в русском режиме возвращается как есть (словарь не нужен);
   - в английском ищется в STRINGS_EN, при отсутствии — возврат
     исходной строки (интерфейс не «ломается», просто остаётся русским).

   Подстановка {0}, {1}… работает в обоих режимах.
   ============================================================ */
"use strict";

let LANG = "ru";

const STRINGS_EN = {
  /* --- Оболочка (newtab.html) --- */
  "Новая вкладка — OrbitTab": "New Tab — OrbitTab",
  "Настройки": "Settings",
  "Всё сохраняется автоматически": "Everything is saved automatically",
  "Закрыть": "Close",
  "Закрыть настройки": "Close settings",
  "Виджеты слева": "Left widgets",
  "Виджеты": "Widgets",
  "Выбрать поисковую систему": "Choose a search engine",
  "Поиск в интернете…": "Search the web…",
  "Поисковый запрос": "Search query",
  "Найти": "Search",
  "Добавить сайт": "Add site",
  "Редактировать сайт": "Edit site",
  "Название": "Title",
  "Например, YouTube": "e.g. YouTube",
  "Ссылка": "Link",
  "youtube.com": "youtube.com",
  "Цвет плитки": "Tile color",
  "Сохранить": "Save",
  "Отмена": "Cancel",

  /* --- Поиск --- */
  "Поисковик: {0}": "Search engine: {0}",
  "Поиск в {0}…": "Search on {0}…",

  /* --- Плитки: цвет, палитра, модалка --- */
  "Как у сайта": "Site color",
  "Автоматический цвет сайта": "Site's automatic color",
  "Свой цвет": "Custom color",
  "Редактировать: название, ссылка, цвет": "Edit: title, link, color",
  "Редактировать плитку": "Edit tile",
  "Удалить": "Delete",
  "Добавить": "Add",
  "Плитка обновлена": "Tile updated",
  "Цвет {0}": "Color {0}",

  /* --- Фон страницы --- */
  "Готовые темы": "Preset themes",
  "Выбрать цвет фона": "Pick a background color",
  "Изображение": "Image",
  "Сбросить фон": "Reset background",
  "Фон сброшен": "Background reset",
  "Фон сброшен на тему по умолчанию": "Background reset to the default theme",
  "Предпросмотр фона": "Background preview",
  "Своё изображение": "Custom image",
  "Изображение фона": "Background image",
  "Убрать": "Remove",
  "Выберите изображение": "Choose an image",
  "или перетащите файл сюда": "or drop a file here",
  "Нужен файл изображения": "An image file is required",
  "Обрабатываем изображение…": "Processing the image…",
  "Фон обновлён": "Background updated",
  "Не удалось загрузить изображение": "Failed to load the image",
  "Ночь": "Night",
  "Индиго": "Indigo",
  "Космос": "Space",
  "Лес": "Forest",
  "Закат": "Sunset",
  "Океан": "Ocean",
  "Магма": "Magma",
  "Миднайт": "Midnight",

  /* --- Цвет плиток --- */
  "Цвет": "Color",
  "Цвет сайта": "Site color",
  "Авто — фирменный цвет сайта из его иконки": "Auto — the site's brand color taken from its icon",
  "Цвет плиток": "Tile colors",
  "Сбросить определённые цвета": "Reset detected colors",
  "Цвета сайтов будут определены заново": "Site colors will be detected again",

  /* --- Город --- */
  "Например, Казань": "e.g. London",
  "Город": "City",
  "Сейчас: <b>{0}</b>": "Current: <b>{0}</b>",
  "Введите название и выберите из списка": "Type a name and pick from the list",
  "Ничего не найдено": "Nothing found",
  "Сохранено: <b>{0}</b>": "Saved: <b>{0}</b>",
  "Выберите из списка:": "Pick from the list:",
  "Сервис недоступен — проверьте подключение": "Service unavailable — check your connection",

  /* --- Панель настроек: секции и поля --- */
  "Внешний вид": "Appearance",
  "Тема интерфейса": "Interface theme",
  "Тёмная": "Dark",
  "Светлая": "Light",
  "Стекло": "Glass",
  "Влияет на панели, виджеты и эту панель настроек": "Affects panels, widgets and this settings panel",
  "Акцентный цвет": "Accent color",
  "Язык": "Language",
  "Интерфейс и форматы дат": "Interface and date formats",
  "Фон страницы": "Page background",
  "Плитки": "Tiles",
  "Форма": "Shape",
  "Квадраты": "Squares",
  "Орбиты": "Orbits",
  "Соты": "Hexes",
  "Пузырьки": "Bubbles",
  "Космос 3D": "3D Space",
  "Размер": "Size",
  "Масштаб плиток: от 70% до 150% от базового размера": "Tile scale: from 70% to 150% of the base size",
  "Расположение": "Layout",
  "Колонка": "Column",
  "По сторонам": "Both sides",
  "Колонка — все рельс-виджеты справа. По сторонам — календарь, заметки, калькулятор, конвертер и таймер распределяются между левым и правым рельсами (см. «Сторона» у каждого виджета)":
    "Column — all rail widgets on the right. Both sides — calendar, notes, calculator, converter and timer are split between the left and right rails (see «Side» on each widget)",
  "Сторона": "Side",
  "Слева": "Left",
  "Справа": "Right",
  "Действует при расположении «По сторонам»": "Applies when the layout is «Both sides»",
  "О проекте": "About",
  "OrbitTab {0} — новая вкладка с виджетами, авто-цветом плиток и 4 режимами сетки.":
    "OrbitTab {0} — a new tab with widgets, automatic tile colors and 4 grid layouts",
  "Сбросить все настройки": "Reset all settings",
  "Сбросить все настройки OrbitTab? Закладки останутся.": "Reset all OrbitTab settings? Your bookmarks will stay.",
  "Настройки сброшены": "Settings reset",

  /* --- Длительность таймера в настройках --- */
  "часов": "hours",
  "минут": "minutes",
  "секунд": "seconds",
  "{0} час": "{0} h",
  "{0} мин": "{0} min",

  /* --- Действия --- */
  "Геолокация не поддерживается": "Geolocation is not supported",
  "Запрашиваем местоположение…": "Requesting your location…",
  "Моё местоположение": "My location",
  "Доступ к геолокации запрещён": "Location access denied",
  "Заметки очищены": "Notes cleared",

  /* --- Виджеты: общее --- */
  "Выше": "Move up",
  "Ниже": "Move down",

  /* --- Часы --- */
  "Часы": "Clock",
  "Аналоговые часы": "Analog clock",
  "Вид": "Style",
  "Цифровые": "Digital",
  "Аналоговые": "Analog",
  "Формат времени": "Time format",
  "24 часа": "24-hour",
  "12 часов": "12-hour",
  "Секунды (для цифровых)": "Seconds (digital only)",
  "Показывать дату": "Show date",

  /* --- Календарь --- */
  "Календарь": "Calendar",
  "Неделя начинается": "Week starts on",
  "С понедельника": "On Monday",
  "С воскресенья": "On Sunday",
  "пн": "Mon",
  "вт": "Tue",
  "ср": "Wed",
  "чт": "Thu",
  "пт": "Fri",
  "сб": "Sat",
  "вс": "Sun",
  "Предыдущий месяц": "Previous month",
  "Следующий месяц": "Next month",
  "сегодня": "today",

  /* --- Погода --- */
  "Погода": "Weather",
  "Моё местоположение": "My location",
  "Единицы": "Units",
  "Обновлять": "Refresh every",
  "15 мин": "15 min",
  "30 мин": "30 min",
  "1 час": "1 hour",
  "Вручную": "Manual",
  "Город не выбран": "No city selected",
  "Выбрать город": "Choose a city",
  "Загружаем погоду…": "Loading weather…",
  "Ваше местоположение": "Your location",
  "Ощущается {0}°": "Feels like {0}°",
  "Ясно": "Clear",
  "Малооблачно": "Partly cloudy",
  "Облачно": "Cloudy",
  "Пасмурно": "Overcast",
  "Туман": "Fog",
  "Изморозь": "Rime",
  "Морось": "Drizzle",
  "Сильная морось": "Heavy drizzle",
  "Ледяная морось": "Freezing drizzle",
  "Небольшой дождь": "Light rain",
  "Дождь": "Rain",
  "Сильный дождь": "Heavy rain",
  "Ледяной дождь": "Freezing rain",
  "Сильный ледяной дождь": "Heavy freezing rain",
  "Небольшой снег": "Light snow",
  "Снег": "Snow",
  "Сильный снег": "Heavy snow",
  "Снежные зёрна": "Snow grains",
  "Ливень": "Shower",
  "Сильный ливень": "Heavy shower",
  "Очень сильный ливень": "Violent shower",
  "Снегопад": "Snow shower",
  "Сильный снегопад": "Heavy snow shower",
  "Гроза": "Thunderstorm",
  "Гроза с градом": "Thunderstorm with hail",
  "Сильная гроза с градом": "Severe thunderstorm with hail",

  /* --- Заметки --- */
  "Заметки": "Notes",
  "Автосохранение": "Autosave",
  "Очистить заметки": "Clear notes",
  "Быстрая заметка…\nСписок дел, идеи, ссылки": "Quick note…\nTo-dos, ideas, links",
  "Сохранено": "Saved",
  "{0} стр.": "{0} lines",
  "Не сохранено (авто выкл.)": "Not saved (autosave off)",
  "Ввод…": "Typing…",

  /* --- Калькулятор --- */
  "Калькулятор": "Calculator",
  "Знаков после запятой": "Decimal places",
  "Авто": "Auto",

  /* --- Конвертер валют --- */
  "Конвертер": "Converter",
  "Обновление курсов": "Rate updates",
  "6 ч": "6 h",
  "24 ч": "24 h",
  "Сумма": "Amount",
  "Из какой валюты": "From currency",
  "В какую валюту": "To currency",
  "Поменять местами": "Swap",
  "Обновить курс": "Refresh rate",
  "Курс на {0}, обновлён в {1}": "Rate for {0}, updated at {1}",
  "курсы пока не загружены": "rates not loaded yet",
  "Поиск валюты…": "Search currency…",
  "Поиск валюты": "Search currency",

  /* --- Таймер --- */
  "Таймер": "Timer",
  "Длительность": "Duration",
  "Точно: часы, минуты и секунды — или время можно ввести прямо на виджете (клик по цифрам)":
    "Exact: hours, minutes and seconds — or type the time right on the widget (click the digits)",
  "Звуковой сигнал": "Sound signal",
  "Клик — задать время вручную": "Click to set the time manually",
  "Длительность таймера": "Timer duration",
  "Часы": "Hours",
  "Минуты": "Minutes",
  "Секунды": "Seconds",
  "ч": "h",
  "мин": "min",
  "сек": "sec",
  "Сброс": "Reset",
  "Старт": "Start",
  "Пауза": "Pause",
  "Укажите время: часы, минуты или секунды": "Set the time: hours, minutes or seconds",
  "Таймер завершён": "Timer finished",
};

/* Локаль для форматирования дат и чисел */
function langTag() { return LANG === "en" ? "en-US" : "ru-RU"; }

function isLang(v) { return v === "en" || v === "ru"; }

/* Перевод: s — русская строка-ключ, дальше — подстановки {0}, {1}… */
function tr(s, ...args) {
  const key = String(s == null ? "" : s);
  let out = key;
  if (LANG === "en" && Object.prototype.hasOwnProperty.call(STRINGS_EN, key)) {
    out = STRINGS_EN[key];
  }
  if (args.length) {
    out = out.replace(/\{(\d+)\}/g, (m, i) =>
      args[i] === undefined || args[i] === null ? m : String(args[i]));
  }
  return out;
}

/* Статичный текст newtab.html — через data-i18n-атрибуты */
function applyLangStatic() {
  document.documentElement.lang = LANG;
  document.title = tr("Новая вкладка — OrbitTab");

  document.querySelectorAll("[data-i18n]").forEach(el => {
    el.textContent = tr(el.getAttribute("data-i18n"));
  });
  document.querySelectorAll("[data-i18n-html]").forEach(el => {
    el.innerHTML = tr(el.getAttribute("data-i18n-html"));
  });
  document.querySelectorAll("[data-i18n-title]").forEach(el => {
    el.title = tr(el.getAttribute("data-i18n-title"));
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach(el => {
    el.placeholder = tr(el.getAttribute("data-i18n-placeholder"));
  });
  document.querySelectorAll("[data-i18n-label]").forEach(el => {
    el.setAttribute("aria-label", tr(el.getAttribute("data-i18n-label")));
  });
}

/* Язык берём из зеркала конфига в localStorage, чтобы статика
   была переведена ещё до полной загрузки настроек */
(function initLang() {
  try {
    const raw = localStorage.getItem("orbit_cfg");
    if (raw) {
      const c = JSON.parse(raw);
      if (c && isLang(c.lang)) LANG = c.lang;
    }
  } catch (e) {}
  applyLangStatic();
})();
