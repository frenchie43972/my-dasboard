# Dashboard Specification

These are the decisions agreed with the owner. If something here changes, update this file in the same change.

## Global
- Languages: English / Japanese toggle
- Units: US / metric toggle, applied everywhere
- Theme: background that follows the weather and time of day (animated rain, a sky color that changes from sunrise to night), frosted-glass cards, light/dark switch
- Layout: cards can be rearranged and the layout is saved per device
- Works on PC, laptop and phone browsers; installable as a PWA

## Weather (first priority)
**Goal:** the most accurate hour-by-hour forecast possible for Zushi, especially rain timing and wind gusts. Accuracy is measured, not assumed.

### Data sources
- Open-Meteo, a free keyless service that serves several models: JMA MSM/GSM, ECMWF, GFS, ICON and others; ensemble forecasts for the 10-day view; geocoding for city search
- JMA high-resolution precipitation nowcast (radar, 5-minute steps, about 1 to 2 hours ahead) for Japan. It has no official API. If it fails, fall back to a global radar service (for example RainViewer).
- Warnings: JMA for Japan, US National Weather Service (api.weather.gov) for the US, and whatever official alerts are available elsewhere
- In the US, prefer HRRR (the US high-resolution model) and NWS radar

### Views
- **Next 2 hours:** animated radar plus a rain timeline in 5 to 15 minute steps
- **Today:** hourly, with a confidence band where the models disagree
- **5-day:** daily high, low, rain chance and peak gust, with confidence
- **10-day:** ranges and probabilities from the ensembles, clearly labeled as less certain

### Headline card: "Rain & wind outlook"
- A plain-language summary, for example: "Dry until 4:40pm, then showers. Gusts up to 13 m/s this evening."
- Finds the next dry window
- Wind gusts get top billing: colored strength levels (calm / breezy / strong / dangerous) with adjustable thresholds, plus direction arrows
- **Hot pavement caution** when the ground is likely too hot for paws or bare feet (based on air temperature, sun and UV)

### Warnings banner
- Shown at the top when any warning is active (heavy rain, strong wind, typhoon, heat stroke)

### City search
- Zushi is always the default. Search any city or use the current location.
- The best local model is chosen automatically by location. The nowcast is best in Japan and the US and coarser elsewhere.

