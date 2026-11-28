# API Monitor: frontend

The React app for API Monitor, built to match the designs in [`../design/images`](../design/images).

**Stack:** Vite · React 19 · TypeScript · Tailwind CSS v4 · React Router 7 · TanStack Query · lucide-react · Geist fonts.

## Run locally

```bash
# terminal 1: backend (needs server/.env with DATABASE_URL, REDIS_URL, JWT_SECRET)
cd server && npm install && npm run dev

# terminal 2: frontend
cd frontend && npm install && npm run dev   # http://localhost:5173
```

In dev, Vite proxies `/api/*` to `http://localhost:5000`, so no CORS setup is needed.

## Deploy (Vercel)

1. Create a Vercel project with **Root Directory = `frontend`**. The framework, build command and output directory come from `vercel.json`.
2. `vercel.json` rewrites `/api/*` to the deployed backend (`https://api-monitor-sand.vercel.app`). Change that URL if your API lives elsewhere. You can also set `VITE_API_URL` (see `.env.example`) to call the API directly; in that case add the frontend's URL to the server's `CLIENT_URL` for CORS.
3. All other paths fall back to `index.html` for client-side routing.

> The scheduled checks run in a BullMQ worker inside the Express process. Vercel's serverless functions don't keep that worker alive, so run the server (or `npm run dev:worker`) on a long-lived host such as Railway, Fly or a VM for checks to keep running.

## Tests

```bash
# frontend: end-to-end browser tests (API mocked in e2e/mockApi.ts — no backend needed)
cd frontend && npm run test:e2e      # uses your installed Chrome locally; CI installs Chromium

# server: unit + API tests against a real Postgres
cd server && npm test                # runs PGlite (Postgres in WASM) automatically — no Docker needed
                                     # or set TEST_DATABASE_URL to use your own test database
```

GitHub Actions (`.github/workflows/ci.yml`) runs both on every push to `main` and on every PR.

## Error tracking

Set `VITE_SENTRY_DSN` (frontend, at build time) and `SENTRY_DSN` (server) to send errors to Sentry. Without them, nothing is sent. Tokens, cookies and passwords are stripped from events.

## Structure

```
src/
  index.css              design tokens (@theme) + table styles
  router.tsx             routes: / /login /signup /app/*
  lib/                   api client, types, formatters, stats (uptime, p50/p95, buckets)
  hooks/                 auth, selected project, TanStack Query hooks
  components/ui/         Button, Pill, Segmented, Toggle, Card, Stat, Modal, Menu, Toast, charts
  components/layout/     AppShell (sidebar, project switcher, Ctrl+K search, top bar)
  pages/                 Landing, Auth, Overview, Monitors, MonitorDetail, Incidents, Logs,
                         AlertChannels, ApiTester, ProjectSettings
```

Uptime and percentiles are computed in the browser from the latest 100 results per monitor (what `GET /api/monitors` returns), so longer ranges show what those results cover.
