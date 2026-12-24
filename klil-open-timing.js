// 24.12 (יורם: "לוקח לזה הרבה זמן להיפתח"): מדידה זמנית, רק למנהל.
// כשנפתח חלון הניהול (למשל רכש > הזמנות רכש פתוחות) מופיעה בפינה טבלה קטנה: כמה זמן הדף היה תפוס בכל שלב,
// וכמה זמן עד שהשלב סיים לטעון מהשרת. לא משנה שום התנהגות. להסרה אחרי שנדע מה איטי.
(function () {
    'use strict';
    var STEPS = ['ensureCatalogAndAdminUIReady', 'loadAdminUsersData', 'loadAdminAuditLogData', 'loadChatMessagesData', 'loadCustomersData',
        'loadOrdersRepositoryData', 'applySavedProfileEdits', 'updatePendingCustomersBadges', 'updatePendingAdminsBadges', 'renderGlobalAdminAuditLogDock', 'switchMgrTab'];
    var run = null, longMs = 0, longN = 0;
    function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
    function isAdmin() { try { return typeof isAdminAuthenticated !== 'undefined' && !!isAdminAuthenticated; } catch (e) { return false; } }
    function rec(name, sync, done) {
        if (!run) return;
        var r = run.steps[name] || (run.steps[name] = { n: 0, sync: 0, done: 0 });
        if (sync != null) { r.n++; r.sync += sync; }
        if (done != null) r.done = Math.max(r.done, done);
    }
    function wrap(name) {
        var f = window[name];
        if (typeof f !== 'function' || f.__kTime) return;
        var w = function () {
            if (!run) return f.apply(this, arguments);
            var t = now(), out = f.apply(this, arguments), t0 = run.t0;
            rec(name, now() - t, null);
            if (out && typeof out.then === 'function') out.then(function () { if (run && run.t0 === t0) rec(name, null, now() - t0); }, function () {});
            return out;
        };
        w.__kTime = true;
        try { window[name] = w; } catch (e) {}
    }
    function show() {
        if (!run || !isAdmin()) return;
        var r = run, el = document.getElementById('klilOpenTiming');
        if (!el) {
            el = document.createElement('div'); el.id = 'klilOpenTiming';
            el.style.cssText = 'position:fixed;bottom:10px;left:10px;z-index:1000020;background:#fff;border:2px solid #002060;border-radius:8px;padding:8px 10px;font:12px Arial,sans-serif;direction:rtl;max-width:360px;box-shadow:0 6px 20px rgba(0,0,0,.25)';
            document.body.appendChild(el);
        }
        var rows = Object.keys(r.steps).map(function (k) { return { k: k, s: r.steps[k] }; }).sort(function (a, b) { return b.s.sync - a.s.sync; });
        var f = function (ms) { return (ms / 1000).toFixed(2); };
        el.innerHTML = '<div style="display:flex;justify-content:space-between;gap:8px"><b style="color:#002060">מדידת פתיחה (זמני)</b><button type="button" style="border:0;background:none;cursor:pointer;font-size:14px" onclick="this.closest(\'#klilOpenTiming\').remove()">✕</button></div>' +
            '<div>סה״כ עד שהדף שקט: <b>' + f(r.end - r.t0) + '</b> ש׳ · הדף תפוס: <b>' + f(r.busy) + '</b> ש׳ (' + r.longN + ' עיכובים)</div>' +
            '<div>פתיחת החלון עצמה: <b>' + f(r.openSync) + '</b> ש׳</div>' +
            '<table style="border-collapse:collapse;margin-top:4px;width:100%"><tr><th style="text-align:right">שלב</th><th>תפוס</th><th>עד סוף טעינה</th></tr>' +
            rows.map(function (x) { return '<tr><td>' + x.k + (x.s.n > 1 ? ' ×' + x.s.n : '') + '</td><td style="text-align:center">' + f(x.s.sync) + '</td><td style="text-align:center">' + (x.s.done ? f(x.s.done) : '—') + '</td></tr>'; }).join('') + '</table>';
    }
    function finish(quietMs) {
        if (!run) return;
        run.end = now() - (quietMs || 0); // בלי השקט שבסוף
        run.busy = longMs - run.long0; run.longN = longN - run.longN0;
        show(); run = null;
    }
    function startRun() {
        if (!isAdmin()) return false;
        run = { t0: now(), steps: {}, long0: longMs, longN0: longN, openSync: 0 };
        var last = now(), quiet = 0;
        var tick = function () { // נגמר כשהדף שקט שנייה וחצי, או אחרי 20 שניות
            if (!run) return;
            var t = now(); if (t - last > 120) quiet = 0; else quiet += t - last; last = t;
            if (quiet > 1500) finish(quiet); else if (t - run.t0 > 20000) finish(0); else setTimeout(tick, 50);
        };
        setTimeout(tick, 50);
        return true;
    }
    function setup() {
        STEPS.forEach(wrap);
        var op = window.openProfileManager;
        if (typeof op === 'function' && !op.__kTime) {
            var w = function () {
                var on = !run && startRun(), t = now(), out = op.apply(this, arguments);
                if (on && run) run.openSync = now() - t;
                return out;
            };
            w.__kTime = true; window.openProfileManager = w;
        }
        try {
            if (window.PerformanceObserver && PerformanceObserver.supportedEntryTypes && PerformanceObserver.supportedEntryTypes.indexOf('longtask') >= 0)
                new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { longMs += e.duration; longN++; }); }).observe({ entryTypes: ['longtask'] });
        } catch (e) {}
    }
    if (document.readyState === 'complete') setTimeout(setup, 0); else window.addEventListener('load', function () { setTimeout(setup, 0); });
})();
