# Project handover

> Stable project reference. Keep this concise and update only when durable project context changes. The current task belongs in `handover/ACTIVE.md`.

## Project purpose

Classic is a single-page AI workspace that runs in the browser. It chats with a model the user chooses, writes real files into a workspace, previews them live, and calls built-in or remote MCP tools. It is a static site with no build step, served from GitHub Pages.

## Repositories and authoritative sources

- Rules repository: this repository, `ai-system/` folder (self-contained copy of the standing rules system).
- Main code repository: `sleepy-classic/my-own-ai`, branch `main`.
- Live site: https://sleepy-classic.github.io/my-own-ai/ (GitHub Pages, deployed from `main`).
- Other upstream or read-only repositories: the five skill upstreams listed in `SKILLS.md`.

Handover location: `ai-system/handover/ACTIVE.md` in this repository. There is no second copy.

## Architecture map

- `index.html`: the shell. Loads the scripts in order: `core.js`, `providers.js`, `tools.js`, `workspace.js`, `home.js`, `app.js`, Supabase, `auth.js`.
- `assets/core.js`: state, storage, icons, theme catalogue, provider catalogue, markdown renderer.
- `assets/providers.js`: streaming adapters for Anthropic and OpenAI-compatible APIs, tool-call loop helpers, no-key prompt trimming.
- `assets/tools.js`: built-in plugins (files, web read, web search, image URL, scaffolds) and the remote MCP client.
- `assets/workspace.js`: virtual files, preview assembly, dependency-free zip writer, project scaffolds.
- `assets/home.js`: welcome dashboard, live widgets, visual-viewport tracking.
- `assets/app.js`: views, agent loop, activity panel, settings, Pollinations OAuth flow, command palette.
- `assets/auth.js`: Supabase accounts, profiles, cloud backups.
- `assets/classic.css`: design system, themes, mobile and keyboard layout.
- `.github/workflows/validate.yml`: static validation on push and pull request.
- `.github/workflows/deploy-pages.yml`: stamps cache-busting `?v=` onto local asset URLs, then uploads the repository root to GitHub Pages.

## Durable constraints

- No build step, framework or bundler. Plain HTML, CSS and JavaScript.
- Keys entered by users stay in the browser (localStorage). Pollinations temporary keys stay in sessionStorage. Neither is synced to the cloud.
- Model and tool output is inserted with `textContent` or the DOM builder, never `innerHTML`.
- Each provider keeps its own key; switching model never clears another provider's key.
- The free no-key endpoint caps one request at 16,000 characters; `C.trimForBudget` keeps history within that.
- The keyboard layout is controlled by the `keyboard-open` class; `validate.yml` requires `app.js` to add and remove it.

## Skills and workflows

- Skill index: `ai-system/SKILLS.md`
- Relevant skills for this project: context engineering (long tasks), UI/UX Pro Max and Impeccable (UI work), iOS Agent Skills (only if an iOS target is ever added; not applicable now).
- Recovery procedure: `ai-system/workflows/context-recovery.md`

## Deployment note

The Pages workflow uploads the whole repository root (`path: .`). The `ai-system/` folder is documentation for the assistant and must not be published. It is excluded from the uploaded artifact in `deploy-pages.yml` (see `ACTIVE.md` for status of that change).

## Current task state

Read `ai-system/handover/ACTIVE.md` for the latest substantial task snapshot. This file is not a task log or conversation transcript.
