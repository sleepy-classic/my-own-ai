/* ============================================================
   classic / tools — built-in plugins + remote MCP connectors
   ============================================================ */
(function (C) {
  'use strict';

  var T = C.Tools = { builtins: [] };

  var SPECIALISTS = {
    design: 'You are a senior product designer with taste. Reply with a concrete, implementable design spec: layout and section order, spacing scale, colour tokens as hex values, type scale, component states, and the real copy. No preamble, no praise.',
    code: 'You are a senior engineer. Reply with complete, working code for exactly what was asked. Put each file in its own fenced block, with its file path on the line directly above the block. No placeholders, no pseudo-code.',
    review: 'You are a strict code and product reviewer. List concrete bugs, missing states, accessibility and mobile problems, and security risks. For each, give the exact fix. No praise and no summary of what is fine.'
  };

  function ok(content) { return { content: content, isError: false }; }
  function bad(content) { return { content: content, isError: true }; }
  function cut(s, n) {
    s = String(s == null ? '' : s);
    return s.length > n ? s.slice(0, n) + '\n\n…[truncated ' + (s.length - n) + ' chars]' : s;
  }
  function safePath(p) {
    var s = String(p || '').trim().replace(/^\/+/, '').replace(/\\/g, '/');
    if (!s || s.indexOf('..') >= 0) return '';
    return s.replace(/[^A-Za-z0-9._\-\/ ]+/g, '-').slice(0, 120);
  }

  /* ---------------- built-ins ---------------- */
  T.builtins = [
    {
      name: 'run_workspace_tests',
      icon: 'check',
      label: 'Test workspace',
      desc: 'Check the current build for JavaScript syntax errors, missing local HTML assets and unbalanced CSS braces. This is a static validation pass; it does not execute the app.',
      schema: { type: 'object', properties: {} },
      run: function () {
        var result = C.Workspace.test();
        if (result.ok) return ok('Workspace checks passed. Checked ' + result.checked + ' JavaScript/CSS files and local asset references.');
        return bad('Workspace checks found issues:\n- ' + result.issues.join('\n- '));
      }
    },
    {
      name: 'inspect_preview_runtime',
      icon: 'activity',
      label: 'Inspect preview runtime',
      desc: 'Read JavaScript runtime errors and unhandled promise rejections reported by the live workspace preview.',
      schema: { type: 'object', properties: {} },
      run: async function () {
        await new Promise(function (resolve) { setTimeout(resolve, 350); });
        var report = C.Studio && C.Studio.runtimeReport ? C.Studio.runtimeReport() : '';
        if (!report) return ok('No runtime errors have been reported by the current preview. This is not a full end-to-end test.');
        return bad('Preview runtime errors to repair:\n' + report);
      }
    },
    {
      name: 'write_file',
      icon: 'file',
      label: 'Write files',
      desc: 'Create or overwrite a file in the user\'s workspace. Use it for every file you build: HTML, CSS, JS, Python, JSON, README, .env.example.',
      schema: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path, e.g. index.html or src/game.js' },
          content: { type: 'string', description: 'The complete file content.' }
        },
        required: ['path', 'content']
      },
      run: function (a) {
        var p = safePath(a.path);
        if (!p) return bad('Invalid path.');
        C.Workspace.write(p, String(a.content == null ? '' : a.content));
        return ok('Wrote ' + p + ' (' + C.state.files[p].length + ' bytes). Workspace now holds: ' +
          Object.keys(C.state.files).join(', '));
      }
    },
    {
      name: 'read_file',
      icon: 'file',
      label: 'Read files',
      desc: 'Read a file back from the workspace.',
      schema: {
        type: 'object',
        properties: { path: { type: 'string' } },
        required: ['path']
      },
      run: function (a) {
        var p = safePath(a.path);
        var f = C.state.files[p];
        if (f == null) return bad('No file at ' + p + '. Files: ' + Object.keys(C.state.files).join(', '));
        return ok(cut(f, 40000));
      }
    },
    {
      name: 'list_files',
      icon: 'grid',
      label: 'List workspace',
      desc: 'List the files in the workspace with their sizes.',
      schema: { type: 'object', properties: {} },
      run: function () {
        var keys = Object.keys(C.state.files);
        if (!keys.length) return ok('The workspace is empty.');
        return ok(keys.map(function (k) {
          return k + ' — ' + C.state.files[k].length + ' bytes';
        }).join('\n'));
      }
    },
    {
      name: 'delete_file',
      icon: 'trash',
      label: 'Delete files',
      desc: 'Delete a file from the workspace.',
      schema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
      run: function (a) {
        var p = safePath(a.path);
        if (!C.state.files[p]) return bad('No file at ' + p);
        C.Workspace.remove(p);
        return ok('Deleted ' + p);
      }
    },
    {
      name: 'fetch_url',
      icon: 'globe',
      label: 'Read the web',
      desc: 'Fetch a web page or API and return it as readable text. Use it for docs, references and anything the user links.',
      schema: {
        type: 'object',
        properties: { url: { type: 'string', description: 'Full https URL' } },
        required: ['url']
      },
      run: async function (a) {
        var url = String(a.url || '').trim();
        if (!/^https?:\/\//i.test(url)) return bad('Only http(s) URLs.');
        try {
          var r = await fetch('https://r.jina.ai/' + url, { headers: { accept: 'text/plain' } });
          if (!r.ok) return bad('Could not read that page (' + r.status + ').');
          return ok(cut(await r.text(), 24000));
        } catch (e) {
          return bad('Could not read ' + url + ': ' + e.message);
        }
      }
    },
    {
      name: 'web_search',
      icon: 'search',
      label: 'Web search',
      desc: 'Search the web for current information. Returns titles, links and snippets.',
      schema: {
        type: 'object',
        properties: { query: { type: 'string' } },
        required: ['query']
      },
      run: async function (a) {
        var q = String(a.query || '').trim();
        if (!q) return bad('Empty query.');
        var sk = C.state.search || {};
        try {
          if (sk.provider === 'firecrawl') {
            var firecrawlHeaders = { 'Content-Type': 'application/json' };
            if (sk.key) firecrawlHeaders.Authorization = 'Bearer ' + sk.key;
            var fc = await fetch('https://api.firecrawl.dev/v2/search', {
              method: 'POST',
              headers: firecrawlHeaders,
              body: JSON.stringify({ query: q, limit: 6, sources: [{ type: 'web' }] })
            });
            var fcData = await fc.json().catch(function () { return {}; });
            if (!fc.ok || fcData.success === false) return bad('Firecrawl Search returned HTTP ' + fc.status + ': ' + (fcData.error || fcData.message || 'Request failed. If you are using keyless access, check its allowance; otherwise verify the API key and account limits.'));
            var fcRows = fcData.data && fcData.data.web || [];
            return ok(fcRows.map(function (row) {
              return '### ' + (row.title || 'Untitled result') + '\\n' + (row.url || '') + '\\n' + (row.description || '');
            }).join('\\n\\n') || 'Firecrawl returned no web results.');
          }
          if (sk.provider === 'tavily' && sk.key) {
            var tr = await fetch('https://api.tavily.com/search', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ api_key: sk.key, query: q, max_results: 6, search_depth: 'basic' })
            });
            if (!tr.ok) return bad('Tavily said ' + tr.status + '.');
            var tj = await tr.json();
            return ok((tj.results || []).map(function (r) {
              return '### ' + r.title + '\n' + r.url + '\n' + (r.content || '').slice(0, 500);
            }).join('\n\n') || 'No results.');
          }
          if (sk.provider === 'brave' && sk.key) {
            var br = await fetch('https://api.search.brave.com/res/v1/web/search?q=' + encodeURIComponent(q) + '&count=6', {
              headers: { accept: 'application/json', 'x-subscription-token': sk.key }
            });
            if (!br.ok) return bad('Brave said ' + br.status + '.');
            var bj = await br.json();
            return ok(((bj.web && bj.web.results) || []).map(function (r) {
              return '### ' + r.title + '\n' + r.url + '\n' + (r.description || '');
            }).join('\n\n') || 'No results.');
          }
          // free fallback: wikipedia index
          var u = 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*' +
            '&generator=search&gsrlimit=6&prop=extracts&exintro=1&explaintext=1&gsrsearch=' +
            encodeURIComponent(q);
          var r = await fetch(u);
          if (!r.ok) return bad('Search failed (' + r.status + ').');
          var j = await r.json();
          var pages = (j.query && j.query.pages) ? Object.keys(j.query.pages).map(function (k) { return j.query.pages[k]; }) : [];
          if (!pages.length) return bad('No results. Add a Tavily or Brave key in Setup for full-web search.');
          return ok(pages.map(function (p) {
            return '### ' + p.title + '\nhttps://en.wikipedia.org/wiki/' + encodeURIComponent(p.title.replace(/ /g, '_')) +
              '\n' + (p.extract || '').slice(0, 600);
          }).join('\n\n'));
        } catch (e) {
          return bad('Search failed: ' + e.message);
        }
      }
    },
    {
      name: 'generate_image',
      icon: 'image',
      label: 'Image generation',
      desc: 'Generate a picture from a text prompt and get back a URL you can put straight into HTML or markdown.',
      schema: {
        type: 'object',
        properties: {
          prompt: { type: 'string' },
          style: { type: 'string', description: 'optional look, e.g. neon cyberpunk, clean product shot' }
        },
        required: ['prompt']
      },
      run: function (a) {
        var p = String(a.prompt || '').trim();
        if (!p) return bad('Empty prompt.');
        var full = p + (a.style ? ', ' + a.style : '') + ', high detail';
        var url = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(full) +
          '?width=1024&height=1024&nologo=true&seed=' + Math.floor(Math.random() * 1e6);
        return ok('Image URL (hot-linked, generated on demand — it may take a few seconds to appear):\n' + url +
          '\n\nUse it directly: <img src="' + url + '" alt="' + p.replace(/"/g, '') + '">');
      }
    },
    {
      name: 'scaffold',
      icon: 'box',
      label: 'Project scaffolds',
      desc: 'Start a new project in the workspace with a working skeleton: a website, a browser game, or a Discord bot.',
      schema: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['website', 'game', 'discordbot'] },
          name: { type: 'string' }
        },
        required: ['kind']
      },
      run: function (a) {
        var r = C.Workspace.scaffold(a.kind, a.name);
        return r.error ? bad(r.error) : ok(r.message);
      }
    },
    {
      name: 'discover_free_models',
      icon: 'grid',
      label: 'Discover free models',
      desc: 'Fetch the live OpenRouter text-chat catalog using the saved OpenRouter API key, find each currently available :free model, and add the models to Classic model picker.',
      schema: { type: 'object', properties: {} },
      run: async function () {
        try {
          var savedKey = C.keyFor({ provider: 'openrouter', keys: C.state.cfg.keys || {} });
          if (!savedKey) return bad('Connect your own OpenRouter API key in Settings first. The model catalog and model requests are provider services; Classic does not supply a shared key.');
          var res = await fetch('https://openrouter.ai/api/v1/models?output_modalities=text', {
            headers: { accept: 'application/json', authorization: 'Bearer ' + savedKey },
            cache: 'no-store'
          });
          if (!res.ok) return bad('OpenRouter model catalog returned HTTP ' + res.status + '.');
          var json = await res.json();
          var all = Array.isArray(json.data) ? json.data : [];
          var free = all.filter(function (m) {
            var id = String(m && m.id || '');
            var price = m && m.pricing || {};
            var zero = Number(price.prompt) === 0 && Number(price.completion) === 0;
            var textOutput = !m.architecture || !Array.isArray(m.architecture.output_modalities) ||
              m.architecture.output_modalities.indexOf('text') >= 0;
            var chat = !Array.isArray(m.endpoints) || m.endpoints.indexOf('/api/v1/chat/completions') >= 0;
            return id.endsWith(':free') && zero && textOutput && chat;
          });
          var unique = {};
          free.forEach(function (m) { unique[m.id] = m; });
          var models = Object.keys(unique).sort().map(function (id) { return unique[id]; });
          if (!models.length) return bad('The live catalog returned no free text chat models. Try again later.');
          C.state.cfg.lists = C.state.cfg.lists || {};
          C.state.cfg.modelDetails = C.state.cfg.modelDetails || {};
          C.state.cfg.lists.openrouter = models.map(function (m) { return m.id; });
          C.state.cfg.modelDetails.openrouter = {};
          models.forEach(function (m) {
            var supportsTools = Array.isArray(m.supported_parameters) && m.supported_parameters.indexOf('tools') >= 0;
            var context = Number(m.context_length) || 0;
            C.state.cfg.modelDetails.openrouter[m.id] = {
              name: String(m.name || m.id).slice(0, 100),
              note: 'free · ' + (context ? Math.round(context / 1000) + 'K context · ' : '') +
                (supportsTools ? 'tool calling supported' : 'tool support not listed'),
              contextLength: context,
              tools: supportsTools,
              free: true
            };
          });
          C.state.cfg.freeModelsUpdatedAt = Date.now();
          C.persist();
          if (C.onModelsChanged) C.onModelsChanged();
          var toolCount = models.filter(function (m) {
            return Array.isArray(m.supported_parameters) && m.supported_parameters.indexOf('tools') >= 0;
          }).length;
          var lines = models.slice(0, 100).map(function (m) {
            var supportsTools = Array.isArray(m.supported_parameters) && m.supported_parameters.indexOf('tools') >= 0;
            return '- ' + (m.name || m.id) + ' — ' + m.id + (supportsTools ? ' · tools' : ' · no documented tool support');
          });
          return ok('Added ' + models.length + ' live free OpenRouter text-chat models to Classic\'s model picker (' +
            toolCount + ' advertise tool calling). Refreshed: ' + new Date(C.state.cfg.freeModelsUpdatedAt).toISOString() +
            '. A user-owned OpenRouter API key is required to send requests. Free endpoints have provider availability and rate limits; :free models are not guaranteed uptime.\n\n' +
            lines.join('\n') + (models.length > 100 ? '\n…' + (models.length - 100) + ' more are available in the picker.' : ''));
        } catch (e) {
          return bad('Could not refresh the OpenRouter catalog: ' + (e.message || 'network error') +
            '. The catalog is public, but this browser may be blocking the request.');
        }
      }
    },
    {
      name: 'inspect_public_api',
      icon: 'globe',
      label: 'Inspect public API',
      desc: 'Make a read-only HTTPS GET request to a public API endpoint and return its status, content type and a bounded response sample. No credentials or write methods are accepted.',
      schema: {
        type: 'object',
        properties: { url: { type: 'string', description: 'Public HTTPS API endpoint' } },
        required: ['url']
      },
      run: async function (a) {
        var raw = String(a.url || '').trim();
        var parsed;
        try { parsed = new URL(raw); } catch (e) { return bad('Enter a valid public HTTPS URL.'); }
        var sensitiveQuery = false;
        parsed.searchParams.forEach(function (value, key) {
          if (/(key|token|secret|auth|password)/i.test(key)) sensitiveQuery = true;
        });
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password || sensitiveQuery ||
            /^(localhost|.*\.local|.*\.localhost)$/i.test(parsed.hostname) ||
            /^(127\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.|169\.254\.)/.test(parsed.hostname) ||
            parsed.hostname === '::1' || parsed.hostname === '[::1]' ||
            /^\d{1,3}(\.\d{1,3}){3}$/.test(parsed.hostname) || parsed.hostname.indexOf(':') >= 0) {
          return bad('Only public HTTPS endpoints are allowed. Private/local hosts, embedded credentials and secret query parameters are blocked.');
        }
        try {
          var res = await fetch(parsed.href, {
            method: 'GET',
            headers: { accept: 'application/json, text/plain, */*' },
            cache: 'no-store',
            redirect: 'error'
          });
          var type = res.headers.get('content-type') || 'unknown';
          var body = await res.text();
          return ok('HTTP ' + res.status + ' ' + res.statusText + '\nContent-Type: ' + type +
            '\nEndpoint: ' + parsed.origin + parsed.pathname + '\n\n' + cut(body, 12000));
        } catch (e) {
          return bad('Public API request failed: ' + e.message +
            '. The API may block browser CORS requests; use its official docs and implement the call through an appropriate server-side backend if needed.');
        }
      }
    },
    {
      name: 'consult_specialist',
      icon: 'spark',
      label: 'Model team',
      desc: 'Ask a specialist model from the user\'s model team for one focused sub-task. Roles: design (layout, look, copy), code (writing or fixing code) or review (finding bugs, gaps and risks). It returns text only. You still write the files yourself with write_file.',
      schema: {
        type: 'object',
        properties: {
          role: { type: 'string', enum: ['design', 'code', 'review'] },
          task: { type: 'string', description: 'Everything the specialist needs: the goal, constraints, and any code or spec it must work from.' }
        },
        required: ['role', 'task']
      },
      run: async function (a) {
        var role = String(a.role || '');
        if (!SPECIALISTS[role]) return bad('Unknown role. Use design, code or review.');
        var task = String(a.task || '').trim();
        if (!task) return bad('Empty task.');
        var pick = ((C.state.cfg.team || {})[role]) || null;
        if (!pick || !pick.provider) return bad('No ' + role + ' specialist is set in Setup. Do this part yourself.');
        var main = C.state.cfg;
        var prov = C.PROVIDERS[pick.provider] || {};
        var keyFromSaved = C.keyFor({ provider: pick.provider, keys: main.keys || {}, key: '' });
        if (!prov.keyless && !prov.oauth && !keyFromSaved) {
          return bad('The ' + role + ' specialist (' + (prov.label || pick.provider) + ') has no key yet. Add one in Setup, or do this part yourself.');
        }
        var cfg = {
          provider: pick.provider,
          model: pick.model,
          keys: main.keys || {},
          key: '',
          base: pick.provider === main.provider ? main.base : '',
          pollinationsAppKey: main.pollinationsAppKey,
          maxTokens: main.maxTokens,
          temp: main.temp
        };
        try {
          var res = await C.Providers.run({
            cfg: cfg,
            system: SPECIALISTS[role] + '\n\n' + (C.Brain && C.Brain.sharedContext
              ? C.Brain.sharedContext({ includeTurns: true, includeWorkspace: true })
              : 'No saved shared context is available.'),
            turns: [{ role: 'user', text: 'Focused ' + role + ' task:\n' + task }],
            tools: []
          });
          var text = String(res.text || '').trim();
          if (!text) return bad('The ' + role + ' specialist returned no text.');
          return ok('[' + role + ' · ' + C.modelName(cfg) + ']\n\n' + cut(text, 30000));
        } catch (e) {
          return bad('The ' + role + ' specialist failed: ' + (e.message || 'error'));
        }
      }
    }
  ];
 
  var builtinMap = {};
  T.builtins.forEach(function (b) { builtinMap[b.name] = b; });

  /* ---------------- MCP client ---------------- */
  function serverById(id) {
    return C.state.mcp.filter(function (s) { return s.id === id; })[0];
  }

  async function rpc(server, method, params, notify) {
    var body = { jsonrpc: '2.0', method: method };
    if (!notify) body.id = ++server._rid;
    if (params !== undefined) body.params = params;

    var headers = {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream'
    };
    Object.keys(server.headers || {}).forEach(function (k) {
      if (server.headers[k]) headers[k] = server.headers[k];
    });
    if (server.sessionId) headers['mcp-session-id'] = server.sessionId;

    var res = await fetch(server.url, {
      method: 'POST', headers: headers, body: JSON.stringify(body)
    });
    var sid = res.headers.get('mcp-session-id');
    if (sid) server.sessionId = sid;

    if (notify) return null;
    if (!res.ok) {
      var t = '';
      try { t = await res.text(); } catch (e) { }
      throw new Error('Server said ' + res.status + (t ? ' — ' + t.slice(0, 160) : ''));
    }

    var ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.indexOf('text/event-stream') >= 0) {
      var raw = await res.text();
      var want = body.id;
      var found = null;
      raw.replace(/\r/g, '').split('\n\n').forEach(function (chunk) {
        var data = chunk.split('\n').filter(function (l) { return l.slice(0, 5) === 'data:'; })
          .map(function (l) { return l.slice(5).trim(); }).join('\n');
        if (!data) return;
        try {
          var j = JSON.parse(data);
          if (j && j.id === want) found = j;
        } catch (e) { }
      });
      if (!found) throw new Error('The server returned no matching response.');
      if (found.error) throw new Error(found.error.message || 'MCP error');
      return found.result;
    }

    var json = await res.json();
    if (json.error) throw new Error(json.error.message || 'MCP error');
    return json.result;
  }

  T.connect = async function (server) {
    server.status = 'connecting';
    try {
      var init = await rpc(server, 'initialize', {
        protocolVersion: '2025-06-18',
        capabilities: { tools: {} },
        clientInfo: { name: 'Classic', version: '2.0' }
      });
      rpc(server, 'notifications/initialized', undefined, true).catch(function () { });
      var list = await rpc(server, 'tools/list', {});
      var tools = (list && list.tools) || [];
      server.tools = tools.map(function (t) {
        var raw = t.name;
        var safe = ('mcp_' + C.slug(server.name || 'srv') + '_' + String(raw).replace(/[^A-Za-z0-9_]/g, '_')).slice(0, 64);
        return {
          name: safe,
          raw: raw,
          desc: (t.description || raw) + ' (from the ' + (server.name || 'MCP') + ' connector)',
          schema: t.inputSchema && t.inputSchema.type ? t.inputSchema : { type: 'object', properties: {} }
        };
      });
      server.status = 'on';
      server.info = (init && init.serverInfo) ? init.serverInfo : null;
      server.error = '';
    } catch (e) {
      server.status = 'error';
      server.error = /Failed to fetch|NetworkError|Load failed/i.test(e.message)
        ? 'The browser could not reach it — usually CORS. The server must allow requests from this page.'
        : e.message;
      server.tools = [];
      throw e;
    }
    C.persist();
    return server.tools.length;
  };

  T.mcpTools = function () {
    var out = [];
    C.state.mcp.forEach(function (s) {
      if (s.status !== 'on') return;
      (s.tools || []).forEach(function (t) {
        out.push({
          name: t.name,
          desc: t.desc,
          schema: t.schema,
          run: async function (args) {
            var r = await rpc(s, 'tools/call', { name: t.raw, arguments: args || {} });
            var parts = ((r && r.content) || []).map(function (c) {
              if (c.type === 'text') return c.text;
              if (c.type === 'image') return '[image: ' + (c.mimeType || 'image') + ']';
              return '[' + (c.type || 'part') + ']';
            });
            return { content: cut(parts.join('\n') || 'Done.', 30000), isError: !!(r && r.isError) };
          }
        });
      });
    });
    return out;
  };

  function githubTools() {
    if (!window.GH || !GH.on || typeof GH.tools !== 'function') return [];
    try {
      return GH.tools(function (note) { if (note) C.toast(note); }).map(function (tool) {
        return {
          name: tool.name,
          desc: tool.description,
          schema: tool.inputSchema || { type: 'object', properties: {} },
          run: async function (args) {
            try { return ok(cut(await tool.execute(args || {}), 30000)); }
            catch (error) { return bad('GitHub connector: ' + (error.message || 'request failed')); }
          }
        };
      });
    } catch (error) {
      return [];
    }
  }

  T.all = function () {
    return T.builtins.concat(T.mcpTools(), githubTools());
  };

  T.call = async function (name, input) {
    var b = builtinMap[name];
    if (b) return await b.run(input || {});
    var mcp = T.mcpTools().filter(function (t) { return t.name === name; })[0];
    if (mcp) {
      try { return await mcp.run(input || {}); }
      catch (e) { return bad('Connector error: ' + e.message); }
    }
    var gh = githubTools().filter(function (t) { return t.name === name; })[0];
    if (gh) return await gh.run(input || {});
    return bad('No tool called ' + name + '.');
  };

  T.count = function () {
    return T.builtins.length + T.mcpTools().length + githubTools().length;
  };
})(window.C);
