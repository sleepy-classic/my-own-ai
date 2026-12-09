# Stage 11 on Supabase Edge Functions

Status: the functions are written and checked against stubs and the real "not configured" path.
This workspace has no provider key and no Supabase access, so the live call is not run here.

## What was built

- `supabase/functions/classic-chat/index.ts` — one prompt, one allowed model, one reply. The
  provider key is an Edge Function secret. The server checks and moves two counters before the
  provider call: the daily limit for this browser and the total spend cap. Tools and images are
  ignored. Demo replies are marked `demo: true` and the app shows a DEMO badge.
- `supabase/functions/classic-schedule-worker/index.ts` — checks `x-worker-secret`, reads
  `schedules_due()`, runs each task through `classic-chat`, inserts the reply into
  `schedule_runs`, then calls `schedules_mark_run(id)`.
- `assets/demo.js` — the capped demo screen. It sends a browser visitor id and no key. It shows the
  DEMO badge, the model name, the daily count and plain error messages.
- `assets/schedules.js` — shows saved background replies under "RAN IN THE BACKGROUND" and a small
  bar on the next open: "N schedule results are ready".
- `supabase/migrations/20261212_demo_caps.sql` — `demo_visitors` (row-level security, own-row read
  only), `demo_spend` (no client policies), `demo_reserve()`, `demo_refund()`.
- `supabase/migrations/20261211_schedules.sql` — now also creates `schedule_runs` with own-row read
  and delete policies. Only the service role writes runs.

## Secrets the owner must add

Dashboard → Project classic-ai → Edge Functions → Secrets (or the CLI command below). Never put a
key in the repo, the page or a log.

| Name | Value | Why |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | your provider key | the only place the model key lives |
| `SCHEDULE_WORKER_SECRET` | a long random string, 32+ characters | worker and chat share it; must equal the Vault secret `classic_worker_key` |
| `DEMO_MODELS` | optional: `meta-llama/llama-3.3-8b-instruct:free,google/gemma-3-27b-it:free` | the only models the demo may call |
| `DEMO_PER_DAY` | optional: `5` | calls per browser per UTC day |
| `DEMO_BUDGET_CENTS` | optional: `100` | total spend cap in cents ($1.00) |
| `DEMO_CENTS_PER_CALL` | optional: `0` for free models, `1` for paid | reserved cost of one call |
| `WORKER_MODEL` | optional: the model id for scheduled runs | defaults to the first demo model |

CLI form:

```sh
supabase secrets set \
  OPENROUTER_API_KEY=<your-key> \
  SCHEDULE_WORKER_SECRET=<long-random-string> \
  DEMO_PER_DAY=5 \
  DEMO_BUDGET_CENTS=100
```

Then store the same worker secret in Vault, so the cron job can send it:

```sql
select vault.create_secret(
  'https://<PROJECT-REF>.supabase.co/functions/v1/classic-schedule-worker',
  'classic_worker_url');
select vault.create_secret('<the same SCHEDULE_WORKER_SECRET>', 'classic_worker_key');
```

Run the three migrations first: `20261211_schedules.sql`, `20261211_arena_votes.sql`,
`20261212_demo_caps.sql`.

## Deploy commands

```sh
supabase functions deploy classic-chat --no-verify-jwt
supabase functions deploy classic-schedule-worker --no-verify-jwt
```

`--no-verify-jwt` is used because the function checks its own caps and the worker checks its own
header. The publishable key is still the only key in the page.

## Limits, stated plainly

- The demo cap counts a browser id, not a person. A new browser gets a new id.
- The total spend cap is checked before each call and is the hard stop for the whole project.
- A failed or timed-out provider call is refunded, so it is not counted and not billed.
- A closed page cannot wake itself. Only the cron worker runs schedules while the tab is closed.
- The worker runs at most 5 schedules per cron pass.
