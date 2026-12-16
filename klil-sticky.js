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
        '@media (min-width:900px){#mgrTabQuotes .wrap,#klilPurDlg .wrap,#klilPaintDlg .wrap{overflow:visible}}'
    ].join('\n');
    function addCss() {
        if (document.getElementById('klilStickyCss')) return;
        var s = document.createElement('style'); s.id = 'klilStickyCss'; s.textContent = css;
        document.head.appendChild(s);
    }
    function arrange() {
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
                box.querySelectorAll('table > thead > tr:first-child > th').forEach(function (th) {
                    if (th.style.position && th.style.position !== 'sticky') return; // טבלה שקבעה לעצמה אחרת
                    // כותרת שכבר קופאת בתוך מסגרת גלילה משלה (כמו דוח יתרות) נשארת כמו שהיא
                    if (th.style.position === 'sticky' && !th.classList.contains('klil-stk-th')) return;
                    th.classList.add('klil-stk-th');
                    if (th.style.top !== top + 'px') th.style.top = top + 'px';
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
        new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
        window.addEventListener('resize', schedule);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    window.KlilSticky = { refresh: schedule };
})();
