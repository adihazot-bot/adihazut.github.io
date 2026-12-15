// =========================================================================
// klil-blackbox.js — "קופסה שחורה" לאיתור תקיעה של הדף (15.12.2026).
// רושם בזיכרון הדפדפן (localStorage) את הפעולה האחרונה שהתחילה ולא הסתיימה:
// טיימרים, משגיחי שינויים בדף, לחיצות ותשובות מהשרת.
// אם הדף נתקע ונסגר באמצע פעולה, בכניסה הבאה של מנהל מופיעה הודעה אדומה
// עם שם הפעולה, כדי שאפשר יהיה לתקן בדיוק. לא שולח שום דבר החוצה.
// =========================================================================
(function (window) {
    'use strict';
    if (window.__klilBB) return;
    var KEY = 'klil_blackbox_v1';
    var ls = null;
    try { ls = window.localStorage; ls.setItem('__klil_bb_t', '1'); ls.removeItem('__klil_bb_t'); } catch (e) { ls = null; }
    if (!ls) return;

    var prev = null, LAST = 'klil_blackbox_last_v1';
    try { prev = JSON.parse(ls.getItem(KEY) || 'null'); } catch (e) { prev = null; }
    // תקיעה שנמצאה נשמרת בצד עד שסוגרים את ההודעה, גם אם מרעננים שוב
    try {
        var hit = prev && (prev.open || (prev.log || []).some(function (x) { return x.e === 'slow' || x.e === 'loop'; }));
        if (hit) ls.setItem(LAST, JSON.stringify(prev)); else prev = JSON.parse(ls.getItem(LAST) || 'null');
    } catch (e) {}
    var log = [], depth = 0, runs = {}, runsAt = Date.now();
    function save(open) {
        try { ls.setItem(KEY, JSON.stringify({ t: Date.now(), open: open || null, log: log.slice(-12) })); } catch (e) {}
    }
    function where() {
        try {
            var s = String(new Error().stack || '').split('\n');
            for (var i = 2; i < s.length; i++) {
                if (s[i].indexOf('klil-blackbox') >= 0) continue;
                var m = s[i].match(/([\w\-.]+\.(?:js|html))(?:\?[^:]*)?:(\d+)/);
                if (m) return m[1] + ':' + m[2];
            }
        } catch (e) {}
        return '';
    }
    function label(kind, fn, at) {
        var n = (fn && fn.name) ? fn.name : '';
        if (!n && fn) { try { n = String(fn).replace(/\s+/g, ' ').slice(0, 50); } catch (e) {} }
        return kind + ' ' + (n || '?') + (at ? ' @' + at : '');
    }
    function enter(lb) {
        var now = Date.now();
        if (now - runsAt > 1000) { runs = {}; runsAt = now; }
        runs[lb] = (runs[lb] || 0) + 1;
        if (runs[lb] === 300) { log.push({ t: now, e: 'loop', l: lb }); }
        if (depth === 0) save(lb);
        depth++;
    }
    function leave(lb, t0) {
        depth = Math.max(0, depth - 1);
        var ms = Date.now() - t0;
        if (ms > 800) log.push({ t: Date.now(), e: 'slow', l: lb, ms: ms });
        if (depth === 0) save(null);
    }
    function wrap(kind, fn, at) {
        if (typeof fn !== 'function') return fn;
        var lb = label(kind, fn, at);
        return function () {
            var t0 = Date.now();
            enter(lb);
            try { return fn.apply(this, arguments); } finally { leave(lb, t0); }
        };
    }

    // טיימרים
    var sI = window.setInterval, sT = window.setTimeout;
    window.setInterval = function (fn, ms) { var a = Array.prototype.slice.call(arguments); a[0] = wrap('interval', fn, where()); return sI.apply(window, a); };
    window.setTimeout = function (fn, ms) { var a = Array.prototype.slice.call(arguments); a[0] = wrap('timeout', fn, where()); return sT.apply(window, a); };
    // משגיחי שינויים בדף
    var MO = window.MutationObserver;
    if (MO) {
        var BBMO = function (cb) { return new MO(wrap('observer', cb, where())); };
        BBMO.prototype = MO.prototype;
        window.MutationObserver = BBMO;
    }
    // לחיצות (כולל onclick שכתוב בתוך הדף)
    function clickName(ev) {
        try {
            var el = ev.target && ev.target.closest ? ev.target.closest('button,a,[onclick],[data-key],li,div') : ev.target;
            var tx = el ? String(el.getAttribute && (el.getAttribute('data-key') || '') || '') : '';
            if (!tx && el) tx = String(el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
            return tx;
        } catch (e) { return ''; }
    }
    var clickT0 = 0, clickLb = '';
    window.addEventListener('click', function (ev) { clickLb = 'click ' + clickName(ev); clickT0 = Date.now(); enter(clickLb); }, true);
    window.addEventListener('click', function () { if (clickLb) { leave(clickLb, clickT0); clickLb = ''; } }, false);
    // תשובות מהשרת: הקוד שרץ מיד אחרי התשובה
    var F = window.fetch;
    if (F) {
        window.fetch = function (u, o) {
            var name = '';
            try { var s = String(u && u.url ? u.url : u); var m = s.match(/\/rpc\/([\w]+)/) || s.match(/\/rest\/v1\/([\w]+)/); name = m ? m[1] : s.slice(0, 40); } catch (e) {}
            return F.apply(window, arguments).then(function (r) { log.push({ t: Date.now(), e: 'reply', l: name }); if (log.length > 40) log = log.slice(-20); save('after reply ' + name); sT(function () { if (depth === 0) save(null); }, 0); return r; });
        };
    }

    window.__klilBB = { read: function () { try { return JSON.parse(ls.getItem(KEY) || 'null'); } catch (e) { return null; } } };

    // הודעה אחרי טעינה, למנהל בלבד, אם בפעם הקודמת הדף נתקע באמצע פעולה
    function isAdmin() {
        try { return !!(window.sessionStorage.getItem('klil_auth_admin_token_v1') || ls.getItem('klil_auth_admin_token_v1')); } catch (e) { return false; }
    }
    function show() {
        if (!prev || !isAdmin()) return;
        var slow = (prev.log || []).filter(function (x) { return x.e === 'slow' || x.e === 'loop'; }).slice(-3);
        if (!prev.open && !slow.length) return;
        var esc = function (s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
        var d = new Date(prev.t), hh = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
        var h = '<div style="font-weight:700;margin-bottom:4px;">🔴 קופסה שחורה (' + hh + ')</div>';
        if (prev.open) h += '<div>הדף נתקע בתוך: <b dir="ltr">' + esc(prev.open) + '</b></div>';
        slow.forEach(function (x) { h += '<div dir="ltr" style="font-size:12px;">' + esc(x.e + ' ' + (x.ms ? x.ms + 'ms ' : '') + x.l) + '</div>'; });
        h += '<button type="button" style="margin-top:6px;padding:4px 12px;border-radius:8px;border:1px solid #fff;background:transparent;color:#fff;cursor:pointer;">סגור</button>';
        var box = document.createElement('div');
        box.id = 'klilBlackBox';
        box.setAttribute('dir', 'rtl');
        box.style.cssText = 'position:fixed;top:12px;left:12px;z-index:2147483000;max-width:440px;background:#b91c1c;color:#fff;padding:12px 14px;border-radius:12px;font:14px Tahoma,Arial,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.3);word-break:break-word;';
        box.innerHTML = h;
        box.querySelector('button').onclick = function () { box.remove(); try { ls.removeItem(LAST); } catch (e) {} };
        document.body.appendChild(box);
    }
    function whenReady() { sT(show, 2500); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', whenReady); else whenReady();
    save(null);
})(window);
