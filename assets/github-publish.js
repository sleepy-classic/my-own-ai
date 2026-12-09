/* ============================================================
   classic / github-publish — pull request and GitHub Pages
   Uses the existing Classic GitHub App (window.GH). Reads come
   first. A send happens only after a review screen that lists
   every file that will change, and only when the person taps
   "Send pull request". With no connection it stops with a plain
   message and sends nothing.
   ============================================================ */
(function (C) {
  'use strict';

  var MAX_FILES = 20;
  var MAX_CHARS = 400000;
  var BRANCH = /^ai\/[A-Za-z0-9_.-]+$/;

  function el(tag, cls, text) { return C.el(tag, cls, text); }

  function isEnv(path) {
    return path === '.env' || /(^|\/)\.env(\.|$)/i.test(path);
  }

  function publishable(files) {
    return Object.keys(files || {}).filter(function (path) {
      return !isEnv(path) && files[path] != null;
    }).sort().map(function (path) {
      return { path: path, content: String(files[path]) };
    });
  }

  function newBranch() {
    var d = new Date();
    var stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') +
      '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');
    return 'ai/classic-' + stamp;
  }

  function pageUrl(repo) {
    var parts = String(repo || '').split('/');
    var owner = parts[0] || '';
    var name = parts[1] || '';
    if (!owner || !name) return '';
    if (name.toLowerCase() === owner.toLowerCase() + '.github.io') return 'https://' + owner.toLowerCase() + '.github.io/';
    return 'https://' + owner.toLowerCase() + '.github.io/' + name + '/';
  }

  function plain(error) {
    var m = String((error && error.message) || 'GitHub request failed.');
    if (/not_connected|\b401\b/.test(m)) return 'GitHub is not connected, so nothing was sent. Connect GitHub in Settings, then try again.';
    if (/\b403\b/.test(m)) return 'GitHub refused this request. Check that the Classic GitHub App can use this repository.';
    return m;
  }

  function size(n) {
    return n >= 1000000 ? (n / 1000000).toFixed(1) + ' MB' : n >= 1000 ? (n / 1000).toFixed(1) + ' KB' : n + ' B';
  }

  function open(mode, project) {
    var files = publishable(project && project.files ? project.files : (C.state.files || {}));
    var projectName = String((project && project.name) || (C.state && C.state.proj) || 'Classic project').trim() || 'Classic project';
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, mode === 'pages' ? 'Publish to GitHub Pages' : 'Open a pull request'));
    sheet.appendChild(el('p', 'sd', mode === 'pages'
      ? 'This uses the Classic GitHub App. Nothing is sent until you review the file list and tap Send. After the merge, GitHub Pages builds the site.'
      : 'This uses the Classic GitHub App. Nothing is sent until you review the file list and tap Send. Your default branch is not written directly.'));
    var host = el('div', 'pub-body');
    sheet.appendChild(host);

    var state = {
      step: 'checking',
      repos: [],
      installUrl: '',
      repo: '',
      branch: newBranch(),
      message: 'Publish ' + projectName,
      base: '',
      changes: null,
      same: 0,
      result: null,
      pages: null,
      error: '',
      busy: false
    };

    function repoInfo() {
      return state.repos.filter(function (r) { return r.full_name === state.repo; })[0] || null;
    }

    function row() {
      var actions = el('div', 'sact');
      host.appendChild(actions);
      return actions;
    }

    function btn(label, fn, kind, disabled) {
      var b = el('button', 'btn' + (kind ? ' ' + kind : ''), label);
      b.type = 'button';
      b.disabled = !!disabled;
      b.onclick = fn;
      return b;
    }

    function field(label, node) {
      var wrap = el('label', 'pub-field');
      wrap.appendChild(el('span', 'fl', label));
      wrap.appendChild(node);
      return wrap;
    }

    function connectNow() {
      if (!window.GH) return;
      try { window.GH.login(); } catch (e) { C.toast('The GitHub sign-in page could not open.'); }
    }

    function loadRepos() {
      state.step = 'checking';
      state.error = '';
      render();
      if (!window.GH) {
        state.step = 'offline';
        state.error = 'The GitHub connector did not load. Refresh Classic and try again.';
        render();
        return;
      }
      window.GH.status().then(function (user) {
        if (!user) {
          state.step = 'disconnected';
          state.error = 'GitHub is not connected, so nothing was sent. Connect GitHub in Settings, then try again.';
          render();
          return null;
        }
        return window.GH.repos().then(function (data) {
          state.repos = (data && data.repos) || [];
          state.installUrl = (data && data.installUrl) || '';
          if (!state.repos.length) {
            state.step = 'norepos';
            render();
            return;
          }
          state.repo = state.repos[0].full_name;
          state.base = state.repos[0].default_branch || 'main';
          state.step = 'form';
          render();
        });
      }).catch(function (error) {
        state.step = 'disconnected';
        state.error = plain(error);
        render();
      });
    }

    function loadPlan() {
      if (!window.GH || !state.repo) return;
      var repo = repoInfo();
      state.base = (repo && repo.default_branch) || state.base || 'main';
      state.busy = true;
      state.error = '';
      state.step = 'reviewing';
      render();
      window.GH.tree(state.repo, state.base).then(function (tree) {
        var onRepo = {};
        ((tree && tree.files) || []).forEach(function (f) { onRepo[f.path] = f.size; });
        var chain = Promise.resolve();
        var changes = [];
        var same = 0;
        files.forEach(function (file) {
          chain = chain.then(function () {
            if (!Object.prototype.hasOwnProperty.call(onRepo, file.path)) {
              changes.push({ path: file.path, status: 'new', size: file.content.length });
              return null;
            }
            if (file.content.length > 100000) {
              changes.push({ path: file.path, status: 'replace', size: file.content.length, old: onRepo[file.path], unknown: true });
              return null;
            }
            return window.GH.file(state.repo, file.path, state.base).then(function (current) {
              if (current && current.content === file.content) { same++; return; }
              changes.push({ path: file.path, status: 'replace', size: file.content.length, old: onRepo[file.path] });
            }).catch(function () {
              changes.push({ path: file.path, status: 'replace', size: file.content.length, old: onRepo[file.path], unknown: true });
            });
          });
        });
        return chain.then(function () {
          state.changes = changes;
          state.same = same;
          state.busy = false;
          state.step = 'review';
          render();
        });
      }).catch(function (error) {
        state.busy = false;
        state.step = 'form';
        state.error = plain(error);
        render();
      });
    }

    function checkPages() {
      if (!window.GH) return Promise.resolve();
      return window.GH.pages(state.repo).then(function (data) {
        state.pages = data || { enabled: false };
      }).catch(function (error) {
        state.pages = { enabled: false, error: String(error && error.message || '') };
      });
    }

    function send() {
      if (!state.changes || !state.changes.length || state.busy) return;
      var total = state.changes.reduce(function (n, f) { return n + f.size; }, 0);
      if (state.changes.length > MAX_FILES || total > MAX_CHARS) return;
      if (!BRANCH.test(state.branch) || state.branch.indexOf('..') >= 0) {
        state.error = 'The branch name must start with ai/ and use only letters, numbers, dots, dashes or underscores.';
        render();
        return;
      }
      if (!String(state.message).trim()) {
        state.error = 'Add a commit message first.';
        render();
        return;
      }
      var payload = state.changes.map(function (change) {
        var file = files.filter(function (f) { return f.path === change.path; })[0];
        return { path: change.path, content: file.content };
      });
      state.busy = true;
      state.error = '';
      state.step = 'sending';
      render();
      window.GH.publish({
        repo: state.repo,
        branch: state.branch,
        title: String(state.message).slice(0, 200),
        body: 'Project files sent from Classic. Review this branch and merge the pull request to publish. Environment files are excluded.',
        files: payload
      }).then(function (result) {
        state.result = result || {};
        state.busy = false;
        if (mode === 'pages') {
          return checkPages().then(function () { state.step = 'done'; render(); });
        }
        state.step = 'done';
        render();
      }).catch(function (error) {
        state.busy = false;
        state.step = 'review';
        state.error = plain(error);
        render();
      });
    }

    function repoSelect() {
      var select = el('select');
      state.repos.forEach(function (repo) {
        var option = el('option', null, repo.full_name + (repo.private ? ' · private' : ''));
        option.value = repo.full_name;
        select.appendChild(option);
      });
      select.value = state.repo;
      select.onchange = function () {
        state.repo = select.value;
        state.base = (repoInfo() && repoInfo().default_branch) || 'main';
        state.changes = null;
        state.same = 0;
        state.error = '';
        render();
      };
      return select;
    }

    function render() {
      host.textContent = '';

      if (!files.length) {
        host.appendChild(el('p', 'sd', 'There are no files to send. Build a project first, then try again.'));
        var emptyRow = row();
        emptyRow.appendChild(btn('Close', C.UI.closeSheet, 'ghost'));
        return;
      }

      if (state.step === 'checking') {
        host.appendChild(el('p', 'mini', 'Checking the GitHub connection…'));
        var waitRow = row();
        waitRow.appendChild(btn('Cancel', C.UI.closeSheet, 'ghost'));
        return;
      }

      if (state.step === 'disconnected' || state.step === 'offline') {
        host.appendChild(el('p', 'sd', state.error));
        var offRow = row();
        if (state.step === 'disconnected' && window.GH) offRow.appendChild(btn('Connect GitHub', connectNow));
        offRow.appendChild(btn('Close', C.UI.closeSheet, 'ghost'));
        return;
      }

      if (state.step === 'norepos') {
        host.appendChild(el('p', 'sd', 'No repositories are available. Install the Classic GitHub App on a repository, then try again.'));
        var noRepoRow = row();
        if (state.installUrl) {
          noRepoRow.appendChild(btn('Open the install page', function () {
            window.open(state.installUrl, '_blank', 'noopener');
          }));
        }
        noRepoRow.appendChild(btn('Try again', loadRepos, 'ghost'));
        noRepoRow.appendChild(btn('Close', C.UI.closeSheet, 'ghost'));
        return;
      }

      if (state.step === 'form' || state.step === 'reviewing') {
        host.appendChild(field('Repository', repoSelect()));
        var branchInput = el('input');
        branchInput.value = state.branch;
        branchInput.spellcheck = false;
        branchInput.oninput = function () { state.branch = branchInput.value.trim(); };
        host.appendChild(field('New branch (starts with ai/)', branchInput));
        var messageInput = el('input');
        messageInput.value = state.message;
        messageInput.maxLength = 200;
        messageInput.oninput = function () { state.message = messageInput.value; };
        host.appendChild(field('Commit message', messageInput));
        host.appendChild(el('p', 'mini', state.base ? 'Base branch: ' + state.base + ' · ' + files.length + ' project file' + (files.length === 1 ? '' : 's') + ' in this project.' : ''));
        if (state.error) host.appendChild(el('p', 'pub-error', state.error));
        var formRow = row();
        formRow.appendChild(btn(state.busy ? 'Reading the repository…' : 'Review changes', loadPlan, '', state.busy));
        formRow.appendChild(btn('Close', C.UI.closeSheet, 'ghost'));
        return;
      }

      if (state.step === 'review' || state.step === 'sending') {
        var changes = state.changes || [];
        var total = changes.reduce(function (n, f) { return n + f.size; }, 0);
        host.appendChild(el('p', 'sd', 'Check this list. It is the exact set of files that will change in ' + state.repo + ' on branch ' + state.branch + '.'));
        var list = el('div', 'pub-list');
        if (!changes.length) list.appendChild(el('p', 'mini', 'No files differ from ' + state.base + '. Nothing needs to be sent.'));
        changes.forEach(function (change) {
          var item = el('div', 'pub-file');
          var name = el('span', 'pub-path', change.path);
          item.appendChild(name);
          item.appendChild(el('span', 'pub-chip ' + (change.status === 'new' ? 'new' : 'edit'), change.status === 'new' ? 'NEW' : 'REPLACE'));
          item.appendChild(el('span', 'pub-size', change.status === 'new'
            ? size(change.size)
            : (change.old != null ? size(change.old) + ' → ' + size(change.size) : size(change.size)) + (change.unknown ? ' · not compared' : '')));
          list.appendChild(item);
        });
        host.appendChild(list);
        var parts = [];
        parts.push(changes.length + ' file' + (changes.length === 1 ? '' : 's') + ' will change');
        if (state.same) parts.push(state.same + ' already the same');
        parts.push(size(total) + ' total');
        host.appendChild(el('p', 'mini', parts.join(' · ')));
        if (changes.length > MAX_FILES) host.appendChild(el('p', 'pub-error', 'This is more than ' + MAX_FILES + ' files. Send a smaller project, or export the project ZIP. Nothing was sent.'));
        if (total > MAX_CHARS) host.appendChild(el('p', 'pub-error', 'This is more than 400,000 characters. Export the project ZIP instead. Nothing was sent.'));
        if (state.same) host.appendChild(el('p', 'lm-foot', 'Files that are already the same on ' + state.base + ' are left out, so this pull request holds only real changes.'));
        if (state.error) host.appendChild(el('p', 'pub-error', state.error));
        host.appendChild(el('p', 'lm-foot', mode === 'pages'
          ? 'This opens a pull request. After you merge it, GitHub Pages builds the site. The address appears when Pages is on.'
          : 'This opens a pull request on the new branch. Your default branch is not changed until you merge it.'));
        var reviewRow = row();
        reviewRow.appendChild(btn(state.step === 'sending' ? 'Sending…' : 'Send pull request', send, '',
          state.step === 'sending' || !changes.length || changes.length > MAX_FILES || total > MAX_CHARS));
        reviewRow.appendChild(btn('Back', function () { state.changes = null; state.error = ''; state.step = 'form'; render(); }, 'ghost'));
        reviewRow.appendChild(btn('Close', C.UI.closeSheet, 'ghost'));
        return;
      }

      if (state.step === 'done') {
        var prUrl = (state.result && state.result.url) || '';
        var liveUrl = (mode === 'pages' && state.pages && state.pages.enabled && state.pages.url) || '';
        host.appendChild(el('p', 'sd', 'Pull request opened on branch ' + state.branch + '. Nothing was written to ' + state.base + ' directly.'));
        if (prUrl) {
          var prInput = el('input', 'share-link');
          prInput.readOnly = true;
          prInput.value = prUrl;
          prInput.onfocus = function () { prInput.select(); };
          host.appendChild(prInput);
        }
        if (mode === 'pages') {
          if (liveUrl) {
            host.appendChild(el('p', 'sectlabel mono', 'LIVE ADDRESS'));
            var live = el('input', 'share-link');
            live.readOnly = true;
            live.value = liveUrl;
            live.onfocus = function () { live.select(); };
            host.appendChild(live);
            host.appendChild(el('p', 'mini', 'GitHub Pages can take a minute to update. Merge the pull request, then open the address.'));
          } else {
            host.appendChild(el('p', 'sd', 'GitHub Pages is not on for this repository yet, so there is no live address to show. After you merge the pull request, open the repository on GitHub, then Settings → Pages, and set the source to the ' + state.base + ' branch and the / root folder.'));
            var expected = pageUrl(state.repo);
            if (expected) {
              host.appendChild(el('p', 'mini', 'The address will be'));
              var expect = el('input', 'share-link');
              expect.readOnly = true;
              expect.value = expected;
              expect.onfocus = function () { expect.select(); };
              host.appendChild(expect);
            }
            if (state.pages && state.pages.error) host.appendChild(el('p', 'mini', 'GitHub Pages check: ' + state.pages.error));
          }
        }
        var doneRow = row();
        if (prUrl) doneRow.appendChild(btn('Open the pull request', function () { window.open(prUrl, '_blank', 'noopener'); }));
        if (liveUrl) doneRow.appendChild(btn('Open the site', function () { window.open(liveUrl, '_blank', 'noopener'); }));
        if (mode === 'pages' && !liveUrl) {
          doneRow.appendChild(btn('Check the address again', function () { checkPages().then(function () { render(); }); }));
        }
        doneRow.appendChild(btn('Close', C.UI.closeSheet, 'ghost'));
        return;
      }
    }

    loadRepos();
  }

  C.Publish = { open: open, pageUrl: pageUrl, publishable: publishable };
})(window.C);
