# My Dashboard

A personal dashboard (weather first; calendar, yen rate, clocks, trains and trash schedule to follow), hosted on GitHub Pages.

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
- `.github/workflows/collect.yml` runs hourly and writes weather observations, forecasts and accuracy scores to the `data` branch. The site reads `scores.json` from there.

One-time setup on GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
