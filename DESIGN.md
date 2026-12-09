# Classic design system

This file is the source for every stage. It records what the code does now. Change a value here
first, then change the code and the tests.

Classic has two surfaces:

- **Operate** — chat, settings, workspace, connectors, memory. Quiet, dense, predictable.
- **Persuade** — the landing screen at `#v-menu`. One clear point of view and a real composition.

The interface keeps the owner-approved dark graphite world. The accent is the neutral `--a1` ramp,
not a second brand colour. Named themes change `--a1` only.

## 1. Colour

All colour lives in `assets/classic.css` under `:root` and `html[data-theme="…"]`.

### Core roles

| Token | Dark default | Pearl | Use |
| --- | --- | --- | --- |
| `--bg` | `#050506` | `#e8eaee` | Page base |
| `--bg-2` | `#0b0b0d` | `#f7f8fa` | Rail, top bar, sheets |
| `--text` | `#f4f4f5` | `#0b0b0d` | Primary text |
| `--dim` | `#b4b4bc` | `#3f414a` | Secondary text |
| `--dimmer` | `#8a8a94` | `#5c5f69` | Labels and metadata |
| `--a1` | `#a1a1aa` | `#18181b` | Accent, active state, focus |
| `--a2` | `#3f3f46` | `#52525b` | Deep accent, shadows, orbs |
| `--a3` | `#f4f4f5` | `#a1a1aa` | Light accent, orb highlight |
| `--on-a` | `#0b0b0d` | `#ffffff` | Text on an accent fill |
| `--link` | `var(--a3)` | `#3f3f46` | Inline links |
| `--ok` | `#4ade80` | `#15803d` | Success |
| `--warn` | `#fbbf24` | `#a16207` | Warning |
| `--err` | `#fb7185` | `#be123c` | Error |

Named themes replace `--bg`, `--bg-2`, `--a1`, `--a2`, `--a3`, `--on-a`: midnight `#3b82f6`,
crimson `#ef4444`, ember `#f97316`, solar `#facc15`, emerald `#10b981`, glacier `#22d3ee`,
amethyst `#a855f7`, sakura `#ec4899`. Pearl is the only light theme.

### Contrast floor

Measured with the WCAG relative-luminance formula on the solid base, not on a blurred frame:

| Pair | Ratio |
| --- | --- |
| `--text` on dark `--bg` | 18.9:1 |
| `--dim` on dark `--bg` | 9.0:1 |
| `--dimmer` on dark `--bg` | 5.9:1 |
| `--a1` on dark `--bg` | 8.2:1 |
| `--text` on Pearl `--bg` | 16.4:1 |
| `--dim` on Pearl `--bg-2` | 8.9:1 |
| `--dimmer` on Pearl `--bg-2` | 5.9:1 |
| `--link` on Pearl `--bg-2` | 8.6:1 |

Rules:

- Do not put `--dimmer` text on `--surface-3` without checking the ratio.
- Over glass, use `--dim` or `--text`, weight 500 or more, and a small tracking bump. Never flat
  `--dimmer` at 9 px on a blurred panel.
- Put colour on a solid layer. Do not tint translucent foreground text.

### Time of day

`C.Daylight` sets `data-daypart` and three variables on `:root`:

| Phase | Hours | `--day-a` | `--day-b` | `--day-o` |
| --- | --- | --- | --- | --- |
| dawn | 05–08 | `#f59e0b` | `#7c3aed` | 0.16 |
| day | 08–17 | `#38bdf8` | `#22d3ee` | 0.10 |
| dusk | 17–20 | `#fb7185` | `#f97316` | 0.16 |
| night | 20–05 | `#6366f1` | `#0ea5e9` | 0.10 |

Two radial washes, `z-index:0`, `pointer-events:none`. Pearl uses half the opacity. The tint is
static; it changes four times a day, not continuously.

## 2. Space

An 8 px rhythm. Use the tokens; a half-step is allowed only for optical alignment.

| Token | Value |
| --- | --- |
| `--s1` | 4 px |
| `--s2` | 8 px |
| `--s3` | 12 px |
| `--s4` | 16 px |
| `--s5` | 24 px |
| `--s6` | 32 px |
| `--s7` | 48 px |
| `--s8` | 64 px |

Applied:

