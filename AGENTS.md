# Notes for AI agents

## Operative system (read this first)

This project keeps a standing-instruction system in `ai-system/`, which is **local to this device
and deliberately excluded from the public repository** (see `.gitignore`). On a fresh clone it will
be absent; never claim it exists when you cannot read it.

Read these in order at the start of every task, then load matching skills before acting:

- `ai-system/RULES.md` — how to work: code, scope, efficiency, git, verification, handover.
- `ai-system/SKILLS.md` — skill index; scan descriptions, load only matching full skills.
- `ai-system/HANDOVER.md` — stable project reference: purpose, architecture, constraints.
- `ai-system/handover/ACTIVE.md` — current substantial task snapshot and next action.
- `ai-system/skills/<name>/SKILL.md` — full guidance, loaded only when triggered.
- `ai-system/workflows/context-recovery.md` — run after compaction or session loss.

The rules in `ai-system/RULES.md` are subordinate to explicit user instructions. The rules in this
file (`AGENTS.md`) describe the codebase and remain authoritative for structure. Where the two
overlap, follow the stricter one. Never publish, commit or copy `ai-system/` into the repository.


# Notes for AI agents

Classic is a static, browser-first app with plain HTML, CSS and JavaScript. Keep the existing
multi-file structure under `assets/`; do not introduce a build system or framework unless asked.

## Architecture

- `index.html` is the app shell.
- `assets/core.js` owns state, local storage, the model catalog and safe DOM/Markdown helpers.
- `assets/providers.js` owns all model HTTP calls and streaming adapters. Route requests through
  `C.Providers.run()`; do not add provider fetches elsewhere.
- `assets/app.js` owns views, chat, the agent loop and interactions.
- `assets/tools.js` owns built-in tools and remote MCP clients.
- `assets/workspace.js` owns virtual files, preview assembly and export.
- `assets/classic.css` owns design and responsive behavior.

## Safety and implementation rules

- Keep the interface mobile-first. Respect safe-area insets, dynamic viewport sizing and 16px inputs
  so iOS does not zoom.
- Never hardcode API keys or commit credentials. Regular provider keys are user-owned and stored
  locally. Pollinations OAuth uses PKCE and keeps the short-lived user-authorized key in
  `sessionStorage` only; never move it into `localStorage`, URLs, logs or exported backups.
- Provider calls belong in `assets/providers.js`. Do not add a public proxy or shared API key.
- Insert model output through text nodes / `textContent`; do not render untrusted model output with
  `innerHTML`.
- Preserve the no-build, static-hosting workflow and test JavaScript syntax after edits.
