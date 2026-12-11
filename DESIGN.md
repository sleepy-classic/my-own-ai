# Classic — design system v2 “Lumen”

This file is the source of truth for the interface. Change a value here first, then the code.
It replaces the Stage 1–13 visual system. Product truth, data contracts and every feature stay
as they were: only the visual world, the layout, the menus and the motion changed.

Classic is one product with two surfaces:

- **Operate** — chat, studio, settings, connectors, memory and every feature screen. Calm,
  precise, fast. The interface recedes; the work leads.
- **Persuade** — the home screen and the sign-in screen. One composition, one point of view:
  “liquid glass over deep ink, one mint light”.

The look: deep ink, one accent, glass where it means something. Simple first. Futuristic in the
material and the motion, never in the copy.

## 1. Colour

All colour lives in `assets/classic.css`. Tokens are semantic; components never use raw hex.

| Token | Dark (default) | Pearl | Use |
| --- | --- | --- | --- |
| `--ink-0` | `#05070b` | `#eef1f5` | Page base |
| `--ink-1` | `#080b11` | `#f6f8fa` | Raised base, wells |
| `--ink-2` | `#0d1119` | `#ffffff` | Solid surfaces, sheets in fallback |
| `--ink-3` | `#141a24` | `#e6eaf0` | Quiet fills, tracks |
| `--text` | `#f2f5f9` | `#0a0e14` | Primary text |
| `--text-2` | `#c3cbd8` | `#39424f` | Secondary text |
| `--text-3` | `#8e99ab` | `#5b6572` | Labels, metadata |
| `--text-dim` | `#6f7a8b` | `#77828f` | Decorative only, never a working label |
| `--accent` | `#5ff4cf` | `#0f7c66` | The one accent: active, primary, focus |
| `--accent-ink` | `#04140f` | `#ffffff` | Text on an accent fill |
| `--accent-soft` | `rgba(95,244,207,.14)` | `rgba(15,124,102,.12)` | Accent wash |
| `--iris` | `#8a7bff` | `#6d5ce0` | Ambience only, never text |
| `--ok` | `#5fe39a` | `#15803d` | Success |
| `--warn` | `#f5c76a` | `#a16207` | Warning |
| `--err` | `#ff7a93` | `#be123c` | Error |
| `--line` | `rgba(255,255,255,.08)` | `rgba(10,14,20,.09)` | Hairline |
| `--line-2` | `rgba(255,255,255,.14)` | `rgba(10,14,20,.16)` | Active hairline |
| `--frost` | `rgba(255,255,255,.045)` | `rgba(10,14,20,.035)` | Card and row fill |
| `--frost-2` | `rgba(255,255,255,.07)` | `rgba(10,14,20,.06)` | Hover fill |
| `--glass-brd` | `rgba(255,255,255,.13)` | `rgba(10,14,20,.10)` | Glass rim |

Named themes change only `--accent`, `--accent-ink`, `--accent-soft` and the ambient tints:
midnight blue, crimson red, ember orange, solar yellow, emerald green, glacier cyan, amethyst
purple, sakura pink. Pearl is the only light theme; it also swaps the ink/text/line tokens above.
`--a1`, `--a2`, `--a3` remain as aliases of the accent ramp so older modules keep working.

Ambient light: two static radial washes (iris top-left, mint bottom-right) at 8–14% opacity,
`pointer-events:none`, **no animation and no filter blur**. They are gradients, not elements
that move. This is the whole “aurora” budget.

## 2. Glass recipe

Glass is a material, so it is used in three places only: the app bar, the dock, and sheets
(plus the composer and the palette, which are the app bar’s children in spirit).

```
background: linear-gradient(160deg, rgba(255,255,255,.11), rgba(255,255,255,.045) 46%, rgba(255,255,255,.075));
border: 1px solid var(--glass-brd);
backdrop-filter: blur(22px) saturate(170%);
box-shadow: inset 0 1px 0 rgba(255,255,255,.18), 0 18px 48px -24px rgba(0,0,0,.9);
```

Everything else is **frost**: a flat `--frost` fill, a `1px solid var(--line)` hairline, radius
`--r-md`/`--r-lg`, no blur, no gradient. Never stack glass on glass. Never blur a card grid.
On phones the big content glass card drops its blur (`@media (max-width:760px)`).

Five surfaces may be translucent. Every other surface is opaque or frost. This is a hard
performance rule, not a preference.

