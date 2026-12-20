// =========================================================================
// klil-prices-view.js — חלון "מחירונים" במנהל (יורם 20.12.2026)
//  * כניסה אחת "מחירונים", ולמעלה בחירה: פרגולות, גדרות ושערים / סיסטמות.
//  * פרגולות: כל חלק בכפתור משלו (מחירוני לקוחות, קודי צבע, עדכון באחוזים, לוג, בקרה בענן),
//    וכל פעם רואים חלק אחד. החלקים עצמם לא זזים ולא משתנים: רק מוסתרים, כדי שכל הקוד הקיים ימשיך לעבוד.
//  * סיסטמות: מחירון הסיסטמות בתוך החלון (בסיסי, או לקוח מהרשימה).
// להסרה: למחוק את תגית הסקריפט ב-index.html.
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilPricesView && window.KlilPricesView.__init) return;

    var PARTS = [
        { k: 'customers', label: '📋 מחירוני לקוחות', find: '#adminPricesTableContainer' },
        { k: 'colors', label: '🎨 קודי צבע וגימור', find: '#adminColorSkusManagerList' },
        { k: 'bulk', label: '📈 עדכון מחירים באחוזים', find: '#adminBulkPricePctInput' },
        { k: 'log', label: '📜 לוג שינויי מחירים', find: '#adminPriceAuditLogContainer' },
        { k: 'cloud', label: '☁️ בקרת מחירים בענן', find: '#btnOpenCloudPriceControl' }
    ];
    var st = { div: 'p', part: 'customers', winDrawn: false };
    try { var sv = JSON.parse(window.sessionStorage.getItem('klil_prices_view_v1') || '{}'); if (sv.div) st.div = sv.div; if (sv.part) st.part = sv.part; } catch (e) {}
    function save() { try { window.sessionStorage.setItem('klil_prices_view_v1', JSON.stringify({ div: st.div, part: st.part })); } catch (e) {} }

    var CSS = '#mgrTabPrices>.kpv-part-off,#mgrTabPrices.kpv-win>.kpv-part{display:none!important}' +
        '#mgrTabPrices:not(.kpv-win)>#kpvWin{display:none!important}' +
        '#kpvBar{background:#fff;border:1.5px solid #cbd5e1;border-radius:12px;padding:12px 14px;margin-bottom:14px;direction:rtl}' +
        '#kpvBar h3{margin:0 0 10px;color:#002060;font-size:1.12rem}' +
        '#kpvBar .kpv-div{display:flex;gap:10px;flex-wrap:wrap}' +
        '#kpvBar .kpv-div button{flex:1 1 220px;padding:12px 14px;border-radius:10px;font-weight:700;font-size:1rem;cursor:pointer;background:#fff!important;color:#002060!important;border:2px solid #cbd5e1!important}' +
        '#kpvBar .kpv-div button.on{background:#002060!important;color:#fff!important;border-color:#002060!important}' +
        '#kpvBar .kpv-parts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;padding-top:10px;border-top:1px solid #e2e8f0}' +
        '#kpvBar .kpv-parts button{padding:6px 12px;border-radius:999px;font-weight:700;font-size:0.86rem;cursor:pointer;background:#fff!important;color:#1e3a8a!important;border:1px solid #bfd2ee!important}' +
        '#kpvBar .kpv-parts button.on{background:#e0ecfb!important;border-color:#1e5aa8!important;color:#0b2a5b!important}' +
        '#kpvWin{direction:rtl}';

    function injectCss() {
        if (document.getElementById('kpvCss')) return;
        var s = document.createElement('style'); s.id = 'kpvCss'; s.textContent = CSS; document.head.appendChild(s);
    }
    function tab() { return document.getElementById('mgrTabPrices'); }
    function partOf(el) {
        for (var i = 0; i < PARTS.length; i++) if (el.querySelector(PARTS[i].find)) return PARTS[i].k;
        return '';
    }
    function barHtml() {
        var h = '<h3>💰 מחירונים</h3><div class="kpv-div">' +
            '<button type="button" data-kpv-div="p" class="' + (st.div === 'p' ? 'on' : '') + '">🏡 פרגולות, גדרות ושערים</button>' +
            '<button type="button" data-kpv-div="w" class="' + (st.div === 'w' ? 'on' : '') + '">🪟 סיסטמות</button>' +
            '<button type="button" data-kpv-div="c" class="' + (st.div === 'c' ? 'on' : '') + '">🏢 קיר מסך</button></div>';
        if (st.div === 'p') {
            h += '<div class="kpv-parts">' + PARTS.map(function (p) {
                return '<button type="button" data-kpv-part="' + p.k + '" class="' + (st.part === p.k ? 'on' : '') + '">' + p.label + '</button>';
            }).join('') + '</div>';
        }
        return h;
    }
    function apply() {
        var t = tab();
        if (!t) return;
        injectCss();
        var bar = document.getElementById('kpvBar');
        if (!bar) { bar = document.createElement('div'); bar.id = 'kpvBar'; t.insertBefore(bar, t.firstChild); }
        else if (t.firstChild !== bar) t.insertBefore(bar, t.firstChild);
        var html = barHtml();
        if (bar.__html !== html) { bar.innerHTML = html; bar.__html = html; }
        var win = document.getElementById('kpvWin');
        if (!win) { win = document.createElement('div'); win.id = 'kpvWin'; t.appendChild(win); }
        // החלקים של הפרגולות: מוצג רק החלק שנבחר
        Array.prototype.forEach.call(t.children, function (el) {
            if (el === bar || el === win) return;
            var k = el.getAttribute('data-kpv') || partOf(el);
            if (!k) return; // חלק שלא מוכר נשאר גלוי
            if (!el.getAttribute('data-kpv')) { el.setAttribute('data-kpv', k); el.classList.add('kpv-part'); }
            var off = k !== st.part;
            if (el.classList.contains('kpv-part-off') !== off) el.classList.toggle('kpv-part-off', off);
        });
        var w = st.div === 'w' || st.div === 'c';
        if (t.classList.contains('kpv-win') !== w) t.classList.toggle('kpv-win', w);
        // 20.12 (יורם): לקיר מסך עוד אין ספקים ומחירים, אז אין מחירון
        if (st.div === 'c') { if (st.winDrawn !== 'c') { st.winDrawn = 'c'; win.innerHTML = '<div style="color:#334155;padding:14px;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:10px">🏢 לקיר מסך עוד אין מחירון. בשלב הזה הוא רק למנהל, ופרופיל של קיר מסך נכנס להזמנה בלי מחיר.</div>'; } }
        else if (w && st.winDrawn !== true) drawWin(win);
    }
    function drawWin(win) {
        st.winDrawn = true;
        win.innerHTML = '<div style="color:#64748b;padding:8px">טוען…</div>';
        try {
            if (window.KlilDivisions && typeof window.KlilDivisions.openWindowsPrices === 'function') window.KlilDivisions.openWindowsPrices('', win);
            else win.innerHTML = '<div style="color:#b91c1c;padding:8px">מחירון הסיסטמות לא נטען. רענן את הדף.</div>';
        } catch (e) { st.winDrawn = false; }
    }
    document.addEventListener('click', function (ev) {
        var b = ev.target && ev.target.closest ? ev.target.closest('#kpvBar button') : null;
        if (!b) return;
        var d = b.getAttribute('data-kpv-div'), p = b.getAttribute('data-kpv-part');
        if (d) { st.div = d; if (d === 'w' || d === 'c') st.winDrawn = false; } // כניסה לסיסטמות טוענת את המחירון מחדש
        if (p) st.part = p;
        save(); apply();
    });
    // החלון נבנה כשנכנסים לניהול, והלשונית נפתחת מהתפריט: בודקים כשהיא מוצגת
    var lastShown = false;
    function tick() {
        var t = tab();
        var shown = !!(t && t.style.display !== 'none');
        if (shown && !lastShown) st.winDrawn = false; // בכל פתיחה מחדש: מחירון סיסטמות עדכני
        lastShown = shown;
        if (shown) apply();
    }
    setInterval(tick, 400);

    window.KlilPricesView = { __init: true, apply: apply, _state: st };
})(window, document);
