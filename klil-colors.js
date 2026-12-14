// =========================================================================
// klil-colors.js — רשימת צבעים סגורה ומחירון כללי (קליל גולן, 14.12.2026)
//  * כל צבע ברשימה שייך לקבוצת מחיר: A00 ללא ציפוי, A40 RAL, A50_A70 מטאלי/מגורען,
//    A01 פסיבציה, A60 עץ מקומי, V60 עץ יבוא, ANOD אנודייז (עוד בלי קבוצה במחירון הלקוח).
//  * מחיר שורה בהצעה/בהזמנה נלקח מהמחירון של הלקוח לפי הקבוצה.
//  * מחירון כללי: מחיר אחד למטר לכל הלקוחות (למשל מסרק KGP1312). שורה = מחיר למטר × אורך × כמות.
//  * הרשימות נשמרות בשרת (klil_colors, klil_general_prices).
// =========================================================================
(function (window) {
    'use strict';
    if (window.KlilColors && window.KlilColors.__init) return;

    // ברירת מחדל עד שהשרת עונה (זהה לרשימה בשרת)
    var colors = [
        { name: 'ללא ציפוי (מילפיניש)', group: 'A00', aliases: ['ללא ציפוי', 'גולמי', 'גולמי (מילפיניש)', 'מילפיניש', 'ללא צבע', 'ללא', 'raw', 'טבעי', 'A00'] },
        { name: '9016 לבן', group: 'A40', aliases: ['לבן', '9016', 'RAL 9016', 'RAL 9016 לבן'] },
        { name: '9010 לבן שבור', group: 'A40', aliases: ['9010', 'RAL 9010', 'לבן שבור'] },
        { name: '9005 שחור', group: 'A40', aliases: ['שחור', '9005', 'RAL 9005', 'RAL 9005 שחור'] },
        { name: '7016 אפור אנטרציט', group: 'A40', aliases: ['7016', 'RAL 7016', 'אנטרציט'] },
        { name: '7024 אפור גרפיט', group: 'A40', aliases: ['7024', 'RAL 7024', 'גרפיט'] },
        { name: '8017 חום', group: 'A40', aliases: ['8017', 'RAL 8017', 'חום'] },
        { name: '1015 שמנת', group: 'A40', aliases: ['1015', 'RAL 1015', 'שמנת'] },
        { name: '9006 מטאלי', group: 'A50_A70', aliases: ['9006', 'RAL 9006'] },
        { name: '9007 מטאלי', group: 'A50_A70', aliases: ['9007', 'RAL 9007'] },
        { name: '1035 מטאלי', group: 'A50_A70', aliases: ['1035', 'RAL 1035'] },
        { name: 'עץ מקומי', group: 'A60', aliases: ['עץ בארץ', 'A60'] },
        { name: 'עץ יבוא', group: 'V60', aliases: ['עץ ייבוא', 'V60'] },
        { name: 'פסיבציה', group: 'A01', aliases: ['פאסיבציה', 'A01'] },
        { name: 'אנודייז שחור', group: 'ANOD', aliases: ['אנודייז', 'אנודיז שחור', 'אנודייז שחור'] }
    ];
    var general = {};   // profile_id -> { cat, price_per_m, note }
    var GROUP_LABEL = { A00: 'ללא ציפוי', A40: 'RAL', A50_A70: 'מטאלי / מגורען', A01: 'פסיבציה', A60: 'עץ מקומי', V60: 'עץ יבוא', ANOD: 'אנודייז' };

    function norm(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
    function find(color) {
        var c = norm(color);
        if (!c) return null;
        for (var i = 0; i < colors.length; i++) if (norm(colors[i].name) === c) return colors[i];
        for (var j = 0; j < colors.length; j++) {
            var a = colors[j].aliases || [];
            for (var k = 0; k < a.length; k++) if (norm(a[k]) === c) return colors[j];
        }
        return null;
    }
    function tokens() {
        var get = function (k) {
            try { var v = window.sessionStorage.getItem(k); if (v) return v; } catch (e) {}
            try { var w = window.localStorage.getItem(k); if (w) return w; } catch (e) {}
            return '';
        };
        return { admin: get('klil_auth_admin_token_v1'), cust: get('klil_auth_cust_token_v1') };
    }
    async function rpc(name, args) {
        var c = window.supabaseClient;
        if (!c || typeof c.rpc !== 'function') return null;
        try { var r = await c.rpc(name, args || {}); return r.error ? null : r.data; } catch (e) { return null; }
    }
    function changed() {
        try { window.dispatchEvent(new CustomEvent('klil-colors-changed')); } catch (e) {}
    }
    async function load() {
        var r = await rpc('klil_colors_list');
        if (r && r.ok && Array.isArray(r.colors) && r.colors.length) colors = r.colors;
        await loadGeneral();
        changed();
    }
    async function loadGeneral() {
        var t = tokens(), tok = t.admin || t.cust;
        if (!tok) return;
        var r = await rpc('klil_general_prices_get', { p_token: tok });
        if (r && r.ok && Array.isArray(r.prices)) {
            var g = {};
            r.prices.forEach(function (p) { g[String(p.profile_id)] = { cat: p.cat, price_per_m: Number(p.price_per_m) || 0, note: p.note || '' }; });
            general = g;
        }
    }
    async function saveGeneral(profileId, price, note) {
        var r = await rpc('klil_general_prices_save', { p_token: tokens().admin, p_profile: String(profileId), p_price: Number(price), p_note: note || null });
        if (r && r.ok) { await loadGeneral(); changed(); }
        return r || { ok: false, reason: 'error' };
    }
    async function deleteGeneral(profileId) {
        var r = await rpc('klil_general_prices_delete', { p_token: tokens().admin, p_profile: String(profileId) });
        if (r && r.ok) { await loadGeneral(); changed(); }
        return r || { ok: false, reason: 'error' };
    }

    window.KlilColors = {
        __init: true,
        list: function () { return colors.slice(); },
        find: find,
        group: function (color) { var c = find(color); return c ? c.group : null; },
        groupLabel: function (g) { return GROUP_LABEL[g] || g || ''; },
        perM: function (profileId) { var g = general[String(profileId)]; return g ? g.price_per_m : 0; },
        general: function () { return Object.keys(general).map(function (k) { return Object.assign({ profile_id: k }, general[k]); }); },
        load: load,
        loadGeneral: loadGeneral,
        saveGeneral: saveGeneral,
        deleteGeneral: deleteGeneral
    };

    function start() {
        if (window.supabaseClient) { load(); return; }
        var n = 0, t = setInterval(function () { n++; if (window.supabaseClient || n > 40) { clearInterval(t); if (window.supabaseClient) load(); } }, 250);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    // אחרי התחברות (מנהל או לקוח) המחירון הכללי נטען שוב
    window.addEventListener('storage', function () { loadGeneral().then(changed); });
})(window);