- Top bar 56 px high, 16 px side padding. Phone 44 px, 12 px side padding.
- Rail 76 px wide (desktop), 16 px vertical padding, 8 px gaps.
- Chat thread 16 px padding, 24 px between turns. Phone 12 px and 16 px.
- Static atmosphere: two low-opacity radial washes on `body::before`. No blur and no loop, so it
  costs no frame time.
- Composer 8 px top, 16 px sides, 16 px bottom. Phone 8 px sides.
- Home 24 px top, 16 px sides, 96 px bottom. Grid 16 px. Phone 16/12/84, grid 8 px.
- Sheet 24 px padding. Palette items 12 px. Cards 16 px.
- Section heads 24 px top, 24 px sides, 16 px bottom. Scroll areas 24 px sides, 48 px bottom.

## 3. Typography

System font first: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Inter, system-ui`.
Mono: `ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas`.

| Role | Size | Weight | Leading | Tracking |
| --- | --- | --- | --- | --- |
| Hero / greeting | `clamp(32px, 5.2vw, 40px)` | 780 | 1.05 | -0.02em |
| Page title | 24 px | 700 | 1.2 | -0.02em |
| Sheet title | 20 px | 700 | 1.25 | -0.01em |
| Section title | 17 px | 620 | 1.3 | -0.015em |
| Body | 14–15 px | 400–500 | 1.55–1.6 | 0 |
| Chat body | 15 px | 400 | 1.6 | 0 |
| Small | 12 px | 500 | 1.5 | 0.005em |
| Label / kicker | 10 px | 600 | 1.2 | 0.12–0.18em |
| Mono meta | 10 px | 600 | 1.2 | 0.12em |
| Micro label (rail, pills) | 8.5–9 px | 600 | 1.2 | 0.02–0.12em |

Rules:

- Tighten as size grows. Body stays at 0.
- Build hierarchy from weight + size + leading, not size alone.
- Use `rem`/`em` for spacing that must follow the user's text-size setting. Fixed px is allowed for
  chrome and icon boxes.
- Do not invent a new size between tokens for one screen.
- 9 px is the floor for dense chrome; rail labels may drop to 8 px on a phone, where the rail is
  a bottom bar. No working label goes below 8 px.

## 4. Radius

| Token | Value | Use |
| --- | --- | --- |
| `--r-sm` | 10 px | Palette rows, small chips |
| `--r-md` | 14 px | Phone cards, rows |
| `--r-lg` | 18 px | Widgets, cards, error panels |
| `--r-xl` | 24 px | Sheets, palette, composer |
| — | 999 px | Pills, toggles |

Orbs stay circular. Do not mix a 16 px card with an 18 px card in one grid.

## 5. Elevation and materials

- Glass base: `backdrop-filter: blur(24px) saturate(160%)`.
- Chrome (top bar when scrolled, composer, sheets): 18–26 px blur, 160–170% saturation.
- Resting card: `inset 0 1px 0 rgba(255,255,255,.07)` plus a low shadow.
- Hover card: `0 20px 42px -26px` accent at 70%.
- Scroll depth: `0 calc(var(--p) * 20px) calc(var(--p) * 40px) calc(var(--p) * -36px)` black at 80%.
  `--p` is 0–1 from the home scroll position.
- Sheet shadow: `inset 0 1px 0 rgba(255,255,255,.12), 0 24px 48px -24px rgba(0,0,0,.9)`.

Rules:

- Bigger surfaces read thicker: stronger blur and a deeper shadow.
- Never stack light glass on light glass. Pearl surfaces are a dark tint
  (`rgba(24,24,27,.04/.07/.10)`), not white on white.
- Replace hard dividers under sticky chrome with a fade or let the blur do the work.
- Do not blur every card. One or two glass layers per screen is enough.

## 6. Motion

| Token | Value | Use |
| --- | --- | --- |
| `--ease` | `cubic-bezier(.2,.7,.2,1)` | Colour, opacity, layout |
| `--spring` | `cubic-bezier(.34,1.4,.64,1)` | Press, small lift, playful settle |
| `--spring-settle` | `cubic-bezier(.22,1,.36,1)` | Panels: no overshoot |

Durations: 150 ms press, 200–250 ms colour, 300 ms lift, 420 ms panel, 550 ms entrance.

Rules:

- Panels use `--spring-settle`. `--spring` is for small, touchable feedback.
- Animate `transform` and `opacity` only.
- Feedback starts on pointer-down. Press scale is `.97–.99`.
- No CSS keyframe loop on a full-viewport background. The only continuous motion is the small hero
  form and the live status dot.
- Sound, haptics and the visual fire on the same frame. Sound is off by default.
- Haptics use `navigator.vibrate` where it exists. iPhone Safari does not expose it.

## 7. Layout

| Surface | Width |
| --- | --- |
| Home content | 960 px |
| Chat turn | 820 px |
| Settings content | 880 px |
| Sheet | 600 px |
| Palette | 560 px |
| Rail | 78 px desktop box (64 px button column) |
| Top bar | 56 / 44 px |

Breakpoints: 520 px (small phone), 760 px (phone layout, bottom rail), 900 px (home grid 2 columns),
761 px (desktop paddings).

- Rail becomes a bottom bar below 760 px.
- Keyboard open hides the rail, model bar and mode bar; the composer stays.
- Focus mode hides rail, model bar, mode bar, prompt chips and top-right buttons. Escape exits.
- No layout that breaks on rotate. Test 390×844, 844×390 and 1024×768.

## 8. Components

- **Home hero** — 1.12 / 0.88 grid, 280 px minimum height, 32 px gap. Canvas 260 px desktop,
  190 px phone. Copy: kicker, greeting, one sentence, two actions.
- **Top bar** — 56 px, 28 px app mark, 11 px wordmark at 0.2em, chips at 32 px, icon buttons 40 px.
- **Widgets** — 16 px padding, 8 px gap, 112 px minimum height, 18 px radius. A 4/2/2 column grid.
- **Chat** — 15 px body, 16 px message gap on phone (20 px in focus mode) and 24 px on desktop,
  user bubble 18/18/6/18.
- **Sheets** — 24 px padding, 24 px radius, close button 30 px at top-right, 36 px title clearance.
- **Palette** — 12 px rows, grouped, fuzzy match, arrow keys, Enter, Escape, scrollable 50dvh list.
- **Settings** — 240 px side rail, 13 px row title, 11 px description, 44 px controls.

## 9. States

- **Focus** — `:focus-visible` is a 2 px `--a1` ring with 3 px offset. Never remove it.
- **Loading** — shimmer lines in chat, `menu-loading` on home, `aria-live` status.
- **Empty** — home has a designed first-run dashboard. Chat keeps the prompt chips above the
  composer. Build has an empty stage with three seed actions.
- **Error** — `error-card` has a kicker, the provider message, one line of next action and two
  buttons. `role="alert"`.
- **Offline / no key** — the error card is the real state. It names Settings and Retry.

## 10. Accessibility

### Reduced motion

`C.Motion` sets `data-motion="reduced"` from the phone setting or the in-app toggle.

- Panels: no spring, no entrance.
- Hero: no WebGL, no parallax. A still CSS form.
- Stream glow, orb pulse, card lift, tint transition: off.
- Keep opacity and colour changes that aid comprehension.

### Reduced transparency

`@media (prefers-reduced-transparency: reduce)`:

- Raise surface tokens to solid values.
- Drop every `backdrop-filter`.
- Sheets and palette become `--bg-2`.
- Hero: no WebGL. A still CSS form.

### More contrast

`@media (prefers-contrast: more)`:

- Near-solid surfaces.
- `--line-2` borders on cards, sheets, composer, top bar, rail.
- Text tokens move to `#e4e4e7`/`#1f2026`.

