# API Monitor — UI design concepts

Static design mockups for the new frontend, built against the backend in `server/`
(Projects → Monitors → MonitorResult / Incident / MonitorLog, AlertChannel EMAIL|SLACK,
monitor status UP | DOWN | PENDING | PAUSED).

`images/` holds the rendered PNGs (1440px wide @2x). `src/` holds the HTML they are rendered from.

| Image | Screen | Backend it maps to |
|---|---|---|
| 00-landing | Marketing / landing | — |
| 01-overview | Project overview: open-incident banner, KPIs, latency chart, events, monitor health | GET /monitors, /monitors/incidents |
| 02-monitors | Monitor list with status filters, check history bars, p50/p95 | GET /monitors |
| 03-monitor-detail | Single monitor: response chart, status codes, config, recent checks | GET /monitors/:id, POST /:id/test, PATCH /:id/pause |
| 04-incidents | Incident list + detail timeline, acknowledge | GET /monitors/incidents, PATCH /incidents/:id/acknowledge |
| 05-logs | Live log stream with request/result JSON inspector | GET /monitors/logs (MonitorLog) |
| 06-new-monitor | Create monitor dialog with inline test | POST /monitors, POST /:id/test |
| 07-alert-channels | Slack/email channels and per-channel preferences | AlertChannel model (no routes yet) |
| 08-login | Sign in | POST /auth/login |
| 09-api-tester | One-off request runner, "Save as monitor" | POST /monitors/:id/test |

## Design system
- Dark, near-black neutrals (`#0A0B0D` → `#14171B`), 1px hairline borders, no gradients or glass.
- Color is reserved for state: green UP, red DOWN, amber slow/warning, grey paused/pending, blue info.
- Geist for UI, Geist Mono for URLs, timestamps, numbers and status codes (tabular figures).
- Primary action is an off-white button; one primary per view.
- Tokens live in `src/base.css`; icons, uptime bars and charts in `src/kit.js`.

## Re-render
```
bash design/render.sh            # all screens
bash design/render.sh incidents  # one screen
```
Needs Chrome and network access for the Geist web font.
