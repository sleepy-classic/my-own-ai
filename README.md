# My Own AI

A tiny website where you create your own AI: pick a name, a personality, and a job, then chat. One HTML file, no build step, no dependencies. Works great on a phone.

## Use it

1. Open `index.html` in a browser, or host the repo with GitHub Pages (Settings > Pages > Deploy from branch > `main` / root).
2. Name your AI, pick a vibe, optionally give it a job.
3. Under **Connection**, add any OpenAI-compatible API (base URL, key, model). The key stays in your browser's localStorage and is only sent to the URL you enter.

Inside a Claude artifact it needs no key: it uses the built-in `sample` capability automatically.

On iPhone: open the page in Safari > Share > Add to Home Screen.

## Remix it (humans and AI agents)

Everything lives in `index.html`:

- `VIBES`: add or change personalities.
- `sys()`: builds the system prompt.
- `callAI(msgs, onText)`: the only place that talks to a model. Swap it to use Anthropic, Gemini, a local Ollama server, etc. It receives `[{role, content}]` ending on a user message and returns reply text.
- Storage: settings and the last 40 messages are kept in `localStorage` (`myai_cfg`, `myai_hist`).

See `AGENTS.md` for guidance for AI coding agents.

## Ideas to add

Voice input (Web Speech API), streaming replies, markdown rendering, buttons that open apps via URL schemes (`youtube://`, `tel:`), Shortcuts triggers (`shortcuts://run-shortcut?name=...`), multiple saved AIs.

## License

MIT
