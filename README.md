# My Dashboard

A personal dashboard (weather, Google Calendar, trash schedule, train status, world clocks and the yen rate), hosted on GitHub Pages.

See [docs/SPEC.md](docs/SPEC.md) for what each part does and why.

## Run locally

```
npm install
npm run dev        # http://localhost:5173/my-dasboard/
npm test
npm run build
```

## How it is hosted

- `.github/workflows/deploy.yml` builds and publishes the site on every push to `main`.
- `.github/workflows/collect.yml` runs twice a day and writes weather observations, past forecasts and accuracy scores to the `data` branch. The site reads `scores.json` from there.

- `.github/workflows/trash-check.yml` runs monthly and opens an issue when Zushi publishes the next trash calendar.

One-time setup on GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Optional cards that need a one-time setup

Both values are public (not secrets). Add them under **Settings → Secrets and variables → Actions → Variables**, and in `.env.local` for local dev.

- **Google Calendar** (`GOOGLE_CLIENT_ID`): a Google Cloud project with the Calendar API enabled, an OAuth consent screen in Testing with your account as a test user, and a Web OAuth client whose JavaScript origins are `https://frenchie43972.github.io` and `http://localhost:5173`. Sign-in is read-only and the token stays in the browser.
- **Train status and shopping list** (`TRAIN_WORKER_URL`): in `worker/`, run `npm install`, create the database with `npx wrangler d1 create dash-shopping` (put its id in `wrangler.toml`), create the tables with `npx wrangler d1 migrations apply dash-shopping --remote`, set the household passcode with `npx wrangler secret put LIST_PASSCODE`, then `npx wrangler deploy`. Use the `https://dash-trains.<you>.workers.dev` address it prints. Each device asks for the passcode once.
