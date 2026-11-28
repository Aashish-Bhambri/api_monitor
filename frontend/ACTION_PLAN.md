# Frontend action plan: build the API Monitor UI yourself

The design images are in [`../design/images`](../design/images). This plan turns them into a working React app, one phase at a time. Each phase covers **what you learn**, **what you build**, and **how to know you're done**. Don't skip ahead: every phase uses what the one before it taught you.

**Stack (already installed):** Vite · React 19 · TypeScript · Tailwind CSS v4 · React Router 7 · lucide-react (icons) · Geist fonts.

```powershell
cd C:\work\api_monitoring\frontend
npm run dev        # http://localhost:5173  (calls to /api are sent to the server on :5000)
```

Start the backend in another terminal with `cd ..\server; npm run dev` (and `npm run dev:worker` so checks actually run).

---

## Phase 0: Understand what's set up (½ day)

**Learn:** how Tailwind v4 turns CSS variables into utility classes.

- Read [`src/index.css`](src/index.css). Every `--color-x` inside `@theme` becomes `bg-x`, `text-x` and `border-x`, and `/12` sets opacity (`bg-down/12`).
- Open the dev server: `App.tsx` is a style-guide page that shows every token.
- Read [`src/components/ui/StatusPill.tsx`](src/components/ui/StatusPill.tsx). It's the pattern for every component that shows state: map the backend enum to token classes in one place.
- Read [`src/lib/types.ts`](src/lib/types.ts). These types mirror `server/prisma/schema.prisma`.

**Color rules (from the designs):**
| Use | Classes |
|---|---|
| Page / card / raised | `bg-canvas` / `bg-surface` / `bg-surface-2` |
| Borders | `border-line` (default), `border-line-strong` (inputs, buttons) |
| Text | `text-fg` > `text-fg-2` > `text-muted` > `text-faint` |
| State only | `up` · `down` · `warn` · `idle` · `info`. Never use these for decoration. |
| Data (URLs, ms, timestamps, codes) | `font-mono tabular` |

✅ **Done when:** you can change `--color-up` in `index.css`, see every green element change, then change it back.

---

## Phase 1: UI primitives (2–3 days)

**Learn:** props, `children`, variants, composing classes, TypeScript union types.

Build these in `src/components/ui/`, and show each one on the `App.tsx` style-guide page as you go:

| Component | Props idea | Seen in |
|---|---|---|
| `Button` | `variant: 'primary' \| 'secondary' \| 'ghost' \| 'danger'`, `size: 'sm' \| 'md'`, `icon?` | everywhere |
| `Input`, `Label` | standard input props + `hint?` | 06, 08 |
| `Card`, `CardHeader`, `CardBody` | `children`, `title`, `actions?` | 01, 03 |
| `MethodBadge` | `method: HttpMethod` → `text-get`, `text-post`… | 02 |
| `Pill` (generic) | `tone: 'up' \| 'down' \| 'warn' \| 'idle' \| 'info'` (then refactor `StatusPill` to use it) | 04, 05 |
| `Segmented` | `options`, `value`, `onChange` | time ranges 1h/24h/7d |
| `Toggle` | `checked`, `onChange` | 07 |
| `UptimeBars` | `results: MonitorResult[]`, `count` → one bar per check, colored by `success`/slow | 01, 02 |
| `Stat` | `label`, `value`, `unit`, `delta?` | 01, 03 |

Tip: write a tiny `cn(...classes)` helper in `src/lib/cn.ts` to join class names conditionally (or install `clsx`).

✅ **Done when:** the style-guide page shows every primitive in all its variants, and none of them use a raw hex color.

---

## Phase 2: Layout and routing (1–2 days)

**Learn:** React Router (`createBrowserRouter`, nested routes, `<Outlet/>`, `NavLink`), CSS grid layouts.

1. `src/components/layout/AppShell.tsx`: a grid with a `232px` sidebar and the main area. Sidebar + Topbar + `<Outlet/>`.
2. `Sidebar.tsx`: use `NavLink` so the active link gets `bg-hover text-fg`.
3. Create empty pages in `src/pages/`: `Overview`, `Monitors`, `MonitorDetail`, `Incidents`, `Logs`, `ApiTester`, `Login`, `Signup`.
4. Routes: `/login` and `/signup` sit outside the shell, `/`, `/monitors`, `/monitors/:id`, `/incidents`, `/logs` and `/tester` sit inside it.
5. Move the token style guide to a `/styleguide` route; keep it, it's useful.

✅ **Done when:** clicking the sidebar changes the URL and the page, and the active item is highlighted.

---

## Phase 3: API client and auth (2 days)

**Learn:** `fetch`, async/await, React Context, protected routes, storing JWTs.

**Backend facts you'll need:**
- `POST /api/auth/signup {email, password}` returns the user but **no token**, so log in right after signing up.
- `POST /api/auth/login` returns `{ token }`. The token **expires in 1 hour**.
- Every other route needs `Authorization: Bearer <token>`.
- Responses are wrapped: `{ success, monitors }`, `{ success, projects }`, `{ success, count, incidents }`, and so on. Errors come back as `{ error }` (auth) or `{ success:false, message }`.