### Other floors

- Hit targets 44 px where the layout allows; 38–40 px in the top bar with 10 px of padding.
- Labels on every control. `aria-live` on status and toasts.
- Keyboard reachable: Tab, Enter, Escape, arrows in the palette.
- 16 px inputs on iOS to stop zoom.

## 11. Landing hero (Stage 3)

- One icosahedron, 20 translucent faces, 60 vertices, no texture, no library.
- Canvas size follows its container, device pixel ratio capped at 2.
- Turns with pointer move and touch drag; `touch-action: pan-y` keeps vertical scroll.
- Idle drift is 0.0016 rad per frame, not a full-viewport loop.
- Pauses when the canvas leaves the viewport or the tab is hidden.
- Turns off under reduced motion or reduced transparency and shows a still CSS form.
- Fallback also covers missing WebGL, a failed shader and a failed link.
- Parallax: copy moves 12 px, canvas 36 px over 320 px of scroll. `--p` is clamped 0–1.
- The top bar gains blur and 84% `--bg-2` after 8 px of scroll; Pearl uses 92% white.

## 12. Stage 4 — transitions and the project map

- **Shared element** — opening a project from its card clones the card thumbnail, then flies it to
  the build stage in 520 ms on `--spring-settle`. The stage settles from 99.4% to 100% in 380 ms.
  One ghost only; it is removed when the animation ends.
