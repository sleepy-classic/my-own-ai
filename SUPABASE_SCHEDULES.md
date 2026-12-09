# Plain-word schedules (Supabase)

Status: first pass. The table, the row-level security and the cron job are in
`supabase/migrations/20261211_schedules.sql`. The worker Edge Function is the next step.
Until the migration is applied, the Schedules screen in Classic shows a clear "not set up yet"
state and keeps schedules in this browser only.

## What the owner must run

1. Open the Supabase dashboard for the Classic project.
2. SQL Editor → New query. Paste the whole of `supabase/migrations/20261211_schedules.sql`.
   Run it once. It creates `public.schedules`, the policies, `schedules_due()`,
   `schedules_mark_run()` and the cron job `classic-schedules`.
3. Optional, and needed before the cron can call a worker: create the two Vault secrets.
   In the SQL Editor run:
   ```sql
   select vault.create_secret(
     'https://<PROJECT-REF>.supabase.co/functions/v1/classic-schedule-worker',
     'classic_worker_url');
   select vault.create_secret('<LONG-RANDOM-SECRET>', 'classic_worker_key');
   ```
4. Deploy the worker function (next step) at `/functions/v1/classic-schedule-worker`.
   It must read the `x-worker-secret` header and compare it with `classic_worker_key`.
5. Check the cron job: Database → Cron Jobs → `classic-schedules` should run every five minutes.
6. Optional: apply `supabase/migrations/20261211_arena_votes.sql` for the later arena sync.

## What the worker must do

1. Read rows from `public.schedules_due()` with the service role key. Each row has the task,
   the days (ISO: 1 = Monday), the local time and the timezone.
2. Run the task for `user_id`, then call `public.schedules_mark_run(id)`.
3. Never return another person's rows to a browser.

## What the app does now

- The Schedules screen parses plain words such as "every weekday at 8, summarise my feeds".
- It always saves to this browser. When the table exists and the person is signed in, it also
  inserts the row into Supabase and marks it "in Supabase".
- When the table is missing, the screen says so and shows these steps.
