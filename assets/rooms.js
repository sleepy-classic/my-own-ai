/* ============================================================
   classic / rooms — invite-only rooms of up to five people
   (Stage 12, feature 19). Built on the existing Supabase auth.
   No public rooms and no discovery: a person sees a room only
   after another member gives them the invite code.
   The server enforces the five-person cap and the membership rules.
   ============================================================ */
(function (C) {
  'use strict';

  var URL = 'https://lwxtgbleoysggleccprd.supabase.co';
  var KEY = 'sb_publishable_FVptZb-QgFyTcqUnt25yuA_98G0Cr-K';

  function token() {
    return C.Auth && C.Auth.getAccessToken ? C.Auth.getAccessToken() : Promise.resolve(null);
  }

  function rest(path, options) {
    options = options || {};
    return token().then(function (jwt) {
      if (!jwt) throw new Error('Sign in to Classic first.');
      var headers = { apikey: KEY, Authorization: 'Bearer ' + jwt, 'Content-Type': 'application/json' };
      if (options.prefer) headers.Prefer = options.prefer;
      return fetch(URL + '/rest/v1/' + path, {
        method: options.method || 'GET',
        headers: headers,
        body: options.body ? JSON.stringify(options.body) : undefined
      }).then(function (r) {
        return r.text().then(function (text) {
          var data = null;
          try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
          if (!r.ok) {
            var err = new Error((data && (data.message || data.details || data.hint)) || ('Supabase returned HTTP ' + r.status + '.'));
            err.status = r.status;
            err.code = data && data.code;
            throw err;
          }
          return data;
        });
      });
    });
  }

  function rpc(name, args) {
    return rest('rpc/' + name, { method: 'POST', body: args || {} });
  }

  function timeOf(iso) {
    try { return new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return ''; }
  }

  function notSetUp(error) {
    var text = String(error && error.message || '') + ' ' + String(error && error.code || '');
    return /PGRST205|could not find the table|does not exist|relation .*rooms/i.test(text);
  }

  function open() {
    var sheet = C.UI.openSheet();
    sheet.classList.add('rooms-sheet');
    sheet.textContent = '';

    if (!C.Auth || typeof C.Auth.current !== 'function' || !C.Auth.current()) {
      sheet.appendChild(C.el('h3', null, 'Rooms'));
      sheet.appendChild(C.el('p', 'sd', 'Invite-only rooms of up to five people. There are no public rooms and no discovery.'));
      var card = C.el('div', 'rooms-signin');
      card.appendChild(C.el('b', null, 'Sign in to use rooms'));
      card.appendChild(C.el('p', 'mini', 'Rooms use your Classic account. Sign in, then create a room or paste an invite code.'));
      var go = C.el('button', 'btn', 'Sign in');
      go.type = 'button';
      go.onclick = function () { C.UI.closeSheet(); C.Auth.showAuth('login'); };
      card.appendChild(go);
      sheet.appendChild(card);
      var foot = C.el('div', 'sact');
      var close = C.el('button', 'btn ghost', 'Close');
      close.type = 'button';
      close.onclick = function () { C.UI.closeSheet(); };
      foot.appendChild(close);
      sheet.appendChild(foot);
      return;
    }

    var state = { mode: 'list', rooms: [], room: null, members: [], messages: [], busy: false, error: '' };

    function render() {
      sheet.textContent = '';
      var head = C.el('div', 'rooms-head');
      head.appendChild(C.el('h3', null, state.mode === 'room' && state.room ? state.room.name : 'Rooms'));
      var back = null;
      if (state.mode === 'room') {
        back = C.el('button', 'linky', '← All rooms');
        back.type = 'button';
        back.onclick = function () { state.mode = 'list'; state.room = null; render(); loadRooms(); };
        head.appendChild(back);
      }
      sheet.appendChild(head);
      sheet.appendChild(C.el('p', 'sd', state.mode === 'room'
        ? 'Invite-only room. ' + state.members.length + ' of 5 people are here.'
        : 'Invite-only rooms of up to five people. No public rooms, no discovery.'));

      var box = C.el('div', 'rooms-body');
      sheet.appendChild(box);

      if (state.mode === 'list') renderList(box);
      else renderRoom(box);

      var foot = C.el('div', 'sact');
      var close = C.el('button', 'btn ghost', 'Close');
      close.type = 'button';
      close.onclick = function () { C.UI.closeSheet(); };
      foot.appendChild(close);
      sheet.appendChild(foot);
    }

    function fail(box, error) {
      var card = C.el('div', 'rooms-error');
      card.appendChild(C.el('b', null, notSetUp(error) ? 'Rooms are not set up yet' : 'The room request failed'));
      card.appendChild(C.el('p', 'mini', notSetUp(error)
        ? 'The owner must run supabase/migrations/20261212_rooms.sql in the Supabase dashboard.'
        : String(error && error.message || 'Try again.')));
      if (!notSetUp(error)) {
        var retry = C.el('button', 'btn ghost sm', 'Try again');
        retry.type = 'button';
        retry.onclick = function () { state.error = ''; loadRooms(); };
        card.appendChild(retry);
      }
      box.appendChild(card);
    }

    function renderList(box) {
      if (state.error) fail(box, state.error);

      var create = C.el('div', 'room-form');
      create.appendChild(C.el('label', 'fl', 'Create a room'));
      var name = C.el('input', 'room-input');
      name.placeholder = 'Room name, such as “Friday build”';
      name.maxLength = 60;
      create.appendChild(name);
      var make = C.el('button', 'btn sm', 'Create room');
      make.type = 'button';
      make.disabled = true;
      name.oninput = function () { make.disabled = !name.value.trim(); };
      make.onclick = function () {
        if (state.busy) return;
        state.busy = true;
        make.disabled = true;
        make.textContent = 'Creating…';
        rpc('room_create', { p_name: name.value.trim() }).then(function (res) {
          state.busy = false;
          if (res && res.ok === false) {
            C.toast(res.message || 'The room could not be created.');
            make.disabled = false;
            make.textContent = 'Create room';
            return;
          }
          C.toast('Room created. Share the invite code.');
          state.mode = 'room';
          state.room = res;
          loadRoom(res.id);
        }).catch(function (error) {
          state.busy = false;
          make.disabled = false;
          make.textContent = 'Create room';
          fail(box, error);
        });
      };
      var row1 = C.el('div', 'sact');
      row1.appendChild(make);
      create.appendChild(row1);
      box.appendChild(create);

      var join = C.el('div', 'room-form');
      join.appendChild(C.el('label', 'fl', 'Join with an invite code'));
      var code = C.el('input', 'room-input');
      code.placeholder = 'Paste the code a member gave you';
      code.maxLength = 24;
      join.appendChild(code);
      var enter = C.el('button', 'btn sm ghost', 'Join room');
      enter.type = 'button';
      enter.disabled = true;
      code.oninput = function () { enter.disabled = !code.value.trim(); };
      enter.onclick = function () {
        if (state.busy) return;
        state.busy = true;
        enter.disabled = true;
        enter.textContent = 'Joining…';
        rpc('room_join', { p_code: code.value.trim() }).then(function (res) {
          state.busy = false;
          enter.disabled = false;
          enter.textContent = 'Join room';
          if (!res || res.ok !== true) {
            C.toast((res && res.message) || 'No open room has that code.');
            return;
          }
          C.toast('You joined ' + res.name + '.');
          state.mode = 'room';
          state.room = res;
          loadRoom(res.id);
        }).catch(function (error) {
          state.busy = false;
          enter.disabled = false;
          enter.textContent = 'Join room';
          fail(box, error);
        });
      };
      var row2 = C.el('div', 'sact');
      row2.appendChild(enter);
      join.appendChild(row2);
      box.appendChild(join);

      box.appendChild(C.el('div', 'sectlabel mono', 'YOUR ROOMS'));
      if (!state.rooms.length) {
        box.appendChild(C.el('p', 'mini', 'No rooms yet. Create one or join with a code.'));
        return;
      }
      state.rooms.forEach(function (r) {
        var item = C.el('div', 'room-row');
        item.setAttribute('role', 'button');
        item.tabIndex = 0;
        var copy = C.el('div', 'room-copy');
        copy.appendChild(C.el('b', null, r.name));
        copy.appendChild(C.el('span', 'hx-sub', (r.owner_id && C.Auth.current() && r.owner_id === C.Auth.current().id) ? 'You own this room' : 'Member'));
        item.appendChild(copy);
        item.appendChild(C.el('span', 'room-code', r.invite_code));
        item.onclick = function () {
          state.mode = 'room';
          state.room = r;
          loadRoom(r.id);
        };
        item.onkeydown = function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); item.click(); }
        };
        box.appendChild(item);
      });
    }

    function renderRoom(box) {
      var r = state.room;
      if (!r) return;

      var codeCard = C.el('div', 'room-invite');
      var codeCopy = C.el('div', 'room-invite-copy');
      codeCopy.appendChild(C.el('span', 'sectlabel mono', 'INVITE CODE'));
      codeCopy.appendChild(C.el('b', 'room-big-code', r.invite_code || ''));
      codeCard.appendChild(codeCopy);
      var copy = C.el('button', 'btn ghost sm', 'Copy code');
      copy.type = 'button';
      copy.onclick = function () { C.copy(r.invite_code || ''); C.toast('Invite code copied.'); };
      codeCard.appendChild(copy);
      box.appendChild(codeCard);

      var members = C.el('div', 'room-members');
      members.appendChild(C.el('div', 'sectlabel mono', 'PEOPLE · ' + state.members.length + ' OF 5'));
      state.members.forEach(function (m) {
        var line = C.el('div', 'room-member');
        line.appendChild(C.el('span', 'room-dot'));
        line.appendChild(C.el('span', null, m.display_name || 'Member'));
        if (C.Auth.current() && m.user_id === C.Auth.current().id) line.appendChild(C.el('span', 'skill-pill', 'YOU'));
        if (m.user_id === r.owner_id) line.appendChild(C.el('span', 'room-owner', 'OWNER'));
        members.appendChild(line);
      });
      box.appendChild(members);

      var log = C.el('div', 'room-log');
      if (!state.messages.length) {
        log.appendChild(C.el('p', 'mini', 'No messages yet. Say hello.'));
      }
      state.messages.forEach(function (m) {
        var line = C.el('div', 'room-msg' + (C.Auth.current() && m.user_id === C.Auth.current().id ? ' me' : ''));
        var top = C.el('div', 'room-msg-head');
        top.appendChild(C.el('b', null, m.display_name || 'Member'));
        top.appendChild(C.el('span', 'mini', timeOf(m.created_at)));
        line.appendChild(top);
        line.appendChild(C.el('p', 'room-msg-text', m.body));
        log.appendChild(line);
      });
      box.appendChild(log);

      var send = C.el('div', 'room-send');
      var input = C.el('input', 'room-input');
      input.placeholder = 'Write to the room';
      input.maxLength = 1000;
      var go = C.el('button', 'btn sm', 'Send');
      go.type = 'button';
      go.disabled = true;
      input.oninput = function () { go.disabled = !input.value.trim(); };
      input.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); go.click(); } };
      go.onclick = function () {
        var body = input.value.trim();
        if (!body || !C.Auth.current()) return;
        go.disabled = true;
        go.textContent = 'Sending…';
        rest('room_messages', {
          method: 'POST',
          prefer: 'return=representation',
          body: { room_id: r.id, user_id: C.Auth.current().id, body: body.slice(0, 1000) }
        }).then(function () {
          input.value = '';
          loadRoom(r.id, true);
        }).catch(function (error) {
          C.toast('The message did not send: ' + (error.message || 'request failed'));
          go.disabled = false;
          go.textContent = 'Send';
        });
      };
      send.appendChild(input);
      send.appendChild(go);
      box.appendChild(send);

      var acts = C.el('div', 'sact');
      var refresh = C.el('button', 'btn ghost sm', 'Refresh');
      refresh.type = 'button';
      refresh.onclick = function () { loadRoom(r.id); };
      acts.appendChild(refresh);
      var leave = C.el('button', 'linky', 'Leave room');
      leave.type = 'button';
      leave.onclick = function () {
        rpc('room_leave', { p_room: r.id }).then(function (res) {
          if (res && res.ok === false) {
            C.toast(res.message || 'You cannot leave this room now.');
            return;
          }
          C.toast('You left the room.');
          state.mode = 'list';
          state.room = null;
          render();
          loadRooms();
        }).catch(function (error) {
          C.toast('You could not leave: ' + (error.message || 'request failed'));
        });
      };
      acts.appendChild(leave);
      box.appendChild(acts);
    }

    function loadRooms() {
      rest('rooms?select=id,name,invite_code,owner_id,created_at&order=created_at.desc').then(function (data) {
        state.rooms = Array.isArray(data) ? data : [];
        state.error = '';
        render();
      }).catch(function (error) {
        state.rooms = [];
        state.error = error;
        render();
      });
    }

    function loadRoom(id, quiet) {
      if (!quiet) render();
      Promise.all([
        rest('room_members?select=user_id,display_name,joined_at&room_id=eq.' + encodeURIComponent(id) + '&order=joined_at.asc'),
        rest('room_messages?select=id,user_id,display_name,body,created_at&room_id=eq.' + encodeURIComponent(id) + '&order=created_at.asc&limit=100')
      ]).then(function (both) {
        state.members = Array.isArray(both[0]) ? both[0] : [];
        state.messages = Array.isArray(both[1]) ? both[1] : [];
        render();
      }).catch(function (error) {
        state.members = [];
        state.messages = [];
        render();
        var box = sheet.querySelector('.rooms-body');
        if (box) fail(box, error);
      });
    }

    render();
    loadRooms();
  }

  C.Rooms = { open: open };
})(window.C);
