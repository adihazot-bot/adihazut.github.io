// =========================================================================
// klil-purchase.js — רכש, שמירות מלאי ויציאה ללקוח (קליל גולן)
// * לשונית "🛒 רכש": הזמנות רכש פתוחות, כל ההזמנות, ספקים, ומלאי (במחסן / שמור / פנוי).
// * הזמנת רכש: ספק, סוג (חו"ל / מקומי), מטבע ושער, תאריך צפוי, פריטים מהקטלוג, הובלה, מכס ועלויות נוספות.
// * קליטה: כמות ומשקל בפועל, אפשר חלקית. עלות נחתת לק"ג מחושבת בשרת.
// * בחלון ההזמנה: הזמנת רכש מקומית להזמנה, שמירת מלאי, יציאה ללקוח (חלקית), והרשימות של ההזמנה.
// * יציאה ללקוח היא רישום פנימי של הוצאת מלאי, לא תעודת משלוח רשמית.
// * הכול דרך פונקציות בשרת שבודקות טוקן מנהל (klil_purchase_*, klil_po_*, klil_stock_*, klil_order_*).
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilPurchase && window.KlilPurchase.__init) return;

    var TOKEN_ADMIN = 'klil_auth_admin_token_v1';
    var PO_STATUS = ['טיוטה', 'נשלח לספק', 'אושר ע"י ספק', 'בדרך', 'התקבל חלקית', 'התקבל', 'נסגר ידנית', 'בוטל'];
    var SETTABLE = ['טיוטה', 'נשלח לספק', 'אושר ע"י ספק', 'בדרך', 'בוטל'];
    var OPEN = ['טיוטה', 'נשלח לספק', 'אושר ע"י ספק', 'בדרך', 'התקבל חלקית'];
    var STATE_LABEL = { raw: 'גולמי', painter: 'אצל הצבעי', painted: 'צבוע' };
    var CUR_SIGN = { ILS: '₪', USD: '$', EUR: '€' };

    var st = {
        suppliers: [], pos: [], avail: [], reservations: [],
        loaded: false, loading: false, availLoaded: false, error: '',
        view: 'open', q: '', busy: false, dlg: null, poSort: { k: '', dir: 1 },
        ord: { no: '', res: [], pos: [], ships: [], loaded: false, error: '' },
        sku: { rows: [], reserved: [], loaded: false, loading: false, error: '', sup: '', q: '', onlyNoCat: false, showAll: false, form: null }
    };
    var DELIVER_TO = { business: 'בית העסק', barkan: 'מצבעת ברקן', glossy: 'מצבעת גלוסי', other: 'אחר' };
    function deliverText(p) { var k = p && p.delivery_to || 'business'; return k === 'other' ? (p.delivery_note || '') : DELIVER_TO[k] || DELIVER_TO.business; }
    var PO_CSV_BTN = false; // 24.12 (יורם: "אם אני לא צריך אותו, אז בוא נעיף אותו משם"): כפתור הקובץ לספק (CSV) ירד; הקוד נשאר, true מחזיר אותו
    var SEND_STATUS = ['נשלח לספק', 'אושר ע"י ספק', 'בדרך'];

    // ---------- עזרים ----------
    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function jsq(s) { return esc(String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")); }
    function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
    function r2(v) { return Math.round(num(v) * 100) / 100; }
    function r3(v) { return Math.round(num(v) * 1000) / 1000; }
    function fmt(v, d) { return num(v).toLocaleString('he-IL', { maximumFractionDigits: d == null ? 2 : d }); }
    function money(v, cur) { return (CUR_SIGN[cur] || '') + fmt(v, 2); }
    // 21.12 (יורם): סימן המטבע ליד כל שדה סכום, וגם הסכום בפורמט עם פסיקים מתחתיו
    function curSign(cur) { return CUR_SIGN[cur] || cur || ''; }
    function curInp(key, val, cur) {
        return '<span class="cur-wrap"><span class="cur-sign">' + esc(curSign(cur)) + '</span>' + inp(key, val, 'number', ' step="0.01" min="0"') + '</span>' +
            (num(val) > 0 ? '<span class="cur-fmt">' + esc(money(num(val), cur)) + '</span>' : '');
    }
    function dShort(v) { try { return v ? new Date(v).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''; } catch (e) { return ''; } }
    function todayIso() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
    function toast(msg, type) { try { if (typeof showToast === 'function') showToast(msg, type || 'info'); else alert(msg); } catch (e) {} }
    function normColor(c) { var t = String(c == null ? '' : c).trim().replace(/\s+/g, ' '); return /^(גולמי|ללא|ללא צבע)$/.test(t) ? '' : t; }
    function token() {
        try { var v = window.sessionStorage.getItem(TOKEN_ADMIN); if (v) return v; } catch (e) {}
        try { var w = window.localStorage.getItem(TOKEN_ADMIN); if (w) return w; } catch (e) {}
        return '';
    }
    async function rpc(name, args) {
        var c = window.supabaseClient;
        if (!c || typeof c.rpc !== 'function') return { ok: false, reason: 'no-client' };
        try {
            var r = await c.rpc(name, args);
            if (r.error) return { ok: false, reason: r.error.message || 'error' };
            return r.data || { ok: false, reason: 'empty' };
        } catch (e) { return { ok: false, reason: String(e && e.message || e) }; }
    }
    function reasonText(r) {
        if (/po type must match supplier/.test(String(r && (r.detail || r.reason) || ''))) return 'סוג ההזמנה לא תואם לספק: ספק מקומי רק בהזמנה מקומית, ספק חו"ל רק בהזמנת חו"ל.';
        if (/local po must be ils/.test(String(r && (r.detail || r.reason) || ''))) return 'הזמנה מקומית חייבת להיות בשקלים.';
        if (/abroad po must be usd/.test(String(r && (r.detail || r.reason) || ''))) return 'הזמנת חו"ל חייבת להיות בדולרים.';
        var d = String(r && (r.detail || r.reason) || '');
        if (r && r.reason === 'auth') return 'צריך להתחבר שוב כמנהל';
        if (/missing prices/.test(d)) return 'חסר מחיר בשורות: ' + d.replace(/^.*missing prices:\s*/, '');
        if (/expected date required/.test(d)) return 'חסר תאריך אספקה צפוי';
        if (/delivery place required|delivery_place_chk/.test(d)) return 'בחרת "אחר" באספקה: צריך לרשום את מקום האספקה';
        if (/po needs stock or order/.test(d)) return 'צריך לבחור ייעוד: מלאי או הזמנת לקוח';
        if (/exchange rate required/.test(d)) return 'צריך שער מטבע להזמנה במטבע זר';
        if (/customer link only for local/.test(d)) return 'אפשר לקשר להזמנת לקוח רק הזמנת רכש מקומית';
        if (/supplier required/.test(d)) return 'צריך לבחור ספק';
        if (/no items/.test(d)) return 'אין פריטים בהזמנה';
        if (/bad qty/.test(d)) return 'יש שורה בלי כמות';
        if (/lines locked at sea/.test(d)) return 'ההזמנה סומנה "בים": אי אפשר לשנות ספק, פריטים, כמות, אורך או צבע';
        if (/items locked after receiving/.test(d)) return 'כבר נקלטה סחורה מההזמנה, אי אפשר לשנות פריטים';
        if (/customer link locked/.test(d)) return 'כבר נקלטה סחורה, אי אפשר לשנות את הקישור להזמנת הלקוח';
        if (/already partly received/.test(d)) return 'כבר נקלטה סחורה מההזמנה, אי אפשר לשנות סטטוס או לבטל';
        if (/po is closed/.test(d)) return 'ההזמנה סגורה';
        if (/over received/.test(d)) return 'מנסים לקלוט יותר ממה שנשאר בשורה';
        if (/over ordered/.test(d)) return 'מנסים להוציא יותר ממה שהוזמן בשורה';
        if (/nothing to receive/.test(d)) return 'לא סומנו מוטות לקליטה';
        if (/nothing to ship/.test(d)) return 'לא סומנו מוטות ליציאה';
        if (/order .* not found/.test(d)) return 'ההזמנה לא נמצאה';
        if (/reservation not active/.test(d)) return 'השמירה כבר לא פעילה';
        if (/name required/.test(d)) return 'צריך שם ספק'; if (/delivery address required/.test(d)) return 'צריך לכתוב כתובת אספקה'; if (/delivery locked/.test(d)) return 'כבר נקלטה סחורה, אי אפשר לשנות לאן מספקים'; if (/over_send|already sent to paint/.test(d)) return 'חלק מהשורות כבר נשלחו למצבעה: ' + d;
        if (/missing_supplier_codes/.test(d)) return 'יש שורות בלי מק״ט של הספק (' + d.replace(/^.*missing_supplier_codes:\s*/, '') + '). משלימים במסך מקטי ספקים ואז שולחים.';
        if (r && r.reason === 'reserved') return 'המק״ט ' + (r.code || '') + ' שמור לפרופיל חדש ולא נכנס למיפוי';
        if (r && r.reason === 'dup_supplier_code') return 'מק״ט הספק הזה כבר ממופה אצל אותו ספק ל-' + (r.our_code || '');
        if (r && r.reason === 'bad_weight') return 'המשקל צריך להיות מספר גדול מאפס, בק״ג למטר';
        if (r && r.reason === 'dup_our_code') return 'למק״ט שלנו כבר יש מק״ט אצל אותו ספק: ' + (r.supplier_code || '');
        if (r && r.reason === 'missing') return 'צריך ספק, מק״ט שלנו ומק״ט ספק';
        return d || 'שגיאה';
    }

    // ---------- קטלוג והזמנות מהאתר ----------
    var _cat = null;
    // 24.12 (יורם "המערכת נתקעה"): הקטלוג נבנה מכ-2,000 שורות בדף. הוא נבנה מחדש פעם אחת בכל צעד של הדף, ולא בכל קריאה,
    // כדי שחלון עם הרבה שורות וספקים לא יקפיא את הדף. סימון "לא פעיל" עדיין נכנס מיד, בצעד הבא
    var _catTick = null, _catIdx = null;
    function catalog() {
        if (_catTick) return _catTick;
        var out = catalogRead(), idx = {};
        out.forEach(function (c) { idx[c.id] = c; });
        _catTick = out; _catIdx = idx;
        setTimeout(function () { _catTick = null; _catIdx = null; }, 0);
        return out;
    }
    function catalogRead() {
        var out = [], seen = {};
        document.querySelectorAll('.item-row[data-id]').forEach(function (el) {
            var id = el.getAttribute('data-id');
            if (!id || seen[id]) return; seen[id] = 1;
            out.push({ id: id, cat: el.getAttribute('data-cat') || '', desc: el.getAttribute('data-desc') || '', weight: num(el.getAttribute('data-weight')), inactive: el.getAttribute('data-inactive') === '1',
                    div: el.getAttribute('data-division') === 'windows' ? 'w' : (el.getAttribute('data-division') === 'curtain' ? 'c' : 'p'), series: el.getAttribute('data-series') || '' });
        });
        _cat = out;
        return out;
    }
    function catById(id) { catalog(); return (_catIdx && _catIdx[String(id)]) || null; }
    function catLabel(c) { return c.id + ' · ' + (c.cat || '') + ' · ' + (c.desc || ''); }
    // ---------- מקטי ספקים ----------
    function normCode(v) { return String(v == null ? '' : v).replace(/\s+/g, '').toUpperCase(); }
    var _skuIdx = null;
    function skuIndex() {
        if (_skuIdx) return _skuIdx;
        _skuIdx = {};
        st.sku.rows.forEach(function (r) { _skuIdx[Number(r.supplier_id) + '|' + normCode(r.our_code)] = r; });
        return _skuIdx;
    }
    function itemOurCode(it) { if (it.cat) return normCode(it.cat); var c = catById(it.itemId); return normCode((c && c.cat) || ''); }
    // 24.12 (יורם): ספק שמקבל מק״טים של ספק אחר (ויקי/גואנגיה מקבלת את של אלום גולד). סט אחד של קודים ומשקלים לשניהם
    function codeSrc(supId) { var s = (st.suppliers || []).filter(function (x) { return Number(x.id) === Number(supId); })[0]; return s && s.item_codes_from ? Number(s.item_codes_from) : Number(supId); }
    function skuFor(supId, it) { if (!supId) return null; return skuIndex()[codeSrc(supId) + '|' + itemOurCode(it)] || null; }
    // 24.12 (יורם): משקל אלום גולד, בק״ג למטר, מופיע רק בהזמנת רכש לאלום גולד. משקל הכרטיס של קליל לא משתנה, וגם הסכומים והקליטה נשארים עליו
    var ALUG_ID = 12;
    function isAlug(supId) { return !!supId && codeSrc(supId) === ALUG_ID; }
    function supKgM(supId, it) { if (!isAlug(supId)) return 0; var sk = skuFor(supId, it); return sk ? num(sk.supplier_weight_kg_m) : 0; }
    function supLineKg(supId, it) { return r3(supKgM(supId, it) * num(it.length || 6) * num(it.qty)); }
    // 24.12 (יורם "לפי אלום גולד"): מחיר לק״ג בהזמנה לאלום גולד מחושב לפי המשקל שלהם. לשאר הספקים לפי המשקל שלנו, כמו היום
    function billKg(supId, it) { return isAlug(supId) ? supLineKg(supId, it) : lineKg(it); }
    function hasPrice(x) {
        return [x.price, x.unit_price, x.price_per_kg].some(function (v) { return v !== '' && v != null && isFinite(Number(v)); });
    }
    function poOpenGaps(p) { // מה חסר כדי לפתוח הזמנת רכש / לשלוח לספק
        var g = [], noPrice = (p.items || []).map(function (x, i) { return hasPrice(x) ? null : (x.cat || ('שורה ' + (i + 1))); }).filter(Boolean);
        if (noPrice.length) g.push('מחיר ב-' + noPrice.join(', '));
        if (!p.expected_date) g.push('תאריך אספקה צפוי');
        if (!p.customer_order_number && !(p.for_stock || p.purpose === 'stock')) g.push('ייעוד: מלאי או הזמנת לקוח');
        return g;
    }
    function poMissing(supId, items) {
        if (!st.sku.loaded || !supId) return [];
        return (items || []).filter(function (it) { return !skuFor(supId, it); }).map(function (it) { return it.cat || it.itemId; });
    }
    async function loadSku() {
        if (st.sku.loading) return;
        st.sku.loading = true;
        var r = await rpc('klil_sku_list', { p_token: token() });
        st.sku.loading = false;
        if (!r || !r.ok) { st.sku.error = reasonText(r); renderTab(); return; }
        st.sku.rows = r.rows || []; st.sku.reserved = r.reserved || []; st.sku.loaded = true; st.sku.error = ''; _skuIdx = null;
        renderTab(); renderDlg();
    }
    function findCat(text) {
        var t = String(text || '').trim();
        if (!t) return null;
        var head = t.split('·')[0].trim();
        var c = catById(head);
        if (c) return c;
        var low = t.toLowerCase(), list = catalog();
        for (var i = 0; i < list.length; i++) if ((list[i].cat || '').toLowerCase() === low) return list[i];
        return null;
    }
    // מחיר בשורה: למוט (unit_price) או לק"ג (price_per_kg). price ישן = למוט
    function linePrice(it) {
        if (it.price_per_kg != null && it.price_per_kg !== '') return { v: num(it.price_per_kg), kg: true };
        var u = it.unit_price != null && it.unit_price !== '' ? it.unit_price : it.price;
        return u != null && u !== '' ? { v: num(u), kg: false } : null;
    }
    function priceText(it, cur) { var p = linePrice(it); return p ? money(p.v, cur) + (p.kg ? ' לק״ג' : ' למוט') : ''; }
    function lineKg(it) { var c = catById(it.itemId); var w = c ? c.weight : 0; return r3(w * num(it.qty) * num(it.length || 6) / 6); }
    function orders() {
        try { return (typeof ordersRepository !== 'undefined' && Array.isArray(ordersRepository)) ? ordersRepository : []; } catch (e) { return []; }
    }
    function findOrder(no) {
        var n = String(no || '').trim().toUpperCase();
        if (!n) return null;
        if (/^\d+$/.test(n)) n = 'KG-' + n;
        var list = orders();
        for (var i = 0; i < list.length; i++) if (String(list[i].orderNumber || '').toUpperCase() === n) return list[i];
        return null;
    }
    function orderCustomer(o) { return o ? (o.businessName || o.clientLabel || o.customerUsername || '') : ''; }
    function lineColor(o, it) { return normColor(it.color || (o && o.defaultColor) || ''); }
    function orderLines(o) {
        return (o && o.items || []).map(function (it) {
            return { itemId: String(it.itemId || ''), cat: it.cat || '', desc: it.desc || '', qty: num(it.qty), length: num(it.length) || 6, color: '', ocolor: lineColor(o, it), price: '', ptype: 'unit' };
        });
    }
    function pickableOrders() {
        return orders().filter(function (x) {
            return !x.deletedAt && !x.deleted && ['סופק', 'בוטל', 'בוטלה'].indexOf(String(x.status || '')) < 0;
        }).slice(-120).reverse();
    }

    // ---------- טעינה ----------
    async function refresh() {
        // 21.12: אם טעינה כבר רצה (למשל רענון אוטומטי), לא לוותר על הטעינה שאחרי שמירה, אלא לטעון שוב כשהיא נגמרת
        if (st.loading) { st.reloadAgain = true; return; }
        st.loading = true; st.error = ''; renderTab();
        var r = await rpc('klil_purchase_list', { p_token: token() });
        st.loading = false;
        if (st.reloadAgain) { st.reloadAgain = false; setTimeout(refresh, 0); }
        if (!r || !r.ok) { st.error = reasonText(r); renderTab(); return; }
        st.suppliers = r.suppliers || []; st.pos = r.pos || []; st.loaded = true;
        renderTab(); renderDlg();
        loadAvail(); loadSku(); loadSupColors();
    }
    async function loadAvail() {
        var r = await rpc('klil_stock_available_list', { p_token: token() });
        if (!r || !r.ok) return false;
        st.avail = r.rows || []; st.reservations = r.reservations || []; st.availLoaded = true;
        renderTab(); renderDlg();
        // 24.12: מסך המלאי מצייר את כל הפרופילים. מציירים אותו רק כשהוא פתוח, אחרת זה מקפיא חלונות אחרים
        try { var inv = document.getElementById('mgrTabInventory'); if (inv && inv.offsetParent !== null && inv.style.display !== 'none' && window.KlilInventory && typeof window.KlilInventory.render === 'function') window.KlilInventory.render(); } catch (e) {}
        return true;
    }
    async function loadOrder(no) {
        if (!no) return;
        // 24.12: שלוש הקריאות יחד ולא אחת אחרי השנייה
        var all = await Promise.all([rpc('klil_order_purchase', { p_token: token(), p_order: no }), rpc('klil_order_shipments', { p_token: token(), p_order: no }), rpc('klil_order_line_short', { p_token: token(), p_order: no })]);
        var a = all[0], b = all[1], c = all[2];
        if (st.ord.no !== no) return;
        if (!a || !a.ok) { st.ord.error = reasonText(a); st.ord.loaded = true; injectOrderPanel(true); return; }
        st.ord.error = '';
        st.ord.res = a.reservations || []; st.ord.pos = a.pos || [];
        st.ord.ships = (b && b.ok) ? (b.rows || []) : [];
        st.ord.lines = (c && c.ok) ? (c.lines || []) : [];
        st.ord.manualKg = (c && c.ok && c.actualKg != null) ? num(c.actualKg) : null;
        st.ord.loaded = true;
        injectOrderPanel(true); fillPaintBack(); renderDlg();
    }
    function availRow(pid, len, state, color) {
        for (var i = 0; i < st.avail.length; i++) {
            var a = st.avail[i];
            if (String(a.profile_id) === String(pid) && num(a.length_m) === num(len || 6) && a.state === state && (a.color || '') === (color || '')) return a;
        }
        return null;
    }
    // סיכום לפי פרופיל + אורך (גולמי + צבוע, בלי אצל הצבעי) — למסך המלאי
    function reservedFor(pid, len) {
        var t = 0;
        st.avail.forEach(function (a) {
            if (String(a.profile_id) === String(pid) && num(a.length_m) === num(len || 6) && a.state !== 'painter') t += num(a.reserved);
        });
        return r2(t);
    }
    function poByNumber(no) { for (var i = 0; i < st.pos.length; i++) if (st.pos[i].po_number === no) return st.pos[i]; return null; }
    function supplierById(id) { for (var i = 0; i < st.suppliers.length; i++) if (Number(st.suppliers[i].id) === Number(id)) return st.suppliers[i]; return null; }
    function receivedPerLine(po) {
        var out = {};
        (po.received_items || []).forEach(function (x) { var k = x.line != null ? x.line : -1; out[k] = (out[k] || 0) + num(x.qty); });
        return out;
    }
    function poQty(po) { return (po.items || []).reduce(function (t, x) { return t + num(x.qty); }, 0); }
    function poGot(po) { return (po.received_items || []).reduce(function (t, x) { return t + num(x.qty); }, 0); }
    function isLate(po) { return OPEN.indexOf(po.status) >= 0 && po.expected_date && po.expected_date < todayIso(); }

    // ---------- ספקים ----------
    function openSupplier(id) {
        var s = id ? supplierById(id) : null;
        st.dlg = { kind: 'supplier', s: s ? JSON.parse(JSON.stringify(s)) : { name: '', origin: 'local', country: 'ישראל', currency: 'ILS', active: true } };
        renderDlg();
        if (s) { var d0 = st.dlg; rpc('klil_supplier_bank_get', { p_token: token(), p_supplier: s.id }).then(function (r) {
            if (st.dlg !== d0) return;
            d0.bank = r && r.ok ? { bank_name: r.bank_name, swift: r.swift, account: r.account, updated_at: r.updated_at, updated_by: r.updated_by } : { err: reasonText(r) };
            d0.bank0 = d0.bank.err ? null : { bank_name: d0.bank.bank_name || '', swift: d0.bank.swift || '' }; renderDlg(); }); }
    }
    async function saveSupplier() {
        var d = st.dlg; if (!d || st.busy) return;
        if (!String(d.s.name || '').trim()) { toast('צריך שם ספק', 'error'); return; }
        st.busy = true; renderDlg();
        var r = await rpc('klil_supplier_save', { p_token: token(), p: d.s });
        st.busy = false;
        if (!r || !r.ok) { toast('הספק לא נשמר: ' + reasonText(r), 'error'); renderDlg(); return; }
        var b = d.bank;
        if (b && !b.err && d.bank0 && (String(b.bank_name || '') !== d.bank0.bank_name || String(b.swift || '') !== d.bank0.swift || String(b.newAccount || '').trim())) {
            var acct = String(b.newAccount || '').trim() || String(b.account || '');
            var rb = await rpc('klil_supplier_bank_set', { p_token: token(), p_supplier: r.id, p_bank: String(b.bank_name || '').trim() || null, p_swift: String(b.swift || '').trim() || null, p_account: acct || null });
            if (!rb || !rb.ok) { toast('הספק נשמר, אבל פרטי הבנק לא: ' + reasonText(rb), 'error'); renderDlg(); return; }
        }
        st.dlg = null; renderDlg(); toast('הספק נשמר', 'success'); refresh();
    }

    // ---------- הזמנת רכש ----------
    // 24.12 (יורם: "זה נתון שהוא צריך לבוא אוטומטית"): שער יציג של בנק ישראל להזמנת רכש חדשה בדולר או ביורו.
    // רק לטיוטה חדשה ורק כשהשדה ריק; שער שנשמר בהזמנה לא משתנה. אם לא נמשך, כתוב ליד השדה ומקלידים ידנית
    function loadBoi(tries) { // 24.12: השער נמשך דרך השרת של אסקור (בנק ישראל לא עונה לדפדפן ישירות)
        tries = tries || 0;
        if (!tries && st.boi && (st.boi.loading || (st.boi.rates && Date.now() - st.boi.at < 30 * 60000))) return;
        st.boi = { loading: true, rates: st.boi && st.boi.rates, at: 0, err: '' };
        rpc('klil_boi_rate', { p_token: token() }).then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.reason) || 'error');
            var rates = {};
            ['USD', 'EUR'].forEach(function (k) { var x = r.rates && r.rates[k]; if (x && Number(x.v) >= 2 && Number(x.v) <= 6 && x.date) rates[k] = { v: Number(x.v), date: String(x.date).slice(0, 10) }; });
            if (!rates.USD && !rates.EUR) {
                if (r.pending && tries < 6) { setTimeout(function () { loadBoi(tries + 1); }, 2000); return 'wait'; } // השרת שאל את בנק ישראל, התשובה בדרך
                throw new Error(r.error || 'אין שער');
            }
            st.boi = { loading: false, rates: rates, at: Date.now(), err: '' };
        }).catch(function (e) {
            st.boi = { loading: false, rates: null, at: Date.now(), err: String(e && e.message || e) };
        }).then(function (w) { if (w === 'wait') return; if (st.dlg && st.dlg.kind === 'po') { autoRate(); renderDlg(); } });
    }
    function autoRate() { // ממלא שער יציג בטיוטה חדשה כשהשדה ריק או מולא קודם אוטומטית; מחזיר true אם שינה
        var d = st.dlg; if (!d || d.kind !== 'po' || d.locked || d.p.id || d.rateTouched) return false;
        var cur = d.p.currency; if (cur !== 'USD' && cur !== 'EUR') return false;
        var auto = d.rateAuto && d.rateAuto.cur === cur && num(d.p.exchange_rate) === d.rateAuto.v;
        if (d.p.exchange_rate !== '' && d.p.exchange_rate != null && !d.rateAuto) return false;
        if (auto) return false;
        var r = st.boi && st.boi.rates && st.boi.rates[cur];
        if (!r) { if (!st.boi || (!st.boi.loading && !st.boi.err)) loadBoi(); if (d.rateAuto) { d.p.exchange_rate = ''; d.rateAuto = null; return true; } return false; }
        d.p.exchange_rate = r.v; d.rateAuto = { cur: cur, v: r.v, date: r.date };
        return true;
    }
    function rateHint(p, d) {
        if (p.currency !== 'USD' && p.currency !== 'EUR') return '';
        if (d.rateAuto && d.rateAuto.cur === p.currency && num(p.exchange_rate) === d.rateAuto.v) {
            var dt = d.rateAuto.date.split('-'); return '<div class="muted" style="font-size:12px">הבנק המרכזי האירופי ' + esc(dt[2] + '.' + dt[1] + '.' + dt[0]) + ' (אפשר לתקן ביד)</div>';
        }
        if (d.p.id || d.locked || d.rateTouched) return '';
        if (st.boi && st.boi.loading) return '<div class="muted" style="font-size:12px">מושך שער…</div>';
        if (st.boi && st.boi.err) return '<div class="warn" style="font-size:12px;padding:2px 6px">לא נמשך שער. יש להקליד את השער.</div>';
        return '';
    }
    function blankPo() {
        var s = st.suppliers.filter(function (x) { return x.active !== false; })[0] || {};
        return { id: null, supplier_id: s.id || '', po_type: s.origin || 'local', currency: s.currency || 'ILS', exchange_rate: '',
                 expected_date: '', customer_order_number: '', purpose: '', delivery_to: 'business', delivery_note: '', items: [], freight_cost: '', customs_cost: '', other_costs: '', notes: '' };
    }
    function openPo(no, fromOrder) {
        var po = no ? poByNumber(no) : null;
        var p = po ? JSON.parse(JSON.stringify(po)) : blankPo();
        p.items = (p.items || []).map(function (it) {
            var lp = linePrice(it), x = Object.assign({}, it);
            delete x.unit_price; delete x.price_per_kg;
            x.price = lp ? lp.v : ''; x.ptype = lp && lp.kg ? 'kg' : 'unit';
            return x;
        });
        // ייעוד: כל הזמנת רכש, מקומית או חו"ל, היא למלאי או להזמנת לקוח
        if (po) p.purpose = po.customer_order_number ? 'order' : (po.for_stock ? 'stock' : '');
        if (!po && fromOrder) {
            var o = findOrder(fromOrder);
            var local = st.suppliers.filter(function (x) { return x.active !== false && x.origin === 'local'; })[0];
            if (local) { p.supplier_id = local.id; p.currency = local.currency || 'ILS'; }
            p.po_type = 'local';
            p.customer_order_number = o ? o.orderNumber : String(fromOrder);
            p.purpose = 'order';
            if (o) p.items = orderLines(o);
        }
        var wl = !!(po && (poWork(po) || piGate(po))), gate = !!(po && piGate(po));
        st.dlg = { kind: 'po', p: p, locked: !!(po && (po.received_items || []).length) || wl, work: wl, gate: gate, add: '' };
        // 22.12 (יורם): הזמנה שסומנה "בים" - הסחורה כבר במכולה. נעולים ספק ושורות (פריט, כמות, אורך, צבע); מחיר נשאר פתוח לחשבונית
        st.dlg.sea = !st.dlg.locked && !!(po && (po.sea_items || []).length);
        if (!st.loaded) refresh();
        renderDlg();
    }
    // 24.12 (יורם "אני רוצה לקבוע ממי להזמין את החומר"): הזמנות רכש לחוסרים מתוך הזמנת לקוח.
    // רק הכמות החסרה, אחרי מלאי פנוי ומה שכבר בהזמנות רכש פתוחות להזמנה הזו. הספק נבחר בכל שורה מתוך הספקים שיש להם קוד לפרופיל;
    // כשיש ספק אחד הוא מסומן מראש. כלום לא נפתח לפני אישור, ואז נפתחת טיוטה לכל ספק, אחת אחרי השנייה, בחלון הרגיל של הזמנת רכש
    function queueCloseOk() { // 24.12: סגירת טיוטה מהחוסרים בלי שמירה לא מוותרת בשקט על הטיוטות הבאות
        var d = st.dlg; if (!d || d.kind !== 'po' || !d.queue || !d.queue.length) return true;
        var names = d.queue.map(function (q) { var s = supplierById(q.sup); return s ? s.name : ''; }).filter(Boolean).join(', ');
        return window.confirm('לסגור בלי לשמור? גם הטיוטות הבאות לא ייפתחו: ' + names + '. אפשר לפתוח אותן שוב מהכפתור "הזמנות רכש לחוסרים".');
    }
    function poRequired(p, d) { // מה חסר לשמירה. sel = קטע מתוך onchange של השדה, כדי למצוא אותו בחלון
        var out = [], add = function (sel, label) { out.push({ sel: sel, label: label }); };
        if (!p.supplier_id) add("'p.supplier_id'", 'ספק');
        if (p.currency !== 'ILS' && !(num(p.exchange_rate) > 0)) add("'p.exchange_rate'", 'שער ' + (p.currency || ''));
        if (!p.expected_date) add("'p.expected_date'", 'תאריך אספקה צפוי');
        if (p.purpose !== 'stock' && p.purpose !== 'order') add("'p.purpose'", 'ייעוד');
        if (p.purpose === 'order' && !String(p.customer_order_number || '').trim()) add("'p.customer_order_number'", 'הזמנת לקוח');
        if (p.delivery_to === 'other' && !String(p.delivery_note || '').trim()) add("'p.delivery_note'", 'מקום אספקה');
        if (d.sea) return out;
        (p.items || []).forEach(function (x, i) {
            var nm = x.cat || ('שורה ' + (i + 1));
            if (!(num(x.qty) > 0)) add('KlilPurchase.item(' + i + ",'qty'", 'כמות ב-' + nm);
            if (!p.id && !hasPrice(x)) add('KlilPurchase.item(' + i + ",'price'", 'מחיר ב-' + nm);
            if (x.coat === 'c' && !String(x.color || '').trim()) add('KlilPurchase.item(' + i + ",'color'", 'צבע ב-' + nm);
        });
        return out;
    }
    function markMissing(list) {
        var box = document.querySelector('#klilPurDlg .box'); if (!box) return;
        box.querySelectorAll('.req-bad').forEach(function (e) { e.classList.remove('req-bad'); });
        var els = Array.prototype.slice.call(box.querySelectorAll('[onchange]')), first = null;
        list.forEach(function (x) {
            var e = els.filter(function (el) { return String(el.getAttribute('onchange')).indexOf(x.sel) >= 0; })[0];
            if (e) { e.classList.add('req-bad'); if (!first) first = e; }
        });
        if (first) {
            try { first.scrollIntoView({ block: 'center' }); } catch (e) {}
            try { first.focus({ preventScroll: true }); } catch (e) {}
        }
    }
    function shortSups(it) {
        var code = itemOurCode(it), idx = skuIndex(); // קוד אחד לשורה, בלי לבנות את הקטלוג מחדש לכל ספק
        return (st.suppliers || []).filter(function (s) { return s.active !== false && idx[codeSrc(s.id) + '|' + code]; });
    }
    function waitFor(test, ms) { // מחכה לטעינה שכבר רצה (רענון אוטומטי או טעינת מקטי ספקים)
        return new Promise(function (res) {
            var t0 = Date.now();
            (function tick() { if (test() || Date.now() - t0 > ms) return res(test()); setTimeout(tick, 150); })();
        });
    }
    function onPoForLine(it) { return poOpenFor(st.ord.pos, it); }
    function poOpenFor(pos, it) { // כמה כבר בהזמנות רכש פתוחות להזמנה הזו ועוד לא התקבל
        var t = 0;
        (pos || []).forEach(function (po) {
            if (['בוטל', 'בוטלה'].indexOf(String(po.status || '')) >= 0) return;
            var got = receivedPerLine(po);
            (po.items || []).forEach(function (x, j) {
                if (String(x.itemId) === String(it.itemId) && num(x.length || 6) === num(it.length || 6)) t += Math.max(0, num(x.qty) - num(got[j] || 0));
            });
        });
        return r2(t);
    }
    // 27.12 (יורם): כפתור הרכש בהזמנה. כל עוד שורה כלשהי לא מכוסה (לא שמור לה מלאי ואין לה הזמנת רכש פתוחה), בכל סטטוס,
    // הכפתור הוא "הזמנות רכש לחוסרים" כמו היום. כשהכול הוזמן או טופל, באותו מקום "רכש להזמנה", לצפייה בלבד.
    // הכיסוי מחושב כמו בחלון החוסרים עצמו, כדי ששני המקומות יסכימו תמיד
    async function coverage(no) {
        var o = findOrder(no); if (!o) return { ok: false };
        var all = await Promise.all([rpc('klil_order_purchase', { p_token: token(), p_order: o.orderNumber }), rpc('klil_order_line_short', { p_token: token(), p_order: o.orderNumber })]);
        var a = all[0], c = all[1];
        if (!a || !a.ok || !c || !c.ok) return { ok: false };
        var pos = a.pos || [], uncovered = 0;
        orderLines(o).forEach(function (it, i) {
            var sv = (c.lines || []).filter(function (l) { return Number(l.i) === i; })[0] || {};
            var short = sv.short != null ? num(sv.short) : num(it.qty);
            if (r2(short - poOpenFor(pos, it)) > 0) uncovered++;
        });
        return { ok: true, uncovered: uncovered, pos: pos };
    }
    async function openOrderPo(no) {
        st.dlg = { kind: 'orderpo', orderNo: no, loading: true, pos: [] }; renderDlg();
        var d = st.dlg;
        try {
            var cv = await coverage(no);
            if (st.dlg !== d) return; // נסגר בינתיים
            if (!cv.ok) throw new Error('הנתונים לא נטענו');
            d.loading = false; d.pos = cv.pos; d.uncovered = cv.uncovered;
        } catch (e) { if (st.dlg !== d) return; d.loading = false; d.err = String(e && e.message || e); }
        renderDlg();
    }
    function orderPoHtml() {
        var d = st.dlg, h = '<h3>רכש להזמנה · ' + esc(d.orderNo) + '</h3>';
        if (d.loading) return h + '<div class="muted">טוען את הזמנות הרכש של ההזמנה…</div>';
        if (d.err) return h + '<div class="warn">החלון לא נטען: ' + esc(d.err) + '</div>';
        if (d.uncovered > 0) h += '<div class="warn">בהזמנה יש ' + d.uncovered + ' שורות שעוד לא מכוסות. אפשר להזמין אותן בכפתור "הזמנות רכש לחוסרים" בטופס ההזמנה.</div>';
        if (!d.pos.length) return h + '<div class="empty">לא נפתחו הזמנות רכש להזמנה הזו. כל השורות מכוסות במלאי ששמור לה.</div>';
        d.pos.forEach(function (po) {
            var got = receivedPerLine(po);
            h += '<div style="margin:10px 0 4px;color:#002060"><b>' + esc(po.po_number || '') + '</b> · ' + esc(po.supplier_name || '') + ' · ' + esc(po.status || '') + '</div>' +
                '<table><thead><tr><th>פרופיל</th><th>אורך</th><th>צבע</th><th>הוזמן</th><th>הגיע</th><th>חסר</th></tr></thead><tbody>';
            (po.items || []).forEach(function (x, j) {
                var q = num(x.qty), g = num(got[j] || 0), miss = Math.max(0, r2(q - g));
                h += '<tr><td><b>' + esc(x.cat || '') + '</b> ' + esc(x.desc || '') + '</td><td>' + fmt(num(x.length || 6), 2) + '</td><td>' + esc(x.color || '') + '</td><td>' + fmt(q, 0) + '</td><td>' + fmt(g, 0) + '</td><td>' + (miss > 0 ? fmt(miss, 0) : '') + '</td></tr>';
            });
            h += '</tbody></table>';
        });
        return h;
    }
    async function openShort(no) {
        if (st.dlg && st.dlg.kind === 'short' && st.dlg.loading) return;
        var o = findOrder(no);
        if (!o) { toast('ההזמנה ' + no + ' לא נמצאה ברשימת ההזמנות. רענן את הדף ונסה שוב.', 'error'); return; }
        // 24.12 (יורם "הכפתור לא נפתח"): החלון נפתח מיד עם "טוען", וכל תקלה נכתבת בו. אף פעם לא שקט
        st.dlg = { kind: 'short', orderNo: o.orderNumber, loading: true, lines: [] }; renderDlg();
        await new Promise(function (r) { (window.requestAnimationFrame || setTimeout)(function () { setTimeout(r, 0); }); }); // לתת לדפדפן לצייר את "טוען" לפני העבודה
        try {
            if (!st.loaded) { await refresh(); await waitFor(function () { return st.loaded; }, 15000); }
            if (!st.loaded) throw new Error('הספקים לא נטענו' + (st.error ? ': ' + st.error : ''));
            if (!st.sku.loaded) { loadSku(); await waitFor(function () { return st.sku.loaded || !!st.sku.error; }, 20000); }
            if (!st.sku.loaded) throw new Error('מקטי הספקים לא נטענו' + (st.sku.error ? ': ' + st.sku.error : ''));
            st.ord = { no: o.orderNumber, res: [], pos: [], ships: [], loaded: false, error: '' };
            await loadOrder(o.orderNumber);
            if (st.ord.error) throw new Error('נתוני ההזמנה לא נטענו: ' + st.ord.error);
            if (!st.dlg || st.dlg.kind !== 'short' || st.dlg.orderNo !== o.orderNumber) return; // נסגר בינתיים
            buildShort(o);
        } catch (e) {
            if (st.dlg && st.dlg.kind === 'short') { st.dlg.loading = false; st.dlg.err = String(e && e.message || e); renderDlg(); }
            else toast('הזמנות רכש לחוסרים: ' + String(e && e.message || e), 'error');
        }
    }
    function buildShort(o) {
        var lines = orderLines(o).map(function (it, i) {
            var sv = (st.ord.lines || []).filter(function (l) { return Number(l.i) === i; })[0] || {};
            var short = sv.short != null ? num(sv.short) : num(it.qty);
            var free = Math.max(0, num(sv.freePainted)) + Math.max(0, num(sv.freeRaw));
            var onPo = onPoForLine(it);
            var need = Math.max(0, r2(short - onPo)); // מה שעוד לא מכוסה בהזמנות רכש להזמנה הזו
            var buy = Math.max(0, r2(need - free));
            var sups = shortSups(it);
            // 24.12 (יורם "שלא יבחר... כי זה עלול להטעות"): אף ספק לא נבחר מראש, גם כשיש רק אחד
            // 24.12 (יורם "רובריקה פתוחה... קיים במלאי... ובכל זאת להזמין"): שורה שהמלאי מכסה כולה מתחילה ב"קיים במלאי", ואפשר לבחור ספק במקומו
            var inStock = need > 0 && free >= need;
            return { i: i, it: it, short: short, free: free, onPo: onPo, need: need, buy: inStock ? need : buy, sups: sups, sup: inStock ? 'stock' : '', stock: inStock };
        });
        st.dlg = { kind: 'short', orderNo: o.orderNumber, lines: lines, all: '' };
        renderDlg();
    }
    function shortHtml() {
        var d = st.dlg, b = st.busy ? ' disabled' : '';
        var h = '<h3>הזמנות רכש לחוסרים · ' + esc(d.orderNo) + '</h3>';
        if (d.loading) return h + '<div class="muted">טוען את החוסרים, המלאי ומקטי הספקים…</div>';
        if (d.err) return h + '<div class="warn">החלון לא נטען: ' + esc(d.err) + '</div><div class="u-bar" style="margin-top:10px"><button class="u-btn go" onclick="KlilPurchase.shortPo(\'' + jsq(d.orderNo) + '\')">נסה שוב</button><button class="u-btn" onclick="KlilPurchase.close()">סגור</button></div>';
        var need = d.lines.filter(function (l) { return l.need > 0; });
        if (!need.length) return h + '<div class="empty">אין מה להזמין: כל השורות מכוסות בהזמנות רכש פתוחות להזמנה הזו.</div>' +
            '<div class="u-bar" style="margin-top:10px"><button class="u-btn" onclick="KlilPurchase.close()">סגור</button></div>';
        var all = {};
        need.forEach(function (l) { l.sups.forEach(function (s) { all[s.id] = s; }); });
        var allIds = Object.keys(all);
        h += '<div class="muted" style="margin-bottom:6px">בוחרים ספק בכל שורה. שורה שהמלאי מכסה מסומנת "קיים במלאי" ולא תוזמן, אלא אם בוחרים לה ספק. אחרי "פתח טיוטות" תיפתח טיוטה לכל ספק בחלון הזמנת הרכש הרגיל, ושם משלימים מחיר ותאריך ושומרים.</div>';
        if (allIds.length > 1) h += '<div class="u-bar" style="margin-bottom:6px"><span>ספק לכל השורות שאפשר:</span><select id="klilShortAll" onchange="KlilPurchase.shortAll(this.value)"><option value="">בחר ספק</option>' +
            allIds.map(function (id) { return '<option value="' + esc(id) + '">' + esc(all[id].name) + '</option>'; }).join('') + '</select></div>';
        h += '<div class="wrap"><table><thead><tr><th>#</th><th>מק״ט</th><th>תיאור</th><th>אורך</th><th>צבע</th><th>חסר</th><th>מלאי פנוי</th><th>כבר בהזמנות רכש</th><th>להזמין</th><th>ספק</th></tr></thead><tbody>' +
            d.lines.map(function (l, n) {
                var it = l.it, fromStock = l.sup === 'stock', open = l.need > 0 && !fromStock;
                var miss = !!d.touched && open && l.buy > 0 && l.sups.length && !l.sup, dim = l.need > 0 ? (miss ? ' style="background:#fef2f2"' : '') : ' style="opacity:.55"';
                var sel = l.need <= 0 ? '—' : !l.sups.length ? (l.stock ? '<b style="color:#15803d">קיים במלאי</b> <span class="muted">(אין לאף ספק קוד לפרופיל)</span>' : '<span class="warn">אין לאף ספק קוד לפרופיל</span>') :
                    '<select onchange="KlilPurchase.shortSet(' + n + ', this.value)"' + b + (miss ? ' style="border:2px solid #dc2626"' : fromStock ? ' style="border:2px solid #15803d;color:#15803d;font-weight:bold"' : '') + '>' +
                    (l.stock ? '<option value="stock"' + (fromStock ? ' selected' : '') + '>קיים במלאי</option>' : '<option value="">בחר ספק</option>') + l.sups.map(function (s) {
                        return '<option value="' + esc(s.id) + '"' + (String(s.id) === l.sup ? ' selected' : '') + '>' + esc(s.name) + '</option>';
                    }).join('') + '</select>';
                var full = !l.stock && l.free > 0 && open && l.buy < l.need ? ' <button type="button" class="u-btn" style="padding:1px 6px;font-size:11px" title="להזמין מהספק גם את מה שיש במלאי" onclick="KlilPurchase.shortQty(' + n + ',' + l.need + ')"' + b + '>הכול: ' + fmt(l.need, 0) + '</button>' : '';
                var q = fromStock ? '<span class="muted">מהמלאי</span>' : open ? '<input type="number" min="0" step="1" style="width:64px" value="' + esc(l.buy) + '" onchange="KlilPurchase.shortQty(' + n + ', this.value)"' + b + '>' + full : '0';
                return '<tr' + dim + '><td class="num">' + (n + 1) + '</td><td>' + esc(it.cat) + '</td><td>' + esc(it.desc) + '</td><td class="num">' + fmt(it.length, 1) + '</td><td>' + esc(it.ocolor || '') + '</td>' +
                    '<td class="num">' + fmt(l.short, 0) + '</td><td class="num">' + fmt(l.free, 0) + '</td><td class="num">' + fmt(l.onPo, 0) + '</td><td class="num">' + q + '</td><td>' + sel + '</td></tr>';
            }).join('') + '</tbody></table></div>';
        var groups = shortGroups(d);
        h += '<div class="muted" style="margin-top:6px">' +
            (groups.list.length ? 'ייפתחו ' + groups.list.length + ' טיוטות: ' + groups.list.map(function (g) { var s = supplierById(g.sup); return esc(s ? s.name : g.sup) + ' (' + g.items.length + ')'; }).join(', ') : '') + '</div>';
        return h + '<div class="u-bar" style="margin-top:10px"><button class="u-btn go" onclick="KlilPurchase.shortGo()"' + b + '>פתח טיוטות</button>' +
            '<button class="u-btn" onclick="KlilPurchase.close()"' + b + '>ביטול</button>' +
            (groups.miss ? (d.touched ? '<span style="color:#b91c1c;font-weight:bold">חסר ספק ב-' + groups.miss + ' שורות (מסומנות באדום)</span>' : '<span class="muted">בוחרים ספק ב-' + groups.miss + ' שורות</span>') : '') + '</div>';
    }
    function shortGroups(d) {
        var by = {}, order = [], miss = 0;
        d.lines.forEach(function (l) {
            if (l.sup === 'stock' || !(l.need > 0) || !(l.buy > 0) || !l.sups.length) return;
            if (!l.sup) { miss++; return; }
            if (!by[l.sup]) { by[l.sup] = []; order.push(l.sup); }
            by[l.sup].push(Object.assign({}, l.it, { qty: l.buy }));
        });
        return { miss: miss, list: order.map(function (k) { return { sup: k, items: by[k] }; }) };
    }
    function openQueued(q, orderNo, n, of) {
        var s = supplierById(q.sup) || {}, p = blankPo();
        p.supplier_id = s.id; p.po_type = s.origin || 'local'; p.currency = s.origin === 'local' ? 'ILS' : (s.currency || 'USD');
        p.customer_order_number = orderNo; p.purpose = 'order'; p.items = q.items.map(function (x) { return Object.assign({}, x); });
        return { kind: 'po', p: p, locked: false, add: '', queueInfo: { order: orderNo, n: n, of: of, name: s.name || '' } };
    }
    function poCalc(p) {
        var priced = p.items.length > 0 && p.items.every(function (x) { return x.price !== '' && x.price != null && isFinite(Number(x.price)); });
        var total = priced ? r2(p.items.reduce(function (t, x) { return t + (x.ptype === 'kg' ? billKg(p.supplier_id, x) : num(x.qty)) * num(x.price); }, 0)) : num(p.total_amount);
        var rate = p.currency === 'ILS' ? 1 : num(p.exchange_rate);
        var kg = r3(p.items.reduce(function (t, x) { return t + lineKg(x); }, 0));
        // הובלה ימית והובלה יבשתית במטבע ההזמנה, מומרות בשער ההזמנה כמו הסחורה
        // מכס תמיד בשקלים
        var extras = r2(num(p.freight_cost) + num(p.other_costs));
        var landed = rate ? r2((total + extras) * rate + num(p.customs_cost)) : 0;
        return { priced: priced, total: total, extras: extras, all: r2(total + extras), rate: rate, kg: kg, landed: landed, perKg: kg > 0 && landed ? r3(landed / kg) : 0 };
    }
    // 20.12 (יורם): סכום אחד להזמנה מתחלק בין השורות לפי משקל (אותו מחיר לק״ג לכל שורה בלי מחיר), כדי שלכל שורה תהיה עלות
    function splitPlan(p) {
        var items = p.items || [], free = items.filter(function (x) { return !(x.price !== '' && x.price != null && isFinite(Number(x.price))); });
        if (!free.length || !(num(p.total_amount) > 0)) return { n: 0 };
        var priced = items.filter(function (x) { return free.indexOf(x) < 0; }).reduce(function (t, x) { return t + (x.ptype === 'kg' ? billKg(p.supplier_id, x) : num(x.qty)) * num(x.price); }, 0);
        var rest = num(p.total_amount) - priced, noKg = free.filter(function (x) { return !(billKg(p.supplier_id, x) > 0); });
        if (noKg.length) return { err: 'אי אפשר לחלק את הסכום לפי משקל: אין ' + (isAlug(p.supplier_id) ? 'משקל אלום גולד' : 'משקל') + ' ל-' + noKg.map(function (x) { return x.cat || x.itemId; }).join(', ') + '. ' + (isAlug(p.supplier_id) ? 'משלימים במקטי ספקים, או רושמים להן מחיר למוט.' : 'רושמים להן מחיר בשורה.') };
        if (!(rest > 0)) return { err: 'סכום ההזמנה קטן או שווה למחיר של השורות שכבר יש להן מחיר.' };
        var kg = free.reduce(function (t, x) { return t + billKg(p.supplier_id, x); }, 0);
        return { n: free.length, free: free, perKg: Math.round(rest / kg * 10000) / 10000 };
    }
    function poDivs(items) {
        var m = {};
        (items || []).forEach(function (it) { var c = catById(it.itemId); if (c) m[c.div] = 1; });
        return Object.keys(m);
    }
    async function savePo() {
        var d = st.dlg; if (!d || st.busy) return;
        var p = d.p;
        if (!d.locked && poDivs(p.items).length > 1) { toast('אי אפשר לערבב בהזמנת רכש אחת פרגולות, סיסטמות וקיר מסך. מוציאים את השורות של אחד מהם להזמנה נפרדת.', 'error'); return; }
        if (!d.locked) {
            var spl = splitPlan(p);
            if (spl.err) { toast(spl.err, 'error'); return; }
            if (spl.n) spl.free.forEach(function (x) { x.price = spl.perKg; x.ptype = 'kg'; });
        }
        // 24.12 (יורם "למה הוא לא מעביר למקום?"): כל מה שחסר בהודעה אחת, והחלון קופץ לשדה החסר הראשון ומסמן את כולם באדום
        if (!d.locked) {
            var rq = poRequired(p, d);
            if (rq.length) { toast('חסר: ' + rq.map(function (x) { return x.label; }).join('; '), 'error'); markMissing(rq); return; }
        }
        // 26.12: גם בהזמנה נעולה (נשלחה, אושרה) השער פתוח לעריכה, אז הבדיקה רצה תמיד ולא רק בטיוטה
        var rt = num(p.exchange_rate);
        if (p.currency !== 'ILS' && rt > 0 && (rt < 2 || rt > 6) && !window.confirm('שער ' + p.currency + ' הוא ' + rt + ' ₪. זה נראה לא סביר (בדרך כלל בין 2 ל-6). לשמור בכל זאת?')) { markMissing([{ sel: "'p.exchange_rate'", label: '' }]); return; }
        if (!p.supplier_id) { toast('צריך לבחור ספק', 'error'); return; }
        if (p.delivery_to === 'other' && !String(p.delivery_note || '').trim()) { toast('בחרת "אחר" באספקה: צריך לרשום את מקום האספקה', 'error'); return; }
        if (!p.items.length) { toast('צריך להוסיף לפחות פריט אחד', 'error'); return; }
        if (p.items.some(function (x) { return !(num(x.qty) > 0); })) { toast('יש שורה בלי כמות', 'error'); return; }
        if (p.currency !== 'ILS' && !(num(p.exchange_rate) > 0)) { toast('צריך שער מטבע', 'error'); return; }
        if (p.purpose !== 'stock' && p.purpose !== 'order') { toast('צריך לבחור ייעוד: למלאי או להזמנת לקוח', 'error'); return; }
        if (p.purpose === 'order' && !String(p.customer_order_number || '').trim()) { toast('צריך לבחור את הזמנת הלקוח', 'error'); return; }
        if (!p.id) { var gaps = poOpenGaps(p); if (gaps.length) { toast('אי אפשר לפתוח את הזמנת הרכש. חסר: ' + gaps.join('; '), 'error'); return; } }
        var noColor = d.locked ? [] : p.items.filter(function (x) { return x.coat === 'c' && !String(x.color || '').trim(); });
        if (noColor.length) { toast('נבחר "בצבע" בלי קוד צבע: ' + noColor.map(function (x) { return x.cat || x.itemId; }).join(', '), 'error'); return; }
        if (!d.locked && p.items.some(function (x) { return x.ptype === 'kg' && x.price !== '' && !(lineKg(x) > 0); })) { toast('מחיר לק״ג צריך פרופיל עם משקל בקטלוג', 'error'); return; }
        var noAlugKg = d.locked || !isAlug(p.supplier_id) ? [] : p.items.filter(function (x) { return x.ptype === 'kg' && x.price !== '' && x.price != null && !(supKgM(p.supplier_id, x) > 0); });
        if (noAlugKg.length) { toast('מחיר לק״ג לאלום גולד מחושב לפי המשקל שלהם, וחסר משקל אלום גולד ל-' + noAlugKg.map(function (x) { return x.cat || x.itemId; }).join(', ') + '. משלימים במקטי ספקים, או רושמים מחיר למוט.', 'error'); return; }
        var body = {
            id: p.id || null, supplier_id: p.supplier_id, po_type: p.po_type, currency: p.currency,
            exchange_rate: p.currency === 'ILS' ? 1 : num(p.exchange_rate), expected_date: p.expected_date || '',
            customer_order_number: p.purpose === 'order' ? (p.customer_order_number || '') : '',
            for_stock: p.purpose === 'stock',
            delivery_to: p.delivery_to || 'business', delivery_note: p.delivery_to === 'other' ? (p.delivery_note || '') : '',
            items: d.locked && poByNumber(p.po_number) ? poByNumber(p.po_number).items : d.sea && poByNumber(p.po_number) ? seaItems(poByNumber(p.po_number).items, p.items) : p.items.map(function (x) {
                var o = { itemId: String(x.itemId), cat: x.cat || '', desc: x.desc || '', qty: num(x.qty), length: num(x.length) || 6, color: normColor(x.color), weight: lineKg(x) };
                if (isAlug(p.supplier_id) && supKgM(p.supplier_id, x) > 0) o.bill_weight = supLineKg(p.supplier_id, x);
                // 23.12 (יורם): קוד הצבע של הספק נשמר עם השורה, ולא נמחק בשמירה
                if (String(x.supplier_color || '').trim()) o.supplier_color = String(x.supplier_color).trim();
                // 24.12 (יורם: "זה לא נשמר"): מדבקת ההגנה נשמרת עם השורה הצבועה בהזמנה לחו"ל
                if (p.po_type === 'abroad' && !isRawColor(x.color) && (x.film === 'with' || x.film === 'without')) o.film = x.film;
                if (x.price !== '' && x.price != null && isFinite(Number(x.price))) { if (x.ptype === 'kg') o.price_per_kg = num(x.price); else o.unit_price = num(x.price); }
                return o;
            }),
            total_amount: p.total_amount === '' ? '' : p.total_amount,
            freight_cost: p.freight_cost, customs_cost: p.customs_cost, other_costs: p.other_costs, notes: p.notes || ''
        };
        ['freight_cost', 'customs_cost', 'other_costs', 'total_amount'].forEach(function (k) { if (body[k] === '' || body[k] == null) delete body[k]; else body[k] = num(body[k]); });
        st.busy = true; renderDlg();
        var r = await rpc('klil_po_save', { p_token: token(), p: body });
        st.busy = false;
        if (!r || !r.ok) { toast('ההזמנה לא נשמרה: ' + reasonText(r), 'error'); renderDlg(); return; }
        if (p._agent) { try { var sp = supplierById(p.supplier_id); window.KlilAgent && window.KlilAgent._log('saved_po', 'נשמרה הזמנת רכש ' + r.po_number + ' · ' + (sp ? sp.name : '') + ' · ' + (p.items || []).length + ' שורות', null); } catch (e) {} }
        var nextQ = (d.queue || []).slice(), qi = d.queueInfo;
        st.dlg = null; renderDlg();
        toast((p.id ? 'עודכנה ' : 'נפתחה ') + r.po_number, 'success');
        await refresh();
        if (st.ord.no) await loadOrder(st.ord.no);
        if (nextQ.length && qi && !st.dlg) { var nd = openQueued(nextQ[0], qi.order, qi.n + 1, qi.of); nd.queue = nextQ.slice(1); st.dlg = nd; renderDlg(); }
    }
    // ---------- 24.12 (יורם: "אמרנו שלח לספק עם כתובת המייל, בשביל זה נתתי את המייל") ----------
    // כפתור שלח לספק: בודק כמו המעבר ל"נשלח לספק", פותח את ההדפסה (אנגלית לחו"ל) לשמירה כ-PDF ואת המייל ב-Gmail עם כתובת, נושא וטקסט.
    // את ה-PDF הוא מצרף ולוחץ שלח בעצמו. אסקור רושם שנשלח רק אחרי שהוא עונה "נשלח"
    function sendProblems(po) {
        var g = [], miss = poMissing(po.supplier_id, po.items), gaps = poOpenGaps(po);
        if (miss.length) g.push('חסר מק״ט ספק ל-' + miss.join(', '));
        if (gaps.length) g.push('חסר: ' + gaps.join('; '));
        if (po.currency !== 'ILS' && !(num(po.exchange_rate) > 0)) g.push('חסר שער');
        var noFilm = filmLines(po).filter(function (it) { return it.film !== 'with' && it.film !== 'without'; });
        if (noFilm.length) g.push('מדבקת הגנה לא סומנה ב-' + noFilm.map(function (it) { return it.cat || it.itemId; }).join(', '));
        if (po.po_type === 'abroad') (po.items || []).forEach(function (it) { if (it.color && !isRawColor(it.color) && !supColorFor(po, it)) g.push('חסר קוד צבע של הספק ל-' + (it.cat || it.itemId) + ' ' + it.color); });
        return g;
    }
    // 24.12 (יורם "כן" להכנה: "הזמנה מתוקנת, מחליפה את הקודמת"): הזמנה שכבר נשלחה לספק, שונתה ונשלחת שוב, באותו מספר.
    // "נשלחה לספק" = שליחה שנרשמה לכתובת שבכרטיס הספק (שליחת ניסיון או לכתובת אחרת לא נספרת: הספק לא קיבל אותה).
    // משווים לצילום של השליחה האחרונה כזו; שליחה חוזרת בלי שינוי לא מסומנת. ההחלטה הסופית בתיבה בחלון השליחה
    function stableJson(v) {
        if (Array.isArray(v)) return '[' + v.map(stableJson).join(',') + ']';
        if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + stableJson(v[k]); }).join(',') + '}';
        return JSON.stringify(v === undefined ? null : v);
    }
    function poSnap(x) { x = x || {}; return { items: x.items || [], total_amount: x.total_amount == null || x.total_amount === '' ? null : num(x.total_amount), currency: x.currency || '', expected_date: x.expected_date || null }; }
    // 25.12 (יורם: "שלח הזמנה לספק, למה?"): כפתור שליחה חוזרת רק כשההזמנה באמת השתנתה מאז השליחה האחרונה, לכל כתובת
    // (גם שליחה לעצמו נחשבת כאן, אחרת בניסיון הכפתור לא יופיע). זה נפרד מ-revisedInfo, שקובע אם המייל וה-PDF יגידו "מתוקנת"
    // ולכן סופר רק שליחות שהגיעו לספק. בלי צילום של השליחה (שליחות ישנות) אי אפשר להשוות, ולכן אין כפתור
    function changedSinceSend(po) {
        var last = (po.sent_log || []).filter(function (e) { return e && e.snapshot; }).pop();
        return !!last && stableJson(poSnap(po)) !== stableJson(poSnap(last.snapshot));
    }
    function revisedInfo(po) {
        var sup = supplierById(po.supplier_id) || {};
        var real = (po.sent_log || []).filter(function (e) { return e && e.test !== true && (e.to_supplier === true || (e.to_supplier == null && sameMail(e.to, sup.email))); });
        var prev = real[real.length - 1]; if (!prev) return null;
        var changed = prev.snapshot ? stableJson(poSnap(po)) !== stableJson(poSnap(prev.snapshot)) : null;
        var signed = (po.pi_log || []).filter(function (e) { return e && e.action === 'signed_sent' && String(e.at) > String(prev.at); }).pop() || null;
        return { at: prev.at, changed: changed, signed: signed ? { at: signed.at, pi_no: (po.pi || {}).pi_no || '' } : null };
    }
    var REV_SIGNED_LINE = true; // 24.12 (יורם "אוקיי" 17:12): שורת "ה-PI שחתמנו היה לגרסה הקודמת, לא לייצר לפיה", רק כשכבר יצא PI חתום
    function revAuto(po) { var r = revisedInfo(po); return r && r.changed !== false ? r : null; } // שינוי, או שאי אפשר להשוות
    function mailParts(po, rev) {
        var en = po.po_type === 'abroad';
        if (en && rev) return { subject: 'REVISED Purchase Order ' + po.po_number + ' - replaces previous version - ' + KLIL_EN.name,
            body: 'Hello,\n\nPlease find attached our REVISED purchase order ' + po.po_number + '. It replaces the version we sent on ' + dEn(rev.at) + '. Please disregard the previous version.\n' +
                  (rev.signed && REV_SIGNED_LINE ? 'Your PI' + (rev.signed.pi_no ? ' ' + rev.signed.pi_no : '') + ', which we signed on ' + dEn(rev.signed.at) + ', was for the previous version. Please do not produce according to the previous version.\n' : '') +
                  'Please return a new PI with prices, quantities and protective film as stated in this order, and a delivery date.\n\nThank you,\n' + KLIL_EN.name };
        if (en) return { subject: 'Purchase Order ' + po.po_number + ' - ' + KLIL_EN.name,
            body: 'Hello,\n\nPlease find attached our purchase order ' + po.po_number + '.\nPlease return your PI with prices, quantities and protective film as stated in the order, and a delivery date.\n\nThank you,\n' + KLIL_EN.name };
        if (rev) return { subject: 'הזמנת רכש מתוקנת ' + po.po_number + ' - מחליפה את הקודמת - קליל גולן',
            body: 'שלום,\n\nמצורפת הזמנת רכש מתוקנת ' + po.po_number + '. היא מחליפה את ההזמנה ששלחנו ב-' + dShort(rev.at) + '. נא לא לעבוד לפי ההזמנה הקודמת.\n' +
                  (rev.signed && REV_SIGNED_LINE ? 'ה-PI' + (rev.signed.pi_no ? ' ' + rev.signed.pi_no : '') + ' שחתמנו עליו ב-' + dShort(rev.signed.at) + ' היה להזמנה הקודמת. נא לא לייצר לפי ההזמנה הקודמת.\n' : '') +
                  'נא לאשר מחירים, כמויות ותאריך אספקה.\n\nתודה,\nקליל גולן' };
        return { subject: 'הזמנת רכש ' + po.po_number + ' - קליל גולן',
            body: 'שלום,\n\nמצורפת הזמנת רכש ' + po.po_number + '.\nנא לאשר מחירים, כמויות ותאריך אספקה.\n\nתודה,\nקליל גולן' };
    }
    // 24.12 (יורם: "אני צריך הרי לחתום על הדף, ולשלוח לו איזה חתום"; "למה לא אותו קובץ של שלח לספק?"):
    // אחרי אישור ה-PI אותו כפתור שולח את ה-PI החתום. אסקור לא חותם ולא מצרף: יורם חותם, שומר ומצרף בעצמו
    // 25.12 (יורם "כן": שהסריקה החתומה תישמר בתוך ההזמנה באסקור): העלאת הסריקה בחלון "שלח PI חתום". נשמרת בשרת בטבלה פרטית, רק למנהל מחובר.
    // SIGNED_SCAN_REQUIRED=false: בלי סריקה, "המייל נשלח" שואל פעם אחת ולא חוסם (ההחלטה של יורם)
    var SIGNED_SCAN = true, SIGNED_SCAN_REQUIRED = false, SCAN_MAX = 5242880;
    // 25.12 (יורם: "צריך שיופיע רק חלון, המייל נשלח, כאילו שאלה"): אחרי שהמייל נפתח, חלון השליחה מתכווץ לשאלה אחת
    var MAIL_ASK = true;
    function signedScan(po) { // הסריקה האחרונה אחרי אישור ה-PI האחרון
        if (!po || !po.pi_approved_at) return null; // בלי אישור PI נוכחי (טיוטה, אחרי פתיחת הזמנה) הסריקה הישנה היא היסטוריה
        var ok = String(po.pi_approved_at), s = null;
        (po && po.pi_log || []).forEach(function (x) { if (x && x.action === 'signed_scan' && x.file_id && String(x.at) >= ok) s = x; });
        return s;
    }
    function fileToB64(f) {
        return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result).split(',')[1] || ''); }; r.onerror = function () { rej(r.error || new Error('read')); }; r.readAsDataURL(f); });
    }
    // תמונה גדולה מ-5MB מוקטנת ל-JPEG (עד 2400 פיקסלים בצד הארוך) לפני ההעלאה; PDF גדול מ-5MB לא עולה
    function shrinkImage(f) {
        return new Promise(function (res, rej) {
            var url = URL.createObjectURL(f), img = new Image();
            img.onload = function () {
                var k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
                c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
                var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
                URL.revokeObjectURL(url);
                c.toBlob(function (b) { b ? res(new File([b], String(f.name).replace(/\.[^.]*$/, '') + '.jpg', { type: 'image/jpeg' })) : rej(new Error('image')); }, 'image/jpeg', 0.85);
            };
            img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('התמונה לא נקראה')); };
            img.src = url;
        });
    }
    async function scanUpload(input) {
        var d = st.dlg, f = input && input.files && input.files[0]; if (input) input.value = '';
        if (!d || d.kind !== 'send' || !d.signed || !f || d.scanBusy) return;
        var mime = /\.pdf$/i.test(f.name) || f.type === 'application/pdf' ? 'application/pdf' : /\.png$/i.test(f.name) || f.type === 'image/png' ? 'image/png' : /\.jpe?g$/i.test(f.name) || f.type === 'image/jpeg' ? 'image/jpeg' : '';
        if (!mime) { window.alert('רק PDF, JPG או PNG.'); return; }
        var po = poByNumber(d.no), cur = signedScan(po);
        if (cur && !window.confirm(d.no + ': כבר שמורה סריקה "' + (cur.file || '') + '". להחליף אותה? הקודמת נשארת בהיסטוריה של ההזמנה.')) return;
        d.scanBusy = true; d.scanErr = ''; renderDlg();
        try {
            if (f.size > SCAN_MAX) {
                if (mime === 'application/pdf') throw new Error('הקובץ גדול מ-5MB. סרוק ברזולוציה נמוכה יותר או שמור כ-JPG.');
                f = await shrinkImage(f); mime = 'image/jpeg';
                if (f.size > SCAN_MAX) throw new Error('גם אחרי הקטנה התמונה גדולה מ-5MB.');
            }
            var r = await rpc('klil_po_file_add', { p_token: token(), p_po: d.no, p_kind: 'signed_pi', p_name: f.name, p_mime: mime, p_b64: await fileToB64(f) });
            if (!r || !r.ok) throw new Error((r && (r.detail || r.reason)) || 'שגיאה');
            toast(d.no + ': הסריקה נשמרה בהזמנה.', 'success'); await refresh();
        } catch (e) { d.scanErr = 'הסריקה לא נשמרה: ' + String(e && e.message || e); }
        d.scanBusy = false; if (st.dlg === d) renderDlg();
    }
    async function fileOpen(id) {
        var r = await rpc('klil_po_file_get', { p_token: token(), p_id: id });
        if (!r || !r.ok) { toast('הקובץ לא נפתח: ' + ((r && (r.detail || r.reason)) || 'שגיאה'), 'error'); return; }
        var bin = atob(r.b64), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        downloadBlob(new Blob([u8], { type: r.mime }), r.name);
    }
    var SIGNED_LOG = true; // 24.12 (יורם "כן, להעלות שניהם"): רישום "PI חתום נשלח" בהזמנה, רק אחרי שהוא לוחץ "המייל נשלח"
    function piTotals(po) {
        var pi = po.pi || {}, t = pi.total || {}, L = pi.lines || [];
        var sum = function (k) { return L.reduce(function (a, l) { return a + num(l[k]); }, 0); };
        return { qty: num(t.qty) || sum('qty'), kg: num(t.kg) || sum('kg'), amount: num(t.amount) || sum('amount') };
    }
    function signedMailParts(po) {
        var pi = po.pi || {}, no = pi.pi_no ? ' ' + pi.pi_no : '', t = piTotals(po), cur = po.currency || 'USD';
        if (po.po_type === 'abroad') return { subject: 'Signed PI' + no + ' - our PO ' + po.po_number + ' - ' + KLIL_EN.name,
            body: 'Hello,\n\nPlease find attached your PI' + no + (pi.pi_date ? ' dated ' + pi.pi_date : '') + ', signed by us, confirming our purchase order ' + po.po_number + '.\n' +
                  (t.qty || t.kg || t.amount ? 'Total: ' + [t.qty ? fmt(t.qty, 0) + ' pcs' : '', t.kg ? fmt(t.kg, 2) + ' kg' : '', t.amount ? cur + ' ' + fmt(t.amount, 2) : ''].filter(Boolean).join(', ') + '.\n' : '') +
                  (filmLines(po).length ? 'Protective film as stated in our purchase order.\n' : '') +
                  'Please proceed with production and confirm the delivery date.\n\nThank you,\n' + KLIL_EN.name };
        return { subject: 'PI חתום' + no + ' - הזמנת רכש ' + po.po_number + ' - קליל גולן',
            body: 'שלום,\n\nמצורף ה-PI' + no + ' חתום על ידינו, כאישור להזמנת רכש ' + po.po_number + '.\n' +
                  (t.qty || t.kg || t.amount ? 'סה"כ: ' + [t.qty ? fmt(t.qty, 0) + ' מוטות' : '', t.kg ? fmt(t.kg, 2) + ' ק"ג' : '', t.amount ? fmt(t.amount, 2) + ' ' + cur : ''].filter(Boolean).join(', ') + '.\n' : '') +
                  'נא לאשר את תאריך האספקה.\n\nתודה,\nקליל גולן' };
    }
    function sameMail(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }
    function validMail(a) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(a || '').trim()); }
    // PDF מעיצוב ההדפסה של אסקור, בלי חלון הדפסה: נבנה בתוך מסגרת נסתרת (כדי שהעיצוב לא יזלוג לאתר), חינם (html2pdf מ-jsDelivr)
    function poPdfBlob(po, rev) {
        var html = po.po_type === 'abroad' ? poDocHtmlEn(po, null, rev) : poDocHtml(po, null, rev), land = po.po_type === 'abroad';
        return new Promise(function (res, rej) {
            var fr = document.createElement('iframe'), done = false;
            fr.setAttribute('aria-hidden', 'true');
            fr.style.cssText = 'position:fixed;left:-10000px;top:0;border:0;height:10px;width:' + (land ? 1123 : 794) + 'px';
            var fin = function (err, blob) { if (done) return; done = true; setTimeout(function () { fr.remove(); }, 0); err ? rej(err) : res(blob); };
            setTimeout(function () { fin(new Error('הכנת ה-PDF לקחה יותר מדי זמן.')); }, 45000);
            fr.onload = function () {
                var w = fr.contentWindow, dd = fr.contentDocument;
                dd.querySelectorAll('script').forEach(function (x) { x.remove(); }); // בלי window.print של ההדפסה
                var sc = dd.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js';
                sc.onerror = function () { fin(new Error('ספריית ה-PDF לא נטענה.')); };
                sc.onload = function () {
                    if (!w.html2pdf) { fin(new Error('ספריית ה-PDF לא נטענה.')); return; }
                    var imgs = Array.prototype.slice.call(dd.images).map(function (im) { return im.complete ? null : new Promise(function (r) { im.onload = im.onerror = r; }); }).filter(Boolean);
                    Promise.all(imgs).then(function () {
                        return w.html2pdf().set({ margin: 6, filename: po.po_number + '.pdf', image: { type: 'jpeg', quality: 0.98 },
                            html2canvas: { scale: 3, useCORS: true, backgroundColor: '#ffffff' }, jsPDF: { unit: 'mm', format: 'a4', orientation: land ? 'landscape' : 'portrait' },
                            pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', 'img'] } }).from(dd.body).outputPdf('blob');
                    }).then(function (blob) { fin(null, blob); }, function (e) { fin(e || new Error('ה-PDF לא נוצר.')); });
                };
                dd.head.appendChild(sc);
            };
            fr.srcdoc = html.replace(/window\.print\(\)/g, '');
            document.body.appendChild(fr);
        });
    }
    // 25.12 (יורם: "למה ההודעה הזאת? הדפדפן חסם את פתיחת המייל?"): עם 'noopener' הדפדפן מחזיר null גם כשהלשונית נפתחה,
    // ולכן נכתב "נחסם" בכל פעם. פותחים לשונית ריקה, מנתקים ממנה את אסקור (opener = null), ורק אז שולחים אותה ל-Gmail.
    // null אמיתי = הדפדפן באמת חסם
    function openTab(url) {
        var t = null;
        try { t = window.open('', '_blank'); } catch (e) { t = null; }
        if (!t) return false;
        try { t.opener = null; } catch (e) { }
        try { t.location.href = url; } catch (e) { try { t.close(); } catch (e2) { } return false; }
        return true;
    }
    function downloadBlob(blob, name) {
        var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 4000);
    }
    function sendOne() {
        var d = st.dlg; if (!d || d.kind !== 'send' || d.signed || d.making) return;
        if (!validMail(d.to)) { window.alert('הכתובת לא תקינה.'); return; }
        var po = poByNumber(d.no), rev = d.revised ? revisedInfo(po) : null, m = mailParts(po, rev);
        // המייל נפתח מיד, בתוך הלחיצה, כי דפדפן חוסם לשונית חדשה שנפתחת אחרי המתנה. ה-PDF מוכן ויורד אחר כך באותו לשונית של אסקור
        var tab = openTab(gmailUrl(d.to, m));
        d.opened = true; d.back = false; d.making = true; d.pdfErr = ''; d.pdfOk = false; d.blocked = !tab; renderDlg();
        poPdfBlob(po, rev).then(function (blob) { downloadBlob(blob, d.no + '.pdf'); if (!d.pdfErr) d.pdfOk = true; },
            function (e) { d.pdfErr = 'ה-PDF לא ירד: ' + String(e && e.message || e); })
            .then(function () { d.making = false; if (st.dlg === d) renderDlg(); });
    }
    // 25.12 (יורם: "אני רוצה לשנות את זה, לשלוח את זה במייל הפרטי שלי"): מאיזה חשבון Gmail ייפתחו המיילים לספקים.
    // נשמר רק בדפדפן הזה (localStorage), לא בקוד ולא בשרת: הקוד של האתר ציבורי, והחשבון שנפתח תלוי ממילא בחשבונות שמחוברים בדפדפן הזה.
    // ריק = כמו היום, החשבון הראשי בדפדפן
    var MAIL_FROM_KEY = 'klil_mail_from_v1';
    function mailFrom() { try { return String(window.localStorage.getItem(MAIL_FROM_KEY) || '').trim(); } catch (e) { return ''; } }
    function mailFromLine() {
        var f = mailFrom();
        return '<div class="muted" style="font-size:12px;margin:4px 0">המייל ייפתח מ-' + (f ? '<b dir="ltr">' + esc(f) + '</b>' : 'החשבון הראשי בדפדפן') +
            ' · <a href="#" onclick="KlilPurchase.setMailFrom();return false">' + (f ? 'שנה' : 'בחר חשבון') + '</a></div>';
    }
    function gmailUrl(to, m) { var f = mailFrom(); return 'https://mail.google.com/mail/?' + (f ? 'authuser=' + encodeURIComponent(f) + '&' : '') + 'view=cm&fs=1&to=' + encodeURIComponent(to) + '&su=' + encodeURIComponent(m.subject) + '&body=' + encodeURIComponent(m.body); }
    function openSend(no) {
        var po = poByNumber(no); if (!po) { toast('ההזמנה לא נמצאה', 'error'); return; }
        var s = supplierById(po.supplier_id) || {}, to = String(s.email || '').trim();
        // 26.12: ספק בלי מייל בכרטיס: החלון נפתח עם שדה ריק שחובה למלא (המייל לא נפתח בלי כתובת)
        if (po.status === 'אושר ע"י ספק') { st.dlg = { kind: 'send', no: no, to: to, opened: false, signed: true }; renderDlg(); return; }
        var pr = sendProblems(po);
        if (pr.length) { window.alert(no + ' לא יוצאת לספק:\n\n' + pr.join('\n')); return; }
        if (po.po_type === 'abroad') { var hl = poHebLeft(po); if (hl.length && !window.confirm(no + ': ההזמנה לספק בחו"ל באנגלית. בעברית ולכן לא יודפס: ' + hl.join(', ') + '.\nלהמשיך?')) return; }
        var ri0 = revisedInfo(po);
        st.dlg = { kind: 'send', no: no, to: to, opened: false, revised: !!(ri0 && ri0.changed !== false) }; renderDlg();
    }
    function sendHtml() {
        var d = st.dlg, po = poByNumber(d.no), b = st.busy ? ' disabled' : '';
        if (MAIL_ASK && d.opened && !d.back) { // שאלה אחת אחרי שהמייל נפתח
            return '<h3>' + (d.signed ? '📧 PI חתום' : '📧 הזמנה לספק') + ' · ' + esc(d.no) + '</h3>' +
                (d.making ? '<div class="muted">⏳ מכין PDF…</div>' : '') + (d.pdfOk ? '<div style="color:#15803d;font-weight:bold">הקובץ ' + esc(d.no) + '.pdf ירד. גרור אותו למייל.</div>' : '') +
                (d.pdfErr ? '<div class="warn">' + esc(d.pdfErr) + '</div>' : '') +
                (d.blocked ? '<div class="warn">הדפדפן חסם את פתיחת המייל.</div><div style="margin:6px 0"><a class="u-btn go" href="' + esc(gmailUrl(d.to, d.signed ? signedMailParts(po) : mailParts(po, d.revised ? revisedInfo(po) : null))) + '" target="_blank" rel="noopener" onclick="KlilPurchase.sendUnblocked()">📧 פתח את המייל ב-Gmail</a></div>' : '') +
                '<div style="margin:8px 0">' + (d.blocked ? 'אחרי שהמייל נפתח ונשלח' : 'המייל נפתח ב-Gmail') + ' אל <b dir="ltr">' + esc(d.to) + '</b>.' + (d.signed ? ' צרף אליו את ה-PI החתום.' : '') + ' שלחת אותו?</div>' +
                '<div class="u-bar"><button class="u-btn go" onclick="KlilPurchase.' + (d.signed ? 'signedDone' : 'sendDone') + '()"' + b + '>✅ המייל נשלח</button>' +
                '<button class="u-btn" onclick="KlilPurchase.sendBack()"' + b + '>לא נשלח, חזרה לחלון</button></div>';
        }
        if (d.signed) {
            var ms = signedMailParts(po), pi = po.pi || {}, sc = signedScan(po), supM = String((supplierById(po.supplier_id) || {}).email || '').trim();
            return '<h3>📧 שלח PI חתום · ' + esc(d.no) + '</h3>' +
                '<div style="line-height:1.9"><label>לאן לשלוח: <input type="email" dir="ltr" value="' + esc(d.to) + '" oninput="KlilPurchase.sendTo(this.value)" style="min-width:260px"></label>' +
                (!supM ? ' <span style="color:#b45309;font-weight:bold">לספק אין מייל בכרטיס. כתוב לאן לשלוח.</span>' : !sameMail(d.to, supM) ? ' <span style="color:#b45309;font-weight:bold">כתובת אחרת מכרטיס הספק.</span>' : '') +
                '<br>נושא: <b dir="auto">' + esc(ms.subject) + '</b>' +
                (pi.file ? '<br>ה-PI שאושר: <span dir="ltr">' + esc(pi.file) + '</span>' : '') + '</div>' + mailFromLine() +
                // 26.12 (יורם לא ראה איפה מצרפים את הסריקה): הסריקה היא הצעד הראשון והבולט, לפני המייל. אפשר לדלג, בשאלה אחת
                '<div style="border:2px solid ' + (sc ? '#15803d' : '#1d4ed8') + ';border-radius:8px;padding:8px 10px;margin:8px 0">' +
                    '<div style="font-weight:bold;margin-bottom:4px">1. ' + (sc ? '✅ הסריקה החתומה שמורה בהזמנה' : 'צרף את ה-PI החתום (סריקה)') + '</div>' +
                    (sc ? '<a href="#" onclick="KlilPurchase.fileOpen(' + Number(sc.file_id) + ');return false" dir="ltr">' + esc(sc.file || 'PI חתום') + '</a> <span class="muted">(' + esc(dShort(sc.at)) + ')</span> · ' +
                          '<label style="font-size:12px;color:#1d4ed8;text-decoration:underline;cursor:pointer"' + (d.scanBusy ? ' style="opacity:.6"' : '') + '>' + (d.scanBusy ? '⏳ שומר…' : 'החלף סריקה')
                        : '<div class="muted" style="font-size:12px;margin-bottom:6px">חותמים על ה-PI של הספק, סורקים, ובוחרים כאן את הקובץ. הוא נשמר בהזמנה, רק למנהל. PDF, JPG או PNG, עד 5MB.</div>' +
                          '<label class="u-btn go"' + (d.scanBusy ? ' style="opacity:.6"' : '') + '>' + (d.scanBusy ? '⏳ שומר…' : '📎 בחר את קובץ הסריקה')) +
                    '<input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" style="display:none" onchange="KlilPurchase.scanUpload(this)"' + (d.scanBusy ? ' disabled' : '') + '></label>' +
                    (d.scanErr ? '<div class="warn">' + esc(d.scanErr) + '</div>' : '') + '</div>' +
                '<div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;margin:8px 0">' +
                    '<div style="font-weight:bold;margin-bottom:4px">2. שלח לספק</div>' +
                    // 26.12 (יורם: "נראה שלא כתבת נמענים"): המייל נבנה ברגע הלחיצה מהכתובת שבשדה, ולא נפתח בלי כתובת תקינה
                    '<button class="u-btn' + (sc ? ' go' : '') + '" onclick="KlilPurchase.mailNow()"' + b + '>📧 פתח מייל ב-Gmail</button>' + // Gmail בלבד (הכלל של יורם)
                    '<div class="muted" style="font-size:12px;margin-top:4px">Gmail לא מצרף קבצים לבד: גרור למייל את אותו קובץ סריקה, ואז לחץ שלח.</div></div>' +
                '<div class="muted">אחרי "המייל נשלח" ההזמנה עוברת ל"אושר לעבודה" וננעלת.</div>' +
                '<div class="u-bar" style="margin-top:10px">' +
                (SIGNED_LOG && d.opened ? '<button class="u-btn go" onclick="KlilPurchase.signedDone()"' + b + '>✅ המייל נשלח</button>' : '') +
                '<button class="u-btn" onclick="KlilPurchase.close()"' + b + '>' + (d.opened ? 'לא נשלח, סגור' : 'סגור') + '</button></div>';
        }
        // 24.12 (יורם: "איזה בלאגן... למה את נותנת לי לעבוד קשה?"): כפתור אחד שמוריד PDF ופותח את המייל. ההדפסה נשארת כגיבוי
        var ri = revisedInfo(po), rev = d.revised && ri ? ri : null;
        var m = mailParts(po, rev), sup = supplierById(po.supplier_id) || {}, supMail = String(sup.email || '').trim(), test = !sameMail(d.to, supMail);
        var h = '<h3>📧 שלח הזמנה לספק · ' + esc(d.no) + '</h3>' +
            (ri ? '<div style="border:2px solid #b45309;border-radius:8px;padding:6px 10px;margin-bottom:8px"><label><input type="checkbox"' + (d.revised ? ' checked' : '') + ' onchange="KlilPurchase.sendRevised(this.checked)"> <b>הזמנה מתוקנת:</b> המייל וה-PDF יגידו לספק שהיא מחליפה את ההזמנה ששלחת לו ב-' + esc(dShort(ri.at)) + '</label>' +
                '<div class="muted" style="font-size:12px">' + (ri.changed === true ? 'יש שינוי מאז מה שנשלח לספק.' : ri.changed === false ? 'זהה למה שנשלח לספק, אז לא מסומן.' : 'אי אפשר להשוות לשליחה הקודמת, אז מסומן.') +
                (ri.signed ? ' הספק כבר קיבל PI חתום להזמנה הקודמת (' + esc(dShort(ri.signed.at)) + ')' + (REV_SIGNED_LINE ? ', והמייל יבקש לא לייצר לפיה.' : '.') : '') + '</div></div>' : '') +
            '<div style="line-height:1.9"><label>לאן לשלוח: <input type="email" dir="ltr" value="' + esc(d.to) + '" oninput="KlilPurchase.sendTo(this.value)" style="min-width:260px"></label>' +
            (!supMail ? ' <span style="color:#b45309;font-weight:bold">לספק אין מייל בכרטיס. כתוב לאן לשלוח.</span>' : test ? ' <span style="color:#b45309;font-weight:bold">כתובת אחרת מכרטיס הספק. גם כך, "המייל נשלח" יעביר את ההזמנה ל"הזמנה נשלחה".</span>' : '') +
            '<br>נושא: <b dir="auto">' + esc(m.subject) + '</b></div>' + mailFromLine() +
            '<div class="u-bar" style="margin:10px 0"><button class="u-btn go" onclick="KlilPurchase.sendOne()"' + b + (d.making ? ' disabled' : '') + '>' + (d.making ? '⏳ מכין PDF…' : '📧 הורד PDF ופתח מייל') + '</button></div>' +
            (d.pdfErr ? '<div class="warn">' + esc(d.pdfErr) + ' אפשר להשתמש ב"🖨️ הדפסה" למטה ולשמור כ-PDF.</div>' : '') +
            (d.pdfOk ? '<div style="color:#15803d;font-weight:bold">הקובץ ' + esc(d.no) + '.pdf ירד, והמייל נפתח בלשונית חדשה. גרור את הקובץ למייל ולחץ שלח.</div>' : '') +
            '<div class="muted" style="margin-top:6px">אסקור לא שולח לבד ולא יודע אם המייל יצא. רק אחרי שלחצת שלח במייל, לחץ "המייל נשלח".</div>' +
            '<div class="u-bar" style="margin-top:10px">' + (d.opened ? '<button class="u-btn go" onclick="KlilPurchase.sendDone()"' + b + '>✅ המייל נשלח</button>' : '') +
            '<button class="u-btn" onclick="KlilPurchase.close()"' + b + '>' + (d.opened ? 'לא נשלח, סגור' : 'סגור') + '</button></div>' +
            '<div class="muted" style="margin-top:8px;font-size:12px">גיבוי: <a href="#" onclick="KlilPurchase.sendPrint();return false">🖨️ הדפסה</a> · ' +
            '<a href="#" onclick="KlilPurchase.mailNow();return false">רק לפתוח מייל ב-Gmail</a></div>';
        return h;
    }
    async function signedDone() {
        var d = st.dlg; if (!d || d.kind !== 'send' || !d.signed || st.busy) return;
        if (!validMail(d.to)) { window.alert('הכתובת לא תקינה.'); return; }
        if (SIGNED_SCAN && !signedScan(poByNumber(d.no)) && !d.noScanOk) {
            if (SIGNED_SCAN_REQUIRED) { window.alert(d.no + ': קודם שומרים בהזמנה את סריקת ה-PI החתום.'); d.back = true; renderDlg(); return; }
            if (!window.confirm(d.no + ': לא נשמרה בהזמנה סריקה של ה-PI החתום. לרשום שהמייל נשלח בכל זאת?')) return;
        } else if (!d.opened && !window.confirm(d.no + ': לרשום שה-PI החתום נשלח ל-' + d.to + '?')) return;
        st.busy = true; renderDlg();
        var r = await rpc('klil_po_pi_signed_sent', { p_token: token(), p_po: d.no, p_to: String(d.to).trim() });
        st.busy = false;
        if (!r || !r.ok) { toast('לא נרשם: ' + ((r && (r.detail || r.reason)) || 'שגיאה'), 'error'); renderDlg(); return; }
        st.dlg = null; renderDlg(); toast(d.no + ': נרשם שה-PI החתום נשלח ל-' + d.to, 'success'); refresh();
    }
    async function sendDone() {
        var d = st.dlg; if (!d || d.kind !== 'send' || st.busy) return;
        var po = poByNumber(d.no);
        var supMail = String((supplierById(po.supplier_id) || {}).email || '').trim(), isTest = !sameMail(d.to, supMail);
        // 24.12 (יורם: "גם אם שלחתי לעצמי, אני מצפה שזה ישנה את הסטטוס"): כל כתובת מעבירה ל"נשלח לספק"; ההיסטוריה שומרת לאן נשלח
        // 25.12: בלי שאלה נוספת על הכתובת. הכתובת כתובה בשאלה "שלחת אותו?" ובאזהרה הצהובה בחלון
        st.busy = true; renderDlg(); // 25.12: נקבע רק אחרי השאלה, כדי שביטול בשאלה לא ישאיר את הכפתורים נעולים
        var r = await rpc('klil_po_mark_sent', { p_token: token(), p_po: d.no, p_to: String(d.to).trim(), p_lang: po.po_type === 'abroad' ? 'en' : 'he',
            p_snapshot: { items: po.items, total_amount: po.total_amount, currency: po.currency, expected_date: po.expected_date, revised: !!(d.revised && revisedInfo(po)) } });
        st.busy = false;
        if (!r || !r.ok) { toast('לא נרשם: ' + reasonText(r), 'error'); renderDlg(); return; }
        st.dlg = null; renderDlg(); toast(d.no + ': נרשם שנשלח ל-' + d.to + ', ההזמנה ב"הזמנה נשלחה"', 'success'); refresh();
    }
    // 24.12 (יורם: "אם ירצו לפתוח את זה... שיתווסף כפתור ליד הכפתורים בסוף... לפתוח הזמנה"): הזמנה שאושרה לעבודה נפתחת רק מכאן, עם סיבה
    async function reopenPo(no) {
        var po = poByNumber(no); if (!po || st.busy) return;
        if (!poWork(po)) { toast(no + ' לא נעולה', 'error'); return; }
        var reason = window.prompt(no + ': פתיחת הזמנה שאושרה לעבודה.\n\nההזמנה תחזור לטיוטה, אישור ה-PI יבוטל, והתאריך הצפוי יחזור למה שהיה לפני האישור (אם לא שונה מאז). ה-PI הישן והשליחות נשמרים בהיסטוריה.\nלספק כבר נשלח PI חתום: צריך להודיע לו. אסקור לא שולח לו כלום לבד.\n\nלמה פותחים? (חובה. ביטול = לא פותחים)', '');
        if (reason == null) return;
        reason = String(reason).trim(); if (!reason) { window.alert('צריך לכתוב סיבה. ההזמנה לא נפתחה.'); return; }
        st.busy = true;
        var r = await rpc('klil_po_reopen', { p_token: token(), p_po: no, p_reason: reason });
        st.busy = false;
        if (!r || !r.ok) { toast('ההזמנה לא נפתחה: ' + ((r && (r.detail || r.reason)) || 'שגיאה'), 'error'); return; }
        if (st.dlg && st.dlg.kind === 'po') { st.dlg = null; renderDlg(); }
        toast(no + ': נפתחה וחזרה לטיוטה', 'success'); refresh();
    }
    async function setStatus(no, status, asked) {
        if (st.busy) return;
        if (status === 'בוטל' && !asked && !window.confirm('לבטל את ' + no + '?')) { renderTab(); return; }
        // 24.12 (יורם: "רק חזרה לטיוטה"): חזרה לטיוטה אחרי אישור PI מבטלת את האישור, בשאלת אישור שמסבירה מה קורה
        var poB = poByNumber(no);
        if (status === 'טיוטה' && poB && poB.status !== 'טיוטה' && poB.pi_approved_at) {
            if (!window.confirm(no + ': להחזיר לטיוטה?\n\n' +
                '• אישור ה-PI יבוטל.\n• התאריך הצפוי יחזור למה שהיה לפני האישור, אם לא שונה מאז.\n• ה-PI הישן נשמר בהיסטוריה.')) { renderTab(); return; }
        }
        var po0 = poByNumber(no);
        if (po0 && po0.status === 'טיוטה' && SEND_STATUS.indexOf(status) >= 0) {
            var miss = poMissing(po0.supplier_id, po0.items);
            var gaps0 = poOpenGaps(po0);
            if (gaps0.length) { toast(no + ' לא יוצאת לספק. חסר: ' + gaps0.join('; '), 'error'); renderTab(); return; }
            var noFilm = filmLines(po0).filter(function (it) { return it.film !== 'with' && it.film !== 'without'; });
            if (noFilm.length) { window.alert(no + ' לא יוצאת לספק: בהזמנה לחו"ל צריך לסמן מדבקת הגנה (עם או בלי) בכל שורה צבועה. חסר ב: ' + noFilm.map(function (it) { return it.cat || it.itemId; }).join(', ') + '. פותחים את ההזמנה לעריכה ובוחרים "מדבקת הגנה לכל השורות הצבועות".'); renderTab(); return; }
            // 23.12 (יורם: חסימה עם הערה קופצת): הזמנה לחו"ל לא יוצאת לספק כשלשורה צבועה אין קוד צבע של הספק
            if (po0.po_type === 'abroad') {
                var noCode = [];
                (po0.items || []).forEach(function (it, k) { if (it.color && !isRawColor(it.color) && !supColorFor(po0, it)) noCode.push('שורה ' + (k + 1) + ': ' + (it.cat || it.itemId) + ' ' + it.color); });
                if (noCode.length) {
                    window.alert(no + ' לא יוצאת לספק עד שמשלימים קוד צבע של הספק:\n\n' + noCode.join('\n') + (poColorSet(po0) === 'jumbo' ? '\n\n(הזמנה לג׳מבו: צריך את קודי הצבע של ג׳מבו)' : ''));
                    renderTab(); return;
                }
            }
            if (miss.length) { toast(no + ' לא יוצאת לספק: חסר מק״ט של ' + (po0.supplier_name || 'הספק') + ' ל-' + miss.join(', ') + '. משלימים במסך מקטי ספקים.', 'error'); renderTab(); return; }
        }
        st.busy = true;
        var r = await rpc('klil_po_set_status', { p_token: token(), p_po: no, p_status: status });
        st.busy = false;
        if (!r || !r.ok) { toast('הסטטוס לא עודכן: ' + reasonText(r), 'error'); renderTab(); return; }
        toast(no + ': ' + status, 'success'); refresh();
    }

    // ---------- קליטה ----------
    function openReceive(no) {
        var po = poByNumber(no); if (!po) return;
        if (!canReceive(po)) { toast(no + ': ' + (po.status === 'טיוטה' ? 'בטיוטה עוד לא הוזמן כלום, אין מה לקלוט.' : poLoaded(po) ? 'ה-PI עוד לא אושר. קליטה אחרי אישור ה-PI.' : 'קליטה אחרי שה-PI אושר.'), 'error'); return; }
        var got = receivedPerLine(po);
        st.dlg = { kind: 'recv', no: no, qty: {}, kg: {} };
        (po.items || []).forEach(function (it, i) { st.dlg.qty[i] = Math.max(0, num(it.qty) - num(got[i])); });
        // 26.12 (יורם: "למה קליטת קונטיינר?"): כשיש להזמנה קונטיינרים שסומנו בים, בוחרים קודם איזה קונטיינר הגיע.
        // הכמויות מתמלאות ממה שסומן בו, אפשר לשנות, והקליטה נרשמת על הקונטיינר הזה בלבד. קליטה ידנית נשארת כאפשרות קטנה
        if (seaConts(po).length) st.dlg.mode = 'pick';
        renderDlg();
    }
    // 26.12 (יורם: "קליטה חלק א' וקליטה חלק ב'"): כל קונטיינר בים הוא חלק, לפי סדר ההגעה
    // השם קבוע: נספר מכל הקונטיינרים שסומנו בהזמנה, גם אלה שכבר נקלטו, כך שחלק ב' נשאר חלק ב' אחרי שחלק א' נקלט
    function partName(n) { return 'חלק ' + ('אבגדהוזחטי'.charAt(n) || String(n + 1)) + "'"; }
    function seaParts(po) {
        var m = {}, order = [];
        (po.sea_items || []).forEach(function (x) { var k = x.container || ''; if (!(k in m)) { m[k] = x.eta || ''; order.push(k); } else if (x.eta) m[k] = x.eta; });
        return order.map(function (k, n) { return { k: k, eta: m[k], n: n }; }).sort(function (a, b) { return String(a.eta || '9').localeCompare(String(b.eta || '9')) || a.n - b.n; }).map(function (x) { return x.k; });
    }
    function partOf(po, k) { var ps = seaParts(po); return ps.length > 1 && ps.indexOf(k || '') >= 0 ? partName(ps.indexOf(k || '')) : ''; }
    function seaAll(po) { var t = { lines: {} }; seaConts(po).forEach(function (c) { Object.keys(c.lines).forEach(function (i) { t.lines[i] = (t.lines[i] || 0) + c.lines[i]; }); }); return t; }
    // הקונטיינרים שעוד בים בהזמנה: מספר, תאריך הגעה, מוטות, ומה בכל שורה (אחרי מה שכבר נקלט מהם)
    function seaConts(po) {
        var got = receivedPerLine(po), by = {}, order = [];
        (po.items || []).forEach(function (it, i) {
            var left = Math.max(0, num(it.qty) - num(got[i])); if (!(left > 0)) return;
            seaOpen(po, i, left).forEach(function (c) {
                var k = c.container || '';
                if (!by[k]) { by[k] = { container: k, eta: c.eta, bars: 0, lines: {} }; order.push(k); }
                by[k].bars += c.qty; by[k].lines[i] = (by[k].lines[i] || 0) + c.qty; if (c.eta) by[k].eta = c.eta;
            });
        });
        return order.map(function (k) { return by[k]; }).sort(function (a, b) { return String(a.eta || '9').localeCompare(String(b.eta || '9')); });
    }
    async function doReceive() {
        var d = st.dlg; if (!d || st.busy) return;
        var lines = [], rpo0 = poByNumber(d.no), hasTot = num(d.totalKg) > 0, split = rpo0 ? recvSplit(rpo0, d) : {}, theoM = rpo0 ? recvTheoMap(rpo0, d) : {}, noKg = !hasTot && Object.keys(d.qty).some(function (k) { return num(d.qty[k]) > 0 && !(num(d.kg[k]) > 0); });
        Object.keys(d.qty).forEach(function (k) {
            var q = num(d.qty[k]);
            if (q > 0) lines.push({ i: Number(k), qty: q, container: String(d.container || '').trim() || null, overTo: (d.overTo || {})[k] || null, weightKg: hasTot ? (num(split[k]) > 0 ? num(split[k]) : null) : (num(d.kg[k]) > 0 ? num(d.kg[k]) : (num(theoM[k]) > 0 ? num(theoM[k]) : null)) });
        });
        if (!lines.length) { toast('לא סומנו מוטות לקליטה', 'error'); return; }
        var rpo = poByNumber(d.no), rgot = rpo ? receivedPerLine(rpo) : {};
        // 26.12: יותר ממה שסומן בים בקונטיינר שנבחר צריך אישור מפורש, כי ההפרש אולי עוד בקונטיינר אחר או לא יצא
        if ((d.mode === 'cont' || d.mode === 'all') && rpo) {
            var cc = d.mode === 'all' ? seaAll(rpo) : seaConts(rpo).filter(function (c) { return c.container === (d.container || ''); })[0] || { lines: {} };
            var more = lines.filter(function (l) { return l.qty > num(cc.lines[l.i]); });
            if (more.length && !window.confirm('נקלט יותר ממה שסומן ' + (d.mode === 'all' ? 'בים' : 'בקונטיינר ' + (d.container || '')) + ': ' + more.map(function (l) { var it = rpo.items[l.i]; return (it.cat || it.itemId) + ' ' + fmt(l.qty, 0) + ' במקום ' + fmt(num(cc.lines[l.i]), 0); }).join(', ') + '. ההפרש אולי עוד בקונטיינר אחר. לקלוט בכל זאת?')) return;
        }
        var overs = rpo ? lines.filter(function (l) { var it = (rpo.items || [])[l.i]; return it && l.qty > num(it.qty) - num(rgot[l.i]); }) : [];
        var linked = rpo && rpo.customer_order_number;
        if (linked && overs.some(function (l) { return !l.overTo; })) { toast('צריך לבחור לכל עודף: למלאי פנוי או להזמנה ' + rpo.customer_order_number, 'error'); return; }
        if (overs.length && !window.confirm('מתקבל יותר ממה שהוזמן: ' + overs.map(function (l) { var it = rpo.items[l.i]; return (it.cat || it.itemId) + ' עודף ' + fmt(l.qty - (num(it.qty) - num(rgot[l.i])), 0) + (linked ? (l.overTo === 'order' ? ' (להזמנה ' + rpo.customer_order_number + ', הכמות בה תעלה)' : ' (למלאי פנוי)') : ''); }).join(', ') + '. העודף מופיע בדוח הפערים. לקלוט?')) return;
        if (noKg && !window.confirm('לא נרשם משקל בפועל (כולל או בשורה). בשורות בלי משקל ייקלט המשקל המחושב. לקלוט?')) return;
        // "הכול הגיע": כל שורה נרשמת על הקונטיינרים שסומנו בה, לפי סדר ההגעה, כדי שהסימון בים של כל אחד ירד. מה שמעבר לזה נרשם בלי קונטיינר
        if (d.mode === 'all' && rpo) {
            var cs2 = seaConts(rpo), out2 = [];
            lines.forEach(function (l) {
                var rest = l.qty, parts = [];
                cs2.forEach(function (c) { var t = Math.min(rest, num(c.lines[l.i])); if (t > 0) { parts.push({ q: t, c: c.container || null }); rest -= t; } });
                if (rest > 0 || !parts.length) parts.push({ q: rest > 0 ? rest : l.qty, c: null });
                parts.forEach(function (pt) { out2.push(Object.assign({}, l, { qty: pt.q, container: pt.c, weightKg: l.weightKg ? Math.round(l.weightKg * pt.q / l.qty * 1000) / 1000 : null })); });
            });
            lines = out2;
        }
        st.busy = true; renderDlg();
        var r = await rpc('klil_po_receive', { p_token: token(), p_po: d.no, p_lines: lines });
        st.busy = false;
        if (!r || !r.ok) { toast('הקליטה לא נשמרה: ' + reasonText(r), 'error'); renderDlg(); return; }
        st.dlg = null; renderDlg();
        toast(d.no + ': ' + r.status + '. הסחורה נכנסה למלאי' + (poByNumber(d.no) && poByNumber(d.no).customer_order_number ? ' ונשמרה להזמנה ' + poByNumber(d.no).customer_order_number : '') + (r.paint_dispatch ? '. נרשמה תעודת מצבעה ' + r.paint_dispatch + ' (סופק ישירות למצבעה)' : '') + '.', 'success');
        await refresh();
        if (st.ord.no) loadOrder(st.ord.no);
    }

    // ---------- שמירת מלאי ויציאה ללקוח (מחלון ההזמנה) ----------
    function ownReserved(orderNo, pid, len, state, color) {
        var t = 0;
        (st.ord.no === orderNo ? st.ord.res : []).forEach(function (r) {
            if (r.status === 'פעיל' && String(r.profile_id) === String(pid) && num(r.length_m) === num(len || 6) && r.state === state && (r.color || '') === (color || '')) t += num(r.qty);
        });
        return r2(t);
    }
    function shippedPerLine(orderNo) {
        var out = {};
        var src = (st.ord.no === orderNo && st.ord.loaded) ? st.ord.ships : ((st.shipsCache || {})[orderNo] || []);
        src.forEach(function (s) {
            if (s.status === 'בוטל') return;
            (s.items || []).forEach(function (x) { var k = x.line != null ? x.line : -1; out[k] = (out[k] || 0) + num(x.qty); });
        });
        return out;
    }
    function openReserve(orderNo) {
        var o = findOrder(orderNo); if (!o) { toast('ההזמנה לא נמצאה', 'error'); return; }
        st.dlg = { kind: 'reserve', orderNo: o.orderNumber, qty: {}, state: {} };
        (o.items || []).forEach(function (it, i) { st.dlg.state[i] = lineColor(o, it) ? 'painted' : 'raw'; st.dlg.qty[i] = 0; });
        if (!st.availLoaded) loadAvail();
        renderDlg();
    }
    async function doReserve() {
        var d = st.dlg; if (!d || st.busy) return;
        var o = findOrder(d.orderNo); if (!o) return;
        var jobs = [];
        (o.items || []).forEach(function (it, i) {
            var q = num(d.qty[i]); if (!(q > 0)) return;
            var stt = d.state[i], c = stt === 'raw' ? '' : lineColor(o, it);
            jobs.push({ pid: String(it.itemId), len: num(it.length) || 6, state: stt, color: c, qty: q, label: (it.cat || it.itemId) });
        });
        if (!jobs.length) { toast('לא סומנו כמויות לשמירה', 'error'); return; }
        st.busy = true; renderDlg();
        var errs = [];
        for (var j = 0; j < jobs.length; j++) {
            var x = jobs[j];
            var r = await rpc('klil_stock_reserve', { p_token: token(), p_order: d.orderNo, p_profile: x.pid, p_length: x.len, p_state: x.state, p_color: x.color, p_qty: x.qty });
            if (!r || !r.ok) errs.push(x.label + ': ' + reasonText(r));
        }
        st.busy = false;
        if (errs.length) toast('חלק מהשמירות לא נשמרו. ' + errs.join(' | '), 'error');
        else { toast('המלאי נשמר להזמנה ' + d.orderNo, 'success'); st.dlg = null; }
        renderDlg(); loadAvail(); loadOrder(d.orderNo);
    }
    // ---------- חוסר: קודם השלמה ממלאי פנוי, ורק אם אין, הורדת כמות בשורה עם סיבה (יורם 15.12) ----------
    async function openReduce(orderNo) {
        var o = findOrder(orderNo); if (!o) { toast('ההזמנה לא נמצאה', 'error'); return; }
        st.dlg = { kind: 'reduce', orderNo: o.orderNumber, lines: null, qty: {}, reason: '' };
        renderDlg();
        var r = await rpc('klil_order_line_short', { p_token: token(), p_order: o.orderNumber });
        if (!st.dlg || st.dlg.kind !== 'reduce') return;
        if (!r || !r.ok) { st.dlg.error = reasonText(r); renderDlg(); return; }
        st.dlg.lines = r.lines || [];
        renderDlg();
    }
    function reduceHtml() {
        var d = st.dlg;
        var h = '<h3>✂️ הורדת כמות בשורה · ' + esc(d.orderNo) + '</h3>' +
            '<div class="muted">קודם משלימים ממלאי פנוי ב"📌 שמירת מלאי". רק כשאין מלאי פנוי אפשר להוריד את הכמות. המחיר והמשקל של השורה יורדים איתה, והכמות המקורית נשמרת.</div>';
        if (d.error) return h + '<div class="warn">' + esc(d.error) + '</div>' + busyBtns('סגור', 'close');
        if (!d.lines) return h + '<div class="muted">טוען…</div>';
        h += '<div class="wrap"><table><thead><tr><th>פרופיל</th><th>הוזמן</th><th>שמור להזמנה</th><th>חסר</th><th>מלאי פנוי</th><th>כמות חדשה</th></tr></thead><tbody>';
        d.lines.forEach(function (x) {
            var i = x.i, can = num(x.canReduce), free = num(x.freeRaw) + num(x.freePainted);
            var cell;
            if (can > 0) cell = '<input type="number" min="' + num(x.minQty) + '" max="' + (num(x.qty) - 1) + '" step="1" style="width:80px" value="' + esc(d.qty[i] == null ? '' : d.qty[i]) + '" placeholder="' + num(x.qty) + '" onchange="KlilPurchase.dlgReduceQty(' + i + ',this.value)"><div class="muted">אפשר עד ' + fmt(x.minQty, 0) + '</div>';
            else if (num(x.short) > 0 && free > 0) cell = '<span class="warn" style="margin:0">יש מלאי פנוי: להשלים ב"שמירת מלאי"</span>';
            else cell = '<span class="muted">' + (num(x.short) > 0 ? 'לא ניתן' : 'אין חוסר') + '</span>';
            h += '<tr><td><b>' + esc(x.cat || '') + '</b>' + (x.originalQty != null ? '<div class="muted">במקור ' + fmt(x.originalQty, 0) + '</div>' : '') + '</td>' +
                '<td>' + fmt(x.qty, 0) + '</td><td>' + fmt(x.held, 0) + '</td><td>' + (num(x.short) > 0 ? '<b class="neg">' + fmt(x.short, 0) + '</b>' : '0') + '</td>' +
                '<td>' + (free > 0 ? fmt(x.freeRaw, 0) + ' גולמי' + (num(x.freePainted) > 0 ? ', ' + fmt(x.freePainted, 0) + ' צבוע' : '') : '0') + '</td><td>' + cell + '</td></tr>';
        });
        h += '</tbody></table></div>';
        h += '<label>סיבה (חובה)<textarea id="klilReduceReason" rows="2" style="width:100%;box-sizing:border-box" oninput="KlilPurchase.dlgReduceReason(this.value)">' + esc(d.reason || '') + '</textarea></label>';
        return h + busyBtns('✂️ הורד כמות', 'doReduce', 'org');
    }
    async function doReduce() {
        var d = st.dlg; if (!d || st.busy || !d.lines) return;
        var jobs = d.lines.filter(function (x) { return d.qty[x.i] != null && d.qty[x.i] !== '' && num(d.qty[x.i]) < num(x.qty); });
        if (!jobs.length) { toast('לא נרשמה כמות חדשה באף שורה', 'error'); return; }
        var bad = jobs.filter(function (x) { return num(d.qty[x.i]) < num(x.minQty); });
        if (bad.length) { toast('אפשר להוריד רק עד: ' + bad.map(function (x) { return x.cat + ' ' + fmt(x.minQty, 0); }).join(', '), 'error'); return; }
        if (String(d.reason || '').trim().length < 3) { toast('חובה לרשום סיבה', 'error'); return; }
        if (!window.confirm('להוריד כמות בהזמנה ' + d.orderNo + ': ' + jobs.map(function (x) { return x.cat + ' ' + fmt(x.qty, 0) + ' ← ' + fmt(d.qty[x.i], 0); }).join(', ') + '. המחיר והמשקל של השורה יירדו בהתאם. להמשיך?')) return;
        st.busy = true; renderDlg();
        var errs = [];
        for (var j = 0; j < jobs.length; j++) {
            var x = jobs[j];
            var r = await rpc('klil_order_line_reduce', { p_token: token(), p_order: d.orderNo, p_line: Number(x.i), p_new: num(d.qty[x.i]), p_reason: String(d.reason).trim() });
            if (!r || !r.ok) errs.push(x.cat + ': ' + reasonText(r));
        }
        st.busy = false;
        var no = d.orderNo;
        if (errs.length) { toast('חלק מהשורות לא עודכנו. ' + errs.join(' | '), 'error'); renderDlg(); }
        else { toast('הכמות עודכנה בהזמנה ' + no, 'success'); st.dlg = null; renderDlg(); }
        try { if (typeof refreshSupplierOrdersNow === 'function') await refreshSupplierOrdersNow(false); } catch (e) {}
        try { var ov = document.getElementById('largeOrderViewEditOverlay'); if (ov && ov.style.display !== 'none' && typeof openLargeOrderViewEditModal === 'function') openLargeOrderViewEditModal(no); } catch (e) {}
        loadOrder(no);
    }
    // מלאי לכל שורה בטופס ההזמנה (צפה בטופס הזמנה): הוזמן / שמור / חסר. במסך בלבד (יורם 15.12)
    async function formStock(no) {
        var body = document.getElementById('excelModalBody'); if (!body || !no) return;
        var old = document.getElementById('klilFormStock'); if (old) old.remove();
        if (!adminNow()) return; // 20.12: דוח יתרות למנהל בלבד
        var r = await rpc('klil_order_line_short', { p_token: token(), p_order: no });
        body = document.getElementById('excelModalBody');
        if (!body || !r || !r.ok || !(r.lines || []).length) return;
        var anyShort = r.lines.some(function (x) { return num(x.short) > 0; });
        // מסגרת עם גלילה משלה וכותרת קבועה, וכפתור "הדפס טבלה" נפרד (יורם 16.12)
        var h = '<div id="klilFormStock" class="klil-screen-only" style="margin-top:10px;border:1.5px solid ' + (anyShort ? '#b91c1c' : '#166534') + ';border-radius:8px;padding:8px;background:#fff">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span><b style="color:#002060;font-size:1.05rem">📦 דוח יתרות</b> <b style="color:#002060">הזמנה ' + esc(no) + '</b> <span style="color:#667781;font-size:0.82rem">(' + r.lines.length + ' שורות)</span></span>' +
            '<button type="button" onclick="KlilPurchase.printFormStock(' + esc(JSON.stringify(no)) + ')" style="background:#002060;color:#fff;border:none;border-radius:6px;padding:5px 12px;cursor:pointer;font-weight:bold">🖨️ הדפס טבלה</button></div>' +
            '<div class="klil-fs-scroll" style="max-height:340px;overflow:auto;margin-top:6px;border:1px solid #e2e8f0;border-radius:6px">' +
            '<table style="width:100%;border-collapse:separate;border-spacing:0;font-size:0.85rem"><thead><tr>' +
            ['פרופיל', 'הוזמן', 'התקבל', 'חסר / עודף', 'מלאי פנוי'].map(function (t) { return '<th style="position:sticky;top:0;z-index:1;border:1px solid #ccc;padding:4px 3px;background:#002060;color:#fff">' + t + '</th>'; }).join('') + '</tr></thead><tbody>';
        r.lines.forEach(function (x) {
            var free = num(x.freeRaw) + num(x.freePainted), sh = num(x.short), over = num(x.ships) - num(x.ordered);
            var td = function (v, st) { return '<td style="border:1px solid #ccc;padding:3px;text-align:center' + (st || '') + '">' + v + '</td>'; };
            h += '<tr>' + td('<b>' + esc(x.cat || '') + '</b>') + td(fmt(x.ordered != null ? x.ordered : x.qty, 0)) + td(fmt(num(x.ships), 0)) +
                td(sh > 0 ? 'חסר ' + fmt(sh, 0) : over > 0 ? 'עודף ' + fmt(over, 0) : '✓', sh > 0 ? ';color:#b91c1c;font-weight:bold' : over > 0 ? ';color:#1d4ed8;font-weight:bold' : ';color:#166534') + td(free > 0 ? fmt(free, 0) : '0') + '</tr>';
        });
        h += '</tbody></table></div></div>';
        var tmp = document.createElement('div'); tmp.innerHTML = h;
        body.appendChild(tmp.firstChild);
    }
    function printFormStock(no) {
        var box = document.getElementById('klilFormStock'); var tbl = box && box.querySelector('table');
        if (!tbl) { toast('הטבלה עוד לא נטענה.'); return; }
        var ord = null;
        try { ord = (typeof ordersRepository !== 'undefined' && Array.isArray(ordersRepository)) ? ordersRepository.find(function (o) { return o.orderNumber === no; }) : null; } catch (e) {}
        var d = new Date(), p2 = function (n) { return (n < 10 ? '0' : '') + n; };
        var win = window.open('', '_blank', 'width=900,height=800');
        if (!win) { alert('נא לאפשר חלונות קופצים (Pop-ups) בדפדפן.'); return; }
        var clone = tbl.cloneNode(true);
        clone.querySelectorAll('th').forEach(function (th) { th.style.position = 'static'; });
        win.document.open();
        win.document.write('<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="utf-8"><title>דוח יתרות ' + esc(no) + '</title><style>' +
            '@page{size:A4 portrait;margin:12mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font-family:Arial,Tahoma,sans-serif;direction:rtl;color:#1e293b;font-size:12px}' +
            'h1{color:#002060;font-size:18px;margin:0 0 4px}.meta{color:#475569;margin-bottom:8px}.gold{height:3px;background:#c9a227;margin:6px 0 10px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:4px;text-align:center}thead{display:table-header-group}tr{page-break-inside:avoid}' +
            '</style></head><body><h1>דוח יתרות</h1><div style="font-weight:bold;color:#002060">הזמנה ' + esc(no) + '</div><div class="meta">' + esc(ord ? (ord.businessName || '') : '') + ' | הודפס ' + p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + '</div><div class="gold"></div>' +
            clone.outerHTML + '</body></html>');
        win.document.close(); win.focus();
        setTimeout(function () { win.print(); setTimeout(function () { try { win.close(); } catch (e) {} }, 300); }, 300);
    }
    // ---------- עמודת "מהמצבעה" בחלון ההזמנה, ומשקל בפועל לכל שורה (יורם 15.12) ----------
    function paintBackCell(idx) {
        var x = (st.ord.lines || []).filter(function (l) { return Number(l.i) === Number(idx); })[0];
        if (!x) return '<span style="color:#94a3b8">—</span>';
        var held = num(x.held), sh = num(x.short), ships = num(x.ships), back = num(x.paintBack), atShop = Math.max(0, num(x.sent) - back);
        var h = '<div><b>' + fmt(ships, 0) + '</b></div>';
        var over = ships - num(x.ordered);
        h += sh > 0 ? '<div style="color:#b91c1c;font-weight:bold;font-size:0.85rem">חסר ' + fmt(sh, 0) + '</div>'
            : over > 0 ? '<div style="color:#1d4ed8;font-weight:bold;font-size:0.85rem">עודף ' + fmt(over, 0) + '</div>'
            : '<div style="color:#166534;font-size:0.8rem">✓ הכול</div>';
        if (atShop > 0) h += '<div style="color:#667781;font-size:0.75rem">' + fmt(atShop, 0) + ' עוד במצבעה</div>';
        return h;
    }
    function fillPaintBack() {
        var ov = document.getElementById('largeOrderViewEditOverlay');
        if (!ov || ov.style.display === 'none') return;
        ov.querySelectorAll('td.klil-paintback').forEach(function (td) {
            var html = paintBackCell(td.getAttribute('data-line'));
            if (td.__html !== html) { td.innerHTML = html; td.__html = html; }
        });
    }
    function openWeights(no) {
        var o = findOrder(no); if (!o) { toast('ההזמנה לא נמצאה', 'error'); return; }
        st.dlg = { kind: 'weights', orderNo: o.orderNumber, total: '' };
        renderDlg();
        if (st.ord.no !== o.orderNumber || !st.ord.lines) loadOrder(o.orderNumber);
    }
    function splitBase(x) {  // the line's share: bars that ship (or ordered, if nothing is held yet) × weight per bar
        var q = num(x.qty), per = num(x.perBar) || (q ? num(x.theoKg) / q : 0), bq = num(x.held) + num(x.used) > 0 ? num(x.held) + num(x.used) : q;
        return per * bq;
    }
    function weightsHtml() {
        var d = st.dlg, lines = st.ord.no === d.orderNo ? st.ord.lines : null;
        var h = '<h3>⚖️ משקל כולל בפועל · ' + esc(d.orderNo) + '</h3>' +
            '<div class="muted">משקל אחד להזמנה. הוא נכנס מהקליטה במצבעה ואפשר לתקן אותו. הוא מתחלק בין השורות לפי המשקל המחושב של מה שיוצא ללקוח, והחיוב לפיו: משקל × מחיר לק״ג.</div>';
        if (!lines) return h + '<div class="muted">טוען…</div>';
        var now = lines.reduce(function (a, x) { return a + num(x.weight); }, 0), base = lines.reduce(function (a, x) { return a + splitBase(x); }, 0);
        var tot = d.total !== '' && num(d.total) > 0 ? num(d.total) : now, sum = 0;
        h += '<div style="margin:8px 0"><b>משקל כולל בפועל:</b> <input type="number" min="0" step="0.1" style="width:120px" value="' + esc(d.total) + '" placeholder="' + fmt(now, 1) + '" onchange="KlilPurchase.dlgTotalWeight(this.value)"> ק״ג' +
            ' <span class="muted">עכשיו בהזמנה: ' + fmt(now, 1) + ' ק״ג' + (st.ord.manualKg ? ' (הוזן ידנית)' : '') + '</span></div>';
        h += '<div class="wrap"><table><thead><tr><th>פרופיל</th><th>הוזמן</th><th>יוצא ללקוח</th><th>משקל מחושב</th><th>משקל אחרי חלוקה</th><th>סה״כ שורה</th></tr></thead><tbody>';
        lines.forEach(function (x, k) {
            var w = base > 0 ? (k === lines.length - 1 ? tot - sum : Math.round(tot * splitBase(x) / base * 1000) / 1000) : 0; sum += w;
            var total = x.unitType === 'kg' && x.unitPrice != null ? fmt(w * num(x.unitPrice), 2) + ' ₪' : '—';
            h += '<tr><td><b>' + esc(x.cat || '') + '</b></td><td>' + fmt(x.ordered, 0) + '</td><td>' + fmt(x.ships, 0) + '</td>' +
                '<td>' + fmt(splitBase(x), 1) + '</td><td><b>' + fmt(w, 1) + '</b></td><td>' + total + '</td></tr>';
        });
        h += '</tbody></table></div>';
        if (st.ord.manualKg) h += '<div style="margin-top:6px"><button class="u-btn sm" onclick="KlilPurchase.weightReset()">↺ חזרה למשקל מהמצבעה</button></div>';
        return h + busyBtns('💾 שמור משקל', 'doWeights', 'go');
    }
    async function afterWeights(no) {
        try { if (typeof refreshSupplierOrdersNow === 'function') await refreshSupplierOrdersNow(false); } catch (e) {}
        try { var ov = document.getElementById('largeOrderViewEditOverlay'); if (ov && ov.style.display !== 'none' && typeof openLargeOrderViewEditModal === 'function') openLargeOrderViewEditModal(no); } catch (e) {}
        loadOrder(no);
    }
    async function saveTotal(no, kg) {
        var r = await rpc('klil_order_set_total_weight', { p_token: token(), p_order: no, p_kg: kg });
        return (r && r.ok) ? '' : reasonText(r);
    }
    async function doWeights() {
        var d = st.dlg; if (!d || st.busy) return;
        var kg = num(d.total);
        if (!(kg > 0)) { toast('צריך לרשום משקל כולל', 'error'); return; }
        if (!window.confirm('לרשום בהזמנה ' + d.orderNo + ' משקל כולל בפועל ' + fmt(kg, 1) + ' ק״ג? הוא יתחלק בין השורות, והמחיר של כל שורה ישתנה לפי המשקל שלה.')) return;
        st.busy = true; renderDlg();
        var e = await saveTotal(d.orderNo, kg), no = d.orderNo;
        st.busy = false;
        if (e) { toast('לא נשמר: ' + e, 'error'); renderDlg(); return; }
        toast('המשקל עודכן בהזמנה ' + no, 'success'); st.dlg = null; renderDlg();
        afterWeights(no);
    }
    async function weightReset() {
        var d = st.dlg; if (!d || st.busy) return;
        if (!window.confirm('לבטל את המשקל הכולל שהוזן, ולחזור למשקל מהמצבעה (או למחושב אם לא נקלט)?')) return;
        st.busy = true; renderDlg();
        var e = await saveTotal(d.orderNo, null), no = d.orderNo;
        st.busy = false;
        if (e) { toast('לא נשמר: ' + e, 'error'); renderDlg(); return; }
        toast('הוחזר למשקל מהמצבעה', 'success'); st.dlg = null; renderDlg(); afterWeights(no);
    }
    async function release(id) {
        if (st.busy) return;
        if (!window.confirm('לשחרר את השמירה? הכמות תחזור למלאי הפנוי.')) return;
        st.busy = true;
        var r = await rpc('klil_stock_release', { p_token: token(), p_id: Number(id) });
        st.busy = false;
        if (!r || !r.ok) { toast('השחרור לא בוצע: ' + reasonText(r), 'error'); return; }
        toast('השמירה שוחררה', 'success'); loadAvail(); if (st.ord.no) loadOrder(st.ord.no);
    }
    async function openShip(orderNo) {
        var o = findOrder(orderNo); if (!o) { toast('ההזמנה לא נמצאה', 'error'); return; }
        var b = await rpc('klil_order_shipments', { p_token: token(), p_order: o.orderNumber });
        if (!b || !b.ok) { toast('לא הצלחתי לטעון מה כבר יצא בהזמנה הזאת. נסה שוב.', 'error'); return; }
        st.shipsCache = st.shipsCache || {}; st.shipsCache[o.orderNumber] = b.rows || [];
        if (st.ord.no === o.orderNumber) st.ord.ships = b.rows || [];
        var shipped = shippedPerLine(o.orderNumber);
        var anyLeft = (o.items || []).some(function (it, i) { return num(it.qty) - num(shipped[i]) > 0; });
        if (!anyLeft) { toast('הזמנה ' + o.orderNumber + ' כבר סופקה במלואה. אין מה להוציא.', 'info'); return; }
        st.dlg = { kind: 'ship', orderNo: o.orderNumber, qty: {}, kg: {}, state: {} };
        (o.items || []).forEach(function (it, i) {
            st.dlg.state[i] = lineColor(o, it) ? 'painted' : 'raw';
            st.dlg.qty[i] = Math.max(0, num(it.qty) - num(shipped[i]));
        });
        if (!st.availLoaded) loadAvail();
        renderDlg();
    }
    async function doShip() {
        var d = st.dlg; if (!d || st.busy) return;
        var o = findOrder(d.orderNo); if (!o) return;
        var lines = [];
        (o.items || []).forEach(function (it, i) {
            var q = num(d.qty[i]); if (!(q > 0)) return;
            if (num(it.qty) - num(shippedPerLine(o.orderNumber)[i]) <= 0) return;
            lines.push({ i: i, qty: q, weightKg: num(d.kg[i]) > 0 ? num(d.kg[i]) : null, color: d.state[i] === 'raw' ? '' : lineColor(o, it) });
        });
        if (!lines.length) { toast('לא סומנו מוטות ליציאה', 'error'); return; }
        st.busy = true; renderDlg();
        var r = await rpc('klil_order_ship', { p_token: token(), p_order: d.orderNo, p_lines: lines });
        st.busy = false;
        if (!r || !r.ok) { toast('היציאה לא נרשמה: ' + reasonText(r), 'error'); renderDlg(); return; }
        st.dlg = null; renderDlg();
        toast('נרשמה יציאה ' + r.shipment_number + '. המלאי ירד והשמירות של ההזמנה נוצלו.', 'success');
        loadAvail(); loadOrder(d.orderNo);
        try { if (window.KlilInventory && window.KlilInventory.refresh) window.KlilInventory.refresh(false); } catch (e) {}
    }

    // ---------- דוח פערים וסגירה ידנית ----------
    async function openGaps(no) {
        st.dlg = { kind: 'gaps', no: no, loading: true, rows: [], note: '', info: null };
        renderDlg();
        var r = await rpc('klil_po_gaps', { p_token: token(), p_po: no });
        if (!st.dlg || st.dlg.kind !== 'gaps' || st.dlg.no !== no) return;
        st.dlg.loading = false;
        if (!r || !r.ok) { st.dlg.err = reasonText(r); renderDlg(); return; }
        st.dlg.rows = r.rows || []; st.dlg.info = r;
        renderDlg();
    }
    // העברת חוסרים כשיש מוטות בים: השרת היום מעביר את כל מה שלא התקבל, גם מה שבים. נפתח רק אחרי תיקון בשרת שמוריד את מה שבים
    var CARRY_SEA_SERVER = false;
    // 26.12 הצעה: עמודת "הפרש" מראה רק חוסר אמיתי (הוזמן פחות התקבל פחות בים). מתג נפרד
    var GAP_DIFF_REAL = true;
    // סגירה ידנית כשיש מוטות בים: מוסתרת עד החלטה של יורם (מתג אחד להסרה)
    var CLOSE_HIDE_SEA = false;
    var GAP_CLS = { 'תקין': 'b-ok', 'חוסר': 'b-no-strong', 'עודף': 'b-way', 'לא הוזמן': 'b-closed' };
    function closeBtn() { return '<div class="u-bar" style="margin-top:10px"><button class="u-btn" onclick="KlilPurchase.close()">סגור</button></div>'; }
    function gapsHtml() {
        var d = st.dlg, po = poByNumber(d.no) || {}, info = d.info || {};
        var status = info.status || poShown(po);
        var h = '<h3>📋 דוח פערים: ' + esc(d.no) + '</h3><div class="muted" style="margin-bottom:8px">' + esc(po.supplier_name || '') + ' · ' + badge(status) + '</div>';
        if (d.loading) return h + '<div class="muted">טוען…</div>';
        if (d.err) return h + '<div class="warn">' + esc(d.err) + '</div>' + closeBtn();
        var shortN = 0, overN = 0, seaN = 0, cs = OPEN.indexOf(po.status) >= 0 ? seaConts(po) : [];
        // 26.12 (יורם: "כל זמן שהוא לא בים, הכפתור צריך להיות קיים. אם זה בים, הוא לא רלוונטי"): מוטות שבים מוצגים "בים" עם החלק והתאריך,
        // וחוסר הוא רק מה שלא התקבל ולא בים
        var seaOf = function (g) {
            var out = [];
            (po.items || []).forEach(function (it, i) {
                if (String(it.itemId) !== String(g.item_id) || num(it.length || 6) !== num(g.length_m || 6) || String(it.color || '') !== String(g.color || '')) return;
                cs.forEach(function (c) { var q = num(c.lines[i]); if (q > 0) { var e = out.filter(function (x) { return x.c === c; })[0]; if (e) e.q += q; else out.push({ c: c, q: q }); } });
            });
            return out;
        };
        h += '<div class="wrap"><table><thead><tr><th>פרופיל</th><th>אורך</th><th>צבע</th><th>הוזמן</th><th>התקבל</th>' + (cs.length ? '<th>בים</th>' : '') + '<th>הפרש</th><th>ק״ג הוזמן</th><th>ק״ג התקבל</th><th>מצב</th></tr></thead><tbody>';
        if (!d.rows.length) h += '<tr><td colspan="10" class="empty">אין שורות</td></tr>';
        d.rows.forEach(function (g) {
            var sea = g.gap === 'חוסר' ? seaOf(g) : [], seaQ = sea.reduce(function (t, x) { return t + x.q; }, 0), realShort = Math.max(0, -num(g.diff_qty) - seaQ);
            g.real_short = g.gap === 'חוסר' ? realShort : 0; g.sea_qty = seaQ;
            if (g.gap === 'חוסר' && realShort > 0) shortN++;
            if (seaQ > 0) seaN++;
            if (g.gap === 'עודף' || g.gap === 'לא הוזמן') overN++;
            var df = num(g.diff_qty);
            if (GAP_DIFF_REAL && g.gap === 'חוסר' && seaQ > 0) df = realShort > 0 ? -realShort : 0; // 26.12: הפרש רק על מה שחסר באמת, בלי מה שבים
            h += '<tr><td><b>' + esc(g.descr || (catById(g.item_id) || {}).cat || '') + '</b></td><td>' + fmt(g.length_m, 1) + ' מ׳</td><td>' + esc(g.color || 'גולמי') + '</td>' +
                '<td>' + fmt(g.ordered_qty, 0) + '</td><td>' + fmt(g.received_qty, 0) + '</td>' +
                (cs.length ? '<td>' + (sea.length ? sea.map(function (x) { return '🚢 <b>' + fmt(x.q, 0) + '</b> ' + esc(partOf(po, x.c.container) || 'בים') + (x.c.eta ? '<div class="muted">מגיע ' + esc(dShort(x.c.eta)) + '</div>' : ''); }).join('<br>') : '—') + '</td>' : '') +
                '<td class="' + (df < 0 ? 'neg' : df > 0 ? 'resv' : '') + '">' + (df > 0 ? '+' : '') + fmt(df, 0) + '</td>' +
                '<td>' + fmt(g.ordered_weight, 1) + '</td><td>' + fmt(g.received_weight, 1) + '</td><td>' +
                (g.gap === 'חוסר' && seaQ > 0 ? (realShort > 0 ? '<span class="badge b-no-strong">חסר ' + fmt(realShort, 0) + '</span>' : '<span class="badge b-way">בים</span>') : '<span class="badge ' + (GAP_CLS[g.gap] || '') + '">' + esc(g.gap) + '</span>') + '</td></tr>';
        });
        h += '</tbody></table></div>';
        // 26.12 (יורם: "סך הכל בים והמשקל שלהם"): שורת סיכום רק כשיש משהו בים. המשקל כמו בקליטה: משקל הספק כשהכללים אומרים, אחרת המשקל המחושב
        if (seaN) {
            var sb = 0, sk = 0, noW = [];
            cs.forEach(function (c) { Object.keys(c.lines).forEach(function (i) {
                var it = (po.items || [])[i] || {}, q = num(c.lines[i]), tx = { itemId: it.itemId, cat: it.cat, qty: q, length: it.length };
                var kg = isAlug(po.supplier_id) && supKgM(po.supplier_id, tx) > 0 ? supLineKg(po.supplier_id, tx) : lineKg(tx);
                sb += q; if (num(kg) > 0) sk += num(kg); else if (noW.indexOf(it.cat || it.itemId) < 0) noW.push(it.cat || it.itemId);
            }); });
            h += '<div style="margin-top:6px"><b>סה״כ בים: ' + fmt(sb, 0) + ' מוטות · ' + (noW.length ? 'משקל לא ידוע (' + esc(noW.join(', ')) + ' בלי משקל)' : fmt(sk, 2) + ' ק״ג') + '</b></div>';
        }
        h += '<div class="muted" style="margin-top:6px">' + (shortN ? shortN + ' שורות בחוסר' : 'אין חוסרים') + (seaN ? ' · ' + seaN + ' שורות בים, עוד לא הגיעו' : '') + (overN ? ' · ' + overN + ' שורות בעודף או שלא הוזמנו' : '') +
            (info.cost_per_kg_ils != null ? ' · עלות לק״ג ₪' + fmt(info.cost_per_kg_ils, 2) + (info.cost_final ? ' (סופית)' : ' (זמנית)') : '') + '</div>';
        if (status === 'נסגר ידנית') {
            h += '<div class="card" style="background:#fef3c7;margin-top:10px"><b>נסגרה ידנית</b>' + (info.closed_by ? ' ע״י ' + esc(info.closed_by) : '') +
                (info.closed_at ? ' · ' + esc(dShort(info.closed_at)) : '') + '<div>' + esc(info.close_note || '') + '</div>' +
                (po.carried_to_po ? '<div>החוסרים עברו להזמנה <b>' + esc(po.carried_to_po) + '</b></div>' : '') + '</div>';
            return h + closeBtn();
        }
        // סגירה ידנית כשיש מוטות בים: ההזמנה נסגרת והחלק שבים לא יוכל להיקלט ממנה. מוסתר בינתיים (CLOSE_HIDE_SEA), עד שיורם יחליט
        if (status === 'התקבל חלקית' && seaN && CLOSE_HIDE_SEA && !(shortN && CARRY_SEA_SERVER)) {
            return h + '<div class="card" style="background:#eff6ff;margin-top:10px">יש בהזמנה מוטות בים. סגירה והעברת חוסרים אחרי שהם נקלטים.</div>' + closeBtn();
        }
        if (status === 'התקבל חלקית') {
            h += '<div class="warn" style="margin-top:10px">סגירה ידנית: ההזמנה נסגרת עם מה שהגיע, ואי אפשר לקלוט ממנה יותר. כל העלויות הנלוות (הובלה ימית, מכס, הובלה יבשתית ופריקה) נטענות על מה שהגיע, והעלות לק״ג הופכת לסופית.</div>' +
                field('למה סוגרים (חובה)', '<textarea id="klilPurCloseNote" rows="2" style="width:100%;box-sizing:border-box" placeholder="למשל: הספק לא ישלים את החוסר" onchange="KlilPurchase.closeNote(this.value)">' + esc(d.note || '') + '</textarea>');
            var b = st.busy ? ' disabled' : '';
            return h + '<div class="u-bar" style="margin-top:10px">' + (seaN && CLOSE_HIDE_SEA ? '' : '<button class="u-btn org" onclick="KlilPurchase.doClose()"' + b + '>🔒 סגירה ידנית</button>') +
                (shortN && (!seaN || CARRY_SEA_SERVER) ? '<button class="u-btn go" onclick="KlilPurchase.doCarry()"' + b + ' title="סוגר את ההזמנה ופותח הזמנת רכש חדשה לאותו ספק רק עם השורות החסרות">➡️ העבר חוסרים להזמנה חדשה</button>' : '') +
                '<button class="u-btn" onclick="KlilPurchase.close()"' + b + '>ביטול</button>' + (st.busy ? '<span class="muted">שומר…</span>' : '') + '</div>' + (shortN && seaN && !CARRY_SEA_SERVER ? '<div class="muted" style="margin-top:6px">העברת חוסרים להזמנה חדשה תופיע אחרי שהחלק שבים ייקלט, כדי שמוטות שבים לא יוזמנו פעמיים.</div>' : '');
        }
        return h + closeBtn();
    }
    async function doClose() {
        var d = st.dlg; if (!d || d.kind !== 'gaps' || st.busy) return;
        var el = document.getElementById('klilPurCloseNote'); if (el && el.value.trim()) d.note = el.value;
        var note = String(d.note || '').trim();
        if (note.length < 3) { toast('צריך לכתוב למה סוגרים את ההזמנה', 'error'); return; }
        // 26.12 (יורם: "צריך ברגע שלוחצים, שתקפוץ הערה, שאומרת מה הוא עושה"): ההערה אומרת מה הסגירה עושה, וכמה מוטות עוד בים ובאיזה חלק.
        // הסגירה תמיד אפשרית ("אם אני מחליט לסגור באמת את ההזמנה, אז שתהיה לי אופציה")
        var cpo = poByNumber(d.no), cs = cpo ? seaConts(cpo) : [], seaBars = cs.reduce(function (t, c) { return t + c.bars; }, 0);
        if (!window.confirm('סגירה ידנית של ' + d.no + ': זה סוגר את כל ההזמנה עם מה שהגיע, ואי אפשר יהיה לקלוט ממנה יותר.' +
            (seaBars ? '\n\nעוד ' + fmt(seaBars, 0) + ' מוטות בים: ' + cs.map(function (c) { return (partOf(cpo, c.container) || 'קונטיינר') + ' ' + (c.container || '') + ' (' + fmt(c.bars, 0) + ' מוטות' + (c.eta ? ', מגיע ' + dShort(c.eta) : '') + ')'; }).join(', ') + '. אחרי הסגירה הם לא ייקלטו מההזמנה הזאת.' : '') +
            '\n\nלסגור?')) return;
        st.busy = true; renderDlg();
        var r = await rpc('klil_po_close', { p_token: token(), p_po: d.no, p_note: note });
        st.busy = false;
        if (!r || !r.ok) { toast('ההזמנה לא נסגרה: ' + reasonText(r), 'error'); renderDlg(); return; }
        st.dlg = null; renderDlg();
        toast(d.no + ' נסגרה ידנית' + (r.cost_per_kg_ils != null ? '. עלות סופית לק״ג ₪' + fmt(r.cost_per_kg_ils, 2) : ''), 'success');
        await refresh();
    }

    async function doCarry() {
        var d = st.dlg; if (!d || d.kind !== 'gaps' || st.busy) return;
        var n = d.rows.filter(function (g) { return g.gap === 'חוסר' && (g.real_short == null || g.real_short > 0); }).length;
        if (!window.confirm('לסגור את ' + d.no + ' ולפתוח הזמנת רכש חדשה לאותו ספק עם ' + n + ' השורות החסרות? ההזמנה החדשה תיפתח כטיוטה.')) return;
        st.busy = true; renderDlg();
        var r = await rpc('klil_po_carry', { p_token: token(), p_po: d.no });
        st.busy = false;
        if (!r || !r.ok) { toast('החוסרים לא הועברו: ' + reasonText(r), 'error'); renderDlg(); return; }
        st.dlg = null; renderDlg();
        toast(d.no + ' נסגרה, ונפתחה ' + r.new_po + ' עם ' + r.lines + ' שורות חסרות (טיוטה)', 'success');
        await refresh();
    }

    // ---------- הדפסת הזמנת רכש ----------
    // תמונת פרופיל: מאותו מקור כמו הדפסת הצעת מחיר (התמונה שבשורת הקטלוג באתר)
    function poImg(id) {
        try { var im = id ? document.querySelector('.item-row[data-id="' + String(id).replace(/"/g, '') + '"] img') : null; return im ? im.getAttribute('src') || '' : ''; } catch (e) { return ''; }
    }
    // מסמך הזמנת הרכש להדפסה
    // הזמנה "בים": השורות נשמרות כמו שהן, ורק המחיר מתעדכן מהמסך (השרת בודק את זה)
    function seaItems(orig, scr) {
        return (orig || []).map(function (o, i) {
            var x = scr[i] || {}, n = Object.assign({}, o);
            delete n.price_per_kg; delete n.unit_price; delete n.price;
            if (x.price !== '' && x.price != null && isFinite(Number(x.price))) { if (x.ptype === 'kg') n.price_per_kg = num(x.price); else n.unit_price = num(x.price); }
            return n;
        });
    }
    // ---------- קודי צבע אצל ספק (22.12, יורם) ----------
    // הזמנת רכש שמקושרת להזמנה של לקוח שמסומן "ג'מבו" מקבלת את קודי ג'מבו; כל השאר את הקודים הרגילים. חסר קוד = התראה, בלי ניחוש
    st.scol = { codes: [], customers: {}, loaded: false };
    async function loadSupColors() {
        var r = await rpc('klil_supplier_colors_get', { p_token: token() });
        if (!r || !r.ok) return;
        st.scol = { codes: r.codes || [], customers: r.customers || {}, loaded: true };
        renderDlg();
        try { document.querySelectorAll('[data-kpur-cset]').forEach(function (el) { el.value = st.scol.customers[el.getAttribute('data-kpur-cset')] || 'regular'; el.disabled = false; }); } catch (e) {}
    }
    var RAW_COLORS = ['', '00', 'MF', 'מיל פיניש', 'ללא ציפוי', 'גולמי', 'ללא'];
    function isRawColor(t) { return RAW_COLORS.indexOf(String(t || '').trim().toUpperCase()) >= 0; }
    // 24.12 (יורם: "פרוטקטיב פילם... עם או בלי מדבקת הגנה. שזה משהו שחייב לציין בהזמנה"): רק בשורות צבועות
    // 24.12 (יורם: "הזמנות חו"ל חייבות לציין את הפרוטקטיב פילם... זה דרישה שלנו"): רק בהזמנה לחו"ל
    function filmLines(po) { return po && po.po_type === 'abroad' ? (po.items || []).filter(function (it) { return !isRawColor(it.color); }) : []; }
    function filmText(it, en) { if (isRawColor(it.color)) return ''; return it.film === 'with' ? (en ? 'Yes' : 'עם') : it.film === 'without' ? (en ? 'No' : 'בלי') : ''; }
    function filmSelect(p, it, i, dis) {
        if (p.po_type !== 'abroad' || isRawColor(it.color)) return '';
        var miss = !it.film;
        return '<div style="margin-top:3px;font-size:12px">מדבקת הגנה: <select onchange="KlilPurchase.item(' + i + ',\'film\',this.value)"' + dis + (miss ? ' style="border:1px solid #dc2626"' : '') + '>' +
            '<option value=""' + (miss ? ' selected' : '') + '>בחר</option><option value="with"' + (it.film === 'with' ? ' selected' : '') + '>עם</option><option value="without"' + (it.film === 'without' ? ' selected' : '') + '>בלי</option></select></div>';
    }
    // 24.12 (יורם: "למה שלא לשים את זה במקביל"): קוד הצבע של הספק ומדבקת ההגנה באותה שורה.
    // בהזמנה לחו"ל השורה תופסת תמיד אותו גובה, גם לפני שבוחרים צבע, כדי שהטבלה לא תקפוץ
    function supFilmRow(p, it, i, dis) {
        if (!p || p.po_type !== 'abroad') return '';
        var painted = (it.coat === 'c' || it.color) && !isRawColor(it.color);
        var box = 'display:flex;gap:6px;align-items:flex-end;flex-wrap:nowrap;margin-top:4px;min-height:44px' + (painted ? '' : ';visibility:hidden');
        if (!painted) return '<div style="' + box + '" aria-hidden="true"></div>';
        var sc = supColorFor(p, it), miss = !it.film;
        return '<div style="' + box + '">' +
            '<label style="display:flex;flex-direction:column;font-size:12px;white-space:nowrap;min-width:0">קוד צבע ספק' +
            '<input type="text" dir="ltr" style="width:110px;box-sizing:border-box' + (sc ? '' : ';border:1px solid #c0392b') + '" value="' + esc(sc) + '"' + (sc ? '' : ' placeholder="חסר קוד"') +
            ' onchange="KlilPurchase.item(' + i + ',\'supplier_color\',this.value)"' + dis + '></label>' +
            '<label style="display:flex;flex-direction:column;font-size:12px;white-space:nowrap">מדבקה' +
            '<select style="width:64px' + (miss ? ';border:1px solid #dc2626' : '') + '" onchange="KlilPurchase.item(' + i + ',\'film\',this.value)"' + dis + '>' +
            '<option value=""' + (miss ? ' selected' : '') + '>בחר</option><option value="with"' + (it.film === 'with' ? ' selected' : '') + '>עם</option><option value="without"' + (it.film === 'without' ? ' selected' : '') + '>בלי</option></select></label></div>';
    }
    // מפתח צבע מתוך הטקסט בשורה: "RAL 9016" -> 9016; "9005 מט" -> "9005 מט"; "40-I-1200" כמו שהוא
    function colorKey(t) {
        var u = String(t || '').toUpperCase().replace(/RAL/g, ' ').replace(/\s+/g, ' ').trim();
        if (!u) return '';
        // 23.12 (יורם): עץ כהה / עץ בהיר מקבלים את קוד העץ של הספק
        if (/כהה/.test(u)) return 'עץ כהה';
        if (/בהיר/.test(u)) return 'עץ בהיר';
        if (/40-?I-?1200/.test(u)) return '40-I-1200';
        var all = u.match(/\d{4}/g) || [];
        if (all.length !== 1) return '';  // "9006 / 9007 / 1035" - כמה צבעים, לא מנחשים
        var m = u.match(/(^|[^0-9])(\d{4})(?![0-9])/);
        if (!m) return '';
        if (m[2] === '9005' && /מט|MAT/.test(u)) return '9005 מט';
        return m[2];
    }
    function customerOfOrder(o) {
        if (!o) return null;
        var list = (typeof customersList !== 'undefined' && customersList) || window.customersList || [];
        var u = String(o.customerUsername || '').trim().toLowerCase();
        return list.filter(function (c) { return c && u && String(c.username || '').trim().toLowerCase() === u; })[0] || null;
    }
    function poColorSet(po) {
        // 26.12 (יורם: "ג'מבו זה רק ללקוח ג'מבו... ורק להזמנות יבוא... אצל ריינה"): קודי ג'מבו רק בהזמנה לריינה שמקושרת להזמנה של ג'מבו.
        // כל ספק אחר, מקומי או מחו"ל, וכל הזמנת מלאי, מקבלים את הקודים הרגילים
        if (!po || !po.customer_order_number || Number(po.supplier_id) !== 2) return 'regular';
        var c = customerOfOrder(findOrder(po.customer_order_number));
        return (c && st.scol.customers[String(c.id)]) || 'regular';
    }
    function supHasColors(sid) { return st.scol.codes.some(function (x) { return Number(x.supplier_id) === Number(sid); }); }
    function supColorFor(po, it) {
        var manual = String(it.supplier_color || '').trim();
        if (manual) return manual;
        var k = colorKey(it.color), set = poColorSet(po);
        if (!k) return '';
        var hit = st.scol.codes.filter(function (x) { return Number(x.supplier_id) === Number(po.supplier_id) && x.color_key === k && x.color_set === set; })[0];
        return hit ? hit.supplier_code : '';
    }
    function poColorCell(po, it) {
        // לספק בחו"ל הולך קוד הצבע של הספק במקום השם המקומי (יורם 22.12: "עץ יבוא זה הגדרה בארץ")
        if (po.po_type === 'abroad') {
            var sc = supColorFor(po, it);
            if (sc) return '<span dir="ltr">' + esc(sc) + '</span>';
            if (!isRawColor(it.color) && supHasColors(po.supplier_id))
                return esc(it.color) + '<div style="color:#c0392b;font-size:12px">חסר קוד צבע אצל הספק' + (poColorSet(po) === 'jumbo' ? ' (ג׳מבו)' : '') + '</div>';
        }
        return esc(it.color || 'ללא ציפוי');
    }
    // 23.12 (יורם): בחירת צבע מרשימת הצבעים של אסקור, בלי הקלדה. "" = ללא ציפוי
    function colorChoices() { var KC = window.KlilColors; return KC && KC.list ? KC.list().filter(function (c) { return c.group !== 'A00'; }) : []; }
    function poColorSelect(value, onchange, dis, emptyLabel) {
        var v = String(value || '').trim(), KC = window.KlilColors, hit = KC && v ? KC.find(v) : null, sel = hit ? hit.name : v;
        var list = colorChoices(), inList = !v || list.some(function (c) { return c.name === sel; });
        var o = '<option value=""' + (v ? '' : ' selected') + '>' + esc(emptyLabel || 'ללא ציפוי') + '</option>';
        if (!inList) o += '<option value="' + esc(v) + '" selected>' + esc(v) + (hit ? '' : ' (לא ברשימה)') + '</option>';
        o += list.map(function (c) { return '<option value="' + esc(c.name) + '"' + (c.name === sel ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('');
        return '<select style="width:100%;max-width:180px" onchange="' + onchange + '"' + dis + '>' + o + '</select>';
    }
    function supColorEdit(p, it, i, dis) {
        if (!p || p.po_type !== 'abroad' || !(it.coat === 'c' || it.color) || isRawColor(it.color)) return '';
        var sc = supColorFor(p, it);
        return '<div style="margin-top:4px;font-size:12px">קוד צבע אצל הספק:</div><input type="text" dir="ltr" style="width:100%;max-width:180px;box-sizing:border-box' + (sc ? '' : ';border:1px solid #c0392b') + '" value="' + esc(sc) + '"' +
            (sc ? '' : ' placeholder="חסר קוד"') + ' onchange="KlilPurchase.item(' + i + ',\'supplier_color\',this.value)"' + dis + '>';
    }
    // 23.12 (יורם: "שזה יהיה אוטומטי"): בכל מסך של הזמנת רכש לחו"ל, ליד הצבע שלנו מופיע קוד הצבע של הספק
    function colorWithSup(po, it, dflt) {
        var base = esc(it.color || dflt || 'ללא ציפוי');
        if (!po || po.po_type !== 'abroad' || isRawColor(it.color)) return base;
        var sc = supColorFor(po, it);
        if (sc) return base + ' · <span dir="ltr"><b>' + esc(sc) + '</b></span>';
        return supHasColors(po.supplier_id) ? base + '<div style="color:#c0392b;font-size:12px">חסר קוד צבע אצל הספק</div>' : base;
    }
    // כרטיס לקוח: "קודי צבע אצל ספק"
    function colorSetCardHtml(c) {
        if (!c || c.id == null) return '';
        if (!st.scol.loaded && !st.scol.asked) { st.scol.asked = true; setTimeout(loadSupColors, 0); }
        var v = (st.scol.customers || {})[String(c.id)] || 'regular';
        // 26.12 (יורם: "לא רלוונטי הרגיל והדבר הזה"): הבחירה לא מוצגת לכל לקוח; רק לקוח שמוגדר ג'מבו רואה את השורה
        if (v !== 'jumbo') return '';
        return '<div style="margin-top:8px;font-size:0.82rem;color:#334155;background:#f8fafc;border:1px solid #cbd5e1;border-radius:7px;padding:5px 9px;display:inline-flex;gap:8px;align-items:center;margin-inline-start:6px">' +
            '<span>🎨 <b style="color:#002060">קודי צבע אצל ספק:</b></span>' +
            '<select data-kpur-cset="' + esc(String(c.id)) + '" onchange="KlilPurchase.setColorSet(\'' + esc(String(c.id)) + '\', this.value)"' + (st.scol.loaded ? '' : ' disabled') + '>' +
            '<option value="regular"' + (v === 'regular' ? ' selected' : '') + '>רגיל</option><option value="jumbo"' + (v === 'jumbo' ? ' selected' : '') + '>ג׳מבו</option></select></div>';
    }
    async function setColorSet(id, v) {
        var r = await rpc('klil_customer_color_set_put', { p_token: token(), p_customer_id: Number(id), p_set: v });
        if (!r || !r.ok) { toast('לא נשמר: ' + reasonText(r), 'error'); }
        else { st.scol.customers[String(id)] = v; if (v === 'regular') delete st.scol.customers[String(id)]; toast('נשמר: קודי צבע ' + (v === 'jumbo' ? 'ג׳מבו' : 'רגילים'), 'success'); }
        var el = document.querySelector('[data-kpur-cset="' + String(id).replace(/"/g, '') + '"]');
        if (el) el.value = (st.scol.customers[String(id)] || 'regular');
    }
    function poDocHtml(po, imgFor, rev) {
        imgFor = imgFor || poImg;
        var pmiss = poMissing(po.supplier_id, po.items), alug = isAlug(po.supplier_id);
        var anyFilm = filmLines(po).length > 0;
        var alugKg = alug ? r3((po.items || []).reduce(function (t, it) { return t + supLineKg(po.supplier_id, it); }, 0)) : 0;
        var rows = (po.items || []).map(function (it) {
            var sk = skuFor(po.supplier_id, it);
            var im = imgFor(it.itemId);
            var fl = filmText(it, false) ? (it.film === 'without' ? '<span style="' + NO_BOX + '">בלי / NO</span>' : filmText(it, false) + ' / ' + filmText(it, true)) : '';
            return '<tr><td class="im">' + (im ? '<img src="' + esc(im) + '">' : '<div class="noimg">אין תמונה</div>') + '</td><td class="sku" nowrap>' + (sk ? esc(sk.supplier_code) : '<span style="color:#c0392b">חסר</span>') + '</td>' +
                '<td class="our"><b class="code" nowrap>' + esc(it.cat || it.itemId || '') + '</b><div class="desc">' + esc(it.desc || '') + '</div></td>' +
                '<td class="col" nowrap>' + poColorCell(po, it) + '</td>' + (anyFilm ? '<td nowrap>' + (fl || '—') + '</td>' : '') + '<td nowrap>' + fmt(it.length || 6, 1) + ' מ׳</td><td nowrap><b>' + fmt(it.qty, 0) + '</b></td>' +
                (alug ? '<td nowrap>' + (supKgM(po.supplier_id, it) > 0 ? fmt(supLineKg(po.supplier_id, it), 1) : '<span style="color:#c0392b">חסר</span>') + '</td>' : '') +
                '<td nowrap>' + priceText(it, po.currency) + '</td></tr>';
        }).join('');
        var html = '<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="UTF-8"><title>הזמנת רכש ' + esc(po.po_number) + '</title><style>' +
            'body{font-family:Arial,sans-serif;margin:24px;color:#0f172a}h1{color:#002060;margin:0 0 4px;font-size:24px}' +
            '.top{display:flex;justify-content:space-between;border-bottom:3px solid #002060;padding-bottom:10px;margin-bottom:14px}.logo{height:54px;display:block;margin-bottom:6px}' +
            '.num{font-size:28px;font-weight:bold;color:#002060}.meta{display:grid;grid-template-columns:repeat(2,1fr);gap:6px 24px;font-size:15px;margin-bottom:14px}' +
            'table{width:100%;border-collapse:collapse;font-size:15px}th{background:#002060;color:#fff;padding:8px;text-align:right;white-space:nowrap}td{padding:7px 8px;border-bottom:1px solid #cbd5e1}' +
            '.im{width:84px;padding:3px;text-align:center}.im img{width:78px;height:44px;object-fit:contain}.noimg{color:#94a3b8;font-size:13px}' +
            '.sku{font-weight:bold;font-size:15px;white-space:nowrap}.col{font-weight:bold;font-size:15px;white-space:nowrap}.code{white-space:nowrap;font-size:15px}.desc{font-size:13px;color:#334155}td{white-space:nowrap}td.our{white-space:normal}.tot{margin-top:12px;font-size:17px;text-align:left}@media print{.noprint{display:none}}</style></head><body>' +
            '<div class="top"><div><img class="logo" src="' + esc(new URL('klil-logo-full.png', document.baseURI).href) + '" alt="קליל"><h1>קליל גולן</h1><div>' + (rev ? 'הזמנת רכש מתוקנת' : 'הזמנת רכש') + '</div></div><div class="num">' + esc(po.po_number) + '</div></div>' +
            (rev ? '<div style="border:3px solid #000;padding:6px 10px;margin:6px 0 10px;font-weight:bold;font-size:16px;text-align:center">הזמנה מתוקנת · מחליפה את ההזמנה מ-' + esc(dShort(rev.at)) + '</div>' : '') +
            '<div class="meta"><div>ספק: <b>' + esc(po.supplier_name || '') + '</b></div><div>תאריך: <b>' + esc(dShort(po.order_date)) + '</b></div>' +
            '<div>אספקה צפויה: <b>' + esc(dShort(po.expected_date) || '—') + '</b></div><div>מטבע: <b>' + esc(po.currency) + '</b></div>' +
            // 24.12 (יורם "אני לא רוצה שהספק שלי ידע לאיזה לקוח זה משוייך"): הייעוד לא מודפס לספק, גם לא "מלאי"

            '<div style="grid-column:1/-1;font-size:17px">לספק אל: <b>' + esc(deliverText(po)) + '</b></div></div>' +
            (pmiss.length ? '<div style="border:2px solid #c0392b;color:#c0392b;padding:8px;margin-bottom:10px;font-weight:bold">טיוטה: חסר מק״ט ספק ל-' + esc(pmiss.join(', ')) + '. לא לשליחה לספק.</div>' : '') +
            '<table><thead><tr><th nowrap>תמונה</th><th nowrap>מק״ט ספק</th><th nowrap>מק״ט שלנו</th><th nowrap>ציפוי</th>' + (anyFilm ? '<th nowrap>מדבקת הגנה<br>Protective film</th>' : '') + '<th nowrap>אורך</th><th nowrap>מוטות</th>' + (alug ? '<th nowrap>משקל (ק״ג)</th>' : '') + '<th nowrap>מחיר</th></tr></thead><tbody>' + rows + '</tbody></table>' +
            '<div class="tot">סה״כ <b>' + fmt(poQty(po), 0) + '</b> מוטות' + (alug && alugKg > 0 ? ' · <b>' + fmt(alugKg, 1) + '</b> ק״ג' : '') + (po.total_amount != null ? ' · <b>' + money(po.total_amount, po.currency) + '</b>' : '') + '</div>' +
            (po.notes ? '<div style="margin-top:10px">הערה: <b>' + esc(po.notes) + '</b></div>' : '') +
            '<div class="noprint" style="margin-top:20px"><button onclick="window.print()" style="padding:10px 18px;font-size:16px">🖨️ הדפס / שמור PDF</button></div></body></html>';
        return html;
    }
    // ---------- 24.12 (יורם: "הספק לא קורא עברית... כל ההזמנת רכש של חול צריך להיות באנגלית") ----------
    // הדפסה וקובץ לספק בחו"ל: אנגלית בלבד, משמאל לימין. בלי תיאור בעברית, בלי שם לקוח ובלי מספר הזמנת לקוח.
    // השורה מזוהה במק"ט הספק, המק"ט שלנו, ק"ג למטר ואורך. הערה בעברית לא מודפסת, ומקבלים על זה הודעה לפני ההדפסה
    var KLIL_EN = { name: 'KLIL GOLAN LTD.', address: '70 Shtulim St., Tel Aviv, Israel', tax: '517255683' };
    var DELIVER_EN = { business: 'Klil Golan warehouse', barkan: 'Barkan paint shop', glossy: 'Glossy paint shop' };
    var HEB = /[\u0590-\u05FF]/;
    function hasHeb(v) { return HEB.test(String(v == null ? '' : v)); }
    function dEn(v) { if (!v) return ''; var d = new Date(v); if (isNaN(d)) return ''; var z = function (n) { return (n < 10 ? '0' : '') + n; }; return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear(); }
    function colorEn(po, it) {
        if (isRawColor(it.color)) return 'Mill finish';
        var KC = window.KlilColors, hit = KC && KC.find ? KC.find(it.color) : null, name = hit ? hit.name : String(it.color || ''), g = hit ? hit.group : '';
        var m = name.match(/^(\d{4})\b/), base = g === 'A01' ? 'Passivation' : /^AN/.test(g) || /אנודייז/.test(name) ? 'Anodized' + (/שחור/.test(name) ? ' black' : '') : g === 'A60' || g === 'V60' ? 'Wood effect' : m ? 'RAL ' + m[1] : '';
        var sc = supColorFor(po, it);
        return (sc ? sc : '') + (sc && base ? ' (' + base + ')' : (!sc ? (base || 'see colour code') + ' - supplier colour code missing' : ''));
    }
    // 24.12 (יורם: "איפה שכתוב no שתהיה לו איזושהי הבלטה... מסגרת שחורה... כי זה קריטי"): מסגרת ולא רקע, כדי שתודפס תמיד
    var NO_BOX = 'display:inline-block;border:2px solid #000;padding:0 6px;font-weight:bold';
    function filmCellEn(it) { var t = filmText(it, true); return t === 'No' ? '<span style="' + NO_BOX + '">NO</span>' : (t || '-'); }
    function supplierEn(po) { var s = supplierById(po.supplier_id) || {}; var n = s.legal_name || ''; return hasHeb(n) ? '' : n; }
    function deliverEn(po) { var k = po.delivery_to || 'business'; if (k !== 'other') return DELIVER_EN[k] || DELIVER_EN.business; var t = po.delivery_note || ''; return hasHeb(t) ? '' : t; }
    function kgmOf(po, it) { var a = supKgM(po.supplier_id, it); if (a > 0) return a; var c = catById(it.itemId); return c && c.weight ? r3(c.weight / 6) : 0; }
    function lineKgEn(po, it) { return r3(kgmOf(po, it) * num(it.length || 6) * num(it.qty)); }
    function poHebLeft(po) { // מה בעברית ולא יודפס לספק בחו"ל
        var w = [];
        if (po.notes && hasHeb(po.notes)) w.push('ההערה');
        if ((po.delivery_to === 'other') && hasHeb(po.delivery_note)) w.push('מקום האספקה "אחר"');
        if (!supplierEn(po)) w.push('שם הספק באנגלית (שם חוקי בכרטיס הספק)');
        return w;
    }
    function poDocHtmlEn(po, imgFor, rev) {
        imgFor = imgFor || poImg;
        var pmiss = poMissing(po.supplier_id, po.items), anyFilm = filmLines(po).length > 0, s = supplierById(po.supplier_id) || {};
        var tq = 0, tk = 0;
        var rows = (po.items || []).map(function (it, i) {
            var sk = skuFor(po.supplier_id, it), im = imgFor(it.itemId), pr = linePrice(it), kgm = kgmOf(po, it), kg = lineKgEn(po, it);
            tq += num(it.qty); tk += kg;
            var amt = pr ? (pr.kg ? kg * pr.v : num(it.qty) * pr.v) : null;
            return '<tr><td>' + (i + 1) + '</td><td class="im">' + (im ? '<img src="' + esc(im) + '">' : '') + '</td><td class="sku">' + (sk ? esc(sk.supplier_code) : '<span style="color:#c0392b">MISSING</span>') + '</td>' +
                '<td>' + esc(it.cat || it.itemId || '') + '</td><td>' + esc(colorEn(po, it)) + '</td>' + (anyFilm ? '<td>' + filmCellEn(it) + '</td>' : '') +
                '<td class="n">' + (kgm ? fmt(kgm, 3) : '-') + '</td><td class="n">' + fmt(it.length || 6, 1) + '</td><td class="n"><b>' + fmt(it.qty, 0) + '</b></td><td class="n">' + (kg ? fmt(kg, 1) : '-') + '</td>' +
                '<td class="n">' + (pr ? esc(po.currency) + ' ' + fmt(pr.v, 3) + ' / ' + (pr.kg ? 'kg' : 'bar') : '-') + '</td><td class="n">' + (amt != null ? esc(po.currency) + ' ' + fmt(amt, 2) : '-') + '</td></tr>';
        }).join('');
        var inc = s.incoterm && !hasHeb(s.incoterm) ? s.incoterm : '';
        return '<!DOCTYPE html><html dir="ltr" lang="en"><head><meta charset="UTF-8"><title>' + esc(po.po_number) + '</title><style>' +
            '@page{size:A4 landscape;margin:9mm}thead{display:table-header-group}tr{page-break-inside:avoid}' +
            'body{font-family:Arial,sans-serif;margin:24px;color:#0f172a}@media print{body{margin:0}}h1{color:#002060;margin:0;font-size:24px}' +
            '.top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #002060;padding-bottom:10px;margin-bottom:14px}.logo{height:54px;display:block;margin-bottom:6px}' +
            '.num{font-size:26px;font-weight:bold;color:#002060;text-align:right}.meta{display:flex;flex-wrap:wrap;font-size:14px;margin-bottom:12px}.meta>div{width:50%;padding:2px 0}' +
            'table{width:100%;border-collapse:collapse;font-size:13px}th{background:#002060;color:#fff;padding:6px;text-align:left;white-space:nowrap}td{padding:5px 6px;border-bottom:1px solid #cbd5e1;white-space:nowrap}' +
            '.n{text-align:right}.im{width:70px;padding:2px;text-align:center}.im img{width:64px;height:38px;object-fit:contain}.sku{font-weight:bold}' +
            '.tot{margin-top:10px;font-size:15px;text-align:right}.ask{margin-top:14px;border:2px solid #002060;padding:8px;font-weight:bold}@media print{.noprint{display:none}}</style></head><body>' +
            '<div class="top"><div><img class="logo" src="' + esc(new URL('klil-logo-full.png', document.baseURI).href) + '" alt="Klil"><h1>' + KLIL_EN.name + '</h1><div style="font-size:13px">' + esc(KLIL_EN.address) + ' &middot; Tax No. ' + KLIL_EN.tax + '</div></div>' +
            '<div class="num">' + (rev ? 'REVISED PURCHASE ORDER' : 'PURCHASE ORDER') + '<br>' + esc(po.po_number) + '</div></div>' +
            (rev ? '<div style="border:3px solid #000;padding:6px 10px;margin:6px 0 10px;font-weight:bold;font-size:16px;text-align:center">REVISED ORDER &middot; replaces the version sent on ' + esc(dEn(rev.at)) + '</div>' : '') +
            '<div class="meta"><div>Supplier: <b>' + esc(supplierEn(po) || '-') + '</b></div><div>Date: <b>' + esc(dEn(po.order_date || po.created_at)) + '</b></div>' +
            '<div>Requested delivery: <b>' + esc(dEn(po.expected_date) || '-') + '</b></div><div>Currency: <b>' + esc(po.currency) + '</b></div>' +
            (inc ? '<div>Trade terms: <b>' + esc(inc) + '</b></div>' : '') + '<div>Deliver to: <b>' + esc(deliverEn(po) || '-') + '</b></div></div>' +
            (pmiss.length ? '<div style="border:2px solid #c0392b;color:#c0392b;padding:8px;margin-bottom:10px;font-weight:bold">DRAFT - supplier code missing for ' + esc(pmiss.join(', ')) + '. Not for sending.</div>' : '') +
            '<table><thead><tr><th>#</th><th>Picture</th><th>Your code</th><th>Our code</th><th>Finish / colour</th>' + (anyFilm ? '<th>Protective film</th>' : '') +
            '<th class="n">kg/m</th><th class="n">Length (m)</th><th class="n">Qty (bars)</th><th class="n">Weight (kg)</th><th class="n">Price</th><th class="n">Amount</th></tr></thead><tbody>' + rows + '</tbody></table>' +
            '<div class="tot">Total: <b>' + fmt(tq, 0) + '</b> bars &middot; <b>' + fmt(tk, 1) + '</b> kg (theoretical)' + (po.total_amount != null ? ' &middot; <b>' + esc(po.currency) + ' ' + fmt(po.total_amount, 2) + '</b>' : '') + '</div>' +
            (po.notes && !hasHeb(po.notes) ? '<div style="margin-top:10px">Note: <b>' + esc(po.notes) + '</b></div>' : '') +
            '<div class="ask">Please confirm this order with your PI, and state the delivery time in the PI (production lead time and shipping date).</div>' +
            '<div class="noprint" style="margin-top:20px"><button onclick="window.print()" style="padding:10px 18px;font-size:16px">Print / Save PDF</button></div></body></html>';
    }
    function printPo(no, asked, revSel) {
        var po = poByNumber(no); if (!po) { toast('ההזמנה לא נמצאה', 'error'); return; }
        if (po.po_type === 'abroad' && !asked) { var hl = poHebLeft(po); if (hl.length && !window.confirm(no + ': ההזמנה לספק בחו"ל מודפסת באנגלית. בעברית ולכן לא יודפס: ' + hl.join(', ') + '.\nלהדפיס בלי זה?')) return; }
        var rev = revSel === undefined ? revAuto(po) : revSel;
        var html = po.po_type === 'abroad' ? poDocHtmlEn(po, null, rev) : poDocHtml(po, null, rev);
        var w = window.open('', '_blank');
        if (!w) { toast('הדפדפן חסם חלון חדש. צריך לאפשר חלונות קופצים לאתר.', 'error'); return; }
        w.document.open(); w.document.write(html); w.document.close();
    }

    function exportPo(no) {
        var po = poByNumber(no); if (!po) { toast('ההזמנה לא נמצאה', 'error'); return; }
        if (!st.sku.loaded) { toast('מקטי הספקים עוד נטענים, נסו שוב בעוד רגע', 'error'); loadSku(); return; }
        var miss = poMissing(po.supplier_id, po.items);
        if (miss.length) { toast('אי אפשר להוציא קובץ לספק: חסר מק״ט ספק ל-' + miss.join(', ') + '.', 'error'); return; }
        var q = function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
        if (po.po_type === 'abroad') { var hl0 = poHebLeft(po); if (hl0.length && !window.confirm(no + ': הקובץ לספק בחו"ל באנגלית. בעברית ולכן לא ייכנס: ' + hl0.join(', ') + '.\nלהמשיך?')) return; return exportPoEn(po, q); }
        var alug = isAlug(po.supplier_id);
        var anyFilm = filmLines(po).length > 0;
        var lines = [['Supplier code', 'Our code', 'Description', 'Color'].concat(anyFilm ? ['Protective film'] : []).concat(['Length (m)', 'Qty (bars)']).concat(alug ? ['Weight (kg)'] : []).concat(['Price', 'Price per']).join(',')];
        (po.items || []).forEach(function (it) {
            var sk = skuFor(po.supplier_id, it), pr = linePrice(it);
            var colTxt = po.po_type === 'abroad' && !isRawColor(it.color) && supColorFor(po, it) ? supColorFor(po, it) : (it.color || '');
            lines.push([sk.supplier_code, it.cat || it.itemId, it.desc || '', colTxt].concat(anyFilm ? [filmText(it, true)] : []).concat([num(it.length) || 6, num(it.qty)]).concat(alug ? [supKgM(po.supplier_id, it) > 0 ? supLineKg(po.supplier_id, it) : ''] : []).concat([pr ? pr.v : '', pr ? (pr.kg ? 'kg' : 'bar') : '']).map(q).join(','));
        });
        var csv = '\ufeff' + 'PO,' + q(po.po_number) + '\nSupplier,' + q(po.supplier_name || '') + '\nCurrency,' + q(po.currency || '') + '\n\n' + lines.join('\n') + '\n';
        var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = po.po_number + '-' + String(po.supplier_name || 'supplier').replace(/[^\w\u0590-\u05FF-]+/g, '_') + '.csv';
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }

    function exportPoEn(po, q) {
        var anyFilm = filmLines(po).length > 0;
        var lines = [['Your code', 'Our code', 'Finish / colour'].concat(anyFilm ? ['Protective film'] : []).concat(['kg/m', 'Length (m)', 'Qty (bars)', 'Weight (kg)', 'Price', 'Price per']).join(',')];
        (po.items || []).forEach(function (it) {
            var sk = skuFor(po.supplier_id, it), pr = linePrice(it);
            lines.push([sk.supplier_code, it.cat || it.itemId, colorEn(po, it)].concat(anyFilm ? [filmText(it, true) === 'No' ? 'NO' : filmText(it, true)] : []).concat([kgmOf(po, it) || '', num(it.length) || 6, num(it.qty), lineKgEn(po, it) || '', pr ? pr.v : '', pr ? (pr.kg ? 'kg' : 'bar') : '']).map(q).join(','));
        });
        var csv = '\ufeff' + 'Purchase Order,' + q(po.po_number) + '\nBuyer,' + q(KLIL_EN.name) + '\nSupplier,' + q(supplierEn(po)) + '\nDate,' + q(dEn(po.order_date || po.created_at)) + '\nRequested delivery,' + q(dEn(po.expected_date)) +
            '\nCurrency,' + q(po.currency || '') + '\nDeliver to,' + q(deliverEn(po)) + (po.notes && !hasHeb(po.notes) ? '\nNote,' + q(po.notes) : '') + '\n\n' + lines.join('\n') + '\n\nPlease confirm this order with your PI and state the delivery time in the PI.\n';
        var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = po.po_number + '-' + (supplierEn(po).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'supplier') + '.csv';
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }

    // ---------- מסך מקטי ספקים: טבלה לפי פרופיל, עמודה לכל ספק ----------
    function skuHtml() {
        var k = st.sku;
        var h = '';
        if (k.error) h += '<div class="warn">' + esc(k.error) + '</div>';
        if (!k.loaded) return h + '<div class="empty">טוען מקטי ספקים…</div>';
        var allSups = st.suppliers.filter(function (s) { return !s.item_codes_from && (s.active !== false || k.rows.some(function (r) { return Number(r.supplier_id) === Number(s.id); })); });
        var alsoFor = function (s) { return st.suppliers.filter(function (x) { return Number(x.item_codes_from) === Number(s.id); }).map(function (x) { return x.name; }); };
        // 27.12 (יורם): טור רק לספק שיש לו לפחות מק״ט אחד. ספק בלי מק״טים נבחר ברשימה למעלה, ושם מוסיפים לו מק״ט ראשון
        var hasCodes = function (s) { return k.rows.some(function (r) { return Number(r.supplier_id) === Number(s.id); }); };
        var noCodeSups = allSups.filter(function (s) { return !hasCodes(s); });
        var sups = k.sup ? allSups.filter(function (s) { return String(s.id) === String(k.sup); }) : allSups.filter(hasCodes);
        var supEmpty = !!k.sup && sups.length === 1 && !hasCodes(sups[0]);
        var byKey = {}, rowsByCode = {};
        k.rows.forEach(function (r) {
            var c = normCode(r.our_code);
            byKey[c + '|' + Number(r.supplier_id)] = r;
            if (!rowsByCode[c]) rowsByCode[c] = { code: r.our_code, desc: r.profile_desc || '', inCat: !!r.profile_id, inactive: !!r.profile_inactive };
        });
        catalog().forEach(function (x) {
            if (!x.cat) return;
            var c = normCode(x.cat);
            if (!rowsByCode[c]) { if (x.inactive) return; rowsByCode[c] = { code: x.cat, desc: x.desc || '', inCat: true, inactive: false, pid: x.id }; }
            else { rowsByCode[c].inCat = true; if (!rowsByCode[c].pid) rowsByCode[c].pid = x.id; if (!rowsByCode[c].desc) rowsByCode[c].desc = x.desc || ''; }
        });
        var q = normCode(k.q);
        var list = Object.keys(rowsByCode).sort().map(function (c) { return rowsByCode[c]; }).filter(function (r) {
            if (k.onlyNoCat && r.inCat) return false;
            if (k.sup && !k.showAll && !supEmpty && !byKey[normCode(r.code) + '|' + Number(k.sup)]) return false;
            if (!q) return true;
            var codes = allSups.map(function (s) { var m = byKey[normCode(r.code) + '|' + Number(s.id)]; return m ? m.supplier_code : ''; }).join(' ');
            return normCode([r.code, r.desc, codes].join(' ')).indexOf(q) >= 0;
        });
        h += '<h3 style="margin:0 0 4px">מקטי ספקים</h3><div class="muted" style="margin-bottom:8px">שורה לכל פרופיל, עמודה לכל ספק. לוחצים על תא כדי להוסיף או לשנות מק״ט. לכל ספק מק״ט אחד לפרופיל, ומק״ט ספק לא חוזר פעמיים. ' + k.rows.length + ' מיפויים.</div>';
        // 24.12 (יורם): מונה מק״טים למעלה, נשאר גלוי בגלילה
        var supName = k.sup ? (allSups.filter(function (s) { return String(s.id) === String(k.sup); })[0] || {}).name || '' : '';
        var withCode = k.sup ? list.filter(function (r) { return !!byKey[normCode(r.code) + '|' + Number(k.sup)]; }) : list;
        var cIn = withCode.filter(function (r) { return r.inCat; }).length, cOut = withCode.length - cIn;
        var countTxt = k.sup
            ? 'מוצגים <b>' + fmt(withCode.length, 0) + '</b> מק״טים של ' + esc(supName) + ': <b>' + fmt(cIn, 0) + '</b> בקטלוג' + (cOut ? ', <b>' + fmt(cOut, 0) + '</b> לא בקטלוג' : '') +
              (list.length > withCode.length ? ' · ועוד <b>' + fmt(list.length - withCode.length, 0) + '</b> פרופילים בלי קוד' : '')
            : 'מוצגות <b>' + fmt(list.length, 0) + '</b> שורות' +
              (noCodeSups.length ? ' · <b>' + fmt(noCodeSups.length, 0) + '</b> ספקים בלי מק״טים לא מוצגים כטור. כדי להוסיף מק״ט ראשון, בוחרים את הספק ברשימה' : '');
        if (supEmpty) countTxt = 'לספק ' + esc(supName) + ' עוד אין מק״טים. לוחצים על תא בשורה של פרופיל כדי להוסיף מק״ט ראשון';
        h += '<div class="sku-top klil-stk-own"><div class="u-bar" style="margin:8px 0"><select onchange="KlilPurchase.skuFilter(\'sup\', this.value)"><option value="">כל הספקים</option>' +
            allSups.map(function (s) { return '<option value="' + Number(s.id) + '"' + (String(s.id) === String(k.sup) ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select>' +
            '<input id="klilSkuQ" type="text" placeholder="חיפוש מק״ט, תיאור או מק״ט ספק" value="' + esc(k.q) + '" oninput="KlilPurchase.skuFilter(\'q\', this.value)" style="min-width:220px">' +
            '<label style="display:flex;gap:4px;align-items:center"><input type="checkbox"' + (k.onlyNoCat ? ' checked' : '') + ' onchange="KlilPurchase.skuFilter(\'onlyNoCat\', this.checked)"> רק מק״טים שלא בקטלוג</label>' +
            (k.sup ? '<label style="display:flex;gap:4px;align-items:center"><input type="checkbox"' + (k.showAll ? ' checked' : '') + ' onchange="KlilPurchase.skuFilter(\'showAll\', this.checked)"> הצג גם פרופילים בלי קוד</label>' : '') +
            '<button class="u-btn" onclick="KlilPurchase.skuReload()">🔄</button></div><div class="sku-count">' + countTxt + '</div></div>';
        var one = !!k.sup;
        // 24.12 (יורם): סימטריה. רוחב קבוע לכל טור, כך ששורות שמצטיירות בגלילה לא מזיזות טורים
        var colW = function (w) { return '<col style="width:' + w + 'px">'; };
        // 24.12 (יורם): טורים צמודים, בלי רווחים מיותרים. הטבלה ברוחב התוכן ולא נמתחת על כל החלון
        var supW = 112, descW = one ? 300 : 260;
        var cols = colW(44) + colW(96) + colW(96) + (one ? '' : colW(descW)) + sups.map(function () { return colW(supW); }).join('') + (one ? colW(descW) : '');
        var tblW = 44 + 96 + 96 + descW + sups.length * supW;
        setTimeout(skuStick, 0);
        h += '<div class="wrap sku-wrap"><table class="sku-mx" style="width:' + tblW + 'px"><colgroup>' + cols + '</colgroup><thead><tr><th>#</th><th>תמונה</th><th>מק״ט שלנו</th>' + (one ? '' : '<th class="sku-d">תיאור</th>') +
            sups.map(function (s) { var a = alsoFor(s); return '<th class="sku-h">' + esc(s.name) + (a.length ? '<div class="muted" style="font-size:11px;font-weight:normal">גם ' + esc(a.join(', ')) + '</div>' : '') + '</th>'; }).join('') + (one ? '<th class="sku-d">תיאור</th>' : '') + '</tr></thead><tbody>';
        if (!list.length) h += '<tr><td colspan="' + (4 + sups.length) + '" class="empty">אין פרופילים שמתאימים</td></tr>';
        var cell = k.cell;
        // 24.12: מהירות. תמונות ממפה אחת (לא חיפוש בדף לכל שורה), טעינה עצלה, ושורות שמצוירות בגלילה
        var imgMap = {};
        document.querySelectorAll('.item-row[data-id] img').forEach(function (im) { var id = im.closest('.item-row').getAttribute('data-id'); if (id && !(id in imgMap)) imgMap[id] = im.getAttribute('src') || ''; });
        var sig = [k.sup, k.q, k.onlyNoCat, k.showAll].join('|');
        if (k._sig !== sig || !k.shown) { k._sig = sig; k.shown = SKU_CHUNK; }
        var rowHtml = function (r, ix) {
            var h = '';
            var c = normCode(r.code);
            var pim = r.pid ? (imgMap[r.pid] || '') : '';
            h += '<tr><td class="muted" style="text-align:center">' + (ix + 1) + '</td><td>' + (pim ? '<img loading="lazy" decoding="async" src="' + esc(pim) + '" alt="" style="width:28px;height:28px;object-fit:contain;border:1px solid #eee;border-radius:4px;background:#fff">' : '') + '</td><td><b>' + esc(r.code) + '</b></td>';
            var descTd = '<td class="sku-d">' + esc(r.desc) + (r.inactive ? ' <span class="muted">(לא פעיל)</span>' : '') + (!r.inCat ? ' <span class="neg">לא בקטלוג</span>' : '') + '</td>';
            if (!one) h += descTd;
            sups.forEach(function (s) {
                var m = byKey[c + '|' + Number(s.id)];
                var editing = cell && normCode(cell.our) === c && Number(cell.sup) === Number(s.id);
                if (editing) {
                    h += '<td class="sku-ed"><input id="klilSkuCell" value="' + esc(m ? m.supplier_code : '') + '" placeholder="מק״ט ספק" style="width:110px" onkeydown="if(event.key===\'Enter\')KlilPurchase.skuCellSave();if(event.key===\'Escape\')KlilPurchase.skuCell(null)">' + (isAlug(s.id) ? '<input id="klilSkuCellW" type="number" min="0" step="0.001" dir="ltr" value="' + esc(m && m.supplier_weight_kg_m != null ? m.supplier_weight_kg_m : '') + '" placeholder="ק״ג למטר" title="משקל אלום גולד, ק״ג למטר" style="width:80px;margin-inline-start:4px" onkeydown="if(event.key===\'Enter\')KlilPurchase.skuCellSave()">' : '') +
                        '<button class="u-btn sm go" onclick="KlilPurchase.skuCellSave()"' + (st.busy ? ' disabled' : '') + '>✅</button>' +
                        '<button class="u-btn sm" onclick="KlilPurchase.skuCell(null)">ביטול</button>' +
                        (m ? '<button class="u-btn sm del" onclick="KlilPurchase.skuDelete(' + Number(m.id) + ')">🗑️</button>' : '') + '</td>';
                } else {
                    h += '<td class="sku-c' + (m ? '' : ' empty-c') + '" title="' + esc(m && m.note ? m.note : (m ? 'לחץ לשינוי' : 'לחץ להוספה')) + '" onclick="KlilPurchase.skuCell(\'' + jsq(r.code) + '\',' + Number(s.id) + ')">' +
                        (m ? '<b>' + esc(m.supplier_code) + '</b>' + (isAlug(s.id) ? (num(m.supplier_weight_kg_m) > 0 ? '<div class="muted" style="font-size:11px">' + fmt(num(m.supplier_weight_kg_m), 3) + ' ק״ג/מ׳</div>' : '<div class="neg" style="font-size:11px">חסר משקל</div>') : '') : '<span class="muted">+</span>') + '</td>';
                }
            });
            if (one) h += descTd;
            h += '</tr>';
            return h;
        };
        k._list = list; k._row = rowHtml; k._cols = 4 + sups.length;
        k.shown = Math.min(Math.max(k.shown, SKU_CHUNK), list.length || SKU_CHUNK);
        for (var ri = 0; ri < Math.min(k.shown, list.length); ri++) h += rowHtml(list[ri], ri);
        if (list.length > k.shown) { h += skuMoreRow(); setTimeout(skuArm, 0); }
        h += '</tbody></table></div>';
        if (k.reserved.length) h += '<div class="muted" style="margin-top:8px">מק״טים שמורים לפרופילים חדשים (לא נכנסים למיפוי): <b>' + k.reserved.map(function (r) { return esc(r.code); }).join(', ') + '</b></div>';
        return h;
    }
    var SKU_CHUNK = 150, _skuObs = null;
    // 24.12 (יורם): שורת הכותרות של הטבלה נשארת למעלה בגלילה, מתחת לחלק העליון (בחירת ספק, חיפוש, מונה)
    function skuStick() {
        var top = document.querySelector('#mgrTabPurchase .sku-top'), ths = document.querySelectorAll('#mgrTabPurchase .sku-mx thead th');
        if (!ths.length) return;
        var hgt = top ? top.offsetHeight : 0;
        ths.forEach(function (th) { th.style.top = hgt + 'px'; });
    }
    window.addEventListener('resize', function () { if (st.view === 'sku') skuStick(); });
    function skuMoreRow() { return '<tr id="klilSkuMore"><td colspan="' + (st.sku._cols || 4) + '" class="muted" style="text-align:center">טוען עוד שורות…</td></tr>'; }
    function skuMore() {
        var k = st.sku, more = document.getElementById('klilSkuMore');
        if (!more || !k._list || !k._row) return;
        var end = Math.min(k.shown + SKU_CHUNK, k._list.length), h = '';
        for (var i = k.shown; i < end; i++) h += k._row(k._list[i], i);
        k.shown = end;
        more.insertAdjacentHTML('beforebegin', h);
        if (end >= k._list.length) { if (_skuObs) _skuObs.disconnect(); more.remove(); }
    }
    function skuArm() {
        var more = document.getElementById('klilSkuMore');
        if (!more) return;
        if (_skuObs) _skuObs.disconnect();
        if (typeof IntersectionObserver === 'function') {
            _skuObs = new IntersectionObserver(function (en) { if (en.some(function (x) { return x.isIntersecting; })) { skuMore(); var m = document.getElementById('klilSkuMore'); if (m && _skuObs) { _skuObs.disconnect(); _skuObs.observe(m); } } }, { rootMargin: '600px 0px' });
            _skuObs.observe(more);
        } else {
            (function step() { if (document.getElementById('klilSkuMore')) { skuMore(); setTimeout(step, 30); } })();
        }
    }
    function skuCell(our, sup) {
        st.sku.cell = our == null ? null : { our: our, sup: sup };
        renderTab();
        var b = document.getElementById('klilSkuCell'); if (b) { b.focus(); b.select(); }
    }
    async function skuCellSave() {
        if (st.busy || !st.sku.cell) return;
        var c = st.sku.cell, e = document.getElementById('klilSkuCell');
        var code = e ? e.value : '';
        var m = st.sku.rows.filter(function (r) { return normCode(r.our_code) === normCode(c.our) && Number(r.supplier_id) === Number(c.sup); })[0];
        if (!normCode(code)) { if (m) skuDelete(m.id); else skuCell(null); return; }
        var we = isAlug(c.sup) ? document.getElementById('klilSkuCellW') : null, wv = we ? String(we.value || '').trim() : null;
        if (wv && !(num(wv) > 0)) { toast('משקל אלום גולד צריך להיות מספר גדול מאפס, בק״ג למטר', 'error'); return; }
        var wSame = !we || String(m && m.supplier_weight_kg_m != null ? num(m.supplier_weight_kg_m) : '') === (wv ? String(num(wv)) : '');
        if (m && normCode(m.supplier_code) === normCode(code) && wSame) { skuCell(null); return; }
        var body = { id: m ? m.id : null, supplier_id: Number(c.sup), our_code: c.our, supplier_code: code, note: m ? (m.note || null) : null };
        if (we) body.supplier_weight_kg_m = wv ? num(wv) : null;
        if (m) body.needs_description = !!m.needs_description;
        st.busy = true; renderTab();
        var r = await rpc('klil_sku_save', { p_token: token(), p: body });
        st.busy = false;
        if (!r || !r.ok) { toast('המק״ט לא נשמר: ' + reasonText(r), 'error'); renderTab(); return; }
        toast('נשמר: ' + normCode(c.our) + ' = ' + normCode(code), 'success');
        st.sku.cell = null;
        await loadSku();
    }
    function skuEdit(id) {
        if (id == null) { st.sku.form = null; renderTab(); return; }
        var r = st.sku.rows.filter(function (x) { return Number(x.id) === Number(id); })[0]; if (!r) return;
        st.sku.form = { id: r.id, supplier_id: r.supplier_id, our_code: r.our_code, supplier_code: r.supplier_code, note: r.needs_description && r.note === 'חסר תיאור' ? r.note : (r.note || ''), needs_description: r.needs_description };
        renderTab();
        var b = document.getElementById('klilSkuCode'); if (b) b.focus();
    }
    async function skuSave() {
        if (st.busy) return;
        var f = st.sku.form || {};
        var v = function (id) { var e = document.getElementById(id); return e ? e.value : ''; };
        var body = { id: f.id || null, supplier_id: Number(v('klilSkuSup')) || null, our_code: v('klilSkuOur'), supplier_code: v('klilSkuCode'), note: v('klilSkuNote') || null };
        if (f.id) body.needs_description = f.needs_description && normCode(body.note) === normCode('חסר תיאור');
        if (!body.supplier_id || !normCode(body.our_code) || !normCode(body.supplier_code)) { toast('צריך ספק, מק״ט שלנו ומק״ט ספק', 'error'); return; }
        var known = catalog().some(function (x) { return normCode(x.cat) === normCode(body.our_code); });
        if (!known && !window.confirm('המק״ט ' + normCode(body.our_code) + ' לא נמצא בקטלוג. לשמור בכל זאת?')) return;
        st.sku.form = { id: body.id, supplier_id: body.supplier_id, our_code: body.our_code, supplier_code: body.supplier_code, note: body.note || '', needs_description: f.needs_description };
        st.busy = true; renderTab();
        var r = await rpc('klil_sku_save', { p_token: token(), p: body });
        st.busy = false;
        if (!r || !r.ok) { toast('המיפוי לא נשמר: ' + reasonText(r), 'error'); renderTab(); return; }
        toast('המיפוי נשמר: ' + normCode(body.our_code) + ' = ' + normCode(body.supplier_code), 'success');
        st.sku.form = { id: null, supplier_id: body.supplier_id, our_code: '', supplier_code: '', note: '' };
        await loadSku();
    }
    async function skuDelete(id) {
        if (st.busy) return;
        var r = st.sku.rows.filter(function (x) { return Number(x.id) === Number(id); })[0]; if (!r) return;
        if (!window.confirm('למחוק את המיפוי של ' + r.our_code + ' אצל ' + (r.supplier_name || 'הספק') + ' (מק״ט ספק ' + r.supplier_code + ')?\nהזמנות רכש חדשות לספק הזה לא יוכלו לצאת עם הפרופיל הזה עד שיוגדר מק״ט חדש.')) return;
        st.busy = true;
        var x = await rpc('klil_sku_delete', { p_token: token(), p_id: Number(id) });
        st.busy = false;
        if (!x || !x.ok) { toast('המיפוי לא נמחק: ' + reasonText(x), 'error'); return; }
        toast('נמחק המיפוי ' + r.our_code + ' = ' + r.supplier_code, 'success');
        if (st.sku.form && Number(st.sku.form.id) === Number(id)) st.sku.form = null; st.sku.cell = null;
        await loadSku();
    }

    // ---------- קליטה לפי מק״ט ספק ----------
    function parseCodes(text) {
        var out = [];
        String(text || '').split(/\r?\n/).forEach(function (line) {
            var t = line.trim(); if (!t) return;
            var parts = t.split(/[\t,;]+|\s+/).filter(Boolean);
            var code = parts.shift(), qty = num(parts[0]), kg = num(parts[1]);
            out.push({ raw: t, code: code, qty: qty, kg: kg });
        });
        return out;
    }
    async function recvByCodes() {
        var d = st.dlg; if (!d || d.kind !== 'recv' || st.busy) return;
        var po = poByNumber(d.no); if (!po) return;
        var ta = document.getElementById('klilRecvCodes'); if (ta && ta.value.trim()) d.codesText = ta.value;
        var lines = parseCodes(d.codesText);
        if (!lines.length) { toast('לא נרשמו מק״טים', 'error'); return; }
        st.busy = true; renderDlg();
        var r = await rpc('klil_sku_resolve', { p_token: token(), p_supplier_id: Number(po.supplier_id), p_codes: lines.map(function (l) { return l.code; }) });
        st.busy = false;
        if (!r || !r.ok) { toast('ההמרה לא עבדה: ' + reasonText(r), 'error'); renderDlg(); return; }
        var got = receivedPerLine(po), used = {};
        Object.keys(d.qty).forEach(function (i) { d.qty[i] = 0; d.kg[i] = 0; });
        d.codeRes = lines.map(function (l, n) {
            var x = (r.lines || [])[n] || {};
            var res = { input: l.raw, code: normCode(l.code), our: x.our_code || '', qty: l.qty, kg: l.kg, status: x.status || 'unknown', line: null };
            if (res.status === 'unknown') return res;
            if (!(l.qty > 0)) { res.status = 'no_qty'; return res; }
            var left = l.qty;
            (po.items || []).forEach(function (it, i) {
                if (left <= 0 || itemOurCode(it) !== normCode(res.our)) return;
                var room = Math.max(0, num(it.qty) - num(got[i]) - num(used[i]));
                if (room <= 0) return;
                var take = Math.min(room, left);
                used[i] = num(used[i]) + take; d.qty[i] = num(d.qty[i]) + take;
                if (l.kg > 0) d.kg[i] = r3(num(d.kg[i]) + l.kg * take / l.qty);
                left -= take; res.line = (res.line == null ? '' : res.line + ',') + (i + 1);
            });
            if (res.line == null) res.status = 'not_in_po';
            else if (left > 0) { res.status = 'over'; res.over = left; }
            else res.status = 'ok';
            return res;
        });
        renderDlg();
        var bad = d.codeRes.filter(function (x) { return x.status !== 'ok'; }).length;
        toast(bad ? bad + ' שורות לא נקלטו מהרשימה. השאר מולאו בטבלה, בודקים ולוחצים קלוט.' : 'כל המק״טים הומרו ומולאו בטבלה. בודקים ולוחצים קלוט.', bad ? 'error' : 'success');
    }

    // ---------- עיצוב ----------
    function injectCss() {
        if (document.getElementById('klilPurchaseCss')) return;
        var s = document.createElement('style'); s.id = 'klilPurchaseCss';
        var P = '.klil-pur';
        s.textContent = [
            P + '{direction:rtl}',
            '#mgrTabPurchase{flex:1 1 0%;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;box-sizing:border-box}',
            P + ' .u-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}',
            P + ' .u-bar.pur-top{position:sticky;top:0;z-index:6;background:#fff;padding:6px 0;margin-bottom:6px;box-shadow:0 2px 0 rgba(15,23,42,.06)}',
            P + ' .u-btn{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:7px 12px;font-size:0.88rem;cursor:pointer;color:#0f172a;font-family:inherit}',
            P + ' .u-btn.on{background:#002060;color:#fff;border-color:#002060;font-weight:bold}',
            P + ' .u-btn.go{background:#15803d;color:#fff;border-color:#15803d;font-weight:bold}',
            P + ' .u-btn.org{background:#c2410c;color:#fff;border-color:#c2410c;font-weight:bold}',
            P + ' .u-btn.del{color:#b91c1c;border-color:#fecaca}',
            P + ' .u-btn.sm{padding:4px 9px;font-size:0.8rem}',
            P + ' .sku-top{position:sticky;top:var(--klil-own-h,0px);z-index:5;background:#fff;padding-bottom:4px}' + P + ' .sku-count{font-size:0.95rem;color:#002060}' + P + ' .sku-mx td.sku-c{cursor:pointer;text-align:center;white-space:nowrap}' + P + ' .sku-mx th.sku-h{text-align:center}' + P + ' .sku-mx td.sku-c:hover{background:#e0f2fe}' + P + ' .sku-mx td.empty-c{background:#fafafa}' + P + ' .sku-mx td.sku-ed{white-space:nowrap;background:#fff7ed}' + P + ' .sku-mx th{white-space:nowrap}',
            P + ' .u-btn[disabled]{opacity:.5;cursor:default}',
            P + ' input,' + P + ' select,' + P + ' textarea{padding:6px 8px;border:1px solid #94a3b8;border-radius:7px;font-size:0.9rem;font-family:inherit}',
            P + ' table{width:100%;border-collapse:collapse;font-size:0.86rem;background:#fff}',
            P + ' th{background:#002060;color:#fff;padding:7px 6px;text-align:right;white-space:nowrap}',
            P + ' td{padding:6px;border-bottom:1px solid #eef2f7;vertical-align:middle}',
            // 24.12 (יורם): מקטי ספקים, שורות צפופות ותמונה גדולה יותר. לחיצה על התמונה פותחת אותה בגדול
            P + ' .wrap.sku-wrap{overflow:visible}' + P + ' .sku-mx thead th{position:sticky;top:0;z-index:2;background:#002060;box-shadow:0 1px 0 #002060}' + P + ' .sku-mx{table-layout:fixed}' + P + ' .sku-mx td.sku-ed{white-space:normal}' + P + ' .sku-mx td.sku-ed input{width:100%!important;box-sizing:border-box;margin-bottom:3px}' + P + ' .sku-mx th,' + P + ' .sku-mx td{text-align:center}' + P + ' .sku-mx th.sku-d,' + P + ' .sku-mx td.sku-d{text-align:right;white-space:normal}' +
            P + ' .sku-top .u-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}' + P + ' .sku-top .u-bar select,' + P + ' .sku-top .u-bar input[type=text],' + P + ' .sku-top .u-bar .u-btn{height:36px;box-sizing:border-box}' + P + ' .sku-top .u-bar label{height:36px}' + P + ' .sku-count{margin:2px 0 6px}' +
            P + ' .sku-mx td{padding:2px 6px;line-height:1.2}' + P + ' .sku-mx td img{margin:0 auto}' + P + ' .sku-mx td img{width:84px!important;height:48px!important;object-fit:contain;cursor:zoom-in;display:block}' + P + ' .sku-mx td .muted{line-height:1.1}',
            '#klilImgZoom{position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.82);display:flex;align-items:center;justify-content:center;cursor:zoom-out}#klilImgZoom img{max-width:92vw;max-height:88vh;background:#fff;border-radius:8px;padding:10px;object-fit:contain}',
            P + ' .badge{border-radius:10px;padding:2px 9px;font-size:0.78rem;white-space:nowrap;background:#f1f5f9;color:#334155}',
            '@media (hover:hover) and (pointer:fine){' + P + ' tbody tr:hover>td,#profileManagerOverlay .mgr-modal-body table tbody tr:hover>td{box-shadow:inset 0 0 0 9999px rgba(0,32,96,.07)}}' +
            P + ' select.st-sel{border-radius:6px;font-weight:bold}' + P + ' select.st-sel option{background:#fff;color:#0f172a;font-weight:normal}' + P + ' .b-draft{background:#f1f5f9}' + P + ' .b-sent{background:#fef3c7;color:#92400e}' + P + ' .b-fix{background:#fee2e2;color:#991b1b;border:1px solid #b91c1c}' + P + ' .b-way{background:#e0e7ff;color:#1e3a8a}',
            P + ' .b-part{background:#ede9fe;color:#5b21b6}' + P + ' .b-ok{background:#dcfce7;color:#166534}' + P + ' .b-closed{background:#fef3c7;color:#92400e}' + P + ' .b-no-strong{background:#fee2e2;color:#b91c1c;font-weight:bold}' + P + ' .b-no{color:#64748b;text-decoration:line-through}',
            P + ' .card{background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:12px;margin-bottom:12px}',
            P + ' .muted{color:#64748b;font-size:0.8rem}' + P + ' .late{color:#b91c1c;font-weight:bold}' + P + ' .num{font-weight:bold;color:#002060}',
            P + ' .empty{padding:14px;text-align:center;color:#64748b}' + P + ' .wrap{overflow-x:auto}',
            P + ' .warn{background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;border-radius:8px;padding:7px 10px;font-size:0.85rem;margin:8px 0}',
            P + ' .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px 12px;margin-bottom:10px}',
            P + ' .grid label{display:flex;flex-direction:column;gap:3px;font-size:0.82rem;color:#334155;min-width:0}',
            P + ' .grid{align-items:start}' + P + ' .grid label > .lbl{display:block;min-height:1.2em;line-height:1.2}' + P + ' .grid label > input,' + P + ' .grid label > select,' + P + ' .grid .cur-wrap > input{width:100%;box-sizing:border-box;min-width:0}' + P + ' .grid .cur-wrap > input{flex:1}',
            P + ' .free{color:#166534;font-weight:bold}' + P + ' .resv{color:#9a3412;font-weight:bold}' + P + ' .neg{color:#b91c1c;font-weight:bold}',
            P + ' h4{margin:10px 0 6px;color:#002060}',
            '#klilPurDlg .box{position:relative}#klilPurDlg .req-bad{outline:3px solid #dc2626;outline-offset:1px;background:#fef2f2}#klilPurDlg .po-save-bar{position:sticky;bottom:-16px;background:#f8fafc;border-top:1px solid #cbd5e1;margin:10px -16px -16px;padding:4px 16px 10px;z-index:2}#klilPurDlg .dlg-x{position:absolute;top:8px;left:8px;width:34px;height:34px;border-radius:50%;border:1px solid #cbd5e1;background:#fff;color:#334155;font-size:18px;line-height:1;cursor:pointer;z-index:2}#klilPurDlg .dlg-x:hover{background:#fee2e2;color:#b91c1c;border-color:#fca5a5}#klilPurDlg .box > h3{padding-left:44px}',
            '#klilPurDlg .po-tots{display:flex;flex-direction:column;align-items:flex-end;gap:6px;margin:8px 0}',
            '#klilPurDlg .po-tots .tot-box{display:flex;justify-content:space-between;gap:12px;width:250px;border:1px solid #cbd5e1;border-radius:8px;padding:6px 12px;background:#fff}',
            '#klilPurDlg .po-tots .tot-box.grand{background:#002060;color:#fff;border-color:#002060}',
            '#klilPurBld{position:fixed;inset:0;z-index:1000008;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:14px}#klilPurBld .box{background:#f8fafc;border-radius:12px;max-width:1100px;width:100%;max-height:94vh;overflow:auto;padding:16px;box-shadow:0 20px 50px rgba(0,0,0,.3)}#klilPurDlg{position:fixed;inset:0;z-index:1000006;background:rgba(15,23,42,.6);display:flex;align-items:flex-start;justify-content:center;padding:4vh 14px 14px}',
            '#klilPurDlg .box{background:#f8fafc;border-radius:12px;max-width:980px;width:100%;max-height:92vh;overflow:auto;padding:16px;box-shadow:0 20px 50px rgba(0,0,0,.3)}',
            '#klilPurDlg h3{margin:0 0 10px;color:#002060}#klilPurDlg .req-star{color:#dc2626;font-weight:700;font-size:.8em;white-space:nowrap}.req-miss-lbl input,.req-miss-lbl select{border:2px solid #dc2626 !important;background:#fef2f2}.cur-wrap{display:flex;align-items:center;gap:4px}#klilPurDlg .cur-wrap input{flex:1;min-width:0}#klilPurDlg .cur-sign{font-weight:bold;color:#002060;min-width:14px;text-align:center}#klilPurDlg .cur-fmt{display:block;font-size:.75rem;color:#475569;margin-top:2px;direction:ltr;text-align:right}',
            '#klilOrderPurchase{margin-top:12px}'
        ].join('\n');
        document.head.appendChild(s);
        document.addEventListener('click', function (e) {
            var im = e.target && e.target.closest ? e.target.closest('#mgrTabPurchase .sku-mx td img') : null;
            if (!im) return;
            e.preventDefault(); e.stopPropagation();
            var z = document.createElement('div'); z.id = 'klilImgZoom';
            var big = document.createElement('img'); big.src = im.getAttribute('src') || ''; big.alt = '';
            z.appendChild(big);
            var close = function () { z.remove(); document.removeEventListener('keydown', esc); };
            var esc = function (ev) { if (ev.key === 'Escape') close(); };
            z.addEventListener('click', close); document.addEventListener('keydown', esc);
            document.body.appendChild(z);
        }, true);
    }
    // 24.12 (יורם: "שיהיה סטטוס, נשלח לתיקון... שיתחלף אוטומטית"): מוצג בלבד. בשרת ההזמנה נשארת "נשלח לספק",
    // כך שהנעילות, הקליטה והמלאי לא משתנים. מוצג כשההחזרה האחרונה לתיקון מאוחרת מהמעבר האחרון ל"נשלח לספק"
    function poReturn(po) {
        if (!po || po.status !== 'נשלח לספק') return null;
        var log = (po.pi_log || []).filter(function (x) { return x && x.action === 'returned'; }), last = log[log.length - 1];
        if (!last) return null;
        var sent = (po.status_history || []).filter(function (x) { return x && x.status === 'נשלח לספק'; }).map(function (x) { return x.at; }).sort().pop();
        return !sent || String(last.at) > String(sent) ? { at: last.at, n: (last.diffs || []).length, times: log.filter(function (x) { return !sent || String(x.at) > String(sent); }).length } : null;
    }
    // 24.12 (יורם: "למה הסטטוס לא השתנה... הזמנה אושרה, לעבודה"): אחרי שה-PI החתום נשלח ונרשם, מוצג "אושר לעבודה".
    // מוצג בלבד, כמו "נשלח לתיקון": בשרת ההזמנה נשארת "אושר ע"י ספק"; נגמר כשההזמנה עוברת ל"בדרך" או חוזרת לטיוטה
    function poWork(po) {
        if (!po || po.status !== 'אושר ע"י ספק') return null;
        var log = (po.pi_log || []).filter(function (x) { return x && (x.action === 'signed_sent' || x.action === 'approved'); }), last = log[log.length - 1];
        if (!last || last.action !== 'signed_sent') return null;
        var ok = (po.status_history || []).filter(function (x) { return x && x.status === 'אושר ע"י ספק'; }).map(function (x) { return x.at; }).sort().pop();
        return !ok || String(last.at) > String(ok) ? { at: last.at, to: last.to || '' } : null;
    }
    // 25.12 (יורם: "יפה, אז אפשר לסדר את זה ככה, כמו שסידרנו עכשיו?"): "PI נקלט" בין קליטת ה-PI לאישור. מוצג בלבד, כמו "נשלח לתיקון":
    // בשרת ההזמנה נשארת "נשלח לספק", וה-PI שנקלט שמור בה (pi_pending) עד אישור או החזרה לתיקון
    var PI_LOAD = true;      // שמירת ה-PI שנקלט בשרת (klil_po_pi_load)
    var PI_DISCARD = false;  // "ביטול ה-PI שנקלט" כשהטעות אצלנו: מוכן, מחכה להחלטה של יורם
    var PI_LOCK_HIDE = true; // 25.12 (יורם "כן"): ב"אושר לעבודה" יורדים מהשורה "קלוט PI", "שלח PI חתום" והעיפרון
    function poLoaded(po) {
        if (!PI_LOAD || !po || po.status !== 'נשלח לספק' || !po.pi_pending) return null;
        var log = (po.pi_log || []).filter(function (x) { return x && ['loaded', 'returned', 'approved', 'discarded'].indexOf(x.action) >= 0; }), last = log[log.length - 1];
        if (!last || last.action !== 'loaded') return null;
        var sent = (po.status_history || []).filter(function (x) { return x && x.status === 'נשלח לספק'; }).map(function (x) { return x.at; }).sort().pop();
        return !sent || String(last.at) >= String(sent) ? { at: last.at, pi_no: last.pi_no || '' } : null;
    }
    // 26.12 (יורם: "במקום אושר על ידי ספק, למה לא התקבל PI תקין?" ו"כן" ל"PI תקין"): הזמנה שאישרו לה PI מוצגת "PI תקין" (מי שמאשר זה אנחנו, לא הספק). מוצג בלבד; בשרת נשאר "אושר ע"י ספק".
    // בלי PI (ויקי, ספק מקומי) נשאר "אושר ע"י ספק"
    function poPiOk(po) { return !!po && po.status === 'אושר ע"י ספק' && !!po.pi_approved_at; }
    // 26.12 (יורם: "אולי נוסיף בדרך חלקי ובדרך מלא"): "בדרך" נשמר בשרת, ומוצג "בדרך חלקית" כל עוד יש בהזמנה שורה שחלק ממנה
    // לא נקלט ולא סומן בים. נבדק שורה שורה, כך שעודף בשורה אחת לא מסתיר חוסר בשורה אחרת, וכמה קונטיינרים נסכמים
    function poSeaPart(po) {
        if (!po || po.status !== 'בדרך' || po.po_type !== 'abroad') return false;
        var got = receivedPerLine(po);
        return (po.items || []).some(function (it, i) {
            var left = Math.max(0, num(it.qty) - num(got[i])); if (!(left > 0)) return false;
            var s = 0; seaOpen(po, i, left).forEach(function (c) { s += c.qty; });
            return s < left;
        });
    }
    function poShown(po) { return poLoaded(po) ? 'PI נקלט' : poReturn(po) ? 'נשלח לתיקון' : poWork(po) ? 'אושר לעבודה' : poPiOk(po) ? 'PI תקין' : poSeaShown(po) || po.status; }
    // 26.12 (יורם: "כתוב בדרך, ואנחנו נשנה את זה. בדרך מלא"): הזמנה מחו"ל בים מוצגת "הכול בדרך" או "בדרך חלקית". ספק מקומי נשאר "בדרך"
    function poSeaShown(po) { return po && po.status === 'בדרך' && po.po_type === 'abroad' ? (poSeaPart(po) ? 'בדרך חלקית' : 'הכול בדרך') : ''; }
    // קליטת סחורה: לא בטיוטה, לא כש-PI נקלט ומחכה לאישור, ולא אצל ספק מחו"ל עם שלב PI לפני שה-PI אושר.
    // ספק מחו"ל בלי קורא PI (ויקי): הקליטה נשארת זמינה, אחרת אין דרך לקלוט את ההזמנות שלה
    // 25.12 (יורם: "מה שרלוונטי אנחנו שמים, מה שלא רלוונטי אנחנו מורידים"): ספק מחו"ל עם קריאת PI, אחרי אישור ה-PI ועד שה-PI החתום נרשם כנשלח.
    // השלב היחיד הוא "שלח PI חתום": אין קליטה, אין קליטת PI, וההזמנה לצפייה (השורות תואמות ל-PI שאושר)
    function piGate(po) { return !!po && po.status === 'אושר ע"י ספק' && po.po_type === 'abroad' && !!PI_SUP[po.supplier_id] && !!po.pi_approved_at && !poWork(po); }
    function canReceive(po) {
        if (!po || OPEN.indexOf(po.status) < 0 || po.status === 'טיוטה' || poLoaded(po) || piGate(po)) return false;
        if (po.status === 'נשלח לספק' && po.po_type === 'abroad' && PI_SUP[po.supplier_id]) return false;
        return true;
    }
    function badgeCls(s) {
        return { 'טיוטה': 'b-draft', 'נשלח לספק': 'b-sent', 'נשלח לתיקון': 'b-fix', 'PI נקלט': 'b-part', 'PI תקין': 'b-sent', 'אושר לעבודה': 'b-ok', 'אושר ע"י ספק': 'b-sent', 'בדרך חלקית': 'b-way', 'הכול בדרך': 'b-way', 'בדרך': 'b-way', 'התקבל חלקית': 'b-part', 'התקבל': 'b-ok', 'נסגר ידנית': 'b-closed', 'בוטל': 'b-no', 'יצא': 'b-ok', 'פעיל': 'b-sent', 'נוצל': 'b-ok', 'שוחרר': 'b-no' }[s] || '';
    }
    // 25.12 (יורם: "הזמנה נשלחה, כן"): שם התצוגה של "נשלח לספק". בשרת הסטטוס נשאר כמו שהוא, כך שהנעילות, הקליטה והבדיקות לא משתנות
    var ST_NAME = { 'נשלח לספק': 'הזמנה נשלחה' };
    function stName(s) { return ST_NAME[s] || s; }
    function badge(s) {
        return '<span class="badge ' + badgeCls(s) + '">' + esc(stName(s || '')) + '</span>';
    }
    function originLabel(o) { return o === 'abroad' ? 'חו"ל' : 'מקומי'; }

    // ---------- לשונית "רכש" ----------
    function ensureTab() {
        var bar = document.querySelector('#profileManagerOverlay .mgr-tabs');
        var body = document.querySelector('#profileManagerOverlay .mgr-modal-body');
        if (!bar || !body) return false;
        injectCss();
        if (!document.getElementById('mgrTabPurchaseBtn')) {
            var btn = document.createElement('button');
            btn.type = 'button'; btn.id = 'mgrTabPurchaseBtn'; btn.className = 'mgr-tab-btn';
            btn.textContent = '🛒 רכש';
            btn.onclick = function () { window.switchMgrTab('purchase'); };
            var after = document.getElementById('mgrTabPaintBtn') || document.getElementById('mgrTabQuotesBtn') || document.getElementById('mgrTabOrdersBtn');
            if (after && after.parentNode === bar) bar.insertBefore(btn, after.nextSibling); else bar.appendChild(btn);
        }
        if (!document.getElementById('mgrTabPurchase')) {
            var div = document.createElement('div');
            div.id = 'mgrTabPurchase'; div.className = 'klil-pur'; div.style.display = 'none';
            body.appendChild(div);
        }
        return true;
    }
    function showTab() {
        if (!ensureTab()) return;
        var body = document.querySelector('#profileManagerOverlay .mgr-modal-body');
        Array.prototype.forEach.call(body.children, function (ch) { if (ch.id !== 'mgrTabPurchase') ch.style.display = 'none'; });
        document.querySelectorAll('#profileManagerOverlay .mgr-tab-btn').forEach(function (b) { b.classList.remove('active'); });
        document.querySelectorAll('.active-header-tab').forEach(function (b) { b.classList.remove('active-header-tab'); });
        document.body.classList.remove('admin-chat-tab-open');
        document.getElementById('mgrTabPurchaseBtn').classList.add('active');
        document.getElementById('mgrTabPurchase').style.display = 'block';
        renderTab(); refresh();
    }
    function wrapSwitch() {
        var orig = window.switchMgrTab;
        if (typeof orig !== 'function' || orig.__klilPurchase) return;
        var wrapped = function (tab) {
            if (tab === 'purchase') { showTab(); return; }
            if (window.KlilColFilter) window.KlilColFilter.reset('incoming');
            var el = document.getElementById('mgrTabPurchase'); if (el) el.style.display = 'none';
            var b = document.getElementById('mgrTabPurchaseBtn'); if (b) b.classList.remove('active');
            var res = orig.apply(this, arguments);
            ensureTab();
            return res;
        };
        Object.keys(orig).forEach(function (k) { if (!(k in wrapped)) wrapped[k] = orig[k]; });
        wrapped.__klilPurchase = true;
        window.switchMgrTab = wrapped;
    }
    var STATUS_ORDER = ['טיוטה', 'נשלח לספק', 'נשלח לתיקון', 'PI נקלט', 'PI תקין', 'אושר ע"י ספק', 'אושר לעבודה', 'בדרך חלקית', 'הכול בדרך', 'בדרך', 'התקבל חלקית', 'התקבל', 'נסגר ידנית', 'בוטל'];
    function poSorter() {
        var k = st.poSort.k, dir = st.poSort.dir;
        var no = function (x) { return parseInt(String(x.po_number || '').replace(/\D/g, ''), 10) || 0; };
        if (!k) return function (a, b) { return no(b) - no(a); }; // ברירת מחדל: החדשה ראשונה (יורם 15.12)
        var val = function (p) {
            switch (k) {
                case 'no': return no(p);
                case 'sup': return p.supplier_name || '';
                case 'type': return originLabel(p.po_type);
                case 'status': var i = STATUS_ORDER.indexOf(poShown(p)); return i < 0 ? 99 : i;
                case 'ord': return p.order_date || null;
                case 'exp': return p.expected_date || null;
                case 'rec': return poGot(p) > 0 ? (p.received_at || null) : null;
                case 'cust': return p.customer_order_number || (p.for_stock ? 'מלאי' : '');
                case 'bars': return poQty(p);
                case 'amt': if (p.total_amount == null) return null; var r = p.currency === 'ILS' ? 1 : num(p.exchange_rate); return r > 0 ? num(p.total_amount) * r : null; // לפי ערך בשקלים
                case 'kg': return p.cost_per_kg_ils != null ? num(p.cost_per_kg_ils) : null;
            }
            return null;
        };
        return function (a, b) {
            var x = val(a), y = val(b);
            if (x == null || x === '') return (y == null || y === '') ? no(b) - no(a) : 1; // ריק תמיד בסוף
            if (y == null || y === '') return -1;
            var c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'he', { numeric: true });
            return c ? c * dir : no(b) - no(a);
        };
    }
    function poTable(list) {
        if (!list.length) return '<div class="empty">אין הזמנות רכש</div>';
        var CF = window.KlilColFilter, sth = function (k, label, cf) {
            var on = st.poSort.k === k;
            return '<th style="white-space:nowrap"><span style="cursor:pointer" title="מיין" onclick="KlilPurchase.sortBy(\'' + k + '\')">' + label + (on ? (st.poSort.dir < 0 ? ' ▼' : ' ▲') : ' <span style="opacity:.35">⇅</span>') + '</span>' +
                (cf && CF ? CF.head('pos', cf, '').replace(/^/, '') : '') + '</th>';
        };
        var h = '<div class="wrap"><table><thead><tr>' + sth('no', 'הזמנה') + sth('sup', 'ספק', 'supplier') + sth('type', 'סוג') + sth('status', 'סטטוס', 'status') + sth('ord', 'הוזמן') + sth('exp', 'צפוי') + sth('rec', 'התקבל') +
            sth('cust', 'ללקוח') + sth('bars', 'מוטות') + sth('amt', 'סכום') + sth('kg', 'עלות לק״ג') + '<th></th></tr></thead><tbody>';
        list.forEach(function (po) {
            var open = OPEN.indexOf(po.status) >= 0, got = poGot(po), received = got > 0, nx = nextStep(po);
            var statusCell = (STATUS_BOX && open && !received && !poWork(po))
                ? '<select class="st-sel ' + badgeCls(poShown(po)) + '" onchange="KlilPurchase.setStatus(\'' + jsq(po.po_number) + '\', this.value)">' +
                  SETTABLE.map(function (s) { return '<option value="' + esc(s) + '"' + (s === po.status ? ' selected' : '') + '>' + esc(s === 'נשלח לספק' && poLoaded(po) ? 'PI נקלט' : s === 'נשלח לספק' && !poReturn(po) ? stName(s) : s === 'נשלח לספק' && poReturn(po) ? 'נשלח לתיקון' : s === 'אושר ע"י ספק' && poWork(po) ? 'אושר לעבודה' : s === 'אושר ע"י ספק' && poPiOk(po) ? 'PI תקין' : s === 'בדרך' && poSeaShown(po) ? poSeaShown(po) : s) + '</option>'; }).join('') + '</select>'
                : badge(poShown(po));
            var perKg = po.cost_per_kg_ils != null ? '₪' + fmt(po.cost_per_kg_ils, 2) : '—';
            if (po.cost_per_kg_ils != null) perKg += po.cost_final ? '<div class="muted">סופי</div>' : '<div class="muted">זמני</div>';
            var links = (po.parent_po_number ? '<div class="muted">המשך של ' + esc(po.parent_po_number) + '</div>' : '') +
                (po.carried_to_po ? '<div class="muted">חוסרים עברו ל-' + esc(po.carried_to_po) + '</div>' : '');
            var missN = po.status === 'טיוטה' ? poMissing(po.supplier_id, po.items).length : 0;
            if (missN) links += '<div class="neg" style="font-size:.8rem">חסר מק״ט ספק ב-' + missN + ' שורות</div>';
            h += '<tr><td class="num">' + esc(po.po_number) + links + '</td><td>' + esc(po.supplier_name || '') + '</td><td>' + originLabel(po.po_type) + '</td>' +
                '<td>' + statusCell + '</td><td>' + esc(dShort(po.order_date)) + '</td>' +
                '<td class="' + (isLate(po) ? 'late' : '') + '">' + esc(dShort(po.expected_date) || '—') + (isLate(po) ? '<div class="late">באיחור</div>' : '') + '</td>' +
                // 21.12 (יורם): תאריך הקליטה בפועל. בקליטה חלקית: תאריך הקליטה האחרונה
                '<td>' + (po.received_at && received ? esc(dShort(po.received_at)) + (po.status === 'התקבל חלקית' ? '<div class="muted">קליטה אחרונה, חלקית</div>' : '') : '—') + '</td>' +
                '<td>' + esc(po.customer_order_number || (po.for_stock ? 'מלאי' : '')) + '</td>' +
                '<td>' + fmt(poQty(po), 0) + (got ? '<div class="muted">התקבל ' + fmt(got, 0) + '</div>' : '') + '</td>' +
                '<td>' + (po.total_amount != null ? money(po.total_amount, po.currency) : '—') + (po.landed_cost_ils != null ? '<div class="muted">נחתת ₪' + fmt(po.landed_cost_ils, 0) + '</div>' : '') + '</td>' +
                '<td>' + perKg + '</td><td style="white-space:nowrap">' +
                nextBtn(po, nx) +
                (po.status !== 'בוטל' && !poLoaded(po) ? (PI_LOCK_HIDE && (poWork(po) || piGate(po))
                    // נעולה: צפייה. באותו חלון נשארים פתוחים שער, תאריך אספקה צפוי, עלויות והערות (אין להם דרך אחרת)
                    ? '<button class="u-btn sm" title="צפייה בהזמנה (נעולה). שער, תאריך צפוי, עלויות והערות אפשר עדיין לעדכן" onclick="KlilPurchase.editPo(\'' + jsq(po.po_number) + '\')">👁️</button> '
                    : '<button class="u-btn sm" title="עריכה" onclick="KlilPurchase.editPo(\'' + jsq(po.po_number) + '\')">✏️</button> ') : '') +
                (canReceive(po) && nx !== 'receive' ? '<button class="u-btn sm" title="קליטת סחורה שהגיעה" onclick="KlilPurchase.receive(\'' + jsq(po.po_number) + '\')">📥</button> ' : '') +
                (poLoaded(po) ? '<button class="u-btn sm" title="החזרה לספק לתיקון (נפתח חלון ה-PI)" onclick="KlilPurchase.pi(\'' + jsq(po.po_number) + '\')">↩️ החזרה לתיקון</button> ' +
                    (PI_DISCARD ? '<button class="u-btn sm" title="ביטול ה-PI שנקלט, בלי מייל לספק. העריכה חוזרת" onclick="KlilPurchase.piDiscard(\'' + jsq(po.po_number) + '\')">🗑️ ביטול ה-PI</button> ' : '') : '') +
                (received ? '<button class="u-btn sm' + (po.status === 'התקבל חלקית' ? ' org' : '') + '" onclick="KlilPurchase.gaps(\'' + jsq(po.po_number) + '\')">📋 פערים</button> ' : '') +
                (po.status === 'נשלח לספק' && !poLoaded(po) && changedSinceSend(po) ? '<button class="u-btn sm" title="ההזמנה השתנתה מאז ששלחת אותה" onclick="KlilPurchase.send(\'' + jsq(po.po_number) + '\')">📧 שלח הזמנה מתוקנת</button> ' : '') +
                (po.status !== 'טיוטה' && SEND_ST.indexOf(po.status) >= 0 && PI_SUP[po.supplier_id] && nx !== 'pi' && !poLoaded(po) && !piGate(po) && !(PI_LOCK_HIDE && poWork(po)) ? '<button class="u-btn sm" title="קלוט PI מהספק (טעינה והשוואה להזמנה)" onclick="KlilPurchase.pi(\'' + jsq(po.po_number) + '\')">🧾</button> ' : '') +
                '<button class="u-btn sm" title="הדפסה במק״טי הספק" onclick="KlilPurchase.print(\'' + jsq(po.po_number) + '\')">🖨️</button> ' +
                (SIGNED_SCAN && signedScan(po) ? '<button class="u-btn sm" title="ה-PI החתום (סריקה)" onclick="KlilPurchase.fileOpen(' + Number(signedScan(po).file_id) + ')">📎</button> ' : '') +
                (poWork(po) ? '<button class="u-btn sm org" title="ההזמנה נעולה. פתיחה מחזירה אותה לטיוטה ומבטלת את אישור ה-PI" onclick="KlilPurchase.reopen(\'' + jsq(po.po_number) + '\')">🔓 פתיחת הזמנה</button> ' : '') +
                (!STATUS_BOX && canBackToDraft(po) ? '<button class="u-btn sm" title="חזרה לטיוטה, כדי לתקן ולשלוח שוב" onclick="KlilPurchase.toDraft(\'' + jsq(po.po_number) + '\')">📝 לטיוטה</button> ' : '') +
                (!STATUS_BOX && canCancel(po) ? '<button class="u-btn sm" style="color:#b91c1c" title="ביטול ההזמנה" onclick="KlilPurchase.cancelPo(\'' + jsq(po.po_number) + '\')">✖ ביטול</button> ' : '') +
                // 21.12 (יורם): הזמנה שהתקבלה במלואה לא צריכה קובץ לספק
                (PO_CSV_BTN && ['התקבל', 'נסגר ידנית', 'בוטל'].indexOf(po.status) < 0 ? '<button class="u-btn sm" title="קובץ לספק (CSV) במק״טי הספק" onclick="KlilPurchase.exportPo(\'' + jsq(po.po_number) + '\')">⬇️</button>' : '') + '</td></tr>';
        });
        return h + '</tbody></table></div>';
    }
    // 24.12 (יורם: "איך אני מוצא דרך לא להתבלבל? או לזכור את התהליך הזה" → "מעולה. בואי נעשה את זה"): בכל שורה כפתור בולט אחד, השלב הבא.
    // שאר הפעולות נשארות לידו כאייקונים קטנים. ספק בלי קורא PI או ספק מקומי: אין שלב PI
    var SEND_ST = ['טיוטה', 'נשלח לספק', 'אושר ע"י ספק'];
    // 25.12 (יורם: "למה יש רשימה נפתחת אם הכל מתבצע אוטומטית? אז אפשר לוותר על זה?" → "כן"): תיבת הסטטוס ירדה, הסטטוס לקריאה בלבד.
    // במקומה כפתורים רק למה שעוד צריך יד: ביטול, חזרה לטיוטה, ואישור ספק מחו"ל בלי קורא PI (ויקי). "בדרך" בא מסימון "בים" במסך הקונטיינר
    var STATUS_BOX = false;
    function canCancel(po) { return !!po && ['טיוטה', 'נשלח לספק', 'אושר ע"י ספק'].indexOf(po.status) >= 0 && !poGot(po) && !poWork(po); }
    function canBackToDraft(po) { return !!po && ['נשלח לספק', 'אושר ע"י ספק'].indexOf(po.status) >= 0 && !poGot(po) && !poWork(po); }
    function needsManualOk(po) { return !!po && po.status === 'נשלח לספק' && po.po_type === 'abroad' && !PI_SUP[po.supplier_id]; }
    function nextStep(po) {
        var abroad = po.po_type === 'abroad', s = po.status;
        if (s === 'טיוטה') return 'send';
        if (s === 'נשלח לספק') return poLoaded(po) ? 'approve' : PI_SUP[po.supplier_id] ? 'pi' : (abroad ? (STATUS_BOX ? '' : 'supok') : 'receive');
        if (s === 'אושר ע"י ספק') return poWork(po) ? 'receive' : (abroad ? 'signed' : 'receive');
        if (s === 'בדרך' || s === 'התקבל חלקית') return 'receive';
        return '';
    }
    function nextBtn(po, nx) {
        var q = '(\'' + jsq(po.po_number) + '\')';
        if (nx === 'send') return '<button class="u-btn sm go" onclick="KlilPurchase.send' + q + '">📧 שלח הזמנה לספק</button> ';
        if (nx === 'pi') return '<button class="u-btn sm go" onclick="KlilPurchase.pi' + q + '">🧾 קלוט PI מהספק</button> ';
        if (nx === 'supok') return '<button class="u-btn sm go" title="לספק הזה אין קריאת PI: מסמנים ידנית שהוא אישר" onclick="KlilPurchase.supOk' + q + '">✅ הספק אישר</button> ';
        if (nx === 'approve') return '<button class="u-btn sm go" onclick="KlilPurchase.pi' + q + '">✅ אישור PI</button> ';
        if (nx === 'signed') return '<button class="u-btn sm go" onclick="KlilPurchase.send' + q + '">📧 שלח PI חתום</button> ';
        if (nx === 'receive') return '<button class="u-btn sm go" onclick="KlilPurchase.receive' + q + '">📥 קליטה</button> ';
        return '';
    }
    function suppliersHtml() {
        var h = '<div class="u-bar"><button class="u-btn go" onclick="KlilPurchase.supplier()">➕ ספק חדש</button></div>';
        if (!st.suppliers.length) return h + '<div class="empty">אין ספקים</div>';
        // 27.12 (יורם): מספר הספקים למעלה בדף, בשחור כמו שאר המונים
        var nInactive = st.suppliers.filter(function (s) { return s.active === false; }).length;
        h += '<div class="sku-count" style="color:#111827;margin:4px 0 8px">ספקים: <b>' + fmt(st.suppliers.length, 0) + '</b>' + (nInactive ? ' (מתוכם <b>' + fmt(nInactive, 0) + '</b> לא פעילים)' : '') + '</div>';
        h += '<div class="wrap"><table><thead><tr><th>ספק</th><th>מקור</th><th>ארץ</th><th>מטבע</th><th>איש קשר</th><th>טלפון</th><th>מייל</th><th>פעיל</th><th></th></tr></thead><tbody>';
        st.suppliers.forEach(function (s) {
            h += '<tr' + (s.active === false ? ' style="opacity:.55"' : '') + '><td><b>' + esc(s.name) + '</b></td><td>' + originLabel(s.origin) + '</td><td>' + esc(s.country || '') + '</td>' +
                '<td>' + esc(s.currency || '') + '</td><td>' + esc(s.contact_name || '') + '</td><td>' + esc(s.phone || '') + '</td><td>' + esc(s.email || '') + '</td>' +
                '<td>' + (s.active === false ? 'לא' : 'כן') + '</td><td><button class="u-btn sm" onclick="KlilPurchase.supplier(' + Number(s.id) + ')">✏️ עריכה</button></td></tr>';
        });
        return h + '</tbody></table></div><div class="muted" style="margin-top:6px">השמות נרשמו מהקלטה, כדאי לבדוק את האיות.</div>';
    }
    function stockHtml() {
        if (!st.availLoaded) return '<div class="empty">טוען מלאי…</div>';
        var q = st.q.trim().toLowerCase();
        var rows = st.avail.filter(function (a) {
            return !q || [a.profile_id, a.profile_desc, a.color, STATE_LABEL[a.state]].join(' ').toLowerCase().indexOf(q) >= 0;
        }).sort(function (a, b) { return (parseFloat(a.profile_id) || 0) - (parseFloat(b.profile_id) || 0) || num(a.length_m) - num(b.length_m) || String(a.state).localeCompare(String(b.state)); });
        var tot = { on: 0, res: 0, free: 0 };
        var h = '<div class="wrap"><table><thead><tr><th>#</th><th>פרופיל</th><th>אורך</th><th>מצב</th><th>צבע</th><th>במחסן</th><th>שמור</th><th>פנוי</th></tr></thead><tbody>';
        if (!rows.length) h += '<tr><td colspan="8" class="empty">אין מלאי שמתאים לחיפוש</td></tr>';
        rows.forEach(function (a) {
            if (a.state !== 'painter') { tot.on += num(a.on_hand); tot.res += num(a.reserved); tot.free += num(a.available); }
            h += '<tr><td>' + esc(a.profile_id) + '</td><td><b>' + esc(a.profile_desc || '') + '</b></td><td>' + fmt(a.length_m, 1) + ' מ׳</td>' +
                '<td>' + esc(STATE_LABEL[a.state] || a.state) + '</td><td>' + esc(a.color || '') + '</td>' +
                '<td>' + fmt(a.on_hand, 0) + '</td><td class="' + (num(a.reserved) ? 'resv' : '') + '">' + (num(a.reserved) ? fmt(a.reserved, 0) : '–') + '</td>' +
                '<td class="' + (num(a.available) < 0 ? 'neg' : 'free') + '">' + (a.state === 'painter' ? '<span class="muted">אצל הצבעי</span>' : fmt(a.available, 0)) + '</td></tr>';
        });
        h += '</tbody></table></div>';
        h = '<div class="muted" style="margin-bottom:6px">במחסן (גולמי + צבוע): <b>' + fmt(tot.on, 0) + '</b> · שמור: <b>' + fmt(tot.res, 0) + '</b> · פנוי: <b>' + fmt(tot.free, 0) + '</b></div>' + h;
        h += '<h4>שמירות פעילות</h4>' + resTable(st.reservations, true);
        return h;
    }
    // 21.12 (יורם): מה בדרך לכל פרופיל, מכל הזמנות הרכש הפתוחות. מקום לעמודת קונטיינר בהמשך
    // 21.12 (יורם): "בים". שורות שסומנו מפקינג ליסט לפני ההגעה. מה שנקלט מאותו קונטיינר יורד מהן
    function seaOpen(po, i, left) {
        var by = {}, order = [];
        (po.sea_items || []).forEach(function (x) { if (Number(x.line) !== i) return; var k = x.container || ''; if (!by[k]) { by[k] = { container: k, qty: 0, eta: x.eta }; order.push(k); } by[k].qty += num(x.qty); if (x.eta) by[k].eta = x.eta; });
        (po.received_items || []).forEach(function (x) { if (Number(x.line) === i && x.container && by[x.container]) by[x.container].qty -= num(x.qty); });
        var out = order.map(function (k) { return by[k]; }).filter(function (c) { return c.qty > 0; }), t = 0, cap = num(left);
        out.forEach(function (c) { c.qty = Math.min(c.qty, Math.max(0, cap - t)); t += c.qty; });
        return out.filter(function (c) { return c.qty > 0; });
    }
    function incomingRows() {
        var out = [];
        st.pos.forEach(function (po) {
            if (OPEN.indexOf(po.status) < 0) return;
            var got = receivedPerLine(po);
            (po.items || []).forEach(function (it, i) {
                var left = Math.max(0, num(it.qty) - num(got[i])); if (!(left > 0)) return;
                out.push({ po: po, it: it, left: left, sea: seaOpen(po, i, left), kg: num(lineKg({ itemId: it.itemId, qty: left, length: it.length })) });
            });
        });
        return out;
    }
    function incomingHtml() {
        var q = st.q.trim().toLowerCase(), all = incomingRows();
        var rows = all.filter(function (r) {
            if (!q) return true;
            return [r.it.itemId, r.it.cat, r.it.desc, r.it.color, r.po.po_number, r.po.supplier_name, r.po.customer_order_number, r.po.status].join(' ').toLowerCase().indexOf(q) >= 0;
        }).sort(function (a, b) { return String(a.it.cat || '').localeCompare(String(b.it.cat || '')) || num(a.it.length) - num(b.it.length) || String(a.po.expected_date || '9').localeCompare(String(b.po.expected_date || '9')); });
        // 21.12 (יורם): סינון בסגנון אקסל בכותרות
        var CF = window.KlilColFilter, before = rows.length, cfOn = 0;
        var cols = {
            prof: function (r) { return [r.it.cat || r.it.itemId]; },
            len: function (r) { return [fmt(num(r.it.length) || 6, 2) + ' מ׳']; },
            color: function (r) { return [r.it.color || 'גולמי']; },
            po: function (r) { return [r.po.po_number]; },
            status: function (r) { return [stName(poShown(r.po))]; },
            sup: function (r) { return [r.po.supplier_name || '']; },
            eta: function (r) { return [dShort(r.po.expected_date) || '—']; },
            sea: function (r) { var t = 0, v = r.sea.map(function (c) { t += c.qty; return c.container; }); if (t < r.left) v.push('עוד לא יצא'); return v; },
            dest: function (r) { return [r.po.customer_order_number ? 'ללקוח · ' + r.po.customer_order_number : 'למלאי']; }
        };
        if (CF) { rows = CF.apply('incoming', rows, cols, renderTab); cfOn = CF.active('incoming'); }
        var th = function (k, label) { return '<th>' + (CF ? CF.head('incoming', k, label) : esc(label)) + '</th>'; };
        var tq = 0, tk = 0, ts = 0; rows.forEach(function (r) { tq += r.left; tk += r.kg; r.sea.forEach(function (c) { ts += c.qty; }); });
        var h = '<div class="muted" style="margin-bottom:6px">שורות פתוחות בהזמנות רכש' + (q ? ' שמתאימות לחיפוש' : '') + ': <b>' + rows.length + '</b>' + (cfOn ? ' (מוצגות ' + rows.length + ' מתוך ' + before + ', ' + (cfOn === 1 ? 'סינון אחד' : cfOn + ' סינונים') + ' · <a href="#" onclick="KlilColFilter.clearAll(\'incoming\');return false">נקה סינונים</a>)' : '') + ' · מוטות בדרך: <b>' + fmt(tq, 0) + '</b> · משקל: <b>' + fmt(tk, 1) + ' ק״ג</b>' + (ts ? ' · מתוכם בים: <b>' + fmt(ts, 0) + '</b>' : '') + '. אפשר לחפש לפי מק״ט, תיאור, צבע, הזמנה או לקוח.</div>';
        h += '<div class="wrap"><table><thead><tr>' + th('prof', 'פרופיל') + th('len', 'אורך') + th('color', 'צבע') + '<th>נותרו מוטות</th><th>ק״ג</th>' + th('po', 'הזמנת רכש') + th('status', 'סטטוס') + th('sup', 'ספק') + th('eta', 'צפוי') + th('sea', 'בים') + th('dest', 'ייעוד') + '</tr></thead><tbody>';
        if (!rows.length) h += '<tr><td colspan="11" class="empty">' + (all.length ? 'אין שורות בדרך שמתאימות לחיפוש או לסינון' : 'אין כרגע סחורה בדרך') + '</td></tr>';
        rows.forEach(function (r) {
            var po = r.po, it = r.it, late = isLate(po);
            h += '<tr><td><b>' + esc(it.cat || it.itemId) + '</b><div class="muted">' + esc(it.desc || '') + '</div></td><td>' + fmt(num(it.length) || 6, 2) + ' מ׳</td><td>' + colorWithSup(po, it, 'גולמי') + '</td>' +
                '<td><b>' + fmt(r.left, 0) + '</b>' + (num(it.qty) > r.left ? '<div class="muted">מתוך ' + fmt(it.qty, 0) + '</div>' : '') + '</td><td>' + (r.kg > 0 ? fmt(r.kg, 1) : '—') + '</td>' +
                '<td><a href="#" onclick="KlilPurchase.editPo(\'' + jsq(po.po_number) + '\');return false">' + esc(po.po_number) + '</a></td><td>' + badge(poShown(po)) + '</td><td>' + esc(po.supplier_name || '') + '</td>' +
                '<td class="' + (late ? 'late' : '') + '">' + esc(dShort(po.expected_date) || '—') + (late ? '<div class="late">באיחור</div>' : '') + '</td>' +
                '<td>' + seaCell(r) + '</td>' +
                '<td>' + (po.customer_order_number ? 'ללקוח · ' + esc(po.customer_order_number) : 'למלאי') + '</td></tr>';
        });
        return h + '</tbody></table></div>';
    }
    function seaCell(r) {
        // 26.12: שורה שלא יצאה כשחלק מההזמנה כבר בים, נכתבת "עוד לא יצא" כמו יתרה של שורה שיצאה חלקית
        if (!r.sea.length) return (r.po.sea_items || []).length ? '<span class="muted">עוד לא יצא: ' + fmt(r.left, 0) + '</span>' : '—';
        var t = r.sea.reduce(function (a, c) { return a + c.qty; }, 0);
        return r.sea.map(function (c) { return '🚢 <b>' + fmt(c.qty, 0) + '</b> <span style="direction:ltr;display:inline-block">' + esc(c.container) + '</span>' + (c.eta ? '<div class="muted">מגיע ' + esc(dShort(c.eta)) + '</div>' : ''); }).join('<br>') +
            (t < r.left ? '<div class="muted">עוד לא יצא: ' + fmt(r.left - t, 0) + '</div>' : '');
    }
    function incomingFor(id) {
        var c = catalog().filter(function (x) { return String(x.id) === String(id); })[0];
        st.q = c ? (c.cat || String(id)) : String(id); st.view = 'incoming';
        if (window.switchMgrTab) { wrapSwitch(); window.switchMgrTab('purchase'); } else showTab();
    }
    // 21.12 (יורם): "מצב פרופיל" בלחיצה אחת מכרטיס הפרופיל: מלאי עכשיו, שמירות, ומה בדרך, לפי הזמנה ולפי קונטיינר
    var psId = null;
    async function profileStatus(id) {
        // 26.12: "חזור" של הדפדפן סוגר את החלון הזה ולא את כל מרכז הניהול
        psId = String(id); renderPs();
        var w = [];
        if (!st.loaded) w.push(refresh());
        if (!st.availLoaded) w.push(loadAvail());
        try { await Promise.all(w); } catch (e) {}
        if (!st.availLoaded) { try { await loadAvail(); } catch (e) {} }
        renderPs();
    }
    function renderPs() {
        var el = document.getElementById('klilProfStat');
        if (psId == null) { if (el) el.remove(); return; }
        if (!el) { el = document.createElement('div'); el.id = 'klilProfStat'; document.body.appendChild(el); }
        var id = psId, c = catById(id) || { cat: id, desc: '' }, no = window.klilProfileNo ? window.klilProfileNo(id) : id;
        var css = '<style>#klilProfStat{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:100050;display:flex;align-items:flex-start;justify-content:center;padding:24px 10px;overflow:auto;direction:rtl}' +
            '#klilProfStat .box{position:relative;text-align:right;direction:rtl;background:#fff;border-radius:12px;max-width:980px;width:100%;padding:16px 18px;box-shadow:0 10px 40px rgba(0,0,0,.25)}' +
            '#klilProfStat h3{margin:0 0 4px;color:#002060}#klilProfStat h4{margin:16px 0 6px;color:#002060}#klilProfStat table{width:100%;border-collapse:collapse;font-size:13px}' +
            '#klilProfStat th,#klilProfStat td{border:1px solid #e2e8f0;padding:5px 7px;text-align:right;vertical-align:top}#klilProfStat th{background:#f1f5f9}' +
            '#klilProfStat .muted{color:#64748b;font-size:12px}#klilProfStat .sum{display:flex;gap:10px;flex-wrap:wrap;margin:8px 0}#klilProfStat .sum span{background:#f1f5f9;border-radius:8px;padding:6px 10px}' +
            '#klilProfStat .sea td{background:#eff6ff}#klilProfStat .sup td{background:#fff7ed}#klilProfStat .dlg-x{position:absolute;top:10px;left:12px;border:0;background:none;font-size:20px;cursor:pointer;color:#475569}</style>';
        var h = css + '<div class="box"><button type="button" class="dlg-x" title="סגור" aria-label="סגור" onclick="KlilPurchase.profileStatusClose()">✕</button>' +
            '<h3 style="margin:0;padding-left:30px">📊 בדיקת מלאי · ' + esc(no) + ' · ' + esc(c.cat || '') + '</h3><div style="display:block;font-size:1.25rem;font-weight:bold;color:#0f172a;margin:4px 0 0;padding:0;text-align:right">' + esc(c.desc || '') + '</div>';
        if (!st.loaded || !st.availLoaded) { el.innerHTML = h + '<div class="muted" style="margin-top:12px">טוען…</div></div>'; return; }
        // מלאי עכשיו
        var av = st.avail.filter(function (a) { return String(a.profile_id) === id; }).sort(function (a, b) { return num(a.length_m) - num(b.length_m) || String(a.state).localeCompare(String(b.state)); });
        var tot = { on: 0, res: 0, free: 0, painter: 0 };
        av.forEach(function (a) { if (a.state === 'painter') tot.painter += num(a.on_hand); else { tot.on += num(a.on_hand); tot.res += num(a.reserved); tot.free += num(a.available); } });
        // 26.12 (יורם: "כן, להכין"): הזמנת רכש בטיוטה עוד לא נשלחה לספק, אז היא לא נספרת כ"בדרך" או "אצל הספק"
        var inc = incomingRows().filter(function (r) { return String(r.it.itemId) === id && r.po.status !== 'טיוטה'; })
            .sort(function (a, b) { return String(a.po.expected_date || '9').localeCompare(String(b.po.expected_date || '9')); });
        var tIn = 0, tSea = 0; inc.forEach(function (r) { tIn += r.left; r.sea.forEach(function (x) { tSea += x.qty; }); });
        h += '<div class="sum"><span>במחסן: <b>' + fmt(tot.on, 0) + '</b></span><span>שמור: <b>' + fmt(tot.res, 0) + '</b></span><span>פנוי: <b>' + fmt(tot.free, 0) + '</b></span>' +
            (tot.painter ? '<span>אצל הצבעי: <b>' + fmt(tot.painter, 0) + '</b></span>' : '') +
            '<span>בדרך: <b>' + fmt(tIn, 0) + '</b> (בים ' + fmt(tSea, 0) + ', אצל הספק ' + fmt(tIn - tSea, 0) + ')</span></div>';
        h += '<h4>מלאי עכשיו</h4>';
        if (!av.length) h += '<div class="muted">אין מלאי של הפרופיל הזה.</div>';
        else h += '<table><thead><tr><th>אורך</th><th>מצב</th><th>צבע</th><th>במחסן</th><th>שמור</th><th>פנוי</th></tr></thead><tbody>' + av.map(function (a) {
            return '<tr><td>' + fmt(a.length_m, 1) + ' מ׳</td><td>' + esc(STATE_LABEL[a.state] || a.state) + '</td><td>' + esc(a.color || '') + '</td><td>' + fmt(a.on_hand, 0) + '</td><td>' + (num(a.reserved) ? fmt(a.reserved, 0) : '–') + '</td><td>' + (a.state === 'painter' ? '<span class="muted">אצל הצבעי</span>' : fmt(a.available, 0)) + '</td></tr>';
        }).join('') + '</tbody></table>';
        var res = (st.reservations || []).filter(function (r) { return String(r.profile_id) === id && r.status === 'פעיל'; });
        if (res.length) h += '<h4>שמור להזמנות לקוח</h4><table><thead><tr><th>הזמנה</th><th>אורך</th><th>צבע</th><th>כמות</th><th>מקור</th></tr></thead><tbody>' + res.map(function (r) {
            return '<tr><td>' + esc(r.order_number || '') + '</td><td>' + fmt(r.length_m, 1) + ' מ׳</td><td>' + esc(r.color || '') + '</td><td><b>' + fmt(r.qty, 0) + '</b></td><td>' + esc(r.source_ref || '') + '</td></tr>';
        }).join('') + '</tbody></table>';
        // בדרך: לכל שורת הזמנה, מה בים לפי קונטיינר ומה עוד אצל הספק
        h += '<h4>בדרך</h4>';
        if (!inc.length) h += '<div class="muted">אין כרגע סחורה בדרך לפרופיל הזה.</div>';
        else {
            h += '<table><thead><tr><th>הזמנת רכש</th><th>סטטוס</th><th>ספק</th><th>ייעוד</th><th>אורך</th><th>צבע</th><th>איפה</th><th>מוטות</th><th>ק״ג</th><th>מגיע</th></tr></thead><tbody>';
            inc.forEach(function (r) {
                var po = r.po, it = r.it, kgBar = r.left > 0 ? r.kg / r.left : 0, parts = [], seaT = 0;
                r.sea.forEach(function (x) { seaT += x.qty; parts.push({ cls: 'sea', where: '🚢 בים · <span style="direction:ltr;display:inline-block">' + esc(x.container) + '</span>', q: x.qty, eta: x.eta ? dShort(x.eta) : '—' }); });
                if (r.left - seaT > 0) parts.push({ cls: 'sup', where: 'אצל הספק', q: r.left - seaT, eta: (dShort(po.expected_date) || '—') + (isLate(po) ? ' · באיחור' : '') });
                parts.forEach(function (p, k) {
                    // 26.12 (יורם: "לא כתוב לי לאיזה הזמנת רכש זה שייך"): כל שורה מראה את כל הפרטים, גם כשהשורה מתחלקת לבים ולאצל הספק
                    h += '<tr class="' + p.cls + '">' + '<td><a href="#" onclick="KlilPurchase.profileStatusClose();KlilPurchase.editPo(\'' + jsq(po.po_number) + '\');return false">' + esc(po.po_number) + '</a></td>' +
                        '<td>' + badge(poShown(po)) + '</td><td>' + esc(po.supplier_name || '') + '</td>' +
                        '<td>' + (po.customer_order_number ? 'ללקוח · ' + esc(po.customer_order_number) : 'למלאי') + '</td>' +
                        '<td>' + fmt(num(it.length) || 6, 2) + ' מ׳</td><td>' + colorWithSup(po, it, 'גולמי') + '</td>' +
                        '<td>' + p.where + '</td><td><b>' + fmt(p.q, 0) + '</b></td><td>' + (kgBar > 0 ? fmt(kgBar * p.q, 1) : '—') + '</td><td>' + esc(p.eta) + '</td></tr>';
                });
            });
            h += '</tbody></table>';
        }
        el.innerHTML = h + '</div>';
    }
    // 21.12: סגירת חלון הניהול מנקה את הסינונים של "בדרך", כדי שסינון שנשכח לא יסתיר שורות
    (function hookCloseMgr() {
        var tries = 0, t = setInterval(function () {
            var orig = window.closeProfileManager;
            if (typeof orig === 'function' && !orig.__klilCf) {
                var w = function () { try { if (window.KlilColFilter) window.KlilColFilter.reset('incoming'); } catch (e) {} return orig.apply(this, arguments); };
                w.__klilCf = true; window.closeProfileManager = w; clearInterval(t);
            } else if (++tries > 60) clearInterval(t);
        }, 500);
    })();
    // קיצור מכרטיס הפרופיל: כפתור "בדרך" ליד הכותרת בעריכת פרופיל
    // 26.12 (יורם "יצא לי החוצה"): "חזור" בדפדפן או בטלפון כשחלון רכש או "מצב פרופיל" פתוח סוגר רק אותו.
    // המאזין נרשם בשלב הלכידה, כדי לרוץ לפני המאזין הכללי שסוגר את כל מרכז הניהול
    window.addEventListener('popstate', function (e) {
        // 27.12: כשמרכז הניהול פתוח, "חזור" מטופל רק ב-klil-nav.js (סוגר את חלון הרכש, עם אותה שאלה לפני חלון שמקלידים בו)
        if (window.KlilNav && window.KlilNav.owns()) return;
        // "חזור" של הדפדפן כשחלון פתוח: סוגר רק את החלון, ומחזיר להיסטוריה את הצעד שנוצל, כדי ש"חזור" הבא לא יצא מהאתר
        var keep = function () { try { window.history.pushState({ klilView: 'keep', ts: Date.now() }, ''); } catch (x) {} };
        if (psId != null) { psId = null; psPushed = false; renderPs(); e.stopImmediatePropagation(); keep(); return; }
        if (st.dlg && document.getElementById('klilPurDlg')) {
            e.stopImmediatePropagation(); dlgPushed = false;
            // חלון שאפשר להקליד בו (הזמנה, קליטה, PI) שואל קודם, כדי שלא יאבד מה שהוקלד
            if (['po', 'recv', 'pi', 'send', 'supplier', 'gaps'].indexOf(st.dlg.kind) >= 0 && !window.confirm('לסגור את החלון? מה שלא נשמר לא יישמר.')) {
                keep(); return;
            }
            st.dlg = null; renderDlg(); keep();
        }
    }, true);
    // 26.12 (יורם: "ליד הכפתור ערוך פרופיל, שיהיה כפתור מצב פרופיל"): הכפתור עבר לרשימת הפרופילים, וכבר לא בכרטיס העריכה
    var PS_IN_FORM = false;
    (function hookProfileCard() {
        var tries = 0, t = setInterval(function () {
            var orig = window.editProfileById;
            if (typeof orig === 'function' && !orig.__klilIncoming) {
                var w = function (id) {
                    var r = orig.apply(this, arguments);
                    try {
                        var title = document.getElementById('mgrFormTitle'); if (!title) return r;
                        var b = document.getElementById('klilIncomingBtn');
                        if (!b) { b = document.createElement('button'); b.type = 'button'; b.id = 'klilIncomingBtn'; b.textContent = '📊 בדיקת מלאי'; b.title = 'מלאי עכשיו, שמירות, ומה בדרך לפי הזמנה וקונטיינר';
                            b.style.cssText = 'margin-inline-start:10px;background:#fff;border:1px solid #002060;color:#002060;border-radius:8px;padding:6px 12px;font-weight:bold;cursor:pointer';
                            title.parentNode.insertBefore(b, title.nextSibling); }
                        b.onclick = function () { profileStatus(id); }; b.style.display = PS_IN_FORM ? '' : 'none';
                        if (!title.__klilObs) { title.__klilObs = new MutationObserver(function () { var bb = document.getElementById('klilIncomingBtn'); if (bb) bb.style.display = /^(?:✏️\s*)?עריכת פרופיל/.test(title.textContent.trim()) ? '' : 'none'; }); title.__klilObs.observe(title, { childList: true, characterData: true, subtree: true }); }
                    } catch (e) {}
                    return r;
                };
                Object.keys(orig).forEach(function (k) { w[k] = orig[k]; }); w.__klilIncoming = true; window.editProfileById = w; clearInterval(t);
            } else if (typeof orig === 'function' || ++tries > 60) clearInterval(t);
        }, 500);
    })();
    function resTable(list, showOrder) {
        if (!list.length) return '<div class="empty">אין שמירות</div>';
        var h = '<div class="wrap"><table><thead><tr>' + (showOrder ? '<th>הזמנה</th>' : '') + '<th>פרופיל</th><th>אורך</th><th>מצב</th><th>צבע</th><th>כמות</th><th>מקור</th><th>סטטוס</th><th></th></tr></thead><tbody>';
        list.forEach(function (r) {
            h += '<tr>' + (showOrder ? '<td>' + esc(r.order_number) + '</td>' : '') +
                '<td><b>' + esc(r.profile_id) + '</b> <span class="muted">' + esc(r.profile_desc || '') + '</span></td><td>' + fmt(r.length_m, 1) + ' מ׳</td>' +
                '<td>' + esc(STATE_LABEL[r.state] || r.state) + '</td><td>' + esc(r.color || '') + '</td><td><b>' + fmt(r.qty, 0) + '</b></td>' +
                '<td>' + esc(r.source_ref || '') + '</td><td>' + badge(r.status) + '</td>' +
                '<td>' + (r.status === 'פעיל' ? '<button class="u-btn sm del" onclick="KlilPurchase.release(' + Number(r.id) + ')">שחרר</button>' : '') + '</td></tr>';
        });
        return h + '</tbody></table></div>';
    }
    function renderTab() {
        var root = document.getElementById('mgrTabPurchase');
        if (!root || root.style.display === 'none') return;
        var box = root.closest('.mgr-modal-body') || document.scrollingElement;
        var y = box ? box.scrollTop : 0;
        var openCount = st.pos.filter(function (p) { return OPEN.indexOf(p.status) >= 0; }).length;
        var lateCount = st.pos.filter(isLate).length;
        // 26.12 (יורם: "כשמעלים את החלון הוא נעלם, הוא צריך להיות מוקפא עם קליטת קונטיינר באותה שורה"): שורה אחת קפואה למעלה
        var h = '<div class="u-bar pur-top klil-stk-own">' +
            '<button class="u-btn' + (st.view === 'open' ? ' on' : '') + '" onclick="KlilPurchase.view(\'open\')">פתוחות (' + openCount + ')</button>' +
            '<button class="u-btn' + (st.view === 'all' ? ' on' : '') + '" onclick="KlilPurchase.view(\'all\')">כל הזמנות הרכש</button>' +
            '<button class="u-btn' + (st.view === 'suppliers' ? ' on' : '') + '" onclick="KlilPurchase.view(\'suppliers\')">ספקים</button>' +
            '<button class="u-btn' + (st.view === 'stock' ? ' on' : '') + '" onclick="KlilPurchase.view(\'stock\')">מלאי: במחסן / שמור / פנוי</button>' +
            '<button class="u-btn' + (st.view === 'incoming' ? ' on' : '') + '" onclick="KlilPurchase.view(\'incoming\')">🚚 בדרך</button>' +
            '<input type="text" placeholder="חיפוש" value="' + esc(st.q) + '" oninput="KlilPurchase.search(this.value)" style="min-width:170px">' +
            '<button class="u-btn" onclick="KlilPurchase.refresh()">🔄</button>' +
            ((st.view === 'open' || st.view === 'all') ? '<button class="u-btn go" onclick="KlilPoImport.startContainer()" style="background:#16a34a;color:#fff;border-color:#16a34a">📦 קליטת קונטיינר (כמה הזמנות רכש בקובץ אחד)</button>' : '') +
            '</div>';
        // 24.12 (יורם: "אם אנחנו מאחרים בזמן... צריכה להיות התראה שאנחנו באיחור"): אילו הזמנות, ספק, כמה ימים, ולחיצה פותחת
        if (lateCount && (st.view === 'open' || st.view === 'all')) {
            var lateList = st.pos.filter(isLate).map(function (po) { return { po: po, d: Math.round((Date.parse(todayIso()) - Date.parse(po.expected_date)) / 86400000) }; })
                .sort(function (x, y) { return y.d - x.d; });
            h += '<div class="warn"><b>' + lateCount + ' הזמנות רכש באיחור</b> (עברו את תאריך ההגעה הצפוי):<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">' +
                lateList.slice(0, 12).map(function (x) { return '<a href="#" class="u-btn sm" onclick="KlilPurchase.editPo(\'' + jsq(x.po.po_number) + '\');return false">' + esc(x.po.po_number) + ' · ' + esc(x.po.supplier_name || '') + ' · ' + x.d + (x.d === 1 ? ' יום' : ' ימים') + '</a>'; }).join('') +
                (lateList.length > 12 ? '<span class="muted">ועוד ' + (lateList.length - 12) + '</span>' : '') + '</div></div>';
        }
        if (st.error) h += '<div class="warn">' + esc(st.error) + '</div>';
        if (st.loading && !st.loaded) h += '<div class="empty">טוען…</div>';
        else if (st.view === 'suppliers') h += suppliersHtml();
        else if (st.view === 'stock') h += stockHtml();
        else if (st.view === 'incoming') h += incomingHtml();
        else if (st.view === 'sku') h += skuHtml();
        else {
            var q = st.q.trim().toLowerCase();
            var list = st.pos.filter(function (p) {
                if (st.view === 'open' && OPEN.indexOf(p.status) < 0) return false;
                return !q || [p.po_number, p.supplier_name, p.customer_order_number, p.status, poShown(p)].join(' ').toLowerCase().indexOf(q) >= 0;
            });
            // 24.12 (יורם: "מיון של הסטטוס, מיון של צפי, הוזמן, התקבל... שיהיה מיון לספק"): סינון לפי סטטוס וספק בכותרת, ומיון בלחיצה על כל כותרת
            var CFx = window.KlilColFilter, before = list.length;
            if (CFx) list = CFx.apply('pos', list, { status: function (p) { return stName(poShown(p)); }, supplier: function (p) { return p.supplier_name || ''; } }, renderTab);
            list.sort(poSorter());
            var cfOn = CFx ? CFx.active('pos') : 0;
            if (cfOn) h += '<div class="u-bar" style="margin:6px 0;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:5px 9px"><b>סינון פעיל:</b> מוצגות ' + list.length + ' מתוך ' + before +
                ' <button class="u-btn sm" onclick="KlilColFilter.clearAll(\'pos\')">✖ נקה סינון</button></div>';
            h += poTable(list);
        }
        var fid = document.activeElement && document.activeElement.id;
        var fpos = document.activeElement && typeof document.activeElement.selectionStart === 'number' ? document.activeElement.selectionStart : null;
        root.innerHTML = h;
        if (fid === 'klilSkuQ') { var fe = document.getElementById(fid); if (fe) { fe.focus(); try { if (fpos != null) fe.setSelectionRange(fpos, fpos); } catch (e) {} } }
        if (box) box.scrollTop = y;
        if (window.KlilSticky && window.KlilSticky.refresh) window.KlilSticky.refresh();
    }

    // ---------- בחלון ההזמנה ----------
    // 27.12 (יורם): כשהכול הוזמן או טופל, "רכש להזמנה" לצפייה במקום "הזמנות רכש לחוסרים". עד שהנתונים נטענים, הכפתור של היום
    function orderCovered() {
        var o = st.ord; if (!o || !o.loaded || o.error || !o.lines) return false;
        var ord = findOrder(o.no); if (!ord) return false;
        return orderLines(ord).every(function (it, i) {
            var sv = (o.lines || []).filter(function (l) { return Number(l.i) === i; })[0] || {};
            var short = sv.short != null ? num(sv.short) : num(it.qty);
            return r2(short - poOpenFor(o.pos, it)) <= 0;
        });
    }
    function orderPanelHtml(no) {
        var o = st.ord;
        var h = '<div class="card klil-pur" id="klilOrderPurchase" data-order="' + esc(no) + '">' +
            '<div class="u-bar" style="justify-content:space-between;margin-bottom:6px"><b style="color:#002060">📦 מלאי, רכש ויציאה להזמנה הזו</b><span>' +
            (orderCovered() ? '<button class="u-btn sm" onclick="KlilPurchase.orderPo(\'' + jsq(no) + '\')">רכש להזמנה</button> '
                : '<button class="u-btn sm go" onclick="KlilPurchase.shortPo(\'' + jsq(no) + '\')">🛒 הזמנות רכש לחוסרים</button> ') +
            '<button class="u-btn sm" onclick="KlilPurchase.newPo(\'' + jsq(no) + '\')">🛒 הזמנת רכש מקומית</button> ' +
            '<button class="u-btn sm" onclick="KlilPurchase.reserve(\'' + jsq(no) + '\')">📌 שמירת מלאי</button> ' +
            '<button class="u-btn sm" onclick="KlilPurchase.weights(\'' + jsq(no) + '\')">⚖️ משקל כולל בפועל</button> ' +
            '<button class="u-btn sm org" onclick="KlilPurchase.ship(\'' + jsq(no) + '\')">🚚 יציאה ללקוח</button></span></div>';
        if (o.error) return h + '<div class="warn">' + esc(o.error) + '</div></div>';
        if (!o.loaded) return h + '<div class="muted">טוען…</div></div>';
        var active = o.res.filter(function (r) { return r.status === 'פעיל'; });
        h += '<h4>שמירות (' + active.length + ' פעילות)</h4>' + resTable(o.res, false);
        h += '<h4>הזמנות רכש להזמנה</h4>';
        if (!o.pos.length) h += '<div class="empty">אין</div>';
        else h += '<div class="wrap"><table><thead><tr><th>הזמנה</th><th>ספק</th><th>סטטוס</th><th>צפוי</th><th>מוטות</th></tr></thead><tbody>' +
            o.pos.map(function (p) {
                return '<tr><td class="num">' + esc(p.po_number) + '</td><td>' + esc(p.supplier_name || '') + '</td><td>' + badge(poShown(p)) + '</td>' +
                    '<td class="' + (isLate(p) ? 'late' : '') + '">' + esc(dShort(p.expected_date) || '—') + '</td><td>' + fmt(poQty(p), 0) + (poGot(p) ? ' <span class="muted">(התקבל ' + fmt(poGot(p), 0) + ')</span>' : '') + '</td></tr>';
            }).join('') + '</tbody></table></div>';
        h += '<h4>יציאות ללקוח</h4>';
        if (!o.ships.length) h += '<div class="empty">עוד לא יצא כלום</div>';
        else h += '<div class="wrap"><table><thead><tr><th>יציאה</th><th>תאריך</th><th>מוטות</th><th>ק״ג</th><th>ע״י</th><th>סטטוס</th></tr></thead><tbody>' +
            o.ships.map(function (s) {
                return '<tr><td class="num">' + esc(s.shipment_number) + '</td><td>' + esc(dShort(s.shipped_at || s.created_at)) + '</td><td>' + fmt(s.total_units, 0) + '</td>' +
                    '<td>' + (s.total_weight != null ? fmt(s.total_weight, 1) : '—') + '</td><td>' + esc(s.shipped_by || '') + '</td><td>' + badge(s.status || 'יצא') + '</td></tr>';
            }).join('') + '</tbody></table></div>';
        h += '<div class="muted" style="margin-top:6px">יציאה ללקוח היא רישום פנימי של הוצאת מלאי, לא תעודת משלוח רשמית.</div>';
        return h + '</div>';
    }
    // 20.12 (יורם): הפאנלים של מלאי, רכש, מצבעה ויציאה בחלון ההזמנה הם למנהל בלבד. לקוח לא רואה אותם
    function adminNow() { try { return typeof isAdminAuthenticated !== 'undefined' && !!isAdminAuthenticated; } catch (e) { return false; } }
    function injectOrderPanel(force) {
        var ov = document.getElementById('largeOrderViewEditOverlay');
        if (!adminNow()) { var x = ov && ov.querySelector('#klilOrderPurchase'); if (x) x.remove(); return; }
        if (!ov || ov.style.display === 'none' || !st.ord.no) return;
        var anchor = ov.querySelector('#klilOrderPaint') || ov.querySelector('#largeOrdTotalsBar');
        if (!anchor) return;
        var old = ov.querySelector('#klilOrderPurchase');
        var html = orderPanelHtml(st.ord.no);
        if (old) {
            if (!force && old.getAttribute('data-order') === st.ord.no && old.__html === html) return;
            old.remove();
        }
        injectCss();
        var tmp = document.createElement('div'); tmp.innerHTML = html;
        var el = tmp.firstChild; el.__html = html;
        anchor.parentNode.insertBefore(el, anchor.nextSibling);
    }
    function wrapOrderView() {
        var orig = window.openLargeOrderViewEditModal;
        if (typeof orig !== 'function' || orig.__klilPurchase) return;
        var wrapped = function (orderNumber) {
            var no = String(orderNumber || '');
            if (st.ord.no !== no) st.ord = { no: no, res: [], pos: [], ships: [], loaded: false, error: '' };
            var res = orig.apply(this, arguments);
            injectOrderPanel(true);
            loadOrder(no);
            if (!st.availLoaded) loadAvail();
            return res;
        };
        Object.keys(orig).forEach(function (k) { if (!(k in wrapped)) wrapped[k] = orig[k]; });
        wrapped.__klilPurchase = true;
        window.openLargeOrderViewEditModal = wrapped;
    }
    var obs = null;
    function watchOrderView() {
        if (obs || typeof MutationObserver !== 'function') return;
        obs = new MutationObserver(function () {
            var ov = document.getElementById('largeOrderViewEditOverlay');
            if (ov && ov.style.display !== 'none' && !ov.querySelector('#klilOrderPurchase')) injectOrderPanel(true);
            if (ov && ov.style.display !== 'none' && ov.querySelector('td.klil-paintback:empty')) fillPaintBack();
        });
        obs.observe(document.body, { childList: true, subtree: true });
    }

    // ---------- חלונות ----------
    // ---------- חלון הזמנות רכש (יורם 20.12): בונים הזמנה גדולה מהקטלוג ומעלים את השורות להזמנת הרכש ----------
    function openBuilder() {
        var d = st.dlg; if (!d || d.kind !== 'po' || d.locked || d.sea) return;
        if (!d.p.supplier_id) { toast('בוחרים קודם ספק', 'error'); return; }
        var divs = poDivs(d.p.items);
        st.bld = { div: divs[0] || 'p', fixed: divs.length > 0, q: '', ser: '', qty: {}, len: {} };
        if (!st.sku.loaded) loadSku();
        renderBuilder();
    }
    function bldRows() {
        var b = st.bld, d = st.dlg, sup = d && d.p.supplier_id, q = b.q.trim().toLowerCase();
        return catalog().filter(function (c) {
            if (c.inactive || c.div !== b.div) return false;
            if (b.div === 'w' && b.ser && c.series !== b.ser) return false;
            if (!skuFor(sup, { itemId: c.id, cat: c.cat })) return false;
            return !q || (c.id + ' ' + c.cat + ' ' + c.desc + ' ' + ((skuFor(sup, { itemId: c.id, cat: c.cat }) || {}).supplier_code || '')).toLowerCase().indexOf(q) >= 0;
        });
    }
    function bldPicked() {
        var b = st.bld; return Object.keys(b.qty).filter(function (id) { return num(b.qty[id]) > 0; });
    }
    function renderBuilder() {
        var el = document.getElementById('klilPurBld');
        if (!st.bld) { if (el) el.remove(); return; }
        injectCss();
        if (!el) { el = document.createElement('div'); el.id = 'klilPurBld'; document.body.appendChild(el); }
        var b = st.bld, d = st.dlg, sup = supplierById(d.p.supplier_id) || {};
        var h = '<div class="box klil-pur"><h3>📋 הוסף פרופילים להזמנת הרכש · ' + esc(sup.name || '') + '</h3>' +
            '<div class="muted" style="margin-bottom:8px">מסמנים כמות ליד כל פרופיל, ולוחצים "העלה לרכש". השורות נכנסות להזמנת הרכש, ושם רושמים את סכום ההזמנה, ההובלות והמכס.</div>';
        var DL = { p: '🏡 פרגולות, גדרות ושערים', w: '🪟 סיסטמות', c: '🏢 קיר מסך' };
        h += '<div class="u-bar">' + (b.fixed ? '<b>' + (DL[b.div] || DL.p) + '</b><span class="muted">(לפי השורות שכבר בהזמנה. לא מערבבים בהזמנה אחת)</span>' :
            '<button class="u-btn' + (b.div === 'p' ? ' go' : '') + '" onclick="KlilPurchase.bld(\'div\',\'p\')">🏡 פרגולות, גדרות ושערים</button><button class="u-btn' + (b.div === 'w' ? ' go' : '') + '" onclick="KlilPurchase.bld(\'div\',\'w\')">🪟 סיסטמות</button>' + (catalog().some(function (c) { return c.div === 'c'; }) ? '<button class="u-btn' + (b.div === 'c' ? ' go' : '') + '" onclick="KlilPurchase.bld(\'div\',\'c\')">🏢 קיר מסך</button>' : ''));
        if (b.div === 'w') {
            var sers = {}; catalog().forEach(function (c) { if (c.div === 'w' && c.series && skuFor(d.p.supplier_id, { itemId: c.id, cat: c.cat })) sers[c.series] = 1; });
            h += '<select onchange="KlilPurchase.bld(\'ser\',this.value)"><option value="">כל הסדרות</option>' + Object.keys(sers).sort(function (x, y) { return num(x) - num(y); }).map(function (k) { return '<option value="' + esc(k) + '"' + (b.ser === k ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('') + '</select>';
        }
        h += '<input id="klilBldQ" placeholder="🔍 חיפוש: מספר, מק״ט, מק״ט ספק או שם" style="min-width:260px" value="' + esc(b.q) + '" oninput="KlilPurchase.bld(\'q\',this.value)"></div>';
        var rows = bldRows();
        if (!st.sku.loaded) h += '<div class="muted">טוען מק״טי ספקים…</div>';
        else if (!rows.length) h += '<div class="empty">אין פרופילים ' + (b.q ? 'שמתאימים לחיפוש' : 'עם מק״ט אצל ' + esc(sup.name || 'הספק') + ' בתחום הזה') + '. מק״ט ספק מוסיפים במסך מקטי ספקים.</div>';
        else {
            h += '<div class="wrap" style="max-height:52vh"><table><thead><tr><th>פרופיל</th><th>מק״ט ספק</th><th>ק״ג למוט</th><th>כמות מוטות</th><th>אורך</th></tr></thead><tbody>';
            rows.forEach(function (c) {
                var sk = skuFor(d.p.supplier_id, { itemId: c.id, cat: c.cat }) || {}, im = poImg(c.id), on = num(b.qty[c.id]) > 0;
                h += '<tr' + (on ? ' style="background:#ecfdf5"' : '') + '><td>' + (im ? '<img src="' + esc(im) + '" alt="" style="float:left;width:44px;height:44px;object-fit:contain;margin-inline-start:6px;border:1px solid #eee;border-radius:4px;background:#fff">' : '') +
                    '<b>' + esc(c.cat || c.id) + '</b><div class="muted">' + esc((window.klilProfileNo ? window.klilProfileNo(c.id) : c.id) + ' · ' + c.desc) + '</div></td>' +
                    '<td><b>' + esc(sk.supplier_code || '') + '</b></td><td>' + (c.weight > 0 ? fmt(c.weight, 3) : '<span class="neg">אין</span>') + '</td>' +
                    '<td><input type="number" min="0" step="1" style="width:80px" value="' + esc(b.qty[c.id] == null ? '' : b.qty[c.id]) + '" onchange="KlilPurchase.bldQty(\'' + jsq(c.id) + '\',this.value)"></td>' +
                    '<td><input type="number" min="1" step="0.5" style="width:70px" value="' + esc(b.len[c.id] || 6) + '" onchange="KlilPurchase.bldLen(\'' + jsq(c.id) + '\',this.value)"></td></tr>';
            });
            h += '</tbody></table></div>';
        }
        var pk = bldPicked(), bars = 0, kg = 0;
        pk.forEach(function (id) { var c = catById(id); bars += num(b.qty[id]); kg += lineKg({ itemId: id, qty: b.qty[id], length: b.len[id] || 6 }); });
        h += '<div class="card" style="background:#f1f5f9;margin-top:8px"><b>נבחרו ' + pk.length + ' פרופילים · ' + fmt(bars, 0) + ' מוטות · ' + fmt(kg, 1) + ' ק״ג תיאורטי</b></div>' +
            '<div class="u-bar" style="margin-top:10px"><button class="u-btn go" onclick="KlilPurchase.bldDone()"' + (pk.length ? '' : ' disabled') + '>⬆️ העלה לרכש</button><button class="u-btn" onclick="KlilPurchase.bldClose()">חזור בלי להעלות</button></div></div>';
        var fid = document.activeElement && document.activeElement.id, pos = fid === 'klilBldQ' ? document.activeElement.selectionStart : null;
        el.innerHTML = h;
        if (fid === 'klilBldQ') { var f = document.getElementById('klilBldQ'); if (f) { f.focus(); try { f.setSelectionRange(pos, pos); } catch (e) {} } }
    }
    function bldDone() {
        var b = st.bld, d = st.dlg; if (!b || !d || d.kind !== 'po' || d.locked || d.sea) return;
        var pk = bldPicked(), added = 0, merged = 0;
        pk.forEach(function (id) {
            var c = catById(id); if (!c) return;
            var L = num(b.len[id]) || 6, q = Math.floor(num(b.qty[id]));
            var ex = d.p.items.filter(function (it) { return String(it.itemId) === String(id) && num(it.length || 6) === L && !it.color; })[0];
            if (ex) { ex.qty = num(ex.qty) + q; merged++; }
            else { d.p.items.push({ itemId: c.id, cat: c.cat, desc: c.desc, qty: q, length: L, color: (st.dlg && st.dlg.allColor) || '', price: '', ptype: 'unit' }); added++; }
        });
        st.bld = null; renderBuilder(); renderDlg();
        toast('נוספו ' + added + ' שורות להזמנת הרכש' + (merged ? ', ו-' + merged + ' שורות קיימות קיבלו כמות נוספת' : '') + '.', 'success');
    }
    function bldClose() {
        if (st.bld && bldPicked().length && !window.confirm('יש ' + bldPicked().length + ' פרופילים עם כמות שעוד לא הועלו לרכש. לצאת בלי להעלות אותם?')) return;
        st.bld = null; renderBuilder();
    }

    // 21.12 (יורם: התאריך נשמר כהיום, מחיקת ההובלה לא נשמרה): לא מציירים את החלון מחדש בזמן שהעכבר לחוץ,
    // כדי שלחיצה על "שמור" אחרי עריכת שדה לא תלך לאיבוד. מציירים מיד כשהעכבר משתחרר.
    if (!window.__klilPurPtr) {
        window.__klilPurPtr = true;
        document.addEventListener('pointerdown', function () { st.ptrDown = true; st.ptrAt = Date.now(); }, true);
        var up = function () { st.ptrDown = false; if (st.pendingRender) { st.pendingRender = false; setTimeout(renderDlg, 0); } };
        document.addEventListener('pointerup', up, true); document.addEventListener('pointercancel', up, true);
        // 24.12: כשהשחרור קורה בלשונית אחרת (קישור למייל) או בחלון בחירת קובץ, הוא לא מגיע לכאן. משחררים ביציאה מהדף ובחזרה אליו
        window.addEventListener('blur', up); window.addEventListener('focus', up);
        document.addEventListener('visibilitychange', up); document.addEventListener('change', up, true);
    }
    // 24.12 (יורם "כשאני נותן מחיר החלון קופץ"): ציור אחרי שינוי שדה מחכה רגע, כדי ש-Tab או לחיצה כבר יעבירו את הסמן לשדה הבא,
    // ואחרי הציור הסמן חוזר לאותו שדה ולאותו מקום, והחלון נשאר באותה גלילה
    // 24.12 (יורם "קופץ"): במקום להחליף את כל החלון, מעדכנים במקום רק מה שהשתנה. שדות, תמונות ושורות נשארים אותם אלמנטים,
    // כך שהסמן, הגלילה והתמונות לא זזים. רק כשמבנה החלון משתנה נוספים או יורדים אלמנטים במקום שבו השתנה
    function morphNode(a, b) {
        if (a.nodeType !== b.nodeType || (a.nodeType === 1 && a.tagName !== b.tagName)) { a.parentNode.replaceChild(b, a); return; }
        if (a.nodeType === 3 || a.nodeType === 8) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
        if (a.nodeType !== 1) return;
        var i, at, focused = a === document.activeElement;
        for (i = a.attributes.length - 1; i >= 0; i--) { at = a.attributes[i].name; if (!b.hasAttribute(at)) a.removeAttribute(at); }
        for (i = 0; i < b.attributes.length; i++) { at = b.attributes[i]; if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value); }
        var tag = a.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') {
            if (a.type === 'checkbox' || a.type === 'radio') { if (a.checked !== b.hasAttribute('checked')) a.checked = b.hasAttribute('checked'); }
            else if (!focused) { var nv = tag === 'TEXTAREA' ? b.value : (b.getAttribute('value') || ''); if (a.value !== nv) a.value = nv; }
            if (tag === 'INPUT') return;
        }
        var ac = a.childNodes, bc = Array.prototype.slice.call(b.childNodes);
        for (i = 0; i < bc.length; i++) { if (i < ac.length) morphNode(ac[i], bc[i]); else a.appendChild(bc[i]); }
        while (ac.length > bc.length) a.removeChild(ac[ac.length - 1]);
        if (tag === 'SELECT' && !focused) { var so = b.querySelector('option[selected]'); var want = so ? so.value : (a.options[0] ? a.options[0].value : ''); if (a.value !== want) a.value = want; }
    }
    function renderSoon() { if (st._rs) return; st._rs = setTimeout(function () { st._rs = null; renderDlg(); }, 0); }
    // 26.12: חלון רכש שנפתח מוסיף צעד להיסטוריה, וסגירה בכפתור מורידה אותו, כדי ש"חזור" אחרי X לא יהיה לחיצה מתה
    var psPushed = false, dlgPushed = false;
    function unwindPush(which) {
        // 26.12 (יורם: "אם אני סוגר את זה מה-X למעלה, הוא פשוט זורק אותי החוצה ללקוחות"): סגירת חלון לא נוגעת יותר
        // בהיסטוריה של הדפדפן. החלון נסגר, ונשארים בדיוק באותו מסך
        if (which === 'ps') psPushed = false; else dlgPushed = false;
    }
    function renderDlg() {
        var el = document.getElementById('klilPurDlg');
        if (!st.dlg) { st.pendingRender = false; if (el) el.remove(); unwindPush('dlg'); return; }
        if (st.ptrDown && Date.now() - (st.ptrAt || 0) < 2000 && el && el.__dlg === st.dlg) { st.pendingRender = true; return; }
        injectCss();
        if (!el) {
            el = document.createElement('div'); el.id = 'klilPurDlg';
            el.onclick = function (e) { if (e.target === el && !st.busy && queueCloseOk()) { st.dlg = null; renderDlg(); } };
            document.body.appendChild(el);
        }
        var k = st.dlg.kind;
        if (k === 'po') autoRate();
        var inner = k === 'supplier' ? supplierHtml() : k === 'po' ? poHtml() : k === 'recv' ? recvHtml() : k === 'reserve' ? reserveHtml() : k === 'gaps' ? gapsHtml() : k === 'reduce' ? reduceHtml() : k === 'weights' ? weightsHtml() : k === 'short' ? shortHtml() : k === 'orderpo' ? orderPoHtml() : k === 'pi' ? piHtml() : k === 'send' ? sendHtml() : shipHtml();
        // 21.12 (יורם: "החלון קופץ"): לא לצייר מחדש כשאין שינוי, ולשמור את מקום הגלילה בחלון
        // 21.12 (יורם): X לסגירה בראש כל חלון של רכש
        var html = '<div class="box klil-pur"><button type="button" class="dlg-x" title="סגור" aria-label="סגור" onclick="KlilPurchase.close()">✕</button>' + inner + '</div>';
        if (el.__html === html) return;
        var ob = el.querySelector('.box');
        // 24.12 (יורם: "עולה כמה מילימטרים וחוזר"): klil-logo-all.js מוסיף את לוגו קליל בראש החלון. כל ציור מחדש מחק אותו,
        // החלון עלה בגובה הלוגו, ואחרי 120ms הלוגו חזר והחלון ירד. עכשיו הלוגו נשאר במקום באותו רגע, בלי פריים בלעדיו
        var badge = ob ? ob.querySelector(':scope > .klil-logo-badge') : null;
        if (badge) badge.remove();
        var keepBadge = function () { var nb2 = el.querySelector('.box'); if (badge && nb2 && !nb2.querySelector(':scope > .klil-logo-badge')) nb2.insertBefore(badge, nb2.firstChild); };
        if (ob && el.__dlg === st.dlg) { // אותו חלון: עדכון במקום
            var tmp = document.createElement('div'); tmp.innerHTML = html;
            if (tmp.firstChild) { morphNode(ob, tmp.firstChild); el.__html = html; keepBadge(); return; }
        }
        var oldBox = el.querySelector('.box'), y = oldBox ? oldBox.scrollTop : 0, sameDlg = el.__dlg === st.dlg;
        var ae = document.activeElement, focusId = ae && ae.id, FQ = 'input,select,textarea,button', fi = -1, selS = null, selE = null, wy = window.scrollY;
        if (oldBox && ae && oldBox.contains(ae)) { fi = Array.prototype.indexOf.call(oldBox.querySelectorAll(FQ), ae); try { selS = ae.selectionStart; selE = ae.selectionEnd; } catch (e) {} }
        el.innerHTML = html; el.__html = html; el.__dlg = st.dlg; keepBadge();
        var nb = el.querySelector('.box'); if (nb && sameDlg) nb.scrollTop = y;
        var f = focusId ? document.getElementById(focusId) : null;
        if (!f && sameDlg && fi >= 0 && nb) f = nb.querySelectorAll(FQ)[fi] || null;
        if (f) { try { f.focus({ preventScroll: true }); if (selS != null && f.setSelectionRange) f.setSelectionRange(selS, selE); } catch (e) {} }
        if (nb && sameDlg) nb.scrollTop = y;
        if (sameDlg && window.scrollY !== wy) try { window.scrollTo(window.scrollX, wy); } catch (e) {}
    }
    function klilCanon(v) { // 26.12: השוואה לפי ערך: "0.1", 0.1 ו-"0.10" זהים, ריק = לא קיים
        if (v === null || v === undefined || v === '') return null;
        if (typeof v === 'string') { var t = v.trim(); if (t === '') return null; if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t); return t; }
        if (Array.isArray(v)) return v.map(klilCanon);
        if (typeof v === 'object') { var o = {}; Object.keys(v).sort().forEach(function (k) { if (k.charAt(0) === '_') return; var c = klilCanon(v[k]); if (c !== null) o[k] = c; }); return o; }
        return v;
    }
    function busyBtns(saveLabel, saveFn, cls) {
        var b = st.busy ? ' disabled' : '';
        var extra = '';
        // 26.12 (יורם): בהזמנת רכש קיימת הכפתור כחול רק כשיש שינוי, ולבן ונעול כשאין. הזמנה חדשה תמיד אפשר לשמור
        if (saveFn === 'savePo' && st.dlg && st.dlg.p) {
            var d = st.dlg;
            if (d._base === undefined) d._base = JSON.stringify(klilCanon(d.p));
            var on = !d.p.id || JSON.stringify(klilCanon(d.p)) !== d._base;
            extra = ' id="klilPoSaveBtn" data-sr="' + (on ? 'on' : 'off') + '" title="' + (on ? 'יש שינוי שלא נשמר' : 'אין שינוי לשמור') + '"';
            cls = (cls || 'go') + (on ? ' klil-sr-on' : ' klil-sr-off');
            if (!on) b = ' disabled';
        }
        return '<div class="u-bar" style="margin-top:10px"><button class="u-btn ' + (cls || 'go') + '"' + extra + ' onclick="KlilPurchase.' + saveFn + '()"' + b + '>' + saveLabel + '</button>' +
            '<button class="u-btn" onclick="KlilPurchase.close()"' + b + '>סגור בלי לשמור</button>' + (st.busy ? '<span class="muted">שומר…</span>' : '') + '</div>';
    }
    function field(label, inner) { return '<label' + (/class="req-star req-miss"/.test(label) ? ' class="req-miss-lbl"' : '') + '><span class="lbl">' + label + '</span>' + inner + '</label>'; }
    function req(label, missing) { return label + ' <span class="req-star' + (missing ? ' req-miss' : '') + '">* חובה</span>'; }
    function inp(key, val, type, extra) {
        return '<input type="' + (type || 'text') + '" value="' + esc(val == null ? '' : val) + '" onchange="KlilPurchase.set(\'' + key + '\', this.value)"' + (extra || '') + '>';
    }
    function supplierHtml() {
        var s = st.dlg.s;
        return '<h3>' + (s.id ? 'עריכת ספק' : 'ספק חדש') + '</h3><div class="grid">' +
            field('שם', inp('s.name', s.name)) +
            field('מקור', '<select onchange="KlilPurchase.set(\'s.origin\', this.value)"><option value="local"' + (s.origin === 'local' ? ' selected' : '') + '>מקומי</option><option value="abroad"' + (s.origin === 'abroad' ? ' selected' : '') + '>חו"ל</option></select>') +
            field('ארץ', inp('s.country', s.country)) +
            field('מטבע', '<select onchange="KlilPurchase.set(\'s.currency\', this.value)">' + ['ILS', 'USD', 'EUR'].map(function (c) { return '<option' + (s.currency === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select>') +
            field('איש קשר', inp('s.contact_name', s.contact_name)) + field('טלפון', inp('s.phone', s.phone)) + field('מייל', inp('s.email', s.email)) +
            field('פעיל', '<select onchange="KlilPurchase.set(\'s.active\', this.value === \'1\')"><option value="1"' + (s.active !== false ? ' selected' : '') + '>כן</option><option value="0"' + (s.active === false ? ' selected' : '') + '>לא</option></select>') +
            '</div>' +
            // 24.12 (יורם): פרטי הספק מה-PI. נשמרים בכרטיס, רק מנהל רואה
            '<h4 style="margin:10px 0 4px">פרטי חברה</h4><div class="grid">' +
            field('שם חוקי', inp('s.legal_name', s.legal_name)) + field('אתר', inp('s.website', s.website)) +
            field('נייד', inp('s.mobile', s.mobile)) + field('פקס', inp('s.fax', s.fax)) + '</div>' +
            field('כתובת', inp('s.address', s.address)) + field('כתובת נוספת', inp('s.address2', s.address2)) +
            '<h4 style="margin:10px 0 4px">תנאים</h4><div class="grid">' +
            field('תנאי מסירה', inp('s.incoterm', s.incoterm)) + field('מקדמה', inp('s.deposit_terms', s.deposit_terms)) +
            field('יתרה', inp('s.balance_terms', s.balance_terms)) + field('ימי אספקה', inp('s.lead_days', s.lead_days, 'number')) +
            field('אספקה, פירוט', inp('s.lead_text', s.lead_text)) + field('סטייה בכמות %', inp('s.qty_tolerance_pct', s.qty_tolerance_pct, 'number')) +
            field('אריזה', inp('s.packing', s.packing)) + '</div>' +
            (s.id ? bankBox() : '') +
            field('הערות', '<textarea rows="2" style="width:100%;box-sizing:border-box" onchange="KlilPurchase.set(\'s.notes\', this.value)">' + esc(s.notes || '') + '</textarea>') +
            busyBtns('✅ שמור ספק', 'saveSupplier');
    }
    // פרטי בנק: טבלה נפרדת, רק מנהל. מספר החשבון לא מוצג במלואו; מקלידים חדש רק כדי להחליף
    function bankBox() {
        var b = st.dlg.bank;
        if (!b) return '<div class="muted" style="margin-top:8px">פרטי בנק נטענים…</div>';
        if (b.err) return '<div class="warn" style="margin-top:8px">פרטי הבנק לא נטענו: ' + esc(b.err) + '</div>';
        var acc = String(b.account || '');
        return '<h4 style="margin:10px 0 4px">פרטי בנק <span class="muted" style="font-weight:normal">(רק מנהל רואה)</span></h4><div class="grid">' +
            field('שם הבנק', '<input value="' + esc(b.bank_name || '') + '" onchange="KlilPurchase.bankSet(\'bank_name\', this.value)">') +
            field('SWIFT', '<input value="' + esc(b.swift || '') + '" onchange="KlilPurchase.bankSet(\'swift\', this.value)">') +
            field('מספר חשבון' + (acc ? ' (נוכחי מסתיים ב-' + esc(acc.slice(-4)) + ')' : ''), '<input autocomplete="off" placeholder="' + (acc ? 'להחלפה בלבד' : 'להקליד') + '" onchange="KlilPurchase.bankSet(\'newAccount\', this.value)">') +
            '</div>' + (b.updated_at ? '<div class="muted">עודכן ' + esc(dShort(b.updated_at)) + (b.updated_by ? ' ע״י ' + esc(b.updated_by) : '') + '</div>' : '');
    }
    function poHtml() {
        var d = st.dlg, p = d.p, c = poCalc(p), locked = d.locked;
        // 21.12 (יורם, "מסכים"): בהזמנה שנקלטה במלואה נשארים פתוחים רק שער, עלויות והערות
        var full = locked && ['התקבל', 'נסגר ידנית'].indexOf(p.status) >= 0;
        var sups = st.suppliers.filter(function (s) { return s.active !== false || Number(s.id) === Number(p.supplier_id); });
        var h = '<h3>' + (p.id ? 'הזמנת רכש ' + esc(p.po_number) : 'הזמנת רכש חדשה') + '</h3>';
        if (d.queueInfo) {
            var nextNames = (d.queue || []).map(function (q) { var s2 = supplierById(q.sup); return s2 ? s2.name : ''; }).filter(Boolean);
            h += '<div style="background:#fef9c3;border:2px solid #eab308;border-radius:8px;padding:8px 10px;margin-bottom:8px;font-weight:bold;color:#713f12">' +
                'טיוטה ' + d.queueInfo.n + ' מתוך ' + d.queueInfo.of + ': ' + esc(d.queueInfo.name) + ' · מהחוסרים של ' + esc(d.queueInfo.order) +
                (nextNames.length ? '<div style="font-weight:normal;margin-top:3px">הבאה: ' + esc(nextNames.join(', ')) + '. היא תיפתח אחרי השמירה. ' +
                    '<button type="button" class="u-btn sm" onclick="KlilPurchase.skipQueued()">דלג לבאה בלי לשמור</button></div>' : '') + '</div>';
        }
        var rt = p.id ? poReturn(poByNumber(p.po_number)) : null;
        if (rt) h += '<div style="border:2px solid #b91c1c;color:#991b1b;border-radius:8px;padding:6px 10px;margin-bottom:8px;font-weight:bold">נשלח לתיקון: ה-PI הוחזר לספק ב-' + esc(dShort(rt.at)) + (rt.n ? ' עם ' + rt.n + ' הבדלים' : '') + (rt.times > 1 ? ' (פעם ' + rt.times + ')' : '') + '. מחכים ל-PI מתוקן.</div>';
        var wk = p.id ? poWork(poByNumber(p.po_number)) : null;
        var wkScan = wk && SIGNED_SCAN ? signedScan(poByNumber(p.po_number)) : null;
        if (wkScan) h += '<div style="margin-bottom:6px">📎 <a href="#" onclick="KlilPurchase.fileOpen(' + Number(wkScan.file_id) + ');return false">ה-PI החתום (סריקה)</a> <span class="muted" dir="ltr">' + esc(wkScan.file || '') + '</span></div>';
        if (wk) h += '<div style="border:2px solid #15803d;color:#166534;border-radius:8px;padding:6px 10px;margin-bottom:8px;font-weight:bold">אושר לעבודה: ה-PI החתום נשלח לספק ב-' + esc(dShort(wk.at)) + (wk.to ? ' אל <span dir="ltr">' + esc(wk.to) + '</span>' : '') + '.</div>';
        if (p.parent_po_number) h += '<div class="muted" style="margin-bottom:6px">המשך של ' + esc(p.parent_po_number) + ' (שורות שחסרו שם)</div>';
        if (full) h += '<div class="warn">ההזמנה נקלטה: אפשר לעדכן רק שער, עלויות (הובלה, מכס) והערות.</div>';
        else if (d.gate) h += '<div class="warn">ה-PI אושר: השורות, הכמויות, הצבעים והמחירים נעולים כדי שיתאימו ל-PI שאושר. שער, תאריך צפוי, עלויות והערות פתוחים. לשינוי בשורות: "📝 לטיוטה" בשורה (מבטל את אישור ה-PI ומחזיר את התאריך הקודם).</div>';
        else if (d.work) h += '<div class="warn">ההזמנה אושרה לעבודה ונעולה: אפשר לעדכן שער, עלויות והערות. ספק, שורות, כמויות, אורכים, צבעים ומחירים נעולים. לשינוי: "🔓 פתיחת הזמנה".' +
            ' <button type="button" class="u-btn sm org" onclick="KlilPurchase.reopen(\'' + jsq(p.po_number) + '\')">🔓 פתיחת הזמנה</button></div>';
        else if (locked) h += '<div class="warn">כבר נקלטה סחורה מההזמנה הזו: אפשר לעדכן תאריך, שער ועלויות, אבל לא ספק ופריטים.</div>';
        else if (d.sea) h += '<div class="warn">ההזמנה סומנה "בים": הסחורה כבר במכולה. אי אפשר לשנות ספק, פריטים, כמות, אורך או צבע. מחיר, תאריך, שער ועלויות פתוחים.</div>';
        h += '<div class="grid">' +
            field(req('ספק', !p.supplier_id), '<select onchange="KlilPurchase.set(\'p.supplier_id\', this.value)"' + (locked || d.sea ? ' disabled' : '') + '><option value="">בחר ספק</option>' +
                sups.map(function (s) { return '<option value="' + Number(s.id) + '"' + (Number(s.id) === Number(p.supplier_id) ? ' selected' : '') + '>' + esc(s.name) + ' (' + originLabel(s.origin) + ')</option>'; }).join('') + '</select>') +
            field('סוג', '<select onchange="KlilPurchase.set(\'p.po_type\', this.value)"' + (locked || d.sea ? ' disabled' : '') + '><option value="local"' + (p.po_type === 'local' ? ' selected' : '') + '>מקומי</option><option value="abroad"' + (p.po_type === 'abroad' ? ' selected' : '') + '>חו"ל</option></select>') +
            field('מטבע', '<input readonly value="' + esc(p.currency || 'ILS') + '" title="נקבע לפי הספק: מקומי בשקלים, חו&quot;ל בדולרים">') +
            (p.currency !== 'ILS' ? field(req('שער ' + (p.currency === 'EUR' ? 'יורו' : 'דולר') + ': כמה ₪ ל-1 ' + esc(p.currency || ''), !(Number(p.exchange_rate) > 0)), inp('p.exchange_rate', p.exchange_rate, 'number', ' step="0.01" min="0" placeholder="להקליד שער"') + rateHint(p, d)) : '') +
            field(req('תאריך אספקה צפוי', !p.expected_date), inp('p.expected_date', p.expected_date || '', 'date', full ? ' disabled' : '') +
                (d.expAuto ? '<div class="muted" style="font-size:12px">לפי ' + ABROAD_MONTHS + ' חודשים, אפשר לשנות</div>' :
                 p.po_type === 'abroad' && !p.id && p.expected_date && p.expected_date < addMonthsIso(null, ABROAD_MONTHS - 1) ? '<div style="font-size:12px;color:#b45309">קצר מ-' + ABROAD_MONTHS + ' חודשים, זמן האספקה הרגיל מחו"ל</div>' : '')) +
            field('אספקה אל', '<select onchange="KlilPurchase.set(\'p.delivery_to\', this.value)"' + (locked ? ' disabled' : '') + '>' + Object.keys(DELIVER_TO).map(function (k) { return '<option value="' + k + '"' + ((p.delivery_to || 'business') === k ? ' selected' : '') + '>' + DELIVER_TO[k] + '</option>'; }).join('') + '</select>') +
            (p.delivery_to === 'other' ? field(req('מקום אספקה', !String(p.delivery_note || '').trim()), inp('p.delivery_note', p.delivery_note || '', 'text', locked ? ' disabled' : '')) : '') +
            field(req('ייעוד', !p.purpose), '<select onchange="KlilPurchase.set(\'p.purpose\', this.value)"' + (locked ? ' disabled' : '') + '><option value=""' + (!p.purpose ? ' selected' : '') + '>בחר</option>' +
                '<option value="stock"' + (p.purpose === 'stock' ? ' selected' : '') + '>למלאי</option><option value="order"' + (p.purpose === 'order' ? ' selected' : '') + '>להזמנת לקוח</option></select>') +
            (p.purpose === 'order' ? field(req('הזמנת לקוח', !p.customer_order_number), '<select onchange="KlilPurchase.set(\'p.customer_order_number\', this.value)"' + (locked ? ' disabled' : '') + '>' +
                '<option value="">בחר הזמנה</option>' + (function () {
                    var list = pickableOrders(), cur = p.customer_order_number || '', has = false;
                    var o = list.map(function (x) { if (x.orderNumber === cur) has = true;
                        return '<option value="' + esc(x.orderNumber) + '"' + (x.orderNumber === cur ? ' selected' : '') + '>' + esc(x.orderNumber + ' · ' + orderCustomer(x) + (x.status ? ' · ' + x.status : '')) + '</option>'; }).join('');
                    return (cur && !has ? '<option value="' + esc(cur) + '" selected>' + esc(cur) + '</option>' : '') + o;
                })() + '</select>') : '') +
            '</div>';
        var pMiss = poMissing(p.supplier_id, p.items);
        if (pMiss.length) h += '<div class="warn">' + pMiss.length + ' שורות בלי מק״ט של הספק הזה (' + esc(pMiss.join(', ')) + '). אפשר לשמור טיוטה, אבל ההזמנה לא תצא לספק עד שמשלימים במסך מקטי ספקים.</div>';
        if (p.customer_order_number) h += '<div class="muted" style="margin-bottom:6px">מה שייקלט מההזמנה הזו יישמר אוטומטית להזמנה ' + esc(p.customer_order_number) + '.</div>';
        // 23.12 (יורם): צבע אחד לכל השורות, כמו בהזמנות. אפשר לשנות שורה בודדת מאותה רשימה
        if (!locked && !d.sea) h += '<div class="u-bar" style="margin:6px 0"><b>צבע לכל השורות:</b> ' + poColorSelect(d.allColor || '', 'KlilPurchase.allColor(this.value)', '', 'ללא ציפוי') +
            ' <span class="muted">חל על כל השורות ועל שורות שיתווספו</span></div>';
        if (!locked && !d.sea && filmLines(p).length) h += '<div class="u-bar" style="margin:6px 0"><b>מדבקת הגנה לכל השורות הצבועות (חובה בחו"ל לפני שליחה):</b> <select onchange="KlilPurchase.allFilm(this.value)">' +
            '<option value="">בחר</option><option value="with"' + (d.allFilm === 'with' ? ' selected' : '') + '>עם</option><option value="without"' + (d.allFilm === 'without' ? ' selected' : '') + '>בלי</option></select></div>';
        if (!locked && p.items.length) h += '<div class="u-bar" style="margin:6px 0"><b>מחיר לק״ג לכל השורות</b> (' + esc(curSign(p.currency)) + '): <input id="klilPoKgAll" type="number" min="0" step="0.001" style="width:90px" value="' + esc(d.kgAll == null ? '' : d.kgAll) + '"> <button class="u-btn" onclick="KlilPurchase.priceAll()">החל על כל השורות</button></div>';
        if (!locked && !d.sea && p.items.length > 1) h += '<div class="muted" style="margin:0 0 6px">מחיר ויחידה שנכתבים בשורה הראשונה עוברים לשאר השורות, חוץ משורה שבה שינית מחיר ביד.</div>';
        // פריטים
        h += '<div class="wrap"><table class="klil-po-lines" style="table-layout:fixed;width:100%"><colgroup><col><col style="width:96px"><col style="width:86px"><col style="width:190px"><col style="width:190px"><col style="width:100px"><col style="width:44px"></colgroup><thead><tr><th>פרופיל</th><th>כמות</th><th>אורך</th><th>ציפוי</th><th>מחיר (' + esc(p.currency) + ') <span class="req-star">* חובה</span></th><th>ק״ג (תיאורטי)</th><th></th></tr></thead><tbody>';
        if (!p.items.length) h += '<tr><td colspan="7" class="empty">עוד אין פריטים. מוסיפים מהקטלוג למטה.</td></tr>';
        p.items.forEach(function (it, i) {
            var dis = locked ? ' disabled' : '', disL = locked || d.sea ? ' disabled' : '';
            var sk = p.supplier_id && st.sku.loaded ? skuFor(p.supplier_id, it) : null;
            var skTxt = !p.supplier_id || !st.sku.loaded ? '' : (sk ? '<div>מק״ט ספק: <b>' + esc(sk.supplier_code) + '</b></div>' : '<div class="neg">חסר מק״ט ספק</div>');
            if (sk && isAlug(p.supplier_id)) skTxt += supKgM(p.supplier_id, it) > 0 ? '<div>משקל אלום גולד: <b>' + fmt(r3(supKgM(p.supplier_id, it) * num(it.length || 6)), 3) + '</b> ק״ג למוט</div>' : '<div class="neg">חסר משקל אלום גולד</div>';
            var im = poImg(it.itemId);
            h += '<tr><td>' + (im ? '<img src="' + esc(im) + '" alt="" style="float:left;width:56px;height:56px;object-fit:contain;margin-inline-start:6px;border:1px solid #eee;border-radius:4px;background:#fff">' : '') + '<b>' + esc(it.cat || it.itemId) + '</b><div class="muted">' + esc(it.itemId) + ' · ' + esc(it.desc || '') + '</div>' + skTxt + '</td>' +
                '<td style="vertical-align:top"><input type="number" min="0" step="1" style="width:80px" value="' + esc(it.qty) + '" onchange="KlilPurchase.item(' + i + ',\'qty\',this.value)"' + disL + '></td>' +
                '<td style="vertical-align:top"><input type="number" min="1" step="0.5" style="width:70px" value="' + esc(it.length || 6) + '" onchange="KlilPurchase.item(' + i + ',\'length\',this.value)"' + disL + '></td>' +
                '<td style="vertical-align:top">' + poColorSelect(it.color, 'KlilPurchase.item(' + i + ',\'color\',this.value)', disL) +
                    (it.ocolor && !it.color ? '<div class="muted" style="font-size:12px">בהזמנת הלקוח: ' + esc(it.ocolor) + '</div>' : '') + supFilmRow(p, it, i, disL) + '</td>' +
                '<td style="vertical-align:top;white-space:nowrap"><input type="number" min="0" step="0.001" style="width:80px" value="' + esc(it.price == null ? '' : it.price) + '" onchange="KlilPurchase.item(' + i + ',\'price\',this.value)"' + dis + '>' +
                ' <select onchange="KlilPurchase.item(' + i + ',\'ptype\',this.value)"' + dis + '><option value="unit"' + (it.ptype !== 'kg' ? ' selected' : '') + '>למוט</option><option value="kg"' + (it.ptype === 'kg' ? ' selected' : '') + '>לק״ג</option></select></td>' +
                '<td style="vertical-align:top">' + fmt(lineKg(it), 1) + (isAlug(p.supplier_id) ? '<div class="muted" style="font-size:12px">' + (supKgM(p.supplier_id, it) > 0 ? 'לחיוב: ' + fmt(supLineKg(p.supplier_id, it), 1) : '<span class="neg">חסר משקל אלום גולד</span>') + '</div>' : '') + '</td>' +
                '<td>' + (locked || d.sea ? '' : '<button class="u-btn sm del" onclick="KlilPurchase.removeItem(' + i + ')">✕</button>') + '</td></tr>';
        });
        h += '</tbody></table></div>';
        if (!locked && !d.sea) {
            h += '<div class="u-bar" style="margin-top:8px"><button class="u-btn go" onclick="KlilPurchase.openBuilder()">📋 הוסף פרופילים להזמנת הרכש</button>' +
                '<input id="klilPurAdd" list="klilPurCat" placeholder="או הוסף פרופיל אחד: מספר, מק״ט או שם" style="min-width:300px" onchange="KlilPurchase.addItem(this.value)">' +
                '<datalist id="klilPurCat">' + catalog().filter(function (x) { return !x.inactive; }).map(function (x) { return '<option value="' + esc(catLabel(x)) + '"></option>'; }).join('') + '</datalist>' +
                (catalog().length ? '' : '<span class="muted">הקטלוג עוד לא נטען בדף</span>') + '</div>';
        }
        // עלויות
        h += '<div class="grid" style="margin-top:10px">' +
            (c.priced ? field('סכום ההזמנה', '<input disabled value="' + esc(money(c.total, p.currency)) + '">')
                      : field('סכום ההזמנה (' + esc(curSign(p.currency)) + ')', curInp('p.total_amount', p.total_amount, p.currency))) +
            // הזמנה מקומית: בלי הובלה ימית, מכס והובלה יבשתית (אלא אם כבר נרשם בהן סכום)
            (p.po_type === 'local' && !num(p.freight_cost) && !num(p.customs_cost) && !num(p.other_costs) ? '' :
            field('הובלה ימית (' + esc(curSign(p.currency)) + ')', curInp('p.freight_cost', p.freight_cost, p.currency)) +
            field('מכס (₪)', curInp('p.customs_cost', p.customs_cost, 'ILS')) +
            field('הובלה יבשתית ופריקת מכולה (' + esc(curSign(p.currency)) + ')', curInp('p.other_costs', p.other_costs, p.currency))) +
            '</div>';
        var sp = splitPlan(p);
        if (!locked && !c.priced && p.items.length && num(p.total_amount) > 0) h += sp.err ? '<div class="warn">' + esc(sp.err) + '</div>' :
            '<div class="muted" style="margin:6px 0">סכום ההזמנה יתחלק בין השורות לפי משקל: ' + esc(money(sp.perKg, p.currency)) + ' לק״ג, לכל שורה שאין לה מחיר. החלוקה נרשמת כשפותחים או שומרים.</div>';
        if (p.po_type === 'local' && c.priced) {
            var vat = r2(c.total * 0.18);
            h += '<div class="po-tots">' +
                '<div class="tot-box"><span>סה״כ לפני מע״מ</span><b>' + esc(money(c.total, p.currency)) + '</b></div>' +
                '<div class="tot-box"><span>מע״מ 18%</span><b>' + esc(money(vat, p.currency)) + '</b></div>' +
                '<div class="tot-box grand"><span>סה״כ כולל מע״מ</span><b>' + esc(money(r2(c.total + vat), p.currency)) + '</b></div></div>';
        }
        h += '<div class="card" style="background:#f1f5f9"><b>' + fmt(p.items.reduce(function (t, x) { return t + num(x.qty); }, 0), 0) + ' מוטות · ' + fmt(c.kg, 1) + ' ק״ג תיאורטי</b>' +
            (c.extras ? ' · סך הכול כולל הובלות <b>' + esc(money(c.all, p.currency)) + '</b>' : '') +
            (c.landed ? ' · עלות נחתת משוערת <b>₪' + fmt(c.landed, 0) + '</b>' + (c.perKg ? ' · <b>₪' + fmt(c.perKg, 2) + ' לק״ג</b> (לפי משקל תיאורטי)' : '') : '') +
            '</div>';
        h += field('הערות', '<textarea rows="2" style="width:100%;box-sizing:border-box" onchange="KlilPurchase.set(\'p.notes\', this.value)">' + esc(p.notes || '') + '</textarea>');
        // 24.12 (יורם "אין לי אפשרות שמירה"): הכפתור נשאר גלוי בתחתית החלון בגלילה, והשם אומר שזו שמירה של טיוטה ושום דבר לא נשלח
        return h + '<div class="po-save-bar">' + busyBtns(p.id ? '💾 שמור שינויים' : '💾 שמור טיוטה', 'savePo') +
            (p.id ? '' : '<span class="muted" style="font-size:12px">שמירה בלבד. שום דבר לא נשלח לספק.</span>') + '</div>';
    }
    function recvHtml() {
        var d = st.dlg, po = poByNumber(d.no);
        if (!po) return '<div class="warn">ההזמנה לא נמצאה</div><button class="u-btn" onclick="KlilPurchase.close()">סגור</button>';
        var got = receivedPerLine(po);
        var h = '<h3>📥 קליטה: ' + esc(po.po_number) + '</h3><div class="muted" style="margin-bottom:8px">' + esc(po.supplier_name || '') + ' · ' + originLabel(po.po_type) +
            (po.customer_order_number ? ' · נשמר אוטומטית להזמנה <b>' + esc(po.customer_order_number) + '</b>' : '') + '</div>';
        if (d.mode === 'pick') {
            var cs = seaConts(po);
            h += '<div style="font-weight:bold;margin:6px 0">' + (cs.length > 1 ? 'איזה חלק הגיע?' : partOf(po, cs[0].container) ? partOf(po, cs[0].container) + ' הגיע?' : 'הקונטיינר הגיע?') + '</div>';
            cs.forEach(function (c, n) {
                h += '<div class="card" style="display:flex;align-items:center;gap:10px;justify-content:space-between;margin:6px 0"><div>' + (partOf(po, c.container) ? '<b>' + partOf(po, c.container) + '</b> · ' : '') + (c.eta ? 'מגיע <b>' + esc(dShort(c.eta)) + '</b> · ' : '') + '🚢 <span dir="ltr">' + esc(c.container || 'בלי מספר קונטיינר') + '</span>' +
                    ' · <b>' + fmt(c.bars, 0) + '</b> מוטות</div>' +
                    '<button class="u-btn go" onclick="KlilPurchase.recvCont(' + n + ')">הגיע</button></div>';
            });
            return h + '<div style="margin-top:10px;font-size:12px">' + (cs.length > 1 ? '<a href="#" onclick="KlilPurchase.recvAll();return false">כל החלקים הגיעו יחד</a> · ' : '') +
                '<a href="#" onclick="KlilPurchase.recvManual();return false">קליטה ידנית, בלי קונטיינר</a></div>' +
                '<div class="u-bar" style="margin-top:10px"><button class="u-btn" onclick="KlilPurchase.close()">סגור</button></div>';
        }
        if (d.mode === 'manual') h += '<div class="card" style="background:#fff7ed">לא מולא כלום, כי יש בהזמנה קונטיינרים בים. כתוב רק מה שהגיע בפועל. ' +
            '<a href="#" onclick="KlilPurchase.recvPick();return false" style="font-size:12px">חזרה לבחירה</a></div>';
        if (d.mode === 'all') h += '<div class="card" style="background:#eff6ff">🚢 כל החלקים: ' + seaConts(po).map(function (c) { return '<b dir="ltr">' + esc(c.container || 'בלי מספר') + '</b>'; }).join(', ') + '. הכמויות מהסימון בים, ואפשר לשנות אותן. ' +
            '<a href="#" onclick="KlilPurchase.recvPick();return false" style="font-size:12px">רק חלק אחד</a></div>';
        if (d.mode === 'cont') { var pn = partOf(po, d.container), many = seaConts(po).length > 1;
            h += '<div class="card" style="background:#eff6ff">🚢 ' + '<b>' + (pn ? 'קליטה ' + pn + ' · ' : '') + 'קונטיינר <span dir="ltr">' + esc(d.container || 'בלי מספר') + '</span></b>. הכמויות מהסימון בים, ואפשר לשנות אותן. ' +
            (many ? '<a href="#" onclick="KlilPurchase.recvPick();return false" style="font-size:12px">חלק אחר</a>' : '') + '</div>'; }
        var split = recvSplit(po, d), hasTot = num(d.totalKg) > 0;
        h += '<div class="wrap"><table><thead><tr><th>פרופיל</th><th>מק״ט ספק</th><th>צבע</th><th>הוזמן</th><th>כבר התקבל</th><th>מתקבל עכשיו</th><th>משקל בפועל</th></tr></thead><tbody>';
        (po.items || []).forEach(function (it, i) {
            var left = Math.max(0, num(it.qty) - num(got[i]));
            var tx = { itemId: it.itemId, cat: it.cat, qty: num(d.qty[i]), length: it.length };
            var theo = isAlug(po.supplier_id) && supKgM(po.supplier_id, tx) > 0 ? supLineKg(po.supplier_id, tx) : lineKg(tx);
            var skr = skuFor(po.supplier_id, it);
            h += '<tr><td><b>' + esc(it.cat || it.itemId || '') + '</b><div class="muted">' + esc(it.desc || '') + ' · ' + fmt(it.length || 6, 1) + ' מ׳</div></td>' +
                '<td>' + (skr ? '<b>' + esc(skr.supplier_code) + '</b>' : '<span class="muted">—</span>') + '</td>' +
                '<td><b>' + colorWithSup(po, it, 'גולמי') + '</b></td><td>' + fmt(it.qty, 0) + '</td><td>' + fmt(got[i] || 0, 0) + '</td>' +
                '<td>' + (left > 0 ? '<input type="number" min="0" step="1" style="width:80px" value="' + esc(d.qty[i]) + '" onchange="KlilPurchase.dlgQty(' + i + ',this.value)">' + (num(d.qty[i]) > left ? '<div class="warn" style="margin:2px 0 0">עודף ' + fmt(num(d.qty[i]) - left, 0) + '</div>' +
                    (po.customer_order_number ? '<select style="margin-top:2px" onchange="KlilPurchase.dlgOverTo(' + i + ',this.value)">' +
                        '<option value=""' + (!(d.overTo || {})[i] ? ' selected' : '') + '>העודף: לבחור</option>' +
                        '<option value="stock"' + ((d.overTo || {})[i] === 'stock' ? ' selected' : '') + '>למלאי פנוי</option>' +
                        '<option value="order"' + ((d.overTo || {})[i] === 'order' ? ' selected' : '') + '>להזמנה ' + esc(po.customer_order_number) + '</option></select>' : '') : '') : '✓') + '</td>' +
                '<td>' + (left > 0 ? (hasTot ? '<span class="muted">' + (split[i] ? fmt(split[i], 1) + ' ק״ג (מהכולל)' : '—') + '</span>' : '<input type="number" min="0" step="0.1" style="width:90px" value="' + esc(d.kg[i] || '') + '" placeholder="' + (theo ? fmt(theo, 1) : '') + '" onchange="KlilPurchase.dlgKg(' + i + ',this.value)"> ק״ג') : '') + '</td></tr>';
        });
        h += '</tbody></table></div>';
        h += '<div style="margin-top:8px"><b>משקל כולל בפועל:</b> <input type="number" min="0" step="0.1" style="width:110px" value="' + esc(d.totalKg || '') + '" placeholder="' + fmt(recvTheoTotal(po, d), 1) + '" onchange="KlilPurchase.dlgTotalKg(this.value)"> ק״ג <span class="muted">מחושב: ' + fmt(recvTheoTotal(po, d), 1) + ' ק״ג</span></div>';
        // 21.12 (יורם): הזמנה שמגיעה בכמה קונטיינרים. מספר קונטיינר לכל קליטה, ורשימה של מה הגיע בכל אחד
        if (d.mode !== 'cont' && d.mode !== 'all') h += '<div style="margin-top:8px"><b>מספר קונטיינר:</b> <input type="text" maxlength="40" style="width:160px;direction:ltr" value="' + esc(d.container || '') + '" placeholder="לא חובה" onchange="KlilPurchase.dlgContainer(this.value)"></div>';
        var byCont = {}, contOrder = [];
        (po.received_items || []).forEach(function (x) { var k = x.container || (x.at ? 'קליטה ' + dShort(x.at) : 'בלי מספר קונטיינר'); if (!byCont[k]) { byCont[k] = { q: 0, kg: 0 }; contOrder.push(k); } byCont[k].q += num(x.qty); byCont[k].kg += num(x.weight); });
        if (contOrder.length) h += '<div class="muted" style="margin-top:6px">כבר נקלט: ' + contOrder.map(function (k) { return '<b>' + esc(k) + '</b> ' + fmt(byCont[k].q, 0) + ' מוטות' + (byCont[k].kg > 0 ? ', ' + fmt(byCont[k].kg, 1) + ' ק״ג' : ''); }).join(' · ') + '</div>';
        if (num(po.received_weight) > 0 || (po.received_items || []).length) h += '<div class="muted" style="margin-top:6px">נקלט עד עכשיו: ' + fmt(po.received_weight, 1) + ' ק״ג' +
            (po.cost_per_kg_ils != null ? ' · עלות לק״ג נוכחית ₪' + fmt(po.cost_per_kg_ils, 2) : '') + '</div>';
        h += '<div class="warn">משקל בפועל: כולל (מתחלק בין השורות לפי המשקל המחושב) או בכל שורה. כשיש משקל כולל, הוא קובע. בלי משקל נקלט המשקל המחושב. לפי המשקל מחושבת העלות לק״ג.</div>';
        return h + busyBtns('✅ קלוט', 'doReceive');
    }
    function recvTheoMap(po, d) {
        var m = {};
        // 24.12 (יורם): אלום גולד מחייבים לפי שקילה בפועל. כשלא נשקל, נקלט המשקל של אלום גולד למוטות שהתקבלו (אם יש), אחרת המשקל שלנו
        (po.items || []).forEach(function (it, i) {
            if (!(num(d.qty[i]) > 0)) return;
            var x = { itemId: it.itemId, cat: it.cat, qty: num(d.qty[i]), length: it.length };
            m[i] = num(isAlug(po.supplier_id) && supKgM(po.supplier_id, x) > 0 ? supLineKg(po.supplier_id, x) : lineKg(x));
        });
        return m;
    }
    function recvTheoTotal(po, d) { var m = recvTheoMap(po, d), t = 0; Object.keys(m).forEach(function (k) { t += m[k]; }); return r2(t); }
    function recvSplit(po, d) {
        var m = recvTheoMap(po, d), keys = Object.keys(m), tot = num(d.totalKg), out = {};
        if (!(tot > 0) || !keys.length) return out;
        var theo = recvTheoTotal(po, d);
        keys.forEach(function (k) { out[k] = Math.round((theo > 0 ? tot * m[k] / theo : tot / keys.length) * 100) / 100; });
        return out;
    }
    function stateSelect(i, o, it, cur) {
        var c = lineColor(o, it);
        if (!c) return 'גולמי';
        return '<select onchange="KlilPurchase.dlgState(' + i + ', this.value)"><option value="painted"' + (cur === 'painted' ? ' selected' : '') + '>צבוע ' + esc(c) + '</option>' +
            '<option value="raw"' + (cur === 'raw' ? ' selected' : '') + '>גולמי</option></select>';
    }
    function reserveHtml() {
        var d = st.dlg, o = findOrder(d.orderNo);
        if (!o) return '<div class="warn">ההזמנה לא נמצאה</div>';
        var h = '<h3>📌 שמירת מלאי להזמנה ' + esc(o.orderNumber) + '</h3><div class="muted" style="margin-bottom:8px">' + esc(orderCustomer(o)) + ' · שומרים מלאי שכבר במחסן, כדי שלא יימכר להזמנה אחרת</div>';
        if (!st.availLoaded) h += '<div class="muted">טוען מלאי…</div>';
        h += '<div class="wrap"><table><thead><tr><th>פרופיל</th><th>אורך</th><th>ממלאי</th><th>בהזמנה</th><th>כבר שמור להזמנה</th><th>פנוי במחסן</th><th>לשמור עכשיו</th></tr></thead><tbody>';
        (o.items || []).forEach(function (it, i) {
            var stt = d.state[i], c = stt === 'raw' ? '' : lineColor(o, it), len = num(it.length) || 6;
            var a = availRow(it.itemId, len, stt, c);
            var free = a ? num(a.available) : 0, mine = ownReserved(o.orderNumber, it.itemId, len, stt, c);
            h += '<tr><td><b>' + esc(it.cat || it.itemId) + '</b><div class="muted">' + esc(it.desc || '') + '</div></td><td>' + fmt(len, 1) + ' מ׳</td>' +
                '<td>' + stateSelect(i, o, it, stt) + '</td><td>' + fmt(it.qty, 0) + '</td><td>' + fmt(mine, 0) + '</td>' +
                '<td class="' + (free > 0 ? 'free' : 'neg') + '">' + fmt(free, 0) + '</td>' +
                '<td><input type="number" min="0" max="' + Math.max(0, free) + '" step="1" style="width:80px" value="' + esc(d.qty[i] || 0) + '" onchange="KlilPurchase.dlgQty(' + i + ',this.value)"></td></tr>';
        });
        h += '</tbody></table></div>';
        return h + busyBtns('✅ שמור מלאי', 'doReserve');
    }
    function shipHtml() {
        var d = st.dlg, o = findOrder(d.orderNo);
        if (!o) return '<div class="warn">ההזמנה לא נמצאה</div>';
        var shipped = shippedPerLine(o.orderNumber), tu = 0, doneLines = 0;
        var h = '<h3>🚚 יציאה ללקוח: ' + esc(o.orderNumber) + '</h3><div class="muted" style="margin-bottom:8px">' + esc(orderCustomer(o)) +
            ' · אפשר להוציא רק חלק. המלאי יורד עכשיו, והשמירות של ההזמנה מנוצלות קודם.</div>';
        if (!st.availLoaded) h += '<div class="muted">טוען מלאי…</div>';
        h += '<div class="wrap"><table><thead><tr><th>פרופיל</th><th>אורך</th><th>ממלאי</th><th>בהזמנה</th><th>כבר יצא</th><th>זמין להזמנה</th><th>יוצא עכשיו</th><th>משקל (לא חובה)</th></tr></thead><tbody>';
        (o.items || []).forEach(function (it, i) {
            var stt = d.state[i], c = stt === 'raw' ? '' : lineColor(o, it), len = num(it.length) || 6;
            var a = availRow(it.itemId, len, stt, c);
            var can = (a ? num(a.available) : 0) + ownReserved(o.orderNumber, it.itemId, len, stt, c);
            var left = Math.max(0, num(it.qty) - num(shipped[i])), q = num(d.qty[i]);
            if (left <= 0) { doneLines++; return; }
            tu += q;
            var theo = num(it.qty) ? num(it.weight) * q / num(it.qty) : 0;
            h += '<tr><td><b>' + esc(it.cat || it.itemId) + '</b><div class="muted">' + esc(it.desc || '') + '</div></td><td>' + fmt(len, 1) + ' מ׳</td>' +
                '<td>' + stateSelect(i, o, it, stt) + '</td><td>' + fmt(it.qty, 0) + '</td><td>' + fmt(shipped[i] || 0, 0) + '</td>' +
                '<td class="' + (can >= q ? 'free' : 'neg') + '">' + fmt(can, 0) + '</td>' +
                '<td>' + (left > 0 ? '<input type="number" min="0" max="' + left + '" step="1" style="width:80px" value="' + esc(q) + '" onchange="KlilPurchase.dlgQty(' + i + ',this.value)">' : '✓') + '</td>' +
                '<td>' + (left > 0 ? '<input type="number" min="0" step="0.1" style="width:90px" value="' + esc(d.kg[i] || '') + '" placeholder="' + (theo ? fmt(theo, 1) : '') + '" onchange="KlilPurchase.dlgKg(' + i + ',this.value)"> ק״ג' : '') + '</td></tr>';
        });
        h += '</tbody></table></div>';
        if (doneLines) h += '<div class="muted" style="margin-top:6px">' + doneLines + ' שורות כבר יצאו במלואן ולא מוצגות.</div>';
        var short = (o.items || []).some(function (it, i) {
            if (num(it.qty) - num(shipped[i]) <= 0) return false;
            var stt = d.state[i], c = stt === 'raw' ? '' : lineColor(o, it), len = num(it.length) || 6, a = availRow(it.itemId, len, stt, c);
            return num(d.qty[i]) > (a ? num(a.available) : 0) + ownReserved(o.orderNumber, it.itemId, len, stt, c);
        });
        if (short) h += '<div class="warn">בחלק מהשורות אין מספיק מלאי. השרת לא ירשום יציאה שאין לה מלאי.</div>';
        h += '<div class="muted" style="margin-top:6px"><b>' + fmt(tu, 0) + '</b> מוטות · רישום פנימי, לא תעודת משלוח רשמית</div>';
        return h + busyBtns('✅ רשום יציאה', 'doShip', 'org');
    }

    // ---------- API ----------
    // ספק ברירת מחדל לכל סוג, כשמחליפים סוג בהזמנת רכש. מספר ספק, או null = הספק הפעיל הראשון מאותו סוג
    var DEFAULT_SUPPLIER = { abroad: 2, local: 9 }; // ריינה, תדיראן
    function defaultSupplier(origin) {
        var act = st.suppliers.filter(function (x) { return x.active !== false && x.origin === origin; });
        var want = DEFAULT_SUPPLIER[origin];
        return act.filter(function (x) { return Number(x.id) === Number(want); })[0] || act.sort(function (a, b) { return a.id - b.id; })[0] || null;
    }
    function setPath(path, v) {
        var d = st.dlg; if (!d) return;
        var parts = path.split('.'), obj = d[parts[0]];
        if (!obj) return;
        obj[parts[1]] = v;
        if (d.kind === 'po' && parts[1] === 'exchange_rate') d.rateTouched = true; // הקליד ביד: לא ממלאים יותר אוטומטית
        // תאריך: בלוח השנה כל שינוי של יום/חודש/שנה שולח שינוי. ציור מחדש סגר את לוח השנה ועצר את ההקלדה באמצע, לכן רק מעדכנים את הסימון
        if (d.kind === 'po' && parts[1] === 'expected_date') {
            d.expAuto = false;
            try { document.querySelectorAll('#klilPurDlg input[type="date"]').forEach(function (i) { var l = i.closest('label'), r = l && l.querySelector('.req-star'); if (l) l.classList.toggle('req-miss-lbl', !v); if (r) r.classList.toggle('req-miss', !v); }); } catch (e) {}
            return;
        }
        if (d.kind === 'po' && parts[1] === 'supplier_id') {
            if (d.sea) { obj[parts[1]] = (poByNumber(d.p.po_number) || {}).supplier_id; renderDlg(); return; }
            var s = supplierById(v);
            if (s && !d.locked) { d.p.po_type = s.origin; d.p.currency = s.origin === 'local' ? 'ILS' : 'USD'; }
            if (s && !d.p.id && !d.locked) {
                if (s.origin === 'abroad' && (!d.p.expected_date || d.expAuto)) { d.p.expected_date = addMonthsIso(d.p.order_date, ABROAD_MONTHS); d.expAuto = true; }
                else if (s.origin !== 'abroad' && d.expAuto) { d.p.expected_date = ''; d.expAuto = false; }
            }
        }
        if (d.kind === 'po' && parts[1] === 'po_type') {
            if (d.locked) return;
            if (d.sea) { obj[parts[1]] = (poByNumber(d.p.po_number) || {}).po_type; renderDlg(); return; }
            var cur = supplierById(d.p.supplier_id);
            if (!cur || cur.origin !== v) { var ds = defaultSupplier(v); d.p.supplier_id = ds ? ds.id : ''; }
            d.p.currency = v === 'local' ? 'ILS' : 'USD';
        }
        if (d.kind === 'po' && parts[1] === 'purpose' && v !== 'order') d.p.customer_order_number = '';
        if (d.kind === 'po' && parts[1] === 'customer_order_number') {
            var o = findOrder(v);
            if (o) {
                d.p.customer_order_number = o.orderNumber;
                var old = (d.p.items || []).filter(function (x) { return x.itemId; });
                var isDraft = !d.p.id || (d.p.status || 'טיוטה') === 'טיוטה';
                if (isDraft && !d.locked && (!old.length || window.confirm('השורות האלה יימחקו מהזמנת הרכש: ' + old.map(function (x) { return x.cat || x.itemId; }).join(', ') + '.\nבמקומן ייכנסו השורות של הזמנה ' + o.orderNumber + '. להמשיך?'))) d.p.items = orderLines(o);
            }
        }
        renderSoon();
    }
    // ---------- 24.12 (יורם: "כשהוא שולח לי את ה-PI לאישור, אני צריך לדעת לקלוט את זה במערכת כדי שהיא תעשה את ההשוואה מול ההזמנה... ורק אז אנחנו מאשרים") ----------
    // קריאת PI של ספק (אקסל), השוואה שורה מול שורה להזמנת הרכש, ותאריך אספקה מהספק. האישור נשמר בשרת (klil_po_pi_approve)
    // 24.12 (יורם: "אנחנו יודעים שזמן האספקה בינינו הוא 3 חודשים"): זמן אספקה מספק בחו"ל
    var ABROAD_MONTHS = 3;
    var PI_RETURN_LOG = true; // 24.12 (יורם "כן"): רישום "הוחזר לתיקון" בהזמנה, אחרי שהוא מאשר שהמייל נשלח
    function addMonthsIso(base, n) { var d = base ? new Date(String(base).slice(0, 10) + 'T12:00:00') : new Date(); if (isNaN(d)) d = new Date(); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10); }
    var PI_SUP = { 1: 'wacang', 2: 'reine' }; // וואצ'אנג, ריינה. ויקי (11) כשתגיע דוגמה
    var PI_TERMS = { wacang: { lead: 35, leadText: '4 עד 5 שבועות אחרי מקדמה של 30% ואישור ה-PI', qtyTol: 10 }, reine: { lead: 20, leadText: '20 יום אחרי מקדמה ואישור דוגמאות (ועוד 15 יום בתבנית חדשה)', qtyTol: 5 } };
    var PI_NORM = function (s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase(); };
    var PI_NUM = function (s) { var v = Number(String(s == null ? '' : s).replace(/[, ]/g, '')); return isFinite(v) && String(s).trim() !== '' ? v : null; };
    var PI_PARSERS = {
        wacang: { find: function (h) { return h.some(function (c) { return /custome'?s no/.test(PI_NORM(c)); }); },
            cols: { code: /custome'?s no/, kgm: /weight.*kg ?\/ ?m/, len: /^length/, finish: /surface/, qty: /quantity/, kg: /^weight +\(kg\)|^weight \(kg\)$/, price: /unit price/, amount: /^amount/ }, lenDiv: 1000 },
        reine: { find: function (h) { return h.some(function (c) { return /factory code/.test(PI_NORM(c)); }) && h.some(function (c) { return /^item no/.test(PI_NORM(c)); }); },
            cols: { item: /^item no/, code: /factory code/, finish: /^color/, kgm: /^kg ?\/ ?m/, len: /^length/, qty: /order pcs/, kg: /ord+er \(kgs?\)/, price: /usd ?\/ ?kg/, amount: /total amount/ }, lenDiv: 1 }
    };
    function piParse(rows, key) {
        var P = PI_PARSERS[key]; if (!P) return { ok: false, reason: 'עדיין אין קורא ל-PI של הספק הזה' };
        var hi = -1; for (var x = 0; x < rows.length; x++) if (P.find(rows[x] || [])) { hi = x; break; }
        if (hi < 0) return { ok: false, reason: 'לא נמצאה בקובץ שורת הכותרות של הספק' };
        var head = rows[hi].map(PI_NORM), idx = {}, piNo = '', piDate = '';
        rows.slice(0, hi).forEach(function (r) { var t = (r || []).join(' ');
            var m1 = t.match(/PI\s*NO\.?\s*[:：]?\s*([A-Z0-9][A-Z0-9\/\-]{3,})/i) || t.match(/INVOICE\s*NO\.?\s*[:：]?\s*([A-Z0-9][A-Z0-9 .\/\-]{1,20}\d)/i); if (m1 && !piNo) piNo = m1[1].trim();
            var m2 = t.match(/DATE\s*[:：]?\s*(\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2})/i); if (m2 && !piDate) piDate = m2[1]; });
        Object.keys(P.cols).forEach(function (k) { idx[k] = head.findIndex(function (h) { return P.cols[k].test(h); }); });
        var miss = Object.keys(idx).filter(function (k) { return idx[k] < 0; });
        if (miss.length) return { ok: false, reason: 'חסרות בקובץ עמודות: ' + miss.join(', ') };
        var lines = [], total = null;
        for (var i = hi + 1; i < rows.length; i++) {
            var r = rows[i] || [];
            if (/total/.test(PI_NORM(r.join(' ')).slice(0, 25))) { total = { qty: PI_NUM(r[idx.qty]), kg: PI_NUM(r[idx.kg]), amount: PI_NUM(r[idx.amount]) }; break; }
            var code = String(r[idx.code] == null ? '' : r[idx.code]).trim(); if (!code) continue;
            var item = idx.item != null && idx.item >= 0 ? String(r[idx.item] == null ? '' : r[idx.item]).trim() : '';
            var len = PI_NUM(r[idx.len]);
            lines.push({ code: normCode(code), length: len != null ? r3(len / P.lenDiv) : null, finish: String(r[idx.finish] == null ? '' : r[idx.finish]).trim(),
                qty: PI_NUM(r[idx.qty]), kgm: PI_NUM(r[idx.kgm]), kg: PI_NUM(r[idx.kg]), price: PI_NUM(r[idx.price]), amount: PI_NUM(r[idx.amount]),
                item: item, loose: !!item && normCode(item) !== normCode(code), src: i });
        }
        return { ok: true, lines: lines, total: total, piNo: piNo, piDate: piDate, idx: idx, hi: hi, lenDiv: P.lenDiv };
    }
    function loadXlsxLib() {
        if (window.XLSX) return Promise.resolve(window.XLSX);
        return new Promise(function (res, rej) {
            var sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
            sc.onload = function () { window.XLSX ? res(window.XLSX) : rej(new Error('ספריית אקסל לא נטענה')); };
            sc.onerror = function () { rej(new Error('ספריית אקסל לא נטענה')); }; document.head.appendChild(sc);
        });
    }
    function piRowsFromFile(file) {
        var name = String(file.name || '').toLowerCase();
        if (/\.(xlsx|xls)$/.test(name)) return loadXlsxLib().then(function (X) { return file.arrayBuffer().then(function (buf) {
            var wb = X.read(buf, { type: 'array' }), out = [];
            wb.SheetNames.forEach(function (n) { out = out.concat(X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' })); });
            return out; }); });
        if (/\.(csv|txt|tsv)$/.test(name)) return file.text().then(function (t) { return t.split(/\r?\n/).map(function (l) { return l.split(/\t/).length > 1 ? l.split('\t') : l.split(','); }); });
        if (/\.pdf$/.test(name)) return Promise.reject(new Error('קובץ PDF עוד לא נקרא אוטומטית. אפשר לבקש מהספק את ה-PI באקסל.'));
        return Promise.reject(new Error('סוג קובץ לא מוכר. צריך אקסל (xlsx או xls).'));
    }
    function piCompare(po, pi) {
        var rows = [], used = {};
        var poLines = (po.items || []).map(function (it, j) { var sk = skuFor(po.supplier_id, it); return { j: j, it: it, code: sk ? normCode(sk.supplier_code) : '', len: num(it.length) || 6 }; });
        pi.lines.forEach(function (l) {
            var m = poLines.filter(function (p) { return !used[p.j] && p.code && p.code === l.code && Math.abs(p.len - (l.length || 0)) < 0.001; })[0];
            if (m) used[m.j] = true;
            var it = m ? m.it : null, issues = [], warn = [];
            if (!m) issues.push('לא בהזמנה');
            if (l.loose) warn.push('בקובץ כתוב ' + l.item);
            var pr = it ? linePrice(it) : null;
            if (it && num(it.qty) !== num(l.qty)) issues.push('כמות');
            if (it && pr && pr.kg && l.price != null && Math.abs(pr.v - l.price) > 0.0005) issues.push('מחיר');
            if (it && pr && !pr.kg) warn.push('מחיר בהזמנה למוט, ב-PI לק״ג');
            var c = it ? catById(it.itemId) : null, ourKgm = c && c.weight ? r3(c.weight / 6) : null;
            if (ourKgm && l.kgm && Math.abs(ourKgm - l.kgm) / ourKgm > 0.01) warn.push('משקל למטר');
            var piRaw = /^(mf|mill ?finish)$/i.test(l.finish), ourRaw = it ? isRawColor(it.color) : null;
            if (it && ourRaw !== null) {
                if (ourRaw !== piRaw && !/passivation/i.test(l.finish)) issues.push('גימור');
                else if (!ourRaw) { var sc = supColorFor(po, it); if (sc && PI_NORM(l.finish).indexOf(PI_NORM(sc)) < 0) issues.push('קוד צבע'); else if (!sc) warn.push('אין קוד צבע של הספק באסקור'); }
            }
            rows.push({ l: l, it: it, ourKgm: ourKgm, pr: pr, issues: issues, warn: warn });
        });
        poLines.forEach(function (p) { if (!used[p.j]) rows.push({ l: null, it: p.it, code: p.code || itemOurCode(p.it), issues: ['חסר ב-PI'], warn: [] }); });
        return rows;
    }
    // 24.12 (יורם: "במקרה כזה אנחנו מודיעים שהם טעו"): מייל באנגלית לספק עם ההבדלים, לבקשת PI מתוקן
    function piDiffLines(po, rows) {
        var cur = po.currency || 'USD', out = [];
        rows.forEach(function (r) {
            var l = r.l || {}, it = r.it, code = l.code || r.code || '', len = fmt(l.length != null ? l.length : (it && it.length) || 6, 1) + ' m', parts = [];
            if (r.issues.indexOf('חסר ב-PI') >= 0) parts.push('ordered ' + fmt(it.qty, 0) + ' bars, missing in your PI');
            if (r.issues.indexOf('לא בהזמנה') >= 0) parts.push('in your PI (' + fmt(l.qty, 0) + ' bars) but not in our order');
            if (r.issues.indexOf('כמות') >= 0) parts.push('quantity: ordered ' + fmt(it.qty, 0) + ', your PI ' + fmt(l.qty, 0));
            if (r.issues.indexOf('מחיר') >= 0 && r.pr) parts.push('price: ordered ' + cur + ' ' + fmt(r.pr.v, 3) + '/kg, your PI ' + fmt(l.price, 3));
            if (r.issues.indexOf('גימור') >= 0 || r.issues.indexOf('קוד צבע') >= 0) parts.push('finish: ordered ' + colorEn(po, it) + ', your PI ' + (l.finish || '-'));
            if (l.loose && l.item) parts.push('item no. written as ' + l.item + ', we read it as ' + code);
            if (parts.length) out.push(code + ' ' + len + ': ' + parts.join('; '));
        });
        return out;
    }
    // 25.12 (יורם: "צריך להחזיר לו באותו פורמט שהוא החזיר. ועם השינויים באנגלית"): עותק של קובץ ה-PI של הספק, באותו מבנה,
    // עם התאים השגויים מסומנים באדום, הערה באנגלית בכל תא, ועמודת תיקונים מימין. שורות שחסרות ב-PI נוספות מתחת לכל מה שיש בגיליון.
    // הערכים של הספק לא משתנים. אין בקובץ לקוח או הזמנת לקוח: רק מק"ט הספק, אורך, צבע, כמות ומחיר מההזמנה שלנו
    function loadExcelJs() {
        if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
        return new Promise(function (res, rej) {
            var sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
            sc.onload = function () { window.ExcelJS ? res(window.ExcelJS) : rej(new Error('ספריית אקסל לא נטענה')); };
            sc.onerror = function () { rej(new Error('ספריית אקסל לא נטענה')); }; document.head.appendChild(sc);
        });
    }
    function xCellText(c) {
        var v = c && c.value; if (v == null) return '';
        if (v instanceof Date) return v.toISOString().slice(0, 10);
        if (typeof v === 'object') { if (v.richText) return v.richText.map(function (t) { return t.text; }).join(''); if (v.result != null) return v.result instanceof Date ? v.result.toISOString().slice(0, 10) : v.result; if (v.text != null) return v.text; return ''; }
        return v;
    }
    async function piMarkedFile(po, file, key) {
        var X = await loadExcelJs(), name = String(file.name || 'PI'), isX = /\.xlsx$/i.test(name), wb = new X.Workbook(), rows = [], map = [];
        if (isX) {
            await wb.xlsx.load(await file.arrayBuffer());
            wb.worksheets.forEach(function (ws) { for (var r = 1; r <= ws.rowCount; r++) { var row = ws.getRow(r), vals = []; for (var c = 1; c <= ws.columnCount; c++) vals.push(xCellText(row.getCell(c))); rows.push(vals); map.push({ ws: ws, r: r }); } });
        } else { // xls / csv: אי אפשר לשמור את העיצוב. עותק עם אותן עמודות וערכים, בלי עיצוב
            var src = await piRowsFromFile(file), ws0 = wb.addWorksheet('PI');
            src.forEach(function (vals, k) { ws0.addRow(vals); rows.push(vals); map.push({ ws: ws0, r: k + 1 }); });
        }
        var pi = piParse(rows, key); if (!pi.ok) throw new Error(pi.reason);
        var cmp = piCompare(po, pi), I = pi.idx, red = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFC7CE' } }, notes = 0, unmapped = [];
        var head = map[pi.hi], hws = head.ws, cc = hws.columnCount + 1;
        var mark = function (ws, r, c, note) { if (c == null || c < 0) return false; var cell = ws.getRow(r).getCell(c + 1); cell.fill = red; cell.font = Object.assign({}, cell.font || {}, { bold: true, color: { argb: 'FFC00000' } }); if (note) { cell.note = note; notes++; } return true; };
        var colFor = { 'כמות': I.qty, 'מחיר': I.price, 'גימור': I.finish, 'קוד צבע': I.finish };
        var hc = hws.getRow(head.r).getCell(cc); hc.value = 'KLIL CORRECTIONS (our PO ' + po.po_number + ')'; hc.font = { bold: true, color: { argb: 'FFC00000' } }; hc.fill = red;
        hws.getColumn(cc).width = Math.max(hws.getColumn(cc).width || 0, 60);
        cmp.forEach(function (x) {
            if (!x.issues.length || !x.l) return;
            var m = map[x.l.src], text = piDiffLines(po, [x])[0] || ''; if (!m) { unmapped.push(text); return; }
            x.issues.forEach(function (is) {
                if (is === 'לא בהזמנה') { [I.code, I.qty, I.len, I.finish, I.price].forEach(function (c, k) { mark(m.ws, m.r, c, k === 0 ? 'Not in our order ' + po.po_number + '. Please remove.' : ''); }); return; }
                if (/^לא נקרא/.test(is)) { if (/כמות/.test(is)) mark(m.ws, m.r, I.qty, 'Missing'); if (/מחיר/.test(is)) mark(m.ws, m.r, I.price, 'Missing'); if (/אורך/.test(is)) mark(m.ws, m.r, I.len, 'Missing'); return; }
                var c = colFor[is], it = x.it, note = '';
                if (is === 'כמות') note = 'Ordered: ' + fmt(it.qty, 0) + ' pcs';
                if (is === 'מחיר' && x.pr) note = 'Ordered: ' + (po.currency || 'USD') + ' ' + fmt(x.pr.v, 3) + '/kg';
                if (is === 'גימור' || is === 'קוד צבע') note = 'Ordered: ' + colorEn(po, it);
                if (!mark(m.ws, m.r, c, note)) unmapped.push(text);
            });
            var tc = m.ws.getRow(m.r).getCell(m.ws === hws ? cc : m.ws.columnCount + 1); tc.value = text; tc.font = { color: { argb: 'FFC00000' } };
        });
        var miss = cmp.filter(function (x) { return !x.l; });
        if (miss.length) {
            var r0 = hws.rowCount + 2, t = hws.getRow(r0).getCell(1); t.value = 'MISSING FROM YOUR PI - PLEASE ADD (our PO ' + po.po_number + '):'; t.font = { bold: true, color: { argb: 'FFC00000' } };
            miss.forEach(function (x, k) {
                var it = x.it, row = hws.getRow(r0 + 1 + k), sk = skuFor(po.supplier_id, it), pr = linePrice(it), put = function (c, v) { if (c != null && c >= 0) { var cell = row.getCell(c + 1); cell.value = v; cell.fill = red; } };
                put(I.code, sk ? sk.supplier_code : (it.cat || ''));
                put(I.len, r3((num(it.length) || 6) * (pi.lenDiv || 1)));
                put(I.finish, isRawColor(it.color) ? 'MF' : (supColorFor(po, it) || colorEn(po, it)));
                put(I.qty, num(it.qty));
                if (pr && pr.kg) put(I.price, pr.v);
                var tc2 = row.getCell(cc); tc2.value = piDiffLines(po, [x])[0] || ''; tc2.font = { color: { argb: 'FFC00000' } };
            });
        }
        var out = await wb.xlsx.writeBuffer();
        return { blob: new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name: name.replace(/\.[^.]+$/, '') + ' - KLIL corrections.xlsx', layoutKept: isX, notes: notes, unmapped: unmapped, missing: miss.length };
    }
    function piReturnMail(po, pi, diffs, withFile) {
        return { subject: 'Corrections to your PI' + (pi.piNo ? ' ' + pi.piNo : '') + ' - our PO ' + po.po_number,
            body: 'Hello,\n\nThank you for your PI' + (pi.piNo ? ' ' + pi.piNo : '') + (pi.piDate ? ' dated ' + pi.piDate : '') + ' for our purchase order ' + po.po_number + '.\n' +
                'We found the following differences from our order:\n\n' + diffs.map(function (x) { return '- ' + x; }).join('\n') +
                (withFile ? '\n\nThe attached copy of your PI shows each correction in red, with a note in the cell and a corrections column on the right.' : '') +
                '\n\nPlease send a corrected PI according to our order, including the delivery date.\n\nThank you,\n' + KLIL_EN.name };
    }
    function piHtml() {
        var d = st.dlg, po = poByNumber(d.no), b = st.busy ? ' disabled' : '';
        // 25.12 (יורם: "למה הוא החזיר אותי לאותו חלון של החזר לתיקון? הוא צריך להיסגר"): אחרי שהמייל נפתח, החלון מתכווץ לשאלה אחת
        if (d.retOpened && !d.retBack) return '<h3>↩️ החזרה לתיקון · ' + esc(d.no) + '</h3>' +
            (d.retOk ? '<div style="color:#15803d;font-weight:bold;margin-bottom:6px">' + esc(d.retOk) + '</div>' : '') + (d.retErr ? '<div class="warn">' + esc(d.retErr) + '</div>' : '') +
            (d.retUrl ? '<div style="margin:6px 0"><a class="u-btn go" href="' + esc(d.retUrl) + '" target="_blank" rel="noopener" onclick="KlilPurchase.piSet(\'retUrl\', \'\'); KlilPurchase.piSet(\'retErr\', \'\')">📧 פתח את המייל ב-Gmail</a></div>' : '') +
            '<div style="margin:8px 0">' + (d.retUrl ? 'אחרי שהמייל נפתח ונשלח' : 'המייל לתיקון נפתח ב-Gmail') + ' אל <b dir="ltr">' + esc(d.retTo || '') + '</b>.' + (d.retOk ? ' גרור את הקובץ למייל ולחץ שלח.' : '') + ' שלחת אותו?</div>' +
            '<div class="u-bar"><button class="u-btn go" onclick="KlilPurchase.piReturned()"' + b + '>✅ המייל נשלח</button><button class="u-btn" onclick="KlilPurchase.piSet(\'retBack\', true)"' + b + '>לא נשלח, חזרה לחלון</button></div>';
        var h = '<h3>🧾 קלוט PI מהספק · ' + esc(d.no) + (po ? ' · ' + esc(po.supplier_name || '') : '') + '</h3>';
        if (!po) return h + '<div class="warn">ההזמנה לא נמצאה.</div>';
        h += '<div class="muted" style="margin-bottom:6px">כאן טוענים את ה-PI שהספק שלח אלינו, כדי להשוות אותו להזמנה. את ה-PI החתום שולחים אחרי האישור, מהכפתור "📧 שלח PI חתום".</div>';
        if (d.saved && d.pi) h += '<div style="color:#15803d;font-weight:bold;margin-bottom:6px">ה-PI שמור בהזמנה' + (d.file ? ' (' + esc(d.file) + ')' : '') + '. אפשר לסגור ולהמשיך אחר כך.</div>';
        var key = PI_SUP[po.supplier_id], terms = PI_TERMS[key] || {};
        if (!key) return h + '<div class="warn">עדיין אין קורא ל-PI של הספק הזה.</div><div class="u-bar" style="margin-top:10px"><button class="u-btn" onclick="KlilPurchase.close()">סגור</button></div>';
        if (d.moved) h += '<div style="color:#15803d;font-weight:bold;margin-bottom:6px">ההזמנה עברה ל"הזמנה נשלחה" לפי ה-PI.</div>';
        // 26.12 (יורם: "למה יש לי פה אפשרות לבחור קובץ?"): אחרי שה-PI נקלט, במקום בחירת הקובץ נשאר קישור קטן "החלף קובץ"
        if (d.pi && !d.pick && !d.loading) h += '<div style="margin-bottom:6px">קובץ ה-PI: <span dir="ltr">' + esc(d.file || '') + '</span> · <a href="#" onclick="KlilPurchase.piSet(\'pick\', true);return false" style="font-size:12px">החלף קובץ</a></div>';
        else h += '<div class="u-bar" style="margin-bottom:6px"><label>קובץ ה-PI (אקסל): <input type="file" accept=".xlsx,.xls,.csv,.txt" onclick="this.value=\'\'" onchange="KlilPurchase.piFile(this)"' + b + '></label>' + (d.file && !d.pi ? ' <span class="muted">' + esc(d.file) + '</span>' : '') +
            (d.pi && d.pick ? ' <a href="#" onclick="KlilPurchase.piSet(\'pick\', false);return false" style="font-size:12px">השאר את הקובץ הנוכחי</a>' : '') + '</div>';
        if (d.loading) return h + '<div class="muted">קורא את הקובץ…</div>';
        if (d.err) h += '<div class="warn">' + esc(d.err) + '</div>';
        if (d.pi) {
            var rows = piCompare(po, d.pi), bad = rows.filter(function (r) { return r.issues.length; }).length;
            h += '<div class="wrap"><table><thead><tr><th>מק״ט ספק</th><th>אורך</th><th>כמות: הזמנה / PI</th><th>מחיר לק״ג: הזמנה / PI</th><th>ק״ג למטר: אסקור / PI</th><th>גימור: הזמנה / PI</th><th>בדיקה</th></tr></thead><tbody>' +
                rows.map(function (r) {
                    var l = r.l || {}, it = r.it, red = r.issues.length, st2 = red ? ' style="background:#fef2f2"' : r.warn.length ? ' style="background:#fffbeb"' : '';
                    var mark = function (k) { return r.issues.indexOf(k) >= 0 ? ' style="color:#b91c1c;font-weight:bold"' : ''; };
                    return '<tr' + st2 + '><td>' + esc(l.code || r.code || '') + '</td><td class="num">' + fmt(l.length != null ? l.length : (it && it.length) || 6, 1) + '</td>' +
                        '<td class="num"' + mark('כמות') + '>' + (it ? fmt(it.qty, 0) : '—') + ' / ' + (r.l ? fmt(l.qty, 0) : '—') + '</td>' +
                        '<td class="num"' + mark('מחיר') + '>' + (r.pr ? fmt(r.pr.v, 3) + (r.pr.kg ? '' : ' למוט') : '—') + ' / ' + (l.price != null ? fmt(l.price, 3) : '—') + '</td>' +
                        '<td class="num">' + (r.ourKgm ? fmt(r.ourKgm, 3) : '—') + ' / ' + (l.kgm != null ? fmt(l.kgm, 3) : '—') + '</td>' +
                        '<td' + mark('גימור') + mark('קוד צבע') + '>' + (it ? esc(it.color || 'ללא ציפוי') + (supColorFor(po, it) ? ' (' + esc(supColorFor(po, it)) + ')' : '') : '—') + ' / ' + esc(l.finish || '—') + '</td>' +
                        '<td>' + (red ? '<b style="color:#b91c1c">' + esc(r.issues.join(', ')) + '</b>' : '✓') + (r.warn.length ? '<div class="muted" style="font-size:12px">' + esc(r.warn.join(' · ')) + '</div>' : '') + '</td></tr>';
                }).join('') + '</tbody></table></div>';
            var t = d.pi.total || {};
            h += '<div class="muted" style="margin-top:6px">סה״כ ב-PI: ' + fmt(t.qty, 0) + ' מוטות · ' + fmt(t.kg, 1) + ' ק״ג · ' + money(t.amount, po.currency) + (po.total_amount != null ? ' · בהזמנה: ' + money(po.total_amount, po.currency) : '') +
                (terms.qtyTol ? ' · הספק מתיר סטייה של ' + terms.qtyTol + '% בכמות' : '') + '</div>';
            h += bad ? '<div class="warn" style="margin-top:6px">' + bad + ' שורות לא תואמות (באדום).</div>' : '<div style="margin-top:6px;color:#15803d;font-weight:bold">כל השורות תואמות.</div>';
            // תאריך אספקה מהספק: חובה לאישור, נשמר בנפרד מהתאריך שביקשנו
            h += '<div class="u-bar" style="margin-top:10px;flex-wrap:wrap"><label><b>תאריך הגעה</b> <span class="req-star">* חובה</span> <input type="date" value="' + esc(d.supDate || '') + '" onchange="KlilPurchase.piSet(\'supDate\', this.value); KlilPurchase.piSet(\'supSrc\', \'supplier\')"></label>' +
                (d.supSrc === 'ours' ? '<span style="font-size:12px;color:#b45309">לפי ' + ABROAD_MONTHS + ' חודשים, לא מהספק</span>' : '<span class="muted" style="font-size:12px">מהספק</span>') +
                '<label>תאריך מקדמה <input type="date" value="' + esc(d.depDate || '') + '" onchange="KlilPurchase.piSet(\'depDate\', this.value)"></label>' +
                '<label>זמן ייצור (ימים) <input type="number" min="0" step="1" style="width:70px" value="' + esc(d.lead) + '" onchange="KlilPurchase.piSet(\'lead\', this.value)"></label>' +
                '<button class="u-btn" onclick="KlilPurchase.piCalc()"' + (d.depDate ? '' : ' disabled') + '>חשב מהמקדמה</button>' +
                (d.readyDate ? '<span>מוכן אצל הספק: <b>' + esc(dShort(d.readyDate)) + '</b> <span class="muted">(לא תאריך הגעה)</span></span>' : '') +
                '<span class="muted">' + (terms.leadText ? 'לפי ה-PI של הספק: ' + esc(terms.leadText) : '') + (po.expected_date ? ' · צפוי בהזמנה היום: ' + esc(dShort(po.expected_date)) : '') + '</span></div>';
            if (bad) h += '<label style="display:block;margin-top:6px"><input type="checkbox"' + (d.okDiff ? ' checked' : '') + ' onchange="KlilPurchase.piSet(\'okDiff\', this.checked)"> אני מאשר את ה-PI למרות השורות שלא תואמות</label>';
            var can = !!d.supDate && (!bad || d.okDiff);
            if (bad) {
                var sup = supplierById(po.supplier_id) || {}, supMail = String(sup.email || '').trim(), diffs = piDiffLines(po, rows);
                if (d.retTo == null) d.retTo = supMail;
                var to = String(d.retTo || '').trim(), withFile = !!(d.fileObj && /\.(xlsx|xls|csv|txt)$/i.test(d.fileObj.name || '')), mm = piReturnMail(po, d.pi, diffs, withFile);
                h += '<div style="margin-top:10px;border:2px solid #b91c1c;border-radius:8px;padding:8px"><b>ה-PI לא תואם להזמנה.</b> ' +
                    '<div style="margin:6px 0"><label>לאן לשלוח: <input type="email" dir="ltr" value="' + esc(to) + '" oninput="KlilPurchase.piSet(\'retTo\', this.value, true)" style="min-width:240px"></label>' +
                    (to && !sameMail(to, supMail) ? ' <span style="color:#b45309;font-weight:bold">כתובת אחרת מכרטיס הספק.</span>' : '') + '</div>' + (validMail(to) ? mailFromLine() : '') +
                    (validMail(to) ? '<button class="u-btn go" onclick="KlilPurchase.piRetMail()"' + b + (d.retMaking ? ' disabled' : '') + '>' + (d.retMaking ? '⏳ מכין קובץ…' : (withFile ? '↩️ החזר לתיקון: הורד PI מסומן ופתח מייל' : '↩️ החזר לתיקון (מייל ב-Gmail)')) + '</button>' +
                        '<div class="muted" style="margin-top:4px">המייל באנגלית, עם ' + diffs.length + ' הבדלים' + (withFile ? ', וקובץ ה-PI של הספק עם התיקונים מסומנים באדום לגרירה למייל' : '') + '. ההזמנה נשארת "הזמנה נשלחה".</div>' +
                        (!withFile && d.pi ? '<div class="muted" style="font-size:12px">לקובץ המסומן צריך לטעון שוב את קובץ ה-PI (הקובץ עצמו לא נשמר בהזמנה, רק מה שנקרא ממנו).</div>' : '') +
                        (d.retErr ? '<div class="warn">' + esc(d.retErr) + '</div>' : '') + (d.retOk ? '<div style="color:#15803d;font-weight:bold">' + esc(d.retOk) + '</div>' : '')
                      : '<span class="warn">צריך כתובת מייל.</span>') + '</div>';
            }
            h += '<div class="u-bar" style="margin-top:10px"><button class="u-btn' + (bad ? '' : ' go') + '" onclick="KlilPurchase.piApprove()"' + b + (can ? '' : ' disabled') + '>✅ אשר PI: ההזמנה עוברת ל"PI תקין"</button>' +
                '<button class="u-btn" onclick="KlilPurchase.close()"' + b + '>סגור</button>' + (can ? '' : '<span class="muted">' + (!d.supDate ? 'צריך תאריך אספקה מהספק' : 'צריך לסמן אישור למרות ההבדלים') + '</span>') + '</div>';
        } else h += '<div class="u-bar" style="margin-top:10px"><button class="u-btn" onclick="KlilPurchase.close()">סגור</button></div>';
        return h;
    }
    function piFromPending(po) { var x = po && po.pi_pending; return x && x.lines ? { ok: true, lines: x.lines, total: x.total || null, piNo: x.pi_no || '', piDate: x.pi_date || '', skipped: x.skipped || 0 } : null; }
    function piPayload(d) { return { file: d.file, pi_no: d.pi.piNo || null, pi_date: d.pi.piDate || null, total: d.pi.total, skipped: d.pi.skipped || 0,
        lines: d.pi.lines.map(function (l) { return { code: l.code, length: l.length, finish: l.finish, qty: l.qty, kgm: l.kgm, kg: l.kg, price: l.price, amount: l.amount, item: l.item || undefined, loose: l.loose || undefined }; }) }; }
    async function piSaveLoaded(d) { // שומר בשרת את ה-PI שנקלט, כדי שסגירת החלון לא תאבד אותו. בלי פרטי בנק
        if (!PI_LOAD || !d.pi) return;
        var po = poByNumber(d.no), bad = piCompare(po, d.pi).filter(function (r) { return r.issues.length; }).length, pl = piPayload(d); pl.diffs = bad;
        var r = await rpc('klil_po_pi_load', { p_token: token(), p_po: d.no, p_pi: pl });
        if (!r || !r.ok) { d.err = 'ה-PI נקרא, אבל לא נשמר בהזמנה: ' + reasonText(r) + '. אם תסגור את החלון, צריך לטעון אותו שוב.'; return; }
        d.saved = true; refresh();
    }
    function openPi(no) { var po0 = poByNumber(no); if (po0 && po0.status === 'טיוטה') { toast(no + ': קודם שולחים את ההזמנה לספק. PI קולטים אחרי שהספק שלח אותו.', 'error'); return; }
        var po = po0; var key = po && PI_SUP[po.supplier_id]; var pend = poLoaded(po) ? piFromPending(po) : null; st.dlg = { kind: 'pi', no: no, pi: pend, file: pend ? (po.pi_pending.file || '') : '', saved: !!pend, supDate: addMonthsIso(null, ABROAD_MONTHS), supSrc: 'ours', depDate: '', readyDate: '', lead: key && PI_TERMS[key] ? PI_TERMS[key].lead : '' }; renderDlg(); } // 24.12 (יורם: "צריך להיות זמן ייצור"): ימי ייצור של הספק, לא הגעה
    function piFile(inp) {
        var d = st.dlg, f = inp && inp.files && inp.files[0]; if (!d || d.kind !== 'pi' || !f) return;
        var po = poByNumber(d.no); d.file = f.name; d.fileObj = f; d.loading = true; d.err = ''; d.pi = null; d.pick = false; d.retOk = d.retErr = ''; renderDlg();
        piRowsFromFile(f).then(function (rows) { var r = piParse(rows, PI_SUP[po.supplier_id]); if (!r.ok) throw new Error(r.reason); if (!r.lines.length) throw new Error('אין בקובץ שורות פרופילים (אולי זה PI על תבניות או הובלה). צריך את ה-PI של הפרופילים.');
                if (poByNumber(d.no).status === 'טיוטה') return piFromDraft(d, r).then(function () { return piSaveLoaded(d); }); d.pi = r; d.saved = false; return piSaveLoaded(d); })
            .catch(function (e) { d.err = String(e && e.message || e); }).then(function () { d.loading = false; if (st.dlg === d) renderDlg(); });
    }
    // 24.12 (יורם: "ה-PI צריך לשנות לי את זה לנשלח לספק ברגע שאני משתמש ב-PI"): PI שנטען להזמנה בטיוטה מעביר אותה ל"נשלח לספק" לבד.
    // רק PI שיש בו לפחות שורה אחת של ההזמנה הזו, ורק אחרי אותן בדיקות של שליחה לספק. פתיחת החלון לבד לא משנה כלום
    async function piFromDraft(d, r) {
        var po = poByNumber(d.no);
        var hit = piCompare(po, r).filter(function (x) { return x.l && x.it; }).length; // שורה ב-PI שנמצאה בהזמנה
        if (!hit) throw new Error('אף שורה ב-PI לא מתאימה ל-' + d.no + '. ההזמנה נשארת בטיוטה.');
        var pr = sendProblems(po);
        if (pr.length) throw new Error(d.no + ' נשארת בטיוטה. לפני שה-PI נקלט צריך להשלים: ' + pr.join('; '));
        var res = await rpc('klil_po_set_status_note', { p_token: token(), p_po: d.no, p_status: 'נשלח לספק', p_note: 'לפי PI מהספק' + (r.piNo ? ' ' + r.piNo : '') + (d.file ? ' (' + d.file + ')' : '') });
        if (!res || !res.ok) throw new Error('ההזמנה לא עברה ל"הזמנה נשלחה": ' + ((res && (res.detail || res.reason)) || 'שגיאה') + '. ההזמנה נשארת בטיוטה.');
        po.status = 'נשלח לספק'; d.pi = r; d.moved = true; toast(d.no + ': עברה ל"הזמנה נשלחה" לפי ה-PI', 'success'); refresh();
    }
    async function piApprove() {
        var d = st.dlg; if (!d || d.kind !== 'pi' || !d.pi || !d.supDate || st.busy) return;
        if (d.supSrc === 'ours') d.supDate = addMonthsIso(null, ABROAD_MONTHS); // 24.12 (יורם): 3 חודשים מיום אישור ה-PI
        var po = poByNumber(d.no), rows = piCompare(po, d.pi), bad = rows.filter(function (r) { return r.issues.length; }).length;
        if (bad && !d.okDiff) return;
        // פרטי בנק מה-PI לא נשמרים: רק השורות שנקראו, הסכומים, התאריכים ושם הקובץ
        var pi = { file: d.file, pi_no: d.pi.piNo || null, pi_date: d.pi.piDate || null, lines: d.pi.lines.map(function (l) { return { code: l.code, length: l.length, finish: l.finish, qty: l.qty, kgm: l.kgm, kg: l.kg, price: l.price, amount: l.amount, item: l.item || undefined }; }),
                   total: d.pi.total, diffs: bad, accepted_with_diffs: !!(bad && d.okDiff), deposit_date: d.depDate || null, production_days: num(d.lead) || null, supplier_date_source: d.supSrc === 'ours' ? 'default_' + ABROAD_MONTHS + '_months' : 'supplier', ready_at_supplier: d.readyDate || null };
        st.busy = true; renderDlg();
        var r = await rpc('klil_po_pi_approve', { p_token: token(), p_po: d.no, p_pi: pi, p_supplier_date: d.supDate });
        st.busy = false;
        if (!r || !r.ok) { d.err = 'האישור לא נשמר: ' + ((r && (r.detail || r.reason)) || 'שגיאה'); renderDlg(); return; }
        toast(d.no + ': ה-PI אושר, ההזמנה ב"PI תקין".', 'success'); st.dlg = null; renderDlg(); refresh();
    }
    window.KlilPurchase = {
        colorSetCardHtml: colorSetCardHtml, setColorSet: setColorSet, loadSupColors: loadSupColors,
        // 23.12 (יורם): הסוכן. קריאה בלבד, ופתיחת טיוטה חדשה של הזמנת רכש. שום דבר לא נשמר עד שהמנהל שומר.
        // 23.12 עדכון חי: לא באמצע עריכה. כשחלון פתוח מחכים שייסגר
        _liveRefresh: function () { if (st.dlg || st.busy || st.loading) return false; refresh(); return true; },
        _agentPos: function () { return (st.pos || []).slice(); },
        _agentSuppliers: function () { return (st.suppliers || []).map(function (x) { return { id: x.id, name: x.name, origin: x.origin, currency: x.currency, active: x.active !== false }; }); },
        _agentStock: function () { return { rows: (st.avail || []).slice(), reservations: (st.reservations || []).slice(), loaded: !!st.availLoaded }; },
        _agentLoad: function () { return st.loaded ? Promise.resolve(true) : refresh(); },
        _agentLoadAvail: function () { return loadAvail(); },
        _agentFill: function (d) {
            d = d || {};
            try { if (typeof window.switchMgrTab === 'function') window.switchMgrTab('purchase'); } catch (e) {}
            var rep = { ok: true, supplier: '', lines: [], missing: [] };
            var withOrder = d.purpose === 'order' && d.customer_order_number;
            if (withOrder && !findOrder(d.customer_order_number)) { rep.missing.push('הזמנת לקוח: ' + d.customer_order_number); }
            openPo(null, withOrder && findOrder(d.customer_order_number) ? d.customer_order_number : null);
            var dl = st.dlg; if (!dl || dl.kind !== 'po') return { ok: false, reason: 'לא נפתחה הזמנת רכש' };
            dl.p._agent = true;
            var want = String(d.supplier || '').trim().toLowerCase();
            var sup = st.suppliers.filter(function (x) { return x.active !== false && want && String(x.name || '').toLowerCase().indexOf(want) !== -1; })[0];
            if (sup) { setPath('p.supplier_id', sup.id); rep.supplier = sup.name; } else rep.missing.push('ספק: ' + (d.supplier || ''));
            if (!withOrder) setPath('p.purpose', d.purpose === 'order' ? 'order' : 'stock');
            var lines = Array.isArray(d.lines) ? d.lines : [];
            if (!(withOrder && findOrder(d.customer_order_number))) {
                lines.forEach(function (ln) {
                    var c = findCat(String(ln.profile || ''));
                    if (!c) { rep.missing.push('פרופיל: ' + (ln.profile || '')); return; }
                    dl.p.items.push({ itemId: c.id, cat: c.cat, desc: c.desc, qty: num(ln.qty) || '', length: num(ln.length) || 6, color: String(ln.color || ''), price: '', ptype: 'unit' });
                    rep.lines.push({ profile: c.cat, qty: num(ln.qty), length: num(ln.length) || 6, color: String(ln.color || '') });
                });
            } else rep.lines = (dl.p.items || []).map(function (x) { return { profile: x.cat, qty: x.qty, length: x.length }; });
            renderDlg();
            return rep;
        },
        __init: true,
        refresh: refresh, loadAvail: loadAvail, reservedFor: reservedFor,
        view: function (v) { if (st.view === 'incoming' && v !== 'incoming' && window.KlilColFilter) window.KlilColFilter.reset('incoming'); st.view = v; renderTab(); if (v === 'stock') loadAvail(); if (v === 'sku' || !st.sku.loaded) loadSku(); },
        sortBy: function (k) { if (st.poSort.k === k) { if (st.poSort.dir > 0) st.poSort.dir = -1; else st.poSort = { k: '', dir: 1 }; } else st.poSort = { k: k, dir: 1 }; renderTab(); },
        search: function (v) {
            st.q = v; renderTab();
            var i = document.querySelector('#mgrTabPurchase .u-bar input[type=text]');
            if (i) { i.focus(); i.setSelectionRange(v.length, v.length); }
        },
        supplier: openSupplier, saveSupplier: saveSupplier,
        newPo: function (orderNo) { openPo(null, orderNo || null); }, incomingFor: incomingFor,
        shortPo: function (no) { openShort(no); },
        orderPo: function (no) { openOrderPo(no); },
        coverage: coverage,
        bankSet: function (k, v) { var d = st.dlg; if (d && d.kind === 'supplier' && d.bank && !d.bank.err) d.bank[k] = v; },
        send: openSend, sendDone: sendDone, signedDone: signedDone, reopen: reopenPo,
        sendOne: sendOne, sendTo: function (v) { var d = st.dlg; if (d && d.kind === 'send') { var was = sameMail(d.to, String((supplierById(poByNumber(d.no).supplier_id) || {}).email || '')); d.to = v; var now = sameMail(v, String((supplierById(poByNumber(d.no).supplier_id) || {}).email || '')); if (was !== now) renderDlg(); } },
        sendOpened: function () { var d = st.dlg; if (d && d.kind === 'send' && (!d.opened || d.back)) { d.opened = true; d.back = false; setTimeout(renderDlg, 50); } },
        sendUnblocked: function () { var d = st.dlg; if (d && d.kind === 'send') { d.blocked = false; setTimeout(renderDlg, 50); } },
        _changed: function (no) { return changedSinceSend(poByNumber(no)); },
        mailNow: function () {
            var d = st.dlg; if (!d || d.kind !== 'send') return;
            var to = String(d.to || '').trim(); if (!validMail(to)) { window.alert('צריך לכתוב בשדה "לאן לשלוח" כתובת מייל תקינה.'); return; }
            var po = poByNumber(d.no), m = d.signed ? signedMailParts(po) : mailParts(po, d.revised ? revisedInfo(po) : null);
            if (d.signed && SIGNED_SCAN && !signedScan(po) && !d.noScanOk) {
                if (!window.confirm(d.no + ': לא שמרת באסקור את סריקת ה-PI החתום. לפתוח את המייל בלי לשמור אותה?')) return;
                d.noScanOk = true; // נשאל פעם אחת: גם "המייל נשלח" לא ישאל שוב
            }
            var ok = openTab(gmailUrl(to, m)); d.to = to; d.opened = true; d.back = false; d.blocked = !ok; renderDlg();
        },
        sendBack: function () { var d = st.dlg; if (d && d.kind === 'send') { d.back = true; renderDlg(); } },
        scanUpload: scanUpload, fileOpen: fileOpen, _signedScan: function (no) { return signedScan(poByNumber(no)); },
        sendPrint: function () { var d = st.dlg; if (d && d.kind === 'send') printPo(d.no, true, d.revised ? revisedInfo(poByNumber(d.no)) : null); },
        sendRevised: function (v) { var d = st.dlg; if (d && d.kind === 'send') { d.revised = !!v; renderDlg(); } }, _revInfo: function (no) { return revisedInfo(poByNumber(no)); }, _mail: function (no, r) { return mailParts(poByNumber(no), r); },
        piReturned: async function () {
            var d = st.dlg; if (!d || d.kind !== 'pi' || !d.pi || st.busy) return;
            // 24.12: אחרי סגירה ופתיחה של החלון הכפתור לא נעול; כשלא נפתח מייל מהחלון הזה שואלים לפני הרישום
            if (!d.retOpened && !window.confirm(d.no + ': לרשום שמייל "החזר לתיקון" נשלח לספק?')) return;
            var po = poByNumber(d.no), sup = supplierById(po.supplier_id) || {}, diffs = piDiffLines(po, piCompare(po, d.pi));
            st.busy = true; renderDlg();
            var r = await rpc('klil_po_pi_return', { p_token: token(), p_po: d.no, p_to: String(d.retTo || sup.email || '').trim(), p_pi_no: d.pi.piNo || null, p_diffs: diffs });
            st.busy = false;
            if (!r || !r.ok) { d.err = 'לא נרשם: ' + reasonText(r); renderDlg(); return; }
            toast(d.no + ': נרשם שה-PI הוחזר לתיקון.', 'success'); st.dlg = null; renderDlg(); refresh();
        },
        cancelPo: function (no) {
            var po = poByNumber(no); if (!canCancel(po)) return;
            if (!window.confirm('לבטל את ' + no + '?')) return;
            if (!window.confirm('בטוח? ' + no + ' (' + (po.supplier_name || '') + ') תבוטל, ואי אפשר להחזיר הזמנה שבוטלה.')) return;
            setStatus(no, 'בוטל', true);
        },
        toDraft: function (no) {
            var po = poByNumber(no); if (!canBackToDraft(po)) return;
            if (!po.pi_approved_at && !window.confirm(no + ': להחזיר לטיוטה? אחרי התיקון שולחים שוב, והספק יקבל הזמנה מתוקנת.')) return;
            setStatus(no, 'טיוטה');
        },
        supOk: function (no) {
            var po = poByNumber(no); if (!needsManualOk(po)) return;
            if (!window.confirm(no + ': לסמן ש' + (po.supplier_name || 'הספק') + ' אישר את ההזמנה?\n\nלספק הזה אין קריאת PI, אז אסקור לא משווה כמויות ומחירים. כדאי לבדוק את ה-PI שלו ידנית.')) return;
            setStatus(no, 'אושר ע"י ספק');
        },
        setMailFrom: function () {
            var cur = mailFrom(), v = window.prompt('מאיזה חשבון Gmail לפתוח את המיילים לספקים?\nהכתובת נשמרת רק בדפדפן הזה. צריך להיות מחובר אליה ב-Gmail באותו דפדפן.\nריק = החשבון הראשי בדפדפן.', cur);
            if (v == null) return; v = String(v).trim();
            if (v && !validMail(v)) { window.alert('הכתובת לא תקינה.'); return; }
            try { if (v) window.localStorage.setItem(MAIL_FROM_KEY, v); else window.localStorage.removeItem(MAIL_FROM_KEY); } catch (e) { window.alert('הדפדפן לא שומר הגדרות.'); return; }
            toast(v ? 'המיילים לספקים ייפתחו מ-' + v : 'המיילים ייפתחו מהחשבון הראשי בדפדפן', 'success'); renderDlg();
        },
        _gmail: function (to, m) { return gmailUrl(to, m); }, _stName: stName, _statusName: function (p) { return stName(poShown(p)); },
        piDiscard: async function (no) {
            var po = poByNumber(no); if (!PI_DISCARD || !po || !poLoaded(po) || st.busy) return;
            var why = window.prompt(no + ': ביטול ה-PI שנקלט, בלי מייל לספק. ההזמנה חוזרת ל"הזמנה נשלחה" והעריכה חוזרת. למה? (חובה)', '');
            if (why == null || !String(why).trim()) return;
            var r = await rpc('klil_po_pi_discard', { p_token: token(), p_po: no, p_reason: String(why).trim() });
            if (!r || !r.ok) { toast('לא בוטל: ' + reasonText(r), 'error'); return; }
            toast(no + ': ה-PI שנקלט בוטל', 'success'); refresh();
        },
        _canReceive: function (no) { return canReceive(poByNumber(no)); }, _shown: function (no) { return poShown(poByNumber(no)); },
        pi: openPi, piFile: piFile, piApprove: piApprove, _piParse: piParse, _piCompare: piCompare, _piMarked: piMarkedFile,
        piSet: function (k, v, quiet) { var d = st.dlg; if (d && d.kind === 'pi') { d[k] = v; if (k === 'retBack' && v) d.retOpened = false; if (!quiet) renderDlg(); else if (k === 'retTo') { clearTimeout(d._rt); d._rt = setTimeout(renderDlg, 600); } } },
        piRetMail: function () {
            var d = st.dlg; if (!d || d.kind !== 'pi' || !d.pi || d.retMaking) return;
            var po = poByNumber(d.no), to = String(d.retTo || '').trim(); if (!validMail(to)) { window.alert('הכתובת לא תקינה.'); return; }
            var withFile = !!(d.fileObj && /\.(xlsx|xls|csv|txt)$/i.test(d.fileObj.name || ''));
            var mm = piReturnMail(po, d.pi, piDiffLines(po, piCompare(po, d.pi)), withFile);
            var tab = openTab(gmailUrl(to, mm)); // נפתח בתוך הלחיצה, אחרת הדפדפן חוסם
            d.retOpened = true; d.retBack = false; d.retErr = tab ? '' : 'הדפדפן חסם את פתיחת המייל.'; d.retOk = ''; d.retUrl = tab ? '' : gmailUrl(to, mm);
            if (!withFile) { renderDlg(); return; }
            d.retMaking = true; renderDlg();
            piMarkedFile(po, d.fileObj, PI_SUP[po.supplier_id]).then(function (r) {
                downloadBlob(r.blob, r.name);
                d.retOk = 'הקובץ "' + r.name + '" ירד.' + (r.layoutKept ? '' : ' (הקובץ של הספק לא היה xlsx, אז העיצוב שלו לא נשמר: אותן עמודות וערכים.)') + (r.unmapped.length ? ' ' + r.unmapped.length + ' תיקונים לא סומנו בתא, הם רק במייל.' : '');
            }, function (e) { d.retErr = 'הקובץ המסומן לא נוצר: ' + String(e && e.message || e) + '. המייל עם רשימת התיקונים נפתח בכל זאת.'; })
                .then(function () { d.retMaking = false; if (st.dlg === d) renderDlg(); });
        },
        piCalc: function () { var d = st.dlg; if (!d || d.kind !== 'pi' || !d.depDate) return; var t = new Date(d.depDate + 'T12:00:00'); t.setDate(t.getDate() + (num(d.lead) || 0)); d.readyDate = t.toISOString().slice(0, 10); renderDlg(); }, // מוכן אצל הספק; לא נוגע בתאריך ההגעה
        shortSet: function (n, v) { var d = st.dlg, l = d && d.kind === 'short' && d.lines[n]; if (l) { if (v === 'stock' && !l.stock) return; l.sup = String(v || ''); if (l.stock && l.sup !== 'stock' && !(l.buy > 0)) l.buy = l.need; d.touched = true; renderDlg(); } },
        shortQty: function (n, v) { var d = st.dlg; if (d && d.kind === 'short' && d.lines[n]) { d.lines[n].buy = Math.max(0, num(v)); renderDlg(); } },
        shortAll: function (v) { var d = st.dlg; if (!d || d.kind !== 'short' || !v) return; d.lines.forEach(function (l) { if (l.sup !== 'stock' && l.need > 0 && l.buy > 0 && l.sups.some(function (s) { return String(s.id) === String(v); })) l.sup = String(v); }); d.touched = true; renderDlg(); },
        shortGo: function () {
            var d = st.dlg; if (!d || d.kind !== 'short' || st.busy) return;
            var g = shortGroups(d);
            if (g.miss) { d.touched = true; renderDlg(); toast('חסר ספק ב-' + g.miss + ' שורות. הן מסומנות באדום.', 'error'); return; }
            if (!g.list.length) { toast('אין מה להזמין: כל השורות על "קיים במלאי". לשורה שרוצים להזמין בכל זאת, בוחרים ספק.', 'info'); return; }
            var nd = openQueued(g.list[0], d.orderNo, 1, g.list.length); nd.queue = g.list.slice(1); st.dlg = nd; renderDlg();
        },
        editPo: function (no) { openPo(no); }, savePo: savePo, setStatus: setStatus,
        receive: openReceive, doReceive: doReceive, print: printPo, _docEn: function (no) { var po = poByNumber(no); return po ? poDocHtmlEn(po) : ''; }, exportPo: exportPo, recvByCodes: recvByCodes,
        recvCodesText: function (v) { if (st.dlg && st.dlg.kind === 'recv') st.dlg.codesText = v; },
        skuReload: loadSku, skuEdit: skuEdit, skuSave: skuSave, skuDelete: skuDelete,
        skuCell: skuCell, skuCellSave: skuCellSave,
        skuForm: function (k, v) { if (!st.sku.form) st.sku.form = { id: null, supplier_id: '', our_code: '', supplier_code: '', note: '' }; st.sku.form[k] = v; },
        skuFilter: function (k, v) { st.sku[k] = v; if (k === 'sup' && (!st.sku.form || !st.sku.form.id)) { st.sku.form = st.sku.form || { id: null, our_code: '', supplier_code: '', note: '' }; st.sku.form.supplier_id = v; } renderTab(); },
        skuForPo: function (supId, items) { return poMissing(supId, items); },
        gaps: openGaps, doClose: doClose, doCarry: doCarry, closeNote: function (v) { if (st.dlg && st.dlg.kind === 'gaps') st.dlg.note = v; },
        reserve: openReserve, doReserve: doReserve, release: release,
        reduce: openReduce, doReduce: doReduce, formStock: formStock, printFormStock: printFormStock,
        weights: openWeights, doWeights: doWeights, weightReset: weightReset, paintBackCell: paintBackCell,
        dlgTotalWeight: function (v) { if (st.dlg) { st.dlg.total = v === '' ? '' : Math.max(0, num(v)); renderDlg(); } },
        dlgReduceQty: function (i, v) { if (st.dlg) { st.dlg.qty[i] = v === '' ? '' : Math.max(0, Math.floor(num(v))); renderDlg(); } },
        dlgReduceReason: function (v) { if (st.dlg) st.dlg.reason = v; },
        ship: openShip, doShip: doShip,
        close: function () { if (!st.busy && queueCloseOk()) { st.dlg = null; renderDlg(); } },
        skipQueued: function () {
            var d = st.dlg; if (!d || st.busy || !d.queue || !d.queue.length || !d.queueInfo) return;
            if (!window.confirm('לדלג על הטיוטה של ' + (d.queueInfo.name || 'הספק הזה') + ' בלי לשמור אותה?')) return;
            var nd = openQueued(d.queue[0], d.queueInfo.order, d.queueInfo.n + 1, d.queueInfo.of); nd.queue = d.queue.slice(1); st.dlg = nd; renderDlg();
        },
        set: setPath,
        item: function (i, k, v) {
            var d = st.dlg; if (!d || d.kind !== 'po' || d.locked) return;
            if (d.sea && k !== 'price' && k !== 'ptype') return;
            var it = d.p.items[i]; if (!it) return;
            it[k] = (k === 'color' || k === 'ptype' || k === 'supplier_color' || k === 'film') ? v : (v === '' ? '' : num(v));
            if (k === 'color') { if (isRawColor(v)) delete it.film; else if (!it.film && d.allFilm) it.film = d.allFilm; }
            // 24.12 (יורם: "אם אני מכניס בשורה למעלה... זה צריך לרשום בכולם"): מחיר ויחידה מהשורה הראשונה עוברים לשורות שלא שונו ביד
            if ((k === 'price' || k === 'ptype') && !d.sea) {
                var mark = function (x, f) { try { Object.defineProperty(x, f, { value: true, enumerable: false, configurable: true, writable: true }); } catch (e) {} };
                if (i === 0) d.p.items.forEach(function (x, j) {
                    if (j === 0 || x.__hand) return;
                    if (!x.__follow && x.price !== '' && x.price != null) return; // מחיר שכבר היה (טיוטה שמורה) לא נדרס
                    x.price = it.price; x.ptype = it.ptype; mark(x, '__follow');
                });
                else { mark(it, '__hand'); if (it.__follow) it.__follow = false; }
            }
            if (k === 'color') { delete it.supplier_color; it.coat = v ? 'c' : ''; }   // צבע חדש: הקוד אצל הספק נקבע מחדש מהטבלה
            renderSoon();
        },
        addItem: function (text) {
            var d = st.dlg; if (!d || d.kind !== 'po' || d.locked || d.sea) return;
            var c = findCat(text);
            if (!c) { toast('הפרופיל לא נמצא בקטלוג', 'error'); return; }
            d.p.items.push({ itemId: c.id, cat: c.cat, desc: c.desc, qty: '', length: 6, color: d.allColor || '', price: '', ptype: 'unit' });
            renderDlg();
            var a = document.getElementById('klilPurAdd'); if (a) { a.value = ''; a.focus(); }
        },
        priceAll: function () {
            var d = st.dlg; if (!d || d.kind !== 'po' || d.locked) return;
            var e = document.getElementById('klilPoKgAll'), v = e ? e.value : '';
            if (!(num(v) > 0)) { toast('צריך מחיר לק״ג', 'error'); return; }
            d.kgAll = num(v);
            d.p.items.forEach(function (it) { it.price = num(v); it.ptype = 'kg'; });
            renderDlg();
        },
        allFilm: function (v) {
            var d = st.dlg; if (!d || d.kind !== 'po' || d.locked || d.sea) return;
            d.allFilm = v || '';
            if (v) d.p.items.forEach(function (it) { if (!isRawColor(it.color)) it.film = v; });
            renderSoon();
        },
        allColor: function (v) {
            var d = st.dlg; if (!d || d.kind !== 'po' || d.locked || d.sea) return;
            d.allColor = v || '';
            d.p.items.forEach(function (it) { it.color = d.allColor; it.coat = d.allColor ? 'c' : ''; delete it.supplier_color; });
            renderDlg();
        },
        coat: function (i, v) {
            var d = st.dlg; if (!d || d.kind !== 'po' || d.locked || d.sea) return;
            var it = d.p.items[i]; if (!it) return;
            if (v === 'c') { it.coat = 'c'; it.color = it.color || it.ocolor || ''; } else { it.coat = ''; it.color = ''; }
            renderDlg();
        },
        openBuilder: openBuilder, bldDone: bldDone, bldClose: bldClose,
        // 21.12 (יורם): ייבוא הזמנה מקובץ ספק (klil-po-import.js)
        importCtx: function () {
            var d = st.dlg; if (!d || d.kind !== 'po') return null;
            var sup = st.suppliers.filter(function (s) { return Number(s.id) === Number(d.p.supplier_id); })[0] || null;
            return { locked: !!d.locked, supplierId: d.p.supplier_id ? Number(d.p.supplier_id) : null, supplierName: sup ? sup.name : '' };
        },
        // 21.12 (יורם): קליטה מקובץ הספק, השוואה שורה שורה
        recvCtx: function () {
            var d = st.dlg; if (!d || d.kind !== 'recv') return null;
            var po = poByNumber(d.no); if (!po) return null;
            var got = receivedPerLine(po);
            return { currency: po.currency || 'ILS', poNumber: po.po_number, supplierId: po.supplier_id ? Number(po.supplier_id) : null, supplierName: po.supplier_name || '',
                items: (po.items || []).map(function (it, i) {
                    var skr = skuFor(po.supplier_id, it);
                    return { i: i, itemId: String(it.itemId), cat: it.cat || '', desc: it.desc || '', length: num(it.length) || 6, color: it.color || '',
                        ordered: num(it.qty), got: num(got[i]), left: Math.max(0, num(it.qty) - num(got[i])), supCode: skr ? skr.supplier_code : '',
                        kgPerBar: num(lineKg({ itemId: it.itemId, qty: 1, length: it.length })), price: linePrice(it) };
                }) };
        },
        // 21.12 (יורם): קליטה לפי קונטיינר, קובץ אחד לכמה הזמנות רכש של אותו ספק
        containerCtx: function () {
            var sups = st.suppliers.filter(function (x) { return x.active !== false; }).map(function (x) { return { id: Number(x.id), name: x.name, origin: x.origin }; });
            var pos = st.pos.filter(function (po) { return OPEN.indexOf(po.status) >= 0 && po.status !== 'טיוטה'; }).map(function (po) {
                var got = receivedPerLine(po);
                return { poNumber: po.po_number, supplierId: Number(po.supplier_id), supplierName: po.supplier_name || '', poType: po.po_type, status: po.status,
                    forStock: !po.customer_order_number, customerOrder: po.customer_order_number || '', currency: po.currency || 'ILS',
                    items: (po.items || []).map(function (it, i) {
                        var skr = skuFor(po.supplier_id, it);
                        return { i: i, itemId: String(it.itemId), cat: it.cat || '', desc: it.desc || '', length: num(it.length) || 6, color: it.color || '',
                            ordered: num(it.qty), got: num(got[i]), left: Math.max(0, num(it.qty) - num(got[i])), supCode: skr ? skr.supplier_code : '',
                            kgPerBar: num(lineKg({ itemId: it.itemId, qty: 1, length: it.length })), price: linePrice(it),
                            sea: seaOpen(po, i, Math.max(0, num(it.qty) - num(got[i]))) };
                    }) };
            });
            return { suppliers: sups, pos: pos };
        },
        // 21.12 (יורם): מה כבר נעשה בעבר עם מספר הקונטיינר הזה, כדי להזהיר לפני שדורסים או קולטים שוב
        containerHistory: function (container) {
            var key = String(container || '').replace(/\s+/g, '').toUpperCase(), out = { sea: [], recv: [] };
            if (!key) return out;
            var same = function (c) { return String(c || '').replace(/\s+/g, '').toUpperCase() === key; };
            (st.pos || []).forEach(function (po) {
                var add = function (list, e, bars, kg) {
                    var g = list.filter(function (x) { return x.po === po.po_number; })[0];
                    if (!g) { g = { po: po.po_number, lines: 0, bars: 0, kg: 0, at: '', eta: '' }; list.push(g); }
                    g.lines++; g.bars += bars; g.kg += kg;
                    if (String(e.at || '') > g.at) g.at = String(e.at || '');
                    if (e.eta) g.eta = String(e.eta);
                };
                (po.sea_items || []).forEach(function (e) {
                    if (!same(e.container)) return;
                    var it = (po.items || [])[e.line] || {};
                    add(out.sea, e, num(e.qty), num(lineKg({ itemId: it.itemId, qty: num(e.qty), length: it.length })));
                });
                (po.received_items || []).forEach(function (e) {
                    if (!same(e.container)) return;
                    var it = (po.items || [])[e.line] || {};
                    add(out.recv, e, num(e.qty), num(e.weight) > 0 ? num(e.weight) : num(lineKg({ itemId: e.itemId || it.itemId, qty: num(e.qty), length: e.length || it.length })));
                });
            });
            return out;
        },
        profileStatus: profileStatus,
        profileStatusClose: function () { psId = null; renderPs(); unwindPush('ps'); },
        seaAssign: async function (no, lines, container, eta) {
            var r = await rpc('klil_po_sea', { p_token: token(), p_po: no, p_lines: lines, p_container: container, p_eta: eta || null });
            return r || { ok: false };
        },
        receiveLines: async function (no, lines) {
            var r = await rpc('klil_po_receive', { p_token: token(), p_po: no, p_lines: lines });
            return r || { ok: false };
        },
        recvCont: function (n) {
            var d = st.dlg; if (!d || d.kind !== 'recv') return; var po = poByNumber(d.no), c = po && seaConts(po)[n]; if (!c) return;
            d.mode = 'cont'; d.container = c.container; (po.items || []).forEach(function (it, i) { d.qty[i] = c.lines[i] || 0; }); d.kg = {}; d.totalKg = ''; d.overTo = {}; renderDlg();
        },
        recvManual: function () {
            var d = st.dlg; if (!d || d.kind !== 'recv') return; var po = poByNumber(d.no), got = receivedPerLine(po);
            // כשיש קונטיינרים בים לא ממלאים כלום: כותבים רק מה שהגיע בפועל, כדי שמוטות שעוד בים לא ייכנסו למלאי
            d.mode = 'manual'; d.container = ''; (po.items || []).forEach(function (it, i) { d.qty[i] = 0; }); renderDlg();
        },
        recvAll: function () {
            var d = st.dlg; if (!d || d.kind !== 'recv') return; var po = poByNumber(d.no), t = po && seaAll(po); if (!t) return;
            d.mode = 'all'; d.container = ''; (po.items || []).forEach(function (it, i) { d.qty[i] = t.lines[i] || 0; }); d.kg = {}; d.totalKg = ''; d.overTo = {}; renderDlg();
        },
        recvPick: function () { if (st.dlg && st.dlg.kind === 'recv') { st.dlg.mode = 'pick'; renderDlg(); } },
        dlgContainer: function (v) { if (st.dlg && st.dlg.kind === 'recv') st.dlg.container = String(v || '').trim().slice(0, 40); },
        recvApply: function (byLine, totalKg, container) {
            var d = st.dlg; if (!d || d.kind !== 'recv') return false;
            var po = poByNumber(d.no); if (!po) return false;
            var got = receivedPerLine(po);
            (po.items || []).forEach(function (it, i) {
                var left = Math.max(0, num(it.qty) - num(got[i])); if (!(left > 0)) return;
                var x = byLine[i];
                d.qty[i] = x ? Math.max(0, Math.floor(num(x.qty))) : 0;
                if (x && num(x.kg) > 0) d.kg[i] = num(x.kg); else delete d.kg[i];
            });
            if (num(totalKg) > 0) d.totalKg = num(totalKg);
            if (container && !d.container) d.container = String(container).slice(0, 40);
            renderDlg(); return true;
        },
        importCatalog: function () { return catalog(); },
        importSku: function () { if (!st.sku.loaded) loadSku(); return st.sku.rows.slice(); },
        // 21.12: לחכות שקודי הספקים ייטענו לפני שמתאימים קובץ, אחרת קוד ספק נראה "לא זוהה"
        importSkuReady: async function () { for (var i = 0; i < 40 && !st.sku.loaded; i++) { if (!st.sku.loading) loadSku(); await new Promise(function (r) { setTimeout(r, 250); }); } return st.sku.loaded; },
        importApply: function (lines) {
            var d = st.dlg; if (!d || d.kind !== 'po' || d.locked) return null;
            var added = 0, merged = 0;
            (lines || []).forEach(function (ln) {
                var c = catById(ln.itemId); if (!c) return;
                var L = num(ln.length) || 6, q = Math.floor(num(ln.qty)); if (!(q > 0)) return;
                var col = String(ln.color || '').trim(), pr = ln.price === '' || ln.price == null ? '' : num(ln.price);
                var ex = d.p.items.filter(function (it) { return String(it.itemId) === String(c.id) && num(it.length || 6) === L && String(it.color || '') === col; })[0];
                if (ex) { ex.qty = num(ex.qty) + q; if (pr !== '' && (ex.price === '' || ex.price == null)) { ex.price = pr; ex.ptype = ln.ptype === 'kg' ? 'kg' : 'unit'; } merged++; }
                else { var ni = { itemId: c.id, cat: c.cat, desc: c.desc, qty: q, length: L, color: col, price: pr, ptype: ln.ptype === 'kg' ? 'kg' : 'unit' }; if (col) ni.coat = 'c'; d.p.items.push(ni); added++; }
            });
            renderDlg();
            return { added: added, merged: merged };
        },
        bld: function (k, v) { if (!st.bld) return; if (k === 'div' && !st.bld.fixed) { st.bld.div = (v === 'w' || v === 'c') ? v : 'p'; st.bld.ser = ''; } if (k === 'ser') st.bld.ser = v || ''; if (k === 'q') st.bld.q = v || ''; renderBuilder(); },
        bldQty: function (id, v) { if (st.bld) { var n = Math.max(0, Math.floor(num(v))); if (n > 0) st.bld.qty[id] = n; else delete st.bld.qty[id]; renderBuilder(); } },
        bldLen: function (id, v) { if (st.bld) { st.bld.len[id] = num(v) > 0 ? num(v) : 6; renderBuilder(); } },
        removeItem: function (i) { var d = st.dlg; if (d && d.kind === 'po' && !d.locked && !d.sea) { d.p.items.splice(i, 1); renderDlg(); } },
        dlgOverTo: function (i, v) { if (st.dlg) { st.dlg.overTo = st.dlg.overTo || {}; st.dlg.overTo[i] = v || null; } },
        dlgQty: function (i, v) { if (st.dlg) { st.dlg.qty[i] = Math.max(0, Math.floor(num(v))); renderDlg(); } },
        dlgKg: function (i, v) { if (st.dlg) { st.dlg.kg[i] = num(v); renderDlg(); } },
        dlgTotalKg: function (v) { if (st.dlg) { st.dlg.totalKg = num(v) > 0 ? num(v) : ''; renderDlg(); } },
        dlgState: function (i, v) { if (st.dlg && st.dlg.state) { st.dlg.state[i] = v === 'raw' ? 'raw' : 'painted'; renderDlg(); } },
        forOrder: function () { return st.ord; },
        _state: st
    };

    function boot() { wrapSwitch(); ensureTab(); wrapOrderView(); watchOrderView(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
    window.addEventListener('load', function () { setTimeout(boot, 0); });
})(window, document);
