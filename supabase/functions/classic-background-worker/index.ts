import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const PROJECT_URL = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");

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

async function db(path: string, init: RequestInit = {}): Promise<any> {
  if (!PROJECT_URL || !SERVICE_KEY) throw new Error("Worker database configuration is incomplete.");
  const response = await fetch(PROJECT_URL + path, {
    ...init,
    headers: {
      "apikey": SERVICE_KEY,
      "Authorization": "Bearer " + SERVICE_KEY,
      "Content-Type": "application/json",
      ...(init.headers || {})
    }
  });
  const raw = await response.text();
  let payload: any = null;
  try { payload = raw ? JSON.parse(raw) : null; } catch { payload = raw; }
  if (!response.ok) {
    const detail = payload && typeof payload === "object" ? payload.message || payload.hint : payload;
    throw new Error("Database request failed (" + response.status + "): " + String(detail || "unknown error").slice(0, 220));
  }
  return payload;
}

async function secret(name: string): Promise<string> {
  const value = await db("/rest/v1/rpc/classic_background_secret", {
    method: "POST",
    body: JSON.stringify({ secret_name: name })
  });
  if (typeof value !== "string" || !value) throw new Error("Worker secret is unavailable.");
  return value;
}

function fromHex(value: string): Uint8Array {
  if (!/^[0-9a-f]{64}$/i.test(value)) throw new Error("Encryption key is invalid.");
  const bytes = new Uint8Array(32);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function decryptKey(cipherText: string, ivText: string): Promise<string> {
  const rawKey = fromHex(await secret("classic_background_encryption_key"));
  const key = await crypto.subtle.importKey("raw", rawKey, { name: "AES-GCM" }, false, ["decrypt"]);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(ivText) }, key, fromBase64(cipherText));
  return new TextDecoder().decode(plain);
}

function safeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i];
  return diff === 0;
}

function validPath(value: unknown): string {
  const path = String(value || "").replace(/\\/g, "/").trim();
  if (!path || path.length > 180 || path.startsWith("/") || /^[a-z]:/i.test(path)) throw new Error("Invalid workspace path.");
  const parts = path.split("/");
  if (parts.some((part) => !part || part === "." || part === ".." ||
      ["__proto__", "prototype", "constructor"].includes(part.toLowerCase()))) throw new Error("Workspace paths cannot contain traversal or prototype segments.");
  const base = parts[parts.length - 1].toLowerCase();
  if (/^\.env(?:$|\.)/i.test(base) && base !== ".env.example") throw new Error("Secret environment files cannot be written by a background task.");
  if (/^(?:secrets?\.json|credentials\.json|id_rsa|id_ed25519|.*\.(?:pem|p12|pfx|key))$/i.test(base)) {
    throw new Error("Private credential files cannot be written by a background task.");
  }
  if (!/^[a-zA-Z0-9._@ -]+$/.test(path.replace(/\//g, ""))) throw new Error("Workspace path contains unsupported characters.");
  return path;
}

function workspaceSize(files: Record<string, string>): number {
  return Object.entries(files).reduce((sum, entry) => sum + entry[0].length + entry[1].length, 0);
}

const toolDefinitions = [
  {
    type: "function",
    function: {
      name: "list_files",
      description: "List the files currently saved in the Classic workspace.",
      parameters: { type: "object", properties: {}, additionalProperties: false }
    }
  },
  {
    type: "function",
    function: {
      name: "read_file",
      description: "Read a text file from the Classic workspace.",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "Workspace-relative file path" } },
        required: ["path"],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "write_file",
      description: "Create or replace a text file in the Classic workspace. Keep projects self-contained and responsive.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "Workspace-relative file path" },
          content: { type: "string", description: "Complete file contents" }
        },
        required: ["path", "content"],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "delete_file",
      description: "Delete a workspace file the user asked to remove.",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "Workspace-relative file path" } },
        required: ["path"],
        additionalProperties: false
      }
    }
  }
];

function runTool(name: string, input: any, workspace: Record<string, string>): string {
  if (name === "list_files") return JSON.stringify(Object.keys(workspace).sort());
  if (name === "read_file") {
    const path = validPath(input.path);
    if (!(path in workspace)) return "File not found: " + path;
    return workspace[path].slice(0, 120000);
  }
  if (name === "write_file") {
    const path = validPath(input.path);
    const content = String(input.content || "");
    if (content.length > 300000) throw new Error("A single workspace file is limited to 300 KB.");
    if (!(path in workspace) && Object.keys(workspace).length >= 100) throw new Error("The background workspace is limited to 100 files.");
    const before = workspace[path];
    workspace[path] = content;
    if (workspaceSize(workspace) > 2_000_000) {
      if (before === undefined) delete workspace[path];
      else workspace[path] = before;
      throw new Error("The background workspace is limited to 2 MB.");
    }
    return "Saved " + path + " (" + content.length + " characters).";
  }
  if (name === "delete_file") {
    const path = validPath(input.path);
    if (!(path in workspace)) return "File not found: " + path;
    delete workspace[path];
    return "Deleted " + path + ".";
  }
  throw new Error("Tool is not available in background mode: " + name);
}

