# Sign in with GitHub (GitHub App)

Status: code is written but NOT tested end to end (it needs real GitHub App credentials). Test it before relying on it.

People sign in with GitHub, choose which repos to share, and the AI can then read those repos and propose changes as pull requests. Every write needs a tap on Confirm and goes to a new `ai/...` branch. The default branch is never changed directly.

## What is in this branch

- `api/auth/login.js`, `api/auth/callback.js`, `api/auth/logout.js`: sign-in flow
- `api/github.js`: one endpoint with a fixed list of actions (me, repos, tree, file, pr, pages)
- `assets/github-publish.js`: review screen for a pull request or GitHub Pages publish
- `assets/share.js`: answer links with the text compressed into the URL (no GitHub needed)
- `api/_lib.js`: encrypted cookie helpers
- `github-connect.js`: browser module that adds `window.GH` and AI tools
- `package.json`: marks the project as Node 18+ for Vercel

## What the owner has to do

1. On GitHub: Settings > Developer settings > GitHub Apps > New GitHub App.
2. Name it. Homepage URL = your site. Callback URL = `https://YOUR-DOMAIN/api/auth/callback`.
3. Turn off Webhook (Active).
4. Repository permissions: Contents = Read and write, Pull requests = Read and write, Metadata = Read-only.
5. Where can this app be installed: Any account.
6. Create the app. Copy the Client ID. Generate a client secret. Note the app slug (the last part of `github.com/apps/<slug>`).
7. Deploy this repo on Vercel and add these environment variables: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_SLUG`, `SESSION_SECRET` (random, 32+ characters). Optional: `APP_URL` (your https URL) if the host header is not your real domain.
8. Redeploy. Open `/api/auth/login` to test the sign-in.
9. Each person then installs the app on the repos they choose: `https://github.com/apps/<slug>/installations/new`.

GitHub's settings screens can change, so check them against the current GitHub docs for GitHub Apps and user access tokens.

## Wiring it into index.html (for whoever edits the site)

1. Add `<script src='github-connect.js'></script>` before the main script.
2. In `callAI`, in the Claude `sample` branch, after the existing tools line, add: `if(!util&&window.GH&&GH.on){o.tools=(o.tools||[]).concat(GH.tools(onText))}`.
3. In the Connectors panel add a GitHub row: show `GH.user.login` when connected, a Connect button that calls `GH.login()`, and a Disconnect button that calls `GH.logout()`. Call `GH.status()` on page load. A link to the repo list/install page comes from `GH.repos()` (`installUrl`).
4. Add a line to the system prompt telling the AI it has the `github_*` tools and must use them only when the user asks to work on a repo.
5. The OpenAI-compatible branch of `callAI` has no tool loop yet. GitHub tools only work through the `sample` path until a tool-call loop is added there.

## Publishing screen (features 5 and 11)

- `C.Publish.open('pr', project)` and `C.Publish.open('pages', project)` live in
  `assets/github-publish.js`. The order is: connection check, repository, branch (`ai/...`),
  commit message, **Review changes**, then **Send pull request**.
- The review reads the repository tree and each existing file, so it shows the exact paths that
  change, with NEW or REPLACE. Files that are already the same are left out. Nothing is sent
  before that screen and one tap.
- `GH.publish()` and `GH.pages()` are the only new browser calls. `pages` is a read-only check of
  `GET /repos/:repo/pages`; it returns the live address when GitHub Pages is already on.
- If the person is not connected, the screen says so, offers one Connect button and sends nothing.

## Security notes

- The token lives only in an encrypted HttpOnly cookie. The browser never sees it.
- Writes only create a new branch `ai/...` plus a pull request. Paths with `..` or `.git/` are rejected. Limits: 20 files, 400 KB total, 100 KB per file read.
- Requests need the header `X-Requested-With: myai` and a matching Origin.
- Run AI-written code only in the sandboxed preview frame.

## Known limits

- GitHub App user tokens normally expire after about 8 hours. There is no refresh yet, so the person signs in again.
- No rate limiting beyond GitHub's own.
- The Claude-hosted artifact version cannot use this. It needs the Vercel-hosted version.
