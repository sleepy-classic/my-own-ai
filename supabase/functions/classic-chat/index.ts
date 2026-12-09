// Classic · classic-chat (Stage 11)
// One prompt, one allowed model, one reply. The provider key lives only in the
// Edge Function secret and never goes to the page, the repo or a log.
//
// Required secrets:
//   OPENROUTER_API_KEY   the provider key (never printed)
//   DEMO_MODELS          optional comma list of allowed model ids
//   DEMO_PER_DAY         optional daily calls per visitor (default 5)
//   DEMO_BUDGET_CENTS    optional total spend cap in cents (default 100 = $1.00)
//   DEMO_CENTS_PER_CALL  optional reserved cost of a paid call (default 1)
//   SCHEDULE_WORKER_SECRET  shared secret with the schedule worker
//
// Deploy: supabase functions deploy classic-chat --no-verify-jwt
// The demo is protected by the caps, not by a browser key.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const PROVIDER = 'https://openrouter.ai/api/v1/chat/completions';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-worker-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const DEFAULT_MODELS = [
  'meta-llama/llama-3.3-8b-instruct:free',
  'google/gemma-3-27b-it:free',
];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

function models(): string[] {
  const raw = (Deno.env.get('DEMO_MODELS') || '').trim();
  const list = (raw ? raw.split(',') : DEFAULT_MODELS).map((m) => m.trim()).filter(Boolean);
  return list.slice(0, 4);
}

function centsFor(model: string): number {
  if (model.endsWith(':free')) return 0;
  const n = Number(Deno.env.get('DEMO_CENTS_PER_CALL') ?? '1');
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 1;
}

function number(name: string, fallback: number, min: number): number {
  const n = Number(Deno.env.get(name) ?? String(fallback));
  return Number.isFinite(n) ? Math.max(min, Math.round(n)) : fallback;
}

function dayKey(): string {
  return new Date().toISOString().slice(0, 10); // UTC day
}

function clean(value: unknown, max: number): string {
  return String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  const key = Deno.env.get('OPENROUTER_API_KEY') || '';
  if (!key) {
    return json({
      error: 'not_configured',
      message: 'The hosted demo is not set up yet. The owner must add OPENROUTER_API_KEY as a Supabase secret and deploy classic-chat.',
    }, 503);
  }

  const workerSecret = Deno.env.get('SCHEDULE_WORKER_SECRET') || '';
  const sentSecret = req.headers.get('x-worker-secret') || '';
  const internal = workerSecret.length >= 16 && sentSecret === workerSecret;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_request', message: 'Send JSON with a prompt and a model.' }, 400);
  }

  const prompt = clean(body.prompt, 1200);
  if (prompt.length < 2) {
    return json({ error: 'prompt', message: 'Write a prompt first.' }, 400);
  }
  // No tools, no images. Any such field in the body is ignored on purpose.
  const allowed = models();
  const model = allowed.includes(String(body.model)) ? String(body.model) : allowed[0];
  const visitor = internal
    ? 'worker:' + clean(body.userId, 64)
    : clean(body.visitor, 80);
  if (!internal && visitor.length < 8) {
    return json({ error: 'visitor', message: 'Reload the page and try the demo again.' }, 400);
  }

  const perDay = number('DEMO_PER_DAY', 5, 0);
  const budget = number('DEMO_BUDGET_CENTS', 100, 0);
  const cents = centsFor(model);
  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!supabaseUrl || !serviceKey) {
    return json({ error: 'not_configured', message: 'The demo caps are not set up yet. The owner must run the demo caps migration.' }, 503);
  }

  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  // Reserve before the provider call. Two counters move together: this visitor's
  // day and the total spend.
  const { data: reserved, error: reserveError } = await db.rpc('demo_reserve', {
    p_visitor: visitor,
    p_day: dayKey(),
    p_cents: cents,
    p_per_day: perDay,
    p_budget_cents: budget,
  });
  if (reserveError) {
    return json({ error: 'not_configured', message: 'The demo caps are not set up yet. The owner must run the demo caps migration.' }, 503);
  }
  if (!reserved || reserved.ok !== true) {
    if (reserved && reserved.reason === 'daily') {
      return json({
        error: 'limit',
        message: `This browser used all ${reserved.limit} demo calls for today. It starts again tomorrow (UTC). Nothing was charged.`,
        used: reserved.used,
        limit: reserved.limit,
      }, 429);
    }
    if (reserved && reserved.reason === 'budget') {
      return json({
        error: 'budget',
        message: 'The demo reached its total spend limit. Nothing was charged. The owner can raise the limit in the Supabase secrets.',
      }, 429);
    }
    return json({ error: 'limit', message: 'The demo cannot take this call now. Nothing was charged.' }, 429);
  }

  const refund = async () => {
    try {
      await db.rpc('demo_refund', { p_visitor: visitor, p_day: dayKey(), p_cents: cents });
    } catch {
      // A failed refund must not replace the reply or leak a key.
    }
  };

  let reply = '';
  let providerStatus = 0;
  try {
    const res = await fetch(PROVIDER, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://classic-ai.vercel.app',
        'X-Title': 'Classic demo',
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content: 'You are Classic, a short plain-spoken assistant. Answer in 180 words or fewer. No tools, no images, no links that pretend to be actions.',
          },
          { role: 'user', content: prompt },
        ],
        max_tokens: 320,
        temperature: 0.6,
      }),
      signal: AbortSignal.timeout(45000),
    });
    providerStatus = res.status;
    const data = await res.json().catch(() => null);
    reply = clean(data?.choices?.[0]?.message?.content, 8000);
    if (!res.ok || !reply) {
      await refund();
      return json({
        error: 'provider',
        message: 'The model did not answer this time. Nothing was charged. Try again in a moment.',
      }, 502);
    }
  } catch {
    await refund();
    return json({
      error: 'provider',
      message: 'The model did not answer in time. Nothing was charged. Try again in a moment.',
    }, 502);
  }

  return json({
    demo: true,
    model,
    text: reply,
    used: reserved.used,
    limit: reserved.limit,
    providerStatus,
  });
});
