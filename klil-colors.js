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
        { name: 'עץ יבוא', group: 'V60', aliases: ['עץ ייבוא', 'V60'], pick: false },
        // 23.12 (יורם): "עץ יבוא" נשאר רק בשביל המחיר. בוחרים כהה או בהיר, שתיהן במחיר עץ יבוא
        { name: 'עץ כהה', group: 'V60', aliases: ['כהה', 'עץ יבוא כהה'] },
        { name: 'עץ בהיר', group: 'V60', aliases: ['בהיר', 'עץ יבוא בהיר'] },
        { name: 'פסיבציה', group: 'A01', aliases: ['פאסיבציה', 'A01'] },
        { name: 'אנודייז שחור', group: 'AN220', aliases: ['אנודייז', 'אנודיז שחור', 'אנודייז שחור'] }
    ];
    var general = {};   // profile_id -> { cat, price_per_m, note }
    var lengths = {};   // profile_id -> [6,7] (שלב ב': אורכים לכל פרופיל, ברירת מחדל 6)
    var GROUP_LABEL = { A00: 'ללא ציפוי', A40: 'RAL', A50_A70: 'מטאלי / מגורען', A01: 'פסיבציה', A60: 'עץ מקומי', V60: 'עץ יבוא', ANOD: 'אנודייז', AN220: 'אנודייז' };

    function norm(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
    function find(color) {
        var c = norm(color);
        if (!c) return null;
        for (var i = 0; i < colors.length; i++) if (norm(colors[i].name) === c) return colors[i];
        for (var j = 0; j < colors.length; j++) {
            var a = colors[j].aliases || [];
            for (var k = 0; k < a.length; k++) if (norm(a[k]) === c) return colors[j];
        }
        for (var m = 0; m < colors.length; m++) if (norm(labelOf(colors[m])) === c) return colors[m];
        return null;
    }
    // 30.12 (יורם): "שהכל יהיה רשום אותו דבר". תצוגה בלבד: מספר ואז שם, פעם אחת, בלי RAL ובלי מילה כפולה.
    // מה שנשמר בהצעות, בהזמנות ובמלאי לא משתנה; find() מכיר גם את שם התצוגה.
    var LABEL_NAME = { '9001': '' };   // 9001 בלי שם עברי בשרת: מוצג כמספר בלבד עד שיורם יבחר שם
    function labelOf(c) {
        if (!c) return '';
        var n = String(c.name || '').trim();
        var m = n.match(/^RAL\s*(\d{4})\s*(.*)$/i);
        if (m) {
            var num = m[1], rest = m[2].trim();
            if (!rest) {
                var al = (c.aliases || []).map(String).filter(function (x) { return new RegExp('^' + num + '\\s+[^\\sA-Za-z]').test(x.trim()) && !/ראל|RAL/i.test(x); })[0];
                rest = al ? al.trim().slice(num.length).trim() : (LABEL_NAME[num] || '');
            }
            return rest ? num + ' ' + rest : num;
        }
        if (c.group === 'V60' && /^עץ (כהה|בהיר)$/.test(n)) return n + ', עץ יבוא';
        return n;
    }
    function label(color) { var c = find(color); return c ? labelOf(c) : String(color == null ? '' : color).replace(/^RAL\s*(?=\d)/i, ''); }
    // סדר קבוע: ללא ציפוי, צבעים לפי מספר, מטאלי, עץ, ואחר כך השאר
    var RANK = { A00: 0, A40: 1, A50_A70: 2, A60: 3, V60: 4, A01: 5, AN220: 6, ANOD: 6 };
    function sortColors(a) {
        return a.slice().sort(function (x, y) {
            var rx = RANK[x.group] == null ? 9 : RANK[x.group], ry = RANK[y.group] == null ? 9 : RANK[y.group];
            if (rx !== ry) return rx - ry;
            var lx = labelOf(x), ly = labelOf(y), nx = (lx.match(/^\d+/) || [''])[0], ny = (ly.match(/^\d+/) || [''])[0];
            if (nx && ny && nx !== ny) return Number(nx) - Number(ny);
            if (nx !== ny) return nx ? -1 : 1;
            return lx.localeCompare(ly, 'he');
        });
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
    // יורם 29.12: ליד קוד צבע של ספק מציגים גם את הצבע עצמו. מה שנשמר במלאי לא משתנה, זו תצוגה בלבד
    var sup = {}, supAt = 0;
    async function loadSup() {
        var t = tokens().admin; if (!t) return;
        supAt = Date.now();
        var r = await rpc('klil_supplier_colors_get', { p_token: t }), m = {};
        if (!r || !r.ok) return;
        (r.codes || []).forEach(function (x) { var k = norm(x.supplier_code), f = find(x.color_key); if (k && (!m[k] || (f && !find(m[k])))) m[k] = String(x.color_key); });
        if (JSON.stringify(m) === JSON.stringify(sup)) return;
        sup = m; try { window.dispatchEvent(new CustomEvent('klil-color-codes')); } catch (e) {}
    }
    function ofCode(color) {
        if (!color || find(color)) return '';
        if (Date.now() - supAt > 300000) loadSup();
        var k = sup[norm(color)], f = k && find(k); return f ? f.name : k || '';
    }
    // הסימן הסמוי אחרי הקוד שומר על סדר הקריאה בעברית
    // 30.12: צבע מהרשימה מוצג בשם התצוגה האחיד; קוד ספק מוצג עם הצבע שלו
    function withColor(color) { var f = find(color); if (f) return labelOf(f); var n = ofCode(color); return n ? color + '\u200f (' + n + ')' : String(color || ''); }
    // 30.12: רשימת ההשלמה בשדות הצבע (הזמנה, רכש) נבנית מאותה רשימה ובאותו סדר.
    // הערך שנכתב בשדה: שם התצוגה כשהוא כבר שם או כינוי מוכר; בעץ יבוא השם השמור ("עץ בהיר"), כדי שמלאי ושריונים ימשיכו להתאים
    function fillDatalist() {
        var dl = document.getElementById('klilColorList'); if (!dl) return;
        var known = function (c, t) { return norm(c.name) === norm(t) || (c.aliases || []).some(function (a) { return norm(a) === norm(t); }); };
        var html = sortColors(colors.filter(function (c) { return c.pick !== false; })).map(function (c) {
            var t = labelOf(c); var v = known(c, t) ? t : c.name;
            return '<option value="' + String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;') + '"></option>';
        }).join('');
        if (dl.innerHTML !== html) dl.innerHTML = html;
    }
    function changed() {
        try { fillDatalist(); } catch (e) {}
        try { window.dispatchEvent(new CustomEvent('klil-colors-changed')); } catch (e) {}
    }
    async function load() {
        var r = await rpc('klil_colors_list');
        if (r && r.ok && Array.isArray(r.colors) && r.colors.length) colors = r.colors;
        await loadGeneral();
        await loadLengths();
        await loadCodes();
        changed();
    }
    async function loadLengths() {
        var t = tokens(), tok = t.admin || t.cust;
        if (!tok) return;
        var r = await rpc('klil_profile_lengths_get', { p_token: tok });
        if (r && r.ok && r.lengths && typeof r.lengths === 'object') {
            var l = {};
            Object.keys(r.lengths).forEach(function (k) { var a = (r.lengths[k] || []).map(Number).filter(function (x) { return x > 0; }); if (a.length) l[k] = a; });
            lengths = l;
        }
    }
    async function saveLengths(profileId, arr) {
        var r = await rpc('klil_profile_lengths_save', { p_token: tokens().admin, p_profile: String(profileId), p_lengths: arr });
        if (r && r.ok) { await loadLengths(); changed(); }
        return r || { ok: false, reason: 'error' };
    }
    // מק"טי המחירון (A40, MT40, PT30 ...) ומחירון הבסיס נשמרים בשרת, כך שכל מכשיר וכל לקוח רואים אותם
    var codesPushed = false;
    async function loadCodes() {
        var t = tokens(), tok = t.admin || t.cust;
        if (!tok) return;
        var r = await rpc('klil_price_codes_get', { p_token: tok });
        if (!r || !r.ok) return;
        var hasCodes = Array.isArray(r.codes) && r.codes.length > 0;
        if (typeof window.applyServerPriceCodes === 'function' && (hasCodes || (r.base && Object.keys(r.base).length))) window.applyServerPriceCodes(r.codes || [], r.base || {});
        if (!hasCodes && t.admin && !codesPushed && typeof window.getLocalPriceCodesForServer === 'function') {
            // פעם ראשונה: מעלים את מה שיש במכשיר של המנהל (כולל קודים שהוסיף, כמו PT30), ומשלימים מחירי בסיס מהשרת
            codesPushed = true;
            var loc = window.getLocalPriceCodesForServer();
            if (loc && loc.codes && loc.codes.length) await saveCodes(loc.codes, Object.assign({}, r.base || {}, loc.base || {}));
        }
    }
    async function saveCodes(codes, base) {
        var t = tokens();
        if (!t.admin) return { ok: false, reason: 'auth' };
        var r = await rpc('klil_price_codes_save', { p_token: t.admin, p_codes: codes, p_base: base || null });
        return r || { ok: false, reason: 'error' };
    }
    async function addColor(name, group) {
        var r = await rpc('klil_colors_add', { p_token: tokens().admin, p_name: String(name || ''), p_group: String(group || '') });
        if (r && r.ok) { var l = await rpc('klil_colors_list'); if (l && l.ok && Array.isArray(l.colors) && l.colors.length) colors = l.colors; changed(); }
        return r || { ok: false, reason: 'error' };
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
        // רשימת הבחירה: בלי צבע שסומן "לא לבחירה" (עץ יבוא). find() עדיין מכיר אותו, כדי ששורות קיימות יקבלו מחיר
        list: function () { return sortColors(colors.filter(function (c) { return c.pick !== false; })); },
        all: function () { return sortColors(colors); },
        label: label,
        labelOf: labelOf,
        find: find,
        ofCode: ofCode,
        withColor: withColor,
        group: function (color) { var c = find(color); return c ? c.group : null; },
        groupLabel: function (g) {
            if (GROUP_LABEL[g]) return GROUP_LABEL[g];
            var m = (window.KLIL_PRICE_ITEMS_META || []).find(function (x) { return x && x.key === g; });
            return m ? (m.code + (m.label && m.label !== m.code ? ' ' + m.label : '')) : (g || '');
        },
        lengthsFor: function (profileId) { var a = lengths[String(profileId)]; return a && a.length ? a.slice() : [6]; },
        lengthsMap: function () { return JSON.parse(JSON.stringify(lengths)); },
        saveLengths: saveLengths,
        loadLengths: loadLengths,
        loadCodes: loadCodes,
        saveCodes: saveCodes,
        addColor: addColor,
        perM: function (profileId) { var g = general[String(profileId)]; return g ? g.price_per_m : 0; },
        general: function () { return Object.keys(general).map(function (k) { return Object.assign({ profile_id: k }, general[k]); }); },
        load: load,
        loadGeneral: loadGeneral,
        saveGeneral: saveGeneral,
        deleteGeneral: deleteGeneral
    };

    function start() {
        try { fillDatalist(); } catch (e) {}
        if (window.supabaseClient) { load(); return; }
        var n = 0, t = setInterval(function () { n++; if (window.supabaseClient || n > 40) { clearInterval(t); if (window.supabaseClient) load(); } }, 250);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    // אחרי התחברות (מנהל או לקוח) המחירון הכללי נטען שוב
    window.addEventListener('storage', function (e) {
        if (e && e.key && !/klil_auth_(admin|cust)_token/.test(e.key)) return;
        loadGeneral().then(loadLengths).then(loadCodes).then(changed);
    });
    // שינוי מקודים או מחירון בסיס במכשיר אחר מגיע תוך דקה
    setInterval(function () { if (!document.hidden) loadGeneral().then(loadLengths).then(loadCodes).then(changed); }, 60000);
})(window);