- **Build burst** — 14 dots, 6 px, 30–80 px of travel, 620–840 ms, no loop. `--a3` with `--ok` on
  every fifth dot. It plays only when the turn wrote files.
- **Project map** — a sheet with a flat ring of up to 10 files around the project name. Chips stay
  upright: 10 px name, 8.5 px type label. Drag turns the ring; a chip opens the file.
- No auto-spin, no 3D graph, no momentum.
- Reduced motion: no ghost, no burst, no chip transition and no entrance. The ring still drags and
  every file stays readable.
- These effects never block input: the ghost and the dot layer are `pointer-events: none`.

## 13. Offline app (Stage 5)

- One service worker, `notify-sw.js`. It keeps the notification click handler and adds the shell
  cache. Do not register a second worker on the same scope.
- Cache name `classic-shell-<date>-<stage>`; bump it whenever any shell file changes. Old caches
  are deleted on activate, and the worker takes control at once.
- The precache holds `index.html`, `offline.html`, the manifest, the icons and every CSS and JS file
  the shell loads.
- Navigation is network first, then the saved `index.html`, then `offline.html`. CSS and JS are
  cache first and refreshed in the background. `/api/` and `version.json` are never cached.
- Never store a temporary preview bootstrap page as the app shell.
- `offline.html` is standalone: its own CSS, no shell files, no animation.
- Install uses `beforeinstallprompt` from Settings. A device without it gets three short steps.
- Settings shows the offline state: READY with an `--ok` dot, PREPARING with a `--warn` dot, or
  NOT SUPPORTED. A toast says "saved for offline use" only when a worker first takes control.
- The app is local first. Chats open offline because they are stored in this browser.

## 14. Local model (Stage 6)

- Two models, both Apache-2.0 and quantised: SmolLM2 135M (120 MB) for slow phones and
  Qwen2.5 0.5B (490 MB) for better writing. Files come from Hugging Face on demand.
- Weights are never committed. GitHub Pages has file limits, and the repo stays small.
- The size is shown on the download button and in Settings before anything starts. The download
  starts only after a tap. Nothing prefetches a model.
- The download runs in the background. The app stays usable; the sheet shows a 4 px progress bar
  with the loaded and total size. Closing the sheet does not stop it.
- Delete removes only that model's cache entries, not the other model or the chat data.
- The local provider sits inside `C.Providers.run`, so retries, saving and rendering are shared.
- Local replies carry a `LOCAL` tag in the meta row, and the tag is saved with the turn.
- GPU first, CPU (WASM) second. If WebGPU is missing or fails, the CPU path loads the same files.
  The activity line says which path is running.
- The local model has no tools. It answers with text and the loop ends after one reply.
- After a model is saved the chat works with the network off. The worker also keeps the library
  and CPU runtime files it can see. A first online run may still be needed for those files.
- Reduced motion, reduced transparency and the sound-off default are unchanged.

## 15. Trust, health and cost (Stage 7)

- **Trust log** — one `fetch` wrapper records host, path, status, duration and byte size for every
  request that is not a same-origin static file. It never stores headers, bodies, query strings or
  keys. A copy of the response is read in the background for a real byte count; the response the
  caller gets is untouched. The log holds 300 entries in this browser and exports as JSON.
- **Health board** — each provider and model keeps success and failure counts. Two failures in a
  row marks it failing; one success clears it. The chat loop records every result and, after a
  failure, switches to a healthy model with a key. At most two switches per request.
