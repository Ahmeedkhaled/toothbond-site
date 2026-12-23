/* Tooth Bond — X-rays.
   The clinic PC runs NanoPix for the intraoral sensor. This page takes the images NanoPix
   writes and files each one on the right patient, or leaves it in the queue when it cannot
   be certain. Nothing is attached to a patient on a guess: a wrong X-ray on the wrong file
   is a clinical error.

   The images never touch the public page: they live in the private clinic-records bucket,
   and every call here goes through the xray-upload function, which checks the caller. */
(function () {
  'use strict';

  var CFG = {
    url: 'https://lcyswpkyqayznmkpanoi.supabase.co',
    key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxjeXN3cGt5cWF5em5ta3Bhbm9pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5NTYxNjAsImV4cCI6MjExMzUzMjE2MH0.ij66Y6xBQjv1yVRQN6VCDp9_b30daDbivF5hMpfgpq0',
    fn: '/functions/v1/xray-upload'
  };
  var KEY = 'tb_staff_session_v1';
  var LKEY = 'tb_lang';
  var SCAN_MS = 15000;
  var REFRESH_MS = 30000;
  var OK_EXT = { jpg: 1, jpeg: 1, png: 1, bmp: 1, webp: 1 };

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  function lang() { try { return localStorage.getItem(LKEY) === 'ar' ? 'ar' : 'en'; } catch (e) { return 'en'; } }
  var AR = {
    'X-rays': 'الأشعة',
    'Images off the NanoPix sensor, filed on the patient they belong to.': 'صور سينسور NanoPix، بتتحفظ على المريض بتاعها.',
    'The NanoPix folder': 'فولدر NanoPix',
    'Not set up on this computer yet': 'لسه مش متظبط على الكمبيوتر ده',
    'Choose the folder NanoPix saves its images in, once. After that this page sends every new image by itself.': 'اختار الفولدر اللي NanoPix بيحفظ فيه الصور، مرة واحدة. بعد كده الصفحة بتبعت كل صورة جديدة لوحدها.',
    'Choose the NanoPix folder': 'اختار فولدر NanoPix',
    'Watching': 'بيتابع',
    'Stopped': 'واقف',
    'Needs one tap': 'محتاج ضغطة',
    'Resume watching': 'كمّل المتابعة',
    'Check now': 'افحص دلوقتي',
    'Change folder': 'غيّر الفولدر',
    'Stop': 'وقّف',
    'Sent from this page': 'اتبعتت من الصفحة دي',
    'Waiting to be filed': 'مستنية تتحفظ',
    'Filed': 'اتحفظت',
    'Last check': 'آخر فحص',
    'Never': 'لسه',
    'To file': 'للتحفظ',
    'Nothing waiting. Every image is on a patient.': 'مفيش حاجة مستنية. كل الصور اتحفظت على المريض.',
    'File it': 'احفظها',
    'Search the patient': 'دوّر على المريض',
    'Search by name or phone': 'بالاسم أو التليفون',
    'No patient matches that.': 'مفيش مريض بالاسم أو الرقم ده.',
    'File all {n} from this folder': 'احفظ ال{n} كلهم من الفولدر ده',
    'Not a patient image': 'مش صورة مريض',
    'New patient': 'مريض جديد',
    'Save and file': 'احفظ واربط',
    'Cancel': 'إلغاء',
    'Recent': 'آخر اللي اتحفظ',
    'Undo': 'رجّع',
    'Undone.': 'رجعت للقايمة.',
    'Undone. That folder will ask again.': 'رجعت للقايمة. الفولدر ده هيسأل تاني مش هيحفظ لوحده.',
    'Filed on': 'اتحفظت على',
    'visit': 'زيارة',
    'sent to': 'اتبعتت على',
    'The always-on watcher': 'المراقب اللي بيشتغل لوحده',
    'This page only files while it is open in a tab. For hands-off, put this small script on the clinic PC: it runs in the background with nothing to install, and uses a key made here, so no password sits on that computer.': 'الصفحة دي بتحفظ الصور وهي مفتوحة بس. لو عايزها تشتغل لوحدها على طول، حط السكربت الصغير ده على كمبيوتر العيادة: بيشتغل في الخلفية من غير تركيب، وبستخدم مفتاح بيتعمل هنا، فمفيش باسورد على الكمبيوتر ده.',
    'Make a key for this PC': 'اعمل مفتاح للكمبيوتر ده',
    'Copy the script': 'انسخ السكربت',
    'Copied.': 'اتنسخ.',
    'Keys': 'المفاتيح',
    'Revoke': 'الغي',
    'Revoked': 'ملغي',
    'This browser cannot watch a folder': 'المتصفح ده مش بيعرف يتابع فولدر',
    'Open this page in Chrome or Edge on the clinic PC. On a phone or another browser, the queue below still works: you can file images by hand, you just cannot point it at the folder.': 'افتح الصفحة دي على كروم أو إيدج على كمبيوتر العيادة. على الموبايل أو متصفح تاني، القايمة تحت لسه شغالة: تقدر تحفظ الصور بإيدك، بس مش هتقدر تختار الفولدر.',
    'Sign in first': 'سجّل الدخول الأول',
    'The X-ray page opens inside the staff area. Sign in there, then come back.': 'صفحة الأشعة بتتفتح من جوه منطقة الفريق. سجّل الدخول هناك وارجع.',
    'Go to the staff area': 'روح لمنطقة الفريق',
    'Uploading…': 'بيتبعت…',
    'That image did not go through.': 'الصورة دي مابعتتش.',
    'Filed on {name}.': 'اتحفظت على {name}.',
    'It is in the queue. Pick the patient.': 'نزلت في القايمة. اختار المريض.',
    'This image is already in.': 'الصورة دي موجودة بالفعل.',
    'A name is needed.': 'محتاج اسم.',
    'Only the doctor and the assistant can file X-rays.': 'الدكتورة والمساعدة بس اللي بيحفظوا الأشعة.',
    'NanoPix is saving .dcm files. Set it to save JPG or PNG, or the images cannot be shown.': 'NanoPix بيحفظ ملفات dcm. ظبطه يحفظ JPG أو PNG، وإلا الصور مش هتظهر.',
    'Checking…': 'بيفحص…',
    'Back to the staff area': 'رجوع لمنطقة الفريق',
    'Close': 'إغلاق',
    'This PC': 'الكمبيوتر ده',
    'No preview': 'مفيش معاينة',
    'all {n}': 'ال{n} كلهم',
    'Search the patient first.': 'دوّر على المريض الأول.',
    '{n} images could not be sent': '{n} صورة مابعتتش',
    'Download xray-watch.ps1': 'نزّل xray-watch.ps1',
    'Full name': 'الاسم بالكامل',
    'Check the first batch by eye': 'بص على أول كام صورة بعينك',
    'We do not know yet how NanoPix arranges its folders, so look at the first images and the patient each one landed on before you trust it.': 'لسه مش عارفين NanoPix بيرتب الفولدرات إزاي، فبص على أول كام صورة والمريض اللي اتحفظت عليه قبل ما تعتمد عليها.',
    'The number in the file name and the folder point at two different patients. Pick the patient yourself.': 'الرقم اللي في اسم الصورة والفولدر بيقولوا مريضين مختلفين. اختار المريض بنفسك.',
    'That number is used by more than one patient. Pick the patient yourself.': 'الرقم ده مستعمل لأكتر من مريض. اختار المريض بنفسك.',
    'This patient has more than one visit. Pick the visit.': 'المريض ده له أكتر من زيارة. اختار الزيارة.',
    'No visit is recorded for this patient yet. Add a case.': 'مفيش زيارة مسجلة للمريض ده لسه. اعمل حالة.',
    'Pick the patient.': 'اختار المريض.',
    'visit on {d}': 'زيارة {d}',
    'Phone': 'التليفون'
  };
  function T(s, v) {
    var out = lang() === 'ar' && AR[s] ? AR[s] : s;
    if (v) { out = out.replace(/\{(\w+)\}/g, function (_, k) { return v[k] != null ? v[k] : ''; }); }
    return out;
  }

  var S = {
    me: null,
    items: [],
    filed: [],
    counts: { new: 0, filed: 0, ignored: 0 },
    suggest: {},
    results: {},
    open: {},
    newForm: null,
    watching: false,
    folderName: '',
    lastCheck: null,
    sent: 0,
    busy: false,
    devices: [],
    script: null,
    unsupported: !(window.showDirectoryPicker),
    timer: null,
    refresh: null,
    dcm: false,
    failed: []
  };

  /* ---------------- session ---------------- */
  function readSession() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function saveSession(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }

  async function token() {
    var s = readSession();
    if (!s) { return null; }
    if (Date.now() < s.expires_at) { return s.access_token; }
    var res = await fetch(CFG.url + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.key },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    });
    if (!res.ok) { return null; }
    var j = await res.json();
    var ns = {
      access_token: j.access_token, refresh_token: j.refresh_token,
      expires_at: Date.now() + ((j.expires_in || 3600) * 1000) - 60000, email: s.email, user_id: s.user_id
    };
    saveSession(ns);
    return ns.access_token;
  }

  async function call(action, body) {
    var tok = await token();
    if (!tok) { throw new Error(T('Sign in first')); }
    var res = await fetch(CFG.url + CFG.fn, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.key, Authorization: 'Bearer ' + tok },
      body: JSON.stringify(Object.assign({ action: action }, body || {}))
    });
    var data = {};
    try { data = await res.json(); } catch (e) {}
    if (!res.ok || data.error) { throw new Error(data.error || 'That did not work.'); }
    return data;
  }

  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('is-on'); }, 2600);
  }

  /* ---------------- the folder, remembered across visits ---------------- */
  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open('tb_xray', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function idbGet(k) {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var t = db.transaction('kv', 'readonly').objectStore('kv').get(k);
        t.onsuccess = function () { res(t.result); };
        t.onerror = function () { res(null); };
      });
    }).catch(function () { return null; });
  }
  function idbSet(k, v) {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(v, k);
        tx.oncomplete = function () { res(true); };
        tx.onerror = function () { res(false); };
      });
    }).catch(function () { return false; });
  }

  function seenKey(name, size, mtime) { return name + '|' + size + '|' + mtime; }
  async function seenLoad() { return (await idbGet('seen')) || {}; }
  async function seenSave(o) {
    var keys = Object.keys(o);
    if (keys.length > 4000) {
      keys.sort(function (a, b) { return o[a] - o[b]; });
      keys.slice(0, keys.length - 3000).forEach(function (k) { delete o[k]; });
    }
    await idbSet('seen', o);
  }

  /* ---------------- sending one image ---------------- */
  function extOf(n) { var m = /\.([a-z0-9]+)$/i.exec(n || ''); return m ? m[1].toLowerCase() : ''; }
  async function sha256hex(buf) {
    var d = await crypto.subtle.digest('SHA-256', buf);
    return Array.prototype.map.call(new Uint8Array(d), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  async function toJpeg(file) {
    var bmp = await createImageBitmap(file);
    var c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    c.getContext('2d').drawImage(bmp, 0, 0);
    return await new Promise(function (res) { c.toBlob(res, 'image/jpeg', 0.95); });
  }

  async function sendOne(file, folderRel) {
    var name = file.name;
    var blob = file;
    var ext = extOf(name);
    if (ext === 'bmp' || file.size > 14 * 1024 * 1024) {
      try { blob = await toJpeg(file); name = name.replace(/\.[a-z0-9]+$/i, '') + '.jpg'; }
      catch (e) { throw new Error(T('That image did not go through.') + ' ' + file.name); }
    }
    var buf = await blob.arrayBuffer();
    var fp = await sha256hex(buf);
    var tok = await token();
    if (!tok) { throw new Error(T('Sign in first')); }
    var res = await fetch(CFG.url + CFG.fn + '?action=file', {
      method: 'POST',
      headers: {
        apikey: CFG.key,
        Authorization: 'Bearer ' + tok,
        'Content-Type': blob.type || 'image/jpeg',
        'x-xray-name': encodeURIComponent(name),
        'x-xray-folder': encodeURIComponent(folderRel || ''),
        'x-xray-taken': String(file.lastModified || ''),
        'x-xray-fingerprint': fp,
        'x-xray-source': 'page'
      },
      body: blob
    });
    var data = {};
    try { data = await res.json(); } catch (e) {}
    if (!res.ok || data.error) { throw new Error(data.error || T('That image did not go through.')); }
    return data;
  }

  /* ---------------- walking the folder ---------------- */
  async function walk(dir, rel, depth, out) {
    if (depth > 3) { return; }
    var it;
    try { it = dir.entries(); } catch (e) { return; }
    while (true) {
      var step = await it.next();
      if (step.done) { break; }
      var name = step.value[0], h = step.value[1];
      if (h.kind === 'directory') {
        await walk(h, rel ? rel + '/' + name : name, depth + 1, out);
      } else {
        var e = extOf(name);
        if (e === 'dcm' || e === 'dicom' || e === 'tif' || e === 'tiff') { S.dcm = true; continue; }
        if (!OK_EXT[e]) { continue; }
        out.push({ handle: h, name: name, folder: rel });
      }
    }
  }

  async function scan() {
    if (S.busy || !S.watching) { return; }
    var root = await idbGet('dir');
    if (!root) { return; }
    S.busy = true;
    try {
      var files = [];
      await walk(root, '', 0, files);
      var seen = await seenLoad();
      var sent = 0;
      for (var i = 0; i < files.length; i++) {
        var f = files[i];
        var fh = await f.handle.getFile();
        var k = seenKey(f.name, fh.size, fh.lastModified);
        if (seen[k]) { continue; }
        try {
          var r = await sendOne(fh, f.folder);
          seen[k] = Date.now();
          S.sent++;
          sent++;
          if (r.status === 'queued') { toast(T('It is in the queue. Pick the patient.')); }
        } catch (e) {
          seen[k] = Date.now();
          S.failed.push({ name: f.name, message: e.message });
          if (S.failed.length > 20) { S.failed.shift(); }
          toast(e.message);
        }
      }
      await seenSave(seen);
      S.lastCheck = new Date();
      if (sent) { await refreshAll(); }
      renderFolder();
    } catch (e) {
      toast(e.message);
      renderFolder();
    } finally {
      S.busy = false;
    }
  }

  function startWatch() {
    if (S.timer) { clearInterval(S.timer); }
    S.watching = true;
    S.timer = setInterval(scan, SCAN_MS);
    scan();
  }
  function stopWatch() {
    S.watching = false;
    if (S.timer) { clearInterval(S.timer); S.timer = null; }
    render();
  }

  async function chooseFolder() {
    try {
      var h = await window.showDirectoryPicker({ id: 'nanopix', mode: 'read' });
      await idbSet('dir', h);
      await idbSet('seen', {});
      S.folderName = h.name;
      S.sent = 0;
      startWatch();
      toast(T('Watching') + ' — ' + h.name);
    } catch (e) {
      if (e && e.name !== 'AbortError') { toast(e.message || String(e)); }
    }
  }

  async function resumeFolder() {
    var h = await idbGet('dir');
    if (!h) { chooseFolder(); return; }
    var p = await h.requestPermission({ mode: 'read' });
    if (p === 'granted') { startWatch(); }
  }

  /* ---------------- queue ---------------- */
  async function refreshAll() {
    try {
      var list = await call('list', { status: 'all' });
      S.items = (list.items || []).filter(function (x) { return x.status === 'new'; });
      S.filed = (list.items || []).filter(function (x) { return x.status === 'filed'; }).slice(0, 12);
      S.counts = list.counts || S.counts;
      S.me = list.me || S.me;
      await suggestFor(S.items);
      var a = document.activeElement;
      if (a && a.tagName === 'INPUT') { return; }
      render();
    } catch (e) {
      toast(e.message);
    }
  }

  async function suggestFor(items) {
    var folders = {};
    items.forEach(function (x) { if (x.folder_key) { folders[x.folder_key] = 1; } });
    var keys = Object.keys(folders).slice(0, 5);
    for (var i = 0; i < keys.length; i++) {
      if (S.suggest[keys[i]]) { continue; }
      var last = keys[i].split('/').pop() || '';
      var guess = last.replace(/[\d_\-\.]+/g, ' ').trim();
      if (guess.length < 3) { continue; }
      try {
        var r = await call('patients', { q: guess });
        S.suggest[keys[i]] = (r.patients || []).slice(0, 3);
      } catch (e) { S.suggest[keys[i]] = []; }
    }
  }

  async function search(itemId, q) {
    try {
      var r = await call('patients', { q: q });
      S.results[itemId] = r.patients || [];
    } catch (e) { S.results[itemId] = []; }
    var box = document.getElementById('res-' + itemId);
    if (box) { box.innerHTML = resultsHtml(itemId, S.results[itemId]); }
  }

  async function assign(item, patient, allFolder) {
    try {
      var r = await call('assign', { xray_id: item.id, record_id: patient.record_id, all_folder: !!allFolder });
      toast(T('Filed on {name}.', { name: r.patient_name || patient.name }));
      S.results[item.id] = null;
      await refreshAll();
    } catch (e) { toast(e.message); }
  }

  async function ignore(item) {
    try { await call('ignore', { xray_id: item.id }); await refreshAll(); }
    catch (e) { toast(e.message); }
  }
  async function undo(item) {
    try {
      var r = await call('undo', { xray_id: item.id });
      toast(r && r.forgot_folder ? T('Undone. That folder will ask again.') : T('Undone.'));
      await refreshAll();
    } catch (e) { toast(e.message); }
  }
  async function newPatient(item, form) {
    var name = form.querySelector('[name=name]').value.trim();
    var phone = form.querySelector('[name=phone]').value.trim();
    if (!name) { toast(T('A name is needed.')); return; }
    try {
      await call('newcase', { xray_id: item.id, name: name, phone: phone, case_title: 'X-ray' });
      toast(T('Filed on {name}.', { name: name }));
      S.newForm = null;
      await refreshAll();
    } catch (e) { toast(e.message); }
  }

  /* ---------------- rendering ---------------- */
  function when(iso) {
    if (!iso) { return ''; }
    var d = new Date(iso);
    var loc = lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
    return d.toLocaleString(loc, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  function day(iso) {
    if (!iso) { return ''; }
    var d = new Date(String(iso).length <= 10 ? iso + 'T12:00:00' : iso);
    var loc = lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
    return d.toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function size(n) { return n ? Math.round(n / 1024) + ' KB' : ''; }

  function folderCard() {
    return '<div class="card" id="folderCard">' + folderCardBody() + '</div>';
  }
  function renderFolder() {
    var el = document.getElementById('folderCard');
    if (el) { el.innerHTML = folderCardBody(); wireFolder(); }
  }
  function folderCardBody() {
    var supported = !S.unsupported;
    var body = '';
    if (!supported) {
      body = '<p class="muted">' + esc(T('This browser cannot watch a folder')) + '</p>';
    } else if (!S.folderName) {
      body = '<p class="muted">' + esc(T('Choose the folder NanoPix saves its images in, once. After that this page sends every new image by itself.')) + '</p>' +
        '<div class="watch-actions"><button class="btn btn-primary btn-sm" id="pickFolder" type="button">' + esc(T('Choose the NanoPix folder')) + '</button></div>';
    } else {
      var state = S.watching ? '<span class="pill pill-ok">' + esc(T('Watching')) + '</span>'
        : '<span class="pill pill-warn">' + esc(T('Needs one tap')) + '</span>';
      body =
        '<div class="folder-row"><div class="folder-icon">' +
        '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>' +
        '</div><div style="min-width:0"><div class="folder-name">' + esc(S.folderName) + '</div>' +
        '<div class="tiny">' + state + ' · ' + esc(T('Last check')) + ': ' + (S.lastCheck ? esc(when(S.lastCheck.toISOString())) : esc(T('Never'))) + '</div></div></div>' +
        '<div class="stats">' +
        '<div class="stat"><b class="num">' + S.sent + '</b><span>' + esc(T('Sent from this page')) + '</span></div>' +
        '<div class="stat"><b class="num">' + (S.counts['new'] || 0) + '</b><span>' + esc(T('Waiting to be filed')) + '</span></div>' +
        '<div class="stat"><b class="num">' + (S.counts.filed || 0) + '</b><span>' + esc(T('Filed')) + '</span></div>' +
        '</div>' +
        '<div class="watch-actions">' +
        (S.watching ? '<button class="btn btn-ghost btn-sm" id="scanNow" type="button">' + esc(T('Check now')) + '</button>' +
          '<button class="btn btn-ghost btn-sm" id="stopWatch" type="button">' + esc(T('Stop')) + '</button>'
          : '<button class="btn btn-primary btn-sm" id="resumeWatch" type="button">' + esc(T('Resume watching')) + '</button>') +
        '<button class="btn btn-ghost btn-sm" id="pickFolder" type="button">' + esc(T('Change folder')) + '</button>' +
        '</div>';
    }
    if (S.dcm) { body += '<p class="error">' + esc(T('NanoPix is saving .dcm files. Set it to save JPG or PNG, or the images cannot be shown.')) + '</p>'; }
    if (S.failed.length) {
      body += '<p class="error">' + esc(T('{n} images could not be sent', { n: S.failed.length })) + ': ' +
        esc(S.failed.slice(-3).map(function (f) { return f.name; }).join(', ')) + '</p>';
    }
    return '<div class="folder-name" style="margin-bottom:8px">' + esc(T('The NanoPix folder')) + '</div>' + body;
  }

  function queueItem(x) {
    var sug = x.reason === 'conflict' ? [] : (S.suggest[x.folder_key] || []);
    var res = S.results[x.id];
    var sameFolder = S.items.filter(function (y) { return y.folder_key && y.folder_key === x.folder_key; }).length;
    var html =
      '<article class="xitem"><div class="xitem-top">' +
      '<button class="thumb" type="button" data-zoom="' + esc(x.url || '') + '">' +
      (x.url ? '<img src="' + esc(x.url) + '" alt="">' : '<span class="tiny">' + esc(T('No preview')) + '</span>') +
      '</button><div class="xmeta">' +
      '<div class="xname ltr">' + esc(x.file_name) + '</div>' +
      '<div class="xsub">' + esc(when(x.taken_at || x.created_at)) + ' · ' + esc(size(x.byte_size)) + '</div>' +
      (x.folder_key ? '<div class="xsub ltr">' + esc(x.folder_key) + '</div>' : '') +
      (x.patient_name ? '<div class="xsub"><span class="pill pill-info">' + esc(x.patient_name) + '</span></div>' : '') +
      (x.status === 'new' && x.reason ? '<div class="xsub" style="color:var(--warn);font-weight:600">' + esc(reasonText(x.reason)) + '</div>' : '') +
      '</div></div>';

    if (x.visits && x.visits.length) {
      html += '<div class="chips">' + x.visits.slice(0, 4).map(function (v) {
        return '<button class="chip" type="button" data-assign="' + esc(x.id) + '" data-rec="' + esc(v.record_id) + '" data-name="' + esc(x.patient_name || '') + '">' +
          esc(T('visit on {d}', { d: day(v.visit_date) })) + '</button>';
      }).join('') + '</div>';
    }

    if (sug.length) {
      html += '<div class="chips">' + sug.map(function (p, i) {
        return '<button class="chip" type="button" data-assign="' + esc(x.id) + '" data-rec="' + esc(p.record_id) + '" data-name="' + esc(p.name) + '" data-idx="' + i + '">' +
          esc(p.name) + (p.phone ? ' · <span dir="ltr" style="unicode-bidi:isolate;display:inline-block">' + esc(p.phone) + '</span>' : '') + '</button>';
      }).join('') + '</div>';
    }

    html += '<div class="search-box"><input type="search" data-search="' + esc(x.id) + '" placeholder="' + esc(T('Search by name or phone')) + '" autocomplete="off"></div>' +
      '<div id="res-' + esc(x.id) + '">' + resultsHtml(x.id, res) + '</div>';

    if (S.newForm === x.id) {
      html += '<form class="card card-tight" style="margin:10px 0 0" data-newform="' + esc(x.id) + '">' +
        '<label class="field"><span>' + esc(T('Full name')) + '</span><input name="name" type="text" value="' + esc(x.patient_name || (x.folder_key ? x.folder_key.split('/').pop() : '')) + '" required></label>' +
        '<label class="field"><span>' + esc(T('Phone')) + '</span><input name="phone" type="tel" inputmode="tel"></label>' +
        '<div class="xactions"><button class="btn btn-primary btn-sm" type="submit">' + esc(T('Save and file')) + '</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-cancelnew="1">' + esc(T('Cancel')) + '</button></div></form>';
    }

    html += '<div class="xactions">' +
      '<button class="btn btn-ghost btn-sm" type="button" data-newpat="' + esc(x.id) + '">' + esc(T('New patient')) + '</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-ignore="' + esc(x.id) + '">' + esc(T('Not a patient image')) + '</button>' +
      '</div></article>';
    return html;
  }

  function reasonText(r) {
    if (r === 'conflict') { return T('The number in the file name and the folder point at two different patients. Pick the patient yourself.'); }
    if (r === 'shared') { return T('That number is used by more than one patient. Pick the patient yourself.'); }
    if (r === 'multi-visit') { return T('This patient has more than one visit. Pick the visit.'); }
    if (r === 'no-visit') { return T('No visit is recorded for this patient yet. Add a case.'); }
    return T('Pick the patient.');
  }

  function resultsHtml(id, list) {
    if (!list) { return ''; }
    if (!list.length) { return '<div class="tiny" style="margin-top:6px">' + esc(T('No patient matches that.')) + '</div>'; }
    var item = S.items.filter(function (x) { return x.id === id; })[0] || {};
    var same = S.items.filter(function (y) { return y.folder_key && y.folder_key === item.folder_key; }).length;
    return '<div class="results">' + list.map(function (p) {
      return '<div class="res-row">' +
        '<button class="result" type="button" data-assign="' + esc(id) + '" data-rec="' + esc(p.record_id) + '" data-name="' + esc(p.name) + '">' +
        '<span class="who">' + esc(p.name) + (p.phone ? ' · ' + esc(p.phone) : '') + '</span>' +
        '<span class="when">' + esc(T('visit')) + ' ' + esc(day(p.last_visit)) + '</span></button>' +
        (same > 1 ? '<button class="allbtn" type="button" data-allassign="' + esc(id) + '" data-rec="' + esc(p.record_id) + '" data-name="' + esc(p.name) + '">' +
          esc(T('all {n}', { n: same })) + '</button>' : '') +
        '</div>';
    }).join('') + '</div>';
  }

  function filedList() {
    if (!S.filed.length) { return ''; }
    return '<div class="section-title">' + esc(T('Recent')) + '</div><div class="card">' + S.filed.map(function (x) {
      return '<div class="frow">' +
        (x.url ? '<img src="' + esc(x.url) + '" alt="">' : '') +
        '<div class="grow"><div class="who">' + esc(x.patient_name || '') + '</div>' +
        '<div class="tiny">' + esc(T('visit')) + ' ' + esc(day(x.visit_date)) + ' · ' + esc(when(x.created_at)) + (x.source === 'watcher' ? ' · ' + esc(T('This PC')) : '') + '</div></div>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-undo="' + esc(x.id) + '">' + esc(T('Undo')) + '</button></div>';
    }).join('') + '</div>';
  }

  function watcherCard() {
    var html = '<div class="section-title">' + esc(T('The always-on watcher')) + '</div><div class="card">' +
      '<p class="muted">' + esc(T('This page only files while it is open in a tab. For hands-off, put this small script on the clinic PC: it runs in the background with nothing to install, and uses a key made here, so no password sits on that computer.')) + '</p>' +
      '<div class="watch-actions"><button class="btn btn-primary btn-sm" id="makeKey" type="button">' + esc(T('Make a key for this PC')) + '</button></div>';
    if (S.script) {
      html += '<pre class="script" id="scriptBox">' + esc(S.script) + '</pre>' +
        '<div class="watch-actions"><button class="btn btn-ghost btn-sm" id="copyScript" type="button">' + esc(T('Copy the script')) + '</button>' +
        '<button class="btn btn-ghost btn-sm" id="downloadScript" type="button">Download xray-watch.ps1</button></div>';
    }
    if (S.devices.length) {
      html += '<div class="section-title" style="margin-top:16px">' + esc(T('Keys')) + '</div>' + S.devices.map(function (d) {
        return '<div class="dev"><span>' + esc(d.label || '') + (d.revoked ? ' <span class="pill pill-bad">' + esc(T('Revoked')) + '</span>' : '') +
          '<br><span class="tiny">' + esc(d.last_seen_at ? when(d.last_seen_at) : '—') + '</span></span>' +
          (d.revoked ? '' : '<button class="btn btn-ghost btn-sm" type="button" data-revoke="' + esc(d.id) + '">' + esc(T('Revoke')) + '</button>') + '</div>';
      }).join('');
    }
    return html + '</div>';
  }

  function render() {
    if (!S.me) { return; }
    var loading = $('loadingView');
    if (loading) { loading.hidden = true; }
    var main = $('main');
    var notice = (S.counts.filed || 0) < 20
      ? '<div class="card card-tight" style="border-color:var(--gold-soft);background:#fffaf0">' +
        '<div style="font-weight:700;font-size:.88rem;margin-bottom:3px">' + esc(T('Check the first batch by eye')) + '</div>' +
        '<div class="tiny">' + esc(T('We do not know yet how NanoPix arranges its folders, so look at the first images and the patient each one landed on before you trust it.')) + '</div></div>'
      : '';
    var queue = notice + (S.items.length
      ? '<div class="section-title">' + esc(T('To file')) + ' (' + S.items.length + ')</div>' + S.items.map(queueItem).join('')
      : '<div class="card"><div class="empty">' + esc(T('Nothing waiting. Every image is on a patient.')) + '</div></div>');
    main.innerHTML =
      '<div class="page-head"><div><h2>' + esc(T('X-rays')) + '</h2>' +
      '<div class="page-sub">' + esc(T('Images off the NanoPix sensor, filed on the patient they belong to.')) + '</div></div></div>' +
      folderCard() + queue + filedList() + watcherCard();
    wireFolder();
    wireWatcher();
  }

  /* One delegated click handler on <main>: it survives every re-render, so a list can be
     redrawn under the staff member's finger without losing the wiring. */
  function wireOnce() {
    var main = $('main');

    main.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-zoom],[data-assign],[data-allassign],[data-ignore],[data-undo],[data-newpat],[data-cancelnew],[data-revoke]') : null;
      if (!t) { return; }
      if (t.hasAttribute('data-zoom')) {
        var u = t.getAttribute('data-zoom');
        if (u) { $('lightImg').src = u; $('lightbox').showModal(); }
        return;
      }
      if (t.hasAttribute('data-assign') || t.hasAttribute('data-allassign')) {
        var all = t.hasAttribute('data-allassign');
        var id = t.getAttribute(all ? 'data-allassign' : 'data-assign');
        var item = S.items.filter(function (x) { return x.id === id; })[0];
        var patient = { record_id: t.getAttribute('data-rec'), name: t.getAttribute('data-name') };
        if (item) { assign(item, patient, all); }
        return;
      }
      if (t.hasAttribute('data-ignore')) {
        var iid = t.getAttribute('data-ignore');
        var it = S.items.filter(function (x) { return x.id === iid; })[0];
        if (it) { ignore(it); }
        return;
      }
      if (t.hasAttribute('data-undo')) {
        var uid = t.getAttribute('data-undo');
        var fi = S.filed.filter(function (x) { return x.id === uid; })[0];
        if (fi) { undo(fi); }
        return;
      }
      if (t.hasAttribute('data-newpat')) { S.newForm = t.getAttribute('data-newpat'); render(); return; }
      if (t.hasAttribute('data-cancelnew')) { S.newForm = null; render(); return; }
      if (t.hasAttribute('data-revoke')) {
        call('revokeDevice', { id: t.getAttribute('data-revoke') }).then(function () { return loadDevices(); }).then(function () { render(); }).catch(function (err) { toast(err.message); });
        return;
      }
    });

    var timer = null;
    main.addEventListener('input', function (e) {
      var t = e.target;
      if (!t.hasAttribute || !t.hasAttribute('data-search')) { return; }
      var id = t.getAttribute('data-search');
      var v = t.value.trim();
      clearTimeout(timer);
      timer = setTimeout(function () {
        if (v.length >= 2) { search(id, v); }
        else { S.results[id] = null; var box = document.getElementById('res-' + id); if (box) { box.innerHTML = ''; } }
      }, 320);
    });

    main.addEventListener('submit', function (e) {
      var f = e.target;
      if (!f.hasAttribute || !f.hasAttribute('data-newform')) { return; }
      e.preventDefault();
      var id = f.getAttribute('data-newform');
      var item = S.items.filter(function (x) { return x.id === id; })[0];
      if (item) { newPatient(item, f); }
    });
  }

  function wireFolder() {
    var pick = document.querySelector('#pickFolder');
    if (pick) { pick.addEventListener('click', chooseFolder); }
    var rs = document.querySelector('#resumeWatch');
    if (rs) { rs.addEventListener('click', resumeFolder); }
    var sn = document.querySelector('#scanNow');
    if (sn) { sn.addEventListener('click', function () { toast(T('Checking…')); scan(); }); }
    var sw = document.querySelector('#stopWatch');
    if (sw) { sw.addEventListener('click', stopWatch); }
  }

  function wireWatcher() {
    var mk = document.querySelector('#makeKey');
    if (mk) {
      mk.addEventListener('click', async function () {
        try {
          var r = await call('device', { label: 'Clinic PC' });
          S.script = scriptFor(r.secret);
          await loadDevices();
          render();
        } catch (e) { toast(e.message); }
      });
    }
    var cs = document.querySelector('#copyScript');
    if (cs) {
      cs.addEventListener('click', async function () {
        try { await navigator.clipboard.writeText(S.script); toast(T('Copied.')); }
        catch (e) { toast('Select the script and copy it.'); }
      });
    }
    var ds = document.querySelector('#downloadScript');
    if (ds) {
      ds.addEventListener('click', function () {
        var b = new Blob([S.script], { type: 'text/plain' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = 'xray-watch.ps1';
        a.click();
      });
    }
  }

  async function loadDevices() {
    try { var r = await call('devices'); S.devices = r.devices || []; } catch (e) { S.devices = []; }
  }

  function scriptFor(secret) {
    var lines = [
      '# Tooth Bond - X-ray watcher.',
      '# Watches the NanoPix folder and sends every new image to the staff area.',
      '# Nothing to install: this runs on the Windows that is already here.',
      '$ErrorActionPreference = "Stop"',
      '$Url    = "' + CFG.url + CFG.fn + '?action=file"',
      '$Anon   = "' + CFG.key + '"',
      '$Device = "' + secret + '"',
      '',
      '# The folder NanoPix saves into. Change this line to the real path.',
      '$Folder = "C:\\NanoPix\\Images"',
      '',
      '$SeenFile = Join-Path $env:LOCALAPPDATA "ToothBond\\xray-seen.txt"',
      'New-Item -ItemType Directory -Force -Path (Split-Path $SeenFile) | Out-Null',
      'if (Test-Path $SeenFile) { $seen = @{}; Get-Content $SeenFile | ForEach-Object { $seen[$_] = 1 } } else { $seen = @{} }',
      '',
      'function Send-Image($f) {',
      '  $bytes = [System.IO.File]::ReadAllBytes($f.FullName)',
      '  $sha = [System.Security.Cryptography.SHA256]::Create()',
      '  $fp = (($sha.ComputeHash($bytes)) | ForEach-Object { $_.ToString("x2") }) -join ""',
      '  $rel = ""',
      '  if ($f.DirectoryName.Length -gt $Folder.Length) { $rel = $f.DirectoryName.Substring($Folder.Length).TrimStart("\\") }',
      '  $h = @{',
      '    "apikey" = $Anon',
      '    "x-xray-device" = $Device',
      '    "x-xray-name" = [uri]::EscapeDataString($f.Name)',
      '    "x-xray-folder" = [uri]::EscapeDataString($rel)',
      '    "x-xray-taken" = [string][int64](($f.LastWriteTimeUtc - [datetime]"1970-01-01").TotalMilliseconds)',
      '    "x-xray-fingerprint" = $fp',
      '    "x-xray-source" = "watcher"',
      '  }',
      '  try {',
      '    $r = Invoke-RestMethod -Uri $Url -Method Post -Headers $h -ContentType "image/jpeg" -Body $bytes -TimeoutSec 90',
      '    Write-Host ("sent " + $f.Name + " -> " + $r.status)',
      '  } catch { Write-Host ("failed " + $f.Name + ": " + $_.Exception.Message) }',
      '  $seen[$f.FullName] = 1',
      '  $seen.Keys | Set-Content $SeenFile',
      '}',
      '',
      'Write-Host "Watching $Folder"',
      'while ($true) {',
      '  Get-ChildItem -Path $Folder -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -match "^\\.(jpg|jpeg|png)$" } | ForEach-Object {',
      '    if (-not $seen.ContainsKey($_.FullName)) { Send-Image $_ }',
      '  }',
      '  Start-Sleep -Seconds 20',
      '}'
    ];
    return lines.join('\n');
  }

  /* ---------------- start ---------------- */
  async function boot() {
    wireOnce();
    var s = readSession();
    var tok = s ? await token() : null;
    if (!tok) {
      $('appView').hidden = true;
      $('loginView').hidden = false;
      return;
    }
    $('loginView').hidden = true;
    $('appView').hidden = false;
    document.documentElement.dir = lang() === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang();
    $('langBtn').textContent = lang() === 'ar' ? 'English' : 'العربية';
    /* whoami, the device list and the queue do not depend on each other: they go out together
       so a cold start costs one round trip instead of three. */
    var whoP = call('whoami').then(function (who) {
      S.me = { name: who.name, role: who.role };
    }).catch(function (e) {
      toast(e.message);
    });
    var h = await idbGet('dir');
    if (h) {
      S.folderName = h.name;
      try {
        var p = await h.queryPermission({ mode: 'read' });
        if (p === 'granted') { startWatch(); }
      } catch (e) {}
    }
    await Promise.all([whoP, loadDevices(), refreshAll()]);
    render();
    if (S.refresh) { clearInterval(S.refresh); }
    S.refresh = setInterval(function () { refreshAll(); }, REFRESH_MS);
  }

  $('langBtn').addEventListener('click', function () {
    try { localStorage.setItem(LKEY, lang() === 'ar' ? 'en' : 'ar'); } catch (e) {}
    document.documentElement.dir = lang() === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang();
    $('langBtn').textContent = lang() === 'ar' ? 'English' : 'العربية';
    S.suggest = {}; S.results = {};
    render();
  });

  /* A small handle on this page's own work. It is here so the folder scan can be tested on
     the clinic PC without waiting for a real X-ray, and so a support call has something to
     look at. It can only do what the signed-in staff member can already do. */
  window.TB_XRAY = { send: sendOne, walk: walk, scan: scan, state: S, refresh: refreshAll };

  boot();
})();