## 3. Type

System font first (`-apple-system`, SF Pro, Segoe UI, Inter, system-ui) with optical sizing.
Mono for keys, versions, time and numbers only.

| Role | Size | Weight | Leading | Tracking |
| --- | --- | --- | --- | --- |
| Home display | `clamp(2.4rem, 6.4vw, 4.2rem)` | 650 | 0.98 | -0.045em |
| Screen title | `clamp(1.6rem, 3vw, 2.1rem)` | 640 | 1.05 | -0.035em |
| Sheet title | 1.25rem | 640 | 1.2 | -0.025em |
| Section title | 1.0625rem | 600 | 1.3 | -0.015em |
| Body | 0.9375rem | 400 | 1.6 | 0 |
| Small | 0.8125rem | 450 | 1.5 | 0.002em |
| Label | 0.6875rem | 600 | 1.2 | 0.16em, uppercase |
| Micro / mono meta | 0.6875rem | 500 | 1.2 | 0.02em |
| Chat body | 0.9375rem | 400 | 1.65 | 0 |

Rules: tighten as size grows; body stays at 0. Hierarchy comes from weight + size + leading as a
set. No working label below 11px. `settings-large-text` raises the root size by 8%.

## 4. Space, radius, layout

4px rhythm: `--sp-1..10` = 4, 8, 12, 16, 20, 24, 32, 48, 64, 96.

| Token | Value | Use |
| --- | --- | --- |
| `--r-xs` | 8px | Tags, small chips |
| `--r-sm` | 12px | Inputs, small rows |
| `--r-md` | 16px | Cards, rows |
| `--r-lg` | 22px | Large cards, panels |
| `--r-xl` | 28px | Sheets, dock, bar |
| `--r-pill` | 999px | Buttons, chips, avatar |

- App bar: floating capsule, 54px (48px after scroll), inset 12px + safe area, max 1180px.
- Dock: floating glass capsule at the bottom centre (desktop) or full-width (phone), 64px.
- Every screen: top padding `safe + 84px`, bottom padding `safe + 104px`. The bar and dock float
  over the content and never take a row from it.
- Measures: home 1040px, chat 780px, settings 880px, sheet 600px, palette 560px.
- Phone: one column, 16px side padding, 44px touch targets.
- Breakpoints: 520, 760 (phone layout), 960 (two columns return), 1280.
- Nothing scrolls the page itself. `html, body` are `overflow:hidden`; each screen has exactly one
  scrolling child with `overscroll-behavior: contain`.

## 5. Motion

| Token | Value | Use |
| --- | --- | --- |
| `--dur-1` | 120ms | Press, toggle |
| `--dur-2` | 220ms | Hover, colour, chip |
| `--dur-3` | 380ms | Panel, dock lens, sheet |
| `--dur-4` | 620ms | Page entrance, scroll reveal |
| `--ease-out` | `cubic-bezier(.16,1,.3,1)` | Everything that arrives |
| `--ease-spring` | `cubic-bezier(.34,1.3,.64,1)` | Small physical feedback only |
| `--ease-soft` | `cubic-bezier(.4,0,.2,1)` | Colour and opacity |

The rules, taken from Apple’s fluid-interface work:

1. **Feedback on pointer-down.** `:active` scale `.975`, 120ms. Never wait for release.
2. **Springs for touchable things, no overshoot for surfaces.** Dock lens and press states may
   overshoot slightly; sheets and views never do.
3. **Interruptible.** Motion is CSS transitions on `transform`/`opacity` (or a rAF spring in
   `assets/lumen.js`), so a new input redirects it from the current value. No `@keyframes` locked
   to a fixed timeline for interactive states.
4. **Same path out as in.** Sheets rise from the bottom and dismiss to the bottom. Views enter
   8px from below and leave where they came from.
5. **Anchored origins.** Menus scale from their trigger (`transform-origin` set in JS).
6. **Scroll reveals** (`[data-reveal]`): opacity 0→1 and `translateY(16px)`→0 over `--dur-4`,
   staggered 60ms. Headings may also go from `blur(10px)` to `blur(0)` — text blocks only, never
   a full section, never on a phone in lite mode. After the reveal the element is left with no
   filter, so there is no permanent render cost.
7. **Magnetic buttons** (`.magnet`, primary actions only): the button follows the pointer up to
   6px with a 220ms spring. Off on touch and under reduced motion.