### Accuracy scoreboard (Zushi only)
- A GitHub Actions job (twice a day) scores what each model forecast a day ahead (Open-Meteo's previous-runs archive) against JMA's official records at the two nearest stations, Tsujido and Miura (12 to 14 km away). Both sources are archives, so a skipped run is filled in by the next one
- The record goes back one year; scores and weights use the last 90 days. No radar (JMA publishes no radar archive we know of), and no gust scores for JMA or ECMWF (not in the archive)
- Rankings focus on rain timing and gusts. The combined forecast gives more weight to the models that score best.
- Shows a small notice while data is collecting, for example: "Learning Zushi's weather: 200 of about 672 hours scored." It hides once there is enough data.

## Google Calendar
- The owner's Google account only, read-only (`calendar.readonly`), signed in through Google Identity Services in the browser
- Week view and month view, with a switch between them
- The account is added as a test user on the Google Cloud OAuth consent screen. It is never written in code.

## Yen rate
- Shown as "¥155 per $1" (USD/JPY)
- Daily reference rate from Frankfurter v2 (free, no key, CORS open)
- Change vs yesterday and over 30 days, a 30-day sparkline with low/high, and two fixed conversions ($100, ¥10,000). Arrows are neutral (no good/bad colouring).

## World clocks
- JST, the US time zones (Eastern, Central, Mountain, Pacific, Alaska, Hawaii) and England (Europe/London, which follows UK summer time)
- Style: glass tiles with a small analog face, a sun/moon icon for day or night there, the time, whether it is yesterday/today relative to Zushi, and the hour offset with the zone abbreviation. Zushi is the large tile at the top.

## Train status
- JR Yokosuka Line and Keikyu lines: normal, delayed or suspended, with the reason when available
- Source: the operators' own status pages (JR East `traininfo.jreast.co.jp` Kanto overview and Yokosuka Line page; Keikyu `unkou.keikyu.co.jp`), read by a small Cloudflare Worker in `worker/`. No API key is needed (ODPT returns 403 without one and its Keikyu coverage was unclear). The worker parses the pages, caches the result for 3 minutes and adds CORS headers for the site and localhost. The card polls every 5 minutes and links each line to the official page.
- Keikyu's page gives one network-wide headline, not per-line status.

## Shopping list
- A cart button in the header (next to units and theme) opens a shared list for the two of us. Add, edit, tick off and delete items; "Clear ticked" removes everything bought. The button shows how many things are still to buy.
- Stored in the worker's Cloudflare D1 database so every device sees the same list. Each device keeps a copy and queues changes, so it opens instantly and works with poor signal; changes sync when the panel opens, on refresh and when the connection returns (no live updates).
- Protected by a household passcode (worker secret, never in the repo), entered once per device. Ten wrong tries from one address lock it out for 15 minutes. Deleted items are kept for 14 days, then removed. Limits: 300 items, 200 characters each.

## Trash schedule
- Zushi city collection calendar: what goes out today and tomorrow, with a reminder the evening before
- The household is in Zushi's **北・東地区** (north/east collection area, half the city). Store only the area's rules and dates, no street address.
- Rules below were checked against every month of the official 2026-10 to 2027-09 北・東地区 calendar PDF (read 2026-12-07).

| Category | Rule |
|---|---|
| 燃やすごみ (burnables) + 生ごみ (food waste, from Nov 2026) | Every Tue & Fri |
| 容器包装プラスチック (plastic packaging) | Every Wed |
| 不燃ごみ・ペットボトル (non-burnables, PET bottles) | Every Thu |
| あきびん (glass bottles) | 2nd & 4th Wed |
| 草・葉・植木ごみ (grass, leaves, garden waste) | 1st, 3rd & 5th Mon |
| 危険有害ごみ・小型家電 (hazardous waste, small appliances) | 2nd & 4th Mon |

- "Nth weekday" means the Nth occurrence of that weekday in the calendar month.
- National holidays are **normal collection days**.
- No collection on 2026-12-31 and 2027-01-01 (the only exceptions in this calendar).
- Put items out by 8:30am on collection day.
- Group collection (集団資源回収): paper/cloth, aluminum cans, steel cans and household metal (紙・布類, アルミ缶, スチール缶, 家庭金物) all go out **every Saturday** for this household. Group collection runs on its own; the 2026-12-31/2027-01-01 exceptions belong to the city calendar only.

### Keeping it current
- The widget computes dates from the rules, so it keeps working day to day and month to month with no updates.
- Only a new yearly calendar (each October) can change the rules or exceptions.
- A monthly GitHub Actions check looks at the city's calendar page for a new 北・東地区 PDF (the next one is expected to be named like `27-28kita.pdf`). When one appears, the dashboard shows a "New trash calendar available: ask Claude to update it" notice, and the job opens a GitHub issue.
- As a backstop, the widget also shows the notice from September 1 of the calendar's last year until the data is updated.
- Updating means reading the new PDF (it is image-based, so it can't be parsed automatically) and editing the data file. Claude does this on request.

## Open questions
1. **Clock style.** To be decided during UI work.
## Decided
- Hosting: the repo is public; the site is served by GitHub Pages.

## Layout and look
- Masonry layout: each card keeps its natural height and drops into the shortest column (1 column on phones, 2 on tablets/laptops, 3 on wide screens). Card sizes: normal, wide (2 columns), full (whole row).
- Dragging reorders live (other cards move aside); the order is saved per device. `LAYOUT_VERSION` in settings resets saved layouts once when the default arrangement changes.
- Weather is one full-width panel (outlook, forecast, radar, accuracy as inner sections) that moves as a unit.
- World clocks: a full-width strip, one row of 8 on wide screens, 4 on tablets, 2 compact columns on phones.
- Trash: colour-coded tags with an icon per category; today/tomorrow use larger icon tiles.
- Liquid glass: clear glass with rim light, top gloss and edge refraction (Chromium), over slowly drifting colour lights tinted by the weather and time of day, so the glass has something to bend.
