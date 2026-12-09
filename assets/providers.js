/* ============================================================
   classic / providers — streaming model adapters + agent loop
   two shapes: Anthropic Messages API, and OpenAI-compatible
   (which also covers Gemini, OpenRouter, Groq, Ollama, xAI…)
   ============================================================ */
(function (C) {
  'use strict';

  /* the no-key endpoint caps one request at 16,000 characters, system prompt
     and history included: keep the newest turns that fit, drop the rest */
  C.trimForBudget = function (turns, system, limit) {
    var budget = (limit || 14000) - (system ? system.length : 0);
    var kept = [];
    var used = 0;
    for (var i = turns.length - 1; i >= 0; i--) {
      var t = turns[i];
      var size = (t.text ? t.text.length : 0) +
        (t.results ? t.results.reduce(function (n, r) { return n + String(r.content || '').length; }, 0) : 0) +
        (t.calls ? JSON.stringify(t.calls).length : 0);
      if (used + size > budget && kept.length) break;
      used += size;
      kept.unshift(t);
    }
    // a tool result must follow its call, so never start on an orphan
    while (kept.length && kept[0].role === 'tool') kept.shift();
    return kept;
  };

  function httpError(status, body, retryAfterHeader, host) {
    var providerMessage = '';
    var providerStatus = '';
    try {
      var j = JSON.parse(body);
      if (j && j.error) {
        providerMessage = String(j.error.message || j.error.details || '');
        providerStatus = String(j.error.status || '');
      }
    } catch (e) {
      if (body && body.length < 400) providerMessage = body.trim();
    }
    var msg = 'HTTP ' + status + (providerMessage ? ' — ' + providerMessage : '');
    if (status === 401) msg = 'The provider rejected the API key or session (401). Check the connection in Setup.';
    if (status === 403) msg = 'The provider denied this request (403).' + (providerMessage ? ' Provider detail: ' + providerMessage : '');
    if (status === 402) msg = 'The provider says the account balance or approved request budget is insufficient (402).' + (providerMessage ? ' Provider detail: ' + providerMessage : '');
    if (status === 404) msg = 'Model or endpoint not found (404).' + (providerMessage ? ' Provider detail: ' + providerMessage : '');
    if (status === 413) msg = 'The request is too large for this provider (413). Shorten the conversation or reduce the attached content.';
    if (status === 429) msg = 'The provider rate limit was reached (429).' + (providerMessage ? ' Provider detail: ' + providerMessage : '');
    if (status === 503 && host === 'generativelanguage.googleapis.com') {
      msg = 'Gemini is temporarily unavailable (503). Classic will retry and can switch to a lighter model.' +
        (providerMessage ? ' Google says: ' + providerMessage : '');
    } else if (status >= 500) {
      msg = 'The provider returned a server error (' + status + ').' +
        (providerMessage ? ' Provider detail: ' + providerMessage : '') + ' Try again shortly.';
    }
    var error = new Error(msg);
    error.code = 'http';
    error.status = status;
    error.providerMessage = providerMessage;
    error.providerStatus = providerStatus;
    if (retryAfterHeader) {
      var seconds = Number(retryAfterHeader);
      if (Number.isFinite(seconds) && seconds > 0) error.retryAfterMs = Math.min(30000, seconds * 1000);
      else {
        var date = Date.parse(retryAfterHeader);
        if (Number.isFinite(date)) error.retryAfterMs = Math.max(0, Math.min(30000, date - Date.now()));
      }
    }
    return error;
  }

  /* Read a server-sent event stream, including its final unterminated frame. */
  async function sse(url, init, onData, onStatus) {
    var res;
    var host = '';
    try { host = new URL(url).host; } catch (ignored) { }
    if (onStatus) onStatus('connecting', 'Connecting securely to ' + (host || 'the selected provider') + '…');
    try {
      res = await fetch(url, init);
    } catch (e) {
      var host = '';
      try { host = new URL(url).host; } catch (ignored) { }
      var offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      var err = new Error(offline
        ? 'You appear to be offline. Reconnect and try again.'
        : 'Could not reach ' + (host || 'the selected provider') +
          '. The browser or network may have blocked the request (for example, CORS or a provider outage).');
      err.code = 'net';
      err.host = host;
      err.offline = offline;
      err.cause = e;
      throw err;
    }
    if (!res.ok) {
      var body = '';
      try { body = await res.text(); } catch (e2) { }
      throw httpError(res.status, body, res.headers && res.headers.get ? res.headers.get('retry-after') : '', host);
    }
    if (!res.body || !res.body.getReader) throw new Error('This browser cannot read streaming responses.');
    if (onStatus) onStatus('receiving', 'Connection established with ' + (host || 'provider') + ' · waiting for the first response chunk…');

    var reader = res.body.getReader();
    var dec = new TextDecoder();
    var buf = '';

    function dispatch(frame) {
      var data = [];
      frame.split('\n').forEach(function (ln) {
        if (ln.slice(0, 5) === 'data:') data.push(ln.slice(5).replace(/^ /, ''));
      });
      if (data.length) onData(data.join('\n'));
    }

    try {
      for (;;) {
        var r = await reader.read();
        if (r.done) break;
        buf += dec.decode(r.value, { stream: true }).replace(/\r\n?/g, '\n');
        var idx;
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          dispatch(buf.slice(0, idx));
          buf = buf.slice(idx + 2);
        }
      }
      buf += dec.decode();
      if (buf.trim()) dispatch(buf);
    } finally {
      try { reader.releaseLock(); } catch (ignored) { }
    }
  }

  /* ---------- neutral -> anthropic messages ---------- */
  function toAnthropic(turns) {
    var out = [];
    turns.forEach(function (t) {
      if (t.role === 'user') {
        var parts = [];
        if (t.images && t.images.length) {
          t.images.forEach(function (src) {
            var d = C.dataUrlParts(src);
            if (d) parts.push({ type: 'image', source: { type: 'base64', media_type: d.media_type, data: d.data } });
          });
        }
        if (t.text) parts.push({ type: 'text', text: t.text });
        if (!parts.length) return;
        push('user', parts);
      } else if (t.role === 'assistant') {
        var cp = [];
        if (t.text) cp.push({ type: 'text', text: t.text });
        (t.calls || []).forEach(function (c) {
          cp.push({ type: 'tool_use', id: c.id, name: c.name, input: c.input || {} });
        });
        if (!cp.length) return;
        push('assistant', cp);
      } else if (t.role === 'tool') {
        var tp = (t.results || []).map(function (r) {
          return {
            type: 'tool_result',
            tool_use_id: r.id,
            content: String(r.content || '').slice(0, 60000),
            is_error: !!r.isError
          };
        });
        if (!tp.length) return;
        push('user', tp);
      }
    });
    return out;

    function push(role, content) {
      var last = out[out.length - 1];
      if (last && last.role === role) last.content = last.content.concat(content);
      else out.push({ role: role, content: content });
    }
  }

  /* ---------- neutral -> openai messages ---------- */
  function toOpenAI(turns, system) {
    var out = [{ role: 'system', content: system }];
    turns.forEach(function (t) {
      if (t.role === 'user') {
        if (t.images && t.images.length) {
          var parts = [];
          if (t.text) parts.push({ type: 'text', text: t.text });
          t.images.forEach(function (src) {
            parts.push({ type: 'image_url', image_url: { url: src } });
          });
          out.push({ role: 'user', content: parts });
        } else if (t.text) {
          out.push({ role: 'user', content: t.text });
        }
      } else if (t.role === 'assistant') {
        var msg = { role: 'assistant', content: t.text || '' };
        if (t.calls && t.calls.length) {
          msg.tool_calls = t.calls.map(function (c) {
            return {
              id: c.id,
              type: 'function',
              function: { name: c.name, arguments: JSON.stringify(c.input || {}) }
            };
          });
          if (!t.text) msg.content = null;
        }
        if (msg.content || msg.tool_calls) out.push(msg);
      } else if (t.role === 'tool') {
        (t.results || []).forEach(function (r) {
          out.push({
            role: 'tool',
            tool_call_id: r.id,
            content: String(r.content || '').slice(0, 60000)
          });
        });
      }
    });
    return out;
  }

  function cleanBase(base) {
    return String(base || '').trim().replace(/\/+$/, '');
  }

  /* ---------- Anthropic ---------- */
  async function runAnthropic(o) {
    var cfg = o.cfg || C.state.cfg;
    var base = cleanBase(cfg.base) || C.PROVIDERS.anthropic.base;
    var body = {
      model: cfg.model,
      max_tokens: Math.max(1024, Math.min(cfg.maxTokens || 16000, 32000)),
      system: o.system,
      messages: toAnthropic(o.turns),
      stream: true
    };
    if (o.tools && o.tools.length) {
      body.tools = o.tools.map(function (t) {
        return { name: t.name, description: t.desc, input_schema: t.schema };
      });
    }

    var text = '';
    var blocks = [];
    var usage = { input: 0, output: 0 };

    var onData = function (payload) {
      if (payload === '[DONE]') return;
      var ev;
      try { ev = JSON.parse(payload); } catch (e) { return; }
      if (ev.type === 'error') {
        throw new Error(ev.error && ev.error.message ? ev.error.message : 'The model returned an error.');
      }
      if (ev.type === 'message_start' && ev.message && ev.message.usage) {
        usage.input = Number(ev.message.usage.input_tokens) || 0;
        usage.output = Number(ev.message.usage.output_tokens) || 0;
      }
      if (ev.type === 'content_block_start') {
        var cb = ev.content_block || {};
        if (cb.type === 'tool_use') {
          blocks[ev.index] = { type: 'tool_use', id: cb.id, name: cb.name, json: '' };
        } else {
          blocks[ev.index] = { type: 'text', text: '' };
        }
      } else if (ev.type === 'content_block_delta') {
        var d = ev.delta || {};
        if (d.type === 'text_delta') {
          text += d.text;
          blocks[ev.index] = { type: 'text', text: (blocks[ev.index] ? blocks[ev.index].text : '') + d.text };
          if (o.onText) o.onText(text);
        } else if (d.type === 'input_json_delta') {
          if (blocks[ev.index]) blocks[ev.index].json += d.partial_json || '';
        }
      } else if (ev.type === 'message_delta') {
        if (ev.delta && ev.delta.stop_reason) o.stopReason = ev.delta.stop_reason;
        if (ev.usage) {
          if (ev.usage.input_tokens) usage.input = Number(ev.usage.input_tokens) || usage.input;
          if (ev.usage.output_tokens) usage.output = Number(ev.usage.output_tokens) || usage.output;
        }
      }
    };

    await sse(base + '/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': C.keyFor(cfg),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify(body),
      signal: o.signal
    }, onData, o.onStatus);

    var calls = [];
    blocks.forEach(function (b) {
      if (!b || b.type !== 'tool_use') return;
      var input = {};
      try { input = b.json ? JSON.parse(b.json) : {}; } catch (e) { input = { _raw: b.json }; }
      calls.push({ id: b.id, name: b.name, input: input });
    });
    return { text: text, calls: calls, usage: usage };
  }


  /* ---------- Google Gemini Developer API (native streaming) ----------
     Use Google's native endpoint rather than the OpenAI-compatibility shim.
     This keeps Gemini API-key auth and function-call round-trips native. */
  function cloneGoogleParts(parts) {
    return (parts || []).map(function (part) {
      try { return JSON.parse(JSON.stringify(part)); }
      catch (e) { return part; }
    });
  }

  function toGoogle(turns) {
    var out = [];
    // Older saved Classic chats did not keep Gemini signatures. Never replay
    // those unsigned functionCall parts: convert their call/results to text so
    // the rest of the conversation remains useful without triggering a 400.
    var legacyCalls = Object.create(null);
    turns.forEach(function (t) {
      if (t.role === 'user') {
        var parts = [];
        if (t.text) parts.push({ text: t.text });
        (t.images || []).forEach(function (src) {
          var d = C.dataUrlParts(src);
          if (d) parts.push({ inlineData: { mimeType: d.media_type, data: d.data } });
        });
        if (parts.length) out.push({ role: 'user', parts: parts });
      } else if (t.role === 'assistant') {
        // The native response parts are the source of truth. This preserves
        // thoughtSignature metadata on functionCall parts and any other part.
        if (Array.isArray(t.googleParts) && t.googleParts.length) {
          out.push({ role: 'model', parts: cloneGoogleParts(t.googleParts) });
          return;
        }
        var parts = [];
        if (t.text) parts.push({ text: t.text });
        (t.calls || []).forEach(function (c) {
          var signature = c.thoughtSignature || c.thought_signature;
          if (typeof signature === 'string' && signature) {
            var callPart = { functionCall: { name: c.name, args: c.input || {} } };
            callPart.thoughtSignature = signature;
            parts.push(callPart);
          } else {
            legacyCalls[String(c.id || '')] = true;
            parts.push({
              text: '[Earlier tool call whose Gemini signature was not saved: ' +
                String(c.name || 'unnamed tool') + '. Arguments: ' +
                JSON.stringify(c.input || {}) + ']'
            });
          }
        });
        if (parts.length) out.push({ role: 'model', parts: parts });
      } else if (t.role === 'tool') {
        var parts = [];
        (t.results || []).forEach(function (r) {
          if (legacyCalls[String(r.id || '')]) {
            delete legacyCalls[String(r.id || '')];
            parts.push({
              text: '[Result of earlier tool call ' + String(r.name || r.id || '') +
                ']: ' + String(r.content || '').slice(0, 60000) +
                (r.isError ? ' (tool reported an error)' : '')
            });
            return;
          }
          parts.push({
            functionResponse: {
              name: r.name || r.id,
              response: { content: String(r.content || ''), isError: !!r.isError }
            }
          });
        });
        if (parts.length) out.push({ role: 'user', parts: parts });
      }
    });
    return out;
  }

  /* Gemini function declarations use Google's SchemaType enum, not
     the lowercase JSON-Schema types used by Classic's tool registry. */
  function googleSchema(schema) {
    if (!schema || typeof schema !== 'object') return { type: 'OBJECT', properties: {} };
    var out = {};
    var allowed = ['description', 'enum', 'format', 'nullable', 'required',
      'minItems', 'maxItems', 'minLength', 'maxLength', 'minimum', 'maximum',
      'minProperties', 'maxProperties', 'propertyOrdering'];
    allowed.forEach(function (k) {
      if (schema[k] !== undefined) out[k] = schema[k];
    });
    var types = { object: 'OBJECT', string: 'STRING', number: 'NUMBER',
      integer: 'INTEGER', boolean: 'BOOLEAN', array: 'ARRAY' };
    var rawType = String(schema.type || 'object').toLowerCase();
    out.type = types[rawType] || String(schema.type || 'OBJECT').toUpperCase();
    if (schema.properties && typeof schema.properties === 'object') {
      out.properties = {};
      Object.keys(schema.properties).forEach(function (k) {
        out.properties[k] = googleSchema(schema.properties[k]);
      });
    }
    if (schema.items) out.items = googleSchema(schema.items);
    if (out.type === 'OBJECT' && !out.properties) out.properties = {};
    return out;
  }

  async function runGoogleOnce(o, modelOverride) {
    var cfg = C.state.cfg;
    var key = C.keyFor(cfg);
    if (!key) throw new Error('Add your Google Gemini API key in Setup.');
    var model = encodeURIComponent(modelOverride || cfg.model);
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':streamGenerateContent?alt=sse';
    var body = {
      systemInstruction: { parts: [{ text: String(o.system || '') }] },
      contents: toGoogle(o.turns),
      generationConfig: { maxOutputTokens: Math.max(1024, Math.min(cfg.maxTokens || 16000, 32768)) }
    };
    if (o.tools && o.tools.length) {
      body.tools = [{
        functionDeclarations: o.tools.map(function (t) {
          return { name: t.name, description: t.desc, parameters: googleSchema(t.schema) };
        })
      }];
      body.toolConfig = { functionCallingConfig: { mode: 'AUTO' } };
    }

    var text = '';
    var calls = [];
    var googleParts = [];
    var usage = null;
    var onData = function (payload) {
      if (payload === '[DONE]') return;
      var ev;
      try { ev = JSON.parse(payload); } catch (e) { return; }
      if (ev.error) throw new Error(ev.error.message || 'Google Gemini returned an error.');
      if (ev.usageMetadata) {
        usage = {
          input: Number(ev.usageMetadata.promptTokenCount) || 0,
          output: Number(ev.usageMetadata.candidatesTokenCount) || 0
        };
      }
      var parts = ev.candidates && ev.candidates[0] && ev.candidates[0].content && ev.candidates[0].content.parts || [];
      parts.forEach(function (part) {
        if (typeof part.text === 'string') {
          text += part.text;
          if (o.onText) o.onText(text);
        }

        // streamGenerateContent can split text into small deltas. Coalesce only
        // adjacent plain-text parts, while retaining signatures and all other
        // metadata exactly as returned by the Google API.
        if (part && typeof part === 'object') {
          var savedPart = JSON.parse(JSON.stringify(part));
          var previous = googleParts[googleParts.length - 1];
          var partMeta = Object.keys(savedPart).filter(function (key) { return key !== 'text'; });
          var previousMeta = previous && typeof previous === 'object'
            ? Object.keys(previous).filter(function (key) { return key !== 'text'; })
            : [];
          var signatureKeys = ['thoughtSignature', 'thought_signature'];
          var canMergeText = typeof savedPart.text === 'string' &&
            previous && typeof previous.text === 'string' &&
            partMeta.every(function (key) { return signatureKeys.indexOf(key) >= 0; }) &&
            previousMeta.every(function (key) { return signatureKeys.indexOf(key) >= 0; }) &&
            partMeta.every(function (key) {
              return !previous[key] || !savedPart[key] || previous[key] === savedPart[key];
            });
          if (canMergeText) {
            previous.text += savedPart.text;
            partMeta.forEach(function (key) { previous[key] = savedPart[key]; });
          } else {
            googleParts.push(savedPart);
          }
        }

        if (part.functionCall && part.functionCall.name) {
          var call = {
            id: 'google_' + calls.length + '_' + part.functionCall.name,
            name: part.functionCall.name,
            input: part.functionCall.args || {}
          };
          var signature = part.thoughtSignature || part.thought_signature;
          if (typeof signature === 'string' && signature) call.thoughtSignature = signature;
          calls.push(call);
        }
      });
    };

    await sse(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: o.signal
    }, onData, o.onStatus);
    return { text: text, calls: calls, googleParts: googleParts, usage: usage };
  }

  function waitForRetry(ms, signal) {
    return new Promise(function (resolve, reject) {
      if (signal && signal.aborted) {
        var stopped = new Error('Request stopped.');
        stopped.name = 'AbortError';
        reject(stopped);
        return;
      }
      var timer = setTimeout(finish, ms);
      function finish() {
        if (signal) signal.removeEventListener('abort', abort);
        resolve();
      }
      function abort() {
        clearTimeout(timer);
        var stopped = new Error('Request stopped.');
        stopped.name = 'AbortError';
        reject(stopped);
      }
      if (signal) signal.addEventListener('abort', abort, { once: true });
    });
  }

  async function runGoogle(o) {
    var selected = C.state.cfg.model;
    var fallback = 'gemini-3.5-flash-lite';
    var delays = [900, 1800];
    var lastError = null;
    for (var i = 0; i <= delays.length; i++) {
      try {
        return await runGoogleOnce(o, selected);
      } catch (error) {
        lastError = error;
        if (!error || error.status !== 503 || i === delays.length) break;
        var delay = Math.max(delays[i], error.retryAfterMs || 0);
        if (o.onStatus) o.onStatus('retrying', 'Google is temporarily overloaded. Retrying in ' + Math.ceil(delay / 1000) + ' seconds…');
        await waitForRetry(delay, o.signal);
      }
    }
    if (selected !== fallback) {
      if (o.onStatus) o.onStatus('retrying', 'The selected Gemini model is still busy. Trying Gemini 3.5 Flash-Lite instead…');
      try {
        return await runGoogleOnce(o, fallback);
      } catch (fallbackError) {
        if (fallbackError && fallbackError.status === 503) {
          fallbackError.message = 'Gemini is still overloaded after retries and the automatic Flash-Lite fallback. ' +
            (fallbackError.providerMessage || fallbackError.message);
        }
        throw fallbackError;
      }
    }
    throw lastError || new Error('Google Gemini could not complete this request.');
  }

  /* ---------- OpenAI-compatible ---------- */
  async function runOpenAI(o) {
    var cfg = o.cfg || C.state.cfg;
    var base = cleanBase(cfg.base) || (C.PROVIDERS[cfg.provider] || {}).base;
    if (!base) throw new Error('Add a base URL for this provider in Setup.');

    var keyless = !!(C.PROVIDERS[cfg.provider] || {}).keyless;
    var system = o.system;
    var turns = o.turns;
    if (keyless) {
      // the free no-key endpoint caps one request at 16,000 characters
      system = String(system || '').slice(0, 2000);
      turns = C.trimForBudget(turns, system, 14000);
    }

    var body = {
      model: cfg.model,
      messages: toOpenAI(turns, system),
      stream: true
    };
    // Ask for the real token counts on the final chunk. Not every compatible
    // endpoint supports this field, so it is limited to the known providers.
    if (['openai', 'deepseek', 'groq', 'openrouter'].indexOf(cfg.provider) >= 0) {
      body.stream_options = { include_usage: true };
    }
    if (o.tools && o.tools.length && !keyless) {
      body.tools = o.tools.map(function (t) {
        return { type: 'function', function: { name: t.name, description: t.desc, parameters: t.schema } };
      });
      body.tool_choice = 'auto';
    }

    var text = '';
    var acc = {};
    var usage = null;

    var onData = function (payload) {
      if (payload === '[DONE]') return;
      var ev;
      try { ev = JSON.parse(payload); } catch (e) { return; }
      if (ev.error) throw new Error(ev.error.message || 'The model returned an error.');
      if (ev.usage) {
        usage = { input: Number(ev.usage.prompt_tokens) || 0, output: Number(ev.usage.completion_tokens) || 0 };
      }
      var ch = ev.choices && ev.choices[0];
      if (!ch) return;
      var d = ch.delta || {};
      if (d.content) {
        text += d.content;
        if (o.onText) o.onText(text);
      }
      if (d.tool_calls) {
        d.tool_calls.forEach(function (tc) {
          var i = typeof tc.index === 'number' ? tc.index : 0;
          if (!acc[i]) acc[i] = { id: '', name: '', args: '' };
          if (tc.id) acc[i].id = tc.id;
          if (tc.function) {
            if (tc.function.name) acc[i].name += tc.function.name;
            if (tc.function.arguments) acc[i].args += tc.function.arguments;
          }
        });
      }
    };

    var headers = { 'content-type': 'application/json' };
    var apiKey = C.keyFor(cfg);
    if (apiKey) headers.authorization = 'Bearer ' + apiKey;

    function attempt(withTools) {
      var b = JSON.parse(JSON.stringify(body));
      if (!withTools) { delete b.tools; delete b.tool_choice; }
      var mi = C.modelInfo(cfg);
      if (mi && mi.noToolChoice) delete b.tool_choice;
      text = '';
      acc = {};
      return sse(base + '/chat/completions', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(b),
        signal: o.signal
      }, onData, o.onStatus);
    }

    try {
      await attempt(true);
    } catch (e) {
      // Some OpenAI-compatible endpoints reject tool calling; retry once without tools.
      if (e && e.status === 400 && body.tools) {
        if (o.onStatus) o.onStatus('retrying', 'This model declined tool calling · retrying as a regular chat request…');
        await attempt(false);
        o.noTools = true;
      } else {
        if (cfg.provider === 'instant' && e && e.status === 401 && C.Pollinations) {
          C.Pollinations.disconnect();
          e.message = 'Your Pollinations connection expired or was revoked. Reconnect it in Setup.';
        }
        throw e;
      }
    }

    var calls = [];
    Object.keys(acc).forEach(function (k) {
      var a = acc[k];
      if (!a.name) return;
      var input = {};
      try { input = a.args ? JSON.parse(a.args) : {}; } catch (e) { input = { _raw: a.args }; }
      calls.push({ id: a.id || ('call_' + k), name: a.name, input: input });
    });
    return { text: text, calls: calls, usage: usage };
  }

  /* Pollinations Pay: OAuth + PKCE. The short-lived user key stays in sessionStorage,
     never in localStorage, exported backups, the URL, or logs. */
  C.Pollinations = (function () {
    var TOKEN = 'classic2_pollinations_token';
    var EXPIRY = 'classic2_pollinations_expiry';
    var VERIFIER = 'classic2_pollinations_verifier';
    var STATE = 'classic2_pollinations_state';
    var REDIRECT = 'classic2_pollinations_redirect';

    function b64url(bytes) {
      var binary = '';
      for (var i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      return btoa(binary).split('+').join('-').split('/').join('_').replace(/=+$/g, '');
    }

    function randomToken(size) {
      var bytes = new Uint8Array(size);
      crypto.getRandomValues(bytes);
      return b64url(bytes);
    }

    function connected() {
      try {
        var exp = Number(sessionStorage.getItem(EXPIRY) || 0);
        if (exp && Date.now() >= exp) { disconnect(); return false; }
        return !!sessionStorage.getItem(TOKEN);
      } catch (e) { return false; }
    }

    function disconnect() {
      try {
        sessionStorage.removeItem(TOKEN);
        sessionStorage.removeItem(EXPIRY);
      } catch (e) { }
    }

    async function authorize() {
      if (!window.isSecureContext || !window.crypto || !crypto.subtle || !window.sessionStorage) {
        throw new Error('Pollinations sign-in requires HTTPS and a browser with secure PKCE support. Open Classic from its HTTPS site.');
      }
      var appKey = String(C.state.cfg.pollinationsAppKey || '').trim();
      if (!/^pk_[A-Za-z0-9_-]+$/.test(appKey)) {
        throw new Error('Add your Pollinations public App Key (pk_…) in Setup before connecting. The app key identifies Classic; the consent screen still asks the account owner to approve access.');
      }
      var verifier = randomToken(48);
      var state = randomToken(24);
      var digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
      var challenge = b64url(new Uint8Array(digest));
      var redirectUri = location.origin + location.pathname;
      try {
        sessionStorage.setItem(VERIFIER, verifier);
        sessionStorage.setItem(STATE, state);
        sessionStorage.setItem(REDIRECT, redirectUri);
      } catch (e) {
        throw new Error('This browser blocked session storage. Allow it for Classic, then try again.');
      }
      var params = new URLSearchParams({
        response_type: 'code',
        client_id: appKey,
        redirect_uri: redirectUri,
        scope: 'usage',
        state: state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        models: 'text',
        expiry: '7'
      });
      // The provider asks the user to review and choose its spending limit on the consent screen.
      location.assign('https://enter.pollinations.ai/authorize?' + params.toString());
    }

    async function handleRedirect() {
      var params = new URLSearchParams(location.search || '');
      var code = params.get('code');
      var authError = params.get('error');
      if (!code && !authError) return false;

      var verifier = '';
      var expectedState = '';
      var redirectUri = '';
      try {
        verifier = sessionStorage.getItem(VERIFIER) || '';
        expectedState = sessionStorage.getItem(STATE) || '';
        redirectUri = sessionStorage.getItem(REDIRECT) || (location.origin + location.pathname);
        sessionStorage.removeItem(VERIFIER);
        sessionStorage.removeItem(STATE);
        sessionStorage.removeItem(REDIRECT);
      } catch (e) { }
      function cleanUrl() {
        try { history.replaceState(null, document.title, location.pathname + (location.hash || '')); } catch (e) { }
      }

      if (authError) {
        cleanUrl();
        C.toast(authError === 'access_denied' ? 'Pollinations connection was canceled.' : 'Pollinations sign-in did not complete.');
        return false;
      }
      if (!code || !verifier || !expectedState || params.get('state') !== expectedState) {
        cleanUrl();
        C.toast('Pollinations sign-in could not be verified. Please connect again.');
        return false;
      }

      try {
        var response = await fetch('https://enter.pollinations.ai/api/oauth/token', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            grant_type: 'authorization_code',
            client_id: String(C.state.cfg.pollinationsAppKey || '').trim(),
            code: code,
            redirect_uri: redirectUri,
            code_verifier: verifier
          })
        });
        var result = await response.json();
        if (!response.ok || !result || !result.access_token) {
          throw new Error((result && (result.error_description || result.error)) || ('HTTP ' + response.status));
        }
        sessionStorage.setItem(TOKEN, result.access_token);
        if (result.expires_in) sessionStorage.setItem(EXPIRY, String(Date.now() + Number(result.expires_in) * 1000));
        C.state.cfg.provider = 'instant';
        if (!C.state.cfg.model || C.state.cfg.model === 'openai-fast') C.state.cfg.model = 'openai/gpt-5.4-nano';
        C.state.seen = true;
        C.persist();
        cleanUrl();
        C.toast('Pollinations connected in this tab.');
        return true;
      } catch (e) {
        disconnect();
        cleanUrl();
        C.toast('Could not finish Pollinations sign-in: ' + (e.message || 'try again'));
        return false;
      }
    }

    return { connected: connected, disconnect: disconnect, authorize: authorize, handleRedirect: handleRedirect };
  })();

  /* ---------- On this device ---------- */
  async function runLocal(o) {
    if (!C.Local) throw new Error('The local model is not loaded. Reopen Classic and try again.');
    return C.Local.generate({
      system: o.system,
      turns: o.turns,
      signal: o.signal,
      onText: o.onText,
      onStatus: o.onStatus
    });
  }

  C.Providers = {
    run: function (o) {
      var p = (o.cfg || C.state.cfg).provider;
      if (p === 'instant' && !C.Pollinations.connected()) {
        return Promise.reject(new Error('Connect Pollinations in Setup before sending a request. Review its spending limit before approving access.'));
      }
      if (p === 'local') return runLocal(o);
      return p === 'anthropic' ? runAnthropic(o) : (p === 'google' ? runGoogle(o) : runOpenAI(o));
    }
  };
})(window.C);
