# Classic

**One AI. Real tools. It builds.**

Classic is a personal AI that doesn't just talk about code — it writes files into a workspace,
runs them in a live preview, and calls real tools. Ask for a website, a browser game, a Discord
bot, a script or a plan. The main app is static and can be hosted anywhere; optional account sync
and background jobs use the connected Supabase project.

Open `index.html`, or host it with GitHub Pages (Settings → Pages → deploy from `main` / root).
On iPhone: Safari → Share → Add to Home Screen.

## What it does

**Chat, backed by a real model.** Anthropic, OpenAI, Google, DeepSeek and Groq, streamed token by
token, with tool calling. Every active response shows elapsed time and the current observable stage:
connecting, receiving output, running a tool, returning to the model, or complete. This is execution
status, not a transcript of private model reasoning. Switch models from the bar above the chat.
Each provider keeps its own key. The default is a **free** Gemini Flash model; Pollinations is an
optional account-connected BYOP route, not a no-signup tier.

**A workspace, not a chat log.** Every file Classic writes lands in the Workspace panel with a live
preview. Multi-file projects work: `index.html`, `style.css`, `app.js` are inlined and run together.
Edit any file by hand, export the whole thing as a `.zip`.

**Built-in plugins that actually do something.**

| Plugin | What it really does |
| --- | --- |
| Write / read / list / delete files | The workspace the AI builds into |
| Web search | Wikipedia index free; Tavily or Brave key for the full web |
| Read the web | Fetches any URL as readable text, through r.jina.ai |
| Image generation | Returns a real image URL the AI can drop into HTML |
| Scaffolds | Working starters: website, canvas game, discord.js v14 bot |
| Date and time | Current date and time in any IANA time zone: ISO 8601, weekday, UTC offset, Unix time; add or subtract whole days for deadlines |
| Calculator | Exact arithmetic with parentheses, powers, `%`, `pi`, `e` and functions such as `sqrt`, `min` and `log`. It parses the expression; it never runs JavaScript |
| Unit converter | Length, mass, volume, area, data size, speed, time and temperature, e.g. `10 km to mi` or `72 f to c` |
| JSON and CSV | Validate, pretty-print or minify JSON; convert a JSON array of objects to CSV, or CSV to JSON, with quoted-field support |
| Colour helper | Hex/RGB/HSL conversion, WCAG contrast checks and a palette of tints, shades and the complementary colour |
| Live free-model discovery | Fetches OpenRouter's current `:free` text-chat catalog into the model picker; marks models that advertise tool calling |
| Public API inspection | Read-only HTTPS GET checks for public API endpoints; no credentials or write requests |

**Real MCP connectors.** Add any remote MCP server over https, with an auth header. Classic runs
`initialize`, `tools/list` and `tools/call` itself, straight from your browser, and hands the tools
to the model. Nothing is proxied through anyone.

**It builds three kinds of things well.**

- *Websites* — complete, responsive, real copy, previewed live.
- *Games* — a real `requestAnimationFrame` loop, pointer and keyboard, score, restart.
- *Discord bots* — `discord.js` v14, slash commands, `.env`, a README with the exact run steps.
  (A bot runs on Node, not in a browser: export the zip and host it.)

**Background jobs — keep building after closing Classic.** Sign in, choose an OpenRouter model
whose ID ends in `:free` (or `openrouter/free`), then press **BG** and explicitly enable encrypted
key storage. New text requests can be queued in Supabase and processed by a scheduled Edge Function.
Each worker run handles one model/tool step and saves a checkpoint; later runs continue from the
saved conversation and workspace. A task can therefore outlive the 150-second limit of a single
Edge Function invocation. The current worker caps a job at 60 model steps.

Background mode is deliberately narrower than normal chat: it only calls OpenRouter free variants,
never switches to a paid model, and exposes only workspace list/read/write/delete tools. It cannot
run browser interactions, remote MCP tools, local device actions, or attachments while Classic is
closed. Free models can be rate-limited and may not support tool calling; use a model that advertises
tool support. Supabase Free projects can pause after extended inactivity, so this is not a guaranteed
always-on service.