- **Cost meter** — the token counts come from the provider (`message_start`/`message_delta` usage,
  Gemini `usageMetadata`, OpenAI `usage` with `stream_options`). The price comes from the catalogue
  note for that model. A free model shows a real $0.00. A reply without a count shows a dash, never
  a guess. The running total stays in this browser.
- The local model counts its own tokens with its tokenizer, so its replies show real counts and
  cost nothing.
- **Self-repair** — the preview already posts `classic:runtime-error` to the parent. Classic asks
  for one corrected file, shows the diff, and applies a normal fix after two seconds unless the
  user rejects it. A security-sensitive file (path or new lines that touch keys, secrets, auth,
  cookies, storage or `eval`) never applies itself; it waits for the user. Three passes maximum.
- Reduced motion only removes animation; the two-second repair delay stays.
- Sound stays off by default.

## 16. Voice, camera and the library (Stage 8)

- **Voice** — one bar at the bottom shows two states: LISTENING with the live transcript and
  SPEAKING with the words that are playing. The same bar has Stop, which cancels speech or the mic.
  Speech input uses the browser's `SpeechRecognition`; output uses `speechSynthesis`.
  Voice mode speaks each reply and opens the mic again after it ends; it is off by default.
  The bar uses a slow dot only; reduced motion removes the pulse.
- **Camera** — a sheet with Take photo (`capture=environment`), Choose photo and a sketch canvas.
  The image is downscaled to 1200 px and goes into the next turn as a normal attachment. The turn
  shows the image above the text. A model that reads images is required; without a key the normal
  setup prompt appears.
- **Library** — IndexedDB in this browser. PDF text is parsed by a vendored pdf.js in `vendor/pdf`
  (no CDN). Links are read with a CORS `fetch` and reduced to visible text. A page that blocks
  reading can be added as pasted text instead. Search is local keyword scoring. When search is on
  and the library has items, the best three excerpts are added to the request, the model is asked
  to cite `[1]`, and the reply shows a SOURCES row. Only those excerpts leave the device.
- The vendored PDF runtime is cached by the worker after its first use, not at install, so the
  app shell stays small.

## 17. Starter templates and memory (Stage 9)

- **Starter gallery** — six small starters: landing page, portfolio, pricing, docs, game and bot.
  Each card shows a real mini render in its own `srcdoc` iframe, scaled to half size inside a
  132 px frame. The iframe is created by an `IntersectionObserver` only when the card is visible,
  is sandboxed with no scripts in the demo, and takes no pointer events. No project copy is made
  per card; the full files are written only when you tap one.
- The gallery replaces the old three-card start sheet. Tapping a card writes the files, refreshes
  the preview and puts a starting prompt in the composer.
- **Memory screen** — one place for saved memories, lessons and standing instructions. Every line
  can be edited in place, deleted, or added. Export writes JSON with `mem`, `lessons` and `instr`;
  import replaces those three values after a confirmation. An export then an import gives the same
  data, with no cap applied on import.
- Memory stays in this browser. It reaches a model only inside the prompt the user sends.
- Reduced motion is untouched: the gallery has no entrance animation, and previews are static.
  Sound stays off by default.

## 18. Shared links, pull requests and Pages (Stage 10)

- **Share an answer** — the globe button under a reply builds a link with the answer inside it:
  JSON, then `deflate-raw` when the browser has `CompressionStream`, then base64url in the hash
  (`#s=z…` or `#s=r…` when uncompressed). No server, no account. The limit is 1,800 characters for
  the whole address; a longer answer gets a plain message with the real sizes and a Copy button, and
  nothing is sent. Opening a shared link shows a read-only sheet with the same Markdown renderer.
- **Publish sheet** — `C.Publish.open(mode)` uses the existing Classic GitHub App (`window.GH`).
  Order: connection check, repository choice, branch (`ai/…` only), commit message, **Review
  changes**, then **Send pull request**. The review lists every path with NEW or REPLACE, old and new
  sizes, and leaves out files that are already the same. Nothing leaves the browser before that
  screen and one tap on Send. With no connection it stops with a plain message, no redirect.
- **GitHub Pages** — the Pages mode uses the same sheet and then asks the app for the repository's
  Pages address. When Pages is on, it shows the live address and an Open button. When it is off, it
  shows the address the site will get and the exact switch to turn on in repository settings.
