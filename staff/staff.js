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
    loading: false,
    adj: [],
    patients: [],
    patient: null,
    patQuery: '',
    admin: 'inventory',
    inv: [],
    payDay: '',
    extStaff: [],
    extDays: [],
    extMonth: '',
    mats: []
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
  /* The currency the clinic set, written the way the reader's language writes it:
     EGP in English, ج.م in Arabic, so the amount reads "6,000 ج.م" and not "EGP 6,000". */
  var AR_MONEY = { EGP: 'ج.م', USD: '$', EUR: '€', GBP: '£', SAR: 'ر.س', AED: 'د.إ' };
  function money(v) {
    var n = Number(v || 0);
    var cur = (S.settings && S.settings.currency) || 'EGP';
    if (window.TB_I18N.lang() === 'ar') { cur = AR_MONEY[cur] || cur; }
    return (Math.round(n * 100) / 100).toLocaleString('en-GB') + ' ' + cur;
  }
  /* A phone number or a link: its own left-to-right run, so Arabic around it cannot reorder it. */
  function ltr(s) { return '<span class="ltr">' + esc(s) + '</span>'; }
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
    if (!name || !password) { throw new Error(T('Write your login name and password.')); }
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
      if (['bookings', 'agenda', 'patients', 'day', 'admin', 'month', 'records', 'inventory', 'waste', 'extwork', 'extmat'].indexOf(S.tab) !== -1) { render(); }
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
      ['tb_bookings', 'tb_attendance', 'tb_payments', 'tb_inventory', 'tb_inventory_moves',
        'tb_external_days', 'tb_materials', 'tb_payroll_adjust'].forEach(function (table) {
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
      if (msg.event === 'postgres_changes') {
        var pl = msg.payload || {};
        var rec = pl.record || (pl.data && pl.data.record) || null;
        var tbl = pl.table || (pl.data && pl.data.table) || '';
        var kind = pl.type || (pl.data && pl.data.type) || '';
        if (tbl === 'tb_bookings' && kind === 'INSERT' && rec) { newBookingArrived(rec); }
        rtRefresh();
        return;
      }
      if (msg.event === 'phx_error' || msg.event === 'phx_close') { rtScheduleReconnect(); }
    };
    ws.onclose = function () { if (RT.ping) { clearInterval(RT.ping); RT.ping = null; } rtScheduleReconnect(); };
    ws.onerror = function () {};
  }

  /* ---------------- a new booking arrives ----------------
     He asked to be told, not to have to look. Three things happen together: a short chime, a
     browser notification when the device allows it, and a bar across the top of the staff
     area that names the patient, the treatment and who booked it. Only a booking that was not
     there before rings: the ids already known when the page loaded are remembered, so a
     redraw or a reconnect never repeats one. External doctors get none of this - they do not
     answer the clinic's phone and cannot see the clinic's inbox. */
  var SEEN_BOOKINGS = {};
  var lastAlertAt = 0;

  function seedSeenBookings() {
    return api('tb_bookings?select=id&limit=500').then(function (rows) {
      (rows || []).forEach(function (r) { SEEN_BOOKINGS[r.id] = 1; });
    }).catch(function () {});
  }

  function newBookingArrived(b) {
    if (!b || !b.id || SEEN_BOOKINGS[b.id]) { return; }
    SEEN_BOOKINGS[b.id] = 1;
    if (isExternal()) { return; }
    /* A burst of requests - a queue catching up after a reconnect - rings once, not ten times. */
    var now = Date.now();
    var ring = (now - lastAlertAt) > 4000;
    if (ring) { lastAlertAt = now; }
    showBookingBar(b, ring);
    if (ring) { chime(); notifyBooking(b); }
  }

  function bookingAlertLine(b) {
    var bits = [];
    if (b.service) { bits.push(svcLabel(b.service)); }
    if (b.booked_by_name) { bits.push(bookedByLabel(b)); }
    return bits.join(' · ');
  }

  function showBookingBar(b, ring) {
    var bar = document.getElementById('bookingAlert');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'bookingAlert';
      bar.className = 'booking-alert';
      document.body.appendChild(bar);
    }
    bar.innerHTML =
      '<div class="ba-dot' + (ring ? ' is-ringing' : '') + '"></div>' +
      '<div class="ba-body"><div class="ba-title">' + esc(T('New booking request')) + '</div>' +
      '<div class="ba-who">' + esc(b.patient_name || '') + '</div>' +
      '<div class="ba-meta">' + esc(bookingAlertLine(b)) + '</div></div>' +
      '<button class="ba-open" type="button">' + esc(T('Open')) + '</button>' +
      '<button class="ba-x" type="button" aria-label="' + esc(T('Close')) + '">&times;</button>';
    bar.hidden = false;
    bar.classList.add('is-on');
    bar.querySelector('.ba-open').addEventListener('click', function () {
      hideBookingBar();
      S.tab = 'bookings'; S.filter = 'new';
      renderTabs(); render();
    });
    bar.querySelector('.ba-x').addEventListener('click', hideBookingBar);
    window.TB_I18N.applyDom(bar);
    clearTimeout(showBookingBar.t);
    showBookingBar.t = setTimeout(hideBookingBar, 45000);
  }

  function hideBookingBar() {
    var bar = document.getElementById('bookingAlert');
    if (!bar) { return; }
    bar.classList.remove('is-on');
    setTimeout(function () { if (bar && !bar.classList.contains('is-on')) { bar.hidden = true; } }, 220);
  }

  /* Two short notes on the Web Audio API: no file to download, no asset to cache, and it works
     on a phone that has the page open. A browser that blocks sound until a tap has happened
     simply stays silent; nothing breaks. */
  function chime() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { return; }
      if (!chime.ctx) { chime.ctx = new AC(); }
      var ctx = chime.ctx;
      if (ctx.state === 'suspended') { ctx.resume(); }
      [880, 1174].forEach(function (f, i) {
        var o = ctx.createOscillator();
        var g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        var t0 = ctx.currentTime + i * 0.16;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
        o.connect(g); g.connect(ctx.destination);
        o.start(t0); o.stop(t0 + 0.24);
      });
    } catch (e) {}
  }

  function notifyBooking(b) {
    try {
      if (!('Notification' in window)) { return; }
      if (Notification.permission === 'granted') {
        var n = new Notification(T('New booking request'), {
          body: (b.patient_name || '') + (bookingAlertLine(b) ? ' · ' + bookingAlertLine(b) : ''),
          tag: b.id, icon: '../favicon-tb.png', badge: '../favicon-tb.png'
        });
        n.onclick = function () { try { window.focus(); } catch (e) {} n.close(); };
      } else if (Notification.permission === 'default' && !askedForAlerts()) {
        showAlertPrompt();
      }
    } catch (e) {}
  }

  function askedForAlerts() {
    try { return localStorage.getItem('tb_alerts_asked') === '1'; } catch (e) { return true; }
  }

  /* Asked once per device, from a bar that never blocks the page: the browser only grants
     this from a real tap, and a refusal is remembered so it is never asked again. */
  function showAlertPrompt() {
    if (document.getElementById('alertPrompt')) { return; }
    var el = document.createElement('div');
    el.id = 'alertPrompt';
    el.className = 'alert-prompt';
    el.innerHTML = '<div>' + esc(T('Turn on alerts, so a new booking rings here and on this device.')) + '</div>' +
      '<div class="ap-actions"><button class="btn btn-primary btn-sm" type="button" id="apYes">' + esc(T('Turn on')) + '</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" id="apNo">' + esc(T('Not now')) + '</button></div>';
    document.body.appendChild(el);
    window.TB_I18N.applyDom(el);
    document.getElementById('apYes').addEventListener('click', function () {
      try { localStorage.setItem('tb_alerts_asked', '1'); } catch (e) {}
      el.remove();
      try { Notification.requestPermission(); } catch (e) {}
    });
    document.getElementById('apNo').addEventListener('click', function () {
      try { localStorage.setItem('tb_alerts_asked', '1'); } catch (e) {}
      el.remove();
    });
  }

  /* ---------------- data ---------------- */
  async function api(path, opts) {
    opts = opts || {};
    var tok = await token();
    if (!tok) { throw new Error('Please sign in again.'); }
    var headers = { apikey: CFG.key, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' };
    if (opts.prefer) { headers.Prefer = opts.prefer; }
    var res;
    try {
      res = await fetch(CFG.url + '/rest/v1/' + path, {
        method: opts.method || 'GET',
        headers: headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined
      });
    } catch (e) {
      throw new Error(T('No connection. Try again, or call the clinic.'));
    }
    var text = await res.text();
    var data = null;
    if (text) { try { data = JSON.parse(text); } catch (e) { data = text; } }
    if (!res.ok) {
      /* The database's own wording - "row-level security", "violates", "value too long" - is
         never shown to staff. They get one short line in their language; the raw text goes to
         the console, where it helps us and is invisible to them. */
      var raw = (data && (data.message || data.hint || data.details)) || ('HTTP ' + res.status);
      try { console.error('Tooth Bond API ' + (opts.method || 'GET') + ' ' + path + ' -> ' + res.status + ': ' + raw); } catch (e2) {}
      throw new Error((opts.method && opts.method !== 'GET')
        ? T('That did not save. Try again, or call the clinic.')
        : T('That did not load. Try again, or call the clinic.'));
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
      /* A temporary password has to be replaced before anything else happens. */
      if (S.me.must_change_password) { accountSheet(true); }
      /* Everything already in the inbox is known before we start listening, so only a booking
         that arrives now can ring. */
      seedSeenBookings().then(rtConnect);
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
    /* A fresh form node every time: a reused one would keep the submit handlers of
       the sheet before it, and one tap would save twice. */
    var old = $('sheetForm');
    var fresh = document.createElement('form');
    fresh.method = 'dialog';
    fresh.className = 'sheet-inner';
    fresh.id = 'sheetForm';
    fresh.innerHTML = html;
    if (old && old.parentNode) { old.parentNode.replaceChild(fresh, old); } else { d.appendChild(fresh); }
    if (typeof d.showModal === 'function') { d.showModal(); } else { d.setAttribute('open', ''); }
    window.TB_I18N.applyDom(fresh);
    return fresh;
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
    team: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="9" r="3"/><path d="M3 19c0-3 2.7-5 6-5s6 2 6 5"/><circle cx="17.5" cy="10.5" r="2.2"/><path d="M15.5 19c.2-2.4 1.8-4 4-4"/></svg>',
    box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8l9-4 9 4v8l-9 4-9-4z"/><path d="M3 8l9 4 9-4M12 12v8"/></svg>',
    money: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.4"/><path d="M6 10v4M18 10v4"/></svg>'
  };

  function isExternal() { return S.me && S.me.role === 'external'; }

  function renderTabs() {
    var tabs;
    if (isExternal()) {
      tabs = [{ id: 'extwork', label: 'My work', icon: 'day' },
        { id: 'extmat', label: 'Materials', icon: 'box' },
        { id: 'book', label: 'Book', icon: 'inbox' }];
    } else {
      tabs = [{ id: 'bookings', label: 'Bookings', icon: 'inbox' },
        { id: 'agenda', label: 'Today', icon: 'day' },
        { id: 'patients', label: 'Patients', icon: 'team' }];
      if (isDoctor()) {
        tabs.push({ id: 'book', label: 'Book', icon: 'inbox' });
      }
      if (!isReception()) {
        tabs.push({ id: 'day', label: 'My day', icon: 'day' });
        tabs.push({ id: 'month', label: 'Month', icon: 'money' });
      }
      if (isAssistant()) {
        tabs.push({ id: 'inventory', label: 'Inventory', icon: 'box' });
        tabs.push({ id: 'xrays', label: 'X-rays', icon: 'folder', href: 'xrays/' });
      }
      if (isDoctor()) {
        tabs.push({ id: 'records', label: 'Clinic day', icon: 'month' });
        tabs.push({ id: 'archive', label: 'Archive', icon: 'folder' });
        tabs.push({ id: 'admin', label: 'Admin', icon: 'money' });
      }
    }
    var bar = $('tabbar');
    bar.classList.toggle('is-many', tabs.length > 5);
    document.body.classList.toggle('many-tabs', tabs.length > 5);
    bar.innerHTML = tabs.map(function (t) {
      var cls = 'tab' + (S.tab === t.id ? ' is-on' : '');
      if (t.href) {
        return '<a class="' + cls + '" href="' + esc(t.href) + '" style="text-decoration:none;color:inherit">' +
          ICONS[t.icon] + '<span>' + t.label + '</span></a>';
      }
      return '<button class="' + cls + '" type="button" data-tab="' + t.id + '">' +
        ICONS[t.icon] + '<span>' + t.label + '</span></button>';
    }).join('');
    Array.prototype.forEach.call(bar.querySelectorAll('.tab'), function (b) {
      b.addEventListener('click', function () {
        if (b.tagName === 'A') { return; }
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
      if (isExternal()) {
        if (S.tab !== 'extwork' && S.tab !== 'extmat' && S.tab !== 'book') { S.tab = 'extwork'; renderTabs(); }
        if (S.tab === 'extmat') { await viewExtMaterials(main); }
        else if (S.tab === 'book') { await viewBook(main); }
        else { await viewExtWork(main); }
      } else if (isReception() && S.tab !== 'bookings') {
        S.tab = 'bookings'; renderTabs();
      }
      if (isExternal()) {
        /* handled above */
      } else if (S.tab === 'bookings') { await viewBookings(main); }
      else if (S.tab === 'book' && (isDoctor() || isExternal())) { await viewBook(main); }
      else if (S.tab === 'agenda') { await viewAgenda(main); }
      else if (S.tab === 'patients') { await viewPatients(main); }
      else if (S.tab === 'day') { await viewDay(main); }
      else if (S.tab === 'month') { await viewMonth(main); }
      else if (S.tab === 'records' && isDoctor()) { await viewRecords(main); }
      else if (S.tab === 'archive' && isDoctor()) { await viewArchive(main); }
      else if (S.tab === 'inventory' && (isDoctor() || isAssistant())) { await viewInventory(main); }
      else if (S.tab === 'waste' && isDoctor()) { await viewWaste(main); }
      else if (S.tab === 'team' && isDoctor()) { await viewTeam(main); }
      else if (S.tab === 'admin' && isDoctor()) { await viewAdmin(main); }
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
      '<div class="page-sub">Every request lands here: the website, WhatsApp, the phone, or someone at the desk.</div></div>' +
      '<div style="display:flex;gap:8px">' +
      (isDoctor() ? '<button class="btn btn-ghost btn-sm" type="button" id="auditBtn">' + esc(T('History')) + '</button>' : '') +
      '<button class="btn btn-primary btn-sm" type="button" id="addBookingBtn">' + esc(T('Add a booking')) + '</button></div></div>' +
      '<div class="chips">' + chips.map(function (c) {
        return '<button class="chip' + (f === c[0] ? ' is-on' : '') + '" type="button" data-filter="' + c[0] + '">' +
          c[1] + ' <span style="opacity:.6">' + c[2] + '</span></button>';
      }).join('') + '</div>' +
      (list.length ? list.map(bookingCard).join('') :
        '<div class="card"><div class="empty"><strong>' + esc(T('Nothing here yet')) + '</strong>' +
        esc(f === 'new' ? T('New booking requests will appear the moment a patient sends the form.') : T('No bookings in this list.')) +
        '</div></div>');

    $('addBookingBtn').addEventListener('click', function () { newBookingSheet(); });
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
    var statusText = b.status === 'done' ? T('Seen') : b.status === 'new' ? T('New')
      : b.status === 'confirmed' ? T('Confirmed') : b.status === 'no_show' ? T('Did not come')
        : T('Cancelled');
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
      '<span>' + esc(T('Needs')) + ' <b>' + esc(svcLabel(b.service)) + '</b></span>' +
      '<span>' + esc(T('Wants')) + ' <b>' + esc(dayTxt) + '</b>' + (b.preferred_time ? ' · ' + esc(T(b.preferred_time)) : '') + '</span>' +
      '</div>' +
      (b.booked_by_name ? '<div class="booking-by">' + esc(bookedByLabel(b)) + '</div>' : '') +
      (b.notes ? '<div class="booking-notes">' + esc(b.notes) + '</div>' : '') +
      '<div class="booking-actions">' +
      '<a class="btn btn-ghost btn-sm" href="tel:' + esc(b.phone) + '">' + esc(T('Call')) + '</a>' +
      '<a class="btn btn-ghost btn-sm" href="' + esc(wa) + '" target="_blank" rel="noopener">' + esc(T('WhatsApp')) + '</a>' +
      actions.join('') + '</div></article>';
  }

  /* ---------------- a doctor's own bookings ---------------- */
  async function viewBook(main) {
    var today = todayISO();
    var mine = (await api('tb_bookings?select=*&booked_by=eq.' + S.me.id + '&order=preferred_date.asc&limit=100')) || [];
    var todayRows = mine.filter(function (b) { return b.preferred_date === today; });
    var next = mine.filter(function (b) { return b.preferred_date && b.preferred_date > today; });
    var dateLine = new Date().toLocaleDateString(LOC(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: CFG.tz });

    function row(b) {
      var st = b.status === 'done' ? T('Seen') : b.status === 'new' ? T('New')
        : b.status === 'confirmed' ? T('Confirmed') : b.status === 'no_show' ? T('Did not come') : T('Cancelled');
      var wa = b.phone ? waLink(b.phone, 'Hello ' + b.patient_name + ', this is Tooth Bond clinic about your appointment.') : null;
      return '<div class="agenda-row">' +
        '<div class="agenda-time">' + esc(b.preferred_time ? T(b.preferred_time) : '') + '</div>' +
        '<div class="agenda-who"><div class="who-name">' + esc(b.patient_name) + '</div>' +
        '<div class="muted">' + (b.phone ? ltr(b.phone) : '') +
        (b.service ? ' · ' + esc(svcLabel(b.service)) : '') +
        (b.preferred_date !== today ? ' · ' + esc(dayLabel(b.preferred_date)) : '') + '</div></div>' +
        '<div class="agenda-actions"><span class="pill pill-' + esc(b.status) + '">' + esc(st) + '</span>' +
        (b.phone ? '<a class="btn btn-ghost btn-sm" href="tel:' + esc(b.phone) + '">' + esc(T('Call')) + '</a>' : '') +
        (wa ? '<a class="btn btn-ghost btn-sm" href="' + esc(wa) + '" target="_blank" rel="noopener">' + esc(T('WhatsApp')) + '</a>' : '') +
        '</div></div>';
    }

    main.innerHTML =
      '<div class="page-head"><div><h2>' + esc(T('Book a patient')) + '</h2>' +
      '<div class="page-sub">' + esc(dateLine) + ' · ' + esc(T('Only the bookings you made show here.')) + '</div></div></div>' +
      '<button class="btn btn-primary btn-block" type="button" id="bookAdd">' + esc(T('Add a booking')) + '</button>' +
      '<div class="section-title">' + esc(T('Your bookings today')) + '</div>' +
      '<div class="card">' + (todayRows.length ? todayRows.map(row).join('')
        : '<div class="empty">' + esc(T('Nothing booked for today yet.')) + '</div>') + '</div>' +
      (next.length ? '<div class="section-title">' + esc(T('Coming up')) + '</div>' +
        '<div class="card">' + next.map(row).join('') + '</div>' : '');

    main.querySelector('#bookAdd').addEventListener('click', function () {
      newBookingSheet({ bookedBy: { id: S.me.id, name: S.me.full_name } });
    });
  }

  /* ---------------- a booking that did not come from the website ---------------- */
  var SOURCE_LABEL = { website: 'Website', whatsapp: 'WhatsApp', phone: 'Phone call', walkin: 'Walk-in', instagram: 'Instagram' };
  /* Treatments are stored as codes, never as the words on screen, so the same booking reads
     correctly in Arabic and in English and counting by treatment does not split one into two. */
  var SERVICES = {
    veneers: 'Veneers', composite: 'Composite bonding', whitening: 'Whitening',
    implant: 'Implant', gum: 'Gum treatment', root: 'Root canal or filling',
    pediatric: 'Pediatric dentistry', ortho: 'Orthodontics',
    checkup: 'Not sure, I need a check-up'
  };
  function svcLabel(code) { return code ? T(SERVICES[code] || code) : T('Check-up'); }
  /* "من د. فلان": the person who booked it, with any Dr. prefix taken off so it is not doubled. */
  function bookedByLabel(b) {
    if (!b || !b.booked_by_name) { return ''; }
    var n = String(b.booked_by_name).replace(/^(dr\.?|د\.?|دكتور|دكتورة)\s+/i, '').trim();
    return T('Booked by Dr. {name}', { name: n });
  }

  function newBookingSheet(opts) {
    opts = opts || {};
    var mine = opts.bookedBy || null;
    var today = todayISO();
    var form = sheet(
      '<h3>' + esc(T('Add a booking')) + '</h3>' +
      '<p class="lede">' + esc(mine
        ? T('A patient you booked. It goes to the clinic inbox marked with your name, and shows on your own day.')
        : T('A request that came by phone, on WhatsApp, or at the desk.')) + '</p>' +
      '<label class="field"><span>' + esc(T('Patient name')) + '</span>' +
      '<input name="patient_name" type="text" maxlength="120" required></label>' +
      '<label class="field"><span>' + esc(T('Phone')) + '</span>' +
      '<input name="phone" type="tel" maxlength="40" required></label>' +
      '<label class="field"><span>' + esc(T('What do they need?')) + '</span><select name="service">' +
      Object.keys(SERVICES).map(function (k) { return '<option value="' + esc(k) + '">' + esc(T(SERVICES[k])) + '</option>'; }).join('') +
      '</select></label>' +
      '<div class="field-row"><label class="field"><span>' + esc(T('Day they asked for')) + '</span>' +
      '<select name="preferred_date">' + dayOptions(today, 0, 90) + '</select></label>' +
      '<label class="field"><span>' + esc(T('Time they asked for')) + '</span><select name="preferred_time">' +
      ['Any time', 'Morning', 'Afternoon', 'Evening'].map(function (x) {
        return '<option value="' + esc(x) + '">' + esc(T(x)) + '</option>';
      }).join('') + '</select></label></div>' +
      '<label class="field"><span>' + esc(T('Came from')) + '</span><select name="source">' +
      ['whatsapp', 'phone', 'walkin', 'instagram', 'website'].map(function (k) {
        return '<option value="' + k + '"' + (k === 'whatsapp' ? ' selected' : '') + '>' + esc(T(SOURCE_LABEL[k])) + '</option>';
      }).join('') + '</select></label>' +
      '<label class="field"><span>' + esc(T('Note')) + '</span>' +
      '<textarea name="notes" rows="2" maxlength="2000" placeholder="' + esc(T('What they said on the phone')) + '"></textarea></label>' +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>' +
      '<button class="btn btn-primary btn-block" type="submit">' + esc(T('Save')) + '</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      var name = form.elements.patient_name.value.trim();
      var phone = form.elements.phone.value.trim();
      if (!name) { form.querySelector('#sheetErr').textContent = T('Write the patient name.'); return; }
      if (phone.length < 6) { form.querySelector('#sheetErr').textContent = T('Write a phone number.'); return; }
      btn.disabled = true;
      try {
        var day = form.elements.preferred_date.value || null;
        var rows = await api('tb_bookings', {
          method: 'POST', prefer: 'return=representation',
          body: {
            patient_name: name,
            phone: phone,
            service: form.elements.service.value || null,
            preferred_date: day,
            preferred_day_text: day ? dayLabel(day) : null,
            preferred_time: form.elements.preferred_time.value || null,
            notes: form.elements.notes.value.trim() || null,
            status: 'new',
            source: form.elements.source.value,
            booked_by: mine ? mine.id : null,
            booked_by_name: mine ? mine.name : null
          }
        });
        var row = rows && rows[0];
        await audit('add', 'booking', row ? row.id : null,
          name + ' · ' + T(SOURCE_LABEL[form.elements.source.value]) + (day ? ' · ' + dayLabel(day) : ''));
        closeSheet();
        toast(T('Booking added.'));
        await render();
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
    window.TB_I18N.applyDom(form);
  }

  /* ---------------- today and tomorrow ---------------- */
  var TIME_ORDER = { Morning: 0, Afternoon: 1, Evening: 2, 'Any time': 3 };

  function agendaLine(b, withActions) {
    var time = b.preferred_time ? T(b.preferred_time) : T('Any time');
    var wa = waLink(b.phone, 'Hello ' + b.patient_name + ', this is Tooth Bond clinic about your appointment.');
    var actions = '';
    if (withActions) {
      actions = '<div class="agenda-actions">' +
        '<a class="btn btn-ghost btn-sm" href="tel:' + esc(b.phone) + '">' + esc(T('Call')) + '</a>' +
        '<a class="btn btn-ghost btn-sm" href="' + esc(wa) + '" target="_blank" rel="noopener">' + esc(T('WhatsApp')) + '</a>' +
        (b.status === 'confirmed'
          ? '<button class="btn btn-primary btn-sm" type="button" data-opencase="' + esc(b.id) + '">' + esc(T('Open a case')) + '</button>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-noshow="' + esc(b.id) + '">' + esc(T('Did not come')) + '</button>'
          : '<button class="btn btn-gold btn-sm" type="button" data-confirm="' + esc(b.id) + '">' + esc(T('Confirm')) + '</button>') +
        '</div>';
    }
    return '<div class="agenda-row">' +
      '<div class="agenda-time num">' + esc(time) + '</div>' +
      '<div class="agenda-who"><div class="who-name">' + esc(b.patient_name) + '</div>' +
      '<div class="muted">' + esc(svcLabel(b.service)) +
      (b.source && b.source !== 'website' ? ' · ' + esc(T(SOURCE_LABEL[b.source] || b.source)) : '') +
      (b.status === 'new' ? ' · ' + esc(T('not confirmed yet')) : '') +
      (b.booked_by_name ? ' · ' + esc(bookedByLabel(b)) : '') + '</div></div>' +
      actions + '</div>';
  }

  async function viewAgenda(main) {
    var today = todayISO();
    var tomorrow = new Date(new Date().getTime() + 86400000);
    var tomorrowISO = tomorrow.getFullYear() + '-' + String(tomorrow.getMonth() + 1).padStart(2, '0') + '-' + String(tomorrow.getDate()).padStart(2, '0');
    var rows = (await api('tb_bookings?select=*&status=in.(new,confirmed)&order=preferred_date.asc&limit=200')) || [];
    S.bookings = rows;
    var fus = await loadFollowups(false);
    var due = fus.filter(function (f) { return f.due_on <= today; });
    var sortDay = function (a, b) {
      var ta = TIME_ORDER[a.preferred_time] != null ? TIME_ORDER[a.preferred_time] : 3;
      var tb = TIME_ORDER[b.preferred_time] != null ? TIME_ORDER[b.preferred_time] : 3;
      if (ta !== tb) { return ta - tb; }
      return String(a.patient_name).localeCompare(String(b.patient_name));
    };
    var todays = rows.filter(function (b) { return b.preferred_date === today; }).sort(sortDay);
    var tomorrows = rows.filter(function (b) { return b.preferred_date === tomorrowISO; }).sort(sortDay);
    var undated = rows.filter(function (b) { return !b.preferred_date; });
    var later = rows.filter(function (b) { return b.preferred_date && b.preferred_date > tomorrowISO; }).sort(sortDay);

    main.innerHTML =
      '<div class="page-head"><div><h2>' + esc(T('Today')) + '</h2>' +
      '<div class="page-sub">' + esc(dayLabel(today)) + ' · ' + esc(T('who is coming, in the order of the day')) + '</div></div>' +
      '<button class="btn btn-primary btn-sm" type="button" id="agendaAdd">' + esc(T('Add a booking')) + '</button></div>' +
      '<div class="stat-grid" style="margin-bottom:14px">' +
      stat(T('Today'), todays.length) + stat(T('Tomorrow'), tomorrows.length) +
      stat(T('Not confirmed'), rows.filter(function (b) { return b.status === 'new'; }).length) +
      stat(T('Follow-ups due'), due.length) + '</div>' +
      '<div class="section-title" style="display:flex;justify-content:space-between;align-items:center">' +
      '<span>' + esc(T('Follow-ups')) + '</span>' +
      '<button class="btn btn-ghost btn-sm" type="button" id="addFollowBtn">' + esc(T('Add a follow-up')) + '</button></div>' +
      (fus.length ? '<div class="card">' + fus.map(function (f) { return followupRow(f, true); }).join('') + '</div>'
        : '<div class="card"><div class="empty">' + esc(T('Nothing to follow up right now.')) + '</div></div>') +
      '<div class="section-title">' + esc(T('Today')) + ' · ' + esc(dayLabel(today)) + '</div>' +
      (todays.length ? '<div class="card">' + todays.map(function (b) { return agendaLine(b, true); }).join('') + '</div>'
        : '<div class="card"><div class="empty">' + esc(T('Nobody booked for today yet.')) + '</div></div>') +
      '<div class="section-title">' + esc(T('Tomorrow')) + ' · ' + esc(dayLabel(tomorrowISO)) + '</div>' +
      (tomorrows.length ? '<div class="card">' + tomorrows.map(function (b) { return agendaLine(b, true); }).join('') + '</div>'
        : '<div class="card"><div class="empty">' + esc(T('Nobody booked for tomorrow yet.')) + '</div></div>') +
      (undated.length ? '<div class="section-title">' + esc(T('No day set')) + '</div><div class="card">' +
        undated.map(function (b) { return agendaLine(b, true); }).join('') + '</div>' : '') +
      (later.length ? '<div class="section-title">' + esc(T('Later')) + '</div><div class="card">' +
        later.map(function (b) { return agendaLine(b, true); }).join('') + '</div>' : '');

    $('agendaAdd').addEventListener('click', function () { newBookingSheet(); });
    $('addFollowBtn').addEventListener('click', function () { followupSheet({}); });
    wireFollowups(main);
    Array.prototype.forEach.call(main.querySelectorAll('[data-opencase]'), function (btn) {
      btn.addEventListener('click', function () {
        var b = rows.filter(function (x) { return x.id === btn.getAttribute('data-opencase'); })[0];
        if (b) { recordSheet(null, b); }
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-noshow]'), function (btn) {
      btn.addEventListener('click', async function () {
        var id = btn.getAttribute('data-noshow');
        var b = rows.filter(function (x) { return x.id === id; })[0];
        btn.disabled = true;
        try {
          await api('tb_bookings?id=eq.' + id, { method: 'PATCH', prefer: 'return=minimal', body: { status: 'no_show' } });
          await audit('no_show', 'booking', id, b ? b.patient_name + ' · ' + (b.preferred_date || '') : '');
          toast(T('Marked as did not come.'));
          await render();
        } catch (err) { btn.disabled = false; toast(err.message); }
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-confirm]'), function (btn) {
      btn.addEventListener('click', function () { confirmSheet(btn.getAttribute('data-confirm')); });
    });
  }

  /* ---------------- patients: one file per person ---------------- */
  function phoneKey(p) {
    var d = String(p || '').replace(/[^\d]/g, '');
    if (d.length > 10) { d = d.slice(-10); }
    return d;
  }

  async function loadPatients() {
    var recs = (await api('tb_records?select=*&order=visit_date.desc&limit=500')) || [];
    var books = (await api('tb_bookings?select=*&order=created_at.desc&limit=200')) || [];
    var pays = (await api('tb_payments?select=*&order=paid_on.desc&limit=500')) || [];
    var by = {};
    function slot(name, phone) {
      var k = phoneKey(phone) || ('n:' + String(name || '').trim().toLowerCase());
      if (!by[k]) { by[k] = { key: k, name: name || '', phone: phone || '', visits: [], bookings: [], payments: [] }; }
      var p = by[k];
      if (name && (!p.name || String(name).length > String(p.name).length)) { p.name = name; }
      if (phone && !p.phone) { p.phone = phone; }
      return p;
    }
    recs.forEach(function (r) { slot(r.patient_name, r.phone).visits.push(r); });
    books.forEach(function (b) { slot(b.patient_name, b.phone).bookings.push(b); });
    pays.forEach(function (y) {
      var k = phoneKey(y.phone);
      if (k && by[k]) { by[k].payments.push(y); return; }
      var name = String(y.patient_name || '').trim().toLowerCase();
      var hit = Object.keys(by).filter(function (x) { return String(by[x].name).trim().toLowerCase() === name; })[0];
      if (hit) { by[hit].payments.push(y); }
    });
    var list = Object.keys(by).map(function (k) {
      var p = by[k];
      var last = p.visits.length ? p.visits[0].visit_date : (p.bookings.length ? p.bookings[0].preferred_date : null);
      p.last = last;
      p.paid = p.payments.reduce(function (a, y) { return a + Number(y.amount || 0); }, 0);
      return p;
    });
    list.sort(function (a, b) { return String(b.last || '').localeCompare(String(a.last || '')); });
    return list;
  }

  function patientRow(p) {
    return '<button class="pat-row" type="button" data-patient="' + esc(p.key) + '">' +
      '<span class="avatar">' + esc(initials(p.name || '?')) + '</span>' +
      '<span class="pat-main"><span class="who-name">' + esc(p.name || T('No name')) + '</span>' +
      '<span class="muted">' + (p.phone ? ltr(p.phone) : '') + '</span></span>' +
      '<span class="pat-side"><span class="muted">' + esc(p.visits.length ? T('{n} visit(s)', { n: p.visits.length }) : T('no visits yet')) + '</span>' +
      (p.last ? '<span class="muted num">' + esc(dayLabel(p.last)) + '</span>' : '') + '</span>' +
      '</button>';
  }

  async function viewPatients(main) {
    var list = await loadPatients();
    S.patients = list;
    if (S.patient) {
      var p = list.filter(function (x) { return x.key === S.patient; })[0];
      if (p) { await renderPatient(main, p); return; }
      S.patient = null;
    }
    var q = String(S.patQuery || '').trim().toLowerCase();
    var digits = q.replace(/[^\d]/g, '');
    var shown = q ? list.filter(function (p) {
      return String(p.name).toLowerCase().indexOf(q) >= 0 ||
        (digits.length >= 3 && phoneKey(p.phone).indexOf(digits) >= 0);
    }) : list;

    main.innerHTML =
      '<div class="page-head"><div><h2>' + esc(T('Patients')) + '</h2>' +
      '<div class="page-sub">' + esc(T('Every visit, payment and request for the same person, in one file.')) + '</div></div></div>' +
      '<div class="card card-tight"><input id="patSearch" type="search" value="' + esc(S.patQuery || '') +
      '" placeholder="' + esc(T('Search by name or phone')) + '" autocomplete="off"></div>' +
      '<div class="section-title">' + esc(q ? T('{n} patients found', { n: shown.length }) : T('{n} patients', { n: shown.length })) + '</div>' +
      (shown.length ? '<div class="card pat-list">' + shown.map(patientRow).join('') + '</div>'
        : '<div class="card"><div class="empty">' + esc(T('No patient matches that name or number.')) + '</div></div>');

    var box = main.querySelector('#patSearch');
    box.addEventListener('input', function () {
      S.patQuery = box.value;
      var pos = box.selectionStart;
      viewPatients(main).then(function () {
        var again = main.querySelector('#patSearch');
        if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (e) {} }
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-patient]'), function (b) {
      b.addEventListener('click', function () {
        S.patient = b.getAttribute('data-patient');
        render();
      });
    });
  }

  async function renderPatient(main, p) {
    var planGot = await planFor(p);
    var allFollows = await loadFollowups(false);
    var key = phoneKey(p.phone);
    p.follows = allFollows.filter(function (f) {
      if (key) { return phoneKey(f.phone) === key; }
      return String(f.patient_name).trim().toLowerCase() === String(p.name).trim().toLowerCase();
    });
    var wa = p.phone ? waLink(p.phone, 'Hello ' + p.name + ', this is Tooth Bond clinic.') : null;
    var visits = p.visits.length ? p.visits.map(function (r) {
      return '<button class="day-line" type="button" data-openvisit="' + esc(r.id) + '">' +
        '<span class="who-name">' + esc(dayLabel(r.visit_date)) + '</span>' +
        '<span class="muted">' + esc(r.case_title || T('Case')) + '</span>' +
        '<span class="pill pill-present">' + esc(T('Open')) + '</span></button>';
    }).join('') : '<div class="empty" style="padding:16px">' + esc(T('No visits recorded yet.')) + '</div>';

    var pays = p.payments.length ? p.payments.map(function (y) {
      return '<div class="day-item"><span>' + esc(dayLabel(y.paid_on)) + '</span>' +
        '<span class="muted">' + esc(y.note || '') + '</span>' +
        '<span class="money">' + esc(money(y.amount)) + '</span>' +
        (isDoctor() ? '<button class="icon-x" type="button" data-delpay="' + esc(y.id) + '"' +
          ' data-amount="' + esc(y.amount) + '" data-name="' + esc(y.patient_name || '') + '"' +
          ' data-day="' + esc(y.paid_on) + '" data-note="' + esc(y.note || '') + '" aria-label="' + esc(T('Delete')) + '">&times;</button>' : '') +
        '</div>';
    }).join('') : '<div class="muted" style="padding:8px 0">' + esc(T('No payments recorded for this patient yet.')) + '</div>';

    var books = p.bookings.length ? p.bookings.map(function (b) {
      var st = b.status === 'done' ? T('Seen') : b.status === 'new' ? T('New') : b.status === 'confirmed' ? T('Confirmed')
        : b.status === 'no_show' ? T('Did not come') : T('Cancelled');
      return '<div class="day-item"><span>' + esc(b.preferred_date ? dayLabel(b.preferred_date) : (b.preferred_day_text || T('No day set'))) + '</span>' +
        '<span class="muted">' + esc(b.service ? svcLabel(b.service) : '') + '</span><span>' + esc(st) + '</span></div>';
    }).join('') : '<div class="muted" style="padding:8px 0">' + esc(T('No requests from this patient yet.')) + '</div>';

    main.innerHTML =
      '<div class="page-head"><div><h2>' + esc(p.name || T('No name')) + '</h2>' +
      '<div class="page-sub num">' + esc(p.phone || '') + '</div></div>' +
      '<button class="btn btn-ghost btn-sm" type="button" id="patBack">&larr; ' + esc(T('All patients')) + '</button></div>' +
      '<div class="card">' +
      '<div class="pat-facts">' +
      '<span>' + esc(T('Visits')) + ' <b>' + esc(p.visits.length) + '</b></span>' +
      '<span>' + esc(T('Paid in total')) + ' <b>' + esc(money(p.paid)) + '</b></span>' +
      (p.visits.length && p.last ? '<span>' + esc(T('Last visit')) + ' <b>' + esc(dayLabel(p.last)) + '</b></span>' : '') +
      '</div>' +
      '<div class="pat-actions">' +
      (p.phone ? '<a class="btn btn-ghost btn-sm" href="tel:' + esc(p.phone) + '">' + esc(T('Call')) + '</a>' : '') +
      (wa ? '<a class="btn btn-ghost btn-sm" href="' + esc(wa) + '" target="_blank" rel="noopener">' + esc(T('WhatsApp')) + '</a>' : '') +
      '<button class="btn btn-primary btn-sm" type="button" id="patAddVisit">' + esc(T('Add a case')) + '</button>' +
      '<button class="btn btn-gold btn-sm" type="button" id="patReview">' + esc(T('Ask for a review')) + '</button>' +
      (isDoctor() ? '<button class="btn btn-danger btn-sm" type="button" id="patDelete">' + esc(T('Delete patient')) + '</button>' : '') +
      '</div></div>' +
      '<div class="section-title">' + esc(T('Visits')) + '</div>' +
      '<div class="card">' + visits + '</div>' +
      '<div class="section-title">' + esc(T('Payments')) + '</div>' +
      '<div class="card">' + pays +
      (isDoctor() || isAssistant() ? '<button class="btn btn-ghost btn-block" type="button" id="patPay" style="margin-top:10px">' +
        esc(T('Record a payment')) + '</button>' : '') + '</div>' +
      planSectionHtml(p, planGot) +
      '<div class="section-title">' + esc(T('Requests')) + '</div>' +
      '<div class="card">' + books + '</div>' +
      '<div class="section-title" style="display:flex;justify-content:space-between;align-items:center">' +
      '<span>' + esc(T('Follow-ups')) + '</span>' +
      '<button class="btn btn-ghost btn-sm" type="button" id="patFollow">' + esc(T('Add a follow-up')) + '</button></div>' +
      '<div class="card">' + (p.follows && p.follows.length
        ? p.follows.map(function (f) { return followupRow(f, true); }).join('')
        : '<div class="muted" style="padding:8px 0">' + esc(T('Nothing to follow up for this patient.')) + '</div>') + '</div>';

    main.querySelector('#patBack').addEventListener('click', function () {
      S.patient = null;
      render();
    });
    main.querySelector('#patAddVisit').addEventListener('click', function () {
      recordSheet(null, { patient_name: p.name, phone: p.phone });
    });
    main.querySelector('#patFollow').addEventListener('click', function () {
      followupSheet({ name: p.name, phone: p.phone });
    });
    var patDel = main.querySelector('#patDelete');
    if (patDel) { patDel.addEventListener('click', function () { deletePatientSheet(p, planGot); }); }
    Array.prototype.forEach.call(main.querySelectorAll('[data-delpay]'), function (b) {
      b.addEventListener('click', function () {
        deletePaymentSheet({
          id: b.getAttribute('data-delpay'), amount: b.getAttribute('data-amount'),
          patient_name: b.getAttribute('data-name'), paid_on: b.getAttribute('data-day'),
          note: b.getAttribute('data-note')
        });
      });
    });
    var planAdd = main.querySelector('#patPlanAdd');
    if (planAdd) {
      planAdd.addEventListener('click', async function () {
        var got = await ensurePlan(p);
        planLineSheet(got.plan, p, null);
      });
    }
    Array.prototype.forEach.call(main.querySelectorAll('[data-planline]'), function (b) {
      b.addEventListener('click', function () {
        var l = (planGot.lines || []).filter(function (x) { return x.id === b.getAttribute('data-planline'); })[0];
        if (l) { planLineSheet(planGot.plan, p, l); }
      });
    });
    main.querySelector('#patReview').addEventListener('click', function () {
      var link = reviewAskLink(p);
      if (!link) {
        toast(T('Add the clinic\'s review link in Admin → Team first.'));
        return;
      }
      window.open(link, '_blank', 'noopener');
    });
    wireFollowups(main);
    var payBtn = main.querySelector('#patPay');
    if (payBtn) {
      payBtn.addEventListener('click', function () { paymentSheet(todayISO(), p); });
    }
    Array.prototype.forEach.call(main.querySelectorAll('[data-openvisit]'), function (b) {
      b.addEventListener('click', function () { recordSheet(b.getAttribute('data-openvisit'), null); });
    });
  }

  /* ---------------- follow-ups ---------------- */
  async function loadFollowups(all) {
    var q = all ? '' : '&done=eq.false';
    return (await api('tb_followups?select=*' + q + '&order=due_on.asc&limit=300')) || [];
  }

  function followupRow(f, withActions) {
    var overdue = f.due_on < todayISO();
    var when = f.due_on === todayISO() ? T('Today') : dayLabel(f.due_on);
    var wa = f.phone ? waLink(f.phone, 'Hello ' + f.patient_name + ', this is Tooth Bond clinic.') : null;
    return '<div class="agenda-row">' +
      '<div class="agenda-time' + (overdue ? ' is-late' : '') + '">' + esc(when) + '</div>' +
      '<div class="agenda-who"><div class="who-name">' + esc(f.patient_name) + '</div>' +
      '<div class="muted">' + esc(f.note || '') + '</div></div>' +
      (withActions ? '<div class="agenda-actions">' +
        (wa ? '<a class="btn btn-ghost btn-sm" href="' + esc(wa) + '" target="_blank" rel="noopener">' + esc(T('WhatsApp')) + '</a>' : '') +
        '<button class="btn btn-ghost btn-sm" type="button" data-fudone="' + esc(f.id) + '">' + esc(T('Done')) + '</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-fupostpone="' + esc(f.id) + '">' + esc(T('Next week')) + '</button>' +
        '</div>' : '') + '</div>';
  }

  function followupSheet(patient) {
    patient = patient || {};
    var today = todayISO();
    var form = sheet(
      '<h3>' + esc(T('Add a follow-up')) + '</h3>' +
      '<p class="lede">' + esc(T('Something to remember about this patient, and the day to do it.')) + '</p>' +
      '<label class="field"><span>' + esc(T('Patient name')) + '</span>' +
      '<input name="patient_name" type="text" maxlength="120" value="' + esc(patient.name || '') + '" required></label>' +
      '<label class="field"><span>' + esc(T('Phone')) + '</span>' +
      '<input name="phone" type="tel" maxlength="40" value="' + esc(patient.phone || '') + '"></label>' +
      '<label class="field"><span>' + esc(T('When')) + '</span><select name="due_on">' + dayOptions(today, 0, 90) + '</select></label>' +
      '<label class="field"><span>' + esc(T('What to remember')) + '</span>' +
      '<textarea name="note" rows="2" maxlength="500" placeholder="' + esc(T('Call about the crown, check the pain is gone')) + '"></textarea></label>' +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>' +
      '<button class="btn btn-primary btn-block" type="submit">' + esc(T('Save')) + '</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      var name = form.elements.patient_name.value.trim();
      if (!name) { form.querySelector('#sheetErr').textContent = T('Write the patient name.'); return; }
      btn.disabled = true;
      try {
        await api('tb_followups', {
          method: 'POST', prefer: 'return=minimal',
          body: {
            patient_name: name,
            phone: form.elements.phone.value.trim() || null,
            due_on: form.elements.due_on.value || today,
            note: form.elements.note.value.trim() || null,
            created_by: S.me.id, actor_name: S.me.full_name
          }
        });
        closeSheet();
        toast(T('Follow-up saved.'));
        await render();
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
    window.TB_I18N.applyDom(form);
  }

  function wireFollowups(root) {
    Array.prototype.forEach.call(root.querySelectorAll('[data-fudone]'), function (b) {
      b.addEventListener('click', async function () {
        b.disabled = true;
        try {
          await api('tb_followups?id=eq.' + b.getAttribute('data-fudone'), {
            method: 'PATCH', prefer: 'return=minimal',
            body: { done: true, done_at: new Date().toISOString(), done_by: S.me.full_name }
          });
          toast(T('Done.'));
          await render();
        } catch (err) { b.disabled = false; toast(err.message); }
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-fupostpone]'), function (b) {
      b.addEventListener('click', async function () {
        b.disabled = true;
        try {
          var d = new Date(Date.now() + 7 * 86400000);
          var iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
          await api('tb_followups?id=eq.' + b.getAttribute('data-fupostpone'), {
            method: 'PATCH', prefer: 'return=minimal', body: { due_on: iso }
          });
          toast(T('Moved a week.'));
          await render();
        } catch (err) { b.disabled = false; toast(err.message); }
      });
    });
  }

  /* ---------------- reviews ---------------- */
  function reviewAskLink(patient) {
    var url = (S.settings && S.settings.review_url) || '';
    if (!url) { return null; }
    var msg = T('Hello {name}, thank you for visiting Tooth Bond. If you were happy with your visit, a short review here helps other patients find us: {link}',
      { name: patient.name || '', link: url });
    return patient.phone ? waLink(patient.phone, msg) : null;
  }

  async function viewReviews(main) {
    var rows = (await api('tb_reviews?select=*&order=created_at.desc&limit=200')) || [];
    var url = (S.settings && S.settings.review_url) || '';
    main.innerHTML =
      '<div class="page-head"><div><h2>' + esc(T('Reviews')) + '</h2>' +
      '<div class="page-sub">' + esc(T('Real quotes he has permission to show, and the link to ask for more.')) + '</div></div>' +
      '<button class="btn btn-primary btn-sm" type="button" id="addReviewBtn">' + esc(T('Add a review')) + '</button></div>' +
      (url
        ? '<div class="card card-tight"><div class="muted">' + esc(T('The link patients are sent')) + '</div>' +
          '<div style="word-break:break-all"><a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(url) + '</a></div></div>'
        : '<div class="warn-band" style="margin-bottom:14px">' +
          esc(T('No review link yet. Paste the clinic\'s Google review link in Admin → Team, and the "Ask for a review" button starts working.')) + '</div>') +
      (rows.length ? rows.map(function (r) {
        return '<article class="card">' +
          '<div class="booking-top"><div><div class="booking-name">' + esc(r.patient_name) + '</div>' +
          '<div class="muted">' + esc(T(r.source === 'in person' ? 'in person' : r.source)) +
          (r.rating ? ' · ' + esc('\u2605'.repeat(r.rating)) : '') + '</div></div>' +
          '<span class="pill ' + (r.published && r.consent ? 'pill-present' : 'pill-done') + '">' +
          esc(r.published && r.consent ? T('On the website') : T('Not shown')) + '</span></div>' +
          '<div class="booking-notes">' + esc(r.quote) + '</div>' +
          '<div class="booking-actions">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-rvedit="' + esc(r.id) + '">' + esc(T('Edit')) + '</button>' +
          '<button class="btn btn-danger btn-sm" type="button" data-rvdel="' + esc(r.id) + '">' + esc(T('Delete')) + '</button>' +
          '</div></article>';
      }).join('') : '<div class="card"><div class="empty"><strong>' + esc(T('No reviews yet')) + '</strong>' +
        esc(T('Add one when a patient says something you want to show, with their permission.')) + '</div></div>');

    $('addReviewBtn').addEventListener('click', function () { reviewSheet(null); });
    Array.prototype.forEach.call(main.querySelectorAll('[data-rvedit]'), function (b) {
      b.addEventListener('click', function () {
        var r = rows.filter(function (x) { return x.id === b.getAttribute('data-rvedit'); })[0];
        reviewSheet(r);
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-rvdel]'), function (b) {
      b.addEventListener('click', async function () {
        if (!confirm(T('Delete this review?'))) { return; }
        try {
          await api('tb_reviews?id=eq.' + b.getAttribute('data-rvdel'), { method: 'DELETE', prefer: 'return=minimal' });
          toast(T('Deleted.'));
          await render();
        } catch (err) { toast(err.message); }
      });
    });
  }

  function reviewSheet(r) {
    r = r || {};
    var form = sheet(
      '<h3>' + esc(r.id ? T('Edit the review') : T('Add a review')) + '</h3>' +
      '<p class="lede">' + esc(T('Only quotes he has permission to show, and only ones you switch on, appear on the website.')) + '</p>' +
      '<label class="field"><span>' + esc(T('Patient name')) + '</span>' +
      '<input name="patient_name" type="text" maxlength="80" value="' + esc(r.patient_name || '') + '" required></label>' +
      '<label class="field"><span>' + esc(T('What they said')) + '</span>' +
      '<textarea name="quote" rows="3" maxlength="600" required>' + esc(r.quote || '') + '</textarea></label>' +
      '<div class="field-row"><label class="field"><span>' + esc(T('Stars')) + '</span>' +
      '<select name="rating">' + [5, 4, 3, 2, 1].map(function (n) {
        return '<option value="' + n + '"' + (Number(r.rating) === n ? ' selected' : '') + '>' + n + '</option>';
      }).join('') + '</select></label>' +
      '<label class="field"><span>' + esc(T('Where from')) + '</span><select name="source">' +
      ['google', 'whatsapp', 'in person', 'other'].map(function (k) {
        return '<option value="' + esc(k) + '"' + (r.source === k ? ' selected' : '') + '>' + esc(T(k)) + '</option>';
      }).join('') + '</select></label></div>' +
      '<label class="wd" style="margin:6px 0 12px"><input type="checkbox" name="consent"' + (r.consent ? ' checked' : '') + '>' +
      esc(T('The patient agreed we can show this')) + '</label>' +
      '<label class="wd" style="margin:0 0 12px"><input type="checkbox" name="published"' + (r.published ? ' checked' : '') + '>' +
      esc(T('Show it on the website')) + '</label>' +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>' +
      '<button class="btn btn-primary btn-block" type="submit">' + esc(T('Save')) + '</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      var name = form.elements.patient_name.value.trim();
      var quote = form.elements.quote.value.trim();
      if (!name || !quote) { form.querySelector('#sheetErr').textContent = T('Write the name and what they said.'); return; }
      btn.disabled = true;
      var body = {
        patient_name: name, quote: quote,
        rating: Number(form.elements.rating.value || 0) || null,
        source: form.elements.source.value,
        consent: form.elements.consent.checked,
        published: form.elements.published.checked
      };
      try {
        if (r.id) {
          await api('tb_reviews?id=eq.' + r.id, { method: 'PATCH', prefer: 'return=minimal', body: body });
        } else {
          body.created_by = S.me.id;
          body.actor_name = S.me.full_name;
          await api('tb_reviews', { method: 'POST', prefer: 'return=minimal', body: body });
        }
        closeSheet();
        toast(T('Saved.'));
        await render();
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
    window.TB_I18N.applyDom(form);
  }

  /* ---------------- treatment plan (per patient) ---------------- */
  async function planFor(p) {
    var key = phoneKey(p.phone) || ('n:' + String(p.name || '').trim().toLowerCase());
    var rows = (await api('tb_plans?select=*&phone_key=eq.' + encodeURIComponent(key))) || [];
    var plan = rows[0] || null;
    var lines = plan ? ((await api('tb_plan_lines?select=*&plan_id=eq.' + plan.id + '&order=position.asc')) || []) : [];
    return { key: key, plan: plan, lines: lines };
  }

  async function ensurePlan(p) {
    var got = await planFor(p);
    if (got.plan) { return got; }
    var made = await api('tb_plans', {
      method: 'POST', prefer: 'return=representation',
      body: {
        phone_key: got.key, patient_name: p.name, phone: p.phone || null,
        created_by: S.me.id, actor_name: S.me.full_name
      }
    });
    return { key: got.key, plan: made && made[0], lines: [] };
  }

  function planSectionHtml(p, got) {
    var lines = got.lines || [];
    var total = 0;
    lines.forEach(function (l) { total += Number(l.price || 0); });
    var doneTotal = 0;
    lines.forEach(function (l) { if (l.done) { doneTotal += Number(l.price || 0); } });
    var body = lines.length ? lines.map(function (l) {
      return '<div class="plan-row' + (l.done ? ' is-done' : '') + '">' +
        '<button class="plan-tick' + (l.done ? ' is-on' : '') + '" type="button" data-planline="' + esc(l.id) + '" aria-label="' + esc(T('Done')) + '">' +
        (l.done ? '&#10003;' : '') + '</button>' +
        '<div class="plan-main"><div class="who-name">' + esc(l.treatment) + '</div>' +
        '<div class="muted">' + [l.area, l.stage].filter(Boolean).map(esc).join(' · ') + (l.note ? (l.area || l.stage ? ' · ' : '') + esc(l.note) : '') + '</div></div>' +
        '<div class="plan-price money">' + esc(money(l.price)) + '</div></div>';
    }).join('') : '<div class="muted" style="padding:8px 0">' + esc(T('No treatments planned yet.')) + '</div>';

    return '<div class="section-title" style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
      '<span>' + esc(T('Treatment plan')) + '</span>' +
      '<span style="display:flex;gap:6px">' +
      '<button class="btn btn-ghost btn-sm" type="button" id="patPlanAdd">' + esc(T('Add a line')) + '</button>' +
      '<a class="btn btn-ghost btn-sm" href="plan.html?v=2&k=' + encodeURIComponent(got.key) + '" target="_blank" rel="noopener">' + esc(T('Print')) + '</a>' +
      '</span></div>' +
      '<div class="card">' + body +
      (lines.length ? '<div class="plan-total"><span>' + esc(T('Total')) + '</span>' +
        '<b class="money">' + esc(money(total)) + '</b></div>' +
        (doneTotal ? '<div class="muted" style="text-align:end">' + esc(T('{n} of it done', { n: money(doneTotal) })) + '</div>' : '') : '') +
      '</div>';
  }

  function planLineSheet(plan, patient, line) {
    line = line || {};
    var form = sheet(
      '<h3>' + esc(line.id ? T('Edit the line') : T('Add a treatment')) + '</h3>' +
      '<p class="lede">' + esc(patient.name || '') + '</p>' +
      '<label class="field"><span>' + esc(T('Treatment')) + '</span>' +
      '<input name="treatment" type="text" maxlength="200" value="' + esc(line.treatment || '') + '" placeholder="' + esc(T('Porcelain veneer')) + '" required></label>' +
      '<div class="field-row"><label class="field"><span>' + esc(T('Tooth / area')) + '</span>' +
      '<input name="area" type="text" maxlength="80" value="' + esc(line.area || '') + '" placeholder="' + esc(T('Upper right 1–3')) + '"></label>' +
      '<label class="field"><span>' + esc(T('Stage')) + '</span>' +
      '<input name="stage" type="text" maxlength="80" value="' + esc(line.stage || '') + '" placeholder="' + esc(T('First visit')) + '"></label></div>' +
      '<div class="field-row"><label class="field"><span>' + esc(T('Price')) + '</span>' +
      '<input name="price" type="number" min="0" step="50" inputmode="decimal" value="' + esc(line.price != null ? line.price : 0) + '"></label>' +
      '<label class="field"><span>' + esc(T('Done')) + '</span>' +
      '<select name="done"><option value="0"' + (line.done ? '' : ' selected') + '>' + esc(T('Not yet')) + '</option>' +
      '<option value="1"' + (line.done ? ' selected' : '') + '>' + esc(T('Done')) + '</option></select></label></div>' +
      '<label class="field"><span>' + esc(T('Note')) + '</span>' +
      '<input name="note" type="text" maxlength="300" value="' + esc(line.note || '') + '"></label>' +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px">' +
      (line.id ? '<button class="btn btn-danger btn-block" type="button" id="lineDel">' + esc(T('Delete')) + '</button>' : '') +
      '<button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>' +
      '<button class="btn btn-primary btn-block" type="submit">' + esc(T('Save')) + '</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    var del = form.querySelector('#lineDel');
    if (del) {
      del.addEventListener('click', async function () {
        try {
          await api('tb_plan_lines?id=eq.' + line.id, { method: 'DELETE', prefer: 'return=minimal' });
          /* Redraw the patient file first, then close the sheet: the page behind is already
             showing the new list and total when the sheet goes, so nothing stale is left. */
          await render();
          closeSheet();
          toast(T('Deleted.'));
        } catch (err) { toast(err.message); }
      });
    }
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      var treatment = form.elements.treatment.value.trim();
      if (!treatment) { form.querySelector('#sheetErr').textContent = T('Write the treatment.'); return; }
      btn.disabled = true;
      var body = {
        plan_id: plan.id,
        treatment: treatment,
        area: form.elements.area.value.trim() || null,
        stage: form.elements.stage.value.trim() || null,
        price: Number(form.elements.price.value || 0),
        note: form.elements.note.value.trim() || null,
        done: form.elements.done.value === '1'
      };
      try {
        if (line.id) {
          await api('tb_plan_lines?id=eq.' + line.id, { method: 'PATCH', prefer: 'return=minimal', body: body });
        } else {
          await api('tb_plan_lines', { method: 'POST', prefer: 'return=minimal', body: body });
        }
        await api('tb_plans?id=eq.' + plan.id, { method: 'PATCH', prefer: 'return=minimal', body: { updated_at: new Date().toISOString() } });
        /* Same order as delete: the file redraws with the new line, the new total and the
           done split before the sheet closes, so a save never needs a reload. */
        await render();
        closeSheet();
        toast(T('Saved.'));
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
    window.TB_I18N.applyDom(form);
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
      '<h3>' + esc(T('Change the request')) + '</h3><p class="lede">' + esc(b.patient_name) + ' · ' + esc(T('Phone')) + ' ' + ltr(b.phone) + '</p>' +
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
  /* Lateness against the shift start, never more than one shift long, and zero when the
     arrival is after the shift would already have ended: a night shift is not a
     fifteen-hour lateness. The clinic's day is the target hours divided over 26 days. */
  function lateMinutesOf(arrivedAt, shiftStart, grace, dayHours) {
    if (!arrivedAt) { return 0; }
    var am = parts(arrivedAt).minutes;
    var start = shiftMinutes(shiftStart);
    var len = Math.round((dayHours || 7) * 60);
    if (am > start + len) { return 0; }
    var m = am - start - Number(grace || 0);
    if (m <= 0) { return 0; }
    return Math.min(m, len);
  }

  function dayHoursNow() {
    return Math.round((moneyRules().target / 26) * 10) / 10;
  }

  function myLateMinutes(row) {
    if (!row || !row.arrived_at) { return 0; }
    return lateMinutesOf(row.arrived_at, S.me.shift_start, S.me.grace_minutes, dayHoursNow());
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
      var myPays = await loadPayments(today, today);
      html += paymentsCard(myPays, today, true);
    }

    if (isDoctor()) {
      var present = 0, absent = 0, notMarked = 0;
      var team = S.staff.filter(function (s) { return s.is_active && s.role !== 'doctor' && s.role !== 'external'; });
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
          if (!s.is_active || s.role === 'doctor' || s.role === 'external') { return ''; }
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
    if (!isDoctor()) { wirePayments(main, today); }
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
    var dayHours = dayHoursNow();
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
        var mins = lateMinutesOf(r.arrived_at, person.shift_start, person.grace_minutes, dayHours);
        var late = mins > 0;
        if (late) {
          out.lateTimes++;
          out.lateMinutes += mins;
          out.chargeable += mins;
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
    S.adj = (await api('tb_payroll_adjust?select=*&month=eq.' + from + '&order=created_at.desc')) || [];
    var monthPays = isDoctor() ? await loadPayments(from, to) : [];
    var payTotal = 0, byDay = {};
    monthPays.forEach(function (p) {
      payTotal += Number(p.amount || 0);
      byDay[p.paid_on] = (byDay[p.paid_on] || 0) + Number(p.amount || 0);
    });
    var payCard = '<div class="card"><div class="pay-top"><span class="pk">' + esc(T('Patient payments this month')) +
      '</span><span class="pamt">' + esc(money(payTotal)) + '</span></div>' +
      (Object.keys(byDay).length ? Object.keys(byDay).sort().reverse().map(function (d) {
        return '<div class="day-item"><span>' + esc(dayLabel(d)) + '</span><span class="money">' + esc(money(byDay[d])) + '</span></div>';
      }).join('') : '<div class="muted" style="padding:8px 0">' + esc(T('No payments recorded this month yet.')) + '</div>') +
      '</div>';
    var workDays = (S.settings && S.settings.work_days) || [0, 1, 2, 3, 4];
    var today = todayISO();
    /* Assistants only: the doctor supervises and is not on the attendance list. */
    var people = S.staff.filter(function (s) {
      if (s.role === 'doctor' || s.role === 'external') { return false; }
      if (s.is_active) { return true; }
      return S.monthRows.some(function (r) { return r.user_id === s.id; });
    });

    var body = people.map(function (p) {
      var sum = monthSummary(p, S.monthRows, month, workDays, today);
      var sal = salaryFor(p, S.monthRows, month);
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
        stat(T('Times late'), sum.lateTimes) + stat(T('Minutes late'), sum.lateMinutes, T('min')) +
        stat(T('Hours worked'), hrs(sal.hours), T('h')) + '</div>' +
        (p.role === 'assistant' ? salaryCard(p, sal, isDoctor()) : '') +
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
      (isDoctor() ? payCard : '') +
      body;

    function monShift(delta) {
      var b = month.split('-');
      var d = new Date(Date.UTC(parseInt(b[0], 10), parseInt(b[1], 10) - 1 + delta, 1));
      S.month = d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
      render();
    }
    $('monPrev').addEventListener('click', function () { monShift(-1); });
    $('monNext').addEventListener('click', function () { monShift(1); });
    Array.prototype.forEach.call(main.querySelectorAll('[data-saldet]'), function (b) {
      b.addEventListener('click', function () {
        var p = people.filter(function (x) { return x.id === b.getAttribute('data-saldet'); })[0];
        if (p) { salarySheet(p, salaryFor(p, S.monthRows, month), month); }
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-saladd]'), function (b) {
      b.addEventListener('click', function () {
        var p = people.filter(function (x) { return x.id === b.getAttribute('data-saladd'); })[0];
        if (p) { adjustSheet(p, 'add'); }
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-salsub]'), function (b) {
      b.addEventListener('click', function () {
        var p = people.filter(function (x) { return x.id === b.getAttribute('data-salsub'); })[0];
        if (p) { adjustSheet(p, 'deduct'); }
      });
    });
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
    var dayPays = sel ? await loadPayments(sel, sel) : [];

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
        '</div>' : '') +
      (sel ? paymentsCard(dayPays, sel, true) : '');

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
    wirePayments(main, sel || todayISO());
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
    /* S.records is only filled by the Clinic day and Archive screens, so opening a case from
       a patient file used to throw and show nothing at all. */
    var rec = id ? ((S.records || []).filter(function (r) { return r.id === id; })[0] || null) : null;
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
      '<div style="display:flex;gap:8px">' +
      (rec && isDoctor() ? '<button class="btn btn-danger btn-block" type="button" id="caseDel">' + esc(T('Delete')) + '</button>' : '') +
      '<button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Close')) + '</button>' +
      '<button class="btn btn-primary btn-block" type="submit">' + esc(T('Save')) + '</button></div>'
    );

    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    var caseDel = form.querySelector('#caseDel');
    if (caseDel) {
      caseDel.addEventListener('click', function () { deleteCaseSheet(rec, photos); });
    }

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
    S.emails = {};
    try {
      var mail = (await api('rpc/tb_staff_emails', { method: 'POST', body: {} })) || [];
      mail.forEach(function (r) { S.emails[r.id] = r.email; });
    } catch (e) { S.emails = {}; }
    var workDays = (S.settings && S.settings.work_days) || [0, 1, 2, 3, 4];
    var names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    main.innerHTML =
      '<div class="page-head"><div><h2>Team</h2><div class="page-sub">Who can sign in, and the rules for pay.</div></div>' +
      '<button class="btn btn-primary btn-sm" type="button" id="addStaffBtn">Add person</button></div>' +
      S.staff.map(function (s) {
        var mail = S.emails && S.emails[s.id] ? S.emails[s.id] : '';
        var placeholder = /@staff\.toothbond\.clinic$/i.test(mail);
        var facts = '<span>' + esc(T('Login')) + ' <b>' + esc(s.username) + '</b></span>' +
          '<span>' + esc(T('Email')) + ' <b>' + (mail ? ltr(mail) : esc(T('none on file'))) + '</b></span>' +
          '<span>' + esc(T('Shift')) + ' <b>' + esc(String(s.shift_start).slice(0, 5)) + '</b></span>' +
          '<span>' + esc(T('Grace')) + ' <b>' + esc(s.grace_minutes) + ' ' + esc(T('min')) + '</b></span>';
        var actions = '<button class="btn btn-ghost btn-sm" type="button" data-edit="' + esc(s.id) + '">Edit rules</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-pass="' + esc(s.id) + '">' +
          esc(s.id === S.me.id ? T('Change my password') : T('Set a temporary password')) + '</button>';
        if (s.id !== S.me.id) {
          actions += s.is_active
            ? '<button class="btn btn-danger btn-sm" type="button" data-off="' + esc(s.id) + '">Remove</button>'
            : '<button class="btn btn-ghost btn-sm" type="button" data-on="' + esc(s.id) + '">Allow back in</button>';
        }
        return '<article class="card staff-card' + (s.is_active ? '' : ' is-off') + '" style="' + (s.is_active ? '' : 'opacity:.62') + '">' +
          '<div class="staff-head"><div style="display:flex;gap:10px;align-items:center">' +
          '<span class="avatar">' + esc(initials(s.full_name)) + '</span>' +
          '<div><div class="staff-name">' + esc(s.full_name) + (s.id === S.me.id ? ' <span class="muted">(you)</span>' : '') + '</div>' +
          '<div class="muted">' + esc(s.role === 'doctor' ? T('Doctor · full access') : s.role === 'reception' ? T('Reception · bookings only') : s.role === 'external' ? T('External doctor · own cases and materials only') : T('Assistant')) +
          (s.is_active ? '' : ' · ' + esc(T('removed, cannot sign in'))) + '</div></div></div></div>' +
          '<div class="staff-facts">' + facts + '</div>' +
          ((placeholder || !mail) ? '<div class="staff-note">' + esc(placeholder
            ? T('This is a placeholder address that receives no mail, so a password reset link cannot reach it. A real address has to be added before that works.')
            : T('No email on this account, so a password reset link cannot reach it.')) + '</div>' : '') +
          '<div class="staff-actions">' + actions + '</div></article>';
      }).join('') +
      '<div class="section-title">Clinic rules</div>' +
      '<div class="card"><div class="field" style="margin-bottom:14px"><span>Working days (counted in the month view)</span>' +
      '<div class="wd" id="wdPick">' + names.map(function (n, i) {
        var on = workDays.indexOf(i) !== -1;
        return '<label class="' + (on ? 'is-on' : '') + '"><input type="checkbox" value="' + i + '"' + (on ? ' checked' : '') + '>' + n + '</label>';
      }).join('') + '</div></div>' +
      '<label class="field"><span>Currency</span><input id="curInput" type="text" value="' + esc((S.settings && S.settings.currency) || 'EGP') + '"></label>' +
      '<div class="section-title">Salary and shares</div>' +
      '<label class="field"><span>Base salary in the month</span>' +
      '<input id="rBase" type="number" min="0" step="50" inputmode="decimal" value="' + esc(moneyRules().base) + '"></label>' +
      '<label class="field"><span>Hours in a full month (a working day is this divided by 26)</span>' +
      '<input id="rTarget" type="number" min="0" step="1" inputmode="decimal" value="' + esc(moneyRules().target) + '"></label>' +
      '<label class="field"><span>Outside doctor share (%)</span>' +
      '<input id="rPct" type="number" min="0" max="100" step="1" inputmode="decimal" value="' + esc(moneyRules().pct) + '"></label>' +
      '<label class="field"><span>Google review link</span>' +
      '<input id="rReview" type="url" dir="ltr" placeholder="https://g.page/r/…/review" value="' + esc((S.settings && S.settings.review_url) || '') + '"></label>' +
      '<p class="muted" style="margin:-4px 0 14px">These numbers are the only place the pay figures live. Nothing is deducted automatically: the month view reports the hours, and you add or deduct money yourself.</p>' +
      '<button class="btn btn-ghost btn-block" type="button" id="saveRulesBtn">Save clinic rules</button></div>';

    $('addStaffBtn').addEventListener('click', addStaffSheet);
    Array.prototype.forEach.call(main.querySelectorAll('[data-edit]'), function (b) {
      b.addEventListener('click', function () { editStaffSheet(b.getAttribute('data-edit')); });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-pass]'), function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-pass');
        if (id === S.me.id) { accountSheet(false); } else { passwordSheet(id); }
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-off]'), function (b) {
      b.addEventListener('click', function () { removeStaffSheet(b.getAttribute('data-off')); });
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
          body: {
            work_days: picked.sort(),
            currency: $('curInput').value.trim().toUpperCase() || 'EGP',
            salary_base: Number($('rBase').value || 0),
            target_hours: Number($('rTarget').value || 0),
            external_share_pct: Number($('rPct').value || 0),
            review_url: $('rReview').value.trim() || null,
            updated_at: new Date().toISOString()
          }
        });
        S.settings = (await api('tb_settings?select=*&id=eq.1'))[0];
        toast('Saved.');
        await render();
      } catch (err) { toast(err.message); }
    });
  }

  /* One confirmation screen for anything that removes a record for good: it names the record,
     says what goes with it, and only the last button - which carries the name - deletes.
     Same shape as locking a login. */
  function confirmDeleteSheet(o) {
    var form = sheet(
      '<h3>' + esc(o.title) + '</h3>' +
      '<p class="lede">' + esc(o.lead) + '</p>' +
      (o.rows && o.rows.length ? '<div class="card" style="margin:0 0 12px">' + o.rows.map(function (r) {
        return '<div class="today-row"><div><div class="who-name">' + esc(r.k) + '</div>' +
          (r.s ? '<div class="muted">' + esc(r.s) + '</div>' : '') + '</div>' +
          (r.v ? '<b>' + esc(r.v) + '</b>' : '') + '</div>';
      }).join('') + '</div>' : '') +
      (o.note ? '<div class="warn-band" style="margin-bottom:12px">' + esc(o.note) + '</div>' : '') +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px">' +
      '<button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>' +
      '<button class="btn btn-danger btn-block" type="submit">' + esc(o.danger) + '</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        await o.onConfirm();
        closeSheet();
        toast(T('Deleted.'));
        await render();
      } catch (err) {
        btn.disabled = false;
        var box = form.querySelector('#sheetErr');
        if (box) { box.textContent = err.message; }
      }
    });
  }

  function deletePaymentSheet(row) {
    var when = dayLabel(row.paid_on);
    confirmDeleteSheet({
      title: T('Delete this payment?'),
      lead: T('{amount} recorded for {name} on {day}.', { amount: money(row.amount), name: row.patient_name || '', day: when }),
      rows: [{ k: row.patient_name || '', s: when + (row.note ? ' · ' + row.note : ''), v: money(row.amount) }],
      note: T('It comes off that day and off the month total. This cannot be undone.'),
      danger: T('Delete the payment'),
      onConfirm: async function () {
        await api('tb_payments?id=eq.' + row.id, { method: 'DELETE', prefer: 'return=minimal' });
        await audit('delete', 'payment', row.id, (row.patient_name || '') + ' · ' + money(row.amount) + ' · ' + when);
      }
    });
  }

  function deleteCaseSheet(rec, photos) {
    confirmDeleteSheet({
      title: T('Delete this case?'),
      lead: T('{name}, {day}.', { name: rec.patient_name || '', day: dayLabel(rec.visit_date) }),
      rows: [{ k: rec.case_title || T('Case'), s: rec.patient_name || '', v: dayLabel(rec.visit_date) },
        { k: T('Photos'), s: T('Taken off the file with it'), v: String((photos || []).length) }],
      note: T('The case and its photos go for good. The patient stays in the list if they have other visits, payments or requests.'),
      danger: T('Delete the case'),
      onConfirm: async function () {
        for (var i = 0; i < (photos || []).length; i++) {
          var ph = photos[i];
          try {
            await fetch(CFG.url + '/storage/v1/object/clinic-records/' + ph.storage_path, {
              method: 'DELETE', headers: { apikey: CFG.key, Authorization: 'Bearer ' + (await token()) }
            });
          } catch (e) {}
          await api('tb_record_photos?id=eq.' + ph.id, { method: 'DELETE', prefer: 'return:minimal' });
        }
        await api('tb_records?id=eq.' + rec.id, { method: 'DELETE', prefer: 'return=minimal' });
        await audit('delete', 'case', rec.id, (rec.patient_name || '') + ' · ' + (rec.case_title || '') + ' · ' + dayLabel(rec.visit_date));
      }
    });
  }

  /* A patient is not a row: they are every request, visit, payment and note that carry their
     number. So the screen lists exactly what will go before anything does. */
  function deletePatientSheet(p, planGot) {
    var paid = (p.payments || []).reduce(function (a, y) { return a + Number(y.amount || 0); }, 0);
    var lines = (planGot && planGot.lines) || [];
    var rows = [
      { k: T('Requests'), v: String((p.bookings || []).length) },
      { k: T('Visits'), v: String((p.visits || []).length) },
      { k: T('Payments'), s: T('{n} in total', { n: money(paid) }), v: String((p.payments || []).length) },
      { k: T('Treatment plan'), v: String(lines.length) },
      { k: T('Follow-ups'), v: String((p.follows || []).length) }
    ];
    confirmDeleteSheet({
      title: T('Delete this patient?'),
      lead: T('{name}, {phone}. Everything below goes with them.', { name: p.name || '', phone: p.phone || '' }),
      rows: rows,
      note: T('This removes the whole file: requests, visits and their photos, payments, the treatment plan and follow-ups. It cannot be undone.'),
      danger: T('Delete the patient'),
      onConfirm: async function () {
        var key = p.key;
        var phones = {};
        (p.bookings || []).forEach(function (b) { if (b.phone) { phones[b.phone] = 1; } });
        (p.visits || []).forEach(function (r) { if (r.phone) { phones[r.phone] = 1; } });
        (p.payments || []).forEach(function (y) { if (y.phone) { phones[y.phone] = 1; } });
        if (p.phone) { phones[p.phone] = 1; }
        var digits = Object.keys(phones).map(function (x) { return String(x).replace(/[^\d]/g, ''); }).filter(Boolean);
        var seen = {};
        digits.forEach(function (d) { seen[d.slice(-10)] = 1; });
        function mine(row) { return seen[phoneKey(row.phone)]; }

        var photos = [];
        for (var i = 0; i < (p.visits || []).length; i++) {
          var got = (await api('tb_record_photos?select=*&record_id=eq.' + p.visits[i].id)) || [];
          photos = photos.concat(got);
        }
        for (var j = 0; j < photos.length; j++) {
          try {
            await fetch(CFG.url + '/storage/v1/object/clinic-records/' + photos[j].storage_path, {
              method: 'DELETE', headers: { apikey: CFG.key, Authorization: 'Bearer ' + (await token()) }
            });
          } catch (e) {}
        }
        await api('tb_record_photos?record_id=in.(' + ((p.visits || []).map(function (r) { return r.id; }).join(',') || '00000000-0000-0000-0000-000000000000') + ')', { method: 'DELETE', prefer: 'return=minimal' });
        for (var k = 0; k < (p.visits || []).length; k++) {
          await api('tb_records?id=eq.' + p.visits[k].id, { method: 'DELETE', prefer: 'return=minimal' });
        }
        for (var m = 0; m < (p.payments || []).length; m++) {
          await api('tb_payments?id=eq.' + p.payments[m].id, { method: 'DELETE', prefer: 'return=minimal' });
        }
        for (var n = 0; n < (p.bookings || []).length; n++) {
          await api('tb_bookings?id=eq.' + p.bookings[n].id, { method: 'DELETE', prefer: 'return=minimal' });
        }
        for (var f = 0; f < (p.follows || []).length; f++) {
          await api('tb_followups?id=eq.' + p.follows[f].id, { method: 'DELETE', prefer: 'return=minimal' });
        }
        if (planGot && planGot.plan) {
          await api('tb_plan_lines?plan_id=eq.' + planGot.plan.id, { method: 'DELETE', prefer: 'return=minimal' });
          await api('tb_plans?id=eq.' + planGot.plan.id, { method: 'DELETE', prefer: 'return=minimal' });
        }
        /* A patient has no row of its own, so the history keeps the name and number in the
           detail rather than an id that does not exist. */
        await audit('delete', 'patient', null, (p.name || '') + ' · ' + (p.phone || '') + ' · ' +
          T('{n} visits, {m} payments, {total} in all', {
            n: (p.visits || []).length, m: (p.payments || []).length, total: money(paid)
          }));
      }
    });
  }

  /* Locking a login replaces the person's password and stops them signing in, and the
     button that does it sits next to an edit button on the same card. So it asks again on
     a screen that names the person, and the button that finishes the job carries her name. */
  function removeStaffSheet(id) {
    var person = S.staff.filter(function (s) { return s.id === id; })[0];
    if (!person) { return; }
    var roleText = person.role === 'doctor' ? T('Doctor · full access')
      : person.role === 'reception' ? T('Reception · bookings only')
        : person.role === 'external' ? T('External doctor · own cases and materials only')
          : T('Assistant');
    var form = sheet(
      '<h3 data-i18n-ar="' + esc('أقفل دخول ' + person.full_name + '؟') + '">' + esc('Lock ' + person.full_name + "'s login?") + '</h3>' +
      '<p class="lede">' + esc(T('Their login stops working straight away and their password is replaced. Their attendance, bookings and everything they entered stay in the records, and you can let them back in from this screen.')) + '</p>' +
      '<div class="warn-band">' + esc(T('Check the name below. This is the person who will not be able to sign in.')) + '</div>' +
      '<div class="card" style="margin:0 0 14px"><div class="staff-head"><div style="display:flex;gap:10px;align-items:center">' +
      '<span class="avatar">' + esc(initials(person.full_name)) + '</span>' +
      '<div><div class="staff-name">' + esc(person.full_name) + '</div>' +
      '<div class="muted">' + esc(roleText) + ' · ' + esc(T('Login')) + ' <b>' + esc(person.username) + '</b></div>' +
      '</div></div></div></div>' +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px">' +
      '<button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>' +
      '<button class="btn btn-danger btn-block" type="submit" data-i18n-ar="' + esc('اقفل دخول ' + person.full_name) + '">' + esc('Lock ' + person.full_name + "'s login") + '</button>' +
      '</div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        await callFn({ action: 'remove', id: id });
        closeSheet();
        toast(T('Removed.'));
        await render();
      } catch (err) {
        btn.disabled = false;
        var box = form.querySelector('#sheetErr');
        if (box) { box.textContent = err.message; }
      }
    });
  }

  function staffFields(p) {
    p = p || {};
    return '<div class="field-row"><label class="field"><span>Shift starts</span>' +
      '<input name="shift_start" type="time" value="' + esc(String(p.shift_start || '10:00').slice(0, 5)) + '" required></label>' +
      '<label class="field"><span>Grace (minutes)</span>' +
      '<input name="grace_minutes" type="number" min="0" max="240" step="1" value="' + esc(p.grace_minutes != null ? p.grace_minutes : 10) + '"></label></div>' +
      '<p class="muted" style="margin:-4px 0 14px">Minutes inside the grace period are not counted as late. ' +
      'Late and absence are reported in the month view; nothing is deducted from pay automatically.</p>';
  }

  function addStaffSheet() {
    var form = sheet(
      '<h3>' + esc(T('Add a person')) + '</h3><p class="lede">' + esc(T('They sign in with this login name and password. No email needed.')) + '</p>' +
      '<label class="field"><span>Full name</span><input name="full_name" type="text" placeholder="Sara Ahmed" required></label>' +
      '<label class="field"><span>Login name</span><input name="username" type="text" autocapitalize="none" spellcheck="false" placeholder="sara" required></label>' +
      '<label class="field"><span>First password</span><input name="password" type="text" placeholder="at least 6 characters" required></label>' +
      '<label class="field"><span>Role</span><select name="role"><option value="assistant">Assistant</option><option value="reception">Reception (bookings only)</option><option value="external">External doctor (own cases and materials only)</option><option value="doctor">Doctor (full access)</option></select></label>' +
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
          grace_minutes: Number(f.elements.grace_minutes.value || 0)
        });
        closeSheet();
        toast(T('Added. Give them the login name and password.'));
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
      '<option value="external"' + (p.role === 'external' ? ' selected' : '') + '>External doctor (own cases and materials only)</option>' +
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
            grace_minutes: Number(form.elements.grace_minutes.value || 0)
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
      '<h3>' + esc(T('Set a temporary password')) + '</h3>' +
      '<p class="lede">' + esc(T('For {name}. Tell them this password yourself; they will be asked to choose their own the next time they sign in, and nobody here sees it.', { name: p ? p.full_name : '' })) + '</p>' +
      '<label class="field"><span>' + esc(T('Temporary password')) + '</span><input name="password" type="text" placeholder="' + esc(T('at least 8 characters')) + '" required></label>' +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>' +
      '<button class="btn btn-primary btn-block" type="submit">' + esc(T('Save')) + '</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      if (String(form.elements.password.value || '').length < 8) {
        form.querySelector('#sheetErr').textContent = T('Use at least 8 characters.'); return;
      }
      btn.disabled = true;
      try {
        await callFn({ action: 'password', id: id, password: form.elements.password.value });
        try { await api('rpc/tb_mark_must_change', { method: 'POST', body: { p_id: id } }); } catch (e2) {}
        closeSheet();
        toast(T('Temporary password set. They pick their own the next time they sign in.'));
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
  }

  /* ================= money rules (one place) =================
     Every rate the clinic pays by lives in tb_settings and is read here, so a
     change is one field on the Team screen, not a hunt through the code. */
  function moneyRules() {
    var s = S.settings || {};
    return {
      base: Number(s.salary_base != null ? s.salary_base : 3700),
      target: Number(s.target_hours != null ? s.target_hours : 182),
      pct: Number(s.external_share_pct != null ? s.external_share_pct : 35)
    };
  }

  function hrs(v) {
    return (Math.round(Number(v || 0) * 10) / 10).toLocaleString('en-GB', { maximumFractionDigits: 1 });
  }

  /* Hours are the attendance records: from the arrival stamp to the leaving stamp. */
  function hoursOf(rows, id, dayHours) {
    var hours = 0, open = 0, today = todayISO();
    rows.forEach(function (r) {
      if (r.user_id !== id) { return; }
      if (r.arrived_at && r.left_at) {
        var h = (new Date(r.left_at).getTime() - new Date(r.arrived_at).getTime()) / 3600000;
        if (h > 0) { hours += h; }
      } else if (r.arrived_at) {
        /* Someone forgot to press "I am leaving". The day still counts, at a full
           day's hours, or at the time since they arrived if the day is today. */
        open++;
        if (r.work_date === today) {
          var el = (Date.now() - new Date(r.arrived_at).getTime()) / 3600000;
          hours += Math.max(0, Math.min(dayHours, el));
        } else {
          hours += dayHours;
        }
      }
    });
    return { hours: hours, open: open };
  }

  /* What the month actually produced: hours worked, how much of the arrival was
     late, and how much of the leaving was early. Nothing here decides money —
     the doctor applies any bonus or deduction herself with + and −. */
  function hourStats(person, rows, dayHours) {
    var hours = 0, open = 0, lateH = 0, earlyH = 0, today = todayISO();
    var start = shiftMinutes(person.shift_start);
    var grace = Number(person.grace_minutes || 0);
    var end = start + dayHours * 60;
    rows.forEach(function (r) {
      if (r.user_id !== person.id) { return; }
      if (r.arrived_at && r.left_at) {
        var h = (new Date(r.left_at).getTime() - new Date(r.arrived_at).getTime()) / 3600000;
        if (h > 0) { hours += h; }
      } else if (r.arrived_at) {
        /* No leaving time: the day still counts, at a full day, or at the time
           since they arrived if the day is today. */
        open++;
        if (r.work_date === today) {
          var el = (Date.now() - new Date(r.arrived_at).getTime()) / 3600000;
          hours += Math.max(0, Math.min(dayHours, el));
        } else {
          hours += dayHours;
        }
      }
      if (r.arrived_at) {
        lateH += lateMinutesOf(r.arrived_at, person.shift_start, grace, dayHours) / 60;
      }
      if (r.left_at) {
        var lm = parts(r.left_at).minutes;
        /* A leaving stamp after midnight is the same shift, not seventeen hours early:
           if it reads earlier on the clock than the arrival, it is the next day. */
        if (r.arrived_at && lm < parts(r.arrived_at).minutes) { lm += 1440; }
        if (lm < end) { earlyH += (end - lm) / 60; }
      }
    });
    return { hours: hours, open: open, lateH: lateH, earlyH: earlyH };
  }

  function salaryFor(person, rows, month) {
    var R = moneyRules();
    var dayHours = Math.round((R.target / 26) * 10) / 10;
    var w = hourStats(person, rows, dayHours);
    var hours = Math.round(w.hours * 100) / 100;
    var adds = 0, deducts = 0, entries = [];
    (S.adj || []).forEach(function (a) {
      if (a.user_id !== person.id) { return; }
      if (String(a.month).slice(0, 7) !== month) { return; }
      if (a.kind === 'add') { adds += Number(a.amount || 0); } else { deducts += Number(a.amount || 0); }
      entries.push(a);
    });
    var raw = Math.round((R.base + adds - deducts) * 100) / 100;
    /* Pay never goes below zero: the month is shown as owed at 0 and the
       arithmetic still says what it came to. Easy to change here if he prefers. */
    var net = Math.max(0, raw);
    return {
      hours: hours, open: w.open, lateH: w.lateH, earlyH: w.earlyH, dayHours: dayHours,
      adds: adds, deducts: deducts, net: net, raw: raw, base: R.base, entries: entries
    };
  }

  function salaryCard(person, sum, canEdit) {
    return '<div class="pay">' +
      '<div class="pay-top"><span class="pk">' + esc(T('Salary this month')) + '</span>' +
      '<span class="pamt">' + esc(money(sum.net)) + '</span></div>' +
      '<div class="pay-sub">' + esc(T('{h} hours worked', { h: hrs(sum.hours) })) + ' · ' +
      esc(T('{h} h late', { h: hrs(sum.lateH) })) + ' · ' + esc(T('{h} h left early', { h: hrs(sum.earlyH) })) + '</div>' +
      (sum.open ? '<div class="pay-sub">' + esc(T('{n} day(s) had no leaving time, counted at {h} hours', { n: sum.open, h: hrs(sum.dayHours) })) + '</div>' : '') +
      '<div class="pay-actions">' +
      '<button class="btn btn-ghost btn-sm" type="button" data-saldet="' + esc(person.id) + '">' + esc(T('Details')) + '</button>' +
      (canEdit
        ? '<button class="btn btn-ghost btn-sm" type="button" data-saladd="' + esc(person.id) + '">+ ' + esc(T('Add money')) + '</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-salsub="' + esc(person.id) + '">− ' + esc(T('Deduct money')) + '</button>'
        : '') +
      '</div></div>';
  }

  function payRow(k, v, cls) {
    return '<div class="calc-row' + (cls ? ' ' + cls : '') + '"><span>' + esc(k) + '</span><b class="num">' + esc(v) + '</b></div>';
  }

  function salarySheet(person, sum, month) {
    var lines = '';
    lines += payRow(T('Base salary'), money(sum.base));
    lines += payRow(T('Hours worked'), hrs(sum.hours) + ' ' + T('h'));
    lines += payRow(T('Late arrivals'), hrs(sum.lateH) + ' ' + T('h'));
    lines += payRow(T('Left early'), hrs(sum.earlyH) + ' ' + T('h'));
    if (sum.adds) { lines += payRow(T('Added by hand'), '+ ' + money(sum.adds)); }
    if (sum.deducts) { lines += payRow(T('Deducted by hand'), '− ' + money(sum.deducts)); }
    lines += payRow(T('Net this month'), money(sum.net), 'is-total');
    if (sum.raw < 0) {
      lines += payRow(T('The month came to {n}; pay stops at zero', { n: money(sum.raw) }), money(0));
    }

    var hist = (S.adj || []).filter(function (a) { return a.user_id === person.id; });
    var histHtml = hist.length ? hist.map(function (a) {
      var d = new Date(a.created_at);
      var when = d.toLocaleDateString(LOC(), { day: 'numeric', month: 'short', year: 'numeric' });
      return '<div class="hist-row"><div><strong>' + esc(a.kind === 'add' ? '+' : '−') + ' ' + esc(money(a.amount)) + '</strong>' +
        (a.note ? ' · ' + esc(a.note) : '') + '</div>' +
        '<div class="muted" style="font-size:.78rem">' + esc(monthLabel(String(a.month).slice(0, 7))) + ' · ' +
        esc(a.actor_name || '') + ' · <span class="num">' + esc(when) + '</span></div></div>';
    }).join('') : '<div class="empty" style="padding:18px">' + esc(T('Nothing added or deducted by hand yet.')) + '</div>';

    var form = sheet(
      '<h3>' + esc(T('Salary')) + ' · ' + esc(person.full_name) + '</h3>' +
      '<p class="lede">' + esc(monthLabel(month)) + ' · ' + esc(T('what the month produced')) + '</p>' +
      '<div class="calc-lines">' + lines + '</div>' +
      '<p class="muted" style="margin:10px 0 0">' + esc(T('Nothing is deducted automatically. Any bonus or deduction is added by hand and stays in the history.')) + '</p>' +
      '<div class="section-title">' + esc(T('Added and deducted by hand')) + '</div>' +
      '<div class="hist-list">' + histHtml + '</div>' +
      '<div style="display:flex;gap:8px;margin-top:14px">' +
      '<button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Close')) + '</button>' +
      '</div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    window.TB_I18N.applyDom(form);
  }

  function adjustSheet(person, kind) {
    var form = sheet(
      '<h3>' + esc(kind === 'add' ? T('Add money') : T('Deduct money')) + '</h3>' +
      '<p class="lede">' + esc(person.full_name) + ' · ' + esc(monthLabel(S.month)) + '</p>' +
      '<label class="field"><span>' + esc(T('Amount')) + '</span>' +
      '<input name="amount" type="number" min="1" step="1" inputmode="decimal" required></label>' +
      '<label class="field"><span>' + esc(T('What is it for')) + '</span>' +
      '<input name="note" type="text" maxlength="300" placeholder="' + esc(T('Materials, advance, bonus…')) + '"></label>' +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>' +
      '<button class="btn btn-primary btn-block" type="submit">' + esc(T('Save')) + '</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      var amount = Number(form.elements.amount.value || 0);
      if (!(amount > 0)) { form.querySelector('#sheetErr').textContent = T('Write an amount.'); return; }
      var left = Number(item.quantity || 0);
      if (!adding && amount > left) {
        form.querySelector('#sheetErr').textContent = left <= 0
          ? T('This item is out. Add to it first.')
          : T('Only {n} left.', { n: hrs(left) });
        return;
      }
      btn.disabled = true;
      try {
        await api('tb_payroll_adjust', {
          method: 'POST', prefer: 'return=minimal',
          body: {
            user_id: person.id, month: S.month + '-01', kind: kind, amount: amount,
            note: form.elements.note.value.trim() || null,
            actor_id: S.me.id, actor_name: S.me.full_name
          }
        });
        await audit(kind === 'add' ? 'pay_add' : 'pay_deduct', 'payroll', person.id,
          person.full_name + ' · ' + money(amount) + (form.elements.note.value.trim() ? ' · ' + form.elements.note.value.trim() : ''));
        closeSheet();
        toast(T('Saved.'));
        await render();
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
    window.TB_I18N.applyDom(form);
  }

  /* ================= patient payments ================= */
  async function loadPayments(from, to) {
    return (await api('tb_payments?select=*&paid_on=gte.' + from + '&paid_on=lte.' + to + '&order=paid_on.desc,created_at.desc&limit=500')) || [];
  }

  function paymentsCard(rows, dateISO, canAdd, heading) {
    var total = 0;
    rows.forEach(function (r) { total += Number(r.amount || 0); });
    var list = rows.length ? rows.map(function (r) {
      var d = new Date(r.created_at);
      var when = d.toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: CFG.tz });
      return '<div class="today-row"><div><div class="who-name">' + esc(r.patient_name) + '</div>' +
        '<div class="muted">' + (r.note ? esc(r.note) + ' · ' : '') + '<span class="num">' + esc(when) + '</span>' +
        (r.actor_name ? ' · ' + esc(r.actor_name) : '') + '</div></div>' +
        '<div style="display:flex;align-items:center;gap:8px"><b class="money">' + esc(money(r.amount)) + '</b>' +
        (isDoctor() ? '<button class="icon-x" type="button" data-delpay="' + esc(r.id) + '"' +
          ' data-amount="' + esc(r.amount) + '" data-name="' + esc(r.patient_name || '') + '"' +
          ' data-day="' + esc(r.paid_on) + '" data-note="' + esc(r.note || '') + '" aria-label="' + esc(T('Delete')) + '">&times;</button>' : '') +
        '</div></div>';
    }).join('') : '<div class="empty" style="padding:16px">' + esc(T('No payments recorded for this day yet.')) + '</div>';

    return '<div class="section-title">' + esc(heading || T('Patient payments')) + '</div>' +
      '<div class="card">' +
      '<div class="pay-top"><span class="pk">' + esc(dateISO === todayISO() ? T('Paid today') : T('Paid on {day}', { day: dayLabel(dateISO) })) + '</span>' +
      '<span class="pamt">' + esc(money(total)) + '</span></div>' +
      list +
      (canAdd ? '<button class="btn btn-ghost btn-block" type="button" id="addPayBtn" style="margin-top:10px">' +
        esc(T('Record a payment')) + '</button>' : '') +
      '</div>';
  }

  function wirePayments(root, dateISO) {
    var add = root.querySelector('#addPayBtn');
    if (add) { add.addEventListener('click', function () { paymentSheet(dateISO); }); }
    Array.prototype.forEach.call(root.querySelectorAll('[data-delpay]'), function (b) {
      b.addEventListener('click', function () {
        deletePaymentSheet({
          id: b.getAttribute('data-delpay'), amount: b.getAttribute('data-amount'),
          patient_name: b.getAttribute('data-name'), paid_on: b.getAttribute('data-day'),
          note: b.getAttribute('data-note')
        });
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-delpay-old]'), function (b) {
      b.addEventListener('click', async function () {
        if (!confirm(T('Delete this payment?'))) { return; }
        try {
          await api('tb_payments?id=eq.' + b.getAttribute('data-delpay'), { method: 'DELETE', prefer: 'return=minimal' });
          toast(T('Deleted.'));
          await render();
        } catch (err) { toast(err.message); }
      });
    });
  }

  function paymentSheet(dateISO, patient) {
    var day = dateISO || todayISO();
    patient = patient || null;
    var form = sheet(
      '<h3>' + esc(T('Record a payment')) + '</h3>' +
      '<p class="lede">' + esc(dayLabel(day)) + ' · ' + esc(T('what the patient paid')) + '</p>' +
      '<label class="field"><span>' + esc(T('Patient name')) + '</span><input name="patient_name" type="text" maxlength="120" value="' +
        esc(patient ? patient.name : '') + '" required></label>' +
      '<label class="field"><span>' + esc(T('Amount')) + '</span>' +
      '<input name="amount" type="number" min="1" step="1" inputmode="decimal" required></label>' +
      '<label class="field"><span>' + esc(T('Note')) + '</span><input name="note" type="text" maxlength="300" placeholder="' + esc(T('Deposit, remaining balance…')) + '"></label>' +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>' +
      '<button class="btn btn-primary btn-block" type="submit">' + esc(T('Save')) + '</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      var amount = Number(form.elements.amount.value || 0);
      var name = form.elements.patient_name.value.trim();
      if (!name) { form.querySelector('#sheetErr').textContent = T('Write the patient name.'); return; }
      if (!(amount > 0)) { form.querySelector('#sheetErr').textContent = T('Write an amount.'); return; }
      btn.disabled = true;
      try {
        await api('tb_payments', {
          method: 'POST', prefer: 'return=minimal',
          body: {
            patient_name: name, amount: amount, paid_on: day,
            phone: (patient && patient.phone) ? patient.phone : null,
            note: form.elements.note.value.trim() || null,
            created_by: S.me.id, actor_name: S.me.full_name
          }
        });
        closeSheet();
        toast(T('Payment recorded.'));
        await render();
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
    window.TB_I18N.applyDom(form);
  }

  /* ---------------- admin: stock, waste, team in one tab ---------------- */
  async function viewAdmin(main) {
    var which = S.admin || 'inventory';
    if (which === 'waste') { await viewWaste(main); }
    else if (which === 'reviews') { await viewReviews(main); }
    else if (which === 'team') { await viewTeam(main); }
    else if (which === 'log') { await viewLog(main); }
    else { which = 'inventory'; await viewInventory(main); }
    var chips = [['inventory', T('Inventory')], ['waste', T('Waste')], ['reviews', T('Reviews')], ['team', T('Team')], ['log', T('History')]];
    main.insertAdjacentHTML('afterbegin',
      '<div class="chips" style="margin-bottom:6px">' + chips.map(function (c) {
        return '<button class="chip' + (which === c[0] ? ' is-on' : '') + '" type="button" data-admin="' + c[0] + '">' + esc(c[1]) + '</button>';
      }).join('') + '<a class="chip" href="xrays/" style="text-decoration:none">' + esc(T('X-rays')) + '</a></div>');
    Array.prototype.forEach.call(main.querySelectorAll('[data-admin]'), function (b) {
      b.addEventListener('click', function () {
        S.admin = b.getAttribute('data-admin');
        render();
      });
    });
  }

  /* ================= inventory (الجرد) — the doctor only ================= */
  async function viewInventory(main) {
    var canEdit = isDoctor() || isAssistant();
    var canAdd = isDoctor();
    S.inv = (await api('tb_inventory?select=*&order=name.asc')) || [];
    var urls = {};
    for (var i = 0; i < S.inv.length; i++) {
      if (S.inv[i].photo_path) { urls[S.inv[i].id] = await photoUrl(S.inv[i].photo_path); }
    }
    function invCard(it) {
      var q = Number(it.quantity || 0);
      var out = q <= 0;
      return '<article class="card inv-card' + (out ? ' is-out' : '') + '">' +
        '<div class="inv-top">' +
        (urls[it.id] ? '<button class="inv-thumb-btn" type="button" data-photo="' + esc(it.id) + '" aria-label="' + esc(T('See the picture')) + '">' +
          '<img class="inv-thumb" src="' + esc(urls[it.id]) + '" alt=""></button>' : '') +
        '<div class="inv-name"><div class="who-name">' + esc(it.name) + '</div>' +
        '<div class="muted">' + (it.unit ? ' ' + esc(it.unit) : '') + '</div></div>' +
        '<div class="inv-qty' + (out ? ' is-zero' : '') + '"><span class="num">' + esc(hrs(q)) + '</span>' +
        (it.unit ? ' <small>' + esc(it.unit) + '</small>' : '') + '</div></div>' +
        (canEdit ? '<div class="inv-actions">' +
          (out
            ? '<button class="btn btn-ghost btn-sm" type="button" disabled>' + esc(T('Out of stock')) + '</button>'
            : '<button class="btn btn-ghost btn-sm" type="button" data-move="' + esc(it.id) + '" data-sign="-1">− ' + esc(T('Take out')) + '</button>') +
          '<button class="btn btn-ghost btn-sm" type="button" data-move="' + esc(it.id) + '" data-sign="1">+ ' + esc(T('Add')) + '</button>' +
          (isDoctor() ? '<button class="btn btn-ghost btn-sm" type="button" data-hist="' + esc(it.id) + '">' + esc(T('History')) + '</button>' +
            '<button class="btn btn-danger btn-sm" type="button" data-delitem="' + esc(it.id) + '">' + esc(T('Delete')) + '</button>' : '') +
          '</div>' : '') + '</article>';
    }
    var inStock = S.inv.filter(function (it) { return Number(it.quantity || 0) > 0; });
    var outOfStock = S.inv.filter(function (it) { return Number(it.quantity || 0) <= 0; });
    var shown = S.showOut ? S.inv : inStock;
    var body = S.inv.length
      ? (shown.length ? shown.map(invCard).join('')
        : '<div class="card"><div class="empty">' + esc(T('Everything you keep is out of stock right now.')) + '</div></div>')
      : '<div class="card"><div class="empty"><strong>' + esc(T('Nothing in the inventory yet')) + '</strong>' +
        esc(T('Add the materials you keep at the clinic, then add or take out as you use them.')) + '</div></div>';

    main.innerHTML =
      '<div class="page-head"><div><h2>' + esc(T('Inventory')) + '</h2>' +
      '<div class="page-sub">' + esc(isDoctor() ? T('What is in the clinic, and every change to it.') : T('What is in the clinic.')) + '</div></div>' +
      (canAdd ? '<button class="btn btn-primary btn-sm" type="button" id="addItemBtn">' + esc(T('Add an item')) + '</button>' : '') + '</div>' +
      '<div class="note-band" style="margin-bottom:14px">' +
      esc(isDoctor() ? T('You and your assistant both see this screen. Every change is kept in the history.')
        : T('Every change you make is kept, with your name on it.')) + '</div>' +
      (outOfStock.length
        ? '<button class="btn btn-ghost btn-block" type="button" id="showOutBtn" style="margin-bottom:14px">' +
          esc(S.showOut
            ? T('Hide what is out ({n})', { n: outOfStock.length })
            : T('Show what is out ({n})', { n: outOfStock.length })) + '</button>'
        : '') +
      body;

    if (canAdd) { $('addItemBtn').addEventListener('click', addItemSheet); }
    var showOutBtn = $('showOutBtn');
    if (showOutBtn) {
      showOutBtn.addEventListener('click', function () { S.showOut = !S.showOut; render(); });
    }
    Array.prototype.forEach.call(main.querySelectorAll('[data-photo]'), function (b) {
      b.addEventListener('click', function () {
        var it = S.inv.filter(function (x) { return x.id === b.getAttribute('data-photo'); })[0];
        if (it && urls[it.id]) { photoView(it, urls[it.id]); }
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-move]'), function (b) {
      b.addEventListener('click', function () {
        var it = S.inv.filter(function (x) { return x.id === b.getAttribute('data-move'); })[0];
        moveSheet(it, Number(b.getAttribute('data-sign')));
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-hist]'), function (b) {
      b.addEventListener('click', function () {
        var it = S.inv.filter(function (x) { return x.id === b.getAttribute('data-hist'); })[0];
        invHistorySheet(it);
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-delitem]'), function (b) {
      b.addEventListener('click', function () {
        var it = S.inv.filter(function (x) { return x.id === b.getAttribute('data-delitem'); })[0];
        if (it) { deleteItemSheet(it); }
      });
    });
  }

  /* Deleting an item takes that item and its own movements, nothing else.
     The movements go with it by the database's own cascade on item_id, so no
     other item's quantity is ever touched. */
  function deleteItemSheet(it) {
    var form = sheet(
      '<h3>' + esc(T('Delete this item?')) + '</h3>' +
      '<p class="lede">' + esc(T('{name} and every change recorded against it go together. No other item changes.', { name: it.name })) + '</p>' +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>' +
      '<button class="btn btn-danger btn-block" type="submit">' + esc(T('Delete')) + '</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        await api('tb_inventory?id=eq.' + it.id, { method: 'DELETE', prefer: 'return=minimal' });
        await audit('delete', 'inventory', it.id, it.name);
        await render();
        closeSheet();
        toast(T('Deleted.'));
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
    window.TB_I18N.applyDom(form);
  }

  /* The label on a material is small on a phone. One tap opens it at full size. */
  function photoView(item, url) {
    var box = document.createElement('div');
    box.className = 'photo-view';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', item.name);
    box.innerHTML = '<img src="' + esc(url) + '" alt="' + esc(item.name) + '">' +
      '<div class="photo-view-cap">' + esc(item.name) + '</div>';
    function close() {
      box.remove();
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) { if (e.key === 'Escape') { close(); } }
    box.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    document.body.appendChild(box);
  }

  function addItemSheet() {
    var form = sheet(
      '<h3>' + esc(T('Add an item')) + '</h3>' +
      '<p class="lede">' + esc(T('It starts at the quantity you write, or at zero.')) + '</p>' +
      '<label class="field"><span>' + esc(T('Material name')) + '</span><input name="name" type="text" maxlength="120" placeholder="' + esc(T('Composite resin A2')) + '" required></label>' +
      '<div class="field-row"><label class="field"><span>' + esc(T('Quantity')) + '</span>' +
      '<input name="quantity" type="number" min="0" step="1" value="0"></label>' +
      '<label class="field"><span>' + esc(T('Unit')) + '</span><input name="unit" type="text" maxlength="24" placeholder="' + esc(T('box, tube, piece')) + '"></label></div>' +
      '<label class="btn btn-ghost btn-block" style="margin:6px 0 12px">' + esc(T('Add a photo')) +
      '<input id="invPhoto" type="file" accept="image/*" capture="environment" style="display:none"></label>' +
      '<p class="muted" id="invPhotoName" style="margin-top:-8px"></p>' +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>' +
      '<button class="btn btn-primary btn-block" type="submit">' + esc(T('Save')) + '</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    var fileInput = form.querySelector('#invPhoto');
    fileInput.addEventListener('change', function () {
      var f = fileInput.files && fileInput.files[0];
      form.querySelector('#invPhotoName').textContent = f ? f.name : '';
    });
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      var name = form.elements.name.value.trim();
      if (!name) { form.querySelector('#sheetErr').textContent = T('Write the material name.'); return; }
      btn.disabled = true;
      try {
        var rows = await api('tb_inventory', {
          method: 'POST', prefer: 'return=representation',
          body: {
            name: name,
            quantity: Number(form.elements.quantity.value || 0),
            unit: form.elements.unit.value.trim() || null,
            created_by: S.me.id
          }
        });
        var item = rows && rows[0];
        var file = fileInput.files && fileInput.files[0];
        if (item && file) {
          var tok = await token();
          var ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
          var path = 'inventory/' + item.id + '.' + ext;
          var up = await fetch(CFG.url + '/storage/v1/object/clinic-records/' + path, {
            method: 'POST',
            headers: { apikey: CFG.key, Authorization: 'Bearer ' + tok, 'Content-Type': file.type || 'image/jpeg' },
            body: file
          });
          if (up.ok) {
            await api('tb_inventory?id=eq.' + item.id, { method: 'PATCH', prefer: 'return=minimal', body: { photo_path: path } });
          }
        }
        if (item && Number(form.elements.quantity.value || 0) > 0) {
          await api('tb_inventory_moves', {
            method: 'POST', prefer: 'return=minimal',
            body: { item_id: item.id, delta: Number(form.elements.quantity.value || 0), quantity_after: Number(form.elements.quantity.value || 0), note: T('Opening quantity'), actor_id: S.me.id, actor_name: S.me.full_name }
          });
        }
        closeSheet();
        toast(T('Saved.'));
        await render();
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
    window.TB_I18N.applyDom(form);
  }

  function moveSheet(item, sign) {
    if (!item) { return; }
    var adding = sign > 0;
    var form = sheet(
      '<h3>' + esc(adding ? T('Add to the stock') : T('Take out of the stock')) + '</h3>' +
      '<p class="lede">' + esc(item.name) + ' · ' + esc(T('now {n}', { n: hrs(item.quantity) })) + '</p>' +
      '<label class="field"><span>' + esc(T('How much')) + '</span>' +
      '<input name="amount" type="number" min="0.5" step="0.5" inputmode="decimal" required></label>' +
      '<label class="field"><span>' + esc(T('Note')) + '</span><input name="note" type="text" maxlength="300" placeholder="' + esc(T('Used on a patient, new delivery…')) + '"></label>' +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>' +
      '<button class="btn btn-primary btn-block" type="submit">' + esc(T('Save')) + '</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      var amount = Number(form.elements.amount.value || 0);
      if (!(amount > 0)) { form.querySelector('#sheetErr').textContent = T('Write an amount.'); return; }
      var left = Number(item.quantity || 0);
      if (!adding && amount > left) {
        form.querySelector('#sheetErr').textContent = left <= 0
          ? T('This item is out. Add to it first.')
          : T('Only {n} left.', { n: hrs(left) });
        return;
      }
      btn.disabled = true;
      try {
        await api('rpc/tb_inv_move', {
          method: 'POST',
          body: { p_item: item.id, p_delta: adding ? amount : -amount, p_note: form.elements.note.value.trim() || null }
        });
        closeSheet();
        toast(T('Saved.'));
        await render();
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
    window.TB_I18N.applyDom(form);
  }

  async function invHistorySheet(item) {
    if (!item) { return; }
    var rows = (await api('tb_inventory_moves?select=*&item_id=eq.' + item.id + '&order=created_at.desc&limit=200')) || [];
    var body = rows.length ? rows.map(function (m) {
      var d = new Date(m.created_at);
      var when = d.toLocaleDateString(LOC(), { day: 'numeric', month: 'short' }) + ' · ' +
        d.toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: CFG.tz });
      return '<div class="hist-row"><div><strong class="num">' + esc(Number(m.delta) > 0 ? '+' + hrs(m.delta) : '−' + hrs(-Number(m.delta))) + '</strong>' +
        ' → <span class="num">' + esc(hrs(m.quantity_after)) + '</span>' +
        (m.note ? ' · ' + esc(m.note) : '') + '</div>' +
        '<div class="muted" style="font-size:.78rem">' + esc(m.actor_name || '') + ' · <span class="num">' + esc(when) + '</span></div></div>';
    }).join('') : '<div class="empty" style="padding:18px">' + esc(T('No changes recorded yet.')) + '</div>';
    var form = sheet('<h3>' + esc(item.name) + '</h3><p class="lede">' + esc(T('Every change, so you can see what the stock was on any day.')) + '</p>' +
      '<div class="hist-list">' + body + '</div>' +
      '<button class="btn btn-ghost btn-block" type="button" data-close style="margin-top:12px">' + esc(T('Close')) + '</button>');
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    window.TB_I18N.applyDom(form);
  }

  /* ================= external doctors and material waste ================= */
  function cairoOffset(dateISO) {
    try {
      var f = new Intl.DateTimeFormat('en-US', { timeZone: CFG.tz, timeZoneName: 'longOffset' });
      var p = f.formatToParts(new Date(dateISO + 'T12:00:00Z')).filter(function (x) { return x.type === 'timeZoneName'; })[0];
      var v = p && p.value ? p.value.replace('GMT', '') : '';
      return v || '+02:00';
    } catch (e) { return '+02:00'; }
  }
  function clinicStamp(dateISO, timeStr) {
    if (!timeStr) { return null; }
    return dateISO + 'T' + timeStr + ':00' + cairoOffset(dateISO);
  }
  function clockOf(iso) {
    if (!iso) { return ''; }
    return hhmm(iso);
  }

  function extTotals(days, mats) {
    var R = moneyRules();
    var cases = 0, caseCost = 0;
    (days || []).forEach(function (d) {
      var c = Number(d.cases_count || 0);
      cases += c;
      caseCost += c * Number(d.cost_per_case || 0);
    });
    var share = caseCost * R.pct / 100;
    var clinicShare = caseCost - share;
    var matTotal = 0;
    (mats || []).forEach(function (m) {
      matTotal += Number(m.total != null ? m.total : (Number(m.quantity || 0) * Number(m.price || 0)));
    });
    return {
      cases: cases, caseCost: caseCost, share: share, clinicShare: clinicShare,
      matTotal: matTotal, docNet: share - matTotal, clinicNet: clinicShare + matTotal, pct: R.pct
    };
  }

  function extFacts(t, showClinic) {
    var clinic = showClinic === false ? '' :
      '<div><span class="pk">' + esc(T('Net for the clinic')) + '</span>' +
      '<div class="net-amt is-clinic">' + esc(money(t.clinicNet)) + '</div></div>';
    return '<div class="stat-grid" style="margin-top:12px">' +
      stat(T('Cases'), t.cases) + stat(T('Case value'), money(t.caseCost)) +
      stat(T('Share {pct}%', { pct: t.pct }), money(t.share)) + stat(T('Materials'), money(t.matTotal)) + '</div>' +
      '<div class="net-row"><div><span class="pk">' + esc(T(showClinic === false ? 'Your net' : 'Net for the doctor')) + '</span>' +
      '<div class="net-amt">' + esc(money(t.docNet)) + '</div></div>' + clinic + '</div>';
  }

  async function viewWaste(main) {
    S.extMonth = S.extMonth || todayISO().slice(0, 7);
    var from = S.extMonth + '-01', to = monthEnd(S.extMonth);
    S.extStaff = (await api('tb_staff?select=*&role=eq.external&order=full_name.asc')) || [];
    S.extDays = (await api('tb_external_days?select=*&work_date=gte.' + from + '&work_date=lte.' + to)) || [];
    S.mats = (await api('tb_materials?select=*&material_date=gte.' + from + '&material_date=lte.' + to + '&order=created_at.desc')) || [];

    var allDays = [], allMats = S.mats.slice();
    var cards = S.extStaff.map(function (p) {
      var days = S.extDays.filter(function (d) { return d.staff_id === p.id; });
      var mats = S.mats.filter(function (m) { return m.staff_id === p.id; });
      allDays = allDays.concat(days);
      var t = extTotals(days, mats);
      var matRows = mats.length ? mats.slice(0, 6).map(function (m) {
        return '<div class="day-item"><span>' + esc(m.name) + '</span><span class="muted num">' +
          esc(hrs(m.quantity)) + ' × <span class="money">' + esc(money(m.price)) + '</span></span><span class="money">' + esc(money(m.total)) + '</span></div>';
      }).join('') : '<div class="muted" style="padding:8px 0">' + esc(T('No materials charged this month.')) + '</div>';
      return '<article class="card">' +
        '<div class="staff-head"><div style="display:flex;gap:10px;align-items:center">' +
        '<span class="avatar">' + esc(initials(p.full_name)) + '</span>' +
        '<div><div class="staff-name">' + esc(p.full_name) + '</div>' +
        '<div class="muted">' + esc(T('External doctor')) + ' · ' + esc(T('{n} day(s) this month', { n: days.length })) + '</div></div></div>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-extday="' + esc(p.id) + '">' + esc(T('Add a day')) + '</button></div>' +
        extFacts(t) +
        '<div class="section-title">' + esc(T('Materials charged to this doctor')) + '</div>' +
        matRows +
        '<button class="btn btn-ghost btn-block" type="button" data-extmat="' + esc(p.id) + '" style="margin-top:8px">' +
        esc(T('Charge materials')) + '</button></article>';
    }).join('');

    var total = extTotals(allDays, allMats);
    main.innerHTML =
      '<div class="page-head"><div><h2>' + esc(T('Material waste')) + '</h2>' +
      '<div class="page-sub">' + esc(T('What each outside doctor owes for materials, and what is left for the clinic.')) + '</div></div></div>' +
      '<div class="card card-tight month-nav">' +
      '<button class="btn btn-ghost btn-sm" type="button" id="wPrev" aria-label="Previous month">&#8249;</button>' +
      '<div class="month-name">' + esc(monthLabel(S.extMonth)) + '</div>' +
      '<button class="btn btn-ghost btn-sm" type="button" id="wNext" aria-label="Next month">&#8250;</button></div>' +
      (S.extStaff.length ? cards : '<div class="card"><div class="empty"><strong>' + esc(T('No outside doctors yet')) + '</strong>' +
        esc(T('Add one from Team with the role External doctor, and they sign in with their own login.')) + '</div></div>') +
      (S.extStaff.length ? '<div class="card"><div class="section-title" style="margin-top:0">' + esc(T('The clinic this month')) + '</div>' +
        extFacts(total) + '</div>' : '');

    function shift(delta) {
      var b = S.extMonth.split('-');
      var d = new Date(Date.UTC(parseInt(b[0], 10), parseInt(b[1], 10) - 1 + delta, 1));
      S.extMonth = d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
      render();
    }
    $('wPrev').addEventListener('click', function () { shift(-1); });
    $('wNext').addEventListener('click', function () { shift(1); });
    Array.prototype.forEach.call(main.querySelectorAll('[data-extday]'), function (b) {
      b.addEventListener('click', function () {
        var p = S.extStaff.filter(function (x) { return x.id === b.getAttribute('data-extday'); })[0];
        extDaySheet(p, null);
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll('[data-extmat]'), function (b) {
      b.addEventListener('click', function () {
        var p = S.extStaff.filter(function (x) { return x.id === b.getAttribute('data-extmat'); })[0];
        materialSheet(p);
      });
    });
  }

  function extDaySheet(person, existing) {
    if (!person) { return; }
    var d = existing || null;
    var dayISO = d ? d.work_date : todayISO();
    var form = sheet(
      '<h3>' + esc(T('A day for {name}', { name: person.full_name })) + '</h3>' +
      '<p class="lede">' + esc(T('Arrival, leaving, and what they did that day.')) + '</p>' +
      '<label class="field"><span>' + esc(T('Date')) + '</span><select name="work_date">' + dayOptions(dayISO, -365, 30) + '</select></label>' +
      '<div class="field-row"><label class="field"><span>' + esc(T('Arrived')) + '</span>' +
      '<input name="arrived" type="time" value="' + esc(d && d.arrived_at ? clockOf(d.arrived_at) : '') + '"></label>' +
      '<label class="field"><span>' + esc(T('Left')) + '</span>' +
      '<input name="left" type="time" value="' + esc(d && d.left_at ? clockOf(d.left_at) : '') + '"></label></div>' +
      '<div class="field-row"><label class="field"><span>' + esc(T('Number of cases')) + '</span>' +
      '<input name="cases_count" type="number" min="0" step="1" value="' + esc(d ? d.cases_count : 0) + '"></label>' +
      '<label class="field"><span>' + esc(T('Cost per case')) + '</span>' +
      '<input name="cost_per_case" type="number" min="0" step="1" inputmode="decimal" value="' + esc(d ? d.cost_per_case : 0) + '"></label></div>' +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>' +
      '<button class="btn btn-primary btn-block" type="submit">' + esc(T('Save')) + '</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      var dateISO = form.elements.work_date.value || todayISO();
      var body = {
        staff_id: person.id,
        work_date: dateISO,
        arrived_at: clinicStamp(dateISO, form.elements.arrived.value),
        left_at: clinicStamp(dateISO, form.elements.left.value),
        cases_count: Number(form.elements.cases_count.value || 0),
        cost_per_case: Number(form.elements.cost_per_case.value || 0),
        updated_at: new Date().toISOString()
      };
      btn.disabled = true;
      try {
        await api('tb_external_days?on_conflict=staff_id,work_date', {
          method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: body
        });
        closeSheet();
        toast(T('Saved.'));
        await render();
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
    window.TB_I18N.applyDom(form);
  }

  function materialSheet(person, asExternal) {
    if (!person) { return; }
    var today = todayISO();
    var form = sheet(
      '<h3>' + esc(T('Charge materials')) + '</h3>' +
      '<p class="lede">' + esc(person.full_name) + ' · ' + esc(T('the total comes off their share')) + '</p>' +
      '<label class="field"><span>' + esc(T('Material name')) + '</span>' +
      '<input name="name" type="text" maxlength="120" placeholder="' + esc(T('Composite, alginate, burs')) + '" required></label>' +
      '<div class="field-row"><label class="field"><span>' + esc(T('Quantity')) + '</span>' +
      '<input name="quantity" type="number" min="0.5" step="0.5" inputmode="decimal" required></label>' +
      '<label class="field"><span>' + esc(T('Price each')) + '</span>' +
      '<input name="price" type="number" min="0" step="1" inputmode="decimal" required></label></div>' +
      (asExternal ? '' : '<label class="field"><span>' + esc(T('Date')) + '</span><select name="material_date">' + dayOptions(today, -365, 30) + '</select></label>') +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>' +
      '<button class="btn btn-primary btn-block" type="submit">' + esc(T('Save')) + '</button></div>'
    );
    form.querySelector('[data-close]').addEventListener('click', closeSheet);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      var name = form.elements.name.value.trim();
      var qty = Number(form.elements.quantity.value || 0);
      var price = Number(form.elements.price.value || 0);
      if (!name) { form.querySelector('#sheetErr').textContent = T('Write the material name.'); return; }
      if (!(qty > 0)) { form.querySelector('#sheetErr').textContent = T('Write an amount.'); return; }
      btn.disabled = true;
      try {
        await api('tb_materials', {
          method: 'POST', prefer: 'return=minimal',
          body: {
            staff_id: person.id,
            material_date: asExternal ? today : (form.elements.material_date.value || today),
            name: name, quantity: qty, price: price,
            created_by: S.me.id, actor_name: S.me.full_name
          }
        });
        closeSheet();
        toast(T('Saved.'));
        await render();
      } catch (err) {
        btn.disabled = false;
        form.querySelector('#sheetErr').textContent = err.message;
      }
    });
    window.TB_I18N.applyDom(form);
  }

  /* ================= an outside doctor's own screens ================= */
  async function extDaySave(patch) {
    var today = todayISO();
    var rows = (await api('tb_external_days?select=*&staff_id=eq.' + S.me.id + '&work_date=eq.' + today)) || [];
    if (rows.length) {
      await api('tb_external_days?id=eq.' + rows[0].id, {
        method: 'PATCH', prefer: 'return=minimal',
        body: Object.assign({ updated_at: new Date().toISOString() }, patch)
      });
    } else {
      await api('tb_external_days', {
        method: 'POST', prefer: 'return=minimal',
        body: Object.assign({ staff_id: S.me.id, work_date: today }, patch)
      });
    }
  }

  async function viewExtWork(main) {
    var today = todayISO();
    var month = today.slice(0, 7);
    var from = month + '-01', to = monthEnd(month);
    var days = (await api('tb_external_days?select=*&staff_id=eq.' + S.me.id + '&work_date=gte.' + from + '&work_date=lte.' + to + '&order=work_date.desc')) || [];
    var mats = (await api('tb_materials?select=*&staff_id=eq.' + S.me.id + '&material_date=gte.' + from + '&material_date=lte.' + to)) || [];
    var mine = days.filter(function (d) { return d.work_date === today; })[0] || null;
    var t = extTotals(days, mats);

    var state = mine && mine.arrived_at
      ? (mine.left_at ? T('You left at {time}', { time: clockOf(mine.left_at) }) : T('You are here since {time}', { time: clockOf(mine.arrived_at) }))
      : T('Not marked yet');

    main.innerHTML =
      '<div class="page-head"><div><h2>' + esc(T('My work')) + '</h2>' +
      '<div class="page-sub">' + esc(dayLabel(today)) + '</div></div></div>' +
      '<div class="card"><div class="stamp-grid stamp-grid-2">' +
      stampBtn('arrived', T('I have arrived'), T('Record the time you came in'), mine && mine.arrived_at) +
      stampBtn('left', T('I am leaving'), T('Record the time you go home'), mine && mine.left_at) +
      '</div><div class="today-row" style="margin-top:14px;border-top:1px solid var(--line);padding-top:14px">' +
      '<div class="who-name">' + esc(state) + '</div></div></div>' +
      '<div class="card">' +
      '<div class="section-title" style="margin-top:0">' + esc(T('Your cases today')) + '</div>' +
      '<label class="field"><span>' + esc(T('Number of cases')) + '</span>' +
      '<input id="extCases" type="number" min="0" step="1" inputmode="numeric" value="' + esc(mine ? mine.cases_count : 0) + '"></label>' +
      '<label class="field"><span>' + esc(T('Cost per case')) + '</span>' +
      '<input id="extCost" type="number" min="0" step="1" inputmode="decimal" value="' + esc(mine ? mine.cost_per_case : 0) + '"></label>' +
      '<button class="btn btn-primary btn-block" type="button" id="extSaveCases">' + esc(T('Save')) + '</button></div>' +
      '<div class="card"><div class="section-title" style="margin-top:0">' + esc(monthLabel(month)) + '</div>' +
      extFacts(t, false) + '</div>';

    Array.prototype.forEach.call(main.querySelectorAll('[data-stamp]'), function (b) {
      b.addEventListener('click', async function () {
        b.disabled = true;
        try {
          var action = b.getAttribute('data-stamp');
          await extDaySave(action === 'arrived' ? { arrived_at: new Date().toISOString() } : { left_at: new Date().toISOString() });
          toast(T('Saved.'));
          await render();
        } catch (err) { b.disabled = false; toast(err.message); }
      });
    });
    var saveBtn = main.querySelector('#extSaveCases');
    if (saveBtn) {
      saveBtn.addEventListener('click', async function () {
        saveBtn.disabled = true;
        try {
          await extDaySave({
            cases_count: Number(main.querySelector('#extCases').value || 0),
            cost_per_case: Number(main.querySelector('#extCost').value || 0)
          });
          toast(T('Saved.'));
          await render();
        } catch (err) { saveBtn.disabled = false; toast(err.message); }
      });
    }
  }

  async function viewExtMaterials(main) {
    var month = todayISO().slice(0, 7);
    var from = month + '-01', to = monthEnd(month);
    var days = (await api('tb_external_days?select=*&staff_id=eq.' + S.me.id + '&work_date=gte.' + from + '&work_date=lte.' + to)) || [];
    var mats = (await api('tb_materials?select=*&staff_id=eq.' + S.me.id + '&material_date=gte.' + from + '&material_date=lte.' + to + '&order=created_at.desc')) || [];
    var t = extTotals(days, mats);
    var list = mats.length ? mats.map(function (m) {
      var d = new Date(m.created_at);
      var when = d.toLocaleDateString(LOC(), { day: 'numeric', month: 'short' });
      return '<div class="day-item"><span>' + esc(m.name) + '<div class="muted" style="font-size:.76rem"><span class="num">' + esc(when) + '</span></div></span>' +
        '<span class="muted num">' + esc(hrs(m.quantity)) + ' × <span class="money">' + esc(money(m.price)) + '</span></span>' +
        '<span class="money">' + esc(money(m.total)) + '</span></div>';
    }).join('') : '<div class="empty" style="padding:18px">' + esc(T('No materials charged this month.')) + '</div>';

    main.innerHTML =
      '<div class="page-head"><div><h2>' + esc(T('Materials')) + '</h2>' +
      '<div class="page-sub">' + esc(T('What you used, and what comes off your share.')) + '</div></div>' +
      '<button class="btn btn-primary btn-sm" type="button" id="extMatBtn">' + esc(T('Add a material')) + '</button></div>' +
      '<div class="card">' + list + '</div>' +
      '<div class="card"><div class="section-title" style="margin-top:0">' + esc(monthLabel(month)) + '</div>' +
      extFacts(t, false) + '</div>';
    main.querySelector('#extMatBtn').addEventListener('click', function () { materialSheet(S.me, true); });
  }

  /* ---------------- account + start ---------------- */
  var ACTIONS = {
    confirm: 'Confirmed a request',
    seen: 'Marked a request as seen',
    cancel: 'Cancelled a request',
    delete: 'Deleted a request',
    edit: 'Changed the time of a request',
    add: 'Added a booking',
    no_show: 'Marked a patient as did not come',
    pay_add: 'Added money to a salary',
    pay_deduct: 'Deducted money from a salary'
  };

  /* What each kind of record is called in the history, so a deletion reads plainly. */
  /* A deletion says what was deleted, not just "a request". */
  var ENTITY_DELETE = {
    booking: 'Deleted a request', payment: 'Deleted a payment', case: 'Deleted a case',
    patient: 'Deleted a patient file', inventory: 'Deleted an inventory item'
  };
  function auditLabel(r) {
    if (r.action === 'delete' && ENTITY_DELETE[r.entity]) { return T(ENTITY_DELETE[r.entity]); }
    return T(ACTIONS[r.action] || r.action) + (ENTITY_WORD[r.entity] ? ' · ' + T(ENTITY_WORD[r.entity]) : '');
  }

  var ENTITY_WORD = {
    booking: 'Request', payment: 'Payment', case: 'Case', patient: 'Patient file',
    inventory: 'Inventory item', staff: 'Team', plan: 'Treatment plan'
  };

  /* The same history as a screen, for the admin side, so it is not buried behind the
     bookings inbox. Doctor only, like the table itself. */
  async function viewLog(main) {
    var rows = (await api('tb_audit?select=*&order=created_at.desc&limit=200')) || [];
    main.innerHTML =
      '<div class="page-head"><div><h2>' + esc(T('History')) + '</h2>' +
      '<div class="page-sub">' + esc(T('Who did what, and when. Every deletion is kept here.')) + '</div></div></div>' +
      '<div class="card">' + (rows.length ? rows.map(function (r) {
        var d = new Date(r.created_at);
        var when = d.toLocaleDateString(LOC(), { day: 'numeric', month: 'short' }) + ' · ' +
          d.toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit', hour12: false });
        return '<div class="today-row"><div><div class="who-name">' + esc(r.actor_name || '') + '</div>' +
          '<div class="muted">' + esc(auditLabel(r)) + (r.detail ? ' · ' + esc(r.detail) : '') + '</div></div>' +
          '<span class="muted num" style="font-size:.78rem">' + esc(when) + '</span></div>';
      }).join('') : '<div class="empty">' + esc(T('No activity yet.')) + '</div>') + '</div>';
    window.TB_I18N.applyDom(main);
  }

  async function auditSheet() {
    var rows = (await api('tb_audit?select=*&order=created_at.desc&limit=120')) || [];
    var body = rows.length ? rows.map(function (r) {
      var d = new Date(r.created_at);
      var when = d.toLocaleDateString(LOC(), { day: 'numeric', month: 'short' }) + ' · ' +
        d.toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit', hour12: false });
      return '<div class="audit-row"><div><strong>' + esc(r.actor_name || '') + '</strong> · ' + esc(auditLabel(r)) + '</div>' +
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

  function accountSheet(forced) {
    if (forced) {
      /* Escape closes a dialog by default. A temporary password has to be replaced, so this
         one stays open until it is. */
      var dlg = $('sheet');
      var stop = function (e) { e.preventDefault(); };
      dlg.addEventListener('cancel', stop);
      var drop = function () { dlg.removeEventListener('cancel', stop); dlg.removeEventListener('close', drop); };
      dlg.addEventListener('close', drop);
    }
    var form = sheet(
      '<h3>' + esc(forced ? T('Choose a new password') : S.me.full_name) + '</h3>' +
      '<p class="lede">' + esc(forced
        ? T('You are signed in with a temporary password. Pick your own now; nobody else will know it.')
        : T('Signed in as {name}. Change your own password here whenever you like.', { name: S.me.username })) + '</p>' +
      '<label class="field"><span>' + esc(T('Current password')) + '</span>' +
      '<input name="current" type="password" autocomplete="current-password" required></label>' +
      '<label class="field"><span>' + esc(T('New password')) + '</span>' +
      '<input name="password" type="password" autocomplete="new-password" placeholder="' + esc(T('at least 8 characters')) + '" required></label>' +
      '<label class="field"><span>' + esc(T('New password again')) + '</span>' +
      '<input name="again" type="password" autocomplete="new-password" required></label>' +
      '<p class="error" id="sheetErr"></p>' +
      '<div style="display:flex;gap:8px">' +
      (forced ? '' : '<button class="btn btn-ghost btn-block" type="button" data-close>' + esc(T('Cancel')) + '</button>') +
      '<button class="btn btn-primary btn-block" type="submit">' + esc(T('Change password')) + '</button></div>' +
      (forced ? '' : '<button class="btn btn-ghost btn-block" type="button" id="signOutAll" style="margin-top:10px">' + esc(T('Sign out everywhere')) + '</button>')
    );
    var closeBtn = form.querySelector('[data-close]');
    if (closeBtn) { closeBtn.addEventListener('click', closeSheet); }
    var allBtn = form.querySelector('#signOutAll');
    if (allBtn) { allBtn.addEventListener('click', function () { signOutEverywhere(); }); }
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var pw = form.elements.password.value;
      var again = form.elements.again.value;
      if (pw.length < 8) { form.querySelector('#sheetErr').textContent = T('Use at least 8 characters.'); return; }
      if (pw !== again) { form.querySelector('#sheetErr').textContent = T('The two new passwords do not match.'); return; }
      var btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        /* Prove they know the current password before changing it: the provider
           itself checks it, we do not compare anything ourselves. */
        var me = await apiAuthUser();
        await tokenCall('password', { email: me.email, password: form.elements.current.value });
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
        if (S.me.must_change_password) {
          S.me.must_change_password = false;
          try { await api('rpc/tb_clear_must_change', { method: 'POST', body: {} }); } catch (e2) {}
        }
        closeSheet();
        toast(T('Password changed.'));
      } catch (err) {
        btn.disabled = false;
        var msg = err.message || '';
        form.querySelector('#sheetErr').textContent =
          /invalid|credentials|wrong login/i.test(msg) ? T('That is not your current password.') : msg;
      }
    });
  }

  /* Who am I, according to the provider: it holds the email, the staff row does not. */
  async function apiAuthUser() {
    var tok = await token();
    var res = await fetch(CFG.url + '/auth/v1/user', {
      headers: { apikey: CFG.key, Authorization: 'Bearer ' + tok }
    });
    var j = {};
    try { j = await res.json(); } catch (e) {}
    if (!res.ok || !j.email) { throw new Error('Could not read your account.'); }
    return j;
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
        /* Same rule as boot: a temporary password cannot be used to browse. This path is the
           one a person actually takes on their first sign-in. */
        if (S.me.must_change_password) { accountSheet(true); }
        seedSeenBookings().then(rtConnect);
      } catch (e2) {
        err.textContent = e2.message || 'Could not sign in.';
        $('loginView').hidden = false;
        $('appView').hidden = true;
      } finally {
        btn.disabled = false;
        btn.textContent = T('Sign in');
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
    $('whoBtn').addEventListener('click', function () { if (S.me) { accountSheet(false); } });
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
