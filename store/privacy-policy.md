# Privacy Policy — OrbitTab

**Last updated: December 8, 2026**

OrbitTab ("the extension") is a new-tab page for Firefox. This policy
explains, in plain language, what happens with your data.

## The short version

The extension has **no servers of its own and collects no personal data**.
There are no accounts, no ads, no analytics, no crash reporting, no cookies
and no tracking. Your settings stay on your device.

## What is stored on your device

- Your settings (tiles, widgets, colors, language, background) are saved in
  Firefox's local extension storage (`browser.storage.local`), with a backup
  copy in the page's `localStorage`.
- Your notes, calculator expression, timer state and last currency rates are
  stored the same way — locally only.

All of this stays on your computer. Uninstalling the extension, or clearing
the extension's data, removes it.

## What can leave your device

Only when you actively use the corresponding feature:

### 1. Search queries — to your chosen search engine

When you submit a query in the search box, it is passed to Firefox's
built-in search feature and sent to the search engine you selected
(Google, DuckDuckGo, Yandex, Wikipedia, etc.). OrbitTab does not see,
store or forward your queries to anyone else. What the search engine does
with your query is governed by that engine's own privacy policy.

### 2. Weather — to Open-Meteo (only with your consent)

If you enable the weather widget, Firefox shows its built-in data-sharing
prompt. The extension declares one optional data type: **location**.

- If you press "Use my location", your coordinates are sent to
  `api.open-meteo.com` to fetch a forecast.
- If you search for a city, the typed city name is sent to
  `geocoding-api.open-meteo.com` (also Open-Meteo) to find its
  coordinates, and then to `api.open-meteo.com` for the forecast.

If you decline the prompt, the weather widget does not work and no location
data is sent. You can turn the widget off at any time.

### 2. Search suggestions — to your chosen search engine (only if enabled)

Suggestions are **off by default**. If you turn them on in
Settings → Appearance → "Search suggestions", Firefox asks for your
permission to share search terms (the `searchTerms` data type). The same
prompt also grants access to the suggestion endpoints of the supported
engines (`suggestqueries.google.com`, `duckduckgo.com`,
`suggest.yandex.ru`, `api.bing.com`, `*.wikipedia.org`) — without it the
browser blocks these requests as cross-origin; this access is used only
to fetch suggestions. While you type, the text entered so far is sent to
the suggestion endpoint of the search engine you selected to fetch
autocomplete proposals. If you decline the prompt, suggestions stay off
and nothing is sent. You can turn them off at any time.

### 3. Currency codes — to open.er-api.com

The currency converter sends the three-letter currency codes you selected
(for example `USD`, `RUB`) to `open.er-api.com` to download exchange rates.
No personal data is included.

### 4. Site favicons — to the sites themselves

Tile icons are requested directly from the websites you saved
(`https://site/favicon.ico` and the site's root domain). If no icon exists,
a letter placeholder is drawn instead. Third-party favicon services are not
used.

## Third parties involved

| Service | Purpose | Data sent | Policy |
|---|---|---|---|
| Open-Meteo (`api.open-meteo.com`, `geocoding-api.open-meteo.com`) | Weather forecast and city lookup | Coordinates or city name (with your consent) | https://open-meteo.com/en/docs/terms |
| Your selected search engine | Web search and (if enabled) autocomplete suggestions | Search query or its prefix (via Firefox for search; directly for suggestions) | The engine's own policy |
| open.er-api.com | Currency exchange rates | Currency codes | https://www.exchangerate-api.com/terms |

The extension itself communicates with no other third parties: no analytics,
no ad networks, no telemetry.

## Children's privacy

The extension is not directed to children and collects no information from
anyone, including children.

## Changes to this policy

If the extension ever starts transmitting additional data, this policy will
be updated and the version of the extension will be increased accordingly.
The "Last updated" date above will be changed too.

## Contact

Questions about privacy: <CONTACT_EMAIL>

(Replace `<CONTACT_EMAIL>` above with your real contact address before
publishing.)
