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

  assert.match(ui, /Enable with this free model/);
  assert.match(ui, /api\\('enable'/);
  assert.match(ui, /addEventListener\\('submit', submitCapture, true\\)/);
  assert.match(ui, /workspace snapshot/);
  assert.match(ui, /browser actions, MCP tools/i);
  assert.match(auth, /getAccessToken: async function/);
  assert.match(api, /verifyUser/);
  assert.match(api, /crypto\\.subtle\\.encrypt/);
  assert.match(api, /classic_background_encryption_key/);
  assert.match(api, /provider === "openrouter"/);
  assert.match(api, /:free/);
  assert.doesNotMatch(api, /provider === "google"/);
});

test('background worker checkpoints bounded file-only tool work', () => {
  const worker = read('supabase/functions/classic-background-worker/index.ts');
  assert.match(worker, /claim_classic_background_job/);
  assert.match(worker, /lease_until/);
  assert.match(worker, /112000/);
  assert.match(worker, /list_files/);
  assert.match(worker, /read_file/);
  assert.match(worker, /write_file/);
  assert.match(worker, /delete_file/);
  assert.match(worker, /No paid model fallback/);
  assert.match(worker, /classic_background_worker_token/);
  assert.match(worker, /crypto\\.subtle\\.decrypt/);
  assert.match(worker, /:free/);
  assert.doesNotMatch(worker, /console\\.log\\([^\\n]*apiKey/i);
});

test('database migration locks down credentials and job rows', () => {
  const sql = read('supabase/migrations/20261208190000_classic_background_jobs.sql');
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /revoke all on table public\\.classic_background_credentials from anon, authenticated/i);
  assert.match(sql, /revoke all on table public\\.classic_background_jobs from anon, authenticated/i);
  assert.match(sql, /revoke all on function public\\.classic_background_secret\\(text\\) from public, anon, authenticated/i);
  assert.match(sql, /for update skip locked/i);
  assert.match(sql, /vault\\.create_secret/i);
  assert.match(sql, /classic_background_encryption_key/);
  assert.match(sql, /classic_background_worker_token/);
});

test('Classic shell exposes background queue and controls', () => {
  const html = read('index.html');
  const css = read('assets/classic.css');
  assert.match(html, /id="backgroundModeBtn"/);
  assert.match(html, /id="backgroundJobsPanel"/);
  assert.match(html, /src="assets\\/background\\.js\\?/);
  assert.match(css, /\\.bg-jobs-panel/);
  assert.match(css, /\\.bg-settings-sheet/);
});
