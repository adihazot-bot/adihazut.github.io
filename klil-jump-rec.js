// 24.12 (יורם: "קופץ... כל ספרה שאני מקליד"): רישום זמני, רק למנהל, בחלון הזמנת הרכש.
// בכל הקלדה, שינוי, כניסה ויציאה משדה וגלילה, מודד 30 פריימים אחרי: מיקום החלון, גלילת החלון, גלילת הדף,
// השדה שבו הסמן ופס השמירה. כל תזוזה מעל חצי פיקסל נרשמת עם מה שגרם לה. לא משנה שום התנהגות. להסרה אחרי שנמצא את הסיבה.
(function () {
    'use strict';
    var log = [], panel = null, watching = 0;
    function isAdmin() { try { return typeof isAdminAuthenticated !== 'undefined' && !!isAdminAuthenticated; } catch (e) { return false; } }
    function dlg() { return document.getElementById('klilPurDlg'); }
    function name(el) {
        if (!el || !el.tagName) return '?';
        var s = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
        var oc = el.getAttribute && el.getAttribute('onchange');
        if (oc) { var m = oc.match(/'(\w+)'/); if (m) s += '[' + m[1] + ']'; }
        return s;
    }
    function snap() {
        var d = dlg(); if (!d) return null;
        var box = d.querySelector('.box'), bar = d.querySelector('.po-save-bar'), ae = document.activeElement;
        var r = function (el) { if (!el) return null; var b = el.getBoundingClientRect(); return { t: b.top, h: b.height }; };
        return { box: r(box), boxScroll: box ? box.scrollTop : 0, page: window.scrollY, field: ae && box && box.contains(ae) ? r(ae) : null, bar: r(bar), fieldName: name(ae) };
    }
    function diff(a, b) {
        var out = [];
        var num = function (k, x, y) { if (x != null && y != null && Math.abs(x - y) > 0.5) out.push(k + ' ' + (y - x > 0 ? '+' : '') + (y - x).toFixed(1)); };
        num('חלון', a.box && a.box.t, b.box && b.box.t); num('גובה חלון', a.box && a.box.h, b.box && b.box.h);
        num('גלילת חלון', a.boxScroll, b.boxScroll); num('גלילת דף', a.page, b.page);
        if (a.fieldName === b.fieldName) num('שדה', a.field && a.field.t, b.field && b.field.t);
        num('פס שמירה', a.bar && a.bar.t, b.bar && b.bar.t);
        return out;
    }
    function add(line) {
        log.push(new Date().toTimeString().slice(0, 8) + ' ' + line);
        if (log.length > 40) log.shift();
        show();
    }
    function watch(ev) {
        if (!isAdmin()) return;
        var d = dlg(); if (!d || !d.contains(ev.target === window ? d : ev.target)) return;
        var why = ev.type + (ev.key ? ' ' + (ev.key.length === 1 ? 'מקש' : ev.key) : '') + ' ← ' + name(ev.target);
        var prev = snap(), n = 0, id = ++watching;
        var tick = function () {
            if (id !== watching && n > 3) return;
            var cur = snap(); if (!cur || !prev) return;
            var ch = diff(prev, cur);
            if (ch.length) add('פריים ' + n + ' אחרי ' + why + ': ' + ch.join(', '));
            prev = cur;
            if (++n < 30) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    }
    var mo = null;
    function watchDom() {
        var d = dlg();
        if (!d) { if (mo) { mo.disconnect(); mo = null; } return; }
        if (mo || !window.MutationObserver) return;
        mo = new MutationObserver(function (list) {
            if (!isAdmin()) return;
            var seen = {};
            list.forEach(function (m) { var k = m.type + ' ' + name(m.target) + (m.attributeName ? ' @' + m.attributeName : ''); seen[k] = (seen[k] || 0) + 1; });
            add('שינוי בחלון: ' + Object.keys(seen).slice(0, 4).map(function (k) { return k + (seen[k] > 1 ? ' ×' + seen[k] : ''); }).join(' | '));
        });
        mo.observe(d, { childList: true, subtree: true, attributes: true, characterData: true });
    }
    function show() {
        if (!isAdmin() || !log.length) return;
        if (!panel || !panel.isConnected) {
            panel = document.createElement('div'); panel.id = 'klilJumpRec';
            panel.style.cssText = 'position:fixed;top:8px;left:8px;z-index:1000030;background:#fff;border:2px solid #b45309;border-radius:8px;padding:6px 8px;font:11px Arial,sans-serif;direction:rtl;width:380px;max-height:260px;overflow:auto;box-shadow:0 6px 20px rgba(0,0,0,.25)';
            document.body.appendChild(panel);
        }
        panel.innerHTML = '<div style="display:flex;justify-content:space-between;gap:6px"><b style="color:#b45309">רישום קפיצות (זמני)</b><span>' +
            '<button type="button" id="klilJumpCopy" style="font-size:11px">העתק</button> <button type="button" id="klilJumpX" style="border:0;background:none;cursor:pointer">✕</button></span></div>' +
            log.slice().reverse().map(function (l) { return '<div style="border-top:1px solid #eee;padding:2px 0">' + l.replace(/[<>&]/g, '') + '</div>'; }).join('');
        panel.querySelector('#klilJumpX').onclick = function () { panel.remove(); panel = null; log = []; };
        panel.querySelector('#klilJumpCopy').onclick = function () { try { navigator.clipboard.writeText(log.join('\n')); } catch (e) {} };
    }
    ['keydown', 'input', 'change', 'focusin', 'focusout'].forEach(function (t) { document.addEventListener(t, watch, true); });
    document.addEventListener('scroll', function (ev) {
        var d = dlg(); if (!isAdmin() || !d) return;
        var t = ev.target === document ? 'הדף' : name(ev.target);
        if (t === 'הדף' || d.contains(ev.target)) add('גלילה: ' + t + ' → ' + Math.round(ev.target === document ? window.scrollY : ev.target.scrollTop));
    }, true);
    setInterval(watchDom, 500);
})();