**It remembers — and shares one brain across models.** Saved facts, feedback rules, standing
instructions, recent conversation context and saved project knowledge are assembled into one
shared context packet. The selected model, configured design/code/review specialists and
multi-model council all receive the relevant same context. Switching model engines does not reset
the active conversation. Models remain separate services; Classic shares context, not neural
weights or private internal reasoning. The Mind view shows what is remembered and explains the
shared-context boundary. When signed in, Classic's existing private account sync also carries
memories, lessons, instructions and conversation data between devices. Provider credentials saved
in Setup are excluded from both the context packet and regular cloud sync; common credential formats found
inside recent conversation text are redacted before that text is shared with another model.

**A calmer interface.** Light and dark themes cross-fade instead of snapping. Focus mode hides the
rail and the model strip and keeps only the conversation; press Esc to leave it. Shimmer placeholders
replace spinners while a reply starts. Panels settle with a short spring, streamed text carries a soft
glow, and the mark in the top bar shows the real request state. The command palette searches with
fuzzy matching, groups its actions and takes arrow keys. A faint background tint follows the time of
day. Small sounds are off by default and can be muted in Settings. Reduced motion follows your phone
setting, and Settings can force it on.

**A designed landing.** The home screen opens with a small WebGL form that turns with the pointer.
It pauses when the tab is hidden, and it becomes a still form under reduced motion or reduced
transparency. The panels gain depth as the page scrolls under the glass top bar. The tokens and rules
live in `DESIGN.md`.

**Modes.** Auto, Website, Game, Discord bot, Research, Writing — each reshapes how Classic works
without changing who it is. For implementation tasks, Classic is instructed to research official docs, inspect public API responses, make the workspace changes, read them back and verify before reporting. It does not invent credentials or embed secrets in generated files.

## What it costs

| Path | Setup | Cost |
| --- | --- | --- |
| Gemini 4 Hydrogen / 3.8 Flash / 3.6 Flash / 3.5 & 3.1 Flash-Lite — **3.5 Flash-Lite is the default** | free Google AI Studio key, no card | **free**, rate-limited; all support tool calling |
| Pollinations (optional BYOP) | Register a public App Key at enter.pollinations.ai/keys; add the deployed site's exact redirect URI; connect via OAuth | Uses the approving account's balance. It is not a no-signup/free tier; the account owner must review permissions and costs before consent |
| Claude Fable 5.2 / Opus 5.5 / Sonnet 5.5 | paid Anthropic key | $8/$40, $4/$20, $2/$10 per million tokens |
| GPT-6.2 Astra / Sol | paid OpenAI key | $8/$40, $2/$10 per million tokens |
| Groq GPT-OSS 120B / 20B / Qwen 3.8 | Groq key, free plan with no card | free within the daily limits (about 1,000 requests per model); paid $0.075–$0.80 in / $0.36–$4.00 out per million |
| DeepSeek V4.1 Flash / V4 Pro | paid DeepSeek key | $0.15/$0.60 and $0.66/$1.98 off-peak, double at peak |
| OpenRouter `:free` models (13 in the built-in list) | free OpenRouter API key, needs a free account | **free**, rate-limited; live catalog is refreshed from OpenRouter |
| Anything else (Ollama, xAI, Mistral…) | its key and base URL, under **Other** | whatever that provider charges; **Load models** pulls its live list |

The model picker marks each option: a green dot means a free model and a grey dot means a paid key.
A `tools` tag means the model supports tool calling, which the agent loop needs to write files and
call the built-in plugins. The catalog was checked against the providers' own docs in December 2026.

Nothing on Anthropic or OpenAI is free, and neither offers a free API tier — a Claude or ChatGPT
subscription is a different product and does not cover API calls.

Static hosting (GitHub Pages or any file host) and the built-in Wikipedia index and r.jina.ai
reader do not require a paid hosting plan. MCP server costs, if any, depend on the server you connect.
Pollinations text requests use OAuth authorization-code + PKCE. Register a public `pk_` App Key,
then register the deployed site's exact callback URL (the app origin plus its path). Classic sends the
App Key as OAuth `client_id`, keeps the temporary `sk_` access key in the current tab's
`sessionStorage`, and never stores that secret in localStorage. The account owner must review
permissions and costs before approving; this is not a free no-signup route.

