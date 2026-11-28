# Landing page: design spec (handoff)

Source: [`design/src/00-landing.html`](../src/00-landing.html) · Image: [`design/images/00-landing.png`](../images/00-landing.png)
Frame: **1440 × 1580 px** (desktop). Every value is in CSS px at 1x. The PNG is exported at 2x, so halve anything you measure on it.

The Tailwind column uses the tokens in [`frontend/src/index.css`](../../frontend/src/index.css).

---

## 1. Color tokens used on this page

| Token | Hex | Used for |
|---|---|---|
| `canvas` | `#0A0B0D` | Page background, primary button text |
| `surface` | `#101215` | Cards inside the screenshot |
| `surface-2` | `#14171B` | Secondary button background |
| `line` | `#1D2126` | Nav bottom border, feature dividers |
| `line-strong` | `#272C33` | Eyebrow border, screenshot frame, secondary button border |
| `fg` | `#E7E9EC` | Headline (line 1), primary button background, feature titles |
| `fg-2` | `#B4BAC2` | Hero paragraph |
| `muted` | `#858C96` | Headline (line 2), nav links, eyebrow text, curl text, feature body |
| `faint` | `#565D67` | Feature numbers (`01 / SCHEDULE`) |
| `up` | `#34D399` | Live dot, uptime bars, "resolved" text |
| `down` | `#F4565B` | Failed bars |
| `warn` | `#F2A93B` | Degraded bar |
| `info` | `#7FA7FF` | `#oncall-payments` chip text |

Translucent fills: `up` dot halo = `up` at 12% · info chip = `info` at 12% · idle chip = `#6B7380` at 16%.

## 2. Typography

Fonts: **Geist** (UI) and **Geist Mono** (data and labels). Smoothing: antialiased.

| Role | Font | Size / line height | Weight | Tracking | Color | Tailwind |
|---|---|---|---|---|---|---|
| Headline H1 | Geist | **64 / 65.3** (1.02) | 600 | −0.045em (−2.88px) | `fg`, second sentence `muted` | `text-[64px] leading-[1.02] tracking-[-0.045em] font-semibold` |
| Hero paragraph | Geist | **17 / 26.35** (1.55) | 400 | 0 | `fg-2` | `text-[17px] leading-[1.55] text-fg-2` |
| Feature title H3 | Geist | **16 / 23.2** | 500 | −0.01em | `fg` | `text-base font-medium tracking-[-0.01em]` |
| Feature body | Geist | **13.5 / 20.9** (1.55) | 400 | 0 | `muted` | `text-[13.5px] leading-[1.55] text-muted` |
| Brand name | Geist | **14** | 600 | −0.01em | `fg` | `text-sm font-semibold` |
| Nav links | Geist | **13** | 400 | 0 | `muted` | `text-[13px] text-muted` |
| Button (CTA) | Geist | **14** | 500 | 0 | | `text-sm font-medium` |
| Button (nav) | Geist | **13** | 500 | 0 | | `text-[13px] font-medium` |
| Eyebrow | Geist Mono | **11.5** | 400 | 0 | `muted` | `font-mono text-[11.5px]` |
| curl snippet | Geist Mono | **12.5** | 400 | 0 | `muted` | `font-mono text-[12.5px]` |
| Feature number | Geist Mono | **11.5** | 400 | 0 | `faint` | `font-mono text-[11.5px] text-faint` |
| Chips | Geist Mono | **11.5** | 500 | +0.02em | | |
| Bar captions | Geist Mono | **10.5** | 400 | 0 | | |

**Type scale on this page:** 10.5 · 11.5 · 12.5 · 13 · 13.5 · 14 · 16 · 17 · 64. The jump from 17 to 64 is on purpose: one huge headline, everything else quiet.

## 3. Layout and grid

| Item | Value |
|---|---|
| Content container | **1180px**, centered (130px side margins at 1440) → `mx-auto w-[1180px]` (use `max-w-[1180px] px-6` for responsive) |
| Columns | Single column for the hero; **3 equal columns** for features (≈393px each) |
| Headline max width | **820px** (forces the 3-line break) |
| Paragraph max width | **540px** (~65 characters per line) |
| Alignment | Everything is left aligned. Nothing is centered except the container. |

## 4. Vertical rhythm (top → bottom)

