# Notes for AI agents

This repo is a single-file web app (`index.html`). Keep it that way unless asked: no build tools, no frameworks, no external requests except the user's configured AI endpoint.

Rules when editing:

- Keep it mobile-first (safe-area insets, 16px inputs so iOS does not zoom).
- Model calls go only through `callAI()`. Do not scatter fetch calls.
- Never hardcode API keys. Keys are entered by the user and stay in localStorage.
- Insert model output with `textContent`, never `innerHTML`.
- Keep the UI simple. Short beats clever.

Good first tasks: streaming responses, voice input, markdown rendering, multiple saved AIs, PWA manifest + service worker for offline use.
