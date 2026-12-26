/* klil-noemoji.js — בלי אימוג'י באסקור (יורם 26.12.2026: "אני חייב להוריד את כל האימוג'י").
   מסנן תצוגה בלבד: מוריד אימוג'י מכל טקסט שמופיע במסך (מנהל ולקוח, כולל צ'אט והודעות ישנות, חלונות והודעות קופצות),
   מחלונות ההדפסה ומקבצי CSV שהאתר מוריד. שום נתון שמור לא משתנה, ומה שנשלח לשרת לא עובר דרכו.
   לא נוגע בשדות קלט (מה שמקלידים), בתסריטים ובעיצוב.
   כפתור שהיה בו רק אימוג'י מקבל מילה. הודעה בצ'אט שהייתה רק אימוג'י מציגה "אימוג'י".
   נשארים: ✕ ✓ ✔ ✖, חצים, ₪, ×, ״, © ® ™.
   להחזרה: למחוק את תגית הסקריפט ב-index.html (וב-prices.html). */
(function () {
    'use strict';
    if (window.KlilNoEmoji) return;

    // אימוג'י: כל סמל ציורי, ואיתו מחברים, בוררי וריאציה, גווני עור, דגלים וסימני מקש
    var PICT = /\p{Extended_Pictographic}/u;
    var KEEP = /[\u2190-\u21FF\u2B05-\u2B07\u27A1\u2714\u2716\u2715\u2713\u00A9\u00AE\u2122]/;
    var RUN = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u200D\uFE0E\uFE0F\u20E3]|[\u{1F3FB}-\u{1F3FF}]|[\u{E0020}-\u{E007F}])+/gu;

    function stripOne(run) {
        // רצף שיש בו רק סמלים שנשארים: משאירים אותו כמו שהוא
        var out = '', chars = Array.from(run);
        for (var i = 0; i < chars.length; i++) {
            var c = chars[i];
            if (KEEP.test(c) && !(chars[i + 1] === '\uFE0F')) { out += c; continue; }
            if (KEEP.test(c) && chars[i + 1] === '\uFE0F') { out += c; i++; continue; }
        }
        return out;
    }
    function has(s) { return !!s && PICT.test(s) && strip(s) !== s; }
    // מוריד אימוג'י ואת הרווח שאחריו (או לפניו בסוף שורה), בלי להשאיר רווח כפול
    function strip(s) {
        if (!s || !PICT.test(s)) return s;
        var r = s.replace(RUN, function (m) { return stripOne(m) || '\u0000'; });
        if (r.indexOf('\u0000') < 0) return r;
        r = r.replace(/\u0000[ \u00A0]?/g, '\u0000').replace(/[ \u00A0]\u0000(?=\s*$)/g, '\u0000').replace(/\u0000/g, '');
        return r;
    }

    // כפתור שהיה בו רק אימוג'י: מילה במקומו, לפי האימוג'י שהיה
    var WORDS = [
        [/🔄|🔃|↻/u, 'רענן'], [/📷|📸/u, 'צלם'], [/📎/u, 'צרף'], [/✏|📝/u, 'ערוך'], [/🗑/u, 'מחק'],
        [/🖨/u, 'הדפס'], [/📊/u, 'אקסל'], [/🔍|🔎/u, 'חפש'], [/❌|❎/u, 'סגור'], [/💾/u, 'שמור'],
        [/➕/u, 'הוסף'], [/➖/u, 'הסר'], [/⭐|🌟/u, 'מועדף'], [/📋/u, 'העתק'], [/📤|📨|✉/u, 'שלח'],
        [/📥/u, 'קבל'], [/🔙/u, 'חזור'], [/🏠/u, 'ראשי'], [/💬/u, "צ'אט"], [/👁/u, 'צפה'], [/🔒/u, 'נעול'],
        [/🔓/u, 'פתוח'], [/⚙/u, 'הגדרות'], [/ℹ/u, 'מידע'], [/❓|❔/u, 'עזרה'], [/📅|🗓/u, 'תאריך'],
        [/📞|☎/u, 'טלפון'], [/🖼/u, 'תמונה'], [/📄|📃|📑/u, 'מסמך'], [/📦/u, 'הזמנות'], [/🛒/u, 'סל'],
        [/↩|↪/u, 'חזור'], [/✅|✔/u, 'אשר'], [/⛔|🚫/u, 'בטל'], [/🔔/u, 'התראות'], [/🔗/u, 'קישור']
    ];
    function wordFor(orig) {
        for (var i = 0; i < WORDS.length; i++) if (WORDS[i][0].test(orig)) return WORDS[i][1];
        return '';
    }
    function isControl(el) {
        if (!el || el.nodeType !== 1) return false;
        var t = el.tagName;
        return t === 'BUTTON' || t === 'A' || t === 'LABEL' || t === 'SUMMARY' || el.getAttribute('role') === 'button' || el.hasAttribute('onclick');
    }
    function isChatText(el) { return !!(el && el.closest && el.closest('.wa-msg-text-body')); }

    var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, SELECT: 0, NOSCRIPT: 1, CODE: 1, PRE: 0 };
    function skipEl(el) {
        for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
            if (SKIP[e.tagName] === 1) return true;
            if (e.isContentEditable) return true;
            if (e.hasAttribute && e.hasAttribute('data-keep-emoji')) return true;
        }
        return false;
    }

    function fixText(node) {
        var v = node.nodeValue;
        if (!v || !PICT.test(v)) return;
        var p = node.parentElement;
        if (!p || skipEl(p)) return;
        var n = strip(v);
        if (n === v) return;
        if (!n.trim()) {
            // הטקסט כולו היה אימוג'י: בכפתור מילה, בהודעת צ'אט "אימוג'י"
            var host = isControl(p) ? p : (p.parentElement && isControl(p.parentElement) && !p.parentElement.textContent.replace(v, '').trim() ? p.parentElement : null);
            if (host && !host.textContent.replace(v, '').trim()) {
                var w = wordFor(v);
                if (w) { n = w; if (!host.title) host.title = w; }
            } else if (isChatText(p) && !p.textContent.replace(v, '').trim()) {
                n = "אימוג'י";
            }
        }
        node.nodeValue = n;
    }
    var ATTRS = ['title', 'placeholder', 'aria-label', 'alt', 'data-label'];
    function fixAttrs(el) {
        if (skipEl(el) && el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA') return;
        for (var i = 0; i < ATTRS.length; i++) {
            var a = el.getAttribute(ATTRS[i]);
            if (a && PICT.test(a)) { var n = strip(a); if (n !== a) el.setAttribute(ATTRS[i], n.trim() || wordFor(a)); }
        }
        // כפתור מסוג input: הכיתוב שלו (לא שדה טקסט, שם מקלידים)
        if (el.tagName === 'INPUT' && /^(button|submit|reset)$/i.test(el.type) && PICT.test(el.value)) el.value = strip(el.value).trim() || wordFor(el.value);
        if (el.tagName === 'OPTION' && PICT.test(el.textContent)) { /* הטקסט של option מטופל כצומת טקסט */ }
    }
    function walk(root) {
        if (!root) return;
        if (root.nodeType === 3) { fixText(root); return; }
        if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
        if (root.nodeType === 1) { if (SKIP[root.tagName] === 1) { fixAttrs(root); return; } fixAttrs(root); }
        var tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, null);
        var n, texts = [], els = [];
        while ((n = tw.nextNode())) { if (n.nodeType === 3) { if (PICT.test(n.nodeValue)) texts.push(n); } else els.push(n); }
        for (var i = 0; i < els.length; i++) fixAttrs(els[i]);
        for (var j = 0; j < texts.length; j++) fixText(texts[j]);
    }
    var busy = false;
    var obs = new MutationObserver(function (list) {
        if (busy) return;
        busy = true;
        try {
            for (var i = 0; i < list.length; i++) {
                var m = list[i];
                if (m.type === 'characterData') fixText(m.target);
                else if (m.type === 'attributes') { if (m.target.nodeType === 1) fixAttrs(m.target); }
                else for (var k = 0; k < m.addedNodes.length; k++) walk(m.addedNodes[k]);
            }
        } catch (e) {}
        busy = false;
    });
    function titleFix() { if (PICT.test(document.title)) document.title = strip(document.title).trim(); }

    // חלונות הדפסה וטפסים שנפתחים בחלון נפרד: הטקסט שנכתב לתוכם עובר את אותו סינון
    function stripHtml(h) { return typeof h === 'string' ? strip(h) : h; }
    try {
        var _open = window.open;
        window.open = function () {
            var w = _open.apply(window, arguments);
            try {
                if (w && w.document && !w.__klilNoEmoji) {
                    w.__klilNoEmoji = true;
                    var d = w.document, wr = d.write, wl = d.writeln;
                    d.write = function () { return wr.apply(d, Array.prototype.map.call(arguments, stripHtml)); };
                    d.writeln = function () { return wl.apply(d, Array.prototype.map.call(arguments, stripHtml)); };
                }
            } catch (e) {}
            return w;
        };
    } catch (e) {}
    // קבצי CSV / טבלה להורדה: בלי אימוג'י. קובץ גיבוי (JSON) ונתונים בינאריים לא נוגעים
    try {
        var _Blob = window.Blob;
        var TEXT_EXPORT = /^(text\/csv|text\/tab-separated-values|application\/vnd\.ms-excel|text\/html)/i;
        var NB = function (parts, opts) {
            if (opts && TEXT_EXPORT.test(opts.type || '') && Array.isArray(parts)) parts = parts.map(stripHtml);
            return new _Blob(parts, opts);
        };
        NB.prototype = _Blob.prototype;
        window.Blob = NB;
    } catch (e) {}

    function start() {
        walk(document.body); titleFix();
        obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat(['value']) });
        var t = document.querySelector('title');
        if (t) new MutationObserver(titleFix).observe(t, { childList: true, characterData: true, subtree: true });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    window.KlilNoEmoji = { strip: strip, has: has, refresh: function () { walk(document.body); } };
})();