Build:
1. `src/lib/api.ts`: a small `request<T>(path, options)` wrapper. It adds the token, parses JSON, throws on errors, and on a 401 clears the token and redirects to `/login`.
2. `src/hooks/useAuth.tsx`: an `AuthContext` holding `token`, `login()`, `logout()`.
3. A `ProtectedRoute` that redirects to `/login` when there's no token.
4. The Login page (design `08-login.png`), then Signup.

✅ **Done when:** you can sign up, log in, refresh the page and stay logged in, and get sent back to `/login` when you log out.

---

## Phase 4: Monitors list, your first real data (2–3 days)

**Learn:** loading, error and empty states, deriving values from data, `useEffect` vs a data library.

- `GET /api/projects` fills the project switcher in the sidebar. Store the selected project (context or URL).
- `GET /api/monitors` returns monitors with up to 100 recent `results`. **Calculate these yourself in the browser:**
  - uptime % = successful results ÷ all results
  - p50 / p95 = sort `responseTime`, then take the 50th and 95th percentile
  - "last check" = the first result's `checkedAt`, shown as relative time
- Build the table from `02-monitors.png` with status filter chips (filter in the browser).
- Write it once with `useEffect` + `useState` to feel the pain, then **switch to TanStack Query** (`npm i @tanstack/react-query`). It handles caching, refetching and polling for you.

✅ **Done when:** the table shows real monitors, the filters work, and you see a spinner or skeleton while loading, a message on error, and an empty state with a "New monitor" button when there are none.

---

## Phase 5: Create monitor and actions (2 days)

**Learn:** controlled forms, validation, mutations, modals (focus, Esc to close).

- Modal from `06-new-monitor.png`: method select, URL, interval (send **seconds**: 30, 60, 120…), project.
- `POST /api/monitors {projectId, url, method, interval}`, then refetch the list.
- Row and detail actions: `PATCH /:id/pause`, `PATCH /:id/resume`, `POST /:id/test`, `DELETE /:id`. Ask the user to confirm before deleting.

✅ **Done when:** you can create, pause, resume, test and delete a monitor without reloading the page.

---

## Phase 6: Monitor detail and charts (2–3 days)

**Learn:** SVG basics (viewBox, path), scaling data to pixels, then a chart library.

1. Build a `Sparkline` with plain SVG (copy the idea from `design/src/kit.js → spark()`). It's about 20 lines and teaches you how charts work.
2. For the big response-time chart, use **Recharts** (`npm i recharts`) or keep going with your own SVG. Style it with token colors: `var(--color-fg)` line, `var(--color-line)` grid.
3. Status-code breakdown: group `results` by `statusCode`.
4. Recent checks table, plus the incidents and logs tabs (`GET /api/monitors/:id` includes the last 5 incidents and 20 logs).

✅ **Done when:** `03-monitor-detail.png` is reproduced with real data.

---

## Phase 7: Incidents and logs (2 days)

**Learn:** list + detail split views, URL search params for filters (`useSearchParams`), formatting durations.

- `GET /api/monitors/incidents` and `GET /api/monitors/logs` (up to 200 logs).
- ⚠️ `PATCH /incidents/:id/acknowledge` currently **resolves** the incident (the response says "Incident marked as resolved"). Label the button to match, or change the backend first.
- Logs: `executionResult` is a JSON string, so `JSON.parse` it inside try/catch. Show `requestDetails` and `error` in the side panel.

✅ **Done when:** clicking an incident or log row shows its details, and the filter survives a page refresh because it's stored in the URL.

---

## Phase 8: Overview dashboard (1–2 days)

**Learn:** composing everything you've built and aggregating data across monitors.

- Banner for any `ONGOING` incident, 4 stats, an aggregate latency chart, recent events, and a compact monitor list.
- Turn on polling: TanStack Query `refetchInterval: 15_000`.

✅ **Done when:** `01-overview.png` works with live data and updates on its own.

---

## Phase 9: Polish (ongoing)

- Skeleton loaders instead of spinners · toast notifications for actions · `Ctrl+K` search
- Keyboard and focus states (`focus-visible:ring-2 ring-fg/20`) · `aria-label` on icon-only buttons
- API tester page (`09`) · landing page (`00`)
- Alert channels (`07`): **the backend has no routes for this yet**, so build `GET/POST/PATCH/DELETE /api/projects/:id/alert-channels` first. It's good backend practice.

---

## Habits that keep it from turning into slop
1. **No raw hex colors in components.** If you need a new color, add a token first.
2. **Use the design image as the spec.** Open it next to the browser and compare spacing, sizes and colors.
3. **One primary button per screen.**
4. **Every list has 4 states:** loading, error, empty, data.
5. **Commit after each ✅.** Small commits make it easy to see what you learned.
