/* klil-logo-all.js — הלוגו של קליל גולן בכל חלון, טופס והדפסה (יורם 17.12: "כל טופס, כל הזמנה, כל דבר צריך להיות הלוגו של קליל").
   1) הדפסות / PDF: כל חלון הדפסה ריק שנפתח (window.open בלי כתובת) מקבל את הלוגו בראש העמוד, אם אין בו לוגו כבר.
   2) חלונות על המסך: כל חלון קופץ (רקע כהה שמכסה את כל המסך) מקבל לוגו קטן בראש החלון, אם אין בו לוגו כבר.
   לא נוגע בנתונים. ביטול: להסיר את שורת הסקריפט מ-index.html. */
(function () {
    'use strict';
    if (window.__klilLogoAll) return;
    window.__klilLogoAll = true;

    function logoUrl() {
        try { return new URL('klil-logo-full.png', document.baseURI).href; } catch (e) { return 'klil-logo-full.png'; }
    }
    var GW_CSS = "color:#EC8F56;font-family:'Arial Black',Heebo,Rubik,'Segoe UI',Tahoma,sans-serif;font-weight:900;line-height:0.78;" +
        "position:relative;z-index:10;white-space:nowrap;display:inline-block;";

    function brandHtml(h) {
        // אותו יחס כמו בטופס ההזמנה: גובה לוגו 62 → "גולן" 18.55px
        var k = h / 62;
        return '<div class="klil-logo-brand" style="display:flex;flex-direction:row;flex-wrap:nowrap;align-items:flex-end;direction:rtl;">' +
            '<span style="' + GW_CSS + 'font-size:' + (18.55 * k).toFixed(2) + 'px;letter-spacing:-0.27px;margin:0 0 ' + (5.93 * k).toFixed(2) + 'px -' + (13.48 * k).toFixed(2) + 'px;padding:' + (2.16 * k).toFixed(2) + 'px ' + (3.23 * k).toFixed(2) + 'px;">גולן</span>' +
            '<img src="' + logoUrl() + '" width="319" height="150" alt="קליל גולן" style="height:' + h + 'px;width:auto;display:block;flex-shrink:0;margin:0;">' +
            '</div>';
    }
    function hasLogoText(html) {
        return /klil-logo|logo-header|logo-print|logo-full|class="brand"|klil-brand|klrv-brand/i.test(html);
    }

    /* ---------- 1) הדפסות ---------- */
    var origOpen = window.open;
    window.open = function (url) {
        var w = origOpen.apply(window, arguments);
        try {
            var blank = (url == null || url === '' || url === 'about:blank');
            if (w && blank && w.document) patchPrintWindow(w);
        } catch (e) {}
        return w;
    };
    function patchPrintWindow(w) {
        var d = w.document, buf = [], origWrite = d.write, origClose = d.close, origOpenDoc = d.open;
        if (d.__klilLogoPatched) return;
        d.__klilLogoPatched = true;
        d.open = function () { buf = []; return origOpenDoc.apply(d, arguments); };
        var flushTimer = null;
        function later() { if (!flushTimer) flushTimer = setTimeout(function () { if (d.write !== origWrite) d.close(); }, 800); }
        d.write = function () { for (var i = 0; i < arguments.length; i++) buf.push(String(arguments[i])); later(); };
        d.writeln = function () { for (var i = 0; i < arguments.length; i++) buf.push(String(arguments[i]) + '\n'); };
        d.close = function () {
            if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
            var html = buf.join('');
            buf = [];
            d.write = origWrite; d.close = origClose; d.open = origOpenDoc;
            try { html = addLogoToPrint(html); } catch (e) {}
            var manual = /onclick="window\.print\(\)"/.test(html);
            try { html = addPrintBar(html); } catch (e) {}
            origWrite.call(d, html);
            var res = origClose.call(d);
            try { afterWrite(w, manual); } catch (e) {}
            return res;
        };
    }
    function addLogoToPrint(html) {
        if (!html || hasLogoText(html)) return html;
        if (/background:\s*#111/i.test(html)) return html; // מציג תמונה מהצ'אט — לא טופס
        if (/מדבקת QR/.test(html)) return html; // מדבקה ישנה בגודל קבוע
        var block = '<div class="klil-logo-print-row" style="display:flex;justify-content:flex-end;margin:0 0 10px;direction:rtl;">' + brandHtml(48) + '</div>';
        var m = html.match(/<body[^>]*>/i);
        if (m) return html.replace(m[0], m[0] + block);
        if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, '</head><body>' + block) ;
        return block + html;
    }

    /* ---------- 1ב) פס הדפסה קבוע בראש כל מסמך (יורם 22.12: בטלפון "אין לי כפתורים בכלל") ---------- */
    function isPhone() {
        try { return window.matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent); } catch (e) { return false; }
    }
    function addPrintBar(html) {
        if (!html || /klil-printbar/.test(html)) return html;
        if (/background:\s*#111/i.test(html)) return html; // תמונה מהצ'אט, לא מסמך
        var head = '<style>.klil-printbar{position:sticky;top:0;z-index:2147483000;background:#002060;padding:10px;display:flex;gap:10px;justify-content:center;direction:rtl;margin:0 0 12px}' +
            '.klil-printbar button{font-size:22px;padding:12px 20px;border-radius:10px;border:0;font-family:Arial,sans-serif;font-weight:bold}' +
            '.klil-printbar .p{background:#c9a227;color:#002060}.klil-printbar .c{background:#fff;color:#002060}' +
            '@media print{.klil-printbar{display:none!important}}</style>';
        if (isPhone() && !/name="viewport"/i.test(html)) head = '<meta name="viewport" content="width=820">' + head;
        var bar = '<div class="klil-printbar noprint"><button type="button" class="p" onclick="window.print()">🖨️ הדפס / שמור PDF</button><button type="button" class="c" onclick="(window.__klilClose || window.close).call(window)">✕ סגור</button></div>';
        if (/<\/head>/i.test(html)) html = html.replace(/<\/head>/i, head + '</head>');
        else html = head + html;
        var m = html.match(/<body[^>]*>/i);
        return m ? html.replace(m[0], m[0] + bar) : bar + html;
    }
    function afterWrite(w, manual) {
        // בטלפון ההדפסה לא מחכה: מסמך שנסגר לבד אחרי print() היה נעלם מתחת לחלון ההדפסה
        if (isPhone()) { try { var oc = w.close; w.__klilClose = function () { oc.call(w); }; w.close = function () {}; } catch (e) {} }
        if (!manual) return; // מסמכים שכבר פותחים הדפסה בעצמם
        var d = w.document, imgs = Array.prototype.slice.call(d.images || []), done = false;
        function go() { if (done) return; done = true; try { w.focus(); } catch (e) {} try { w.print(); } catch (e) {} }
        var left = imgs.filter(function (im) { return !im.complete; });
        if (!left.length) return setTimeout(go, 400);
        var n = left.length;
        left.forEach(function (im) { im.addEventListener('load', tick); im.addEventListener('error', tick); });
        function tick() { if (--n <= 0) setTimeout(go, 300); }
        setTimeout(go, 6000);
    }

    /* ---------- 2) חלונות על המסך ---------- */
    var CAND = 'body > *, [id*="verlay"], [id*="odal"], [class*="verlay"], [class*="odal"], [role="dialog"], dialog';
    function isBackdrop(el) {
        if (!el || el.nodeType !== 1 || el.hasAttribute('data-klil-nologo')) return false;
        var cs = getComputedStyle(el);
        if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
        var r = el.getBoundingClientRect();
        return r.width >= window.innerWidth * 0.9 && r.height >= window.innerHeight * 0.9;
    }
    function hasLogo(el) {
        return !!el.querySelector('.klil-logo-badge, img[src*="logo"], .klil-brand, .klrv-brand, .brand');
    }
    function pickBox(ov) {
        var kids = ov.children;
        for (var i = 0; i < kids.length; i++) {
            var k = kids[i], cs = getComputedStyle(k);
            if (cs.display === 'none' || k.tagName === 'SCRIPT' || k.tagName === 'STYLE') continue;
            var r = k.getBoundingClientRect();
            if (r.width > 120 && r.height > 60) return k;
        }
        return null;
    }
    function decorate(ov) {
        if (ov.id === 'klilCustPortal' || hasLogo(ov)) return;
        var box = pickBox(ov);
        if (!box) return;
        var txt = (box.innerText || '').trim();
        if (txt.length < 3 && box.querySelector('img')) return; // מציג תמונה בלבד
        var target = box, cs = getComputedStyle(box);
        if ((cs.display.indexOf('flex') >= 0 && cs.flexDirection.indexOf('row') === 0 && cs.flexWrap === 'nowrap') || cs.display.indexOf('grid') >= 0) {
            if (box.firstElementChild) target = box.firstElementChild;
        }
        var b = document.createElement('div');
        b.className = 'klil-logo-badge';
        b.setAttribute('aria-hidden', 'true');
        b.style.cssText = 'display:flex;justify-content:flex-end;width:100%;box-sizing:border-box;margin:0;padding:8px 14px 6px;background:#fff;direction:rtl;pointer-events:none;flex:0 0 auto;border-radius:inherit;border-bottom-left-radius:0;border-bottom-right-radius:0;';
        b.innerHTML = brandHtml(34);
        target.insertBefore(b, target.firstChild);
    }
    var timer = null;
    function scan() {
        timer = null;
        try {
            var list = document.querySelectorAll(CAND), seen = [];
            for (var i = 0; i < list.length; i++) {
                var el = list[i];
                if (seen.indexOf(el) >= 0) continue;
                seen.push(el);
                if (isBackdrop(el)) decorate(el);
            }
        } catch (e) {}
    }
    function soon() { if (!timer) timer = setTimeout(scan, 120); }
    // 30.12 (יורם: "אני פותח את החלון והוא עולה, אבל הוא מרצד, ואז הוא נעצר"): הלוגו נכנס 120ms אחרי שהחלון כבר הוצג ודחף הכול למטה,
    // וכל ציור מחדש של חלון מחק אותו והחזיר אותו שוב. עכשיו הוא נכנס באותו רגע שבו החלון משתנה, לפני שהמסך מצויר.
    // כאן נבדקים רק החלונות שהשתנו; הסריקה המלאה (soon) נשארת כגיבוי
    function now(list) {
        var seen = [], i, j, n;
        function look(el) { if (el && el.nodeType === 1 && seen.indexOf(el) < 0 && el.matches(CAND)) { seen.push(el); if (!hasLogo(el) && isBackdrop(el)) decorate(el); } }
        try {
            for (i = 0; i < list.length; i++) {
                for (j = 0; j < list[i].addedNodes.length; j++) look(list[i].addedNodes[j]);
                for (n = list[i].target; n && n !== document.body; n = n.parentNode) { if (n.nodeType !== 1 || seen.indexOf(n) >= 0) { if (n.nodeType !== 1) continue; break; } look(n); }
            }
        } catch (e) {}
        soon();
    }
    function start() {
        new MutationObserver(now).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'open', 'hidden'] });
        soon();
    }
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
    window.klilLogoBrandHtml = brandHtml;
})();
