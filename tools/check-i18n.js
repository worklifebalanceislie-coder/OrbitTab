#!/usr/bin/env node
/* ============================================================
   OrbitTab · tools/check-i18n.js — проверка полноты переводов

   Запуск из корня проекта:  node tools/check-i18n.js

   Проверяет:
   1) для каждого языка из LANGS (кроме базового) — есть ли перевод
      у каждой пользовательской строки из JS (вызовы tr(), label/t/hint
      в настройках, названия тем, дней, погоды) и из data-i18n-атрибутов
      newtab.html;
   2) словарные статьи, которые больше нигде не используются;
   3) что у каждого языка из LANGS объявлен словарь в STRINGS.

   Код выхода: 1 — есть непереведённые строки или языки без словаря.
   ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const JS_FILES = ["core.js", "newtab.js", "widgets.js", "orbit3d.js"];
const HTML_FILES = ["newtab.html"];
const CYR = /[\u0400-\u04FF]/;

/* Строки, которые живут в самом i18n.js (document.title и т.п.) */
const EXTRA_KEYS = ["Новая вкладка — OrbitTab"];

/* --- 1. Читаем реестр LANGS и словари STRINGS из i18n.js --- */
const i18nSrc = fs.readFileSync(path.join(ROOT, "i18n.js"), "utf8");

const baseLang = (i18nSrc.match(/const BASE_LANG = "([a-z]+)"/) || [])[1];
if (!baseLang) { console.error("Не найден BASE_LANG в i18n.js"); process.exit(1); }

const langs = [];
const langsMatch = i18nSrc.match(/const LANGS = \[([\s\S]*?)\];/);
if (langsMatch) {
  const re = /\{\s*code:\s*"([a-z]+)",\s*nativeName:\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(langsMatch[1]))) langs.push({ code: m[1], nativeName: m[2] });
}

/* Объект словаря: от открывающей фигурной скобки до парной закрывающей */
function readObject(src, fromIndex) {
  let depth = 0, inStr = null;
  for (let i = fromIndex; i < src.length; i++) {
    const c = src[i];
    if (inStr) { if (c === "\\") { i++; continue; } if (c === inStr) inStr = null; continue; }
    if (c === '"' || c === "'") { inStr = c; continue; }
    if (c === "{") depth++;
    else if (c === "}") { depth--; if (!depth) return src.slice(fromIndex, i + 1); }
  }
  return "";
}

const dicts = {};
const dictSources = {};
for (const lang of langs) {
  const decl = i18nSrc.match(new RegExp("const STRINGS_" + lang.code.toUpperCase() + " = \\{"));
  if (!decl) { dicts[lang.code] = null; continue; }
  const open = i18nSrc.indexOf("{", decl.index);
  const body = readObject(i18nSrc, open);
  dictSources[lang.code] = body;
  try { dicts[lang.code] = eval("(" + body + ")"); }
  catch (e) { dicts[lang.code] = null; }
}

const strDecl = i18nSrc.match(/const STRINGS = \{([^}]*)\}/);
const registered = strDecl ? strDecl[1] : "";

/* --- 2. Собираем пользовательские строки из исходников --- */
function stripComments(s) {
  let out = "", i = 0;
  while (i < s.length) {
    if (s[i] === "/" && s[i + 1] === "/") { while (i < s.length && s[i] !== "\n") i++; continue; }
    if (s[i] === "/" && s[i + 1] === "*") { i += 2; while (i < s.length && !(s[i] === "*" && s[i + 1] === "/")) i++; i += 2; continue; }
    const c = s[i];
    if (c === '"' || c === "'" || c === "`") {
      const q = c; let str = ""; i++;
      while (i < s.length && s[i] !== q) {
        if (s[i] === "\\") { str += { n: "\n", t: "\t", '"': '"', "'": "'", "\\": "\\" }[s[i + 1]] ?? s[i + 1]; i += 2; continue; }
        if (s[i] === "\n" && q !== "`") break;
        str += s[i]; i++;
      }
      i++; out += q + str + q; continue;
    }
    out += c; i++;
  }
  return out;
}

const keys = new Set(EXTRA_KEYS);
for (const f of JS_FILES) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) continue;
  const src = stripComments(fs.readFileSync(p, "utf8"));
  const re = /(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;
  let m;
  while ((m = re.exec(src))) {
    const lit = m[2].replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    if (CYR.test(lit)) keys.add(lit);
  }
}
for (const f of HTML_FILES) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) continue;
  const html = fs.readFileSync(p, "utf8");
  const re = /data-i18n(?:-[a-z]+)?\s*=\s*"([^"]*)"/g;
  let m;
  while ((m = re.exec(html))) keys.add(m[1]);
}

/* --- 3. Проверки --- */
let failed = false;

for (const lang of langs) {
  if (lang.code === baseLang) continue;
  const label = lang.code + " (" + lang.nativeName + ")";
  if (!new RegExp("(^|[\\s{,])" + lang.code + "\\s*:").test(registered)) {
    console.log("✗ " + label + ": язык есть в LANGS, но нет словаря в STRINGS");
    failed = true;
    continue;
  }
  const dict = dicts[lang.code];
  if (!dict) { console.log("✗ " + label + ": не удалось прочитать словарь STRINGS_" + lang.code.toUpperCase()); failed = true; continue; }

  const missing = [...keys].filter(k => !(k in dict)).sort();
  if (missing.length) {
    failed = true;
    console.log("✗ " + label + ": нет перевода — " + missing.length);
    missing.forEach(k => console.log("      «" + k.replace(/\n/g, "\\n") + "»"));
  } else {
    console.log("✓ " + label + ": переведено всё (" + Object.keys(dict).length + " строк)");
  }
}

/* Дубли ключей в словаре: поздняя статья незаметно перетирает раннюю */
for (const lang of langs) {
  if (lang.code === baseLang) continue;
  const body = dictSources[lang.code];
  if (!body) continue;
  const seen = new Map();
  const re = /^\s*"((?:\\.|[^"\\])*)"\s*:/gm;
  let m;
  let dups = 0;
  while ((m = re.exec(body))) {
    const key = m[1].replace(/\\n/g, "\n").replace(/\\"/g, '"');
    if (seen.has(key)) {
      dups++;
      console.log("✗ " + lang.code + ": дубль статьи «" + key.replace(/\n/g, "\\n") + "» — вторая статья затирает первую");
      failed = true;
    } else {
      seen.set(key, true);
    }
  }
  if (!dups && langs.length > 1) console.log("✓ " + lang.code + ": дублей статей нет (" + seen.size + " ключей)");
}

for (const lang of langs) {
  if (lang.code === baseLang) continue;
  const dict = dicts[lang.code];
  if (!dict) continue;
  const dead = Object.keys(dict).filter(k => !keys.has(k));
  if (dead.length) {
    console.log("· " + lang.code + ": неиспользуемые статьи — " + dead.length);
    dead.sort().forEach(k => console.log("      «" + k.replace(/\n/g, "\\n") + "»"));
  }
}

console.log(failed ? "\nЕсть непереведённые строки." : "\nВсе строки переведены.");
process.exit(failed ? 1 : 0);
