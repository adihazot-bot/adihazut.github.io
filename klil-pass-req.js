// =========================================================================
// klil-pass-req.js — 27.12 (יורם: "אוקיי, מאושר"): בקשות "שכחתי סיסמה".
// הלקוח רק שולח בקשה. המנהל רואה אותה בלקוחות, מאשר, המערכת יוצרת סיסמה אקראית חדשה,
// והמנהל שולח אותה ללקוח בוואטסאפ. דחייה לא משנה כלום אצל הלקוח.
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilPassReq) return;
    var rows = [], loaded = false, loading = false, lastLoad = 0;
    var NL = String.fromCharCode(10);

    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function toast(m, t) { try { showToast(m, t || 'success'); } catch (e) {} }
    function A() { return window.KlilAuth; }
    function pending() { return rows.filter(function (r) { return r.status === 'pending'; }); }
    function when(t) {
        try { return new Date(t).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
    }
    function waPhone(p) {
        var d = String(p || '').replace(/\D/g, '');
        if (d.indexOf('972') === 0) return d;
        if (d.charAt(0) === '0' && d.length >= 9) return '972' + d.slice(1);
        return d.length >= 9 ? d : '';
    }

    async function load(force) {
        var a = A();
        if (!a || typeof a.passwordRequests !== 'function' || !a.hasAdminToken()) return;
        if (loading || (!force && Date.now() - lastLoad < 5000)) return;
        loading = true;
        try {
            var r = await a.passwordRequests();
            if (r && r.ok === true) { rows = r.rows || []; loaded = true; lastLoad = Date.now(); }
        } finally { loading = false; }
        paintCard();
        if (isOpen()) draw();
    }

    // ---------- כרטיס במונים של "לקוחות" ----------
    function paintCard() {
        var bar = document.getElementById('supplierCustomersKpiBar');
        if (!bar || !bar.children.length) return;
        var card = document.getElementById('klilPassReqCard');
        if (!card) {
            card = document.createElement('div');
            card.id = 'klilPassReqCard';
            card.className = 'supplier-kpi-card';
            card.setAttribute('onclick', 'KlilPassReq.open()');
            bar.appendChild(card);
        }
        card.innerHTML = '<div class="supplier-kpi-num">' + (loaded ? pending().length : '…') + '</div><div class="supplier-kpi-label">בקשות סיסמה</div>';
    }
    function hookKpi() {
        var orig = window.renderSupplierCustomersKpiBar;
        if (typeof orig !== 'function' || orig.__kpr) return false;
        var wrapped = function () { var r = orig.apply(this, arguments); paintCard(); load(false); return r; };
        wrapped.__kpr = true;
        window.renderSupplierCustomersKpiBar = wrapped;
        try { renderSupplierCustomersKpiBar = wrapped; } catch (e) {}
        return true;
    }

    // ---------- החלון ----------
    function el() { return document.getElementById('klilPassReqDlg'); }
    function isOpen() { var d = el(); return !!(d && d.style.display !== 'none'); }
    function open() {
        var d = el();
        if (!d) {
            d = document.createElement('div');
            d.id = 'klilPassReqDlg';
            d.style.cssText = 'position:fixed; inset:0; background:rgba(15,23,42,.45); z-index:100060; display:flex; align-items:flex-start; justify-content:center; padding:4vh 10px; direction:rtl;';
            d.innerHTML = '<div class="kpr-box" style="background:#fff; border-radius:12px; width:min(760px,100%); max-height:92vh; display:flex; flex-direction:column; box-shadow:0 10px 30px rgba(0,0,0,.25);">' +
                '<div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:12px 16px; background:#002060; color:#fff; border-radius:12px 12px 0 0;">' +
                '<b style="font-size:1.05rem;">בקשות סיסמה</b>' +
                '<button type="button" class="kpr-x" aria-label="סגור" style="background:transparent; color:#fff; border:none; font-size:1.3rem; cursor:pointer;">✕</button></div>' +
                '<div class="kpr-body" style="overflow:auto; padding:12px 16px;"></div></div>';
            d.addEventListener('click', function (e) {
                if (e.target === d || (e.target.closest && e.target.closest('.kpr-x'))) { close(); return; }
                var b = e.target.closest && e.target.closest('button[data-act]');
                if (b) act(b.getAttribute('data-act'), b.getAttribute('data-id'));
            });
            document.body.appendChild(d);
        }
        d.style.display = 'flex';
        draw();
        load(true);
    }
    function close() { var d = el(); if (d) d.style.display = 'none'; }

    var shown = null; // הסיסמה שנוצרה עכשיו, מוצגת פעם אחת ברשומה שלה
    function msgFor(s) {
        return ['שלום ' + (s.contactName || s.businessName || '') + ',',
            'הסיסמה החדשה שלך למערכת הזמנות קליל גולן:',
            'קישור לאתר: ' + (typeof SITE_PUBLIC_URL !== 'undefined' ? SITE_PUBLIC_URL : location.href.split('#')[0]),
            'שם משתמש: ' + (s.username || ''),
            'סיסמה: ' + s.password].join(NL);
    }
    function draw() {
        var d = el(); if (!d) return;
        var body = d.querySelector('.kpr-body');
        if (!loaded) { body.innerHTML = '<div style="padding:18px; color:#475569;">טוען את הבקשות…</div>'; return; }
        var list = rows.slice();
        if (!list.length) { body.innerHTML = '<div style="padding:18px; color:#475569;">אין בקשות סיסמה.</div>'; return; }
        body.innerHTML = list.map(function (r) {
            var who = r.customerId ? (esc(r.businessName || '') + (r.contactName ? ' · ' + esc(r.contactName) : ''))
                : 'לא נמצא לקוח תואם';
            var status = r.status === 'pending' ? 'ממתינה' : r.status === 'approved' ? 'אושרה' : 'נדחתה';
            var head = '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;"><b>' + who + '</b><span style="color:#475569;">' + status + ' · ' + esc(when(r.createdAt)) + '</span></div>' +
                '<div style="color:#334155; font-size:.9rem; margin-top:3px;">מה שהלקוח הקליד: ' + esc(r.ident) +
                (r.customerId ? ' · שם משתמש: ' + esc(r.username || '') + (r.phone ? ' · טלפון: ' + esc(r.phone) : ' · אין טלפון') : '') + '</div>';
            var tail = '';
            if (shown && shown.id === r.id) {
                var wa = waPhone(shown.phone);
                tail = '<div style="margin-top:8px; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; background:#f8fafc;">' +
                    'הסיסמה החדשה: <b style="font-family:monospace; font-size:1.05rem;">' + esc(shown.password) + '</b>' +
                    '<div style="display:flex; gap:6px; margin-top:8px; flex-wrap:wrap;">' +
                    (wa ? '<button type="button" data-act="wa" data-id="' + r.id + '" class="kpr-btn">שלח בוואטסאפ</button>' : '') +
                    '<button type="button" data-act="copy" data-id="' + r.id + '" class="kpr-btn">העתק הודעה</button></div>' +
                    (wa ? '' : '<div style="color:#475569; font-size:.85rem; margin-top:4px;">ללקוח אין טלפון, אז אין שליחה ישירה בוואטסאפ. אפשר להעתיק את ההודעה.</div>') + '</div>';
            } else if (r.status === 'pending') {
                tail = '<div style="display:flex; gap:6px; margin-top:8px; flex-wrap:wrap;">' +
                    (r.customerId ? '<button type="button" data-act="approve" data-id="' + r.id + '" class="kpr-btn kpr-main">אשר וצור סיסמה</button>' : '') +
                    '<button type="button" data-act="reject" data-id="' + r.id + '" class="kpr-btn">דחה</button></div>';
            } else if (r.handledBy) {
                tail = '<div style="color:#475569; font-size:.85rem; margin-top:3px;">טופלה על ידי ' + esc(r.handledBy) + ' · ' + esc(when(r.handledAt)) + '</div>';
            }
            return '<div style="border-bottom:1px solid #e2e8f0; padding:10px 0;">' + head + tail + '</div>';
        }).join('') +
        '<style>#klilPassReqDlg .kpr-btn{background:#fff; color:#002060; border:1.5px solid #002060; border-radius:8px; padding:6px 12px; font-weight:700; cursor:pointer;}' +
        '#klilPassReqDlg .kpr-main{background:#002060; color:#fff;}</style>';
    }
    function find(id) { return rows.find(function (r) { return String(r.id) === String(id); }); }
    async function act(what, id) {
        var r = find(id); if (!r) return;
        var a = A();
        if (what === 'approve') {
            if (!confirm('ליצור סיסמה חדשה ל"' + (r.businessName || r.username || '') + '"? הסיסמה הקודמת שלו תפסיק לעבוד.')) return;
            var res = await a.approvePasswordRequest(Number(id));
            if (!res || res.ok !== true) { toast(res && res.reason === 'not_pending' ? 'הבקשה כבר טופלה.' : 'לא ניתן ליצור סיסמה כרגע. נסה שוב.', 'error'); load(true); return; }
            shown = { id: r.id, password: res.password, phone: res.phone, username: res.username, businessName: res.businessName, contactName: res.contactName };
            try { // הרשימה המקומית של הלקוחות מקבלת את הסיסמה החדשה, כדי שהעתקת פרטי הכניסה תישא אותה
                var c = (typeof customersList !== 'undefined' ? customersList : []).find(function (x) { return String(x.id) === String(res.customerId); });
                if (c) c.password = res.password;
            } catch (e) {}
            toast('נוצרה סיסמה חדשה ל"' + (res.businessName || '') + '".');
            draw(); load(true);
        } else if (what === 'reject') {
            if (!confirm('לדחות את הבקשה של "' + (r.businessName || r.ident) + '"? אצל הלקוח לא ישתנה כלום.')) return;
            var rj = await a.rejectPasswordRequest(Number(id));
            if (!rj || rj.ok !== true) toast('הבקשה כבר טופלה, או שאין חיבור לשרת.', 'error');
            load(true);
        } else if (what === 'copy' && shown) {
            var m = msgFor(shown);
            var done = function () { toast('ההודעה עם הסיסמה החדשה הועתקה.'); };
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(m).then(done).catch(function () { try { fallbackCopyText(m, shown.businessName); } catch (e) {} });
            else { try { fallbackCopyText(m, shown.businessName); } catch (e) {} }
        } else if (what === 'wa' && shown) {
            var p = waPhone(shown.phone);
            if (p) window.open('https://wa.me/' + p + '?text=' + encodeURIComponent(msgFor(shown)), '_blank', 'noopener');
        }
    }

    window.KlilPassReq = { open: open, close: close, isOpen: isOpen, reload: function () { return load(true); } };
    function boot() { if (!hookKpi()) setTimeout(boot, 300); else paintCard(); }
    // בקשה חדשה מגיעה ממכשיר של לקוח: המונה מתעדכן כל דקה, כשמרכז הניהול פתוח
    setInterval(function () {
        var o = document.getElementById('profileManagerOverlay');
        if (o && o.style.display && o.style.display !== 'none' && document.getElementById('supplierCustomersKpiBar')) load(false);
    }, 60000);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(window, document);