8. **One page transition** on view change: 260ms fade + 8px rise, driven by CSS on
   `.view:not(.hide)`. No View Transitions dependency.

### Reduced motion and the off switch

- `prefers-reduced-motion: reduce`, the Settings toggle (`reduceMotion`) and `data-motion="reduced"`
  all remove transforms, blur and stagger. Opacity and colour stay.
- `data-fx="lite"` is the cheap off switch. It removes every reveal, blur, magnetic effect and
  parallax, and forces solid sheet materials. It is set automatically when the first two seconds
  of frames average worse than ~22ms, or when the Settings toggle says so, and it is remembered
  in `localStorage.fxLite`. The CSS must never depend on JS to stay readable without it.
- Never animate `backdrop-filter`, `filter`, `box-shadow` or `width` on a large surface.
- No full-viewport animation loops. The only continuous motion allowed is a 2px live dot.

## 6. States

- **Focus** — `:focus-visible` 2px `--accent` ring, 3px offset, never removed.
- **Hover** — frost → `--frost-2`, hairline → `--line-2`, at most 2px lift.
- **Press** — scale .975, instant.
- **Selected** — accent text, `--accent-soft` fill, accent hairline. No glow.
- **Loading** — one shimmer line per block, `aria-live` status text.
- **Empty** — kicker + one plain sentence + one action. Never a bare box.
- **Error** — what happened, one next step, one button. `role="alert"`.
- **Offline / no key** — the error card is the real state; it names Settings and Retry.
- **Disabled** — 40% opacity, `cursor:not-allowed`, no hover.

## 7. Accessibility floors

- Contrast: `--text` ≥ 16:1, `--text-2` ≥ 9:1, `--text-3` ≥ 5.5:1 on the base. Over glass, use
  `--text` or `--text-2` at weight 500+.
- 44px targets on phones, 40px in the bar; 10px invisible hit padding where the layout is tight.
- Every control has a label. `aria-live` on status, toasts and stream completion.
- Keyboard: Tab, Enter, Escape, arrows in the palette and dock (Left/Right moves, Enter activates).
- 16px inputs so iOS does not zoom. Safe-area insets everywhere. No horizontal scroll at 320px.
- `prefers-reduced-transparency: reduce` → solid `--ink-2`, no `backdrop-filter`.
- `prefers-contrast: more` → `--line-2` borders, near-solid surfaces, stronger text.

## 7b. Art

Three files carry the brand. They are the only photographs or renders in the product.

| File | Size | Use |
| --- | --- | --- |
| `assets/hero.jpg` | 1392×752, 41 KB | Home hero art, below the status line; a framed 16:9 block, never a background |
| `assets/mark.png` | 512×512, 29 KB | Menu mark, app bar, sign-in gate, intro, manifest icon |
| `favicon.png` | 64×64 | Browser tab |
| `apple-touch-icon.png` | 180×180 | Home Screen icon |
| `assets/orb.png` | 320×320, 28 KB | Assistant avatar in chat and on empty chat states |

Rules: the art is dark, glass and mint, and matches the material in §2. Never tint it, never place
text on it, never use it as a repeating background. Every icon is a thin geometric outline
(`assets/core.js`, stroke 1.5, round caps) in `currentColor`; the accent appears on the active
state only. No stock art, no logos from other products, no emoji as icons.

## 7c. Copy voice

Plain English, short sentences, active voice. Calm, certain, never loud. Say what a thing does and
what it costs the reader in time. No hype (seamless, powerful, unleash, magic, effortless), no
exclamation marks, no invented numbers, awards, testimonials or prices. A label is 1–3 words; a note
is one sentence; an empty state has a line and one action. The product is “Classic”.

## 8. Components — the short version

- **App bar** — brand mark (accent-ringed orb), wordmark on ≥760px, a “Jump to…” pill that opens
  the palette, model chip, new chat, chats, preview and the account button. Scroll adds
  `.is-scrolled` (shorter, denser glass). It is never a solid strip.
- **Dock** — five destinations: Home, Chat, Studio, Library, More. A glass lens slides to the
  active item (transform only). More opens the menu sheet. Phone and desktop share it.
- **Menu sheet** — the new “More” menu: grouped destinations with one-line notes, keyboard
  reachable, spring in from the bottom. This is what replaced the old rail.
- **Home** — hero (kicker, greeting with per-word reveal, one sentence, two actions, live status
  line), a single “Continue” glass card, a launch grid of eight real actions, recent chats,
  projects, and a quiet footer with the 100-workflow library.
