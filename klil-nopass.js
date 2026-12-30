// 30.12 (יורם): "אם נרצה לגעת במחירון או בכל דבר, תקום התראה שאין סיסמה ללקוח."
// שורה כתובה אחת, אותו נוסח בכל מסך שנוגעים בו בלקוח. מתריעה, לא חוסמת. רק מנהל רואה אותה.
// הבדיקה עצמה היא custHasNoPassword (klil-app-core.js): לפני שהרשימה הגיעה מהשרת אין התראה.
(function () {
    'use strict';
    if (window.klilNoPassHtml) return;
    var TXT = 'חסרה סיסמה ללקוח';
    var idx = null, at = 0;
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function key(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
    function isAdmin() { try { return !!(window.KlilAuth && KlilAuth.hasAdminToken && KlilAuth.hasAdminToken()); } catch (e) { return false; } }
    function build() {
        if (idx && Date.now() - at < 400) return idx;
        idx = { id: {}, user: {}, biz: {} }; at = Date.now();
        (typeof customersList !== 'undefined' && Array.isArray(customersList) ? customersList : []).forEach(function (c) {
            if (!c || c.deleted || c.deletedAt) return;
            idx.id[key(c.id)] = c;
            if (key(c.username)) idx.user[key(c.username)] = c;
            var b = key(c.businessName);
            if (b) idx.biz[b] = Object.prototype.hasOwnProperty.call(idx.biz, b) ? null : c; // שני לקוחות באותו שם: לא מנחשים
        });
        return idx;
    }
    function missing(q) {
        if (!isAdmin() || typeof custHasNoPassword !== 'function') return false;
        var m = build();
        var c = (q.id && m.id[key(q.id)]) || (q.user && m.user[key(q.user)]) || (q.biz && m.biz[key(q.biz)]) || null;
        return !!c && custHasNoPassword(c);
    }
    // q = { id | user | biz }. opt.plain = בתוך פס קיים, בלי מסגרת
    window.klilNoPassHtml = function (q, opt) {
        if (!q || !isAdmin()) return '';
        var on = false; try { on = missing(q); } catch (e) {}
        // ליד שדה הלקוח (30.12): על שורת הכותרת של השדה, אז שום דבר לא זז כשהיא מופיעה או נעלמת
        if (opt && opt.label) return '<span class="klil-nopass" role="alert" data-np-id="' + esc(q.id) + '" data-np-user="' + esc(q.user) + '" data-np-biz="' + esc(q.biz) + '" style="font-weight:bold;color:#1e293b;white-space:nowrap;' + (on ? '' : 'display:none;') + '"> · ' + TXT + '</span>';
        var css = opt && opt.plain ? 'font-weight:bold;'
            : 'margin:8px 0; padding:6px 10px; border:1px solid #94a3b8; border-radius:7px; background:#fff; color:#1e293b; font-size:0.88rem; font-weight:bold; line-height:1.4; text-align:right;';
        return '<div class="klil-nopass" role="alert" data-np-id="' + esc(q.id) + '" data-np-user="' + esc(q.user) + '" data-np-biz="' + esc(q.biz) + '" style="' + css + (on ? '' : 'display:none;') + '">' + TXT + '</div>';
    };
    // הרשימה מגיעה מהשרת אחרי שהחלון נפתח, וסיסמה יכולה להתווסף באמצע: השורה מתעדכנת לבד
    function paint() {
        var els = document.querySelectorAll('.klil-nopass'); if (!els.length) return;
        for (var i = 0; i < els.length; i++) {
            var e = els[i], on = false;
            try { on = missing({ id: e.getAttribute('data-np-id'), user: e.getAttribute('data-np-user'), biz: e.getAttribute('data-np-biz') }); } catch (x) {}
            var d = on ? '' : 'none';
            if (e.style.display !== d) e.style.display = d;
        }
    }
    window.klilNoPassPaint = paint;
    setInterval(paint, 1200);
})();