| y (approx.) | Element | Spacing |
|---|---|---|
| 0 | **Nav bar**, height **64**, bottom border 1px `line` | |
| 64 | Hero top padding | **96** |
| 160 | Eyebrow pill (≈24 tall) | |
| | → gap | **22** |
| ~206 | H1 (3 lines ≈ 196) | |
| | → gap | **20** |
| ~422 | Paragraph (3 lines ≈ 79) | |
| | → gap | **30** |
| ~531 | CTA row, height **40** | |
| | → hero bottom padding | **56** |
| ~627 | **Product screenshot**, height **560** | |
| | → gap | **72** |
| ~1259 | Feature row (top border 1px `line`) | padding **32 top / 36 bottom** |

Spacing values used: **4 · 8 · 10 · 12 · 14 · 16 · 20 · 22 · 28 · 30 · 32 · 36 · 56 · 72 · 96**. Mostly a 4px grid, with a few optical exceptions (22, 30). In code it's fine to round these to 20/24 and 32.

## 5. Components

### Nav bar
- Height **64**, flex row, items centered, **gap 28** between items, border-bottom 1px `line`.
- **Brand:** mark **22×22**, radius **6**, fill `fg`, pulse icon 13px with stroke `canvas` 2.6. Gap to the wordmark is **9**.
- Links: Product · Docs · Pricing · Changelog. "Sign in" and the button are pushed right (`ml-auto`).
- **Primary button (small):** height **32**, padding-x **12**, radius **7**, background `fg`, text `canvas`, 1px border `fg`.

### Eyebrow pill
- Padding **4 / 12 / 4 / 8** (top, right, bottom, left), radius **999** (full), border 1px `line-strong`, no fill.
- **Status dot:** **7×7** circle `up` with a **3px** ring of `up` at 12% (`box-shadow: 0 0 0 3px`). Gap to text is **8**.

### CTA row
- Gap **10** between buttons, height **40**, padding-x **16**, radius **7**, text 14/500.
- **Primary:** background `fg`, text `canvas`.
- **Secondary:** background `surface-2`, border 1px `line-strong`, text `fg`.
- curl snippet: margin-left **12** (22 from the secondary button in total), mono 12.5 `muted`.

### Product screenshot frame
- Width **1180**, height **560** (cropped), radius **14**, border 1px `line-strong`, background `canvas`, `overflow: hidden`.
- Shadow: `0 50px 120px rgba(0,0,0,.6), 0 0 0 6px rgba(255,255,255,.02)` (a soft drop shadow plus a faint 6px outer ring).
- The content is the real 1440px dashboard scaled to **0.8194** (1180 ÷ 1440).
- Bottom fade: **160px** gradient from transparent to `canvas`.

### Feature row
- 3 columns, each separated by a 1px `line` divider. Cell padding is **32 / 28 / 36 / 0**; the 2nd and 3rd cells add **28** left padding.
- Inside each cell: number → **14** → title → **8** → body → **22** → visual slot (height **64**, content aligned to the bottom).
- **Uptime bars:** height **28**, **2px** gap, each bar radius **1.5**. Colors: `up` at 85% opacity, `warn` and `down` at 100%. 48 bars across the column.
- **Chips:** height **22**, padding-x **8**, radius **5**, gap **8**.

## 6. Radius scale

| Value | Used by |
|---|---|
| 1.5 | Uptime bars |
| 5 | Chips / pills |
| 6 | Brand mark |
| 7 | Buttons |
| 14 | Screenshot frame |
| 999 | Eyebrow |

## 7. Borders and elevation
- All borders are **1px**. There are no 2px borders anywhere.
- Only one shadow is used on the whole page (the screenshot). Everything else is flat and separated by lines, not shadows.
- No gradients except the screenshot's bottom fade.

## 8. Responsive guidance (not drawn, recommended)

| Breakpoint | Change |
|---|---|
| ≥ 1280 | As designed |
| 768–1279 | Container `px-6`, H1 **48px**, features stay in 3 columns at 13px body |
| < 768 | H1 **36–40px** / tracking −0.035em, paragraph 16px, CTA buttons full width and stacked, hide the curl snippet, screenshot height **320**, features in **1 column** with top dividers instead of side dividers, nav collapses to brand + "Sign in" + menu button |

## 9. Accessibility checks
- `fg` on `canvas` ≈ **16:1** ✓ · `fg-2` ≈ **10:1** ✓ · `muted` ≈ **5.6:1** ✓ (AA for body text) · `faint` ≈ **2.9:1**. Use `faint` only for decorative labels such as the feature numbers, never for anything a user must read.
- Primary button: `canvas` on `fg` ≈ 16:1 ✓.
- The headline's second sentence is `muted`. Because it's large text (64px), 3:1 is enough, so it passes.
- Give the uptime-bar visuals `aria-hidden` or an `aria-label` (for example, "1 degraded check in the last 48").
