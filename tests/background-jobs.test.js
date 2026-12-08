const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('background mode is explicit, free-only and session-authenticated', () => {
  const ui = read('assets/background.js');
  const api = read('supabase/functions/classic-background-api/index.ts');
  const auth = read('assets/auth.js');

  assert.ok(ui.includes('Enable with this free model'));
  assert.ok(ui.includes("api('enable'"));
  assert.ok(ui.includes("addEventListener('submit', submitCapture, true)"));
  assert.ok(ui.includes('workspace snapshot'));
  assert.ok(ui.toLowerCase().includes('browser actions, mcp tools'));
  assert.ok(auth.includes('getAccessToken: async function'));
  assert.ok(api.includes('verifyUser'));
  assert.ok(api.includes('crypto.subtle.encrypt'));
  assert.ok(api.includes('classic_background_encryption_key'));
  assert.ok(api.includes('provider === "openrouter"'));
  assert.ok(api.includes(':free'));
  assert.ok(api.includes('safeWorkspacePath'));
  assert.ok(api.includes('stage: "Background mode disabled"'));
  assert.ok(api.includes('status: "cancelled", cancel_requested: true'));
  assert.ok(!api.includes('provider === "google"'));
});

test('background worker checkpoints bounded file-only tool work', () => {
  const worker = read('supabase/functions/classic-background-worker/index.ts');
  assert.ok(worker.includes('claim_classic_background_job'));
  assert.ok(worker.includes('lease_until'));
  assert.ok(worker.includes('112000'));
  assert.ok(worker.includes('list_files'));
  assert.ok(worker.includes('read_file'));
  assert.ok(worker.includes('write_file'));
  assert.ok(worker.includes('delete_file'));
  assert.ok(worker.includes('No paid model fallback'));
  assert.ok(worker.includes('updateActiveJob'));
  assert.ok(worker.includes('&cancel_requested=eq.false'));
  assert.ok(worker.includes('classic_background_worker_token'));
  assert.ok(worker.includes('crypto.subtle.decrypt'));
  assert.ok(worker.includes(':free'));
  assert.ok(!worker.includes('console.log(apiKey'));
});

test('database migration locks down credentials and job rows', () => {
  const sql = read('supabase/migrations/20261208185355_classic_background_jobs.sql');
  assert.ok(sql.toLowerCase().includes('enable row level security'));
  assert.ok(sql.includes('revoke all on table public.classic_background_credentials from anon, authenticated'));
  assert.ok(sql.includes('revoke all on table public.classic_background_jobs from anon, authenticated'));
  assert.ok(sql.includes('revoke all on function public.classic_background_secret(text) from public, anon, authenticated'));
  assert.ok(sql.toLowerCase().includes('for update skip locked'));
  assert.ok(sql.includes('vault.create_secret'));
  assert.ok(sql.includes('classic_background_encryption_key'));
  assert.ok(sql.includes('classic_background_worker_token'));

  const policy = read('supabase/migrations/20261208190236_classic_background_openrouter_only.sql');
  assert.ok(policy.includes("check (provider = 'openrouter')"));
  const duplicatePolicy = read('supabase/migrations/20261208190332_classic_background_openrouter_only.sql');
  assert.ok(duplicatePolicy.includes("check (provider = 'openrouter')"));
  const pgNet = read('supabase/migrations/20261208190459_classic_background_pg_net.sql');
  assert.ok(pgNet.includes('create extension if not exists pg_net'));
});

test('Classic shell exposes background queue and controls', () => {
  const html = read('index.html');
  const css = read('assets/classic.css');
  assert.ok(html.includes('id="backgroundModeBtn"'));
  assert.ok(html.includes('id="backgroundJobsPanel"'));
  assert.ok(html.includes('src="assets/background.js?'));
  assert.ok(css.includes('.bg-jobs-panel'));
  assert.ok(css.includes('.bg-settings-sheet'));
});