**Nothing in Classic requires a paid model.** The free Gemini tier is the recommended path: a free
key from [aistudio.google.com/api-keys](https://aistudio.google.com/api-keys), no card, and it
supports tool calling, so Classic can build files with it.

## Accounts and cloud profiles

Classic now supports Supabase email/password accounts, optional Google OAuth, public profile cards
(display name, username, bio and avatar), and private per-user cloud backups for conversations,
workspace files, memory and non-secret settings. Provider API keys and Pollinations App Keys are
deliberately excluded from regular account cloud sync and remain in the current browser. Background
mode is a separate, optional opt-in: after the user presses Enable, the selected OpenRouter free-model
key is encrypted with AES-GCM and stored in a private credentials table. Its encryption key and worker
token are stored in Supabase Vault. Disabling background mode deletes the stored encrypted key and
requests cancellation of active background jobs.

The account backend is a separate Supabase project named `classic-ai` in Frankfurt. Its
`profiles` and `user_data` tables use row-level security so each signed-in user can only change
their own records. Avatar uploads use the `classic-avatars` storage bucket with per-user upload
policies.

**Google login setup:** In the Supabase Dashboard, open Authentication → Sign In / Providers →
Google and enable Google. Create a Google OAuth Web client in Google Cloud, add the deployed site
origin to Authorized JavaScript origins, add the Supabase Auth callback URL shown on the provider
page to Authorized redirect URIs, and enter the Google client ID and secret in Supabase. In
Authentication → URL Configuration, allow the deployed GitHub Pages URL
(`https://sleepy-classic.github.io/my-own-ai/`) as a redirect URL. Email/password sign-in can be
used without configuring Google OAuth.

## Who pays

Classic is a static page: no server, no shared key, no account. Each visitor pastes their own key
and it stays in **their** browser, so their requests bill to **their** provider account. As the
owner of a public copy, you pay nothing when other people use it.

Hardcoding your own key into the page is the opposite: it ships to every visitor, is readable in
the source, bills you for every request, and gets scraped within hours. Don't.

If you want visitors to use Classic without a key of their own, the key has to live on a server:
a small backend that holds it as an environment variable, with a per-IP daily cap and a spend
limit. Then you do pay for the usage.

## Privacy

By default, files, memory, conversation and regular provider keys live in this browser's localStorage.
Pollinations' short-lived user-authorized key stays in sessionStorage for the current tab only;
it is not written to localStorage or included in exported backups. Disconnecting removes it from
this tab but does not revoke the issued provider key; revoke it in your Pollinations account.

When the user explicitly enables background mode, Classic sends the selected OpenRouter key, task
messages and workspace snapshot over HTTPS to the user's connected Supabase project. The provider
key is encrypted server-side with AES-GCM; its encryption key is held in Supabase Vault. The task
queue stores its text context and checkpointed workspace so the worker can continue while the browser
is closed. The API rejects common credential file paths and recognizable token patterns, but secret
detection cannot catch every possible credential: remove private values from files and chat before
enabling background tasks. Disabling background mode deletes the saved encrypted key and cancels
queued work. Normal provider keys remain local when background mode is off.

## Files

```
index.html              shell
assets/classic.css      design system — void black, aurora, glass
assets/core.js          state, storage, icons, markdown renderer
assets/brain.js         shared context packet for all model providers
assets/providers.js     streaming adapters + tool calls (Anthropic / OpenAI-compatible)
assets/tools.js         built-in plugins + remote MCP client
assets/workspace.js     virtual files, preview assembly, zip writer (no deps)
assets/home.js          welcome dashboard, live widgets, iPhone viewport
assets/app.js           views, agent loop, panels, command palette
```

## Remix it

- `systemPrompt()` in `assets/app.js` — the brain. Edit to change how Classic works.
- `MODES` / `PLAYBOOK` — task shapes. Add your own.
- `C.PROVIDERS` in `assets/core.js` — models and endpoints.
- `C.Providers.run()` in `assets/providers.js` — the only place a model is called.
- `C.Tools.builtins` in `assets/tools.js` — add a plugin: name, schema, `run()`.

Storage keys are prefixed `classic2_`.

## License

Source-available for viewing, not open source: all rights reserved. No copying, forking,
redistribution, reuse or derivative websites. See `LICENSE`. A public GitHub repository
cannot switch off GitHub's own platform licence to view and fork it.
