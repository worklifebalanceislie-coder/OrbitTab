# OrbitTab — подготовка к публикации на AMO

Файлы для листинга addons.mozilla.org и порядок отправки.

## Файлы

| Файл | Что это |
|---|---|
| `summary-en.txt` | Короткое описание (summary) для листинга, EN — 199/250 символов |
| `summary-ru.txt` | То же, RU — 193/250 символов |
| `description-en.md` | Полное описание листинга, EN (Markdown) |
| `description-ru.md` | Полное описание листинга, RU (Markdown) |
| `privacy-policy.md` | Политика конфиденциальности — **нужно разместить в интернете** |

В `description-*.md` стоит плейсхолдер `<PRIVACY_POLICY_URL>` — заменить на
реальный URL перед вставкой в форму.

## Что нужно сделать вручную перед отправкой

1. **Политика конфиденциальности.** Загрузить `privacy-policy.md` куда-нибудь
   с публичным URL (например, GitHub Pages: включить Pages для репозитория →
   `https://<user>.github.io/<repo>/store/privacy-policy.html`) и заменить
   `<PRIVACY_POLICY_URL>` в описаниях. Внутри `privacy-policy.md` тоже
   заменить `<CONTACT_EMAIL>` на реальную почту.
2. **Иконка.** В `manifest.json` сейчас нет поля `icons` — AMO покажет
   заглушку. Нужен PNG 128×128 (плюс 48/96 в манифесте).
3. **Скриншоты.** Dev Hub принимает скриншоты листинга (рекомендуется
   1280×800): открыть `newtab.html` в Firefox и снять 2–4 кадра (основная
   страница, настройки, виджеты, 3D-режим).
4. **Реальный Firefox.** Проверить установкой через
   `about:debugging#/runtime/this-firefox` (тестовой среды `file://` для
   этого недостаточно): дефолт — английский интерфейс, все виджеты
   выключены, запрос согласия на передачу данных при включении погоды.
5. **Аккаунт разработчика AMO** — регистрация, подтверждение почты.

## Сборка и проверка

```powershell
# Проверка (0 ошибок — готово к отправке)
npx.cmd --yes web-ext lint

# Архив для загрузки → web-ext-artifacts/orbit_tab-1.5.zip
npx.cmd --yes web-ext build
```

`web-ext-config.js` в корне уже исключает из линта и сборки `tools/`,
`store/`, `*.md`, `.git/` — архив содержит только файлы расширения.

## Заполнение формы на AMO

1. [Submit a New Add-on](https://addons.mozilla.org/developers/addon/submit) →
   **On this site (addons.mozilla.org)** → загрузить `orbit_tab-1.5.zip`.
2. **Name** — подтянется из манифеста: `OrbitTab`.
3. **Summary** — вставить из `summary-en.txt` (для RU-версии листинга —
   `summary-ru.txt`).
4. **Description** — вставить из `description-en.md` (AMO поддерживает
   Markdown).
5. **Category** — `Productivity` (альтернатива — `Search Tools`).
6. **Privacy policy URL** — URL из шага 1 «вручную».
7. **Support email / URL** — почта из `privacy-policy.md`.
8. **Keywords** (до 10, каждый до 50 символов):
   `new tab, speed dial, start page, widgets, search, weather, notes,
   timer, currency converter, custom background`
9. **What's new / release notes** — для версии 1.5: «Initial public
   release.» (или краткий список фич).
10. **Data collection** — в манифесте уже объявлено
    `data_collection_permissions: required=[none], optional=[locationInfo,
    searchTerms]`, форму дополнительных вопросов этот ключ закрывает; всё
    раскрыто в описании (раздел Privacy) и в политике. Там же объявлены
    `optional_host_permissions` (5 хостов эндпоинтов подсказок) —
    упомянуть в разделе Permissions описания.

## После отправки

- Первичная проверка (review) обычно занимает до нескольких рабочих дней;
  могут задать вопросы по политике данных — ответить в ветке проверки.
- Обновления: поднять `version` в `manifest.json`, пересобрать и загрузить
  новый архив.
- Метрики установок появятся в дашборде разработчика.
