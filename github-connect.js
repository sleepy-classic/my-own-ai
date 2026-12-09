// github-connect.js: browser side of 'Sign in with GitHub'.
// Add <script src='github-connect.js'></script> before the main script. It defines window.GH.
//   GH.status()  -> checks if signed in (sets GH.user, GH.on)
//   GH.login()   -> sends the person to GitHub; GH.logout() -> disconnect
//   GH.repos()   -> repos the person shared with the app
//   GH.tools(note) -> AI tools [{name,description,inputSchema,execute}] for sample/tool-calling
// Every write is shown to the person first and needs a tap on Confirm.
(function () {
  const FN = 'https://lwxtgbleoysggleccprd.supabase.co/functions/v1/classic-github';
  const SKEY = 'classic-gh-session';
  // The GitHub session lives in the Supabase function. The browser keeps a
  // signed token, so the site works on plain GitHub Pages with no server.
  const sess = () => { try { return localStorage.getItem(SKEY) || ''; } catch (e) { return ''; } };
  const post = async (action, data) => {
    const token = sess();
    if (!token) { const e = new Error('not_connected'); e.status = 401; throw e; }
    const r = await fetch(FN + '/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-gh-session': token },
      body: JSON.stringify(Object.assign({ action }, data || {})),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 401) { try { localStorage.removeItem(SKEY); } catch (e2) {} }
      const e = new Error(j.error || 'GitHub error');
      e.status = r.status;
      throw e;
    }
    return j;
  };

  const GH = { user: null, on: false };

  GH.status = async () => {
    try { GH.user = await post('me'); GH.on = true; } catch (e) { GH.user = null; GH.on = false; }
    return GH.user;
  };
  GH.login = () => { location.href = FN + '/start'; };
  GH.logout = async () => {
    try { localStorage.removeItem(SKEY); } catch (e) {}
    GH.user = null; GH.on = false;
  };
  GH.repos = () => post('repos');
  // Reads used by the publishing screen. Nothing here writes to a repo.
  GH.tree = (repo, ref) => post('tree', { repo, ref });
  GH.file = (repo, path, ref) => post('file', { repo, path, ref });
  // The only write: a new ai/... branch plus a pull request with full file contents.
  GH.publish = (opts) => post('pr', opts || {});
  // Live GitHub Pages address, when the repository already has Pages on.
  GH.pages = (repo) => post('pages', { repo });

  // Confirmation card: resolves true only if the person taps Confirm.
  GH.confirm = (repo, title, files) => new Promise((resolve) => {
    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;z-index:50;background:#000a;display:flex;align-items:center;justify-content:center;padding:16px';
    const box = document.createElement('div');
    box.style.cssText = 'background:var(--card,#161a2b);color:var(--text,#eef0ff);border-radius:18px;padding:18px;max-width:420px;width:100%;max-height:80vh;overflow:auto;font-family:inherit';
    const h = document.createElement('b');
    h.textContent = 'Open a pull request in ' + repo + '?';
    const t = document.createElement('p');
    t.textContent = title;
    const ul = document.createElement('ul');
    files.forEach((f) => { const li = document.createElement('li'); li.textContent = f.path + ' (' + f.content.length + ' chars)'; ul.appendChild(li); });
    const n = document.createElement('p');
    n.style.cssText = 'font-size:13px;opacity:.7';
    n.textContent = 'This creates a new branch and a pull request. Your main branch is not changed.';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;margin-top:12px';
    const mk = (label, val) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = 'flex:1;border:0;border-radius:12px;padding:12px;font-size:15px;font-weight:600;cursor:pointer';
      b.onclick = () => { ov.remove(); resolve(val); };
      return b;
    };
    row.appendChild(mk('Cancel', false));
    row.appendChild(mk('Confirm', true));
    [h, t, ul, n, row].forEach((x) => box.appendChild(x));
    ov.appendChild(box);
    document.body.appendChild(ov);
  });

  // AI tools. Reads run freely; the write tool always asks first.
  GH.tools = (note) => [
    {
      name: 'github_list_repos',
      description: 'List the GitHub repos the user shared with this app.',
      inputSchema: { type: 'object', properties: {} },
      execute: async () => { note && note('Looking at your repos...'); return JSON.stringify(await GH.repos()); },
    },
    {
      name: 'github_list_files',
      description: 'List files in a repo (owner/name).',
      inputSchema: { type: 'object', properties: { repo: { type: 'string' } }, required: ['repo'] },
      execute: async (i) => { note && note('Reading ' + i.repo + '...'); return JSON.stringify(await post('tree', { repo: i.repo })); },
    },
    {
      name: 'github_read_file',
      description: 'Read one text file (max 100 KB) from a repo.',
      inputSchema: { type: 'object', properties: { repo: { type: 'string' }, path: { type: 'string' } }, required: ['repo', 'path'] },
      execute: async (i) => { note && note('Reading ' + i.path + '...'); return (await post('file', { repo: i.repo, path: i.path })).content; },
    },
    {
      name: 'github_open_pull_request',
      description: 'Propose changes: creates a new branch and a pull request with the given full file contents. The user must confirm first.',
      inputSchema: {
        type: 'object',
        properties: {
          repo: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          files: { type: 'array', items: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] } },
        },
        required: ['repo', 'title', 'files'],
      },
      execute: async (i) => {
        const ok = await GH.confirm(i.repo, i.title, i.files || []);
        if (!ok) return 'The user declined. Do not retry unless they ask.';
        const branch = 'ai/change-' + Date.now().toString(36);
        const r = await post('pr', { repo: i.repo, branch, title: i.title, body: i.description || '', files: i.files });
        return 'Pull request opened: ' + r.url;
      },
    },
  ];

  window.GH = GH;

  // The function sends the person back with #gh=<token> after GitHub sign-in.
  (function takeSession() {
    const m = /(?:^#|&)gh=([^&]+)/.exec(location.hash || '');
    if (m) {
      try { localStorage.setItem(SKEY, decodeURIComponent(m[1])); } catch (e) {}
      history.replaceState(null, '', location.pathname + location.search);
    }
  })();
  if (sess()) GH.status().catch(function () {});
})();