- The default branch is never written directly: the only write is a new `ai/…` branch and a pull
  request. Files that match `.env` are never sent. Limits: 20 files, 400,000 characters.
- Reduced motion and sound are untouched. The sheets use the existing sheet and button styles.

## 19. Fullscreen and edge-to-edge (Stage 11)

- **Fullscreen toggle** — one `iconbtn` in the top bar, made by `assets/fullscreen.js`. It asks
  `document.documentElement` for fullscreen and leaves again on the second tap. The icon is
  expand or collapse and matches the real state through `fullscreenchange`, so a reload cannot
  show the wrong icon. If the browser has no fullscreen API (`document.fullscreenEnabled` is
  false, as on iPhone Safari), no button is added. If the browser refuses the request, nothing is
  said and the page stays as it is.
- The button sits in the top bar, so it is inside the safe-area padding. It is 30–32 px on a
  phone and 40 px on a desktop.
- **Edge to edge** — the shell (`.app`) is fixed to all four edges with no margin, border, radius
  or maximum width. Safe-area insets are padding on the shell (top and bottom) and on the top bar
  (left and right), so a notch, a rounded corner or the home bar never covers content.
- The top bar is 44 px tall at every width. Charts, code and previews keep their own scrolling
  inside the shell, so nothing clips.
- Text stays readable on a wide screen: messages stop at 820 px and home or studio content keeps
  its own measure. The surface is full width; the text is not.
- Reduced motion and the sound-off default are unchanged.

## 20. Model arena and schedules (Stage 12, first pass)

- **Model arena** — `assets/arena.js`. Two model selects, one prompt, one button that sends it
  to both models at the same time. The two answers sit side by side above 760 px and stack below
  it, with a Better button on each and a Both are equal button. Text stops at 14,000 characters
  per answer and says when it was shortened.
- Wins stay in this browser under `arenaScores` (`w`, `l`, `t` per provider/model). The board is
  local, needs no account and calls no server. `supabase/migrations/20261211_arena_votes.sql` is
  ready for the later sync and the app does not use it yet.
- **Schedules** — `assets/schedules.js`. Plain words become `{ days, time, task, timezone }`:
  "every weekday at 8, summarise my feeds", "every monday and thursday at 18:30 …", with optional
  am/pm. Days are ISO numbers (1 = Monday). Bad input gets one plain sentence about what is missing.
- The screen checks the Supabase project when it opens. If the `schedules` table is missing, it
  shows **Not set up yet**, the exact steps, and keeps schedules in this browser only. A clear
  green state appears only when the table answers. The worker, the table, the policies and the
  cron are described in `supabase/migrations/20261211_schedules.sql` and `SUPABASE_SCHEDULES.md`.
- The app never sends a schedule to a model. Only a signed-in person's own rows can be read or
  written, by row-level security.
- Reduced motion and the sound-off default are unchanged.

## 21. Plain-word reminders (Stage 13)

- `assets/reminders.js` turns “remind me in a week to connect github” and “remind me tomorrow at 9
  to run the tests” into `{ due, task, action }`. It understands in a week, in 3 days, tomorrow,
  tonight, on monday, at 9, at 18:30 and next week. Local time only; no server clock.
- The confirm line under the input shows the parsed day, time, task and action before Save. A bad
  parse shows one plain sentence and Save stays disabled.
- **One action, only when the word is known**: github opens the GitHub sheet, settings opens
  Settings, publish opens the publish sheet, arena, schedules and memory open their screens.
  Everything else starts a chat with the task text. Nothing is inferred beyond those words.
- A due reminder shows in a small bar under the top bar with one action button and a dismiss
  button. It is not a full-screen interruption. A system notification is sent only when the
  person allowed notifications.
- The screen lists upcoming reminders, allows inline edit (plain words, reparsed with its own
  confirm line) and delete. Reminders live in this browser under `reminders`.
- The limit is in the UI in one plain sentence: a closed page cannot wake itself. A reminder shows
  when the app is next opened, and as a notification while a tab or worker is alive. The app never
  promises an exact minute after it is closed.
- Reduced motion: the bar has no animation when the person prefers reduced motion. Sound stays off
  by default.

## 22. Hosted model calls on Supabase (Stage 11)

