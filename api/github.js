const { session, base } = require('./_lib');

const API = 'https://api.github.com';
const REPO = new RegExp('^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$');
const BRANCH = new RegExp('^ai/[A-Za-z0-9_.-]+(/[A-Za-z0-9_.-]+)*$');

const bad = (m) => { const e = new Error(m); e.status = 400; return e; };
const chkRepo = (r) => { if (typeof r !== 'string' || !REPO.test(r)) throw bad('Bad repo name'); };
const chkPath = (p) => {
  if (typeof p !== 'string' || !p || p.length > 300 || p.startsWith('/') || p.includes('..') || p.startsWith('.git/')) throw bad('Bad file path');
};

async function gh(token, path, opt) {
  const r = await fetch(API + path, Object.assign({}, opt, {
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
    },
  }));
  const text = await r.text();
  let j = null;
  try { j = JSON.parse(text); } catch (e) { /* not json */ }
  if (!r.ok) {
    const e = new Error((j && j.message) || 'GitHub error ' + r.status);
    e.status = r.status;
    throw e;
  }
  return j;
}

// One endpoint, a fixed list of actions. Reads are free; the only write is 'pr',
// which always goes to a NEW branch named ai/... and opens a pull request.
// It never touches the default branch directly.
module.exports = async (req, res) => {
  const send = (code, obj) => {
    res.statusCode = code;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(obj));
  };
  if (req.method !== 'POST') return send(405, { error: 'POST only' });
  if (req.headers['x-requested-with'] !== 'myai') return send(403, { error: 'Bad request' });
  if (req.headers.origin && req.headers.origin !== base(req)) return send(403, { error: 'Bad origin' });
  const s = session(req);
  if (!s) return send(401, { error: 'not_connected' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};

  try {
    switch (b.action) {
      case 'me': {
        const u = await gh(s.t, '/user');
        return send(200, { login: u.login, avatar: u.avatar_url });
      }
      case 'repos': {
        // Only repos the person chose when installing the app.
        const inst = await gh(s.t, '/user/installations?per_page=100');
        const repos = [];
        for (const i of inst.installations.slice(0, 10)) {
          const r = await gh(s.t, `/user/installations/${i.id}/repositories?per_page=100`);
          r.repositories.forEach((x) => repos.push({ full_name: x.full_name, default_branch: x.default_branch, private: x.private }));
        }
        const slug = process.env.GITHUB_APP_SLUG;
        return send(200, { repos, installUrl: slug ? `https://github.com/apps/${slug}/installations/new` : null });
      }
      case 'tree': {
        chkRepo(b.repo);
        const repo = await gh(s.t, '/repos/' + b.repo);
        const branch = b.ref || repo.default_branch;
        const t = await gh(s.t, `/repos/${b.repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
        const files = t.tree.filter((x) => x.type === 'blob').slice(0, 500).map((x) => ({ path: x.path, size: x.size }));
        return send(200, { branch, files, truncated: !!t.truncated || t.tree.length > 500 });
      }
      case 'file': {
        chkRepo(b.repo);
        chkPath(b.path);
        const q = b.ref ? '?ref=' + encodeURIComponent(b.ref) : '';
        const f = await gh(s.t, `/repos/${b.repo}/contents/${encodeURI(b.path)}${q}`);
        if (Array.isArray(f) || f.type !== 'file') throw bad('Not a file');
        if (f.size > 100000) throw bad('File too large (100 KB max)');
        return send(200, { path: f.path, content: Buffer.from(f.content, 'base64').toString('utf8') });
      }
      case 'pages': {
        // Read-only check: is GitHub Pages on for this repository?
        chkRepo(b.repo);
        try {
          const p = await gh(s.t, `/repos/${b.repo}/pages`);
          return send(200, {
            enabled: true,
            url: p.html_url,
            branch: p.source && p.source.branch,
            path: p.source && p.source.path,
          });
        } catch (e) {
          if (e.status === 404) return send(200, { enabled: false });
          throw e;
        }
      }
      case 'pr': {
        chkRepo(b.repo);
        if (typeof b.branch !== 'string' || !BRANCH.test(b.branch) || b.branch.includes('..')) throw bad('Branch must start with ai/');
        const files = Array.isArray(b.files) ? b.files : [];
        if (!files.length || files.length > 20) throw bad('Send 1 to 20 files');
        let total = 0;
        files.forEach((f) => {
          chkPath(f.path);
          if (typeof f.content !== 'string') throw bad('Bad file content');
          total += f.content.length;
        });
        if (total > 400000) throw bad('Too much content');
        const repo = await gh(s.t, '/repos/' + b.repo);
        const baseBranch = b.base || repo.default_branch;
        const ref = await gh(s.t, `/repos/${b.repo}/git/ref/heads/${encodeURI(baseBranch)}`);
        await gh(s.t, `/repos/${b.repo}/git/refs`, { method: 'POST', body: JSON.stringify({ ref: 'refs/heads/' + b.branch, sha: ref.object.sha }) });
        const title = String(b.title || 'Change from My Own AI').slice(0, 200);
        for (const f of files) {
          let sha;
          try {
            const ex = await gh(s.t, `/repos/${b.repo}/contents/${encodeURI(f.path)}?ref=${encodeURIComponent(b.branch)}`);
            sha = ex.sha;
          } catch (e) {
            if (e.status !== 404) throw e;
          }
          await gh(s.t, `/repos/${b.repo}/contents/${encodeURI(f.path)}`, {
            method: 'PUT',
            body: JSON.stringify({ message: title, content: Buffer.from(f.content, 'utf8').toString('base64'), branch: b.branch, sha }),
          });
        }
        const pr = await gh(s.t, `/repos/${b.repo}/pulls`, {
          method: 'POST',
          body: JSON.stringify({ title, head: b.branch, base: baseBranch, body: String(b.body || '').slice(0, 4000) + ' (Created by My Own AI)' }),
        });
        return send(200, { url: pr.html_url, number: pr.number });
      }
      default:
        return send(400, { error: 'Unknown action' });
    }
  } catch (e) {
    if (e.status === 401) return send(401, { error: 'not_connected' });
    return send(e.status || 500, { error: e.message });
  }
};
