import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const PROJECT_URL = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
const ALLOWED_ORIGINS = new Set([
  "https://sleepy-classic.github.io",
  "https://classic-ai-wzjy.onrender.com",
  "http://localhost:3000",
  "http://localhost:5500",
  "http://127.0.0.1:5500"
]);

function envKey(jsonName: string, legacyName: string): string {
  const raw = Deno.env.get(jsonName);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.default === "string") return parsed.default;
    } catch {
      return raw;
    }
  }
  return Deno.env.get(legacyName) || "";
}

const SERVICE_KEY = envKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
const PUBLISHABLE_KEY = envKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://sleepy-classic.github.io";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function json(data: unknown, status = 200, origin: string | null = null): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

function dbHeaders(): HeadersInit {
  return {
    "apikey": SERVICE_KEY,
    "Authorization": "Bearer " + SERVICE_KEY,
    "Content-Type": "application/json"
  };
}

async function db(path: string, init: RequestInit = {}): Promise<any> {
  if (!PROJECT_URL || !SERVICE_KEY) throw new Error("Background service configuration is incomplete.");
  const response = await fetch(PROJECT_URL + path, {
    ...init,
    headers: { ...dbHeaders(), ...(init.headers || {}) }
  });
  const raw = await response.text();
  let payload: any = null;
  try { payload = raw ? JSON.parse(raw) : null; } catch { payload = raw; }
  if (!response.ok) {
    const message = payload && typeof payload === "object" ? payload.message || payload.hint || payload.details : payload;
    throw new Error("Database request failed (" + response.status + "): " + String(message || "unknown error").slice(0, 240));
  }
  return payload;
}

async function verifyUser(request: Request): Promise<string | null> {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token || !PUBLISHABLE_KEY || !PROJECT_URL) return null;
  const response = await fetch(PROJECT_URL + "/auth/v1/user", {
    headers: { "apikey": PUBLISHABLE_KEY, "Authorization": "Bearer " + token }
  });
  if (!response.ok) return null;
  const user = await response.json().catch(() => null);
  return user && typeof user.id === "string" ? user.id : null;
}

