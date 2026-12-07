# My Dashboard

A personal dashboard for a household in Zushi, Kanagawa, Japan, checked several times a day on a PC, a laptop and phones. The full feature decisions are in [docs/SPEC.md](docs/SPEC.md). Read it before you build or change a widget.

## Stack
- React + Vite + TypeScript (strict)
- Tailwind CSS for styling, Framer Motion for animation
- react-i18next for English / Japanese (every user-facing string goes through i18n; no hard-coded text)
- Installable PWA (home-screen icon on phones)
- Static site with no server of its own, hosted on GitHub Pages from a public repo
- A scheduled GitHub Actions job (hourly) collects weather data for the accuracy scoreboard and commits JSON to the repo
- A Cloudflare Worker (`worker/`) reads the official JR East and Keikyu status pages and returns JSON (no key needed)

## Hard rules
- **No secrets in client code, ever.** The repo and the site are both public. Only keyless APIs and public-by-design IDs (such as the Google OAuth client ID) may appear in the code. Anything that needs a real key runs in the GitHub Actions job, with the key stored as a repository secret.
- **No personal details in the repo.** No email addresses, home address or neighborhood. The Google account is set up as a test user in Google Cloud, not in code. The trash schedule stores only the collection rules, not the district name.
- **Calendar data stays in the browser.** Read-only Google sign-in (`calendar.readonly`); nothing is cached to the repo or sent anywhere else.
- **Be honest about forecast certainty.** Show model disagreement as reduced confidence. Never show minute-level precision beyond the roughly 2-hour nowcast range.
- **Every unit-bearing value supports US and metric** (°F/°C, mph/km/h, in/mm), using one global toggle stored per device.
- **Every external source needs a fallback.** A widget that fails shows a clear "unavailable" state and never breaks the page.

## Defaults
- Default location: Zushi (35.2956, 139.5803), time zone Asia/Tokyo
- Refresh: on load, on manual refresh, and in the background every 3 hours; cache the last data per device so the page appears instantly
- Theme: background that follows the current weather and time of day, frosted-glass cards, light/dark switch
- Cards can be rearranged; the layout is saved per device

## Project layout
- `src/widgets/<name>/`: one folder per widget. Weather has: `api.ts` (Open-Meteo), `consensus.ts` (combining models, pure), `outlook.ts` (plain-language outlook, pure), `jma.ts` (radar tiles, shared with scripts, no DOM), `nowcast.ts`, `warnings.ts`, a context provider and one component per card
- `src/components/`: shell (header, background, card, drag-and-drop grid, settings)
- `src/lib/`: shared code (units, i18n, settings, cache hook `useCachedData`, `useNow`, formatting)
- `src/locales/en.ts`, `ja.ts`: all UI text; `ja.ts` is typed against `en.ts`, so a missing key fails the build
- `scripts/collect.ts`: the hourly collector; `scripts/score.ts`: scoring (pure, tested)
- The **`data` branch** (not `main`) holds what the collector writes; the site reads `scores.json` from raw.githubusercontent.com
- `src/config.ts`: public build-time settings (`VITE_GOOGLE_CLIENT_ID`, `VITE_TRAIN_WORKER_URL`), set as GitHub repository variables for the deploy and in `.env.local` for dev. Empty means the card shows a "not set up" state
- `scripts/trash-check.ts` (monthly workflow `trash-check.yml`): looks for the next trash calendar PDF and opens an issue when it appears
- New cards: add the component, register it in `CARDS` in `src/App.tsx` with a size (`normal`, `wide`, `full`) and its id in `DEFAULT_CARDS` in `src/lib/settings.tsx`. Layout is masonry (`src/components/masonry.ts`, pure); cards are positioned with left/top, not transforms, because dnd-kit measures droppables ignoring transforms
- Weather cards render inside `WeatherPanel`; a `Card` inside `NestedCard` context draws as an inner section without a drag handle

## Commands
- `npm run dev`: dev server at http://localhost:5173/my-dasboard/ (the base path matches GitHub Pages)
- `npm test`: unit tests (vitest)
- `npm run build`: type-check and production build
- `npm run lint`: oxlint
- `npm run collect -- <dir>`: run the collector once into a local folder (never commit its output to `main`)

## Gotchas
- Open-Meteo returns data per model as `<variable>_<model>`; JMA has no gusts or rain probability, so consensus code must skip nulls.
- JMA radar has no official API; colours map to rain rates via `JMA_SCALE` (checked against live tiles).
- Store times as epoch ms and format with the place's time zone (`forecast.timezone`), never the browser's.
- GitHub can pause scheduled workflows on repos without recent activity; if the collector stops, re-enable it in the Actions tab.