async function updateJob(id: string, values: Record<string, unknown>): Promise<void> {
  await db("/rest/v1/classic_background_jobs?id=eq." + encodeURIComponent(id), {
    method: "PATCH",
    headers: { "Prefer": "return=minimal" },
    body: JSON.stringify({ ...values, updated_at: new Date().toISOString() })
  });
}

async function updateActiveJob(id: string, values: Record<string, unknown>): Promise<boolean> {
  const rows = await db(
    "/rest/v1/classic_background_jobs?id=eq." + encodeURIComponent(id) +
    "&status=eq.working&cancel_requested=eq.false",
    {
      method: "PATCH",
      headers: { "Prefer": "return=representation" },
      body: JSON.stringify({ ...values, updated_at: new Date().toISOString() })
    }
  );
  return Array.isArray(rows) && rows.length > 0;
}

async function processOne(): Promise<Record<string, unknown>> {
  const claimed = await db("/rest/v1/rpc/claim_classic_background_job", { method: "POST", body: "{}" });
  const job = Array.isArray(claimed) ? claimed[0] : null;
  if (!job) return { claimed: false };

  const jobId = String(job.id);
  activeJobId = jobId;
  const cancelCheck = await db(
    "/rest/v1/classic_background_jobs?select=cancel_requested&id=eq." + encodeURIComponent(jobId) + "&limit=1"
  );
  if (Array.isArray(cancelCheck) && cancelCheck[0]?.cancel_requested) {
    await updateJob(jobId, { status: "cancelled", stage: "Cancelled by user", progress: 0, lease_until: null, completed_at: new Date().toISOString() });
    return { claimed: true, cancelled: true };
  }

  if (Number(job.step_count || 0) >= 60) {
    const updated = await updateActiveJob(jobId, { status: "failed", stage: "Task limit reached", error: "This task reached the 60-step background limit. Start a follow-up task to continue.", lease_until: null, completed_at: new Date().toISOString() });
    return { claimed: true, failed: updated, cancelled: !updated };
  }

  const credentials = await db(
    "/rest/v1/classic_background_credentials?select=provider,model,key_ciphertext,key_iv,enabled&user_id=eq." +
    encodeURIComponent(String(job.user_id)) + "&limit=1"
  );
  const credential = Array.isArray(credentials) ? credentials[0] : null;
  if (!credential || !credential.enabled || credential.provider !== job.provider || credential.model !== job.model) {
    const updated = await updateActiveJob(jobId, { status: "failed", stage: "Background key unavailable", error: "Background mode was disabled or its saved model changed. Re-enable background mode to start another task.", lease_until: null, completed_at: new Date().toISOString() });
    return { claimed: true, failed: updated, cancelled: !updated };
  }

  if (job.provider !== "openrouter" ||
      !(job.model === "openrouter/free" || /^[a-z0-9][a-z0-9._/-]{2,180}:free$/.test(String(job.model || "")))) {
    const updated = await updateActiveJob(jobId, { status: "failed", stage: "Free-model policy blocked request", error: "Background mode only permits OpenRouter free variants. No paid model was called.", lease_until: null, completed_at: new Date().toISOString() });
    return { claimed: true, failed: updated, cancelled: !updated };
  }

  const apiKey = await decryptKey(credential.key_ciphertext, credential.key_iv);
  const workspace: Record<string, string> = { ...(job.workspace || {}) };
  const messages = Array.isArray(job.messages) ? job.messages.slice(-32) : [];
  const endpoint = "https://openrouter.ai/api/v1/chat/completions";
  const headers: Record<string, string> = {
    "Authorization": "Bearer " + apiKey,
    "Content-Type": "application/json"
  };
  if (job.provider === "openrouter") {
    headers["HTTP-Referer"] = "https://sleepy-classic.github.io/my-own-ai/";
    headers["X-Title"] = "Classic Background Worker";
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 112000);
  let response: Response;
  let raw = "";
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: job.model,
        messages: [{ role: "system", content: String(job.system_prompt || "") }, ...messages],
        tools: toolDefinitions,
        tool_choice: "auto",
        max_tokens: 4096,
        stream: false
      })
    });
    raw = await response.text();
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const retryable = response.status === 429 || response.status >= 500;
    const failureCount = Number(job.failure_count || 0) + 1;
    const detail = "The selected free model returned HTTP " + response.status + ". No paid model fallback was attempted. Try again later or choose another free tool-calling model.";
    if (retryable && failureCount < 4) {
      const updated = await updateActiveJob(jobId, { status: "queued", stage: "Free model busy · retrying", error: detail, failure_count: failureCount, lease_until: null });
      return { claimed: true, retrying: updated, cancelled: !updated };
    } else {
      const updated = await updateActiveJob(jobId, { status: "failed", stage: "Model request failed", error: detail, failure_count: failureCount, lease_until: null, completed_at: new Date().toISOString() });
      return { claimed: true, failed: updated, cancelled: !updated };
    }
  }

  let payload: any;
  try { payload = JSON.parse(raw); } catch { throw new Error("The selected model returned an invalid response."); }
  const assistant = payload?.choices?.[0]?.message;
  if (!assistant || typeof assistant !== "object") throw new Error("The selected model returned an empty response.");
  const updatedMessages = messages.slice();
  const calls = Array.isArray(assistant.tool_calls) ? assistant.tool_calls.slice(0, 8) : [];
  const assistantMessage: Record<string, unknown> = {
    role: "assistant",
    content: typeof assistant.content === "string" ? assistant.content : null
  };
  if (calls.length) assistantMessage.tool_calls = calls;
  updatedMessages.push(assistantMessage);

  const latest = await db(
    "/rest/v1/classic_background_jobs?select=cancel_requested&id=eq." + encodeURIComponent(jobId) + "&limit=1"
  );
  if (Array.isArray(latest) && latest[0]?.cancel_requested) {
    await updateJob(jobId, { status: "cancelled", stage: "Cancelled by user", lease_until: null, completed_at: new Date().toISOString() });
    return { claimed: true, cancelled: true };
  }

  if (calls.length) {
    for (const call of calls) {
      let result: string;
      try {
        if (!call || call.type !== "function" || !call.function || typeof call.function.name !== "string") throw new Error("Invalid tool request.");
        const input = JSON.parse(String(call.function.arguments || "{}"));
        result = runTool(call.function.name, input, workspace);
      } catch (error) {
        result = "Tool error: " + (error instanceof Error ? error.message : "Invalid tool call.");
      }
      updatedMessages.push({
        role: "tool",
        tool_call_id: String(call.id || ""),
        content: result.slice(0, 6000)
      });
    }
    const checkpointed = await updateActiveJob(jobId, {
      status: "queued",
      stage: "Checkpoint saved · waiting for next worker cycle",
      progress: Math.min(94, 8 + (Number(job.step_count || 0) + 1) * 3),
      messages: updatedMessages,
      workspace,
      step_count: Number(job.step_count || 0) + 1,
      error: null,
      lease_until: null
    });
    return { claimed: true, checkpointed, cancelled: !checkpointed, tools: calls.length };
  }

  const result = typeof assistant.content === "string" ? assistant.content.trim() : "";
  if (!result) throw new Error("The selected model returned no final text.");
  const completed = await updateActiveJob(jobId, {
    status: "completed",
    stage: "Completed",
    progress: 100,
    messages: updatedMessages,
    workspace,
    result,
    error: null,
    step_count: Number(job.step_count || 0) + 1,
    lease_until: null,
    completed_at: new Date().toISOString()
  });
  return { claimed: true, completed, cancelled: !completed };
}

let activeJobId = "";

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return Response.json({ error: "POST required." }, { status: 405 });
  const expected = await secret("classic_background_worker_token");
  const supplied = request.headers.get("x-classic-worker-token") || "";
  if (!safeEqual(expected, supplied)) return Response.json({ error: "Unauthorized worker." }, { status: 401 });
  try {
    const result = await processOne();
    activeJobId = "";
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Background worker failed.";
    if (activeJobId) {
      try {
        await updateActiveJob(activeJobId, {
          status: "failed",
          stage: "Worker stopped",
          error: "The background worker could not finish this checkpoint. Review the task and start a follow-up.",
          lease_until: null,
          completed_at: new Date().toISOString()
        });
      } catch (ignored) {
        console.error("[classic-background-worker] Could not update failed task state.");
      }
    }
    activeJobId = "";
    console.error("[classic-background-worker] " + message.slice(0, 240));
    return Response.json({ error: "Background worker failed. The task status was saved." }, { status: 500 });
  }
});
