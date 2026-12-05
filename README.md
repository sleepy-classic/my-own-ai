# My Own AI

A tiny website where you create your own AI: pick a name, a personality, and a job, then chat. One HTML file, no build step, no dependencies. Built for phones.

## Features

- **Code blocks** with a Copy button
- **Live preview**: HTML/JS the AI writes runs in a sandboxed frame (tap Run). If it crashes, tap to auto-fix.
- **Coder personality** for programming help
- **Files and photos**: attach text/code files and images (images are resized in the browser)
- **Memory**: the AI saves lasting facts about you
- **Learns from mistakes**: thumbs up/down turns into a short rule it follows from then on; crashes in previews add rules too
- **Self-upgrade**: the Brain panel lets the AI rewrite its own instructions from your chats. You review and save, and you can revert.
- **Voice**: speech input and spoken replies (browser support varies)

Everything is stored in your browser's localStorage. Nothing is sent anywhere except to the AI endpoint you configure.

## Use it

1. Open `index.html` in a browser, or host with GitHub Pages (Settings > Pages > Deploy from branch > `main` / root).
2. Name your AI and pick a vibe.
3. Under **Connection**, add any OpenAI-compatible API (base URL, key, model). Vision needs a vision-capable model.

Inside a Claude artifact no key is needed; it uses the built-in `sample` capability.

On iPhone: Safari > Share > Add to Home Screen.

## Remix it (humans and AI agents)

- `V`: personalities. `sys()`: builds the system prompt (including memory, lessons, upgraded instructions).
- `callAI(msgs, onText, imgs, sys)`: the only place that talks to a model. Swap it for Anthropic, Gemini, Ollama, etc.
- `render()`: text and code block rendering. `run()`: sandboxed live preview.
- Storage keys: `myai_cfg`, `myai_hist`, `myai_mem`, `myai_les`, `myai_ver`.

See `AGENTS.md` for rules for AI coding agents.

## Ideas

Streaming, markdown rendering, multiple saved AIs, phone remote via URL schemes and Shortcuts, PWA offline mode, web search tool.

## License

MIT