- **Two Edge Functions, no new host.** `classic-chat` runs one prompt on one allowed model and
  keeps the provider key as a Supabase secret. `classic-schedule-worker` runs due schedules. The
  browser never holds the provider key, and no key is written to the repo, the page or a log.
- **The server enforces every cap.** A per-visitor daily limit and a total spend cap live in Postgres
  and move in one transaction (`demo_reserve`) before the provider is called. A capped request gets
  a plain message and status 429. A failed provider call is refunded (`demo_refund`), so a failure
  is never counted or billed. There are no tools and no images: only a short prompt goes through.
- **Every demo reply carries a visible DEMO badge** in the app and names the model. The demo screen
  states the caps and that the key stays on the server.
- **Schedules run without a browser.** The worker checks the `x-worker-secret` header, reads
  `schedules_due()`, runs each task through `classic-chat`, saves a row in `schedule_runs`, then
  calls `schedules_mark_run(id)`. The app shows the saved replies as "ran in the background" in the
  Schedules screen and in a small bar on the next open. A result is never invented in the browser.
- **The not-set-up path is a normal state.** When the function is missing or has no key, the demo
  says exactly that in one sentence and shows no fake reply. Never show a reply that did not come
  from the provider.

## 23. Skills, rooms and the weekly recap (Stage 12, second pass)

- **Skill gallery** (`assets/skills.js`) is a fixed, curated list. There are no public submissions and
  no upload. Each card says what the skill does in one sentence. Install is one tap and stores the id
  in this browser. An installed skill is a ready prompt: Use puts it in the message box and the
  person sends it. Skills never change the system prompt behind the person’s back.
- **Rooms** (`assets/rooms.js`) are invite-only and capped at five people. There is no public room
  list, no search and no discovery. A person sees a room only after a member gives them the code.
  The server checks membership and the cap in `room_create`, `room_join` and `room_leave`; the
  browser only reads its own rooms. A signed-out person sees a plain sign-in card, not an empty list.
  The signed-in state needs the rooms migration; the migration-missing path says so in one sentence.
- **Weekly recap** (`assets/recap.js`) is in the app only. There is no email. It reads this browser’s
  own `threads`, reminders, arena scores, schedules and installed skills for the last seven days.
  It never sends that data anywhere and never claims a number it did not read.
- Reduced motion and the sound-off default are untouched: these screens add no motion and no sound.

## 24. Panels, charts and the first-run tour (Stage 13)

- **Panels** (`assets/panels.js`). In Workspace, the file panel can sit on either side and change
  width between 160 and 480 px. Drag the divider with a pointer, or focus it and use the arrow keys
  (Shift for a bigger step, Home and End for the limits). The separator is a real
  `role="separator"` with a label. Dragging the FILES header across the stage moves the panel to the
  other side. In Chat, the inline preview has a horizontal separator for its height (20–70% of the
  viewport). The layout is stored under `panelLayout`; Reset in the Workspace header, in Settings and
  in the palette puts it back. Below 760 px the grips are hidden and the single-column layout wins,
  so nothing overflows on a phone.
- **Charts** (`assets/charts.js`) read the existing cost meter rows (`costLog`) and draw two charts
  with plain DOM: tokens per reply for the last 12 replies (input and output stacked) and spend by
  day for seven days. Bars grow once with `chartGrow` (550 ms); reduced motion shows the final bars
  at once. Real $0.00 and unknown costs stay honest: a free model is labelled free, a missing count is
  a dash, never a guess. No library and no network call.
- **First-run tour** (`assets/tour.js`) has six steps that point at real elements: the composer, Send,
  the model chip, the command palette, Chats and a last card. The spotlight is a border with a large
  shadow, not a copy of the button. Skip and Finish both store `tourDone`, and the tour never starts
  by itself again. Settings and the palette can start it on request. Escape skips, Tab stays inside
  the card, and the card sits at the bottom on a phone with 12 px margins. Reduced motion removes the
  spotlight movement.
- These three features add no sound. The sound-off default is unchanged.

## 25. What not to do

- No second accent colour on the working UI.
- No full-viewport animated background.
- No `#000` or `#fff` text except `--on-a` on an accent fill.
- No flat `--dimmer` over blurred glass at small sizes.
- No light glass on light glass.
- No new radius, spacing or type value for one component.
- No motion that cannot be turned off.