function fromHex(value: string): Uint8Array {
  if (!/^[0-9a-f]{64}$/i.test(value)) throw new Error("Background encryption is not configured.");
  const bytes = new Uint8Array(32);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

async function backgroundEncryptionKey(): Promise<CryptoKey> {
  const value = await db("/rest/v1/rpc/classic_background_secret", {
    method: "POST",
    body: JSON.stringify({ secret_name: "classic_background_encryption_key" })
  });
  if (typeof value !== "string" || !value) throw new Error("Background encryption is not configured.");
  return crypto.subtle.importKey("raw", fromHex(value), { name: "AES-GCM" }, false, ["encrypt"]);
}

function allowedModel(provider: string, model: string): boolean {
  // Only OpenRouter's explicit zero-priced free variants are permitted for background calls.
  // Never send background work to a paid or custom model, even if a key could authorize it.
  return provider === "openrouter" &&
    (model === "openrouter/free" || /^[a-z0-9][a-z0-9._/-]{2,180}:free$/.test(model));
}

function redactSecrets(value: string): string {
  return String(value || "")
    .replace(/\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|gsk_[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{16,})\b/g, "[redacted credential]")
    .replace(/\b(Bearer\s+)[A-Za-z0-9._~+\/-]{16,}={0,2}/gi, "$1[redacted credential]");
}

function safeWorkspacePath(value: string): boolean {
  const path = String(value || "").replace(/\\/g, "/").trim();
  if (!path || path.length > 180 || path.startsWith("/") || /^[a-z]:/i.test(path)) return false;
  const parts = path.split("/");
  if (parts.some((part) => !part || part === "." || part === ".." ||
      ["__proto__", "prototype", "constructor"].includes(part.toLowerCase()))) return false;
  if (!/^[a-zA-Z0-9._@ -]+$/.test(path.replace(/\//g, ""))) return false;
  return true;
}

function validWorkspace(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Workspace snapshot is invalid.");
  const source = value as Record<string, unknown>;
  const entries = Object.entries(source);
  if (entries.length > 100) throw new Error("Background workspace is limited to 100 files per task.");
  let total = 0;
  const output: Record<string, string> = Object.create(null);
  for (const [path, content] of entries) {
    if (typeof content !== "string" || !safeWorkspacePath(path)) throw new Error("Workspace contains an invalid file path or value.");
    const base = path.split("/").pop() || path;
    if ((/(^|\/)\.env(?:$|\.)/i.test(path) && base !== ".env.example") ||
        /^(?:secrets?\.json|credentials\.json|id_rsa|id_ed25519|.*\.(?:pem|p12|pfx|key))$/i.test(base)) {
      throw new Error("Remove private environment or credential files before starting a background task.");
    }
    if (redactSecrets(content) !== content) throw new Error("A workspace file appears to contain a credential. Remove it before starting a background task.");
    total += path.length + content.length;
    if (total > 2_000_000) throw new Error("Background workspace is too large (2 MB maximum).");
    output[path] = content;
  }
  return output;
}

async function readJson(request: Request): Promise<any> {
  const raw = await request.text();
  if (raw.length > 3_000_000) throw new Error("Request is too large.");
  try { return raw ? JSON.parse(raw) : {}; } catch { throw new Error("Request body must be valid JSON."); }
}

async function handle(request: Request, origin: string | null): Promise<Response> {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (request.method !== "POST") return json({ error: "POST required." }, 405, origin);

  const userId = await verifyUser(request);
  if (!userId) return json({ error: "Sign in to Classic before using background mode." }, 401, origin);

  const body = await readJson(request);
  const action = String(body.action || "");

  if (action === "status") {
    const credentials = await db(
      "/rest/v1/classic_background_credentials?select=provider,model,updated_at&user_id=eq." + encodeURIComponent(userId) + "&enabled=eq.true"
    );
    const jobs = await db(
      "/rest/v1/classic_background_jobs?select=id,title,provider,model,status,stage,progress,result,error,created_at,updated_at,completed_at&user_id=eq." +
      encodeURIComponent(userId) + "&order=created_at.desc&limit=10"
    );
    return json({
      enabled: Array.isArray(credentials) && credentials.length > 0,
      credential: Array.isArray(credentials) && credentials.length ? credentials[0] : null,
      jobs: Array.isArray(jobs) ? jobs : []
    }, 200, origin);
  }

  if (action === "enable") {
    const provider = String(body.provider || "");
    const model = String(body.model || "");
    const key = String(body.key || "");
    if (!allowedModel(provider, model)) return json({ error: "Background mode only supports the listed free Google models and OpenRouter free variants. Paid models are blocked." }, 400, origin);
    if (key.length < 12 || key.length > 500) return json({ error: "The provider key does not look valid." }, 400, origin);

    const cryptoKey = await backgroundEncryptionKey();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cryptoKey, new TextEncoder().encode(key));
    await db("/rest/v1/classic_background_credentials?on_conflict=user_id", {
      method: "POST",
      headers: { "Prefer": "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        user_id: userId,
        provider,
        model,
        key_ciphertext: toBase64(new Uint8Array(cipher)),
        key_iv: toBase64(iv),
        enabled: true,
        updated_at: new Date().toISOString()
      })
    });
    return json({ ok: true, provider, model }, 200, origin);
  }

  if (action === "disable") {
    await db("/rest/v1/classic_background_credentials?user_id=eq." + encodeURIComponent(userId), { method: "DELETE" });
    await db("/rest/v1/classic_background_jobs?user_id=eq." + encodeURIComponent(userId) + "&status=eq.queued", {
      method: "PATCH",
      headers: { "Prefer": "return=minimal" },
      body: JSON.stringify({ status: "cancelled", stage: "Background mode disabled", cancel_requested: true, completed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    });
    await db("/rest/v1/classic_background_jobs?user_id=eq." + encodeURIComponent(userId) + "&status=eq.working", {
      method: "PATCH",
      headers: { "Prefer": "return=minimal" },
      body: JSON.stringify({ status: "cancelled", cancel_requested: true, stage: "Background mode disabled", completed_at: new Date().toISOString(), lease_until: null, updated_at: new Date().toISOString() })
    });
    return json({ ok: true, enabled: false }, 200, origin);
  }

  if (action === "create") {
    const credentials = await db(
      "/rest/v1/classic_background_credentials?select=provider,model&user_id=eq." + encodeURIComponent(userId) + "&enabled=eq.true"
    );
    const credential = Array.isArray(credentials) ? credentials[0] : null;
    if (!credential) return json({ error: "Enable background mode and save a free-model key first." }, 409, origin);

    const provider = String(body.provider || "");
    const model = String(body.model || "");
    if (credential.provider !== provider || credential.model !== model || !allowedModel(provider, model)) {
      return json({ error: "The selected provider/model differs from the one enabled for background mode. Re-enable it in the background settings." }, 409, origin);
    }
    const systemPromptRaw = String(body.system_prompt || "");
    if (!systemPromptRaw || systemPromptRaw.length > 26000) return json({ error: "Background instructions are missing or too large." }, 400, origin);
    const systemPrompt = redactSecrets(systemPromptRaw);
    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (!messages.length || messages.length > 20) return json({ error: "The conversation checkpoint is invalid." }, 400, origin);
    const safeMessages = messages.map((message: any) => {
      if (!message || !["user", "assistant"].includes(message.role) || typeof message.content !== "string" || message.content.length > 12000) {
        throw new Error("Background tasks support text messages only; attachments are not included.");
      }
      return { role: message.role, content: redactSecrets(message.content) };
    });
    const workspace = validWorkspace(body.workspace || {});
    const active = await db(
      "/rest/v1/classic_background_jobs?select=id&user_id=eq." + encodeURIComponent(userId) +
      "&status=in.(queued,working)&limit=3"
    );
    if (Array.isArray(active) && active.length >= 3) return json({ error: "You already have three background jobs running. Cancel or finish one first." }, 429, origin);

    const title = redactSecrets(String(body.title || safeMessages.filter((m: any) => m.role === "user").slice(-1)[0].content || "Classic task")).replace(/\s+/g, " ").slice(0, 90);
    const rows = await db("/rest/v1/classic_background_jobs", {
      method: "POST",
      headers: { "Prefer": "return=representation" },
      body: JSON.stringify({
        user_id: userId,
        title: title || "Classic task",
        provider,
        model,
        status: "queued",
        stage: "Waiting for a background worker",
        progress: 1,
        system_prompt: systemPrompt,
        messages: safeMessages,
        workspace,
        workspace_base: workspace
      })
    });
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) throw new Error("Could not save the background job.");
    return json({ ok: true, job: { id: row.id, title: row.title, status: row.status, stage: row.stage, progress: row.progress } }, 201, origin);
  }

  if (action === "get") {
    const id = String(body.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Invalid job ID." }, 400, origin);
    const rows = await db(
      "/rest/v1/classic_background_jobs?select=id,title,status,stage,progress,result,error,workspace,workspace_base,created_at,updated_at,completed_at&user_id=eq." +
      encodeURIComponent(userId) + "&id=eq." + encodeURIComponent(id) + "&limit=1"
    );
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) return json({ error: "Background job not found." }, 404, origin);
    const before = row.workspace_base || {};
    const after = row.workspace || {};
    const changes: Record<string, string> = {};
    for (const [path, content] of Object.entries(after)) {
      if (before[path] !== content) changes[path] = String(content);
    }
    const removed = Object.keys(before).filter((path) => !(path in after));
    return json({
      job: {
        id: row.id,
        title: row.title,
        status: row.status,
        stage: row.stage,
        progress: row.progress,
        result: row.result,
        error: row.error,
        workspace_changes: changes,
        deleted_files: removed,
        created_at: row.created_at,
        updated_at: row.updated_at,
        completed_at: row.completed_at
      }
    }, 200, origin);
  }

  if (action === "cancel") {
    const id = String(body.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Invalid job ID." }, 400, origin);
    const rows = await db(
      "/rest/v1/classic_background_jobs?select=id,status&user_id=eq." + encodeURIComponent(userId) + "&id=eq." + encodeURIComponent(id) + "&limit=1"
    );
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) return json({ error: "Background job not found." }, 404, origin);
    if (row.status === "queued") {
      await db("/rest/v1/classic_background_jobs?user_id=eq." + encodeURIComponent(userId) + "&id=eq." + encodeURIComponent(id), {
        method: "PATCH",
        headers: { "Prefer": "return=minimal" },
        body: JSON.stringify({ status: "cancelled", cancel_requested: true, stage: "Cancelled by user", completed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      });
    } else if (row.status === "working") {
      await db("/rest/v1/classic_background_jobs?user_id=eq." + encodeURIComponent(userId) + "&id=eq." + encodeURIComponent(id), {
        method: "PATCH",
        headers: { "Prefer": "return=minimal" },
        body: JSON.stringify({ status: "cancelled", cancel_requested: true, stage: "Cancelled by user", completed_at: new Date().toISOString(), lease_until: null, updated_at: new Date().toISOString() })
      });
    }
    return json({ ok: true }, 200, origin);
  }

  return json({ error: "Unknown background action." }, 400, origin);
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  try {
    return await handle(request, origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Background request failed.";
    return json({ error: message.slice(0, 500) }, 400, origin);
  }
});
