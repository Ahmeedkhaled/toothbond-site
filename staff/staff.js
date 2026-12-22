/* Tooth Bond clinic — staff area.
   Plain browser JavaScript, no build step. Talks to Supabase over its REST and Auth
   endpoints. The key below is the project's publishable anon key: it is meant to be
   public, and every table is protected by row-level security. */
(function () {
  'use strict';

  var CFG = {
    url: 'https://lcyswpkyqayznmkpanoi.supabase.co',
    key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxjeXN3cGt5cWF5em5ta3Bhbm9pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5NTYxNjAsImV4cCI6MjExMzUzMjE2MH0.ij66Y6xBQjv1yVRQN6VCDp9_b30daDbivF5hMpfgpq0',
    fn: '/functions/v1/staff-admin',
    domain: '@staff.toothbond.clinic',
    tz: 'Africa/Cairo'
  };

  var S = {
    session: null,
    me: null,
    settings: null,
    tab: 'bookings',
    bookings: [],
    filter: 'new',
    staff: [],
    todayRows: [],
    monthRows: [],
    month: '',
    editing: null,
    archQuery: '',
    archDate: null,
    archAll: false,
    loading: false
  };

  var KEY = 'tb_staff_session_v1';
  var $ = function (id) { return document.getElementById(id); };
  var T = function (t, v) { return window.TB_I18N.t(t, v); };
  var LOC = function () { return window.TB_I18N.lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB'; };
  var esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  /* ---------------- time helpers (clinic timezone) ---------------- */
  function parts(iso) {
    var f = new Intl.DateTimeFormat('en-GB', {
      timeZone: CFG.tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short'
    });
    var o = {};
    f.formatToParts(new Date(iso)).forEach(function (p) { o[p.type] = p.value; });
    return {
      date: o.year + '-' + o.month + '-' + o.day,
      minutes: (parseInt(o.hour, 10) % 24) * 60 + parseInt(o.minute, 10),
      weekday: o.weekday
    };
  }
  function todayISO() { return parts(new Date().toISOString()).date; }
  function hhmm(iso) {
    if (!iso) { return ''; }
    var p = parts(iso);
    var h = Math.floor(p.minutes / 60), m = p.minutes % 60;
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }
  function shiftMinutes(t) {
    var bits = String(t || '10:00').split(':');
    return parseInt(bits[0], 10) * 60 + (parseInt(bits[1], 10) || 0);
  }
  function ago(iso) {
    var mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 1) { return T('just now'); }
    if (mins < 60) { return T('{n} min ago', { n: mins }); }
    var hrs = Math.round(mins / 60);
    if (hrs < 24) { return T(hrs === 1 ? '{n} hour ago' : '{n} hours ago', { n: hrs }); }
    var days = Math.round(hrs / 24);
    return T(days === 1 ? '{n} day ago' : '{n} days ago', { n: days });
  }
  function money(v) {
    var n = Number(v || 0);
    var cur = (S.settings && S.settings.currency) || 'EGP';
    return (Math.round(n * 100) / 100).toLocaleString('en-GB') + ' ' + cur;
  }
  function monthEnd(m) {
    var b = m.split('-');
    var d = new Date(Date.UTC(parseInt(b[0], 10), parseInt(b[1], 10), 0));
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  }

  function monthLabel(m) {
    var bits = m.split('-');
    var d = new Date(Date.UTC(parseInt(bits[0], 10), parseInt(bits[1], 10) - 1, 1));
    return d.toLocaleDateString(LOC(), { month: 'long', year: 'numeric', timeZone: 'UTC' });
  }

  /* ---------------- auth ---------------- */
  function saveSession(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function readSession() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
  }
  function clearSession() { try { localStorage.removeItem(KEY); } catch (e) {} }

  async function tokenCall(grant, body) {
    var res = await fetch(CFG.url + '/auth/v1/token?grant_type=' + grant, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.key },
      body: JSON.stringify(body)
    });
    var data = {};
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) {
      var msg = data.error_description || data.msg || data.message || 'Sign-in failed.';
      if (/invalid login credentials/i.test(msg)) { msg = 'Wrong login name or password.'; }
      throw new Error(msg);
    }
    return data;
  }

  async function signIn(username, password) {
    var name = String(username || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!name || !password) { throw new Error('Write your login name and password.'); }
    var j = await tokenCall('password', { email: name + CFG.domain, password: password });
    var s = {
      access_token: j.access_token,
      refresh_token: j.refresh_token,
      expires_at: Date.now() + ((j.expires_in || 3600) * 1000) - 60000,
      email: j.user && j.user.email,
      user_id: j.user && j.user.id
    };
    saveSession(s);
    S.session = s;
    return s;
  }

  async function token() {
    var s = S.session || readSession();
    if (!s) { return null; }
    S.session = s;
    if (Date.now() < s.expires_at) { return s.access_token; }
    var res = await fetch(CFG.url + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.key },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    });
    if (!res.ok) { signOut(true); throw new Error('Your session ended. Please sign in again.'); }
    var j = await res.json();
    var ns = {
      access_token: j.access_token, refresh_token: j.refresh_token,
      expires_at: Date.now() + ((j.expires_in || 3600) * 1000) - 60000, email: s.email, user_id: s.user_id
    };
    saveSession(ns);
    S.session = ns;
    return ns.access_token;
  }

  function signOut(silent) {
    var s = S.session || readSession();
    if (s && s.access_token && !silent) {
      fetch(CFG.url + '/auth/v1/logout', {
        method: 'POST',
        headers: { apikey: CFG.key, Authorization: 'Bearer ' + s.access_token }
      }).catch(function () {});
    }
    clearSession();
    rtStop();
    S.session = null; S.me = null; S.bookings = []; S.staff = []; S.todayRows = []; S.monthRows = [];
    $('appView').hidden = true;
    $('loginView').hidden = false;
    $('loginPass').value = '';
    $('loginView').classList.add('is-in');
  }

  /* ---------------- live updates ----------------
     Supabase realtime: the inbox and the attendance screens redraw themselves when
     another phone writes a row. No polling. */
  var RT = { ws: null, ref: 0, ping: null, retry: null, tries: 0, pending: null };

  function rtStop() {
    if (RT.ping) { clearInterval(RT.ping); RT.ping = null; }
    if (RT.retry) { clearTimeout(RT.retry); RT.retry = null; }
    if (RT.ws) {
      try { RT.ws.onclose = null; RT.ws.close(); } catch (e) {}
      RT.ws = null;
    }
  }

  function rtScheduleReconnect() {
    if (!S.me) { return; }
    if (RT.retry) { return; }
    RT.tries = Math.min(RT.tries + 1, 6);
    var wait = Math.min(30000, 1200 * Math.pow(2, RT.tries - 1));
    RT.retry = setTimeout(function () { RT.retry = null; rtConnect(); }, wait);
  }

  function rtRefresh() {
    if (RT.pending) { clearTimeout(RT.pending); }
    RT.pending = setTimeout(function () {
      RT.pending = null;
      if (document.querySelector('dialog[open]')) { return; }
      if (S.tab === 'bookings' || S.tab === 'day' || S.tab === 'month') { render(); }
    }, 350);
  }

  function rtConnect() {
    rtStop();
    if (!S.session || !S.session.access_token || !window.WebSocket) { return; }
    var base = CFG.url.replace('https://', 'wss://').replace('http://', 'ws://');
    var url = base + '/realtime/v1/websocket?apikey=' + encodeURIComponent(CFG.key) + '&vsn=1.0.0';
    var ws;
    try { ws = new WebSocket(url); } catch (e) { return; }
    RT.ws = ws;

    ws.onopen = function () {
      RT.tries = 0;
      var tok = S.session.access_token;
      ['tb_bookings', 'tb_attendance'].forEach(function (table) {
        RT.ref += 1;
        ws.send(JSON.stringify({
          topic: 'realtime:public:' + table,
          event: 'phx_join',
          payload: {
            config: { postgres_changes: [{ event: '*', schema: 'public', table: table }] },
            access_token: tok
          },
          ref: String(RT.ref)
        }));
      });
      RT.ping = setInterval(function () {
        if (ws.readyState === 1) {
          RT.ref += 1;
          ws.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(RT.ref) }));
        }
      }, 25000);
    };

    ws.onmessage = function (ev) {
      var msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg.event === 'postgres_changes') { rtRefresh(); return; }
      if (msg.event === 'phx_error' || msg.event === 'phx_close') { rtScheduleReconnect(); }
    };
    ws.onclose = function () { if (RT.ping) { clearInterval(RT.ping); RT.ping = null; } rtScheduleReconnect(); };
    ws.onerror = function () {};
  }

  /* ---------------- data ---------------- */
  async function api(path, opts) {
    opts = opts || {};
    var tok = await token();
    if (!tok) { throw new Error('Please sign in again.'); }
    var headers = { apikey: CFG.key, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' };
    if (opts.prefer) { headers.Prefer = opts.prefer; }
    var res = await fetch(CFG.url + '/rest/v1/' + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    var text = await res.text();
    var data = null;
    if (text) { try { data = JSON.parse(text); } catch (e) { data = text; } }
    if (!res.ok) {
      var m = (data && (data.message || data.hint || data.details)) || 'Something went wrong.';
      throw new Error(m);
    }
    return data;
  }

  async function callFn(payload) {
    var tok = await token();
    var res = await fetch(CFG.url + CFG.fn, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.key, Authorization: 'Bearer ' + tok },
      body: JSON.stringify(payload)
    });
    var data = {};
    try { data = await res.json(); } catch (e) {}
    if (!res.ok || data.error) { throw new Error(data.error || 'That did not work. Try again.'); }
    return data;
  }

  async function boot() {
    var s = readSession();
    if (!s) { signOut(true); return; }
    S.session = s;
    try {
      if (!s.user_id) { signOut(true); return; }
      var me = await api('tb_staff?select=*&id=eq.' + s.user_id);
      S.me = me && me.length ? me[0] : null;
      if (!S.me) { showNoAccess(); return; }
      S.settings = (await api('tb_settings?select=*&id=eq.1'))[0] || null;
      S.month = todayISO().slice(0, 7);
      $('loginView').hidden = true;
      $('appView').hidden = false;
      renderTabs();
      await render();
      rtConnect();
    } catch (err) {
      signOut(true);
      $('loginError').textContent = err.message || 'Please sign in again.';
    }
  }

  /* ---------------- small UI helpers ---------------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 2600);
  }
  function sheet(html) {
    var d = $('sheet');
    $('sheetForm').innerHTML = html;
    if (typeof d.showModal === 'function') { d.showModal(); } else { d.setAttribute('open', ''); }
    window.TB_I18N.applyDom($('sheetForm'));
    return $('sheetForm');
  }
  function closeSheet() {
    var d = $('sheet');
    if (typeof d.close === 'function') { d.close(); } else { d.removeAttribute('open'); }
  }
  function initials(name) {
    return String(name || '?').replace(/^(Dr\.?|Mr\.?|Mrs\.?)\s+/i, '').trim().split(/\s+/)
      .slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('');
  }
  function isDoctor() { return S.me && S.me.role === 'doctor'; }
  function isReception() { return S.me && S.me.role === 'reception'; }
  function isAssistant() { return S.me && S.me.role === 'assistant'; }

  function showNoAccess() {
    $('loginView').hidden = true;
    $('appView').hidden = false;
    renderTabs();
    $('main').innerHTML = '<div class="card"><div class="empty"><strong>This account has no access</strong>' +
      'Ask the doctor to add you to the clinic, then sign in again.</div>' +
      '<button class="btn btn-ghost btn-block" id="noAccessOut" type="button">Sign out</button></div>';
    $('noAccessOut').addEventListener('click', function () { signOut(); });
  }

  /* ---------------- shell ---------------- */
  var ICONS = {
    inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13h4l1.5 3h5L16 13h4"/><path d="M4 13 6.5 5h11L20 13v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/></svg>',
    day: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>',
    month: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16M9 14h2M13 14h2M9 17h2"/></svg>',
    folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4l1.8 2.2h8.2A1.5 1.5 0 0 1 20 9.7V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    team: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="9" r="3"/><path d="M3 19c0-3 2.7-5 6-5s6 2 6 5"/><circle cx="17.5" cy="10.5" r="2.2"/><path d="M15.5 19c.2-2.4 1.8-4 4-4"/></svg>'
  };

  function renderTabs() {
    var tabs = [{ id: 'bookings', label: 'Bookings', icon: 'inbox' }];
    if (!isReception()) {
      tabs.push({ id: 'day', label: 'My day', icon: 'day' });
      tabs.push({ id: 'month', label: 'Month', icon: 'month' });
    }
    if (isDoctor()) {
      tabs.push({ id: 'records', label: 'Clinic day', icon: 'month' });
      tabs.push({ id: 'archive', label: 'Archive', icon: 'folder' });
      tabs.push({ id: 'team', label: 'Team', icon: 'team' });
    }
    var bar = $('tabbar');
    bar.innerHTML = tabs.map(function (t) {
      return '<button class="tab' + (S.tab === t.id ? ' is-on' : '') + '" type="button" data-tab="' + t.id + '">' +
        ICONS[t.icon] + '<span>' + t.label + '</span></button>';
    }).join('');
    Array.prototype.forEach.call(bar.querySelectorAll('.tab'), function (b) {
      b.addEventListener('click', function () {
        S.tab = b.getAttribute('data-tab');
        S.editing = null;
        renderTabs();
        render();
      });
    });
    var who = $('whoBtn');
    if (S.me) {
      who.textContent = S.me.full_name;
      who.hidden = false;
    } else { who.hidden = true; }
    window.TB_I18N.applyDom(bar);
  }

  async function render() {
    if (!S.me) { return; }
    var main = $('main');
    try {
      if (isReception() && S.tab !== 'bookings') { S.tab = 'bookings'; renderTabs(); }
      if (S.tab === 'bookings') { await viewBookings(main); }
      else if (S.tab === 'day') { await viewDay(main); }
      else if (S.tab === 'month') { await viewMonth(main); }
      else if (S.tab === 'records' && isDoctor()) { await viewRecords(main); }
      else if (S.tab === 'archive' && isDoctor()) { await viewArchive(main); }
      else if (S.tab === 'team' && isDoctor()) { await viewTeam(main); }
      window.TB_I18N.applyDom(main);
    } catch (err) {
      main.innerHTML = '<div class="card"><p class="error">' + esc(err.message) + '</p></div>';
    }
  }

  /* ---------------- bookings ---------------- */
  async function viewBookings(main) {
    var rows = await api('tb_bookings?select=*&order=created_at.desc&limit=200');
    S.bookings = rows || [];
    var counts = { new: 0, confirmed: 0, done: 0, cancelled: 0 };
    S.bookings.forEach(function (b) { if (counts[b.status] != null) { counts[b.status]++; } });
    var f = S.filter;
    var list = S.bookings.filter(function (b) {
      if (f === 'all') { return true; }
      if (f === 'open') { return b.status === 'new' || b.status === 'confirmed'; }
      return b.status === f;
    });

    var chips = [['new', T('New'), counts.new], ['confirmed', T('Confirmed'), counts.confirmed],
      ['done', T('Seen'), counts.done], ['all', T('All'), S.bookings.length]];

    main.innerHTML =
      '<div class="page-head"><div><h2>Bookings</h2>' +
      '<div class="page-sub">Every request from the website lands here.</div></div>' +
      (isDoctor() ? '<button class="btn btn-ghost btn-sm" type="button" id="auditBtn">' + esc(T('History')) + '</button>' : '') + '</div>' +
      '<div class="chips">' + chips.map(function (c) {
        return '<button class="chip' + (f === c[0] ? ' is-on' : '') + '" type="button" data-filter="' + c[0] + '">' +
          c[1] + ' <span style="opacity:.6">' + c[2] + '</span></button>';
      }).join('') + '</div>' +
      (list.length ? list.map(bookingCard).join('') :
        '<div class="card"><div class="empty"><strong>' + esc(T('Nothing here yet')) + '</strong>' +
        esc(f === 'new' ? T('New booking requests will appear the moment a patient sends the form.') : T('No bookings in this list.')) +
        '</div></div>');

    Array.prototype.forEach.call(main.querySelectorAll('[data-filter]'), function (b) {
      b.addEventListener('click', function () {
        S.filter = b.getAttribute('data-filter');
        render();
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-confirm]'), function (btn) {
      btn.addEventListener('click', function () { confirmSheet(btn.getAttribute('data-confirm')); });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-edit]'), function (btn) {
      btn.addEventListener('click', function () { editBookingSheet(btn.getAttribute('data-edit')); });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-del]'), function (btn) {
      btn.addEventListener('click', async function () {
        var id = btn.getAttribute('data-del');
        var row = S.bookings.filter(function (x) { return x.id === id; })[0];
        if (!confirm(T('Delete the request from {name} for good?', { name: row ? row.patient_name : '' }))) { return; }
        try {
          await api('tb_bookings?id=eq.' + id, { method: 'DELETE', prefer: 'return=minimal' });
          await audit('delete', 'booking', id, row ? row.patient_name : '');
          toast(T('Request deleted.'));
          await render();
        } catch (err) { toast(err.message); }
      });
    });
    var auditBtn = $('auditBtn');
    if (auditBtn) { auditBtn.addEventListener('click', auditSheet); }
    Array.prototype.forEach.call(main.querySelectorAll('[data-status]'), function (b) {
      b.addEventListener('click', async function () {
        var id = b.getAttribute('data-id');
        var st = b.getAttribute('data-status');
        b.disabled = true;
        try {
          await api('tb_bookings?id=eq.' + id, {
            method: 'PATCH',
            prefer: 'return=minimal',
            body: { status: st, handled_by: S.me.id, handled_at: new Date().toISOString() }
          });
          var who = S.bookings.filter(function (x) { return x.id === id; })[0];
          await audit(st === 'done' ? 'seen' : st === 'confirmed' ? 'confirm' : 'cancel', 'booking', id,
            who ? who.patient_name + ' · ' + (who.preferred_date ? dayLabel(who.preferred_date) : '') + (who.preferred_time ? ' ' + who.preferred_time : '') : '');
          toast(st === 'done' ? T('Booking marked as seen.') : st === 'confirmed' ? T('Booking confirmed.') : T('Booking cancelled.'));
          await render();
        } catch (err) {
          b.disabled = false;
          toast(err.message);
        }
      });
    });
  }

  async function audit(action, entity, entityId, detail) {
    if (!S.me) { return; }
    try {
      await api('tb_audit', {
        method: 'POST', prefer: 'return=minimal',
        body: { actor_id: S.me.id, actor_name: S.me.full_name, actor_role: S.me.role, action: action, entity: entity, entity_id: entityId, detail: detail || null }
      });
    } catch (e) {}
  }

  function dayLabel(iso) {
    if (!iso) { return ''; }
    var d = new Date(iso + 'T12:00:00Z');
    if (isNaN(d.getTime())) { return iso; }
    return d.toLocaleDateString(LOC(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  }

  function dayOptions(selected, from, to) {
    from = typeof from === 'number' ? from : 0;
    to = typeof to === 'number' ? to : 90;
    var parts = [];
    var have = {};
    var base = new Date();
    base.setHours(0, 0, 0, 0);
    var isoOf = function (d) {
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    };
    var push = function (iso, text) {
      if (have[iso]) { return; }
      have[iso] = true;
      parts.push('<option value="' + iso + '"' + (selected === iso ? ' selected' : '') + '>' + esc(text) + '</option>');
    };
    if (!selected) {
      parts.push('<option value="" selected>' + esc(T('Choose a day')) + '</option>');
    } else {
      var inRange = false;
      for (var k = from; k <= to; k++) {
        if (isoOf(new Date(base.getTime() + k * 86400000)) === selected) { inRange = true; break; }
      }
      if (!inRange) { push(selected, dayLabel(selected)); }
    }
    for (var i = from; i <= to; i++) {
      var d = new Date(base.getTime() + i * 86400000);
      var text = d.toLocaleDateString(LOC(), { weekday: 'long', day: 'numeric', month: 'long' });
      if (i === 0) { text = T('Today') + ' \u00b7 ' + text; }
      if (i === 1) { text = T('Tomorrow') + ' \u00b7 ' + text; }
      if (i === -1) { text = T('Yesterday') + ' \u00b7 ' + text; }
      push(isoOf(d), text);
    }
    return parts.join('');
  }

  function bookingCard(b) {
    var dayTxt = b.preferred_date ? dayLabel(b.preferred_date) : (b.preferred_day_text || '');
    var statusText = b.status === 'done' ? T('Seen') : b.status === 'new' ? T('New') : b.status === 'confirmed' ? T('Confirmed') : T('Cancelled');
    var pill = '<span class="pill pill-' + esc(b.status) + '">' + esc(statusText) + '</span>';
    var waText = 'Hello ' + b.patient_name + ', this is Tooth Bond clinic about your appointment request.';
    var wa = 'https://wa.me/' + String(b.phone || '').replace(/[^\d]/g, '').replace(/^0/, '20') +
      '?text=' + encodeURIComponent(waText);
    var actions = [];
    if (b.status !== 'confirmed' && b.status !== 'done') {
      actions.push('<button class="btn btn-gold btn-sm" type="button" data-confirm="' + esc(b.id) + '">' + esc(T('Confirm')) + '</button>');
    }
    actions.push('<button class="btn btn-ghost btn-sm" type="button" data-edit="' + esc(b.id) + '">' + esc(T('Edit')) + '</button>');
    if (b.status !== 'done') {
      actions.push('<button class="btn btn-ghost btn-sm" type="button" data-status="done" data-id="' + esc(b.id) + '">' + esc(T('Mark seen')) + '</button>');
    }
    if (b.status !== 'cancelled' && b.status !== 'done') {
      actions.push('<button class="btn btn-ghost btn-sm" type="button" data-status="cancelled" data-id="' + esc(b.id) + '">' + esc(T('Cancel')) + '</button>');
    }
    if (isDoctor()) {
      actions.push('<button class="btn btn-danger btn-sm" type="button" data-del="' + esc(b.id) + '">' + esc(T('Delete')) + '</button>');
    }
    return '<article class="card booking">' +
      '<div class="booking-top"><div><div class="booking-name">' + esc(b.patient_name) + '</div>' +
      '<div class="when">' + esc(T('Received')) + ' ' + esc(ago(b.created_at)) + '</div></div>' + pill + '</div>' +
      '<div class="booking-meta">' +
      '<span>' + esc(T('Phone')) + ' <b><a class="num" href="tel:' + esc(b.phone) + '">' + esc(b.phone) + '</a></b></span>' +
      '<span>' + esc(T('Needs')) + ' <b>' + esc(b.service ? T(b.service) : T('Check-up')) + '</b></span>' +
      '<span>' + esc(T('Wants')) + ' <b>' + esc(dayTxt) + '</b>' + (b.preferred_time ? ' · ' + esc(T(b.preferred_time)) : '') + '</span>' +
      '</div>' +
      (b.notes ? '<div class="booking-notes">' + esc(b.notes) + '</div>' : '') +
      '<div class="booking-actions">' +
      '<a class="btn btn-ghost btn-sm" href="tel:' + esc(b.phone) + '">' + esc(T('Call')) + '</a>' +
      '<a class="btn btn-ghost btn-sm" href="' + esc(wa) + '" target="_blank" rel="noopener">' + esc(T('WhatsApp')) + '</a>' +
      actions.join('') + '</div></article>';
  }

  /* ---------------- editing and confirming a request ---------------- */
  function bookingMessage(b, changed) {
    var day = b.preferred_date ? dayLabel(b.preferred_date) : (b.preferred_day_text || '');
    var time = b.preferred_time || '';
    var when = day + (time ? ' · ' + T(time) : '');
    if (changed) {
      var was = (b.orig_date ? dayLabel(b.orig_date) : '') + (b.orig_time ? ' · ' + T(b.orig_time) : '');
      return T('Hello {name}, your appointment at Tooth Bond is confirmed for {when}. The time was changed from {was}. Please reply if this works for you.',
        { name: b.patient_name, when: when, was: was });
    }
    return T('Hello {name}, your appointment at Tooth Bond is confirmed for {when}. Please reply if this works for you.',
      { name: b.patient_name, when: when });
  }

  function waLink(phone, text) {
    var digits = String(phone || '').replace(/[^\d]/g, '').replace(/^0/, '20');
    return 'https://wa.me/' + digits + '?text=' + encodeURIComponent(text);
  }

  function editBookingSheet(id) {
    var b = S.bookings.filter(function (x) { return x.id === id; })[0];
    if (!b) { return; }
    var form = sheet(
      '<h3>' + esc(T('Change the request')) + '</h3><p class="lede">' + esc(b.patient_name) + ' · ' + esc(T('Phone')) + ' ' + esc(b.phone) + '</p>' +
      '<div class="field-row"><label class="field"><span>' + esc(T('Preferred day')) + '</span>' +
      '<select name="day">' + dayOptions(b.preferred_date) + '</select></label>' +
      '<label class="field"><span>' + esc(T('Preferred time')) + '</span>' +
      '<select name="time">' + ['Any time', 'Morning', 'Afternoon', 'Evening'].map(function (t) {
        return '<option value="' + esc(t) + '"' + (b.preferred_time === t ? ' selected' : '') + '>' + esc(T(t)) + '</option>';
      }).join('') + '</select></label></div>' +
      '<label class="field"><span>' + esc(T('Anything we should know?')) + '</span>' +
      '<textarea name="notes" rows="3">' + esc(b.notes || '') + '</textarea></label>' +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>' +
      '<button class="btn btn-primary btn-block" type="submit">' + esc(T('Save')) + '</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      var day = form.elements.day.value || null;
      var time = form.elements.time.value;
      var patch = {
        preferred_date: day,
        preferred_time: time,
        preferred_day_text: day ? dayLabel(day) : null,
        notes: form.elements.notes.value.trim() || null,
        edited_at: new Date().toISOString()
      };
      if (!b.orig_date && !b.orig_time && ((day && day !== b.preferred_date) || (time && time !== b.preferred_time))) {
        patch.orig_date = b.preferred_date;
        patch.orig_time = b.preferred_time;
      }
      try {
        await api('tb_bookings?id=eq.' + id, { method: 'PATCH', prefer: 'return=minimal', body: patch });
        await audit('edit', 'booking', id, b.patient_name + ' · ' + (b.preferred_date ? dayLabel(b.preferred_date) : '') + ' ' + (b.preferred_time || '') +
          (day && day !== b.preferred_date ? ' → ' + day + ' ' + (time || '') : (time && time !== b.preferred_time ? ' → ' + time : '')));
        closeSheet();
        toast(T('Request saved.'));
        await render();
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
  }

  function confirmSheet(id) {
    var b = S.bookings.filter(function (x) { return x.id === id; })[0];
    if (!b) { return; }
    var changed = Boolean(b.orig_date || b.orig_time);
    var text = bookingMessage(b, changed);
    var form = sheet(
      '<h3>' + esc(T('Confirm this booking')) + '</h3>' +
      '<p class="lede">' + esc(T('The message is written. Send it to the patient on WhatsApp with one tap, then the booking is confirmed.')) + '</p>' +
      '<div class="booking-notes" style="margin-bottom:14px" dir="auto">' + esc(text) + '</div>' +
      (changed ? '<p class="warn-band" style="margin-bottom:12px">' + esc(T('The time was changed, so the message says so.')) + '</p>' : '') +
      '<div style="display:grid;gap:8px">' +
      '<a class="btn btn-gold btn-block" id="waSend" href="' + esc(waLink(b.phone, text)) + '" target="_blank" rel="noopener">' + esc(T('Send on WhatsApp and confirm')) + '</a>' +
      '<button class="btn btn-ghost btn-block" type="button" id="confirmOnly">' + esc(T('Confirm without sending')) + '</button>' +
      '<button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>' +
      '</div>'
    );
    var done = false;
    async function markConfirmed() {
      if (done) { return; }
      done = true;
      try {
        await api('tb_bookings?id=eq.' + id, {
          method: 'PATCH', prefer: 'return=minimal',
          body: { status: 'confirmed', handled_by: S.me.id, handled_at: new Date().toISOString() }
        });
        await audit('confirm', 'booking', id, b.patient_name + ' · ' + (b.preferred_date ? dayLabel(b.preferred_date) : '') + ' ' + (b.preferred_time || '') +
          (changed ? ' (time changed from ' + (b.orig_date || b.preferred_date) + ' ' + (b.orig_time || b.preferred_time) + ')' : ''));
        toast(T('Booking confirmed.'));
        closeSheet();
        await render();
      } catch (err) { done = false; toast(err.message); }
    }
    form.querySelector('#waSend').addEventListener('click', function () { markConfirmed(); });
    form.querySelector('#confirmOnly').addEventListener('click', function () { markConfirmed(); });
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
  }

  /* ---------------- my day ---------------- */
  function myLateMinutes(row) {
    if (!row || !row.arrived_at) { return 0; }
    var mins = Math.max(0, parts(row.arrived_at).minutes - shiftMinutes(S.me.shift_start));
    return mins > Number(S.me.grace_minutes || 0) ? mins : 0;
  }

  async function viewDay(main) {
    var today = todayISO();
    var mine = (await api('tb_attendance?select=*&work_date=eq.' + today)) || [];
    var myRow = null;
    mine.forEach(function (r) { if (r.user_id === S.me.id) { myRow = r; } });
    if (!isDoctor() && mine.length && !myRow) { myRow = mine[0]; }

    var rows = [];
    if (isDoctor()) {
      S.staff = (await api('tb_staff?select=*&order=full_name.asc')) || [];
      rows = (await api('tb_attendance?select=*&work_date=eq.' + today)) || [];
      S.todayRows = rows;
    }

    var late = myLateMinutes(myRow);
    var state = T('Not marked yet');
    if (myRow && myRow.status === 'absent') { state = T('Marked absent today'); }
    else if (myRow && myRow.left_at) { state = T('Left at {time}', { time: hhmm(myRow.left_at) }); }
    else if (myRow && myRow.arrived_at) { state = T('Here since {time}', { time: hhmm(myRow.arrived_at) }); }

    var shift = String(S.me.shift_start || '10:00').slice(0, 5);
    var dateLine = new Date().toLocaleDateString(LOC(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: CFG.tz });
    var html;

    if (isDoctor()) {
      /* The doctor supervises: she does not clock in or out. */
      html = '<div class="page-head"><div><h2>' + esc(T('My day')) + '</h2><div class="page-sub">' + esc(dateLine) +
        ' · ' + esc(T('You supervise. Your own hours are not recorded.')) + '</div></div></div>';
    } else {
      html = '<div class="page-head"><div><h2>' + esc(T('My day')) + '</h2><div class="page-sub">' + esc(dateLine) +
        ' · ' + esc(T('your shift starts {time}', { time: shift })) + '</div></div></div>' +
        '<div class="card"><div class="stamp-grid">' +
        stampBtn('arrived', T('I have arrived'), T('Record the time you came in'), myRow && myRow.arrived_at) +
        stampBtn('left', T('I am leaving'), T('Record the time you go home'), myRow && myRow.left_at) +
        stampBtn('absent', T('I am absent today'), T('Mark the day as not worked'), myRow && myRow.status === 'absent') +
        '</div>' +
        '<div class="today-row" style="margin-top:14px;border-top:1px solid var(--line);padding-top:14px">' +
        '<div><div class="who-name">' + esc(state) + '</div>' +
        '<div class="muted">' + esc(late > 0 ? T('Late by {n} min', { n: late }) : (myRow && myRow.arrived_at ? T('On time') : T('Nothing recorded today'))) + '</div></div>' +
        (late > 0 ? '<span class="pill pill-late">' + esc(T('{n} min late', { n: late })) + '</span>' : '') +
        '</div></div>' +
        '<div class="note-band">' + esc(T('Times are stamped by the clinic system the moment you press. If you press by mistake, press the right button again.')) + '</div>';
    }

    if (isDoctor()) {
      var present = 0, absent = 0, notMarked = 0;
      var team = S.staff.filter(function (s) { return s.is_active && s.role !== 'doctor'; });
      team.forEach(function (s) {
        var r = null;
        rows.forEach(function (x) { if (x.user_id === s.id) { r = x; } });
        if (!r || (!r.arrived_at && r.status !== 'absent')) { notMarked++; }
        else if (r.status === 'absent') { absent++; }
        else { present++; }
      });
      html += '<div class="section-title">' + esc(T('Today in the clinic')) + '</div>' +
        '<div class="stat-grid" style="margin-bottom:14px">' +
        stat(T('Here'), present) + stat(T('Absent'), absent) + stat(T('Not marked'), notMarked) +
        stat(T('Team'), team.length) + '</div>' +
        '<div class="card">' + (team.length ? '' : '<div class="empty">' + esc(T('No assistants yet.')) + '</div>') + S.staff.map(function (s) {
          if (!s.is_active || s.role === 'doctor') { return ''; }
          var r = null;
          rows.forEach(function (x) { if (x.user_id === s.id) { r = x; } });
          var detail = T('Not marked yet');
          var pill = '<span class="pill">' + esc(T('waiting')) + '</span>';
          if (r && r.status === 'absent') { detail = T('Absent'); pill = '<span class="pill pill-absent">' + esc(T('absent')) + '</span>'; }
          else if (r && r.arrived_at) {
            detail = T('Came {time}', { time: hhmm(r.arrived_at) }) + (r.left_at ? ' · ' + T('left {time}', { time: hhmm(r.left_at) }) : '');
            pill = '<span class="pill pill-present">' + esc(T('present')) + '</span>';
          }
          return '<div class="today-row"><div><div class="who-name">' + esc(s.full_name) + '</div>' +
            '<div class="muted">' + esc(detail) + '</div></div>' + pill + '</div>';
        }).join('') + '</div>';
    }

    main.innerHTML = html;
    Array.prototype.forEach.call(main.querySelectorAll('[data-stamp]'), function (b) {
      b.addEventListener('click', async function () {
        var action = b.getAttribute('data-stamp');
        b.disabled = true;
        try {
          var res = await api('rpc/tb_stamp', { method: 'POST', body: { p_action: action } });
          var row = Array.isArray(res) ? res[0] : res;
          var msg = action === 'arrived' ? T('Arrived at {time}', { time: hhmm(row && row.arrived_at) })
            : action === 'left' ? T('Leaving at {time}', { time: hhmm(row && row.left_at) })
            : T('Marked absent for today.');
          toast(msg);
          await render();
        } catch (err) {
          b.disabled = false;
          toast(err.message);
        }
      });
    });
  }

  function stampBtn(action, label, sub, done) {
    var ic = action === 'arrived'
      ? '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5 9 17.5 20 6.5"/></svg>'
      : action === 'left'
        ? '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 5h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-4M10 8l4 4-4 4M14 12H4"/></svg>'
        : '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    return '<button class="stamp-btn ' + action + (done ? ' is-done' : '') + '" type="button" data-stamp="' + action + '">' +
      '<span class="ic">' + ic + '</span><span><span class="lbl">' + label + '</span>' +
      '<span class="sub">' + (done ? 'Recorded' : sub) + '</span></span></button>';
  }

  function stat(k, v, unit) {
    return '<div class="stat"><div class="k">' + esc(k) + '</div><div class="v">' + esc(v) +
      (unit ? '<small>' + esc(unit) + '</small>' : '') + '</div></div>';
  }

  /* ---------------- month ---------------- */
  function monthSummary(person, rows, month, workDays, today) {
    var bits = month.split('-');
    var y = parseInt(bits[0], 10), m = parseInt(bits[1], 10);
    var days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    var byDate = {};
    rows.forEach(function (r) { if (r.user_id === person.id) { byDate[r.work_date] = r; } });
    var out = { present: 0, absent: 0, lateTimes: 0, lateMinutes: 0, chargeable: 0, days: [] };
    /* Do not invent absences for days before the person was added to the clinic. */
    var startISO = person.created_at ? parts(person.created_at).date : '0000-01-01';
    for (var d = 1; d <= days; d++) {
      var iso = y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      var wd = new Date(iso + 'T12:00:00Z').getUTCDay();
      if (workDays.indexOf(wd) === -1) { continue; }
      if (iso > today) { continue; }
      var r = byDate[iso];
      if (r && r.status === 'absent') {
        out.absent++;
        out.days.push({ date: iso, state: 'absent', late: 0 });
        continue;
      }
      if (r && r.arrived_at) {
        out.present++;
        var mins = Math.max(0, parts(r.arrived_at).minutes - shiftMinutes(person.shift_start));
        var grace = Number(person.grace_minutes || 0);
        var late = mins > grace;
        if (late) {
          out.lateTimes++;
          out.lateMinutes += mins;
          out.chargeable += mins - grace;
        }
        out.days.push({ date: iso, state: late ? 'late' : 'present', late: mins, in: hhmm(r.arrived_at), out: hhmm(r.left_at) });
        continue;
      }
      if (iso === today) { continue; }
      if (iso < startISO) { continue; }
      out.absent++;
      out.days.push({ date: iso, state: 'absent', late: 0 });
    }
    out.deduction = out.chargeable * Number(person.late_rate_per_minute || 0) +
      out.absent * Number(person.absence_rate_per_day || 0);
    return out;
  }

  async function viewMonth(main) {
    var month = S.month || todayISO().slice(0, 7);
    S.month = month;
    var from = month + '-01';
    var to = monthEnd(month);
    if (isDoctor()) {
      S.staff = (await api('tb_staff?select=*&order=full_name.asc')) || [];
    } else {
      S.staff = [S.me];
    }
    S.monthRows = (await api('tb_attendance?select=*&work_date=gte.' + from + '&work_date=lte.' + to)) || [];
    var workDays = (S.settings && S.settings.work_days) || [0, 1, 2, 3, 4];
    var today = todayISO();
    /* Assistants only: the doctor supervises and is not on the attendance list. */
    var people = S.staff.filter(function (s) {
      if (s.role === 'doctor') { return false; }
      if (s.is_active) { return true; }
      return S.monthRows.some(function (r) { return r.user_id === s.id; });
    });

    var body = people.map(function (p) {
      var sum = monthSummary(p, S.monthRows, month, workDays, today);
      var rateLate = Number(p.late_rate_per_minute || 0);
      var rateAbsent = Number(p.absence_rate_per_day || 0);
      var calcBits = [];
      if (sum.chargeable > 0) { calcBits.push(T('{n} min late × {rate}', { n: sum.chargeable, rate: money(rateLate) })); }
      if (sum.absent > 0) { calcBits.push(T('{n} day(s) × {rate}', { n: sum.absent, rate: money(rateAbsent) })); }
      var rulesMissing = (rateLate === 0 && rateAbsent === 0);
      var dayList = !isDoctor() ? '<div class="day-list">' + sum.days.map(function (d) {
        var lbl = d.state === 'absent' ? T('Absent') : (d.state === 'late' ? T('Late {n} min', { n: d.late }) : T('Present'));
        var time = d.in ? d.in + (d.out ? ' – ' + d.out : '') : '';
        return '<div class="day-item"><span>' + esc(new Date(d.date + 'T12:00:00Z').toLocaleDateString(LOC(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })) + '</span>' +
          '<span class="muted">' + esc(time) + '</span><span>' + esc(lbl) + '</span></div>';
      }).join('') + '</div>' : '';

      return '<article class="card">' +
        '<div class="staff-head"><div style="display:flex;gap:10px;align-items:center">' +
        '<span class="avatar">' + esc(initials(p.full_name)) + '</span>' +
        '<div><div class="staff-name">' + esc(p.full_name) + '</div>' +
        '<div class="muted">' + esc(p.role === 'doctor' ? T('Doctor') : p.role === 'reception' ? T('Reception') : T('Assistant')) + ' · ' + esc(T('shift {time}', { time: String(p.shift_start).slice(0, 5) })) + '</div></div></div></div>' +
        '<div class="stat-grid" style="margin-top:12px">' +
        stat(T('Days present'), sum.present) + stat(T('Days absent'), sum.absent) +
        stat(T('Times late'), sum.lateTimes) + stat(T('Minutes late'), sum.lateMinutes, T('min')) + '</div>' +
        '<div class="deduct"><div class="k" style="font-size:.72rem;letter-spacing:.06em;text-transform:uppercase;color:#8a5a20;font-weight:700">' + esc(T('Deduction this month')) + '</div>' +
        '<div class="amt">' + esc(money(sum.deduction)) + '</div>' +
        '<div class="calc">' + esc(calcBits.length ? calcBits.join('  +  ') : (rulesMissing ? T('No deduction rules set for this person yet.') : T('Nothing to deduct.'))) + '</div></div>' +
        dayList + '</article>';
    }).join('');

    main.innerHTML =
      '<div class="page-head"><div><h2>' + esc(T('Month')) + '</h2><div class="page-sub">' + esc(monthLabel(month)) +
      ' · ' + esc(T('working days')) + ' ' + esc(workDays.map(function (d) { return T(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]); }).join(', ')) +
      '</div></div></div>' +
      '<div class="card card-tight month-nav">' +
      '<button class="btn btn-ghost btn-sm" type="button" id="monPrev" aria-label="Previous month">&#8249;</button>' +
      '<div class="month-name">' + esc(monthLabel(month)) + '</div>' +
      '<button class="btn btn-ghost btn-sm" type="button" id="monNext" aria-label="Next month">&#8250;</button></div>' +
      (rulesMissingNote(people) ) +
      body;

    function monShift(delta) {
      var b = month.split('-');
      var d = new Date(Date.UTC(parseInt(b[0], 10), parseInt(b[1], 10) - 1 + delta, 1));
      S.month = d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
      render();
    }
    $('monPrev').addEventListener('click', function () { monShift(-1); });
    $('monNext').addEventListener('click', function () { monShift(1); });
  }

  function rulesMissingNote(people) {
    var missing = people.filter(function (p) { return Number(p.late_rate_per_minute || 0) === 0 && Number(p.absence_rate_per_day || 0) === 0; });
    if (!missing.length || !isDoctor()) { return ''; }
    return '<div class="warn-band" style="margin-bottom:14px">' +
      esc(T('Deduction rules are not set for {names}. Open Team, choose the person, and add the late and absence rates.',
        { names: missing.map(function (p) { return p.full_name; }).join(', ') })) + '</div>';
  }


  /* ---------------- case archive (doctor) ---------------- */
  async function viewArchive(main) {
    var records = (await api('tb_records?select=*&order=visit_date.desc')) || [];
    S.records = records;
    var photos = (await api('tb_record_photos?select=id,record_id')) || [];
    var counts = {};
    photos.forEach(function (p) { counts[p.record_id] = (counts[p.record_id] || 0) + 1; });

    var q = (S.archQuery || '').trim().toLowerCase();
    var digits = q.replace(/[^\d]/g, '');
    var matches = function (r) {
      if (!q) { return true; }
      var name = (r.patient_name || '').toLowerCase();
      var phone = (r.phone || '').replace(/[^\d]/g, '');
      var title = (r.case_title || '').toLowerCase();
      return name.indexOf(q) >= 0 || title.indexOf(q) >= 0 || (digits.length >= 3 && phone.indexOf(digits) >= 0);
    };

    var head = '<div class="page-head"><div><h2>' + esc(T('Case archive')) + '</h2>' +
      '<div class="page-sub">' + esc(T('Every case the clinic has seen, by day or by search.')) + '</div></div>' +
      '<button class="btn btn-primary btn-sm" type="button" id="addRecordBtn">' + esc(T('Add a case')) + '</button></div>' +
      '<div class="card card-tight"><input id="archSearch" type="search" value="' + esc(S.archQuery || '') +
      '" placeholder="' + esc(T('Search by name or phone')) + '" autocomplete="off"></div>';

    var body = '';
    if (q) {
      var hits = records.filter(matches);
      body = '<div class="section-title">' + esc(T('{n} cases found', { n: String(hits.length) })) + '</div>' +
        (hits.length ? hits.map(function (r) { return archiveCaseRow(r, counts[r.id] || 0); }).join('') :
          '<div class="card"><div class="empty">' + esc(T('No case matches that name or number.')) + '</div></div>');
    } else if (S.archDate) {
      var dayCases = records.filter(function (r) { return r.visit_date === S.archDate; });
      body = '<div class="section-title" style="display:flex;justify-content:space-between;align-items:center">' +
        '<span>' + esc(dayLabel(S.archDate)) + '</span>' +
        '<button class="btn btn-ghost btn-sm" type="button" id="archBack">' + esc(T('All days')) + '</button></div>' +
        (dayCases.length ? dayCases.map(function (r) { return archiveCaseRow(r, counts[r.id] || 0); }).join('') :
          '<div class="card"><div class="empty">' + esc(T('No case on this date.')) + '</div></div>');
    } else if (S.archAll) {
      body = '<div class="section-title" style="display:flex;justify-content:space-between;align-items:center">' +
        '<span>' + esc(T('Every case')) + '</span>' +
        '<button class="btn btn-ghost btn-sm" type="button" id="archByDay">' + esc(T('By day')) + '</button></div>' +
        (records.length ? records.map(function (r) { return archiveCaseRow(r, counts[r.id] || 0, true); }).join('') :
          '<div class="card"><div class="empty">' + esc(T('No cases yet.')) + '</div></div>');
    } else {
      var byDay = {};
      records.forEach(function (r) { (byDay[r.visit_date] = byDay[r.visit_date] || []).push(r); });
      var days = Object.keys(byDay).sort().reverse();
      body = '<div class="section-title" style="display:flex;justify-content:space-between;align-items:center">' +
        '<span>' + esc(T('Days')) + '</span>' +
        '<button class="btn btn-ghost btn-sm" type="button" id="archAllBtn">' + esc(T('Every case')) + '</button></div>' +
        (days.length ? '<div class="card card-tight">' + days.map(function (d) {
          var n = byDay[d].length;
          return '<button class="day-line arch-folder" type="button" data-archday="' + esc(d) + '">' +
            '<span class="who-name">' + esc(dayLabel(d)) + '</span>' +
            '<span class="muted">' + esc(T('{n} cases', { n: String(n) })) + '</span>' +
            '<span class="arch-chev">&#8250;</span></button>';
        }).join('') + '</div>' : '<div class="card"><div class="empty">' + esc(T('No cases yet.')) + '</div></div>');
    }

    main.innerHTML = head + body;
    window.TB_I18N.applyDom(main);

    var search = $('archSearch');
    if (search) {
      search.addEventListener('input', function () {
        S.archQuery = search.value;
        var pos = search.selectionStart;
        render().then(function () {
          var again = $('archSearch');
          if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (e) {} }
        });
      });
    }
    var addBtn = $('addRecordBtn');
    if (addBtn) { addBtn.addEventListener('click', function () { recordSheet(null, null); }); }
    var back = $('archBack');
    if (back) { back.addEventListener('click', function () { S.archDate = null; render(); }); }
    var allBtn = $('archAllBtn');
    if (allBtn) { allBtn.addEventListener('click', function () { S.archAll = true; render(); }); }
    var byDay = $('archByDay');
    if (byDay) { byDay.addEventListener('click', function () { S.archAll = false; render(); }); }
    Array.prototype.forEach.call(main.querySelectorAll('[data-archday]'), function (b) {
      b.addEventListener('click', function () { S.archDate = b.getAttribute('data-archday'); render(); });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-opencase]'), function (b) {
      b.addEventListener('click', function () { recordSheet(b.getAttribute('data-opencase'), null); });
    });
  }

  function archiveCaseRow(r, photoCount, showDate) {
    return '<button class="card card-tight case-row" type="button" data-opencase="' + esc(r.id) + '">' +
      '<div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline">' +
      '<strong>' + esc(r.patient_name) + '</strong>' +
      '<span class="muted">' + esc(showDate ? dayLabel(r.visit_date) : (r.case_title || T('Case'))) + '</span></div>' +
      '<div class="muted" style="font-size:.85rem;margin-top:4px">' +
      (showDate ? esc(r.case_title || T('Case')) + ' · ' : '') +
      (photoCount ? esc(T('{n} photos', { n: String(photoCount) })) : esc(T('No photos'))) +
      (r.phone ? ' · <span class="num">' + esc(r.phone) + '</span>' : '') + '</div></button>';
  }

  /* ---------------- clinic day (doctor) ---------------- */
  async function viewRecords(main) {
    var month = S.recMonth || todayISO().slice(0, 7);
    S.recMonth = month;
    var from = month + '-01', to = monthEnd(month);
    var records = (await api('tb_records?select=*&visit_date=gte.' + from + '&visit_date=lte.' + to + '&order=visit_date.desc')) || [];
    var books = (await api('tb_bookings?select=id,patient_name,phone,preferred_date,preferred_time,service,status&preferred_date=gte.' + from + '&preferred_date=lte.' + to)) || [];
    S.records = records;

    var counts = {}, bookCounts = {};
    records.forEach(function (r) { counts[r.visit_date] = (counts[r.visit_date] || 0) + 1; });
    books.forEach(function (b) { if (b.preferred_date) { bookCounts[b.preferred_date] = (bookCounts[b.preferred_date] || 0) + 1; } });

    var bits = month.split('-'), y = parseInt(bits[0], 10), m = parseInt(bits[1], 10);
    var first = new Date(Date.UTC(y, m - 1, 1));
    var daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    var lead = first.getUTCDay();
    var today = todayISO();
    var sel = S.recDate || (month === today.slice(0, 7) ? today : null);

    var cells = [];
    for (var i = 0; i < lead; i++) { cells.push('<span class="cal-cell is-empty"></span>'); }
    for (var d = 1; d <= daysInMonth; d++) {
      var iso = y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      var n = counts[iso] || 0;
      cells.push('<button class="cal-cell' + (iso === today ? ' is-today' : '') + (iso === sel ? ' is-sel' : '') + '" type="button" data-date="' + iso + '">' +
        '<span class="cal-n">' + d + '</span>' +
        (n ? '<span class="cal-c">' + n + '</span>' : '') + '</button>');
    }

    var dayRecords = sel ? records.filter(function (r) { return r.visit_date === sel; }) : [];
    var dayBooks = sel ? books.filter(function (b) { return b.preferred_date === sel && b.status !== 'cancelled'; }) : [];

    main.innerHTML =
      '<div class="page-head"><div><h2>' + esc(T('Clinic day')) + '</h2>' +
      '<div class="page-sub">' + esc(T('Cases on each date. Tap a date to see the patients.')) + '</div></div>' +
      '<button class="btn btn-primary btn-sm" type="button" id="addRecordBtn">' + esc(T('Add a case')) + '</button></div>' +
      '<div class="card card-tight month-nav">' +
      '<button class="btn btn-ghost btn-sm" type="button" id="mPrev" aria-label="Previous month">&#8249;</button>' +
      '<div class="month-name">' + esc(monthLabel(month)) + '</div>' +
      '<button class="btn btn-ghost btn-sm" type="button" id="mNext" aria-label="Next month">&#8250;</button></div>' +
      '<div class="card"><div class="cal-head">' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(function (d) {
        return '<span>' + esc(T(d)) + '</span>';
      }).join('') + '</div><div class="cal-grid">' + cells.join('') + '</div></div>' +
      (sel ? '<div class="section-title">' + esc(dayLabel(sel)) + '</div>' +
        '<div class="card">' +
        (dayRecords.length || dayBooks.length ? '' : '<div class="empty">' + esc(T('Nothing recorded on this date.')) + '</div>') +
        dayRecords.map(function (r) {
          return '<button class="day-line" type="button" data-record="' + esc(r.id) + '">' +
            '<span class="who-name">' + esc(r.patient_name) + '</span>' +
            '<span class="muted">' + esc(r.case_title || T('Case')) + '</span>' +
            '<span class="pill pill-present">' + esc(T('Record')) + '</span></button>';
        }).join('') +
        dayBooks.map(function (b) {
          return '<div class="day-line">' +
            '<span class="who-name">' + esc(b.patient_name) + '</span>' +
            '<span class="muted">' + esc(T('Booking request')) + ' · ' + esc(b.preferred_time ? T(b.preferred_time) : '') + '</span>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-newrecord="' + esc(b.id) + '">' + esc(T('Open a case')) + '</button></div>';
        }).join('') +
        '</div>' : '');

    function shiftMonth(delta) {
      var b = S.recMonth.split('-');
      var d = new Date(Date.UTC(parseInt(b[0], 10), parseInt(b[1], 10) - 1 + delta, 1));
      S.recMonth = d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
      S.recDate = null;
      render();
    }
    $('mPrev').addEventListener('click', function () { shiftMonth(-1); });
    $('mNext').addEventListener('click', function () { shiftMonth(1); });
    Array.prototype.forEach.call(main.querySelectorAll('[data-date]'), function (b) {
      b.addEventListener('click', function () {
        S.recDate = b.getAttribute('data-date');
        render();
      });
    });
    $('addRecordBtn').addEventListener('click', function () { recordSheet(null, null); });
    Array.prototype.forEach.call(main.querySelectorAll('[data-record]'), function (b) {
      b.addEventListener('click', function () { recordSheet(b.getAttribute('data-record'), null); });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-newrecord]'), function (b) {
      b.addEventListener('click', function () {
        var booking = books.filter(function (x) { return x.id === b.getAttribute('data-newrecord'); })[0];
        recordSheet(null, booking);
      });
    });
  }

  async function photoUrl(path) {
    var tok = await token();
    var res = await fetch(CFG.url + '/storage/v1/object/sign/clinic-records/' + path, {
      method: 'POST',
      headers: { apikey: CFG.key, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ expiresIn: 3600 })
    });
    var j = {};
    try { j = await res.json(); } catch (e) {}
    if (!j.signedURL) { return null; }
    return CFG.url + '/storage/v1' + j.signedURL;
  }

  async function recordSheet(id, booking) {
    var rec = id ? (S.records.filter(function (r) { return r.id === id; })[0] || null) : null;
    if (id && !rec) {
      var found = (await api('tb_records?id=eq.' + id + '&select=*')) || [];
      rec = found[0] || null;
    }
    var photos = [];
    if (rec) { photos = (await api('tb_record_photos?select=*&record_id=eq.' + rec.id + '&order=created_at.asc')) || []; }
    var urls = {};
    for (var i = 0; i < photos.length; i++) { urls[photos[i].id] = await photoUrl(photos[i].storage_path); }

    var form = sheet(
      '<h3>' + esc(rec ? rec.patient_name : T('New case')) + '</h3>' +
      '<p class="lede">' + esc(rec ? dayLabel(rec.visit_date) : T('The record stays on the date you choose.')) + '</p>' +
      '<label class="field"><span>' + esc(T('Full name')) + '</span><input name="patient_name" type="text" value="' +
        esc(rec ? rec.patient_name : (booking ? booking.patient_name : '')) + '" required></label>' +
      '<div class="field-row"><label class="field"><span>' + esc(T('Phone')) + '</span><input name="phone" type="tel" value="' +
        esc(rec ? (rec.phone || '') : (booking ? booking.phone : '')) + '"></label>' +
      '<label class="field"><span>' + esc(T('Date')) + '</span><select name="visit_date">' +
        dayOptions(rec ? rec.visit_date : (booking && booking.preferred_date ? booking.preferred_date : (S.recDate || todayISO())), -365, 30) +
        '</select></label></div>' +
      '<label class="field"><span>' + esc(T('The case')) + '</span><input name="case_title" type="text" placeholder="' +
        esc(T('Veneers on the upper front teeth')) + '" value="' + esc(rec ? (rec.case_title || '') : (booking && booking.service ? booking.service : '')) + '"></label>' +
      '<label class="field"><span>' + esc(T('The problem they came with')) + '</span><textarea name="complaint" rows="2">' +
        esc(rec ? (rec.complaint || '') : (booking && booking.notes ? booking.notes : '')) + '</textarea></label>' +
      '<label class="field"><span>' + esc(T('Notes')) + '</span><textarea name="notes" rows="3">' +
        esc(rec ? (rec.notes || '') : '') + '</textarea></label>' +
      (rec ? '<div class="section-title">' + esc(T('Photos')) + '</div>' +
        '<div class="photo-grid">' + photos.map(function (p) {
          return '<figure class="photo"><img src="' + esc(urls[p.id] || '') + '" alt="">' +
            '<button class="photo-x" type="button" data-delphoto="' + esc(p.id) + '" data-path="' + esc(p.storage_path) + '">&times;</button></figure>';
        }).join('') + '</div>' +
        '<label class="btn btn-ghost btn-block" style="margin:10px 0">' + esc(T('Add a photo')) +
        '<input id="photoInput" type="file" accept="image/*" capture="environment" style="display:none"></label>' : '') +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Close')) + '</button>' +
      '<button class="btn btn-primary btn-block" type="submit">' + esc(T('Save')) + '</button></div>'
    );

    form.querySelector('[data-close]').addEventListener('click', closeSheet);

    var fileInput = form.querySelector('#photoInput');
    if (fileInput) {
      fileInput.addEventListener('change', async function () {
        var file = fileInput.files && fileInput.files[0];
        if (!file) { return; }
        try {
          toast(T('Uploading…'));
          var tok = await token();
          var ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
          var path = rec.id + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
          var up = await fetch(CFG.url + '/storage/v1/object/clinic-records/' + path, {
            method: 'POST',
            headers: { apikey: CFG.key, Authorization: 'Bearer ' + tok, 'Content-Type': file.type || 'image/jpeg' },
            body: file
          });
          if (!up.ok) { throw new Error(T('The photo did not upload.')); }
          await api('tb_record_photos', { method: 'POST', prefer: 'return=minimal', body: { record_id: rec.id, storage_path: path } });
          closeSheet();
          toast(T('Photo added.'));
          await render();
          recordSheet(rec.id, null);
        } catch (err) { toast(err.message); }
      });
    }
    Array.prototype.forEach.call(form.querySelectorAll('[data-delphoto]'), function (b) {
      b.addEventListener('click', async function () {
        var pid = b.getAttribute('data-delphoto');
        var path = b.getAttribute('data-path');
        try {
          await api('tb_record_photos?id=eq.' + pid, { method: 'DELETE', prefer: 'return=minimal' });
          var tok = await token();
          await fetch(CFG.url + '/storage/v1/object/clinic-records/' + path, {
            method: 'DELETE', headers: { apikey: CFG.key, Authorization: 'Bearer ' + tok }
          });
          closeSheet();
          await render();
          recordSheet(rec.id, null);
        } catch (err) { toast(err.message); }
      });
    });

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      var body = {
        patient_name: form.elements.patient_name.value.trim(),
        phone: form.elements.phone.value.trim() || null,
        visit_date: form.elements.visit_date.value || todayISO(),
        case_title: form.elements.case_title.value.trim() || null,
        complaint: form.elements.complaint.value.trim() || null,
        notes: form.elements.notes.value.trim() || null,
        updated_at: new Date().toISOString()
      };
      try {
        if (rec) {
          await api('tb_records?id=eq.' + rec.id, { method: 'PATCH', prefer: 'return=minimal', body: body });
        } else {
          body.booking_id = booking ? booking.id : null;
          body.created_by = S.me.id;
          await api('tb_records', { method: 'POST', prefer: 'return=minimal', body: body });
        }
        closeSheet();
        toast(T('Saved.'));
        S.recDate = body.visit_date;
        await render();
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
  }

  /* ---------------- team (doctor) ---------------- */
  async function viewTeam(main) {
    S.staff = (await api('tb_staff?select=*&order=role.asc,full_name.asc')) || [];
    var workDays = (S.settings && S.settings.work_days) || [0, 1, 2, 3, 4];
    var names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    main.innerHTML =
      '<div class="page-head"><div><h2>Team</h2><div class="page-sub">Who can sign in, and the rules for pay.</div></div>' +
      '<button class="btn btn-primary btn-sm" type="button" id="addStaffBtn">Add person</button></div>' +
      S.staff.map(function (s) {
        var facts = '<span>' + esc(T('Login')) + ' <b>' + esc(s.username) + '</b></span>' +
          '<span>' + esc(T('Shift')) + ' <b>' + esc(String(s.shift_start).slice(0, 5)) + '</b></span>' +
          '<span>' + esc(T('Grace')) + ' <b>' + esc(s.grace_minutes) + ' ' + esc(T('min')) + '</b></span>' +
          '<span>' + esc(T('Late pay')) + ' <b>' + esc(money(s.late_rate_per_minute)) + esc(T('/min')) + '</b></span>' +
          '<span>' + esc(T('Absent pay')) + ' <b>' + esc(money(s.absence_rate_per_day)) + esc(T('/day')) + '</b></span>';
        var actions = '<button class="btn btn-ghost btn-sm" type="button" data-edit="' + esc(s.id) + '">Edit rules</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-pass="' + esc(s.id) + '">New password</button>';
        if (s.id !== S.me.id) {
          actions += s.is_active
            ? '<button class="btn btn-danger btn-sm" type="button" data-off="' + esc(s.id) + '">Remove</button>'
            : '<button class="btn btn-ghost btn-sm" type="button" data-on="' + esc(s.id) + '">Allow back in</button>';
        }
        return '<article class="card staff-card' + (s.is_active ? '' : ' is-off') + '" style="' + (s.is_active ? '' : 'opacity:.62') + '">' +
          '<div class="staff-head"><div style="display:flex;gap:10px;align-items:center">' +
          '<span class="avatar">' + esc(initials(s.full_name)) + '</span>' +
          '<div><div class="staff-name">' + esc(s.full_name) + (s.id === S.me.id ? ' <span class="muted">(you)</span>' : '') + '</div>' +
          '<div class="muted">' + esc(s.role === 'doctor' ? T('Doctor · full access') : s.role === 'reception' ? T('Reception · bookings only') : T('Assistant')) +
          (s.is_active ? '' : ' · ' + esc(T('removed, cannot sign in'))) + '</div></div></div></div>' +
          '<div class="staff-facts">' + facts + '</div>' +
          '<div class="staff-actions">' + actions + '</div></article>';
      }).join('') +
      '<div class="section-title">Clinic rules</div>' +
      '<div class="card"><div class="field" style="margin-bottom:14px"><span>Working days (counted in the month view)</span>' +
      '<div class="wd" id="wdPick">' + names.map(function (n, i) {
        var on = workDays.indexOf(i) !== -1;
        return '<label class="' + (on ? 'is-on' : '') + '"><input type="checkbox" value="' + i + '"' + (on ? ' checked' : '') + '>' + n + '</label>';
      }).join('') + '</div></div>' +
      '<label class="field"><span>Currency</span><input id="curInput" type="text" value="' + esc((S.settings && S.settings.currency) || 'EGP') + '"></label>' +
      '<button class="btn btn-ghost btn-block" type="button" id="saveRulesBtn">Save clinic rules</button></div>';

    $('addStaffBtn').addEventListener('click', addStaffSheet);
    Array.prototype.forEach.call(main.querySelectorAll('[data-edit]'), function (b) {
      b.addEventListener('click', function () { editStaffSheet(b.getAttribute('data-edit')); });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-pass]'), function (b) {
      b.addEventListener('click', function () { passwordSheet(b.getAttribute('data-pass')); });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-off]'), function (b) {
      b.addEventListener('click', async function () {
        var id = b.getAttribute('data-off');
        var person = S.staff.filter(function (s) { return s.id === id; })[0];
        if (!confirm('Remove ' + (person ? person.full_name : 'this person') + '?\n\nThey will not be able to sign in any more. Their past attendance stays in the records, and you can let them back in here later.')) { return; }
        try {
          await callFn({ action: 'remove', id: id });
          toast('Removed.');
          await render();
        } catch (err) { toast(err.message); }
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-on]'), function (b) {
      b.addEventListener('click', async function () {
        try {
          await api('tb_staff?id=eq.' + b.getAttribute('data-on'), { method: 'PATCH', prefer: 'return=minimal', body: { is_active: true } });
          toast('Allowed back in.');
          await render();
        } catch (err) { toast(err.message); }
      });
    });
    $('saveRulesBtn').addEventListener('click', async function () {
      var picked = [];
      Array.prototype.forEach.call(document.querySelectorAll('#wdPick input:checked'), function (i) { picked.push(Number(i.value)); });
      try {
        await api('tb_settings?id=eq.1', {
          method: 'PATCH', prefer: 'return=minimal',
          body: { work_days: picked.sort(), currency: $('curInput').value.trim().toUpperCase() || 'EGP', updated_at: new Date().toISOString() }
        });
        S.settings = (await api('tb_settings?select=*&id=eq.1'))[0];
        toast('Saved.');
        await render();
      } catch (err) { toast(err.message); }
    });
  }

  function staffFields(p) {
    p = p || {};
    return '<div class="field-row"><label class="field"><span>Shift starts</span>' +
      '<input name="shift_start" type="time" value="' + esc(String(p.shift_start || '10:00').slice(0, 5)) + '" required></label>' +
      '<label class="field"><span>Grace (minutes)</span>' +
      '<input name="grace_minutes" type="number" min="0" max="240" step="1" value="' + esc(p.grace_minutes != null ? p.grace_minutes : 10) + '"></label></div>' +
      '<div class="field-row"><label class="field"><span>Late deduction per minute</span>' +
      '<input name="late_rate_per_minute" type="number" min="0" step="0.5" value="' + esc(p.late_rate_per_minute != null ? p.late_rate_per_minute : 0) + '"></label>' +
      '<label class="field"><span>Absence deduction per day</span>' +
      '<input name="absence_rate_per_day" type="number" min="0" step="1" value="' + esc(p.absence_rate_per_day != null ? p.absence_rate_per_day : 0) + '"></label></div>' +
      '<p class="muted" style="margin:-4px 0 14px">Minutes inside the grace period are not counted as late. ' +
      'Leave a rate at 0 if you do not deduct for it.</p>';
  }

  function addStaffSheet() {
    var form = sheet(
      '<h3>Add a person</h3><p class="lede">They sign in with this login name and password. No email needed.</p>' +
      '<label class="field"><span>Full name</span><input name="full_name" type="text" placeholder="Sara Ahmed" required></label>' +
      '<label class="field"><span>Login name</span><input name="username" type="text" autocapitalize="none" spellcheck="false" placeholder="sara" required></label>' +
      '<label class="field"><span>First password</span><input name="password" type="text" placeholder="at least 6 characters" required></label>' +
      '<label class="field"><span>Role</span><select name="role"><option value="assistant">Assistant</option><option value="reception">Reception (bookings only)</option><option value="doctor">Doctor (full access)</option></select></label>' +
      staffFields({}) +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>Cancel</button>' +
      '<button class="btn btn-primary btn-block" type="submit">Add person</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var f = form;
      var btn = f.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        await callFn({
          action: 'create',
          full_name: f.elements.full_name.value,
          username: f.elements.username.value,
          password: f.elements.password.value,
          role: f.elements.role.value,
          shift_start: f.elements.shift_start.value,
          grace_minutes: Number(f.elements.grace_minutes.value || 0),
          late_rate_per_minute: Number(f.elements.late_rate_per_minute.value || 0),
          absence_rate_per_day: Number(f.elements.absence_rate_per_day.value || 0)
        });
        closeSheet();
        toast('Added. Give them the login name and password.');
        await render();
      } catch (err) {
        btn.disabled = false;
        var box = f.querySelector('#sheetErr');
        if (box) { box.textContent = err.message; }
      }
    });
  }

  function editStaffSheet(id) {
    var p = S.staff.filter(function (s) { return s.id === id; })[0];
    if (!p) { return; }
    var form = sheet(
      '<h3>' + esc(p.full_name) + '</h3><p class="lede">Shift and deduction rules for this person.</p>' +
      '<label class="field"><span>Full name</span><input name="full_name" type="text" value="' + esc(p.full_name) + '"></label>' +
      '<label class="field"><span>Role</span><select name="role">' +
      '<option value="assistant"' + (p.role === 'assistant' ? ' selected' : '') + '>Assistant</option>' +
      '<option value="reception"' + (p.role === 'reception' ? ' selected' : '') + '>Reception (bookings only)</option>' +
      '<option value="doctor"' + (p.role === 'doctor' ? ' selected' : '') + '>Doctor (full access)</option></select></label>' +
      staffFields(p) +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>Cancel</button>' +
      '<button class="btn btn-primary btn-block" type="submit">Save</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        await api('tb_staff?id=eq.' + id, {
          method: 'PATCH', prefer: 'return=minimal',
          body: {
            full_name: form.elements.full_name.value.trim(),
            role: form.elements.role.value,
            shift_start: form.elements.shift_start.value,
            grace_minutes: Number(form.elements.grace_minutes.value || 0),
            late_rate_per_minute: Number(form.elements.late_rate_per_minute.value || 0),
            absence_rate_per_day: Number(form.elements.absence_rate_per_day.value || 0)
          }
        });
        if (id === S.me.id) { S.me = (await api('tb_staff?select=*&id=eq.' + id))[0]; }
        closeSheet();
        toast('Saved.');
        await render();
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
  }

  function passwordSheet(id) {
    var p = S.staff.filter(function (s) { return s.id === id; })[0];
    var form = sheet(
      '<h3>New password</h3><p class="lede">For ' + esc(p ? p.full_name : 'this person') + '. Tell them the new one after you save.</p>' +
      '<label class="field"><span>New password</span><input name="password" type="text" placeholder="at least 6 characters" required></label>' +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>Cancel</button>' +
      '<button class="btn btn-primary btn-block" type="submit">Save password</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        await callFn({ action: 'password', id: id, password: form.elements.password.value });
        closeSheet();
        toast('Password changed.');
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
  }

  /* ---------------- account + start ---------------- */
  var ACTIONS = {
    confirm: 'Confirmed a request',
    seen: 'Marked a request as seen',
    cancel: 'Cancelled a request',
    delete: 'Deleted a request',
    edit: 'Changed the time of a request'
  };

  async function auditSheet() {
    var rows = (await api('tb_audit?select=*&order=created_at.desc&limit=120')) || [];
    var body = rows.length ? rows.map(function (r) {
      var d = new Date(r.created_at);
      var when = d.toLocaleDateString(LOC(), { day: 'numeric', month: 'short' }) + ' · ' +
        d.toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit', hour12: false });
      return '<div class="audit-row"><div><strong>' + esc(r.actor_name || '') + '</strong> · ' +
        esc(T(ACTIONS[r.action] || r.action)) + '</div>' +
        '<div class="muted" style="font-size:.82rem">' + esc(r.detail || '') + '</div>' +
        '<div class="muted" style="font-size:.76rem"><span class="num">' + esc(when) + '</span></div></div>';
    }).join('') : '<div class="empty">' + esc(T('No activity yet.')) + '</div>';
    var form = sheet('<h3>' + esc(T('History')) + '</h3><p class="lede">' + esc(T('Who did what, and when.')) + '</p>' +
      '<div class="audit-list">' + body + '</div>' +
      '<button class="btn btn-ghost btn-block" type="button" data-close style="margin-top:12px">' + esc(T('Close')) + '</button>');
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    window.TB_I18N.applyDom(form);
  }

  /* ---------- idle lock and sign out everywhere ---------- */
  var LOCK_MS = 10 * 60 * 1000;
  var lastActive = Date.now();
  function touchActivity() { lastActive = Date.now(); }
  ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(function (ev) {
    document.addEventListener(ev, touchActivity, { passive: true });
  });

  function lockScreen() {
    if (document.getElementById('lockOverlay')) { return; }
    var el = document.createElement('div');
    el.id = 'lockOverlay';
    el.className = 'lock-overlay';
    el.innerHTML = '<div class="lock-card">' +
      '<h3>' + esc(T('Locked')) + '</h3>' +
      '<p class="lede">' + esc(T('Enter your password to continue')) + '</p>' +
      '<label class="field"><span>' + esc(T('Password')) + '</span><input id="lockPw" type="password" autocomplete="current-password"></label>' +
      '<p class="error" id="lockErr"></p>' +
      '<button class="btn btn-primary btn-block" type="button" id="lockGo">' + esc(T('Unlock')) + '</button>' +
      '<button class="btn btn-ghost btn-block" type="button" id="lockOut" style="margin-top:8px">' + esc(T('Sign out')) + '</button>' +
      '</div>';
    document.body.appendChild(el);
    window.TB_I18N.applyDom(el);
    var go = async function () {
      var pw = document.getElementById('lockPw').value;
      var err = document.getElementById('lockErr');
      err.textContent = '';
      try {
        var res = await fetch(CFG.url + '/auth/v1/token?grant_type=password', {
          method: 'POST',
          headers: { apikey: CFG.key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: S.me.username + '@staff.toothbond.clinic', password: pw })
        });
        if (!res.ok) { err.textContent = T('Wrong password.'); return; }
        var data = await res.json();
        S.session.access_token = data.access_token;
        S.session.refresh_token = data.refresh_token;
        saveSession(S.session);
        touchActivity();
        el.remove();
        await render();
      } catch (e) { err.textContent = T('Wrong password.'); }
    };
    document.getElementById('lockGo').addEventListener('click', go);
    document.getElementById('lockPw').addEventListener('keydown', function (e) { if (e.key === 'Enter') { go(); } });
    document.getElementById('lockOut').addEventListener('click', function () { signOut(); });
    setTimeout(function () { var f = document.getElementById('lockPw'); if (f) { f.focus(); } }, 60);
  }

  window.TB_LOCK = lockScreen;

  function startIdleWatch() {
    setInterval(function () {
      if (!S.me || document.getElementById('lockOverlay')) { return; }
      if (Date.now() - lastActive > LOCK_MS) { lockScreen(); }
    }, 30000);
  }

  async function signOutEverywhere() {
    try {
      var tok = await token();
      await fetch(CFG.url + '/auth/v1/logout?scope=global', {
        method: 'POST',
        headers: { apikey: CFG.key, Authorization: 'Bearer ' + tok }
      });
    } catch (e) {}
    signOut();
  }

  function accountSheet() {
    var form = sheet(
      '<h3>' + esc(S.me.full_name) + '</h3><p class="lede">Signed in as <b>' + esc(S.me.username) + '</b>. ' +
      'Change your own password here whenever you like.</p>' +
      '<label class="field"><span>New password</span><input name="password" type="password" placeholder="at least 6 characters" required></label>' +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>Close</button>' +
      '<button class="btn btn-primary btn-block" type="submit">Change password</button></div>' +
      '<button class="btn btn-ghost btn-block" type="button" id="signOutAll" style="margin-top:10px">Sign out everywhere</button>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    var allBtn = form.querySelector('#signOutAll');
    if (allBtn) { allBtn.addEventListener('click', function () { signOutEverywhere(); }); }
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var pw = form.elements.password.value;
      if (pw.length < 6) { form.querySelector('#sheetErr').textContent = 'Use at least 6 characters.'; return; }
      var btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        var tok = await token();
        var res = await fetch(CFG.url + '/auth/v1/user', {
          method: 'PUT',
          headers: { apikey: CFG.key, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: pw })
        });
        if (!res.ok) {
          var j = await res.json().catch(function () { return {}; });
          throw new Error(j.msg || j.message || 'Could not change the password.');
        }
        closeSheet();
        toast('Password changed.');
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
  }

  function wire() {
    $('loginForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = $('loginBtn');
      var err = $('loginError');
      err.textContent = '';
      btn.disabled = true;
      btn.textContent = 'Signing in…';
      try {
        await signIn($('loginName').value, $('loginPass').value);
        $('loginView').hidden = true;
        $('appView').hidden = false;
        S.tab = 'bookings';
        S.month = todayISO().slice(0, 7);
        var me = await api('tb_staff?select=*&id=eq.' + S.session.user_id);
        S.me = me && me.length ? me[0] : null;
        if (!S.me || !S.me.is_active) { showNoAccess(); return; }
        S.settings = (await api('tb_settings?select=*&id=eq.1'))[0] || null;
        renderTabs();
        await render();
        rtConnect();
      } catch (e2) {
        err.textContent = e2.message || 'Could not sign in.';
        $('loginView').hidden = false;
        $('appView').hidden = true;
      } finally {
        btn.disabled = false;
        btn.textContent = 'Sign in';
      }
    });
    $('signOutBtn').addEventListener('click', function () { signOut(); });
    startIdleWatch();
    var langBtn = $('langBtn');
    if (langBtn) {
      langBtn.addEventListener('click', function () {
        window.TB_I18N.switchTo(window.TB_I18N.lang() === 'ar' ? 'en' : 'ar', function () {
          if (S.me) { renderTabs(); render(); } else { window.TB_I18N.applyDom(document.body); }
        });
      });
    }
    $('whoBtn').addEventListener('click', function () { if (S.me) { accountSheet(); } });
    $('sheet').addEventListener('click', function (e) { if (e.target === $('sheet')) { closeSheet(); } });
  }

  function start() {
    window.TB_I18N.applyShell();
    window.TB_I18N.applyDom(document.body);
    wire();
    boot();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else { start(); }
})();
