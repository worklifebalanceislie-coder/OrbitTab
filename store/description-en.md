# OrbitTab — a new tab you can make your own

OrbitTab replaces the Firefox new tab with a customizable speed dial: a search bar
with your choice of engine, a grid of site tiles with automatic colors, and a set
of optional widgets. Everything is configurable, and nothing is collected.

## Features

### Search

- Choose the search engine from the ones Firefox knows (Google, DuckDuckGo,
  Yandex, Wikipedia, GitHub, Brave, Ecosia, Startpage, Qwant, Bing, Mail.ru).
  The query goes through Firefox's built-in search feature directly to that
  engine — OrbitTab never sees or stores your queries.
- Optional autocomplete suggestions (Google, DuckDuckGo, Yandex, Wikipedia,
  Bing) — off by default; enabled in settings with Firefox's permission to
  share search terms.
- The current engine is always visible next to the search box.

### Tiles (speed dial)

- Add, remove and reorder your sites; smooth drag & drop with animations.
- Automatic tile color taken from the site's own favicon, with a per-tile
  color override and a global color setting.
- Five grid shapes: squares, orbits, honeycombs, bubbles and a 3D space view.
- Tile size slider (70–150%) and your own page background: solid color,
  gradient or an image from your computer (button or drag & drop).

### Widgets — all off by default, turn on what you need

- **Clock** — digital or analog, 12/24h, seconds, date.
- **Calendar** — month navigation, configurable first day of week.
- **Weather** — city search or your location, °C/°F, auto-refresh or manual.
- **Notes** — a quick notepad with autosave.
- **Calculator** — expressions with priorities, percent, thousands separators.
- **Currency converter** — 50+ currencies, rates updated automatically.
- **Timer** — countdown with a sound signal; set hours/minutes/seconds or
  type the time directly on the widget.

Arrange widgets by drag & drop or keyboard shortcuts: the clock and weather sit
in the center above the search box, the rest go to the left or right rail.
Disabled widgets disappear completely — no empty space is left behind.

### Appearance

- Interface themes: Dark, Light, Glass.
- Your own accent color for the whole page.
- Page background: preset gradients, a solid color or your own image.
- Interface language: English and Russian (default: English).
- The search bar itself can be hidden if you only need the tiles.

## Privacy, in short

No accounts, no ads, no analytics, no tracking, no cookies. All settings are
stored locally in your browser (`browser.storage.local`) and never leave your
device, except when you use a feature that needs the network:

1. **Search queries** — sent to the search engine you chose, via Firefox's
   built-in search feature. OrbitTab does not see, store or forward them.
2. **Search suggestions** (off by default; only if you enable them in
   Settings → Appearance and approve Firefox's prompt) — the text you type
   is sent to the selected engine's suggestion endpoint (for example
   `suggestqueries.google.com` or `duckduckgo.com`) to show autocomplete
   proposals.
3. **Weather** (only if you enable the widget and approve Firefox's
   data-sharing prompt) — your coordinates (if you press "Use my location")
   or the city you type are sent to the Open-Meteo API to fetch a forecast.
   If you decline, the weather widget simply does not work.
4. **Currency codes** (for example USD, EUR) — sent to open.er-api.com to
   get exchange rates. No personal data is included.
5. **Site favicons** — requested directly from the websites you saved.
   No third-party icon services are used.

A full privacy policy is available at: <PRIVACY_POLICY_URL>

## Permissions

- **storage** — saves your settings.
- **search** — provides the search box and the list of engines.
- **Optional data consents (locationInfo, searchTerms)** — requested by
  Firefox itself, only when you turn on the weather widget, enable search
  suggestions, or ask for your location.
- **Optional access to suggestion endpoints** — the hosts of the official
  autocomplete services of the supported engines
  (`suggestqueries.google.com`, `duckduckgo.com`, `suggest.yandex.ru`,
  `api.bing.com`, `*.wikipedia.org`), requested together with the
  `searchTerms` consent when you enable search suggestions and used only
  to fetch those suggestions.

## Requirements

Firefox 140 or newer.

## Not affiliated

OrbitTab is an independent add-on and is not affiliated with, endorsed by or
sponsored by Mozilla or any search engine listed above.
