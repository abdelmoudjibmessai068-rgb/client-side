# Astronomy Picture of the Day

Client-side browser for NASA's Astronomy Picture of the Day built with semantic HTML5, one custom-property stylesheet, and vanilla ES modules.

## Running locally

Because the app uses ES modules (`<script type="module">`), serve the folder over HTTP rather than opening `index.html` with `file://`:

```sh
python -m http.server 8000
# or use VS Code Live Server
```

Open `http://localhost:8000`.

If NASA's API is unreachable or offline, the app explains what happened and loads five curated NASA APOD sample entries (including Hubble and Webb views of the Eagle Nebula for immediate side-by-side comparison).

## Standout feature: Compare pictures

Implemented as its own module (`js/compare.js`) with its own slice of state (`state.compare`), render function (`renderCompare`), and view:

- Stage any two loaded pictures from Explore or choose them directly in Compare.
- Switch between **Side by side** and **Split overlay** (interactive registered `clip-path` divider with keyboard-accessible range slider).
- Swap slots, clear selection, and read an aligned comparison table (date, media type, credit, explanation).
- Persists in `localStorage` and syncs to URL query parameters (`?view=compare&a=YYYY-MM-DD&b=YYYY-MM-DD`).

## Architecture

- `index.html` — Semantic landmarks, skip link, labeled forms, and native `<dialog>` detail viewer.
- `styles.css` — Single stylesheet with `:root` dark observatory palette and `[data-theme="light"]` reading-room palette, Flexbox for control rows, Grid for layout and gallery, `@container` queries on gallery entries, BEM naming, `:focus-visible`, and `prefers-reduced-motion`.
- `js/api.js` — Client for NASA's current public APOD endpoint (`https://science.nasa.gov/wp-json/wp/v2/apod-basic`, which replaced the retired `api.nasa.gov/planetary/apod` on December 1, 2026) with date validation (`1995-06-16` to today), single-date slug routing (`/YYMMDD`), request timeout, `sessionStorage` response cache, safe HTML-to-text normalization via `DOMParser`, video `<source>`/`<iframe>` extraction, and typed error handling.
- `js/state.js` — Centralized state store, filtering, URL sync, and `localStorage` persistence (theme, compare selection).
- `js/compare.js` — Standalone Compare feature module.
- `js/render.js` — Safe DOM rendering via `createElement` and `textContent` only (no raw `innerHTML` with API data).
- `js/app.js` — Event wiring, inline form validation, keyboard navigation (`ArrowLeft`/`ArrowRight` in detail dialog, focus restoration), and boot flow.
- `js/sample-data.js` — Verified offline/fallback APOD entries.

## Design choices

- **Palette**: Cool slate-obsidian observatory ground (`#13161C`, `#1B2029`) with soft starlight ink (`#E8ECF2`) and celestial cerulean accent (`#78B2E0`) so photographs stay the visual focus; paired with a cool silver-slate light mode (`#EDF0F4`, `#181C24`, `#1A548A`).
- **Typography**: `Newsreader` (optical serif) for titles and astronomical essays paired with `Atkinson Hyperlegible` for UI controls, capped at 62–66 characters per line, sentence case throughout.
- **Motion**: One quiet settle on the featured photograph load and direct response to the split slider, gated behind `prefers-reduced-motion: no-preference`.

## Security and privacy notes

- **XSS**: All API fields are inserted as text nodes; external URLs must be `http:`/`https:`, and embedded video iframes allow only `https:` YouTube/Vimeo hosts with `sandbox`.
- **API keys**: NASA's current `science.nasa.gov/wp-json/wp/v2/apod-basic` endpoint is public and requires no API key. For APIs that do require keys, client-side JavaScript cannot keep secrets — requests should go through a server-side proxy instead.
