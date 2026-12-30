/* כותרות מוקפאות בגלילה (יורם 16.12): בכל חלון ומסך שגולל, שורת הכותרת עם כפתור החזרה/סגירה
   וכותרות העמודות של טבלאות נשארות למעלה. CSS + סידור גבהים, בלי לשנות נתונים.
   החזרה: למחוק את תגית הסקריפט ב-index.html. */
(function () {
    'use strict';
    // מיכל גלילה -> אילו כותרות בו קופאות (לפי הסדר מלמעלה)
    var SPOTS = [
        { box: '#mgrTabQuotes', heads: ':scope > .q-bar:first-child, :scope > .q-act' },
        { box: '#klilPurDlg .box', heads: ':scope > h3:first-child' },
        { box: '#klilPaintDlg .box', heads: ':scope > h3:first-child' },
        { box: '.mgr-modal-body', heads: '' },
        { box: '#klilInvDialog .dlg-b', heads: '' },
        { box: '.excel-modal-body', heads: '' }
    ];
    var css = [
        '.klil-stk{position:sticky !important;z-index:7;background:#f8fafc;box-shadow:0 2px 0 rgba(15,23,42,.06)}',
        '#mgrTabQuotes > .klil-stk{background:#f1f5f9}',
        '.klil-stk-th{position:sticky !important;z-index:5;background:#e2e8f0}',
        /* במסך רחב הטבלה לא גוללת לרוחב בתוך עטיפה משלה, כדי שכותרת העמודות תוכל לקפוא; בטלפון נשארת גלילה לרוחב */
        '@media (min-width:900px){#mgrTabQuotes .wrap,#klilPurDlg .wrap,#klilPaintDlg .wrap{overflow:visible}}',
        /* 29.12 (יורם: "אנחנו עושים התאמות לכל המסכים"): טבלה בתוך kfit נכנסת לרוחב המסך בלי גלילה הצידה.
           במחשב נייד הטקסט יורד שורה, ובמסך צר כל שורה היא כרטיס, כמו ב"מצב מלאי". כפתורי הסינון של הכותרות נשארים */
        '.kfit{overflow:visible !important}',
        '@media (min-width:1081px){.kfit table{width:100%}.kfit :is(th,td){white-space:normal !important}}@media (min-width:1081px) and (max-width:1180px){.kfit :is(th,td){padding-left:4px !important;padding-right:4px !important}}',
        '@media (max-width:1080px){.kfit{border:0 !important;background:none !important}.kfit :is(table,thead,tbody,tr){display:block}.kfit table{width:auto !important;background:none !important}',
        '.kfit thead tr{display:flex;flex-wrap:wrap;gap:6px;background:none !important}.kfit thead th{display:none}.kfit thead th:has(.cf-btn){display:block;position:static !important;padding:4px 8px !important;border-radius:8px;margin-bottom:6px}',
        '.kfit tbody tr{background:#fff;border:1px solid #cbd5e1;border-radius:10px;margin:0 0 6px;padding:5px 10px}.kfit tbody td{display:inline-block;border:0 !important;padding:2px 0 !important;margin-inline-end:14px;background:none !important;text-align:start;vertical-align:top;white-space:normal !important}',
        '.kfit tbody td[data-l]:not(:empty)::before{content:attr(data-l) ": ";color:#64748b;font-size:0.8rem;font-weight:normal}.kfit tbody td:empty{display:none}.kfit tbody td .muted{display:inline}}'
    ].join('\n');
    function addCss() {
        if (document.getElementById('klilStickyCss')) return;
        var s = document.createElement('style'); s.id = 'klilStickyCss'; s.textContent = css;
        document.head.appendChild(s);
    }
    // שם העמודה ליד כל ערך, לתצוגת הכרטיסים
    function labels() {
        document.querySelectorAll('.kfit table').forEach(function (t) {
            var b = t.tBodies[0], n = b ? b.rows.length : 0; if (!n || t.__kfit === n) return; t.__kfit = n;
            var L = Array.prototype.map.call(t.querySelectorAll('thead th'), function (th) { var x = th.firstChild; return x ? String(x.nodeType === 3 ? x.nodeValue : x.textContent).trim() : ''; });
            Array.prototype.forEach.call(b.rows, function (r) { if (r.cells.length === L.length) Array.prototype.forEach.call(r.cells, function (c, i) { if (L[i]) c.setAttribute('data-l', L[i]); }); });
        });
    }
    function arrange() {
        labels();
        SPOTS.forEach(function (sp) {
            document.querySelectorAll(sp.box).forEach(function (box) {
                var top = 0;
                if (sp.heads) {
                    var hs;
                    try { hs = box.querySelectorAll(sp.heads); } catch (e) { hs = []; }
                    Array.prototype.forEach.call(hs, function (h) {
                        if (!h.offsetHeight) return;
                        h.classList.add('klil-stk');
                        if (h.style.top !== top + 'px') h.style.top = top + 'px';
                        top += h.offsetHeight;
                    });
                }
                // 26.12: שורות קפואות של המסך עצמו (class klil-stk-own, כמו שורת החיפוש ברכש): נערמות זו מתחת לזו,
                // וכותרות הטבלה שבאותו מסך קופאות מתחתיהן. נספרות רק שורות גלויות של אותו מסך.
                var own = {};
                box.querySelectorAll('.klil-stk-own').forEach(function (el) {
                    var tab = el.closest('[id^="mgrTab"]') || box, key = tab.id || '_';
                    if (!own[key]) own[key] = { tab: tab, h: 0 };
                    if (!el.offsetHeight) return;
                    if (el.style.top !== (top + own[key].h) + 'px') el.style.top = (top + own[key].h) + 'px';
                    own[key].h += el.offsetHeight;
                });
                Object.keys(own).forEach(function (k) { own[k].tab.style.setProperty('--klil-own-h', (top + own[k].h) + 'px'); });
                box.querySelectorAll('table > thead > tr:first-child > th').forEach(function (th) {
                    if (th.style.position && th.style.position !== 'sticky') return; // טבלה שקבעה לעצמה אחרת
                    // כותרת שכבר קופאת בתוך מסגרת גלילה משלה (כמו דוח יתרות) נשארת כמו שהיא
                    if (th.style.position === 'sticky' && !th.classList.contains('klil-stk-th')) return;
                    th.classList.add('klil-stk-th');
                    var tab = th.closest('[id^="mgrTab"]') || box, o = own[tab.id || '_'];
                    var t = top + (o ? o.h : 0);
                    if (th.style.top !== t + 'px') th.style.top = t + 'px';
                });
            });
        });
    }
    var pending = false;
    function schedule() {
        if (pending) return; pending = true;
        requestAnimationFrame(function () { pending = false; try { arrange(); } catch (e) {} });
    }
    function start() {
        addCss(); schedule();
        new MutationObserver(function () { try { labels(); } catch (e) {} schedule(); }).observe(document.body, { childList: true, subtree: true });
        window.addEventListener('resize', schedule);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    window.KlilSticky = { refresh: schedule };
})();
