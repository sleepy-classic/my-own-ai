// Classic · classic-schedule-worker (Stage 11)
// Runs the due plain-word schedules through classic-chat, saves each result in
// schedule_runs, and marks the schedule as run. A browser does not need to be open.
//
// Required secrets:
//   SCHEDULE_WORKER_SECRET  the same value as the Vault secret classic_worker_key
//   WORKER_MODEL            optional model id (default: the first demo model)
// Supabase provides SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to every function.
//
// Deploy: supabase functions deploy classic-schedule-worker --no-verify-jwt
// The x-worker-secret header protects this function.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const MAX_PER_RUN = 5;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  const expected = Deno.env.get('SCHEDULE_WORKER_SECRET') || '';
  const sent = req.headers.get('x-worker-secret') || '';
  if (expected.length < 16 || !sameSecret(sent, expected)) {
    return json({ error: 'forbidden' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!supabaseUrl || !serviceKey) return json({ error: 'not_configured' }, 503);

  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const model = (Deno.env.get('WORKER_MODEL') || 'meta-llama/llama-3.3-8b-instruct:free').trim();

  const { data: due, error } = await db.rpc('schedules_due', { at_time: new Date().toISOString() });
  if (error) {
    return json({ error: 'not_configured', message: 'The schedules migration is not applied, or schedules_due() is missing.' }, 503);
  }

  const list = Array.isArray(due) ? due.slice(0, MAX_PER_RUN) : [];
  let ran = 0;
  let failed = 0;

  for (const row of list) {
    const task = String(row.task || row.prompt || '').trim();
    const user = String(row.user_id || '');
    let text = '';
    let runError = '';

    if (!task || !user) {
      runError = 'The schedule had no task.';
    } else {
      const prompt = 'This is a scheduled task that runs without a person watching. Answer it directly and briefly.\n\nTask: ' + task;
      try {
        const res = await fetch(`${supabaseUrl}/functions/v1/classic-chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + serviceKey,
            'x-worker-secret': expected,
          },
          body: JSON.stringify({ prompt, model, internal: true, userId: user }),
          signal: AbortSignal.timeout(60000),
        });
        const data = await res.json().catch(() => null);
        text = String(data?.text || '');
        if (!res.ok || !text) {
          runError = String(data?.message || data?.error || ('The chat function returned HTTP ' + res.status + '.'));
        }
      } catch {
        runError = 'The chat function did not answer.';
      }
    }

    const { error: insertError } = await db.from('schedule_runs').insert({
      schedule_id: row.id,
      user_id: user,
      task: task.slice(0, 2000),
      model,
      text: text.slice(0, 8000),
      error: runError.slice(0, 500),
    });
    if (insertError) failed++;
    else ran++;

    await db.rpc('schedules_mark_run', { row_id: row.id });
  }

  return json({ ok: true, due: list.length, ran, failed });
});