- **Chat** — model bar (horizontal chips), thread (780px), AI turns as text with a mono meta row,
  user turns as a 18/18/6/18 accent-tinted bubble, composer as a glass capsule with attach,
  camera, voice and send.
- **Panels** — every feature screen uses the same `screen` grammar: kicker, title, one sentence,
  then frost rows or a grid. Sheets use one glass panel and frost rows inside.
- **Settings** — sticky side rail on desktop, horizontal scrolling tabs on a phone, one column of
  rows, switches on the right, actions as quiet rows with an arrow.

## 8b. Live background (v4)

One canvas (`#aurora`, `assets/aurora.js`, `assets/aurora.css`) sits fixed at `z-index:0`, behind the
app. It draws a graphite gradient, three soft drifting blobs, thin flowing accent lines and one
grain tile. One accent bloom changes its place on each view.

The limits are part of the design:

- The light is painted about once a second (the drift is slower than 1 px/s). The parallax is a
  compositor `translate3d`, so it can move at 30 fps without repainting the canvas. The canvas is
  painted at 0.45 of a device pixel (about 0.68 px at 1.5×) and never above 1.5 device pixels or
  1.2 megapixels. Lite mode paints at 12 fps.
- Full stop when the tab is hidden or any sheet, palette, menu, sign-in gate or first run is open.
- Reduced motion, the in-app motion switch or data saver: no frames at all; the still `.ambient`
  gradient is the background.
- The moving light never carries a word: every content run sits on `--panel` or `--panel-2`
  (0.84 / 0.74 in dark, 0.90 / 0.82 in pearl). The canvas is capped by a still veil so its
  brightest spot keeps body and label text at WCAG AA on those panels.
- Scroll and touch move the light by up to 46 px. The parallax is deliberately small.
- Measured at 390×844: the canvas adds 2.2% CPU under a 4× CPU throttle and no long tasks over
  50 ms; at normal speed it is inside the measurement noise.

## 9. Rules for later chats

1. Read this file before changing UI. Change the token here, then the code.
2. No new colours, radii, type sizes or durations outside this file. If something is missing, add
   it here first, then implement, then update the tests.
3. Glass is for chrome and sheets. Frost is for content. No exceptions “just for one card”.
4. Motion is transform/opacity only, and every new animation has a reduced-motion path and a
   `data-fx="lite"` path.
5. Keep every id, class hook and `localStorage` key the JS uses. This design system is presentation
   only. The data layer, Supabase URLs, service worker behaviour and GitHub settings do not change.
6. No invented claims, prices, awards or testimonials. Ever.
7. Phone first: 390×844 is the reference. No horizontal scroll, no double scrollbar, no letterbox.
8. The site must work from plain files with relative paths. No build step, no framework, no npm at
   runtime, no external fonts.

## 10. Files

| File | Owns |
| --- | --- |
| `assets/classic.css` | Tokens, base, ambient, app bar, dock, home, chat, composer, auth, onboarding, utilities |
| `assets/views.css` | Studio, workspace, settings, panels, charts, guide, tour, starter gallery |
| `assets/sheets.css` | Sheet system, palette, all feature sheets (arena, schedules, reminders, rooms, skills, recap, demo, library, camera, voice, share, publish, diff, trust, health, cost, local model, background) |
| `assets/lumen.js` | Reveals, dock lens, magnetic buttons, scroll state, lite-mode guard |
| `index.html` | Shell markup: bar, dock, menu sheet, screens |

## 11. Change log

- **v4** — the live background: one canvas, graphite and one accent bloom per view, thin flowing
  lines and grain. Deeper panels under every text run, a larger type scale, softer shadows,
  calmer empty states and cards. The canvas stops for a hidden tab, a sheet and reduced motion.
- **v3** — content rebirth: every string rewritten in the new voice, a new prompt shelf with nine
groups and 110 starts, new hero art, a new mark and a marble assistant, day lines in the chat, and
the `/api` plan check skipped on static hosts.
- **v2 (this file)** — full redesign: new colour system, glass recipe, type scale, floating app bar
  and dock, new home and sign-in, new menu sheet, scroll-driven blur-to-clear reveals, magnetic
  actions, spring transitions and a measured lite mode. The old rail, top bar, aurora orbs, WebGL
  hero and per-screen decoration are gone.
