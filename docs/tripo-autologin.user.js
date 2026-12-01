// ==UserScript==
// @name         Team Tools: tự đăng nhập Tripo
// @namespace    https://minhdv-zz.github.io/team-skills/
// @version      2.31.0
// @updateURL    https://raw.githubusercontent.com/minhdv-zz/team-skills/main/docs/tripo-autologin.user.js
// @downloadURL  https://raw.githubusercontent.com/minhdv-zz/team-skills/main/docs/tripo-autologin.user.js
// @description  Bấm "Mở Tripo Studio" trong tab Tài khoản Tripo của Team Tools thì mở Tripo và tự điền email, mật khẩu, bấm Continue.
// @author       Team Tools
// @match        https://studio.tripo3d.ai/*
// @match        https://*.tripo3d.ai/*
// @match        https://tripo3d.ai/*
// @match        https://minhdv-zz.github.io/team-skills/*
// @match        https://accounts.google.com/*
// @run-at       document-start
// @noframes
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_openInTab
// @grant        GM_addValueChangeListener
// @grant        GM_cookie
// ==/UserScript==
// Cách chạy: trang Team Tools gửi {e,p} qua sự kiện "team-tripo-login" (không đi qua URL). Script cất tạm trong bộ nhớ của
// tiện ích (GM_setValue, tối đa 3 phút), mở tab Tripo, tab đó đọc ra điền form rồi xóa ngay. Không có mật khẩu nào trong URL,
// lịch sử trình duyệt hay máy chủ. Có @updateURL: tiện ích tự kiểm tra bản mới trên GitHub của nhóm (bản cài từ 2.9.3 trở đi sẽ tự cập nhật).
(function () {
  'use strict';
  var VER = '2.31.0';
  var host = location.hostname, KEY = 'tripoCred', EV = 'team-tripo-login', CKEY = 'tripoCredit', NKEY = 'tripoNames', LKEY = 'tripoLogoutAt', CEV = 'team-tripo-credit', SESSKEY = 'tripoSess', GKEY = 'tripoGoogle', GTTL = 2 * 60 * 1000;
  var GOOGLE_ACCTS = ['tripo@horusvn.com'];   // email các tài khoản BẮT BUỘC đăng nhập bằng Google (không dùng form email/mật khẩu của Tripo). Thêm email vào mảng này nếu có tài khoản kiểu đó
  function isGoogleAcct(e) { return GOOGLE_ACCTS.indexOf(String(e || '').toLowerCase()) >= 0; }
  var STUDIO = 'https://studio.tripo3d.ai/', TTL = 5 * 60 * 1000, FILL_WAIT = 8000, TOTAL = 120000, SETTLE_MS = 120, MAX_CLICKS = 3, RETRY_MS = 700, POLL_MS = 100;

  // ---------- Trên trang Team Tools ----------
  if (host === 'minhdv-zz.github.io') {
    var flag = function () { // ở document-start thẻ <html> có thể chưa tồn tại
      var r = document.documentElement;
      if (r) r.setAttribute('data-tripo-autologin', VER);   // trang Team Tools đọc số bản này để biết script có đủ mới không (bản cũ ghi '1')
      return !!r;
    };
    if (!flag()) { var iv = setInterval(function () { if (flag()) clearInterval(iv); }, 10); }
    try { // dọn thông tin cũ còn sót (ví dụ đóng tab Tripo giữa chừng)
      var old = JSON.parse(GM_getValue(KEY, '') || 'null');
      if (old && !(Date.now() - old.t < TTL)) GM_deleteValue(KEY);
    } catch (e) { GM_deleteValue(KEY); }
    // Số credit đọc được trên trang Tripo: chuyển sang trang Team Tools qua thuộc tính + sự kiện (trang tự lưu lên server).
    var pushCredit = function () {
      var raw = ''; try { raw = GM_getValue(CKEY, '') || ''; } catch (e) { return; }
      if (!raw) return;
      var v = null; try { v = JSON.parse(raw); } catch (e) { v = null; }
      if (!v || typeof v.e !== 'string' || !Number.isInteger(v.c) || !(Date.now() - v.t < 50 * 60 * 1000)) return;
      var put = function () {
        var r = document.documentElement; if (!r) return false;
        r.setAttribute('data-tripo-credit', JSON.stringify({ e: v.e, c: v.c, t: v.t, x: /^20\d\d-\d\d-\d\d$/.test(v.x || '') ? v.x : '' }));
        document.dispatchEvent(new CustomEvent(CEV));
        return true;
      };
      if (!put()) { var iv2 = setInterval(function () { if (put()) clearInterval(iv2); }, 10); }
    };
    try { GM_addValueChangeListener(CKEY, function (n, o, nv, remote) { if (remote && nv) pushCredit(); }); } catch (e) { /* tiện ích cũ: bỏ qua */ }
    pushCredit();
    // Phiên đăng nhập (cookie) do tab Tripo chép được: chuyển sang trang Team Tools lưu lên server (giống số credit).
    var pushSess = function () {
      var raw = ''; try { raw = GM_getValue(SESSKEY, '') || ''; } catch (e) { return; }
      var v = null; try { v = raw ? JSON.parse(raw) : null; } catch (e) { v = null; }
      if (!v || typeof v.e !== 'string' || typeof v.v !== 'string' || !isFinite(v.x) || !(Date.now() - v.t < 10 * 60 * 1000)) return;
      var put = function () {
        var r = document.documentElement; if (!r) return false;
        r.setAttribute('data-tripo-sess', JSON.stringify({ e: v.e, v: v.v, x: v.x, t: v.t }));
        document.dispatchEvent(new CustomEvent('team-tripo-sess'));
        try { GM_deleteValue(SESSKEY); } catch (e) { /* bỏ qua */ }   // cookie phiên không nằm lại trong bộ nhớ tiện ích
        return true;
      };
      if (!put()) { var iv3 = setInterval(function () { if (put()) clearInterval(iv3); }, 10); }
    };
    try { GM_addValueChangeListener(SESSKEY, function (n, o, nv, remote) { if (remote && nv) pushSess(); }); } catch (e) { /* tiện ích cũ: bỏ qua */ }
    pushSess();
    var lastTab = null, lastTabAt = 0, lastEmail = '';
    document.addEventListener(EV, function (ev) {
      var c; try { c = JSON.parse(String(ev.detail)); } catch (e) { return; }
      if (!c || typeof c.e !== 'string' || typeof c.p !== 'string' || !c.e || !c.p) return;
      var cs = c.s && typeof c.s.v === 'string' && c.s.v.length <= 1500 && isFinite(c.s.x) ? { v: c.s.v, x: c.s.x } : undefined;   // phiên chung đã lưu trên máy chủ (nếu có)
      GM_setValue(KEY, JSON.stringify({ e: c.e, p: c.p, s: cs, t: Date.now() }));
      if (!(lastTab && !lastTab.closed && lastEmail === c.e && Date.now() - lastTabAt < 4000)) {   // chỉ chặn sự kiện bắn đôi (cùng tài khoản, dưới 4 giây). Bấm tài khoản KHÁC thì luôn mở tab mới (bản 2.28.2 chặn 20 giây nên bấm tài khoản khác ngay sau đó không thấy gì)
        try { lastTab = GM_openInTab(STUDIO, { active: true }); } catch (e) { lastTab = null; }
        lastTabAt = Date.now(); lastEmail = c.e;
      }
      setTimeout(function () { try { GM_deleteValue(KEY); } catch (e) { /* bỏ qua */ } }, TTL);   // không để lại quá 3 phút
      document.documentElement.setAttribute('data-tripo-ack', String(Date.now())); // báo trang là đã nhận
    }, true);
    return;
  }


  // ---------- Trên trang đăng nhập Google (cửa sổ do nút "Sign in with Google" của Tripo mở ra) ----------
  // Chỉ làm việc khi tab Tripo vừa "lên cò" (GM key tripoGoogle còn hạn 2 phút): chọn tài khoản / "Sử dụng một tài khoản khác", điền email, mật khẩu, bấm Tiếp theo.
  if (host === 'accounts.google.com') {
    var g = null; try { g = JSON.parse(GM_getValue(GKEY, '') || 'null'); } catch (e) { g = null; }
    if (!g || !g.e || !(Date.now() - g.t < GTTL)) { if (g) { try { GM_deleteValue(GKEY); } catch (e) { /* bỏ qua */ } } return; }   // hết hạn thì xóa luôn (có mật khẩu)
    // Chỉ làm trong cửa sổ đăng nhập do Tripo mở: địa chỉ có tripo3d.ai (app_domain/origin/redirect) hoặc trang /gsi/, nhớ theo tab để các trang sau (mật khẩu...) vẫn chạy
    var gok = false; try { gok = sessionStorage.getItem('tripoGok') === '1'; } catch (e) { gok = false; }
    if (!gok) {
      var gu = location.pathname + ' ' + location.search + ' ' + location.hash; try { gu = decodeURIComponent(gu); } catch (e) { /* giữ nguyên */ }
      // Chrome (FedCM, "Use a different account"): địa chỉ là /v3/signin/identifier?continue=https://accounts.google.com/gsi/... (không có tripo3d.ai) và cửa sổ có opener
      var gopen = false; try { gopen = !!window.opener; } catch (e) { gopen = false; }
      if (gu.indexOf('tripo3d.ai') < 0 && gu.indexOf('/gsi/') < 0 && !gopen) {
        try { var gd = document.createElement('div'); gd.style.cssText = 'position:fixed;left:8px;top:8px;z-index:2147483647;background:#7f1d1d;color:#fff;font:12px/1.4 sans-serif;padding:6px 10px;border-radius:6px;max-width:420px;opacity:.92;pointer-events:none'; gd.textContent = 'Team Tools v' + VER + ' (Google): bỏ qua cửa sổ này vì địa chỉ không giống cửa sổ do Tripo mở: ' + gu.slice(0, 160); document.documentElement.appendChild(gd); } catch (e) { /* bỏ qua */ }
        return;
      }
      try { sessionStorage.setItem('tripoGok', '1'); } catch (e) { /* bỏ qua */ }
    }
    var gbox = null, gDone = {}, gt0 = Date.now(), gLast = '';
    var gsay = function (m) {
      if (m === gLast) return; gLast = m;
      try {
        if (!gbox) { gbox = document.createElement('div'); gbox.style.cssText = 'position:fixed;left:8px;top:8px;z-index:2147483647;background:#1f2937;color:#fff;font:12px/1.4 sans-serif;padding:6px 10px;border-radius:6px;max-width:420px;opacity:.92;pointer-events:none'; (document.body || document.documentElement).appendChild(gbox); }
        gbox.textContent = 'Team Tools v' + VER + ' (Google): ' + m;
      } catch (e) { /* bỏ qua */ }
    };
    var gvis = function (el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    var gclick = function (el) {
      ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach(function (n) { try { el.dispatchEvent(new MouseEvent(n, { bubbles: true, cancelable: true, view: window })); } catch (e) { /* bỏ qua */ } });
      el.click();
    };
    var gset = function (input, v) {
      try { input.focus(); input.select(); if (document.execCommand('insertText', false, v) && input.value === v) return; } catch (e) { /* dùng cách dự phòng */ }
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, v);
      input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    var gtxt = function (el) { return (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase(); };
    var gbtn = function (idSel, re) {   // nút "Tiếp theo/Next": theo id của Google, không thì theo chữ
      var b = document.querySelector(idSel); if (b && gvis(b)) return b.querySelector('button') || b;
      var bs = document.querySelectorAll('button'); for (var i = 0; i < bs.length; i++) if (gvis(bs[i]) && re.test(gtxt(bs[i]))) return bs[i];
      return null;
    };
    var gstep = function () {
      var gcur = null; try { gcur = JSON.parse(GM_getValue(GKEY, '') || 'null'); } catch (e) { gcur = null; }
      if (!gcur || !(Date.now() - gcur.t < GTTL)) { clearInterval(giv); return; }   // tab Tripo đã xong/hết giờ và xóa khóa: dừng, không điền thêm
      var want = g.e.toLowerCase();
      var pw = document.querySelector('input[type="password"][name="Passwd"], input[type="password"]');
      if (pw && gvis(pw) && g.p) {
        if (pw.value !== g.p && !gDone.pw1) { gDone.pw1 = 1; gset(pw, g.p); }
        if (pw.value === g.p && !gDone.pwNext) { var b2 = gbtn('#passwordNext', /^(next|tiếp theo)$/); if (b2) { gDone.pwNext = 1; gsay('đã điền mật khẩu, bấm Tiếp theo…'); try { GM_setValue(GKEY, JSON.stringify({ e: g.e, p: '', t: g.t })); } catch (e) { /* bỏ qua */ } gclick(b2); /* mật khẩu đã dùng xong: bỏ khỏi bộ nhớ, các trang sau chỉ cần email */ } }
        else if (!gDone.pwNext) gsay('đang điền mật khẩu…');
        return;
      }
      var id = document.querySelector('input#identifierId, input[type="email"][name="identifier"]');
      if (id && gvis(id)) {
        if (id.value.toLowerCase() !== want && !gDone.id1) { gDone.id1 = 1; gset(id, g.e); }
        if (id.value.toLowerCase() === want && !gDone.idNext) { var b1 = gbtn('#identifierNext', /^(next|tiếp theo)$/); if (b1) { gDone.idNext = 1; gsay('đã điền email, bấm Tiếp theo…'); gclick(b1); } }
        else if (!gDone.idNext) gsay('đang điền email…');
        return;
      }
      // Trang "Chọn tài khoản": có tài khoản này (còn đăng nhập) thì bấm vào, không thì "Sử dụng một tài khoản khác"
      var items = document.querySelectorAll('li, [role="link"]'), mine = null, other = null;
      for (var i = 0; i < items.length; i++) {
        var it = items[i]; if (!gvis(it)) continue; var t = gtxt(it);
        if (!mine && t.indexOf(want) >= 0 && !/đã đăng xuất|signed out/.test(t) && it.tagName === 'LI') mine = it;
        if (!other && /^(sử dụng một tài khoản khác|use another account)$/.test(t) && it.getAttribute('role') === 'link') other = it;
      }
      if (mine && !gDone.mine) { gDone.mine = 1; gsay('chọn tài khoản ' + g.e + '…'); gclick(mine.querySelector('[role="link"]') || mine); return; }
      if (!mine && other && !gDone.other) { gDone.other = 1; gsay('bấm "Sử dụng một tài khoản khác"…'); gclick(other); return; }
      if (/\/signin\/oauth\/(consent|id)/.test(location.pathname) && !gDone.consent) {   // màn "tripo3d.ai muốn truy cập": bấm Tiếp tục
        var c = gbtn('#__never__', /^(continue|tiếp tục|allow|cho phép)$/); if (c) { gDone.consent = 1; gsay('bấm Tiếp tục…'); gclick(c); }
      }
    };
    var gArm = setInterval(function () { if (document.body) { clearInterval(gArm); gsay('đã nhận việc, đang tìm ô/nút cần bấm…'); } }, 50);   // báo ngay để biết script có chạy trên trang Google này không
    var giv = setInterval(function () {
      if (Date.now() - gt0 > GTTL) { clearInterval(giv); try { GM_deleteValue(GKEY); } catch (e) { /* bỏ qua */ } gsay('hết 2 phút, bạn tự đăng nhập Google nhé.'); return; }
      try { gstep(); } catch (e) { /* bỏ qua */ }
    }, 400);
    return;
  }

  // ---------- Trên Tripo Studio ----------
  if (!/(^|\.)tripo3d\.ai$/.test(host)) return;
  if (window.opener && /tripo3d\.ai/.test(document.referrer || '')) return;   // tab do chính trang Tripo mở ra (bấm nhầm liên kết): sessionStorage được chép từ tab gốc nên script sẽ tưởng là tab đang đăng nhập và lại bấm lung tung, đẻ thêm tab. Tab do tiện ích mở (GM_openInTab) không có opener, không ảnh hưởng.
   // studio.tripo3d.ai và các tên miền con khác (đăng xuất có thể chuyển sang trang chủ)

  // ---- Tự dò nguồn credit trong các request của chính trang Tripo ----
  // Chèn một đoạn nhỏ vào trang để xem các câu trả lời JSON (fetch/XHR) có trường số giống credit/balance rồi báo về đây. Khi số credit trên giao diện
  // đã ổn định, tìm trường API có đúng số đó; phải khớp 2 lần cách nhau mới NHỚ nguồn đó, và tự gỡ nếu sau này lệch giao diện. Nếu giao diện đổi mà không
  // đọc được chữ, nguồn đã nhớ làm dự phòng, chỉ cho lần đọc đầu, chỉ khi câu trả lời đến SAU lần đăng nhập/đăng xuất gần nhất và còn mới (30 giây),
  // để không bao giờ gán credit của tài khoản trước cho tài khoản sau. Số trên giao diện vẫn là nguồn chính.
  var SKEY = 'tripoSrc', ANY_KEY = 'credit|balance|remain|avail|left|quota|coin|point|token|amount|wallet|total|num|count', STRONG_KEY = /credit|balance/i, STATIC_KEY = /cost|used|consum|limit|total|max|price|need|requir|spent|quota|plan|bonus|free|month/i;   // tên giống credit nhưng là số tĩnh (hạn mức, tổng gói...): không học
  var API_FRESH = 30000, apiSeen = {}, apiExp = {}, srcCache, apiEpoch = Date.now(), apiVotes = {}, apiMiss = 0, NONCE = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  (function injectSniffer() {
    function hook(KRE, NONCE) {
      if (window.__ttSniff) return; window.__ttSniff = 1;
      var re = new RegExp(KRE, 'i');
      function flat(o, p, out, d) {   // chỉ lấy trường số trong đối tượng (bỏ mảng: không biết phần tử nào là của mình)
        if (o === null || typeof o !== 'object' || Array.isArray(o) || out.length > 40 || d > 5) return;
        for (var k in o) {
          var v = o[k], q = p ? p + '.' + k : k;
          if (typeof v === 'number') { if (isFinite(v) && re.test(k)) out.push([q, v]); }
          else flat(v, q, out, d + 1);
        }
      }
      var xre = /expir|end_?(at|time|date)|period_?end|valid_?(until|to|time)|renew/i;
      function flatX(o, p, out, d) {   // trường có vẻ là ngày hết hạn (chuỗi hoặc số), kể cả trong mảng (3 phần tử đầu)
        if (o === null || typeof o !== 'object' || out.length > 12 || d > 5) return;
        for (var k in o) {
          var v = o[k], q = p ? p + '.' + k : k;
          if (typeof v === 'string' || typeof v === 'number') { if (xre.test(k) && String(v).length <= 40) out.push([q, v]); }
          else if (Array.isArray(v)) { for (var i = 0; i < v.length && i < 3; i++) flatX(v[i], q + '.' + i, out, d + 1); }
          else flatX(v, q, out, d + 1);
        }
      }
      function report(u, t, ts) {
        try {
          u = u ? String(u) : '';
          if (!t || t.length > 200000 || t.charAt(0) !== '{') return;
          var j = JSON.parse(t), out = [], xs = []; flat(j, '', out, 0); flatX(j, '', xs, 0);
          if ((out.length || xs.length) && u) window.postMessage({ tt: 'tt-sniff', n: NONCE, u: u, s: ts, f: out, x: xs }, location.origin);
        } catch (e) { /* bỏ qua */ }
      }
      var of = window.fetch;
      if (of) window.fetch = function (a) {
        var ts = Date.now(), p = of.apply(this, arguments);
        try {
          var u = typeof a === 'string' ? a : (a && (a.url || a.href)) || '';
          p.then(function (r) {
            try {
              var ct = r.headers.get('content-type') || '', cl = parseInt(r.headers.get('content-length') || '0', 10);
              if (!r.ok || r.bodyUsed || ct.indexOf('json') < 0 || cl > 200000) return;   // chỉ JSON nhỏ: không đụng ảnh, mô hình 3D, luồng dài
              r.clone().text().then(function (t) { report(u, t, ts); }, function () {});
            } catch (e) { /* bỏ qua */ }
          }, function () {});
        } catch (e) { /* bỏ qua */ }
        return p;
      };
      var oo = XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open = function (m, u) {
        this.__ttu = u; this.__tts = Date.now();
        if (!this.__ttl) {
          this.__ttl = 1; var self = this;
          this.addEventListener('load', function () { try { if ((self.responseType === '' || self.responseType === 'text') && /json/i.test(self.getResponseHeader('content-type') || '')) report(self.__ttu, self.responseText, self.__tts); } catch (e) { /* bỏ qua */ } });
        }
        return oo.apply(this, arguments);
      };
    }
    var code = '(' + hook.toString() + ')(' + JSON.stringify(ANY_KEY) + ',' + JSON.stringify(NONCE) + ');', tries = 0;
    function put() {
      var host = document.head || document.documentElement; if (!host) return false;
      try { var sc = document.createElement('script'); sc.textContent = code; host.appendChild(sc); sc.remove(); } catch (e) { /* trang chặn chèn mã: không có dự phòng API, vẫn đọc chữ như cũ */ }
      return true;
    }
    if (!put()) { var iv = setInterval(function () { if (put() || ++tries > 300) clearInterval(iv); }, 10); }   // document-start: <html> có thể chưa có
  })();
  function normPath(u) {
    try { var x = new URL(u, location.href); return x.pathname.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{16,}|\d+/gi, '*'); } catch (e) { return ''; }
  }
  window.addEventListener('message', function (ev) {
    var d = ev.data; if (!d || d.tt !== 'tt-sniff' || d.n !== NONCE) return;   // nonce: chỉ chống tin nhắn ngẫu nhiên khác, không chống mã độc của chính trang
    var p = normPath(d.u); if (!p) return;
    if (Array.isArray(d.x)) for (var xi = 0; xi < d.x.length; xi++) { var xf = d.x[xi]; if (xf && typeof xf[0] === 'string' && (typeof xf[1] === 'string' || typeof xf[1] === 'number')) { apiExp[p + ' ' + xf[0]] = { v: xf[1], ts: (typeof d.s === 'number' && d.s > 0 && d.s <= Date.now()) ? d.s : Date.now() }; } }
    if (!Array.isArray(d.f) || !d.f.length) return;
    var keep = []; for (var i = 0; i < d.f.length; i++) { var f = d.f[i]; if (f && typeof f[0] === 'string' && typeof f[1] === 'number') keep.push([f[0], f[1]]); }
    var rts = (typeof d.s === 'number' && d.s > 0 && d.s <= Date.now()) ? d.s : Date.now();
    if (apiSeen[p] && apiSeen[p].ts > rts) return;   // request gửi TRƯỚC nhưng đến sau câu mới hơn: bỏ, không để số cũ đè số mới
    delete apiSeen[p]; apiSeen[p] = { f: keep, t: Date.now(), ts: rts };   // t = lúc nhận, ts = lúc GỬI request (so với apiEpoch bằng ts: câu trả lời đến muộn của request gửi trước khi đổi tài khoản không bị nhận nhầm)   // xóa rồi gán lại: thứ tự khóa = mới nhất ở cuối, đầy thì bỏ cái cũ nhất
    var ks = Object.keys(apiSeen); if (ks.length > 80) delete apiSeen[ks[0]];
  });
  // Nguồn mặc định (thấy thật trên Tripo, chẩn đoán 2026-11-25): câu trả lời /v2/studio/user/profile/payment có data.wallet.total_credit = đúng số hiện cạnh nút Upgrade.
  // Chỉ bị bỏ khi đối chiếu với chữ trên giao diện lệch 3 lần liên tiếp (lúc đó lưu 'off' và quay về cơ chế tự học).
  // Nguồn lưu từ bản cũ (khóa còn tên máy chủ, không bắt đầu bằng '/') không còn khớp nên bị bỏ, dùng mặc định.
  var DEFAULT_SRC = { p: '/v*/studio/user/profile/payment', k: 'data.wallet.total_credit' };
  function srcGet() {
    if (srcCache === undefined) {
      var raw = ''; try { raw = GM_getValue(SKEY, '') || ''; } catch (e) { raw = ''; }
      var offAt = raw.indexOf('off') === 0 ? parseInt(raw.slice(4), 10) || 0 : -1;
      if (offAt >= 0 && Date.now() - offAt < 86400000) srcCache = null; else { try { srcCache = (offAt >= 0 ? null : JSON.parse(raw || 'null')) || DEFAULT_SRC; if (srcCache && (typeof srcCache.p !== 'string' || srcCache.p.charAt(0) !== '/')) srcCache = DEFAULT_SRC; } catch (e) { srcCache = DEFAULT_SRC; } }
    }
    return srcCache;
  }
  function apiField(s, fresh) {   // giá trị hiện có của nguồn s trong các câu trả lời đã thấy (fresh: chỉ nhận câu trả lời mới và đến sau lần đăng nhập)
    var e = s && apiSeen[s.p]; if (!e || (fresh && (Date.now() - e.t > API_FRESH || e.ts < apiEpoch))) return null;
    for (var i = 0; i < e.f.length; i++) if (e.f[i][0] === s.k && Number.isInteger(e.f[i][1]) && e.f[i][1] >= 0 && e.f[i][1] <= 10000000) return e.f[i][1];
    return null;
  }
  // v = số credit trên giao diện ĐÃ ỔN ĐỊNH (gọi lúc gửi/báo lại). Khớp một trường "credit|balance" duy nhất, đủ lớn (>= 5), 2 lần mới nhớ.
  function apiLearn(v, since) {   // since = lúc số chữ này bắt đầu hiện: chỉ đối chiếu với câu API được GỬI sau đó (tránh so số chữ mới với số API cũ)
    var cur = srcGet(), cv = cur ? apiField(cur, true) : null, ce = cur && apiSeen[cur.p];
    if (cur) {
      if (ce && ce.ts < since) return;   // đã có nguồn nhớ: khớp giao diện thì giữ; lệch 3 lần liên tiếp thì gỡ (học sai hoặc Tripo đổi API); không thay bằng nguồn khác khi chưa gỡ
      if (cv === null) return;
      if (cv === v) { apiMiss = 0; return; }
      if (++apiMiss >= 3) { delete apiVotes[cur.p + '|' + cur.k]; srcCache = null; apiMiss = 0; try { GM_setValue(SKEY, 'off:' + Date.now()); } catch (e) { /* bỏ qua */ } try { console.log('[Team Tools] nguồn credit trong API không còn khớp giao diện, đã bỏ.'); } catch (e) { /* bỏ qua */ } }
      return;
    }
    if (!(v >= 5)) return;
    var hits = {}, n = 0;
    for (var p in apiSeen) {
      if (apiSeen[p].ts < apiEpoch) continue;
      for (var i = 0; i < apiSeen[p].f.length; i++) {
        var f = apiSeen[p].f[i], last = f[0].split('.').pop(); if (f[1] !== v || !STRONG_KEY.test(last) || STATIC_KEY.test(last)) continue;
        var id = p + '|' + f[0]; if (!hits[id]) { hits[id] = { p: p, k: f[0] }; n++; }
      }
    }
    if (n !== 1) return;
    var h = hits[Object.keys(hits)[0]], id1 = h.p + '|' + h.k, now = Date.now(), et = apiSeen[h.p].t, vt = apiVotes[id1];
    if (!vt) { apiVotes[id1] = { at: now, et: et }; return; }
    if (et <= vt.et || now - vt.at < 60000) return;   // lần khớp thứ hai phải từ một câu trả lời API MỚI (không phải cùng câu cũ), cách lần đầu >= 1 phút
    srcCache = h; try { GM_setValue(SKEY, JSON.stringify(h)); } catch (e) { /* bỏ qua */ }
    try { console.log('[Team Tools] đã nhận ra nguồn credit trong API: ' + h.p + '  ' + h.k); } catch (e) { /* bỏ qua */ }
  }
  function apiSummary() {   // dùng cho chẩn đoán: những trường giống credit mà trang đã tải
    var out = [];
    for (var p in apiSeen) for (var i = 0; i < apiSeen[p].f.length && out.length < 8; i++) out.push(p.replace(/^[^/]*/, '') + ' ' + apiSeen[p].f[i][0] + '=' + apiSeen[p].f[i][1]);
    return out.join(' | ') || '(chưa thấy)';
  }

  // ---- Tự tắt hộp quảng cáo "Upgrade your plan" (gói trả phí, Black Friday...) ----
  // Tìm tiêu đề "Upgrade your plan", bấm nút X ở góc phải trên của hộp. Không thấy nút X thì gửi phím Esc, vẫn không được thì ẩn hộp đi.
  var holdGuardUntil = 0;
  var planGuard = (function () {
    var tries = 0, lastAt = 0, seenAt = 0, TITLE_RE = /^upgrade your plan$/i;
    function vis(el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
    function fire(el) {
      ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(function (n) {
        try { el.dispatchEvent(new MouseEvent(n, { bubbles: true, cancelable: true, view: window })); } catch (e) { /* bỏ qua */ }
      });
    }
    function findTitle() {
      var els = document.querySelectorAll('h1,h2,h3,h4,div,span,p'), hit = null;
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (el.children.length > 1) continue;
        if (!TITLE_RE.test((el.textContent || '').trim())) continue;
        if (vis(el) && (!hit || hit.contains(el))) hit = el;   // lấy phần tử sâu nhất (chính tiêu đề, không phải khối bọc ngoài)
      }
      return hit;
    }
    function findClose(title) {
      for (var a = title.parentElement, k = 0; a && k < 10; a = a.parentElement, k++) {
        var ar = a.getBoundingClientRect(); if (ar.width < 300) continue;
        var cs = a.querySelectorAll('button,[role=button],[aria-label],[class*=close],[class*=Close],svg,i,span,div'), best = null;
        for (var j = 0; j < cs.length; j++) {
          var c = cs[j], r = c.getBoundingClientRect();
          if (!(r.width >= 14 && r.width <= 60 && r.height >= 14 && r.height <= 60)) continue;
          if (!(r.left > ar.right - 100 && r.top >= ar.top - 6 && r.top < ar.top + 110)) continue;
          if ((c.textContent || '').trim().length > 2) continue;
          if (!best || r.left > best.getBoundingClientRect().left) best = c;
        }
        if (best) return best.closest('button,[role=button]') || best;
      }
      return null;
    }
    function hideModal(title) {
      for (var a = title.parentElement; a && a !== document.body; a = a.parentElement) {
        var st = getComputedStyle(a), r = a.getBoundingClientRect();
        if ((st.position === 'fixed' || st.position === 'absolute') && r.width > window.innerWidth * 0.5 && r.height > 200) { a.style.display = 'none'; try { document.body.style.overflow = ''; } catch (e) { /* bỏ qua */ } return true; }
      }
      return false;
    }
    function tick() {
      if (Date.now() < holdGuardUntil) return;   // đang tự mở hộp Membership để đọc hạn gói: đừng đóng
      if (!document.body || document.body.textContent.indexOf('Upgrade your plan') < 0) { tries = 0; return; }   // kiểm tra rẻ trước, không đụng layout
      var now = Date.now(); if (now - lastAt < 400) return; lastAt = now;
      var t = findTitle(); if (!t) { tries = 0; return; }
      tries++;
      if (tries <= 2) { var x = findClose(t); if (x) { fire(x); return; } }
      if (tries <= 4) { ['keydown', 'keyup'].forEach(function (n) { try { document.dispatchEvent(new KeyboardEvent(n, { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true })); } catch (e) { /* bỏ qua */ } }); return; }
      if (hideModal(t)) tries = 0;
    }
    setInterval(tick, 300);
    return { tick: tick, open: function () { return !!document.body && document.body.textContent.indexOf('Upgrade your plan') >= 0 && !!findTitle(); } };
  })();
  // Trước khi đăng nhập / đăng xuất: nếu hộp gói còn mở thì đóng nó trước và chờ, không bấm gì khác (hộp che mất menu tài khoản).
  function blockerOpen() { if (planGuard.open()) { planGuard.tick(); return true; } return false; }
  // Giữ thông tin đăng nhập sống thêm 3 phút (đăng xuất + tải lại trang có thể mất thời gian), và đánh dấu để tab sau tải lại biết mình đang giữa chừng.
  // Bản sao riêng của TAB NÀY (mật khẩu vẫn nằm trong bộ nhớ tiện ích, không đưa vào trang): tab Tripo khác mở sẵn có thể xóa mất bản dùng chung
  // (finish/hết hạn) lúc tab này đang đăng xuất + tải lại, khiến tab này mất thông tin đăng nhập. Bản riêng tự hết hạn sau TTL.
  var TKEY = 'tripoCredTabs';
  function tabId() { try { var i = sessionStorage.getItem('tripoTab'); if (!i) { i = Math.random().toString(36).slice(2); sessionStorage.setItem('tripoTab', i); } return i; } catch (e) { return 'x'; } }
  function tabMap(purge) { var m = {}; try { m = JSON.parse(GM_getValue(TKEY, '') || '{}') || {}; } catch (e) { m = {}; } var n = Date.now(), ch = false; for (var k in m) if (!m[k] || !(n - m[k].t < TTL)) { delete m[k]; ch = true; } if (ch && purge) { try { GM_setValue(TKEY, JSON.stringify(m)); } catch (e) { /* bỏ qua */ } } return m; }   // purge: ghi lại bản đã bỏ mục hết hạn (mật khẩu không nằm quá TTL)
  function tabSave(c, refresh) { try { var m = tabMap(); if (c) m[tabId()] = { e: c.e, p: c.p, s: c.s, t: (m[tabId()] && !refresh) ? m[tabId()].t : Date.now() }; else delete m[tabId()]; GM_setValue(TKEY, JSON.stringify(m)); } catch (e) { /* bỏ qua */ } }
  function keepCred() { try { if (cred && cred.e && cred.p) tabSave(cred, true); sessionStorage.setItem('tripoLoAt', String(Date.now())); } catch (e) { /* bỏ qua */ } }
  function readCred() {
    var c = null;
    try { c = JSON.parse(GM_getValue(KEY, '') || 'null'); } catch (e) { c = null; }
    if (c && (typeof c.e !== 'string' || typeof c.p !== 'string' || !(Date.now() - c.t < TTL))) { GM_deleteValue(KEY); c = null; }
    if (!c) { var tc = tabMap()[tabId()]; if (tc && typeof tc.e === 'string' && typeof tc.p === 'string') c = tc; }   // bản dùng chung mất rồi thì lấy bản riêng của tab
    return c;
  }
  // Tripo đôi khi đăng nhập/đăng xuất xong ở máy chủ nhưng giao diện chưa cập nhật (tải lại trang là thấy đúng). Script tải lại đúng 1 lần cho mỗi việc.
  function reloadOnce(tag) { try { var rt = +sessionStorage.getItem('tripoRl-' + tag) || 0; if (Date.now() - rt < 180000) return false; sessionStorage.setItem('tripoRl-' + tag, String(Date.now())); } catch (e) { return false; } try { location.reload(); } catch (e) { return false; } return true; }
  try { var gold = JSON.parse(GM_getValue(GKEY, '') || 'null'); if (gold && !(Date.now() - gold.t < GTTL)) GM_deleteValue(GKEY); } catch (e) { /* bỏ qua */ }   // mật khẩu Google quá hạn: xóa
  tabMap(true);   // dọn bản riêng hết hạn của các tab đã đóng
  var resumed = null; try { var rj = JSON.parse(sessionStorage.getItem('tripoAfter') || 'null'); if (rj && typeof rj.e === 'string' && Date.now() - rj.t < 90000) resumed = rj; else sessionStorage.removeItem('tripoAfter'); } catch (e) { resumed = null; }
  var cred = readCred() || (resumed ? { e: resumed.e, p: '' } : null);   // sau khi bấm Continue vẫn còn bản riêng của tab, để trang tải lại (Tripo tự tải lại) mà đăng nhập chưa xong thì thử lại được
  if (!cred) {   // có thể tab mở trước khi lưu xong: thử lại trong ~2 giây rồi bỏ
    var tries = 0, wait = setInterval(function () {
      cred = readCred();
      if (cred) { clearInterval(wait); begin(false); } else if (++tries >= 8) { clearInterval(wait); begin(true); }
    }, 250);
    return;
  }
  begin(false);

  // passive = true: không có thông tin đăng nhập (người dùng tự mở Tripo). Không đăng nhập gì cả, chỉ theo dõi credit nếu nhận ra tài khoản.
  function begin(passive) {

  if (passive) {
    cred = { e: '', p: '' };
  }
  var acctEmail = cred.e, lastGreet = 0;
  // ---- Phiên chung (chỉ Tampermonkey có GM_cookie): tài khoản đăng nhập bằng Google dùng cookie phiên Tripo do người đăng nhập đầu tiên chép lên ----
  var SESS_NAME = 'ory_kratos_session', SESS_URL = 'https://studio.tripo3d.ai/', HAS_COOKIE = false;
  try { HAS_COOKIE = typeof GM_cookie === 'object' && !!GM_cookie && typeof GM_cookie.list === 'function' && typeof GM_cookie.set === 'function' && typeof GM_cookie['delete'] === 'function'; } catch (e) { HAS_COOKIE = false; }
  var sessV = cred && cred.s && cred.s.v || '';   // cookie đang lưu trên máy chủ lúc bấm Lấy tài khoản (để khỏi chép lên lại cái giống hệt)
  function ckList(cb) { var done = false, f = function (l) { if (!done) { done = true; cb(l); } }; try { GM_cookie.list({ url: SESS_URL, name: SESS_NAME }, function (l, err) { f(err || !Array.isArray(l) ? null : l); }); setTimeout(function () { f(null); }, 4000); } catch (e) { f(null); } }
  function ckClear(list, cb) {   // xóa mọi cookie phiên đang có (cả bản gắn tên miền con), xong gọi cb
    var arr = (list || []).slice(), next = function () {
      var c = arr.shift(); if (!c) return cb();
      var d = String(c.domain || 'studio.tripo3d.ai').replace(/^\./, ''), done = false, fin = function () { if (!done) { done = true; next(); } };
      try { GM_cookie['delete']({ url: 'https://' + d + (c.path || '/'), name: SESS_NAME }, fin); setTimeout(fin, 2000); } catch (e) { fin(); }
    };
    next();
  }
  function ckSet(s, cb) {
    var done = false, fin = function (ok) { if (!done) { done = true; cb(ok); } };
    try { GM_cookie.set({ url: SESS_URL, domain: '.tripo3d.ai', name: SESS_NAME, value: s.v, path: '/', secure: true, httpOnly: true, sameSite: 'lax', expirationDate: s.x }, function (err) { fin(!err); }); setTimeout(function () { fin(false); }, 4000); } catch (e) { fin(false); }
  }
  var sess = { st: 'new', bad: false, at: 0, liAt: 0 };
  function sessionStep() {   // trả 'skip' (không dùng phiên chung, đăng nhập như thường) | 'wait' | 'done'
    if (!HAS_COOKIE || !isGoogleAcct(acctEmail) || !cred || !cred.s || sess.bad) return 'skip';
    if (sess.st === 'busy') return 'wait';
    if (sess.st === 'same') return 'done';
    if (sess.st === 'new') {
      var tr = null; try { tr = JSON.parse(sessionStorage.getItem('tripoSessTry') || 'null'); } catch (e) { tr = null; }
      if (tr && tr.e === acctEmail && Date.now() - tr.t < 180000) { sess.st = 'check'; sess.at = Date.now(); }   // cookie đã đặt ở lần tải trước: xem đã vào được chưa
      else {
        sess.st = 'busy'; trailPush('phiên chung: đặt cookie'); say('đang đăng nhập bằng phiên chung của nhóm…');
        ckList(function (l) {
          var cur = l && l[0];
          if (cur && cur.value === cred.s.v && looksLoggedIn()) { sess.st = 'same'; return; }
          ckClear(l, function () {
            ckSet(cred.s, function (ok) {
              if (!ok) { sess.bad = true; sess.st = 'fail'; trailPush('phiên chung: không đặt được cookie'); return; }
              try { sessionStorage.setItem('tripoSessTry', JSON.stringify({ e: acctEmail, t: Date.now() })); } catch (e) { /* bỏ qua */ }
              keepCred(); try { location.reload(); } catch (e) { /* bỏ qua */ }
            });
          });
        });
        return 'wait';
      }
    }
    if (sess.st === 'check') {
      if (looksLoggedIn() && !findInput('password', /password/i)) { if (!sess.liAt) sess.liAt = Date.now(); if (Date.now() - sess.liAt > 1200 || readCredit() !== null) { sess.st = 'same'; return 'done'; } return 'wait'; }
      sess.liAt = 0;
      if (Date.now() - sess.at > 9000) { sess.bad = true; trailPush('phiên chung: không vào được'); say('phiên chung của nhóm không còn dùng được (hết hạn hoặc Tripo đã hủy), chuyển sang đăng nhập Google. Bạn đăng nhập 1 lần, script sẽ lưu phiên mới.', 12000); return 'skip'; }
      return 'wait';
    }
    return 'skip';
  }
  function uploadSession() {   // vừa đăng nhập xong tài khoản Google (Tampermonkey): chép cookie phiên lên Team Tools để lần sau mọi người vào thẳng
    if (!HAS_COOKIE || !isGoogleAcct(acctEmail)) return;
    ckList(function (l) {
      var c = null; (l || []).forEach(function (x) { if (x && typeof x.value === 'string' && x.value.length >= 20 && !c) c = x; });
      if (!c || !(c.expirationDate > 0)) { if (c) trailPush('phiên chung: cookie không có hạn, không chép'); return; }
      if (c.value === sessV) return;
      try { GM_setValue(SESSKEY, JSON.stringify({ e: acctEmail, v: c.value, x: Math.floor(c.expirationDate), t: Date.now() })); trailPush('đã chép phiên đăng nhập lên Team Tools'); } catch (e) { /* bỏ qua */ }
    });
  }
  var gClicked = 0; try { var gj = JSON.parse(sessionStorage.getItem('tripoG') || 'null'); if (gj && gj.e === acctEmail && Date.now() - gj.t < GTTL) gClicked = gj.t; } catch (e) { gClicked = 0; }   // đã bấm nút Google (nhớ qua lần Tripo tự tải lại)
  if (cred.p) tabSave(cred);   // bản riêng của tab có ngay từ đầu (tab khác xóa bản dùng chung cũng không mất)
  var liAt = 0, resumedAt = 0, started = Date.now(), fillAt = 0, settledAt = 0, clicks3 = 0, lastClickAt = 0, typed = { e: 0, p: 0 }, done = false, clicks = { use: 0, login: 0, logout: 0, logoutok: 0 }, lastClick = {};
  if (passive) setTimeout(function () {   // sau khi ô báo (say) đã dựng xong
    try { if (Date.now() - (+sessionStorage.getItem('tripoLoAt') || 0) < 180000) { sessionStorage.removeItem('tripoLoAt'); say('đã đăng xuất nhưng mất thông tin đăng nhập của Team Tools. Bạn bấm "Lấy tài khoản" bên Team Tools lại nhé. [chẩn đoán: bản chung ' + (GM_getValue(KEY, '') ? 'còn' : 'mất') + ', bản riêng ' + (tabMap()[tabId()] ? 'còn' : 'mất') + ', tab ' + tabId() + '. Nhật ký: ' + trailText() + ']', 120000); } } catch (e) { /* bỏ qua */ }
  }, 0);

  function txt(el) { return (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase(); }
  function visible(el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
  function click(el) { // một số giao diện nghe pointer/mouse chứ không nghe click: bắn đủ chuỗi rồi click
    var t = el.closest('button,a,[role=button]') || el;
    if (t.tagName === 'A' && t.getAttribute('target') === '_blank') return;   // không bấm liên kết mở tab mới
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach(function (n) {
      try { t.dispatchEvent(new MouseEvent(n, { bubbles: true, cancelable: true, view: window })); } catch (e) { /* bỏ qua */ }
    });
    t.click();
  }

  // Ô báo trạng thái ở góc trái trên cùng trang Tripo, đồng thời ghi vào Console. Giúp biết script đang dừng ở bước nào.
  // Nhật ký các bước (lưu qua các lần tải lại trang) để khi đứng im thì ô báo cho thấy đã làm gì trước đó.
  function trailPush(msg) { try { var a = JSON.parse(GM_getValue('tripoTrail', '') || '[]'); if (!Array.isArray(a)) a = []; var n = Date.now(); a = a.filter(function (x) { return n - x.t < 300000; }); a.push({ t: n, m: String(msg).slice(0, 60) }); GM_setValue('tripoTrail', JSON.stringify(a.slice(-14))); } catch (e) { /* bỏ qua */ } }
  function trailText() { try { var a = JSON.parse(GM_getValue('tripoTrail', '') || '[]'), n = Date.now(); return a.map(function (x) { return '-' + Math.round((n - x.t) / 1000) + 's ' + x.m; }).join(' / '); } catch (e) { return ''; } }
  var badge = null, lastMsg = '';
  function say(msg, keepMs) {
    if (msg === lastMsg && !keepMs) return;   // cùng một thông báo thì không ghi lại (tránh nhấp nháy và tránh kích hoạt vòng lặp)
    lastMsg = msg;
    trailPush(msg);
    try { console.log('[Team Tools v' + VER + ' +' + ((Date.now() - started) / 1000).toFixed(1) + 's] ' + msg); } catch (e) { /* bỏ qua */ }
    var root = document.documentElement; if (!root) return;
    if (!badge || !badge.isConnected) {
      badge = document.createElement('div');
      badge.style.cssText = 'position:fixed;top:8px;left:8px;z-index:2147483647;background:#1c1640;color:#fff;border:1px solid #7c5cff;border-radius:8px;padding:6px 10px;font:12px/1.4 system-ui,sans-serif;max-width:520px;pointer-events:none';
      root.appendChild(badge);
    }
    badge.textContent = 'Team Tools v' + VER + ' (+' + ((Date.now() - started) / 1000).toFixed(1) + 's): ' + msg;
    if (keepMs) setTimeout(function () { if (badge && badge.parentNode) badge.parentNode.removeChild(badge); }, keepMs);
  }
  function disabled(el) {
    var x = el.closest('button,[role=button]') || el;
    return !!x.disabled || x.getAttribute('aria-disabled') === 'true' || /(^|\s)(is-|ant-btn-)?disabled(\s|$)/i.test(x.className || '');
  }
  // Tìm phần tử hiển thị có chữ khớp hoàn toàn, lấy phần tử sâu nhất, chỉ trong phạm vi scope.
  function findText(re, scope) {
    var els = (scope || document).querySelectorAll('button,a,[role=button],[role=menuitem],li,div,span,p,label'), hit = null;
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.childElementCount > 4) continue;   // khối lớn không thể là nút/chữ ngắn: bỏ qua trước khi đo bố cục
      var tc = el.textContent; if (!tc || tc.length > 80) continue;
      if (!visible(el)) continue;
      var t = txt(el);
      if (t.length > 30 || !re.test(t)) continue;
      if (hit && !hit.contains(el)) continue;
      hit = el;
    }
    return hit;
  }
  function findInput(type, re) {
    var ex = type === 'email' ? document.querySelector('input[type="email"][placeholder="Enter Email"]') : type === 'password' ? document.querySelector('input[type="password"][placeholder="Enter Password"]') : null;
    if (ex && visible(ex) && !ex.disabled) return ex;   // đúng ô của Tripo (soi F12)
    var els = document.querySelectorAll('input');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (!visible(el) || el.disabled) continue;
      if (el.type === type || re.test(el.placeholder || '') || re.test(el.name || '') || re.test(el.id || '')) return el;
    }
    return null;
  }
  function nativeSet(input, v) { // cách dự phòng: setter gốc rồi bắn sự kiện (ô nhập của React)
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, v);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // Giả lập gõ thật: bấm vào ô, chọn hết, chèn chữ bằng lệnh của trình duyệt (sinh đúng chuỗi sự kiện như người gõ),
  // rồi rời ô để form kiểm tra. Không được thì dùng cách dự phòng.
  function setVal(input, v) {
    try {
      input.focus();
      input.select();
      if (document.execCommand('insertText', false, v) && input.value === v) { input.dispatchEvent(new Event('change', { bubbles: true })); input.blur(); return; }
    } catch (e) { /* dùng cách dự phòng */ }
    nativeSet(input, v);
    try { input.blur(); } catch (e) { /* bỏ qua */ }
  }
  function clickLimited(key, el) { // mỗi nút bấm tối đa 3 lần, cách nhau 2,5 giây
    var now = Date.now();
    if (clicks[key] >= 3 || (lastClick[key] && now - lastClick[key] < 1200)) return false;
    clicks[key]++; lastClick[key] = now; click(el); return true;
  }
  // Đọc số credit ở góc phải trên của Tripo (dạng "⚡ 45 [Upgrade]"): tìm nút Upgrade, rồi lấy khối nhỏ nhất bao quanh mà chữ chỉ gồm
  // "<số> Upgrade". Không khớp đúng dạng đó thì trả null (không đoán), để không bao giờ gửi một số không phải credit.
  function findUpgrade() {   // chỉ xét phần tử lá (không có con) và đọc textContent, không ép tính bố cục như innerText
    var els = document.querySelectorAll('button,a,[role=button],span,div,p'), hit = null;
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.children.length || el.textContent.length > 12 || !/^\s*upgrade\s*$/i.test(el.textContent)) continue;
      if (visible(el)) { hit = el; break; }
    }
    return hit;
  }
  function readCreditEn() {
    var up = findUpgrade();
    for (var n = up && up.parentElement, k = 0; n && k < 5; n = n.parentElement, k++) {
      var t = txt(n);
      if (t.length > 40) break;
      var m = /^[^\d\s]{0,3}\s*(\d[\d,]*)\s*[^\d]{0,30}?\s*upgrade$/.exec(t);   // cho phép nhãn khuyến mãi chen giữa (\"2840 Black Friday Upgrade\")
      if (m) return parseInt(m[1].replace(/,/g, ''), 10);
    }
    // Trên Tripo thật số credit và nút Upgrade là hai khối đứng cạnh nhau: lấy khối liền trước nút Upgrade, chỉ nhận khi chữ của nó là một số.
    for (var q = up, j = 0; q && j < 4; q = q.parentElement, j++) {
      var pv = q.previousElementSibling;
      if (!pv) continue;
      var pm = /^[^\d\s]{0,3}\s*(\d[\d,]*)$/.exec(txt(pv));
      if (pm && visible(pv)) return parseInt(pm[1].replace(/,/g, ''), 10);
      break;   // khối liền trước không phải số thì thôi, không nhảy sang khối xa hơn
    }
    return null;
  }
  // Cách không phụ thuộc ngôn ngữ (trang /zh, hoặc trình duyệt tự dịch nút "Upgrade" thành "nâng cấp"/"升级"): ở thanh trên cùng, tìm ô chữ
  // chỉ gồm một số, mà ngay sau nó (cùng hàng) là một nút/khối có chữ cái (nút nâng cấp). Chuông thông báo (huy hiệu số) không có khối chữ theo sau
  // nên không bị lẫn. Có nhiều số khác nhau khớp thì trả null (không đoán).
  // Tên trong lời chào đầu trang ("Hi, tripo-referral-landing-page-024!", cả bản /zh hay bị dịch) KHÔNG trùng email, nên script tự nhớ
  // "tên trong lời chào -> email" mỗi lần chính nó đăng nhập (hoặc xác nhận được tài khoản). Sau này tab Tripo nào hiện đúng tên đã nhớ thì
  // biết chắc là tài khoản nào, không cần đăng nhập lại vẫn cập nhật credit. Tên lạ (chưa nhớ) thì không gửi gì.
  function readGreetName() {
    var hs = document.querySelectorAll('h1,h2');
    for (var i = 0; i < hs.length; i++) {
      var h = hs[i]; if (!visible(h)) continue;
      var m = /^\s*(?:hi,?\s+|你好[，,]\s*|xin chào,?\s+)?([^\s!！,，]{3,80})[!！]/i.exec((h.innerText || h.textContent || '').trim());
      if (m) return m[1].toLowerCase();
    }
    return null;
  }
  function nameMap() { try { var m = JSON.parse(GM_getValue(NKEY, '') || '{}'); return m && typeof m === 'object' ? m : {}; } catch (e) { return {}; } }
  function rememberName(email, noOverwrite) {
    var n = readGreetName(); if (!n || !email) return;
    var m = nameMap(); if (m[n] === email || (noOverwrite && m[n])) return;
    m[n] = email; try { GM_setValue(NKEY, JSON.stringify(m)); } catch (e) { /* bỏ qua */ }
  }
  function acctChanged(email) {   // lời chào đang hiện thuộc về một email khác (người dùng tự đổi tài khoản trong tab): không gán số cho email này nữa
    var n = readGreetName(), m = n && nameMap()[n];
    return !!m && m !== email;
  }
  function readCreditLoose() {
    var els = document.querySelectorAll('span,div,p,b,strong,font'), vals = {}, n = 0, val = null;
    for (var i = 0; i < els.length; i++) {
      var el = els[i], t = el.textContent;
      if (t.length > 10 || !/^\s*\d[\d,]{0,8}\s*$/.test(t)) continue;
      if (el.children.length && el.firstElementChild.textContent.trim() !== t.trim()) continue;   // lấy phần tử sâu nhất chứa đúng số đó
      var r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0 && r.height < 60 && r.top >= 0 && r.top < 140)) continue;
      var ok = false;
      for (var q = el, k = 0; q && k < 3 && !ok; q = q.parentElement, k++) {
        for (var nx = q.nextElementSibling, j = 0; nx && j < 2 && !ok; nx = nx.nextElementSibling, j++) {
          var nt = (nx.textContent || '').trim(), nr = nx.getBoundingClientRect();
          if (nt.length >= 2 && nt.length <= 30 && /\p{L}/u.test(nt) && nr.width > 0 && Math.abs(nr.top - r.top) < 40) ok = true;
        }
      }
      if (!ok) continue;
      var v = parseInt(t.replace(/[,\s]/g, ''), 10);
      if (!vals[v]) { vals[v] = 1; n++; val = v; }
    }
    return n === 1 ? val : null;
  }
  // Theo vị trí: ô chữ chỉ gồm một số, nằm CÙNG HÀNG và liền bên TRÁI nút Upgrade (Chrome, cửa sổ rộng: số credit, khối 'Black Friday / Upgrade' là các khối riêng, có icon chen giữa
  // nên cách đọc theo anh em liền kề thất bại; đồng hồ đếm ngược khuyến mãi cũng làm cách 'quét cả thanh trên' thấy nhiều số rồi bỏ cuộc). Lấy số gần nút Upgrade nhất, không quá 260px.
  function readCreditNearUpgrade() {
    var up = findUpgrade(); if (!up) return null;
    var ru = up.getBoundingClientRect(), cy = ru.top + ru.height / 2, best = null, bestGap = 1e9;
    var els = document.querySelectorAll('span,div,p,b,strong,font');
    for (var i = 0; i < els.length; i++) {
      var el = els[i]; if (el.children.length) continue;
      var t = el.textContent; if (t.length > 10 || !/^\s*\d[\d,]{0,8}\s*$/.test(t)) continue;
      var r = el.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0 && r.height < 60)) continue;
      if (Math.abs(r.top + r.height / 2 - cy) > 45) continue;
      var gap = ru.left - r.right; if (gap < -8 || gap > 260) continue;
      if (gap < bestGap) { bestGap = gap; best = parseInt(t.replace(/[,\s]/g, ''), 10); }
    }
    return best;
  }
  function readCredit() { var v = readCreditEn(); if (v === null) v = readCreditNearUpgrade(); if (v === null) v = readCreditLoose(); return v; }
  // Sau khi đăng nhập: đọc credit rồi theo dõi liên tục (mỗi 1,5 giây khi đã có số) để số luôn đúng với tài khoản đang dùng (tạo ảnh bị trừ thì số đổi theo).
  // Dừng ngay khi không còn thấy số (đăng xuất hoặc đổi giao diện), để không ghi nhầm số của tài khoản khác vào email này.
  // Chẩn đoán: liệt kê các ô chữ ngắn ở thanh trên cùng (nơi có số credit) để biết vì sao không đọc được.
  function creditDiag() {
    var out = [], els = document.querySelectorAll('body *');
    for (var i = 0; i < els.length && out.length < 14; i++) {
      var el = els[i], r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0 && r.top >= 0 && r.top < 110)) continue;
      if (el.children.length) continue;
      var t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!t || t.length > 24) continue;
      out.push(Math.round(r.left) + ':' + t);
    }
    return 'KHÔNG đọc được credit. Cửa sổ rộng ' + window.innerWidth + 'px. Chữ thấy ở thanh trên (x:chữ): ' + (out.join(' | ') || '(không có)') + '. Trường giống credit trong API: ' + apiSummary();
  }
  // ---- Ngày hết hạn gói ("Expire 2027-01-01" trong thẻ My Plan) ----
  var expDate = '';   // ngày hết hạn đã đọc được của tài khoản đang theo dõi
  function credJson(email, c, t) { return JSON.stringify(expDate ? { e: email, c: c, t: t, x: expDate } : { e: email, c: c, t: t }); }
  var EXP_RE = /expire[sd]?(?:\s+on)?\s*[:：]?\s*(20\d\d)[-\/.](\d{1,2})[-\/.](\d{1,2})/i;
  function readExpire() {   // quét chữ trên trang tìm "Expire YYYY-MM-DD"; chữ có thể nằm trong một hoặc hai phần tử liền nhau
    if (!document.body) return '';
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n, k = 0, first = '';
    while ((n = w.nextNode()) && k < 20000) {
      k++;
      var tx = n.nodeValue; if (!tx || tx.length > 60 || !/expire/i.test(tx)) continue;
      var p = n.parentElement; if (!p) continue;
      for (var i = 0; i < 3 && p; i++, p = p.parentElement) {
        var full = (p.textContent || '').replace(/\s+/g, ' ').slice(0, 160), m = EXP_RE.exec(full);
        if (m) {
          var mo = +m[2], d = +m[3]; if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) continue;
          var out = m[1] + '-' + (mo < 10 ? '0' : '') + mo + '-' + (d < 10 ? '0' : '') + d;
          var card = null; for (var up = p, j = 0; j < 7 && up; up = up.parentElement, j++) { var ut = (up.textContent || '').trim(); if (/^my\s*(plan|credit)/i.test(ut)) { card = /^my\s*plan/i.test(ut) ? 'plan' : 'other'; if (up.textContent.length < 400) break; } }   // thẻ gần nhất bắt đầu bằng "My Plan" (hạn gói) hay "My Credits" (hạn credit thưởng)
          if (card === 'plan') return out;
          if (card === null) { var upx = p; for (var jx = 0; jx < 4 && upx.parentElement && (upx.parentElement.textContent.match(/expire/gi) || []).length <= 1; jx++) upx = upx.parentElement; if (/my plan|\bplan\b|\bpro\b/i.test((upx.textContent || '').slice(0, 300))) return out; }   // giao diện đã dịch (không có chữ "My ..."): đoán theo chữ Plan/Pro trong khối nhỏ nhất
          break;   // dòng Expire của khối khác (vd 'My Credits': credit thưởng 80 hết hạn 28/12) KHÔNG phải hạn gói: bỏ
        }
      }
    }
    return '';
  }
  function expFromValue(v) {   // chuỗi ngày / giây / mili giây -> 'YYYY-MM-DD' (chỉ nhận năm 2024-2040)
    var dt = null;
    if (typeof v === 'number') { var ms = v > 1e12 ? v : v > 1e9 ? v * 1000 : 0; if (ms) dt = new Date(ms); }
    else if (/^20\d\d-\d\d-\d\d/.test(v)) { dt = new Date(v.length === 10 ? v + 'T00:00:00' : v); if (/^20\d\d-\d\d-\d\d$/.test(v)) return v; }
    else if (/^\d{9,13}$/.test(v)) return expFromValue(+v);
    if (!dt || isNaN(dt.getTime()) || dt.getUTCFullYear() < 2024 || dt.getUTCFullYear() > 2040) return '';
    var utcMid = dt.getUTCHours() === 0 && dt.getUTCMinutes() === 0, y = utcMid ? dt.getUTCFullYear() : dt.getFullYear(), m = (utcMid ? dt.getUTCMonth() : dt.getMonth()) + 1, dd = utcMid ? dt.getUTCDate() : dt.getDate();
    return y + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd;
  }
  function apiExpire() {   // ngày hết hạn trong câu trả lời API của Tripo (sau lần đăng nhập gần nhất), khóa "expire..." ưu tiên, chọn ngày ở tương lai gần nhất
    var best = '', bestScore = -1;
    for (var k in apiExp) {
      var e = apiExp[k]; if (e.ts < apiEpoch) continue;
      var key = k.split(' ').pop(), d = expFromValue(e.v); if (!d) continue;
      var sc = (/expir/i.test(key) ? 2 : 0) + (/payment|subscri|plan|vip|member|profile/i.test(k) ? 1 : 0);
      if (sc > bestScore || (sc === bestScore && d > best)) { best = d; bestScore = sc; }
    }
    return bestScore >= 2 ? best : '';   // chỉ tin khóa có chữ expire (end_time... chỉ ghi vào chẩn đoán, tránh nhầm ngày của thứ khác)
  }
  function expSummary() {
    var out = []; for (var k in apiExp) { if (out.length >= 8) break; out.push(k.replace(/^\/v\*\/studio\//, '/') + '=' + String(apiExp[k].v).slice(0, 24)); }
    return out.join(' | ') || '(không có)';
  }
  var expTry = { at: 0, n: 0, popped: false, fresh: false };
  function expInterval() { return expDate ? 60000 : expTry.popped ? 30000 : 2500; }   // chưa có ngày: 2,5 giây/lần; đã thử cả menu mà vẫn không thấy: 30 giây/lần cho nhẹ trang
  function expDue() { return Date.now() - expTry.at >= expInterval(); }
  function findCreditPill() {   // khối số credit nằm ngay trước nút Upgrade (cùng cách readCreditEn tìm số); bấm vào mở hộp Membership
    var up = findUpgrade();
    for (var q = up, j = 0; q && j < 4; q = q.parentElement, j++) {
      var pv = q.previousElementSibling; if (!pv) continue;
      if (/^[^\d\s]{0,3}\s*\d[\d,]*$/.test(txt(pv)) && visible(pv)) return pv;
      break;
    }
    return null;
  }
  function closeMembership() {   // đóng hộp vừa mở: phím Esc, không được thì bấm nút X ở góc phải trên của hộp
    var root = document.querySelector('[id^="reka-tabs"]'), dlg = root && root.closest('[role=dialog]');
    try { ['keydown', 'keyup'].forEach(function (nm) { var ev = function () { return new KeyboardEvent(nm, { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true }); }; document.dispatchEvent(ev()); if (document.activeElement) document.activeElement.dispatchEvent(ev()); }); } catch (e) { /* bỏ qua */ }
    setTimeout(function () {
      try {
        if (!dlg || !dlg.isConnected || !visible(dlg)) return;
        var dr = dlg.getBoundingClientRect(), bs = dlg.querySelectorAll('button,[role=button],svg,i,span'), best = null;
        for (var i = 0; i < bs.length; i++) {
          var r = bs[i].getBoundingClientRect();
          if (!(r.width >= 12 && r.width <= 60 && r.height >= 12 && r.height <= 60 && r.left > dr.right - 90 && r.top < dr.top + 90 && (bs[i].textContent || '').trim().length <= 1)) continue;
          if (!best || r.left > best.getBoundingClientRect().left) best = bs[i];
        }
        if (best) click(best.closest('button,[role=button]') || best);
      } catch (e) { /* bỏ qua */ }
    }, 600);
  }
  function checkExpire(email, sentSoFar) {   // gọi định kỳ từ watchCredit sau khi đã gửi credit; trả true nếu vừa đọc được ngày mới
    var now = Date.now();
    if (now - expTry.at < expInterval()) return false;   // có ngày rồi thì cứ 1 phút đọc lại (gia hạn thì đổi)
    expTry.at = now;
    if (expTry.fresh) { expTry.fresh = false; return true; }   // ngày vừa đọc được từ menu ảnh đại diện: báo gửi đi
    var d = readExpire() || apiExpire();
    if (d) { if (d !== expDate) { expDate = d; try { say('hết hạn gói: ' + d + ', đã gửi cho Team Tools.', 4000); } catch (e) { /* bỏ qua */ } return true; } return false; }
    // Không thấy trên trang: hạn gói nằm trong hộp "Membership" (thẻ My Plan: <p>Expire 2026-12-30</p>), mở bằng cách bấm khối số credit cạnh nút Upgrade.
    // Mở một lần, đọc, đóng lại. Chỉ khi chính script vừa đăng nhập (không đụng tab người dùng tự mở).
    if (!expDate && !expTry.popped && !passive && sentSoFar && ++expTry.n >= 2) {
      var pill = findCreditPill();
      if (pill) {
        expTry.popped = true; holdGuardUntil = now + 9000;
        try { click(pill); } catch (e) { /* bỏ qua */ }
        var t0 = Date.now(), tabClicked = false, piv = setInterval(function () {
          var d2 = readExpire(), tabs = document.querySelectorAll('[role=tab]'), tb = null;
          for (var i = 0; i < tabs.length; i++) if (/^membership$/i.test((tabs[i].textContent || '').trim())) tb = tabs[i];
          if (!d2 && tb && !tabClicked && tb.getAttribute('aria-selected') !== 'true' && tb.getAttribute('data-state') !== 'active') { tabClicked = true; try { click(tb); } catch (e) { /* bỏ qua */ } return; }
          if (d2 || Date.now() - t0 > 7000) {
            clearInterval(piv);
            if (d2 && d2 !== expDate) { expDate = d2; expTry.fresh = true; expTry.at = 0; }
            if (!d2) { var dg = ''; try { var dl = document.querySelector('[role=dialog]'); dg = dl ? (dl.textContent || '').replace(/\s+/g, ' ').slice(0, 140) : '(không có hộp nào mở)'; } catch (e) { /* bỏ qua */ } say('chưa đọc được hạn gói. Hộp sau khi bấm số credit: ' + dg + ' || API: ' + expSummary(), 60000); }
            closeMembership();
          }
        }, 300);
      }
    }
    return false;
  }
  function watchCredit(email) {
    expDate = ''; expTry = { at: 0, n: 0, popped: false, fresh: false };   // tài khoản mới: đọc lại ngày hết hạn từ đầu
    var t0 = Date.now(), cand = null, candAt = 0, sent = null, sentAt = 0, goneAt = 0, last = 0, diagShown = false, viaApi = false, apiMode = false, apiT = 0, chkAt = 0, okLogged = true, lastDomAt = 0, gname0 = null, pausedAt = 0;
    var iv = setInterval(function () {
      var now = Date.now();
      if (now - t0 < 3000) return;   // chờ giao diện đổi sang tài khoản mới (tránh số cũ hoặc số tạm lúc vừa đăng nhập)
      if (sent !== null && now - last < 1500) return;   // đã có số thì kiểm tra thưa hơn cho nhẹ trang
      last = now;
      var gn = readGreetName();   // đổi tài khoản trong cùng tab (lời chào đổi tên): dừng, không gán số tài khoản khác cho email này
      if (gn) {
        if (gname0 === null) gname0 = gn;
        else if (gn !== gname0) {
          if (nameMap()[gn] === email) gname0 = gn;   // tên khác nhưng đúng là tên đã nhớ của email này
          else { if (!pausedAt) pausedAt = now; if (now - pausedAt > 600000) clearInterval(iv); return; }   // lời chào đổi sang tên lạ: tạm không gửi gì (có thể là tài khoản khác); 10 phút thì bỏ hẳn
        }
      }
      pausedAt = 0;
      if (sent !== null && expDue() && !findText(LOGIN_RE) && !acctChanged(email) && checkExpire(email, true)) { try { GM_setValue(CKEY, credJson(email, sent, now)); sentAt = now; } catch (e) { /* bỏ qua */ } }   // đọc được ngày hết hạn gói: gửi ngay cùng số credit hiện có (chạy cả ở chế độ API)
      var v = readCredit(); viaApi = false;
      if (v !== null) lastDomAt = now;
      if (v === null) {   // không đọc được chữ: dùng nguồn API (mặc định hoặc đã học). Lần đầu: câu trả lời còn mới; sau đó: chỉ khi có câu trả lời MỚI hơn lần đã dùng, lần đọc chữ cuối và lần gửi cuối.
        var s = srcGet(), en = s && apiSeen[s.p];
        if (en && en.ts >= apiEpoch && (sent === null ? now - en.t <= API_FRESH && (lastDomAt === 0 || en.t > lastDomAt) : en.t > Math.max(apiT, lastDomAt, sentAt))) {
          var av = apiField(s, false);
          if (av !== null && !findText(LOGIN_RE) && !acctChanged(email)) { v = av; viaApi = true; apiMode = true; apiT = en.t; }   // đang hiện nút đăng nhập = đã đăng xuất: không nhận
        }
      }
      if (v === null) {
        if (apiMode && findText(LOGIN_RE)) { clearInterval(iv); return; }   // đang hiện nút đăng nhập = đã đăng xuất (có thể đã đăng nhập tài khoản khác ngay sau đó): dừng hẳn, không để số của tài khoản mới gán cho email này
        if (apiMode && sent !== null) {   // chế độ API: số chỉ đổi khi trang tải lại thông tin ví; chưa có câu mới thì cứ chờ (dừng khi đăng xuất / đổi tài khoản)
          if (now - chkAt > 5000) { chkAt = now; okLogged = looksLoggedIn() && !acctChanged(email); }
          if (okLogged) {
            if (now - sentAt > 120000 && !findText(LOGIN_RE)) { try { GM_setValue(CKEY, credJson(email, sent, now)); sentAt = now; } catch (e) { /* bỏ qua */ } }   // báo lại để không bị coi là 'số cũ'
            return;
          }
        }
        if (sent === null && !diagShown && now - t0 > 8000) { diagShown = true; say(creditDiag(), 90000); }   // 8 giây mà vẫn không đọc được: hiện những gì script thấy ở thanh trên để sửa cho đúng
        if (sent === null) { if (now - t0 > 45000) clearInterval(iv); return; }   // chưa gửi lần nào: chờ tối đa 45 giây
        if (!goneAt) goneAt = now;
        if (now - goneAt > 1500) clearInterval(iv);   // đã gửi rồi mà số biến mất: coi như đã đăng xuất, dừng
        return;
      }
      goneAt = 0;
      if (viaApi) {   // số từ API là dữ liệu đã chốt (không phải chữ đang tải), không cần chờ ổn định
        if (v === sent && now - sentAt <= 120000) return;
        if (!passive && sent === null) rememberName(email, true);   // chỉ lần gửi đầu và không chép đè tên đã nhớ (chưa chờ chữ ổn định nên không chắc hơn bản đồ cũ)
        try { GM_setValue(CKEY, credJson(email, v, now)); if (v !== sent) say('credit còn ' + v + ' (theo API của Tripo), đã gửi cho Team Tools.', 4000); sent = v; sentAt = now; cand = null; } catch (e) { /* bỏ qua */ }
        return;
      }
      if (v === sent) {   // số không đổi: cứ 2 phút báo lại một lần để Team Tools biết số vẫn còn đúng (không bị coi là 'số cũ')
        cand = null;
        if (now - sentAt > 120000) { try { GM_setValue(CKEY, credJson(email, v, now)); sentAt = now; } catch (e) { /* bỏ qua */ } apiLearn(v, candAt); }
        return;
      }
      if (v !== cand) { cand = v; candAt = now; return; }   // số mới: phải giữ nguyên thêm 0,7 giây (loại số tạm lúc đang tải)
      if (now - candAt < 1000) return;
      if (!passive) rememberName(email);   // số đã ổn định và chắc chắn là tài khoản này (vừa đăng nhập / đã xác nhận): nhớ tên trong lời chào
      apiLearn(v, candAt);   // số đã ổn định và đến từ chữ trên giao diện: thời điểm an toàn để đối chiếu với API
      try { GM_setValue(CKEY, credJson(email, v, now)); sent = v; sentAt = now; cand = null; say('credit còn ' + v + ', đã gửi cho Team Tools.', 4000); } catch (e) { /* bỏ qua */ }
    }, 400);
  }
  // ---- Đăng xuất khi trình duyệt đang ở tài khoản khác ----
  // Chưa có ảnh menu đăng xuất thật của Tripo nên dò theo cách chung: bấm lần lượt các ảnh đại diện ở góc phải trên, thấy mục có chữ
  // đăng xuất (nhiều ngôn ngữ) thì bấm, thấy hộp xác nhận thì bấm xác nhận. Mỗi bước đều báo ở ô góc trái để biết dừng ở đâu.
  var LOGOUT_RE = /^(log\s*out|sign\s*out|logout|đăng xuất|退出登录|退出|登出|注销)$/, CONFIRM_RE = /^(confirm|ok|yes|sure|log\s*out|sign\s*out|xác nhận|đồng ý|đăng xuất|确认|确定|是|退出登录|退出)$/;
  var lo = { on: false, t0: 0, openAt: 0, clickedAt: 0, cands: null, startUrl: '', backAt: 0, hoverCand: null, hoverAt: 0, hoverClicked: false, diag: '', tried: [], gone: false, seekAt: 0, learned: null, sel: undefined };
  // Nút xác nhận chỉ tìm TRONG hộp thoại (mục menu "Log out" cũng khớp chữ nên không được lấy nhầm); không có hộp thoại thì chỉ nhận các chữ xác nhận rõ ràng.
  function findConfirm() {
    var ds = document.querySelectorAll('[role=dialog],[role=alertdialog],[aria-modal=true],[class*="modal" i],[class*="dialog" i]');
    for (var i = 0; i < ds.length; i++) if (visible(ds[i]) && !ds[i].closest('[id^="reka-popover-content"]')) { var h = findText(CONFIRM_RE, ds[i]); if (h && !h.closest('[id^="reka-popover-content"]')) return h; }   // bỏ qua chính menu tài khoản (cũng role=dialog, chứa chữ Logout)
    return findText(/^(confirm|xác nhận|确认|确定)$/);
  }
  function pageUrl() { return location.href.split('#')[0]; }
  // NÚT ẢNH ĐẠI DIỆN CHÍNH XÁC (soi F12 trên Tripo thật): <button id="reka-popover-trigger-v-0-2" type="button" aria-haspopup="dialog" aria-expanded="false" data-state="closed">
  //   <span class="relative flex ... size-8.5 ..."><img class="aspect-square size-full rounded-full" role="img" src="https://staticassets.tripo3d.ai/community/avatar/4.webp"></span></button>
  // id có số đổi theo lần tải nên không dựa vào id: lấy ảnh avatar của Tripo rồi đi lên nút có aria-haspopup (nút mở menu tài khoản). Ảnh avatar của người khác trong thư viện
  // nằm trong thẻ khác (không phải nút aria-haspopup) nên không lẫn.
  function exactAvatar() {
    var imgs = document.querySelectorAll('img[src*="/community/avatar/"]');
    for (var i = 0; i < imgs.length; i++) {
      var b = imgs[i].closest('button[aria-haspopup]');
      if (b && visible(b)) return b;
    }
    var bs = document.querySelectorAll('button[aria-haspopup]');   // ảnh avatar nguồn khác (tự tải lên): nút aria-haspopup chứa ảnh tròn
    for (var j = 0; j < bs.length; j++) if (visible(bs[j]) && bs[j].querySelector('img.rounded-full,img[role=img]')) return bs[j];
    return null;
  }
  // ===== ĐỊA CHỈ CHÍNH XÁC (soi F12 trên Tripo thật, 2026-11) =====
  // Logout: menu tài khoản là popover Reka. Nút ảnh đại diện có aria-controls trỏ tới <div id="reka-popover-content-v-0-3" role=dialog> chứa các <button class="group px-3 py-2 ...">
  //   <p class="text-start flex-1">Logout</p></button>. id có số đổi mỗi lần tải nên đi theo aria-controls.
  function exactLogoutItem() {
    var tr = exactAvatar(), box = null;
    if (tr) { var id = tr.getAttribute('aria-controls'); if (id) box = document.getElementById(id); }
    var boxes = box ? [box] : Array.prototype.slice.call(document.querySelectorAll('[id^="reka-popover-content"]'));   // không có aria-controls: duyệt mọi popover Reka đang mở
    for (var j = 0; j < boxes.length; j++) {
      var bs = boxes[j].querySelectorAll('button');
      for (var i = 0; i < bs.length; i++) if (visible(bs[i]) && /^(log\s*out|logout)$/.test(txt(bs[i]))) return bs[i];
    }
    return null;
  }
  // Nút "Sign up/Log in" trên thanh đầu trang: <button class="animate-button group ..."><div class="flex ... wrapper-default">Sign up/Log in</div></button>
  function btxt(b) { var w = b.querySelector('.wrapper-default'); return txt(w || b); }   // chữ của nút animate-button (lớp .wrapper-default, tránh chữ lặp ở lớp hiệu ứng)
  function exactLoginButton() {
    var bs = document.querySelectorAll('button.animate-button');
    for (var i = 0; i < bs.length; i++) if (visible(bs[i]) && LOGIN_RE.test(btxt(bs[i]))) return bs[i];
    return null;
  }
  // "Use Password": <button class="ui-button ..." type="button"><span data-slot="label" class="... truncate ...">Use Password</span></button>
  // Nút Google của Tripo: iframe của Google + một div trong suốt phủ lên (div#gsi_<số>_<số>-overlay, role=button; id thật dùng dấu gạch NGANG) nhận cú bấm
  function googleButton() {
    var els = document.querySelectorAll('div[id^="gsi_"][id$="-overlay"], div[id^="gsi_"][id$="_overlay"]');
    for (var i = 0; i < els.length; i++) if (visible(els[i])) return els[i];
    return null;
  }
  // Mũi tên + nhãn lớn + vòng nhấp nháy chỉ vào nút cần người dùng tự bấm (pointer-events:none nên không chặn cú bấm). Vị trí tính lại mỗi 0,3 giây (trang cuộn/đổi cỡ).
  var ptr = { box: null, iv: 0, el: null };
  function pointAt(el, text) {
    ptr.el = el;
    if (ptr.box) return;
    try {
      if (!document.getElementById('tt-ptr-css')) { var st = document.createElement('style'); st.id = 'tt-ptr-css'; st.textContent = '@keyframes ttPulse{0%,100%{box-shadow:0 0 0 0 rgba(124,92,255,.9)}50%{box-shadow:0 0 0 14px rgba(124,92,255,0)}}@keyframes ttBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}'; (document.head || document.documentElement).appendChild(st); }
      var box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483646;pointer-events:none';
      var ring = document.createElement('div'); ring.style.cssText = 'position:absolute;border:4px solid #7c5cff;border-radius:999px;animation:ttPulse 1.1s infinite';
      var lab = document.createElement('div'); lab.style.cssText = 'position:absolute;background:#7c5cff;color:#fff;font:700 16px/1.3 sans-serif;padding:8px 14px;border-radius:10px;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.45);animation:ttBob 1s infinite';
      lab.textContent = '\ud83d\udc47 ' + text + ' \ud83d\udc47';
      box.appendChild(ring); box.appendChild(lab); (document.body || document.documentElement).appendChild(box);
      ptr.box = box;
      var place = function () {
        if (!ptr.el || !document.contains(ptr.el)) { ring.style.display = lab.style.display = 'none'; return; }
        var r = ptr.el.getBoundingClientRect(); if (!(r.width > 0)) { ring.style.display = lab.style.display = 'none'; return; }
        ring.style.display = lab.style.display = '';
        ring.style.left = (r.left - 4) + 'px'; ring.style.top = (r.top - 4) + 'px'; ring.style.width = r.width + 'px'; ring.style.height = r.height + 'px';
        var lw = lab.offsetWidth, lx = Math.max(6, Math.min(window.innerWidth - lw - 6, r.left + r.width / 2 - lw / 2)), ly = r.top - lab.offsetHeight - 14;
        if (ly < 6) ly = r.bottom + 14;
        lab.style.left = lx + 'px'; lab.style.top = ly + 'px';
      };
      place(); ptr.iv = setInterval(place, 300);
    } catch (e) { /* bỏ qua */ }
  }
  function stopPointer() { try { if (ptr.iv) clearInterval(ptr.iv); if (ptr.box && ptr.box.parentNode) ptr.box.parentNode.removeChild(ptr.box); } catch (e) { /* bỏ qua */ } ptr.box = null; ptr.iv = 0; ptr.el = null; }
  function exactUsePassword() {
    var bs = document.querySelectorAll('button.ui-button');
    for (var i = 0; i < bs.length; i++) if (visible(bs[i]) && /^use password$/.test(txt(bs[i]))) return bs[i];
    return null;
  }
  function avatarCandidates() {
    var out = [], els = document.querySelectorAll('img,div,span,button,a,svg'), upEl = findUpgrade();
    for (var i = 0; i < els.length; i++) {
      var el = els[i], r = el.getBoundingClientRect();
      // Không dựa vào vị trí tuyệt đối: đổi kích thước cửa sổ/thu phóng làm bố cục đổi (thanh đầu trang gọn lại, ảnh đại diện vào ngăn kéo). Chỉ lọc thô theo cỡ, ưu tiên cái nằm ở thanh đầu trang bên phải, rồi tới ảnh/ô tên "avatar" nằm trong header/nav/ngăn kéo.
      if (!(r.width >= 18 && r.width <= 80 && r.height >= 18 && r.height <= 80)) continue;
      var main = r.top >= 0 && r.top < 180 && r.left > window.innerWidth * 0.4;
      var inNav = !main && !!el.closest('header,nav,aside,[role=banner],[role=navigation],[role=dialog],[class*="drawer" i],[class*="sidebar" i]');
      var isImg = el.tagName === 'IMG', cs = getComputedStyle(el), bg = !isImg && /url\(/.test(cs.backgroundImage || '');
      var br = parseFloat(cs.borderRadius) || 0, round = /%/.test(cs.borderRadius || '') ? br >= 40 : br >= r.width / 2 - 2;
      var hint = /avatar|profile|user|account/i.test((el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className) + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('alt') || ''));
      var ham = !main && r.top >= 0 && r.top < 180 && /^(button|a|div|span)$/i.test(el.tagName) && /menu|burger|hamburger|drawer|nav-?toggle|sidebar/i.test(String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className) + ' ' + (el.getAttribute('aria-label') || '')) && !!el.closest('button,[role=button]');   // nút ba gạch: cửa sổ hẹp thì ảnh đại diện nằm sau nó
      if (!main && !ham && !(inNav && (hint || isImg))) continue;
      if (!isImg && !bg && !hint && !round && !ham) continue;   // ảnh đại diện có thể chỉ là hình tròn có chữ cái đầu (không có ảnh)
      if (upEl) { var ur = upEl.getBoundingClientRect(); if (Math.abs(r.top - ur.top) < 50 && r.left > ur.left - 150 && r.left < ur.right + 4) continue; }   // biểu tượng ngay trong khối credit / Upgrade: bấm vào sẽ mở hộp chọn gói, che mất menu tài khoản
      var wrap = el.closest('button,a,[role=button]') || el.parentElement;
      var hasText = !!((el.textContent || '').trim() || (wrap && (wrap.textContent || '').trim()));   // ảnh đi kèm chữ (huy hiệu "Lv.1") để xếp sau, thử cuối cùng
      var t = el.closest('button,a,[role=button]') || el;
      var ln = el.closest('a[href]'), nav = !!ln && !/^(#.*)?$/.test(ln.getAttribute('href') || '#');   // ảnh nằm trong liên kết sang trang khác (huy hiệu Lv...): bấm vào sẽ chuyển trang, xếp cuối
      var dup = false; for (var k = 0; k < out.length; k++) if (out[k] === t || out[k].contains(t) || t.contains(out[k])) { dup = true; break; }
      if (dup) continue;
      if (nav || (t.tagName === 'A' && t.getAttribute('target') === '_blank')) continue;   // liên kết sang trang khác: bấm nhầm là chuyển trang hoặc mở thêm tab, không bao giờ thử
      var tr = t.getBoundingClientRect(), sq = Math.abs(tr.width - tr.height) <= 6;
      if (!sq) continue;   // nút dài (Upgrade, Black Friday, DCC Bridge, huy hiệu Lv...) không phải ảnh đại diện: không thử   // ảnh đại diện gần vuông; nút dài (huy hiệu Lv, credit) xếp sau để khỏi bấm nhầm
      t._txt = hasText || nav; t._score = (hint ? 0 : (isImg || bg) ? 1 : 2) + (sq ? 0 : 3) + (main ? 0 : ham ? 12 : 6); out.push(t);
    }
    out.sort(function (a, b) {   // gợi ý "avatar" trước, rồi ảnh, rồi hình tròn trơn; cùng nhóm: ảnh trơn trước (phải sang trái), ảnh có chữ đi kèm thì sau (trái sang phải)
      if (a._score !== b._score) return a._score - b._score;
      if (a._score % 3 < 2 && a._txt !== b._txt) return a._txt ? 1 : -1;   // hình tròn trơn (có thể là chữ cái đầu): không xét chữ, cái ngoài cùng bên phải trước
      var d = b.getBoundingClientRect().left - a.getBoundingClientRect().left; return a._score % 3 < 2 && a._txt ? -d : d;
    });
    var ex = exactAvatar(); if (ex) { out = out.filter(function (e) { return e !== ex && !ex.contains(e) && !e.contains(ex); }); out.unshift(ex); }   // nút chính xác luôn đứng đầu
    return out.slice(0, 8);
  }
  // ---- Học nút ảnh đại diện (như soi F12) ----
  // Lần đăng xuất thành công: ghi lại "địa chỉ" chính xác của nút đã bấm (thẻ + class ổn định + aria-label/data-*/id, đi lên tối đa 5 cấp) vào bộ nhớ tiện ích.
  // Lần sau thử đúng nút đó TRƯỚC, nhờ vậy không còn đoán theo kích thước/vị trí. Địa chỉ không còn khớp (Tripo đổi giao diện) thì quay về cách đoán.
  var AKEY = 'tripoAvatarSel';
  function stableClasses(el) {
    var c = el.className && el.className.baseVal !== undefined ? el.className.baseVal : (el.className || '');
    return String(c).trim().split(/\s+/).filter(function (x) { return /^[a-z][a-z-]{2,23}$/i.test(x); }).slice(0, 2);   // bỏ tên class có số/ký tự lạ (thường là mã băm, đổi mỗi lần Tripo cập nhật)
  }
  function cssEsc(v) { return String(v).replace(/(["\\])/g, '\\$1'); }
  function oneSel(el) {
    var t = el.tagName.toLowerCase(), sel = t;
    if (el.id && /^[a-z][\w-]{2,30}$/i.test(el.id) && !/\d{3,}/.test(el.id)) return '#' + el.id;
    stableClasses(el).forEach(function (c) { sel += '.' + c; });
    ['aria-label', 'data-testid', 'data-test', 'data-id', 'role', 'alt', 'type', 'name', 'placeholder'].forEach(function (a) { var v = el.getAttribute(a); if (v && v.length < 40) sel += '[' + a + '="' + cssEsc(v) + '"]'; });
    return sel;
  }
  function learnSel(el) {
    try {
      var parts = [], cur = el;
      for (var d = 0; d < 5 && cur && cur.nodeType === 1 && cur !== document.body; d++, cur = cur.parentElement) {
        parts.unshift(oneSel(cur));
        var sel = parts.join(' > ');
        var hit = document.querySelectorAll(sel);
        if (hit.length === 1 && hit[0] === el) return sel;
      }
      var all = document.querySelectorAll(parts.join(' > '));   // chưa duy nhất: lấy vị trí của nó trong số các phần tử khớp
      for (var i = 0; i < all.length; i++) if (all[i] === el) return parts.join(' > ') + '|' + i;
    } catch (e) { /* bỏ qua */ }
    return '';
  }
  function learnedAvatar() {
    try {
      var raw = GM_getValue(AKEY, ''); if (!raw) return null;
      var bar = raw.lastIndexOf('|'), idx = 0, sel = raw;
      if (bar > 0 && /^\d+$/.test(raw.slice(bar + 1))) { idx = +raw.slice(bar + 1); sel = raw.slice(0, bar); }
      var el = document.querySelectorAll(sel)[idx];
      return el && visible(el) ? el : null;
    } catch (e) { return null; }
  }
  var acAt = 0, acN = 0;
  function avatarCount() { var n = Date.now(); if (n - acAt > 250) { acN = avatarCandidates().length; acAt = n; } return acN; }   // đếm ảnh đại diện, nhớ 0,4 giây (quét nặng, không làm mỗi nhịp)
  function describe(el) { var r = el.getBoundingClientRect(), c = el.className && el.className.baseVal !== undefined ? el.className.baseVal : (el.className || ''); return el.tagName.toLowerCase() + (c ? '.' + String(c).trim().split(/\s+/)[0].slice(0, 18) : '') + ' ' + Math.round(r.width) + 'x' + Math.round(r.height); }
  // Chẩn đoán khi không đăng xuất được: liệt kê chữ ngắn đang hiện ở nửa phải trang (để biết menu có mở không và chữ trong menu là gì).
  function menuDump() {
    var seen = [], els = document.querySelectorAll('button,a,li,span,p,div,[role=menuitem]');
    for (var i = 0; i < els.length && seen.length < 16; i++) {
      var el = els[i], r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0 && r.left > window.innerWidth * 0.4 && r.top < 700)) continue;
      var t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!t || t.length > 24 || el.children.length > 0 && el.querySelector('div,li,button,a')) continue;
      if (seen.indexOf(t) < 0) seen.push(t);
    }
    return seen.join(' | ');
  }
  function hover(el) {   // một số menu mở khi rê chuột chứ không phải khi bấm
    var r = el.getBoundingClientRect(), o = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'pointermove', 'mousemove'].forEach(function (n) { try { el.dispatchEvent(new MouseEvent(n, o)); } catch (e) { /* bỏ qua */ } });
  }
  // Có đang đăng nhập không? Không dựa riêng vào số credit (nếu không đọc được số thì trước đây script tưởng chưa đăng nhập và đứng chờ ở "đang tìm nút đăng nhập").
  var LOGIN_RE = /^((sign\s*up|log\s*in)\s*\/?\s*)?(log|sign)\s*in$|^get\s*started$/;
  function looksLoggedIn() {
    if (exactAvatar()) return true;   // nút ảnh đại diện của Tripo chỉ có khi đã đăng nhập
    if (readCredit() !== null) return true;
    if (readGreetName() !== null && !findText(LOGIN_RE)) return true;   // lời chào chỉ tính khi không có nút đăng nhập (trang chưa đăng nhập cũng có thể có tiêu đề kiểu "Welcome!")
    return Date.now() - started > 1200 && !findText(LOGIN_RE) && avatarCount() > 0;   // không có nút đăng nhập mà có ảnh đại diện ở góc phải trên
  }
  // Trang Tripo hay đang lăn (khôi phục vị trí cuộn, tải thêm ảnh thư viện): thanh đầu trang và menu tài khoản bị dịch chuyển/đóng giữa chừng nếu bấm lúc đang lăn.
  // Nên: kéo trang về đầu một lần, rồi chỉ bấm khi trang đã yên (không lăn) ít nhất 0,6 giây.
  var scrollAt = Date.now(), scrolledTop = false, settleT0 = 0;
  try { window.addEventListener('scroll', function () { scrollAt = Date.now(); }, { passive: true, capture: true }); } catch (e) { /* bỏ qua */ }
  function pageSettling() {   // true = trang đang lăn, chưa nên bấm
    if (!scrolledTop) { scrolledTop = true; if ((window.scrollY || document.documentElement.scrollTop || 0) > 4) { try { window.scrollTo(0, 0); } catch (e) { /* bỏ qua */ } scrollAt = Date.now(); trailPush('trang đang lăn xuống, kéo về đầu'); } }
    if (!settleT0) settleT0 = Date.now();
    return Date.now() - scrollAt < 600 && Date.now() - settleT0 < 8000;   // lăn mãi không yên thì thôi, cứ làm tiếp
  }
  function logoutStep() {   // trả về 'doing' | 'gone' (đã đăng xuất) | 'fail'
    var now = Date.now();
    if (!lo.clickedAt && pageSettling()) { lo.openAt = now; if (lo.on) lo.t0 += 100; return 'doing'; }   // đang lăn: chờ yên rồi mới mở menu (không tính vào 20 giây)
    if (blockerOpen()) { lo.openAt = now; return 'doing'; }   // hộp gói đang che: đóng xong mới tiếp tục (không tính vào 20 giây của đăng xuất)
    if (!lo.on) { lo.on = true; lo.t0 = now; lo.startUrl = pageUrl(); }
    if (!looksLoggedIn() && !findText(LOGOUT_RE)) { return 'gone'; }
    if (lo.clickedAt && now - lo.clickedAt > 1500 && now - lo.t0 < 20000 && reloadOnce('logout')) { say('đã bấm đăng xuất, tải lại trang cho chắc…'); return 'doing'; }   // Tripo hay chưa cập nhật giao diện sau đăng xuất: tải lại 1 lần để có trạng thái thật, rồi đăng nhập tiếp
    if (now - lo.t0 > 20000) return 'fail';
    if (!lo.clickedAt && pageUrl() !== lo.startUrl) {   // (chỉ khi CHƯA bấm Logout: sau đó Tripo tự đổi URL là việc của đăng xuất) lỡ bấm trúng thứ chuyển sang trang khác (ví dụ trang Creator Growth): quay lại đúng 1 lần mỗi 2 giây, không bấm gì thêm
      if (now - lo.backAt > 2000) { lo.backAt = now; lo.openAt = now; say('lỡ vào trang khác, quay lại…'); try { history.back(); } catch (e) { /* bỏ qua */ } }
      return 'doing';
    }
    if (lo.clickedAt && now - lo.clickedAt > 200) {   // vừa bấm đăng xuất: nếu hiện hộp xác nhận thì bấm
      var cf = findConfirm();
      if (cf && clickLimited('logoutok', cf)) { say('xác nhận đăng xuất…'); lo.clickedAt = now; return 'doing'; }
    }
    var item = exactLogoutItem() || findText(LOGOUT_RE);
    if (item) {
      if (lo.clickedAt && now - lo.clickedAt < 4000) return 'doing';   // vừa bấm Logout: chờ trang đổi/tải lại, không bấm lại ngay
      if (lo.hoverCand && lo.sel === undefined) { lo.sel = learnSel(lo.hoverCand); }   // tính TRƯỚC khi bấm (bấm xong Tripo dựng lại thanh đầu trang, nút cũ không còn trong trang)
      if (clickLimited('logout', item)) { say('bấm "đăng xuất"…'); lo.clickedAt = now; keepCred(); if (lo.sel) { try { GM_setValue(AKEY, lo.sel); trailPush('đã nhớ nút ảnh đại diện: ' + lo.sel.slice(0, 50)); } catch (e) { /* bỏ qua */ } } }
      return 'doing';
    }
    if (lo.clickedAt) return 'doing';   // đã bấm đăng xuất, chờ trang đổi
    if (lo.hoverCand && !lo.hoverClicked && now - lo.hoverAt > 150) {   // rê chuột chưa mở menu: bấm
      lo.hoverClicked = true; lo.openAt = now; say('bấm ảnh đại diện (' + describe(lo.hoverCand) + ')…');
      if (lo.hoverCand.getAttribute('aria-expanded') !== 'true') click(lo.hoverCand);   // menu đã mở (do rê chuột) thì không bấm nữa, kẻo đóng lại
      return 'doing';
    }
    if (now - lo.openAt > 700) {   // chưa thấy mục đăng xuất: thử ảnh đại diện kế tiếp (mỗi ảnh chỉ thử 1 lần: rê chuột, 0,9 giây sau bấm; hết lượt thì dừng)
      lo.cands = avatarCandidates().filter(function (e) { return lo.tried.indexOf(e) < 0; });
      var le = learnedAvatar(); if (le) { le = le.closest('button,a,[role=button]') || le; if (lo.tried.indexOf(le) < 0) { lo.cands = lo.cands.filter(function (e) { return e !== le; }); lo.cands.unshift(le); lo.learned = le; } }   // nút đã học từ lần trước: thử đầu tiên   // tính lại mỗi lượt (thanh đầu trang có thể hiện muộn), bỏ ảnh đã thử
      if (!lo.cands.length) {
        lo.diag = (lo.tried.length ? 'đã thử ' + lo.tried.length + ' ảnh [' + lo.tried.map(describe).join('; ') + ']' : 'không thấy ảnh đại diện nào') + '; chữ thấy: ' + menuDump();
        var exA = exactAvatar();   // nút ảnh đại diện đúng mà menu không mở (bị đóng khi trang lăn...): thử lại tối đa 2 lần nữa trước khi bỏ cuộc
        if (exA && lo.tried.indexOf(exA) >= 0 && (lo.exN || 0) < 2 && now - lo.t0 < 15000) { lo.exN = (lo.exN || 0) + 1; lo.tried = lo.tried.filter(function (e) { return e !== exA; }); lo.openAt = now - 300; trailPush('menu chưa mở, thử lại ảnh đại diện (lần ' + (lo.exN + 1) + ')'); return 'doing'; }
        if (lo.tried.length || now - lo.t0 > 10000) return 'fail';
        lo.openAt = now - 500; return 'doing';
      }
      var c = lo.cands[0]; lo.tried.push(c);
      lo.openAt = now;
      if (c) {
        say('mở menu tài khoản để đăng xuất…');
        try { c.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* bỏ qua */ }   // trang rộng hơn cửa sổ: kéo ngang cho ảnh đại diện lọt vào màn hình
        lo.hoverCand = c; lo.hoverAt = now; lo.hoverClicked = false; hover(c);
      } else say('đang tìm ảnh đại diện để đăng xuất…');
    }
    return 'doing';
  }
  function finish(msg, keepMs) { done = true; cred = null; stopPointer(); try { GM_deleteValue(KEY); GM_deleteValue(GKEY); sessionStorage.removeItem('tripoG'); } catch (e) { /* bỏ qua */ } tabSave(null); try { sessionStorage.removeItem('tripoLoAt'); sessionStorage.removeItem('tripoAfter'); } catch (e) { /* bỏ qua */ } if (msg) say(keepMs >= 20000 ? msg + ' [Nhật ký: ' + trailText() + ']' : msg, keepMs); return true; }

  function pressContinue(pw) {   // chỉ nhận nút Continue nằm cùng khối với ô mật khẩu (tổ tiên gần nhất có chứa nút)
    var b = null;
    for (var n = pw.parentElement, k = 0; n && k < 8 && !b; n = n.parentElement, k++) {
      var cbs = n.querySelectorAll('button.animate-button');   // đúng nút của Tripo (soi F12): <button class="animate-button group ..."><div class="... wrapper-default">Continue</div></button>
      for (var ci = 0; ci < cbs.length && !b; ci++) if (visible(cbs[ci]) && /^continue$/.test(btxt(cbs[ci]))) b = cbs[ci];
      if (!b) b = findText(/^continue$/, n);
    }
    if (!b || disabled(b)) return false;
    click(b); clicks3++; lastClickAt = Date.now(); apiEpoch = lastClickAt + 500;   // câu trả lời API trước lúc bấm đăng nhập có thể là của tài khoản khác: không dùng
    try {   // đánh dấu 'vừa bấm Continue' cho lần tải lại trang tới (Tripo hay tự tải lại sau đăng nhập, hoặc sau đăng xuất làm đứt giữa chừng)
      sessionStorage.setItem('tripoAfter', JSON.stringify({ e: acctEmail, t: Date.now() }));
      var cn = JSON.parse(sessionStorage.getItem('tripoContN') || 'null'); cn = cn && Date.now() - cn.t < 180000 ? cn.n : 0;
      if (clicks3 === 1) sessionStorage.setItem('tripoContN', JSON.stringify({ n: cn + 1, t: Date.now() }));
    } catch (e) { /* bỏ qua */ }
    if (clicks3 === 1) { try { GM_deleteValue(KEY); } catch (e) { /* bỏ qua */ } tabSave(cred, true); }   // bản dùng chung xóa ngay; bản riêng của tab giữ tới khi đăng nhập xong (tự hết hạn sau 5 phút)   // xóa khỏi bộ nhớ tiện ích ngay sau lần bấm đầu, bản trong trang giữ lại để bấm lại nếu cần
    say('đã bấm Continue (lần ' + clicks3 + ')…');
    return true;   // đã bấm; chưa kết thúc, còn theo dõi kết quả
  }

  // Chờ trang Tripo tải xong thật sự (load + thanh đầu trang đã hiện + yên 0,3 giây) rồi mới bấm gì, để khỏi bấm khi giao diện chưa dựng xong.
  // Không đợi 'complete' (Tripo tải hàng chục ảnh thư viện nên 'complete' đến rất muộn): đợi thanh đầu trang dựng xong và yên.
  //  - Có dấu hiệu đã đăng nhập chắc chắn (khối credit/Upgrade) hoặc ô mật khẩu: yên 0,3 giây là chạy.
  //  - Chỉ có nút Log in hoặc ảnh tròn (trang đăng nhập chưa xác định, có thể auth chưa trả lời): yên 0,3 giây nếu trang đã 'complete', không thì 1,5 giây.
  var hdrKind = 0, hdrAt = 0;
  function pageReady() {
    var now = Date.now();
    if (document.readyState === 'loading') { hdrKind = 0; hdrAt = 0; return now - started > 30000; }
    var kind = (findInput('password', /password/i) || exactAvatar() || findUpgrade() || readCredit() !== null) ? 2 : (findText(LOGIN_RE) || avatarCount() > 0) ? 1 : 0;
    if (kind !== hdrKind) { hdrKind = kind; hdrAt = kind ? now : 0; }
    if (!kind) return now - started > 6000;   // không nhận ra dấu hiệu nào (cửa sổ hẹp làm khối credit/ảnh đổi dạng): không đứng chờ mãi, sau 6 giây cứ chạy
    return now - hdrAt > (kind === 2 || document.readyState === 'complete' ? 300 : 1500) || now - started > 30000;
  }
  function step() {
    if (done) return true;
    if (!pageReady()) { say('chờ trang Tripo tải xong…'); return false; }
    if (blockerOpen()) { say('đang đóng hộp quảng cáo gói trước…'); return false; }
    if (resumed) {   // vừa tải lại trang sau khi bấm Continue: nếu đã vào thì xong; chưa vào thì thử đăng nhập lại (tối đa 3 lần Continue)
      if (looksLoggedIn() && !findInput('password', /password/i)) {   // phải thấy 'đã đăng nhập' liên tục 1,5 giây (trang chưa kịp hiện nút Log in cũng có thể trông như đã đăng nhập)
        if (!liAt) liAt = Date.now();
        if (Date.now() - liAt > 600 || readCredit() !== null) { watchCredit(acctEmail); return finish('đã đăng nhập (sau khi tải lại trang).', 6000); }
        return false;
      }
      liAt = 0;
      if (!resumedAt) resumedAt = Date.now();
      if (Date.now() - resumedAt < 3500) { say('đã tải lại trang, chờ Tripo hiện trạng thái đăng nhập…'); return false; }
      var cn2 = 0; try { var cj = JSON.parse(sessionStorage.getItem('tripoContN') || 'null'); cn2 = cj && Date.now() - cj.t < 180000 ? cj.n : 0; } catch (e) { cn2 = 0; }
      if (!cred.p || cn2 >= 3) return finish('đã tải lại trang nhưng Tripo vẫn chưa đăng nhập. Bạn bấm "Lấy tài khoản" lại nhé.', 30000);
      resumed = null; lo.gone = true; say('chưa đăng nhập được, thử đăng nhập lại…');   // rơi xuống luồng đăng nhập bình thường
    }
    if (Date.now() - started > TOTAL) return finish(gClicked ? 'Chưa thấy đăng nhập Google xong sau 2 phút. Bạn đăng nhập ở cửa sổ Google (hoặc bấm lại nút Google) nhé.' : 'Không thấy form đăng nhập sau 2 phút. Bạn đăng nhập tay nhé.', 20000);
    var pw = findInput('password', /password/i), em = findInput('email', /e-?mail/i);
    if (pw && em && pw !== em && !isGoogleAcct(acctEmail)) {   // tài khoản Google: tuyệt đối không điền mật khẩu Google vào form Tripo
      if (!fillAt) { fillAt = Date.now(); say('đang điền email và mật khẩu…'); }
      // điền lại nếu trang xóa mất, nhưng tối đa 3 lần mỗi ô để không giành con trỏ của bạn nếu trang cứ đổi chữ
      if (em.value !== cred.e && typed.e < 3) { typed.e++; setVal(em, cred.e); if (em.value !== cred.e) say('ô email bị trang đổi chữ (' + em.value.length + '/' + cred.e.length + ' ký tự).'); }
      if (pw.value !== cred.p && typed.p < 3) { typed.p++; setVal(pw, cred.p); }
      var okE = em.value === cred.e, okP = pw.value === cred.p;
      if (!okE || !okP) {   // chỉ bấm Continue khi cả hai ô đã đúng chữ; trang cứ đổi chữ sau 3 lần gõ thì dừng, không gửi sai
        if ((!okE && typed.e >= 3) || (!okP && typed.p >= 3))
          return finish('Tripo không nhận đủ email hoặc mật khẩu (email ' + em.value.length + '/' + cred.e.length + ' ký tự). Bạn nhập tay nhé.', 30000);
        return false;
      }
      var now = Date.now();
      if (!settledAt) settledAt = now;
      if (clicks3 > 0) {   // đã bấm Continue: chờ Tripo xử lý; chỉ bấm lại khi Tripo báo lỗi định dạng email (do bấm quá sớm)
        if (now - lastClickAt < RETRY_MS) return false;
        var emailErr = (document.body.innerText || '').toLowerCase().indexOf('valid email') >= 0;
        if (emailErr && clicks3 < MAX_CLICKS) { pressContinue(pw); return false; }
        if (now - lastClickAt > 4000) {
          try { sessionStorage.setItem('tripoAfter', JSON.stringify({ e: acctEmail, t: Date.now() })); } catch (e) { /* bỏ qua */ }
          say('đã bấm Continue, trang chưa cập nhật: tải lại trang…');
          if (reloadOnce('login')) return false;
        }
        if (now - lastClickAt > 10000) return finish('đã bấm Continue nhưng form vẫn còn. Nếu chưa đăng nhập được, bạn bấm lại Continue nhé.', 30000);
        return false;
      }
      if (now - settledAt < SETTLE_MS) return false;   // chờ form kịp ghi nhận chữ vừa gõ rồi mới bấm
      if (!pressContinue(pw) && now - fillAt > FILL_WAIT) return finish('đã điền xong nhưng chưa bấm được Continue (có thể đang chờ ô xác minh). Bạn tự bấm Continue nhé.', 30000);   // để form đã điền, bạn tự bấm
      return false;
    }
    if (clicks3 > 0) { watchCredit(acctEmail); return finish('đã đăng nhập (form đã đóng).', 6000); }
    // Tripo đang đăng nhập sẵn:
    //  - đúng tài khoản cần (lời chào "Hi, <tên trước @>!" hoặc tên đã nhớ trỏ về email này): đọc credit, không đăng nhập lại;
    //  - tài khoản khác (hoặc không xác nhận được): ĐĂNG XUẤT rồi đăng nhập lại bằng tài khoản của nhóm. Đăng nhập lại luôn đúng ý muốn nên
    //    không xác nhận được cũng không sao. Để không lặp vô hạn, mỗi email chỉ tự đăng xuất 1 lần trong 3 phút.
    var sr0 = sessionStep();
    if (sr0 === 'wait') return false;
    if (sr0 === 'done') { watchCredit(acctEmail); return finish('đã đăng nhập bằng phiên chung của nhóm.', 6000); }
    if (lo.on) {
      var rs = logoutStep();
      if (rs === 'fail') { try { console.log('[Team Tools] chẩn đoán đăng xuất: ' + lo.diag); } catch (e) { /* bỏ qua */ } return finish('không tự đăng xuất được (script chưa tìm thấy nút đăng xuất của Tripo). Bạn đăng xuất Tripo bằng tay rồi bấm "Mở Tripo Studio" lại nhé. Chẩn đoán: ' + lo.diag, 60000); }
      if (rs === 'gone') { apiEpoch = Date.now() + 500; lo.on = false; lo.gone = true; say('đã đăng xuất, đăng nhập tài khoản ' + acctEmail + '…'); }
      else return false;
    }
    if (gClicked && isGoogleAcct(acctEmail)) {   // đã bấm nút Google: chờ cửa sổ Google đăng nhập xong rồi Tripo hiện đã đăng nhập
      if (!googleButton() && looksLoggedIn()) {
        if (!liAt) liAt = Date.now();
        if (Date.now() - liAt > 1500 || readCredit() !== null) { try { GM_deleteValue(GKEY); sessionStorage.removeItem('tripoG'); } catch (e) { /* bỏ qua */ } uploadSession(); watchCredit(acctEmail); return finish('đã đăng nhập bằng Google.', 6000); }
        return false;
      }
      liAt = 0;
      if (googleButton() && Date.now() - gClicked > 4000) pointAt(googleButton(), 'Chưa thấy cửa sổ Google? BẤM VÀO ĐÂY');   // Firefox chặn cửa sổ tự mở: nhờ người dùng bấm tay
      if (!googleButton()) { var gf0 = document.querySelector('iframe[src*="accounts.google.com/gsi/button"]'); try { if (gf0) gf0.style.outline = '3px solid #7c5cff'; } catch (e) { /* bỏ qua */ } pointAt(gf0 || ptr.el, 'BẤM VÀO ĐÂY để đăng nhập Google'); say('Bạn bấm tay vào nút "Sign in with Google" (đang có mũi tên chỉ). Script sẽ tự điền email, mật khẩu ở cửa sổ Google.'); return false; }   // Chrome: nút nằm trong khung của Google, không có lớp phủ để script bấm hộ
      say('đang chờ cửa sổ đăng nhập Google… Nếu Firefox báo chặn cửa sổ bật lên: bấm "Tùy chỉnh" → "Cho phép cửa sổ bật lên cho studio.tripo3d.ai" (làm 1 lần), rồi bấm nút Google viền tím.');
      return false;
    }
    if (!lo.gone && Date.now() - lastGreet > 500) {
      lastGreet = Date.now();
      var low = (document.body && document.body.textContent || '').toLowerCase(), gname = readGreetName(), mapped = gname && nameMap()[gname];
      if (low.indexOf('hi, ' + acctEmail.split('@')[0].toLowerCase() + '!') >= 0 || (gname && gname === acctEmail.split('@')[0].toLowerCase()) || mapped === acctEmail) { uploadSession(); watchCredit(acctEmail); return finish('đã đăng nhập sẵn tài khoản này.', 6000); }
      if (looksLoggedIn()) {
        // Chống lặp vô hạn: tính theo TỪNG TAB Tripo (sessionStorage), không dùng bộ nhớ chung nữa. Bản cũ nhớ chung 3 phút nên lần bấm Đăng nhập
        // thứ hai (dù lần đầu chưa đăng xuất được) bị chặn oan. Mỗi tab mới được thử đăng xuất tối đa 2 lần (reload sau đăng xuất vẫn báo đăng nhập sẵn thì dừng).
        var prev = null; try { prev = JSON.parse(sessionStorage.getItem(LKEY) || 'null'); } catch (e) { prev = null; }
        var cnt = prev && prev.e === acctEmail && Date.now() - prev.t < 3 * 60 * 1000 ? prev.n : 0;
        if (cnt >= 2) return finish('đã thử đăng xuất 2 lần mà Tripo vẫn báo đăng nhập sẵn, nên script dừng để khỏi lặp. Bạn đăng xuất Tripo bằng tay (ảnh đại diện góc phải trên → Logout) rồi bấm Đăng nhập lại nhé.', 30000);
        try { sessionStorage.setItem(LKEY, JSON.stringify({ e: acctEmail, t: Date.now(), n: cnt + 1 })); } catch (e) { /* bỏ qua */ }
        say('đang đăng nhập tài khoản khác' + (gname ? ' (' + gname + ')' : '') + ', đăng xuất để vào ' + acctEmail + '…');
        if (HAS_COOKIE && (cnt === 0 || lo.ckBusy)) {   // Tampermonkey: chỉ xóa cookie tại máy. KHÔNG bấm Logout của Tripo vì nó hủy phiên ở máy chủ, mà phiên của tài khoản Google đang dùng chung cho cả nhóm
          if (!lo.ckBusy) { lo.ckBusy = 1; trailPush('đăng xuất: xóa cookie phiên'); ckList(function (l) { ckClear(l, function () { keepCred(); try { location.reload(); } catch (e) { /* bỏ qua */ } }); }); }
          return false;
        }
        logoutStep();
        return false;
      }
    }
    if (isGoogleAcct(acctEmail) && cred.p) {   // tài khoản đăng nhập bằng Google: bấm nút "Sign in with Google" thay vì form email/mật khẩu
      var gf = document.querySelector('iframe[src*="accounts.google.com/gsi/button"]');
      if (!googleButton() && gf && visible(gf) && !lo.gfAt) lo.gfAt = Date.now();   // Firefox có thêm lớp phủ ngay sau khung: chờ 2 giây cho nó hiện rồi mới coi là kiểu Chrome
      if (!googleButton() && gf && visible(gf) && Date.now() - lo.gfAt > 2000) {   // Chrome: chỉ có khung nút của Google (không có lớp phủ). Script không bấm được trong khung của Google: viền tím nút, "lên cò" cho cửa sổ Google, nhờ người dùng bấm
        gClicked = Date.now();
        try { GM_setValue(GKEY, JSON.stringify({ e: cred.e, p: cred.p, t: gClicked })); sessionStorage.setItem('tripoG', JSON.stringify({ e: acctEmail, t: gClicked })); } catch (e) { /* bỏ qua */ }
        try { gf.style.outline = '3px solid #7c5cff'; } catch (e) { /* bỏ qua */ }
        trailPush('nút Google trong khung: chờ người dùng bấm');
        pointAt(gf, 'BẤM VÀO ĐÂY để đăng nhập Google');
        say('Bạn bấm tay vào nút "Sign in with Google" (đang có mũi tên chỉ). Script sẽ tự điền email, mật khẩu ở cửa sổ Google.');
        return false;
      }
      var gb = googleButton();
      if (gb) {
        gClicked = Date.now();
        try { GM_setValue(GKEY, JSON.stringify({ e: cred.e, p: cred.p, t: gClicked })); sessionStorage.setItem('tripoG', JSON.stringify({ e: acctEmail, t: gClicked })); } catch (e) { /* bỏ qua */ }
        try { gb.style.outline = '3px solid #7c5cff'; } catch (e) { /* bỏ qua */ }
        trailPush('bấm Sign in with Google'); click(gb);
        say('đã bấm "Sign in with Google". Nếu chưa thấy cửa sổ Google hiện ra (trình duyệt chặn cửa sổ tự mở), bạn bấm tay vào nút đó (đang viền tím) rồi script tự điền tiếp.');
        return false;
      }
    }
    var up = isGoogleAcct(acctEmail) ? null : (exactUsePassword() || findText(/^use password$/));
    if (up) { if (clickLimited('use', up)) say('bấm "Use Password"…'); return false; }
    if (isGoogleAcct(acctEmail)) {   // tài khoản Google: modal đã mở (đang tải nút Google) thì chỉ chờ; chỉ bấm "Log in" 1 lần mỗi 8 giây. Bấm lại nhiều lần làm Tripo dựng lại nút Google, nút nháy chữ Anh/Việt liên tục.
      if (document.querySelector('iframe[src*="accounts.google.com/gsi/button"]') || findText(/^continue with email$/)) { say('đã mở khung đăng nhập, chờ nút Google…'); return false; }
      if (lastClick.login && Date.now() - lastClick.login < 8000) return false;
    }
    if (!findInput('email', /e-?mail/i)) {   // chưa có form nào mới bấm nút đăng nhập ở đầu trang
      var lg = exactLoginButton() || findText(LOGIN_RE);
      if (lg) { if (clickLimited('login', lg)) say('bấm nút đăng nhập…'); }
      else {
        if (!lo.seekAt) lo.seekAt = Date.now();
        if (lo.gone && Date.now() - lo.seekAt > 10000) { try { console.log('[Team Tools] không thấy nút đăng nhập sau khi đăng xuất; chữ thấy: ' + menuDump()); } catch (e) { /* bỏ qua */ } return finish('đã đăng xuất nhưng không thấy nút đăng nhập của Tripo. Bạn bấm Log in bằng tay. Chữ script thấy: ' + menuDump(), 60000); }
        say('đang tìm nút đăng nhập…');
      }
    }
    return false;
  }

  if (passive) {   // chờ lời chào hiện ra, tra tên đã nhớ; có thì theo dõi credit, không thì thôi (tối đa 60 giây)
    var pt0 = Date.now(), piv = setInterval(function () {
      if (Date.now() - pt0 > 60000) { clearInterval(piv); return; }
      var n = readGreetName(), em = n && nameMap()[n];
      if (!em) return;
      clearInterval(piv); watchCredit(em);
    }, 700);
    return;
  }
  say('nhận được thông tin đăng nhập, đang tìm nút đăng nhập…');
  // Chạy lại ngay khi trang thay đổi (không đợi nhịp kiểm tra); nhịp 0,1 giây chỉ là dự phòng cho thay đổi không sinh sự kiện DOM.
  var queued = false, timer = null, obs = null;
  function stop() { if (timer) clearInterval(timer); if (obs) obs.disconnect(); }
  function tick() { queued = false; if (!done && step()) stop(); }
  function schedule() { if (!queued && !done) { queued = true; setTimeout(tick, 30); } }   // gộp nhiều thay đổi liên tiếp, tối đa ~30 lần/giây
  timer = setInterval(tick, POLL_MS);
  try {
    obs = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) { if (badge && badge.contains(muts[i].target)) continue; schedule(); return; }   // bỏ qua thay đổi do chính ô báo gây ra
    });
    obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'disabled', 'hidden', 'aria-disabled'] });
  } catch (e) { /* chỉ dùng nhịp dự phòng */ }
  schedule();
  }
})();
