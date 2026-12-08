(function (C) {
  'use strict';

  var TIERS = {
    free: { label: 'Free', rank: 0 },
    pro: { label: 'Pro', rank: 1 },
    owner: { label: 'Owner', rank: 2 }
  };

  var FEATURES = {
    diff: { tier: 'pro', name: 'Review file changes', note: 'Accept or reject each file before it is written.' },
    projects: { tier: 'pro', name: 'Unlimited projects', note: 'Free includes one project.' },
    publish: { tier: 'pro', name: 'One-tap publish', note: 'Publish a build to a shareable link.' },
    history: { tier: 'pro', name: 'Long version history', note: 'Free keeps the last three snapshots.' },
    router: { tier: 'pro', name: 'Auto model routing', note: 'Choose a model per task automatically.' },
    cost: { tier: 'pro', name: 'Cost meter and daily cap', note: 'Track spend and set a daily limit.' },
    enhancer: { tier: 'pro', name: 'Prompt enhancer', note: 'Rewrite a vague request into a precise brief.' },
    brief: { tier: 'pro', name: 'Project brief file', note: 'A BRIEF.md each project reads first.' },
    presets: { tier: 'pro', name: 'Team presets', note: 'Fast, balanced and max-quality model teams.' }
  };

  var FREE_PROJECT_LIMIT = 1;
  var FREE_HISTORY_LIMIT = 3;

  function stored() {
    var t = C.load('tier', 'free');
    return TIERS[t] ? t : 'free';
  }

  var source = 'local';
  var who = '';
  var serverTier = 'free';
  var ownerFlag = false;
  var paidFlag = false;
  var licenceFlag = null;

  function current() {
    if (source === 'server') return serverTier;
    return stored();
  }

  function setTier(tier) {
    if (source === 'server') {
      C.toast('Your plan is set by your account, not this browser');
      return false;
    }
    if (!TIERS[tier]) return false;
    C.save('tier', tier);
    return true;
  }

  function has(feature) {
    var f = FEATURES[feature];
    if (!f) return true;
    return TIERS[current()].rank >= TIERS[f.tier].rank;
  }

  function label() {
    return TIERS[current()].label;
  }

  function gate(feature, onBlocked) {
    if (has(feature)) return true;
    var f = FEATURES[feature] || { name: feature, note: '' };
    C.toast(f.name + ' is a Pro feature. ' + f.note);
    if (onBlocked) onBlocked(f);
    return false;
  }

  function refresh() {
    return fetch('api/entitlement', { headers: { accept: 'application/json' } })
      .then(function (r) {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then(function (j) {
        if (!j || !j.enforced || !j.signedIn) return current();
        serverTier = TIERS[j.tier] ? j.tier : 'free';
        source = 'server';
        who = String(j.login || '');
        ownerFlag = !!j.owner;
        paidFlag = !!j.paid;
        licenceFlag = j.licence || null;
        if (C.$$) {
          C.$$('[data-plan]').forEach(function (n) { n.textContent = label(); });
        }
        return serverTier;
      })
      .catch(function () { return current(); });
  }

  C.Tiers = {
    TIERS: TIERS,
    FEATURES: FEATURES,
    FREE_PROJECT_LIMIT: FREE_PROJECT_LIMIT,
    FREE_HISTORY_LIMIT: FREE_HISTORY_LIMIT,
    current: current,
    setTier: setTier,
    has: has,
    label: label,
    gate: gate,
    refresh: refresh,
    source: function () { return source; },
    isOwner: function () { return source === 'server' && ownerFlag; },
    isPaid: function () { return source === 'server' && (paidFlag || ownerFlag); },
    licence: function () { return licenceFlag; },
    redeem: function (value) {
      return fetch('api/license', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(/^cs_/.test(value) ? { session_id: value } : { code: value })
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.pro) throw new Error((j && j.error) || 'That did not unlock Pro');
        return refresh();
      });
    },
    account: function () { return who; }
  };
})(window.C);
