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
        view: 'open', q: '', busy: false, dlg: null,
        ord: { no: '', res: [], pos: [], ships: [], loaded: false, error: '' }
    };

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
        var d = String(r && (r.detail || r.reason) || '');
        if (r && r.reason === 'auth') return 'צריך להתחבר שוב כמנהל';
        if (/exchange rate required/.test(d)) return 'צריך שער מטבע להזמנה במטבע זר';
        if (/customer link only for local/.test(d)) return 'אפשר לקשר להזמנת לקוח רק הזמנת רכש מקומית';
        if (/supplier required/.test(d)) return 'צריך לבחור ספק';
        if (/no items/.test(d)) return 'אין פריטים בהזמנה';
        if (/bad qty/.test(d)) return 'יש שורה בלי כמות';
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
        if (/name required/.test(d)) return 'צריך שם ספק';
        return d || 'שגיאה';
    }

    // ---------- קטלוג והזמנות מהאתר ----------
    var _cat = null;
    function catalog() {
        // נבנה מחדש בכל קריאה, כדי שסימון "לא פעיל" ייכנס מיד
        var out = [], seen = {};
        document.querySelectorAll('.item-row[data-id]').forEach(function (el) {
            var id = el.getAttribute('data-id');
            if (!id || seen[id]) return; seen[id] = 1;
            out.push({ id: id, cat: el.getAttribute('data-cat') || '', desc: el.getAttribute('data-desc') || '', weight: num(el.getAttribute('data-weight')), inactive: el.getAttribute('data-inactive') === '1' });
        });
        _cat = out;
        return out;
    }
    function catById(id) { var c = catalog(); for (var i = 0; i < c.length; i++) if (c[i].id === String(id)) return c[i]; return null; }
    function catLabel(c) { return c.id + ' · ' + (c.cat || '') + ' · ' + (c.desc || ''); }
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

    // ---------- טעינה ----------
    async function refresh() {
        if (st.loading) return;
        st.loading = true; st.error = ''; renderTab();
        var r = await rpc('klil_purchase_list', { p_token: token() });
        st.loading = false;
        if (!r || !r.ok) { st.error = reasonText(r); renderTab(); return; }
        st.suppliers = r.suppliers || []; st.pos = r.pos || []; st.loaded = true;
        renderTab(); renderDlg();
        loadAvail();
    }
    async function loadAvail() {
        var r = await rpc('klil_stock_available_list', { p_token: token() });
        if (!r || !r.ok) return false;
        st.avail = r.rows || []; st.reservations = r.reservations || []; st.availLoaded = true;
        renderTab(); renderDlg();
        try { if (window.KlilInventory && typeof window.KlilInventory.render === 'function') window.KlilInventory.render(); } catch (e) {}
        return true;
    }
    async function loadOrder(no) {
        if (!no) return;
        var a = await rpc('klil_order_purchase', { p_token: token(), p_order: no });
        var b = await rpc('klil_order_shipments', { p_token: token(), p_order: no });
        if (st.ord.no !== no) return;
        if (!a || !a.ok) { st.ord.error = reasonText(a); st.ord.loaded = true; injectOrderPanel(true); return; }
        st.ord.error = '';
        st.ord.res = a.reservations || []; st.ord.pos = a.pos || [];
        st.ord.ships = (b && b.ok) ? (b.rows || []) : [];
        st.ord.loaded = true;
        injectOrderPanel(true); renderDlg();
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
    }
    async function saveSupplier() {
        var d = st.dlg; if (!d || st.busy) return;
        if (!String(d.s.name || '').trim()) { toast('צריך שם ספק', 'error'); return; }
        st.busy = true; renderDlg();
        var r = await rpc('klil_supplier_save', { p_token: token(), p: d.s });
        st.busy = false;
        if (!r || !r.ok) { toast('הספק לא נשמר: ' + reasonText(r), 'error'); renderDlg(); return; }
        st.dlg = null; renderDlg(); toast('הספק נשמר', 'success'); refresh();
    }

    // ---------- הזמנת רכש ----------
    function blankPo() {
        var s = st.suppliers.filter(function (x) { return x.active !== false; })[0] || {};
        return { id: null, supplier_id: s.id || '', po_type: s.origin || 'local', currency: s.currency || 'ILS', exchange_rate: '',
                 expected_date: '', customer_order_number: '', items: [], freight_cost: '', customs_cost: '', other_costs: '', notes: '' };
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
        if (!po && fromOrder) {
            var o = findOrder(fromOrder);
            var local = st.suppliers.filter(function (x) { return x.active !== false && x.origin === 'local'; })[0];
            if (local) { p.supplier_id = local.id; p.currency = local.currency || 'ILS'; }
            p.po_type = 'local';
            p.customer_order_number = o ? o.orderNumber : String(fromOrder);
            if (o) p.items = (o.items || []).map(function (it) {
                return { itemId: String(it.itemId || ''), cat: it.cat || '', desc: it.desc || '', qty: num(it.qty), length: num(it.length) || 6, color: lineColor(o, it), price: '', ptype: 'unit' };
            });
        }
        st.dlg = { kind: 'po', p: p, locked: !!(po && (po.received_items || []).length), add: '' };
        if (!st.loaded) refresh();
        renderDlg();
    }
    function poCalc(p) {
        var priced = p.items.length > 0 && p.items.every(function (x) { return x.price !== '' && x.price != null && isFinite(Number(x.price)); });
        var total = priced ? r2(p.items.reduce(function (t, x) { return t + (x.ptype === 'kg' ? lineKg(x) : num(x.qty)) * num(x.price); }, 0)) : num(p.total_amount);
        var rate = p.currency === 'ILS' ? 1 : num(p.exchange_rate);
        var kg = r3(p.items.reduce(function (t, x) { return t + lineKg(x); }, 0));
        var landed = rate ? r2(total * rate + num(p.freight_cost) + num(p.customs_cost) + num(p.other_costs)) : 0;
        return { priced: priced, total: total, rate: rate, kg: kg, landed: landed, perKg: kg > 0 && landed ? r3(landed / kg) : 0 };
    }
    async function savePo() {
        var d = st.dlg; if (!d || st.busy) return;
        var p = d.p;
        if (!p.supplier_id) { toast('צריך לבחור ספק', 'error'); return; }
        if (!p.items.length) { toast('צריך להוסיף לפחות פריט אחד', 'error'); return; }
        if (p.items.some(function (x) { return !(num(x.qty) > 0); })) { toast('יש שורה בלי כמות', 'error'); return; }
        if (p.currency !== 'ILS' && !(num(p.exchange_rate) > 0)) { toast('צריך שער מטבע', 'error'); return; }
        if (!d.locked && p.items.some(function (x) { return x.ptype === 'kg' && x.price !== '' && !(lineKg(x) > 0); })) { toast('מחיר לק״ג צריך פרופיל עם משקל בקטלוג', 'error'); return; }
        var body = {
            id: p.id || null, supplier_id: p.supplier_id, po_type: p.po_type, currency: p.currency,
            exchange_rate: p.currency === 'ILS' ? 1 : num(p.exchange_rate), expected_date: p.expected_date || '',
            customer_order_number: p.po_type === 'local' ? (p.customer_order_number || '') : '',
            items: d.locked && poByNumber(p.po_number) ? poByNumber(p.po_number).items : p.items.map(function (x) {
                var o = { itemId: String(x.itemId), cat: x.cat || '', desc: x.desc || '', qty: num(x.qty), length: num(x.length) || 6, color: normColor(x.color), weight: lineKg(x) };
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
        st.dlg = null; renderDlg();
        toast((p.id ? 'עודכנה ' : 'נפתחה ') + r.po_number, 'success');
        await refresh();
        if (st.ord.no) loadOrder(st.ord.no);
    }
    async function setStatus(no, status) {
        if (st.busy) return;
        if (status === 'בוטל' && !window.confirm('לבטל את ' + no + '?')) { renderTab(); return; }
        st.busy = true;
        var r = await rpc('klil_po_set_status', { p_token: token(), p_po: no, p_status: status });
        st.busy = false;
        if (!r || !r.ok) { toast('הסטטוס לא עודכן: ' + reasonText(r), 'error'); renderTab(); return; }
        toast(no + ': ' + status, 'success'); refresh();
    }

    // ---------- קליטה ----------
    function openReceive(no) {
        var po = poByNumber(no); if (!po) return;
        var got = receivedPerLine(po);
        st.dlg = { kind: 'recv', no: no, qty: {}, kg: {} };
        (po.items || []).forEach(function (it, i) { st.dlg.qty[i] = Math.max(0, num(it.qty) - num(got[i])); });
        renderDlg();
    }
    async function doReceive() {
        var d = st.dlg; if (!d || st.busy) return;
        var lines = [];
        Object.keys(d.qty).forEach(function (k) {
            var q = num(d.qty[k]);
            if (q > 0) lines.push({ i: Number(k), qty: q, weightKg: num(d.kg[k]) > 0 ? num(d.kg[k]) : null });
        });
        if (!lines.length) { toast('לא סומנו מוטות לקליטה', 'error'); return; }
        if (lines.some(function (l) { return !l.weightKg; }) &&
            !window.confirm('בחלק מהשורות לא נרשם משקל בפועל. בלי משקל אי אפשר לחשב עלות לק"ג נכונה. לקלוט בכל זאת?')) return;
        st.busy = true; renderDlg();
        var r = await rpc('klil_po_receive', { p_token: token(), p_po: d.no, p_lines: lines });
        st.busy = false;
        if (!r || !r.ok) { toast('הקליטה לא נשמרה: ' + reasonText(r), 'error'); renderDlg(); return; }
        st.dlg = null; renderDlg();
        toast(d.no + ': ' + r.status + '. הסחורה נכנסה למלאי' + (poByNumber(d.no) && poByNumber(d.no).customer_order_number ? ' ונשמרה להזמנה ' + poByNumber(d.no).customer_order_number : '') + '.', 'success');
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
        (st.ord.no === orderNo ? st.ord.ships : []).forEach(function (s) {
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
    async function release(id) {
        if (st.busy) return;
        if (!window.confirm('לשחרר את השמירה? הכמות תחזור למלאי הפנוי.')) return;
        st.busy = true;
        var r = await rpc('klil_stock_release', { p_token: token(), p_id: Number(id) });
        st.busy = false;
        if (!r || !r.ok) { toast('השחרור לא בוצע: ' + reasonText(r), 'error'); return; }
        toast('השמירה שוחררה', 'success'); loadAvail(); if (st.ord.no) loadOrder(st.ord.no);
    }
    function openShip(orderNo) {
        var o = findOrder(orderNo); if (!o) { toast('ההזמנה לא נמצאה', 'error'); return; }
        var shipped = shippedPerLine(o.orderNumber);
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
    var GAP_CLS = { 'תקין': 'b-ok', 'חוסר': 'b-no-strong', 'עודף': 'b-way', 'לא הוזמן': 'b-closed' };
    function closeBtn() { return '<div class="u-bar" style="margin-top:10px"><button class="u-btn" onclick="KlilPurchase.close()">סגור</button></div>'; }
    function gapsHtml() {
        var d = st.dlg, po = poByNumber(d.no) || {}, info = d.info || {};
        var status = info.status || po.status;
        var h = '<h3>📋 דוח פערים: ' + esc(d.no) + '</h3><div class="muted" style="margin-bottom:8px">' + esc(po.supplier_name || '') + ' · ' + badge(status) + '</div>';
        if (d.loading) return h + '<div class="muted">טוען…</div>';
        if (d.err) return h + '<div class="warn">' + esc(d.err) + '</div>' + closeBtn();
        var shortN = 0, overN = 0;
        h += '<div class="wrap"><table><thead><tr><th>פרופיל</th><th>אורך</th><th>צבע</th><th>הוזמן</th><th>התקבל</th><th>הפרש</th><th>ק״ג הוזמן</th><th>ק״ג התקבל</th><th>מצב</th></tr></thead><tbody>';
        if (!d.rows.length) h += '<tr><td colspan="9" class="empty">אין שורות</td></tr>';
        d.rows.forEach(function (g) {
            if (g.gap === 'חוסר') shortN++;
            if (g.gap === 'עודף' || g.gap === 'לא הוזמן') overN++;
            var df = num(g.diff_qty);
            h += '<tr><td><b>' + esc(g.descr || g.item_id || '') + '</b><div class="muted">' + esc(g.item_id || '') + '</div></td><td>' + fmt(g.length_m, 1) + ' מ׳</td><td>' + esc(g.color || 'גולמי') + '</td>' +
                '<td>' + fmt(g.ordered_qty, 0) + '</td><td>' + fmt(g.received_qty, 0) + '</td>' +
                '<td class="' + (df < 0 ? 'neg' : df > 0 ? 'resv' : '') + '">' + (df > 0 ? '+' : '') + fmt(df, 0) + '</td>' +
                '<td>' + fmt(g.ordered_weight, 1) + '</td><td>' + fmt(g.received_weight, 1) + '</td><td><span class="badge ' + (GAP_CLS[g.gap] || '') + '">' + esc(g.gap) + '</span></td></tr>';
        });
        h += '</tbody></table></div>';
        h += '<div class="muted" style="margin-top:6px">' + (shortN ? shortN + ' שורות בחוסר' : 'אין חוסרים') + (overN ? ' · ' + overN + ' שורות בעודף או שלא הוזמנו' : '') +
            (info.cost_per_kg_ils != null ? ' · עלות לק״ג ₪' + fmt(info.cost_per_kg_ils, 2) + (info.cost_final ? ' (סופית)' : ' (זמנית)') : '') + '</div>';
        if (status === 'נסגר ידנית') {
            h += '<div class="card" style="background:#fef3c7;margin-top:10px"><b>נסגרה ידנית</b>' + (info.closed_by ? ' ע״י ' + esc(info.closed_by) : '') +
                (info.closed_at ? ' · ' + esc(dShort(info.closed_at)) : '') + '<div>' + esc(info.close_note || '') + '</div>' +
                (po.carried_to_po ? '<div>החוסרים עברו להזמנה <b>' + esc(po.carried_to_po) + '</b></div>' : '') + '</div>';
            return h + closeBtn();
        }
        if (status === 'התקבל חלקית') {
            h += '<div class="warn" style="margin-top:10px">סגירה ידנית: ההזמנה נסגרת עם מה שהגיע, ואי אפשר לקלוט ממנה יותר. כל עלויות ההובלה, המכס והנוספות נטענות על מה שהגיע, והעלות לק״ג הופכת לסופית.</div>' +
                field('למה סוגרים (חובה)', '<textarea id="klilPurCloseNote" rows="2" style="width:100%;box-sizing:border-box" placeholder="למשל: הספק לא ישלים את החוסר" onchange="KlilPurchase.closeNote(this.value)">' + esc(d.note || '') + '</textarea>');
            var b = st.busy ? ' disabled' : '';
            return h + '<div class="u-bar" style="margin-top:10px"><button class="u-btn org" onclick="KlilPurchase.doClose()"' + b + '>🔒 סגירה ידנית</button>' +
                (shortN ? '<button class="u-btn go" onclick="KlilPurchase.doCarry()"' + b + ' title="סוגר את ההזמנה ופותח הזמנת רכש חדשה לאותו ספק רק עם השורות החסרות">➡️ העבר חוסרים להזמנה חדשה</button>' : '') +
                '<button class="u-btn" onclick="KlilPurchase.close()"' + b + '>ביטול</button>' + (st.busy ? '<span class="muted">שומר…</span>' : '') + '</div>';
        }
        return h + closeBtn();
    }
    async function doClose() {
        var d = st.dlg; if (!d || d.kind !== 'gaps' || st.busy) return;
        var el = document.getElementById('klilPurCloseNote'); if (el && el.value.trim()) d.note = el.value;
        var note = String(d.note || '').trim();
        if (note.length < 3) { toast('צריך לכתוב למה סוגרים את ההזמנה', 'error'); return; }
        if (!window.confirm('לסגור את ' + d.no + ' ידנית? אחרי הסגירה אי אפשר לקלוט ממנה יותר.')) return;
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
        var n = d.rows.filter(function (g) { return g.gap === 'חוסר'; }).length;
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
    function printPo(no) {
        var po = poByNumber(no); if (!po) { toast('ההזמנה לא נמצאה', 'error'); return; }
        var rows = (po.items || []).map(function (it) {
            return '<tr><td><b>' + esc(it.cat || it.itemId || '') + '</b><div>' + esc(it.desc || '') + '</div></td>' +
                '<td class="col">' + esc(it.color || 'גולמי') + '</td><td>' + fmt(it.length || 6, 1) + ' מ׳</td><td><b>' + fmt(it.qty, 0) + '</b></td>' +
                '<td>' + priceText(it, po.currency) + '</td></tr>';
        }).join('');
        var html = '<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="UTF-8"><title>הזמנת רכש ' + esc(po.po_number) + '</title><style>' +
            'body{font-family:Arial,sans-serif;margin:24px;color:#0f172a}h1{color:#002060;margin:0 0 4px;font-size:24px}' +
            '.top{display:flex;justify-content:space-between;border-bottom:3px solid #002060;padding-bottom:10px;margin-bottom:14px}' +
            '.num{font-size:28px;font-weight:bold;color:#002060}.meta{display:grid;grid-template-columns:repeat(2,1fr);gap:6px 24px;font-size:15px;margin-bottom:14px}' +
            'table{width:100%;border-collapse:collapse;font-size:15px}th{background:#002060;color:#fff;padding:8px;text-align:right}td{padding:7px 8px;border-bottom:1px solid #cbd5e1}' +
            '.col{font-weight:bold;font-size:17px}.tot{margin-top:12px;font-size:17px;text-align:left}@media print{.noprint{display:none}}</style></head><body>' +
            '<div class="top"><div><h1>קליל גולן</h1><div>הזמנת רכש</div></div><div class="num">' + esc(po.po_number) + '</div></div>' +
            '<div class="meta"><div>ספק: <b>' + esc(po.supplier_name || '') + '</b></div><div>תאריך: <b>' + esc(dShort(po.order_date)) + '</b></div>' +
            '<div>אספקה צפויה: <b>' + esc(dShort(po.expected_date) || '—') + '</b></div><div>מטבע: <b>' + esc(po.currency) + '</b></div></div>' +
            '<table><thead><tr><th>פרופיל</th><th>צבע</th><th>אורך</th><th>מוטות</th><th>מחיר</th></tr></thead><tbody>' + rows + '</tbody></table>' +
            '<div class="tot">סה״כ <b>' + fmt(poQty(po), 0) + '</b> מוטות' + (po.total_amount != null ? ' · <b>' + money(po.total_amount, po.currency) + '</b>' : '') + '</div>' +
            (po.notes ? '<div style="margin-top:10px">הערה: <b>' + esc(po.notes) + '</b></div>' : '') +
            '<div class="noprint" style="margin-top:20px"><button onclick="window.print()" style="padding:10px 18px;font-size:16px">🖨️ הדפס / שמור PDF</button></div></body></html>';
        var w = window.open('', '_blank');
        if (!w) { toast('הדפדפן חסם חלון חדש. צריך לאפשר חלונות קופצים לאתר.', 'error'); return; }
        w.document.open(); w.document.write(html); w.document.close();
    }

    // ---------- עיצוב ----------
    function injectCss() {
        if (document.getElementById('klilPurchaseCss')) return;
        var s = document.createElement('style'); s.id = 'klilPurchaseCss';
        var P = '.klil-pur';
        s.textContent = [
            P + '{direction:rtl}',
            P + ' .u-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}',
            P + ' .u-btn{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:7px 12px;font-size:0.88rem;cursor:pointer;color:#0f172a;font-family:inherit}',
            P + ' .u-btn.on{background:#002060;color:#fff;border-color:#002060;font-weight:bold}',
            P + ' .u-btn.go{background:#15803d;color:#fff;border-color:#15803d;font-weight:bold}',
            P + ' .u-btn.org{background:#c2410c;color:#fff;border-color:#c2410c;font-weight:bold}',
            P + ' .u-btn.del{color:#b91c1c;border-color:#fecaca}',
            P + ' .u-btn.sm{padding:4px 9px;font-size:0.8rem}',
            P + ' .u-btn[disabled]{opacity:.5;cursor:default}',
            P + ' input,' + P + ' select,' + P + ' textarea{padding:6px 8px;border:1px solid #94a3b8;border-radius:7px;font-size:0.9rem;font-family:inherit}',
            P + ' table{width:100%;border-collapse:collapse;font-size:0.86rem;background:#fff}',
            P + ' th{background:#002060;color:#fff;padding:7px 6px;text-align:right;white-space:nowrap}',
            P + ' td{padding:6px;border-bottom:1px solid #eef2f7;vertical-align:middle}',
            P + ' .badge{border-radius:10px;padding:2px 9px;font-size:0.78rem;white-space:nowrap;background:#f1f5f9;color:#334155}',
            P + ' .b-draft{background:#f1f5f9}' + P + ' .b-sent{background:#fef3c7;color:#92400e}' + P + ' .b-way{background:#e0e7ff;color:#1e3a8a}',
            P + ' .b-part{background:#ede9fe;color:#5b21b6}' + P + ' .b-ok{background:#dcfce7;color:#166534}' + P + ' .b-closed{background:#fef3c7;color:#92400e}' + P + ' .b-no-strong{background:#fee2e2;color:#b91c1c;font-weight:bold}' + P + ' .b-no{color:#64748b;text-decoration:line-through}',
            P + ' .card{background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:12px;margin-bottom:12px}',
            P + ' .muted{color:#64748b;font-size:0.8rem}' + P + ' .late{color:#b91c1c;font-weight:bold}' + P + ' .num{font-weight:bold;color:#002060}',
            P + ' .empty{padding:14px;text-align:center;color:#64748b}' + P + ' .wrap{overflow-x:auto}',
            P + ' .warn{background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;border-radius:8px;padding:7px 10px;font-size:0.85rem;margin:8px 0}',
            P + ' .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px 12px;margin-bottom:10px}',
            P + ' .grid label{display:flex;flex-direction:column;gap:3px;font-size:0.82rem;color:#334155}',
            P + ' .free{color:#166534;font-weight:bold}' + P + ' .resv{color:#9a3412;font-weight:bold}' + P + ' .neg{color:#b91c1c;font-weight:bold}',
            P + ' h4{margin:10px 0 6px;color:#002060}',
            '#klilPurDlg{position:fixed;inset:0;z-index:1000006;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:14px}',
            '#klilPurDlg .box{background:#f8fafc;border-radius:12px;max-width:980px;width:100%;max-height:92vh;overflow:auto;padding:16px;box-shadow:0 20px 50px rgba(0,0,0,.3)}',
            '#klilPurDlg h3{margin:0 0 10px;color:#002060}',
            '#klilOrderPurchase{margin-top:12px}'
        ].join('\n');
        document.head.appendChild(s);
    }
    function badge(s) {
        var cls = { 'טיוטה': 'b-draft', 'נשלח לספק': 'b-sent', 'אושר ע"י ספק': 'b-sent', 'בדרך': 'b-way', 'התקבל חלקית': 'b-part', 'התקבל': 'b-ok', 'נסגר ידנית': 'b-closed', 'בוטל': 'b-no', 'יצא': 'b-ok', 'פעיל': 'b-sent', 'נוצל': 'b-ok', 'שוחרר': 'b-no' }[s] || '';
        return '<span class="badge ' + cls + '">' + esc(s || '') + '</span>';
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
    function poTable(list) {
        if (!list.length) return '<div class="empty">אין הזמנות רכש</div>';
        var h = '<div class="wrap"><table><thead><tr><th>הזמנה</th><th>ספק</th><th>סוג</th><th>סטטוס</th><th>הוזמן</th><th>צפוי</th><th>ללקוח</th><th>מוטות</th><th>סכום</th><th>עלות לק״ג</th><th></th></tr></thead><tbody>';
        list.forEach(function (po) {
            var open = OPEN.indexOf(po.status) >= 0, got = poGot(po), received = got > 0;
            var statusCell = (open && !received)
                ? '<select onchange="KlilPurchase.setStatus(\'' + jsq(po.po_number) + '\', this.value)">' +
                  SETTABLE.map(function (s) { return '<option' + (s === po.status ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select>'
                : badge(po.status);
            var perKg = po.cost_per_kg_ils != null ? '₪' + fmt(po.cost_per_kg_ils, 2) : '—';
            if (po.cost_per_kg_ils != null) perKg += po.cost_final ? '<div class="muted">סופי</div>' : '<div class="muted">זמני</div>';
            var links = (po.parent_po_number ? '<div class="muted">המשך של ' + esc(po.parent_po_number) + '</div>' : '') +
                (po.carried_to_po ? '<div class="muted">חוסרים עברו ל-' + esc(po.carried_to_po) + '</div>' : '');
            h += '<tr><td class="num">' + esc(po.po_number) + links + '</td><td>' + esc(po.supplier_name || '') + '</td><td>' + originLabel(po.po_type) + '</td>' +
                '<td>' + statusCell + '</td><td>' + esc(dShort(po.order_date)) + '</td>' +
                '<td class="' + (isLate(po) ? 'late' : '') + '">' + esc(dShort(po.expected_date) || '—') + (isLate(po) ? '<div class="late">באיחור</div>' : '') + '</td>' +
                '<td>' + esc(po.customer_order_number || '') + '</td>' +
                '<td>' + fmt(poQty(po), 0) + (got ? '<div class="muted">התקבל ' + fmt(got, 0) + '</div>' : '') + '</td>' +
                '<td>' + (po.total_amount != null ? money(po.total_amount, po.currency) : '—') + (po.landed_cost_ils != null ? '<div class="muted">נחתת ₪' + fmt(po.landed_cost_ils, 0) + '</div>' : '') + '</td>' +
                '<td>' + perKg + '</td><td style="white-space:nowrap">' +
                (po.status !== 'בוטל' ? '<button class="u-btn sm" title="עריכה" onclick="KlilPurchase.editPo(\'' + jsq(po.po_number) + '\')">✏️</button> ' : '') +
                (open ? '<button class="u-btn sm go" onclick="KlilPurchase.receive(\'' + jsq(po.po_number) + '\')">📥 קליטה</button> ' : '') +
                (received ? '<button class="u-btn sm' + (po.status === 'התקבל חלקית' ? ' org' : '') + '" onclick="KlilPurchase.gaps(\'' + jsq(po.po_number) + '\')">📋 פערים</button> ' : '') +
                '<button class="u-btn sm" onclick="KlilPurchase.print(\'' + jsq(po.po_number) + '\')">🖨️</button></td></tr>';
        });
        return h + '</tbody></table></div>';
    }
    function suppliersHtml() {
        var h = '<div class="u-bar"><button class="u-btn go" onclick="KlilPurchase.supplier()">➕ ספק חדש</button></div>';
        if (!st.suppliers.length) return h + '<div class="empty">אין ספקים</div>';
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
        var h = '<div class="u-bar">' +
            '<button class="u-btn' + (st.view === 'open' ? ' on' : '') + '" onclick="KlilPurchase.view(\'open\')">פתוחות (' + openCount + ')</button>' +
            '<button class="u-btn' + (st.view === 'all' ? ' on' : '') + '" onclick="KlilPurchase.view(\'all\')">כל הזמנות הרכש</button>' +
            '<button class="u-btn' + (st.view === 'suppliers' ? ' on' : '') + '" onclick="KlilPurchase.view(\'suppliers\')">ספקים</button>' +
            '<button class="u-btn' + (st.view === 'stock' ? ' on' : '') + '" onclick="KlilPurchase.view(\'stock\')">מלאי: במחסן / שמור / פנוי</button>' +
            '<button class="u-btn go" onclick="KlilPurchase.newPo()">➕ הזמנת רכש חדשה</button>' +
            '<input type="text" placeholder="חיפוש" value="' + esc(st.q) + '" oninput="KlilPurchase.search(this.value)" style="min-width:170px">' +
            '<button class="u-btn" onclick="KlilPurchase.refresh()">🔄</button></div>';
        if (lateCount && st.view === 'open') h += '<div class="warn">' + lateCount + ' הזמנות רכש עברו את תאריך האספקה הצפוי.</div>';
        if (st.error) h += '<div class="warn">' + esc(st.error) + '</div>';
        if (st.loading && !st.loaded) h += '<div class="empty">טוען…</div>';
        else if (st.view === 'suppliers') h += suppliersHtml();
        else if (st.view === 'stock') h += stockHtml();
        else {
            var q = st.q.trim().toLowerCase();
            var list = st.pos.filter(function (p) {
                if (st.view === 'open' && OPEN.indexOf(p.status) < 0) return false;
                return !q || [p.po_number, p.supplier_name, p.customer_order_number, p.status].join(' ').toLowerCase().indexOf(q) >= 0;
            });
            if (st.view === 'open') list.sort(function (a, b) { return String(a.expected_date || '9999').localeCompare(String(b.expected_date || '9999')); });
            h += poTable(list);
        }
        root.innerHTML = h;
        if (box) box.scrollTop = y;
    }

    // ---------- בחלון ההזמנה ----------
    function orderPanelHtml(no) {
        var o = st.ord;
        var h = '<div class="card klil-pur" id="klilOrderPurchase" data-order="' + esc(no) + '">' +
            '<div class="u-bar" style="justify-content:space-between;margin-bottom:6px"><b style="color:#002060">📦 מלאי, רכש ויציאה להזמנה הזו</b><span>' +
            '<button class="u-btn sm" onclick="KlilPurchase.newPo(\'' + jsq(no) + '\')">🛒 הזמנת רכש מקומית</button> ' +
            '<button class="u-btn sm" onclick="KlilPurchase.reserve(\'' + jsq(no) + '\')">📌 שמירת מלאי</button> ' +
            '<button class="u-btn sm org" onclick="KlilPurchase.ship(\'' + jsq(no) + '\')">🚚 יציאה ללקוח</button></span></div>';
        if (o.error) return h + '<div class="warn">' + esc(o.error) + '</div></div>';
        if (!o.loaded) return h + '<div class="muted">טוען…</div></div>';
        var active = o.res.filter(function (r) { return r.status === 'פעיל'; });
        h += '<h4>שמירות (' + active.length + ' פעילות)</h4>' + resTable(o.res, false);
        h += '<h4>הזמנות רכש להזמנה</h4>';
        if (!o.pos.length) h += '<div class="empty">אין</div>';
        else h += '<div class="wrap"><table><thead><tr><th>הזמנה</th><th>ספק</th><th>סטטוס</th><th>צפוי</th><th>מוטות</th></tr></thead><tbody>' +
            o.pos.map(function (p) {
                return '<tr><td class="num">' + esc(p.po_number) + '</td><td>' + esc(p.supplier_name || '') + '</td><td>' + badge(p.status) + '</td>' +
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
    function injectOrderPanel(force) {
        var ov = document.getElementById('largeOrderViewEditOverlay');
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
        });
        obs.observe(document.body, { childList: true, subtree: true });
    }

    // ---------- חלונות ----------
    function renderDlg() {
        var el = document.getElementById('klilPurDlg');
        if (!st.dlg) { if (el) el.remove(); return; }
        injectCss();
        if (!el) {
            el = document.createElement('div'); el.id = 'klilPurDlg';
            el.onclick = function (e) { if (e.target === el && !st.busy) { st.dlg = null; renderDlg(); } };
            document.body.appendChild(el);
        }
        var k = st.dlg.kind;
        var inner = k === 'supplier' ? supplierHtml() : k === 'po' ? poHtml() : k === 'recv' ? recvHtml() : k === 'reserve' ? reserveHtml() : k === 'gaps' ? gapsHtml() : shipHtml();
        var focusId = document.activeElement && document.activeElement.id;
        el.innerHTML = '<div class="box klil-pur">' + inner + '</div>';
        if (focusId) { var f = document.getElementById(focusId); if (f) try { f.focus(); } catch (e) {} }
    }
    function busyBtns(saveLabel, saveFn, cls) {
        var b = st.busy ? ' disabled' : '';
        return '<div class="u-bar" style="margin-top:10px"><button class="u-btn ' + (cls || 'go') + '" onclick="KlilPurchase.' + saveFn + '()"' + b + '>' + saveLabel + '</button>' +
            '<button class="u-btn" onclick="KlilPurchase.close()"' + b + '>ביטול</button>' + (st.busy ? '<span class="muted">שומר…</span>' : '') + '</div>';
    }
    function field(label, inner) { return '<label>' + label + inner + '</label>'; }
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
            '</div>' + field('הערות', '<textarea rows="2" style="width:100%;box-sizing:border-box" onchange="KlilPurchase.set(\'s.notes\', this.value)">' + esc(s.notes || '') + '</textarea>') +
            busyBtns('✅ שמור ספק', 'saveSupplier');
    }
    function poHtml() {
        var d = st.dlg, p = d.p, c = poCalc(p), locked = d.locked;
        var sups = st.suppliers.filter(function (s) { return s.active !== false || Number(s.id) === Number(p.supplier_id); });
        var h = '<h3>' + (p.id ? 'הזמנת רכש ' + esc(p.po_number) : 'הזמנת רכש חדשה') + '</h3>';
        if (p.parent_po_number) h += '<div class="muted" style="margin-bottom:6px">המשך של ' + esc(p.parent_po_number) + ' (שורות שחסרו שם)</div>';
        if (locked) h += '<div class="warn">כבר נקלטה סחורה מההזמנה הזו: אפשר לעדכן תאריך, שער ועלויות, אבל לא פריטים.</div>';
        h += '<div class="grid">' +
            field('ספק', '<select onchange="KlilPurchase.set(\'p.supplier_id\', this.value)"><option value="">בחר ספק</option>' +
                sups.map(function (s) { return '<option value="' + Number(s.id) + '"' + (Number(s.id) === Number(p.supplier_id) ? ' selected' : '') + '>' + esc(s.name) + ' (' + originLabel(s.origin) + ')</option>'; }).join('') + '</select>') +
            field('סוג', '<select onchange="KlilPurchase.set(\'p.po_type\', this.value)"' + (locked ? ' disabled' : '') + '><option value="local"' + (p.po_type === 'local' ? ' selected' : '') + '>מקומי</option><option value="abroad"' + (p.po_type === 'abroad' ? ' selected' : '') + '>חו"ל</option></select>') +
            field('מטבע', '<select onchange="KlilPurchase.set(\'p.currency\', this.value)">' + ['ILS', 'USD', 'EUR'].map(function (x) { return '<option' + (p.currency === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select>') +
            (p.currency !== 'ILS' ? field('שער ל-₪', inp('p.exchange_rate', p.exchange_rate, 'number', ' step="0.0001" min="0"')) : '') +
            field('תאריך אספקה צפוי', inp('p.expected_date', p.expected_date || '', 'date')) +
            (p.po_type === 'local' ? field('להזמנת לקוח (לא חובה)', '<input list="klilPurOrders" value="' + esc(p.customer_order_number || '') + '" onchange="KlilPurchase.set(\'p.customer_order_number\', this.value)"' + (locked ? ' disabled' : '') + '>' +
                '<datalist id="klilPurOrders">' + orders().filter(function (x) { return !x.deletedAt && !x.deleted; }).slice(-80).reverse().map(function (x) {
                    return '<option value="' + esc(x.orderNumber) + '">' + esc(orderCustomer(x)) + '</option>'; }).join('') + '</datalist>') : '') +
            '</div>';
        if (p.po_type === 'local' && p.customer_order_number) h += '<div class="muted" style="margin-bottom:6px">מה שייקלט מההזמנה הזו יישמר אוטומטית להזמנה ' + esc(p.customer_order_number) + '.</div>';
        // פריטים
        h += '<div class="wrap"><table><thead><tr><th>פרופיל</th><th>כמות</th><th>אורך</th><th>צבע (ריק = גולמי)</th><th>מחיר (' + esc(p.currency) + ')</th><th>ק״ג (תיאורטי)</th><th></th></tr></thead><tbody>';
        if (!p.items.length) h += '<tr><td colspan="7" class="empty">עוד אין פריטים. מוסיפים מהקטלוג למטה.</td></tr>';
        p.items.forEach(function (it, i) {
            var dis = locked ? ' disabled' : '';
            h += '<tr><td><b>' + esc(it.cat || it.itemId) + '</b><div class="muted">' + esc(it.itemId) + ' · ' + esc(it.desc || '') + '</div></td>' +
                '<td><input type="number" min="0" step="1" style="width:80px" value="' + esc(it.qty) + '" onchange="KlilPurchase.item(' + i + ',\'qty\',this.value)"' + dis + '></td>' +
                '<td><input type="number" min="1" step="0.5" style="width:70px" value="' + esc(it.length || 6) + '" onchange="KlilPurchase.item(' + i + ',\'length\',this.value)"' + dis + '></td>' +
                '<td><input type="text" style="width:110px" value="' + esc(it.color || '') + '" onchange="KlilPurchase.item(' + i + ',\'color\',this.value)"' + dis + '></td>' +
                '<td style="white-space:nowrap"><input type="number" min="0" step="0.001" style="width:80px" value="' + esc(it.price == null ? '' : it.price) + '" onchange="KlilPurchase.item(' + i + ',\'price\',this.value)"' + dis + '>' +
                ' <select onchange="KlilPurchase.item(' + i + ',\'ptype\',this.value)"' + dis + '><option value="unit"' + (it.ptype !== 'kg' ? ' selected' : '') + '>למוט</option><option value="kg"' + (it.ptype === 'kg' ? ' selected' : '') + '>לק״ג</option></select></td>' +
                '<td>' + fmt(lineKg(it), 1) + '</td>' +
                '<td>' + (locked ? '' : '<button class="u-btn sm del" onclick="KlilPurchase.removeItem(' + i + ')">✕</button>') + '</td></tr>';
        });
        h += '</tbody></table></div>';
        if (!locked) {
            h += '<div class="u-bar" style="margin-top:8px"><input id="klilPurAdd" list="klilPurCat" placeholder="הוסף פרופיל: מספר, מק״ט או שם" style="min-width:300px" onchange="KlilPurchase.addItem(this.value)">' +
                '<datalist id="klilPurCat">' + catalog().filter(function (x) { return !x.inactive; }).map(function (x) { return '<option value="' + esc(catLabel(x)) + '"></option>'; }).join('') + '</datalist>' +
                (catalog().length ? '' : '<span class="muted">הקטלוג עוד לא נטען בדף</span>') + '</div>';
        }
        // עלויות
        h += '<div class="grid" style="margin-top:10px">' +
            (c.priced ? field('סכום ההזמנה', '<input disabled value="' + esc(money(c.total, p.currency)) + '">')
                      : field('סכום ההזמנה (' + esc(p.currency) + ')', inp('p.total_amount', p.total_amount, 'number', ' step="0.01" min="0"'))) +
            field('הובלה (₪)', inp('p.freight_cost', p.freight_cost, 'number', ' step="0.01" min="0"')) +
            field('מכס (₪)', inp('p.customs_cost', p.customs_cost, 'number', ' step="0.01" min="0"')) +
            field('עלויות נוספות (₪)', inp('p.other_costs', p.other_costs, 'number', ' step="0.01" min="0"')) +
            '</div>';
        h += '<div class="card" style="background:#f1f5f9"><b>' + fmt(p.items.reduce(function (t, x) { return t + num(x.qty); }, 0), 0) + ' מוטות · ' + fmt(c.kg, 1) + ' ק״ג תיאורטי</b>' +
            (c.landed ? ' · עלות נחתת משוערת <b>₪' + fmt(c.landed, 0) + '</b>' + (c.perKg ? ' · <b>₪' + fmt(c.perKg, 2) + ' לק״ג</b> (לפי משקל תיאורטי)' : '') : '') +
            '<div class="muted">העלות לק״ג הסופית מחושבת בקליטה לפי המשקל בפועל.</div></div>';
        h += field('הערות', '<textarea rows="2" style="width:100%;box-sizing:border-box" onchange="KlilPurchase.set(\'p.notes\', this.value)">' + esc(p.notes || '') + '</textarea>');
        return h + busyBtns(p.id ? '✅ שמור שינויים' : '✅ פתח הזמנת רכש', 'savePo');
    }
    function recvHtml() {
        var d = st.dlg, po = poByNumber(d.no);
        if (!po) return '<div class="warn">ההזמנה לא נמצאה</div><button class="u-btn" onclick="KlilPurchase.close()">סגור</button>';
        var got = receivedPerLine(po);
        var h = '<h3>📥 קליטה: ' + esc(po.po_number) + '</h3><div class="muted" style="margin-bottom:8px">' + esc(po.supplier_name || '') + ' · ' + originLabel(po.po_type) +
            (po.customer_order_number ? ' · נשמר אוטומטית להזמנה <b>' + esc(po.customer_order_number) + '</b>' : '') + '</div>';
        h += '<div class="wrap"><table><thead><tr><th>פרופיל</th><th>צבע</th><th>הוזמן</th><th>כבר התקבל</th><th>מתקבל עכשיו</th><th>משקל בפועל</th></tr></thead><tbody>';
        (po.items || []).forEach(function (it, i) {
            var left = Math.max(0, num(it.qty) - num(got[i]));
            var theo = lineKg({ itemId: it.itemId, qty: num(d.qty[i]), length: it.length });
            h += '<tr><td><b>' + esc(it.cat || it.itemId || '') + '</b><div class="muted">' + esc(it.desc || '') + ' · ' + fmt(it.length || 6, 1) + ' מ׳</div></td>' +
                '<td><b>' + esc(it.color || 'גולמי') + '</b></td><td>' + fmt(it.qty, 0) + '</td><td>' + fmt(got[i] || 0, 0) + '</td>' +
                '<td>' + (left > 0 ? '<input type="number" min="0" max="' + left + '" step="1" style="width:80px" value="' + esc(d.qty[i]) + '" onchange="KlilPurchase.dlgQty(' + i + ',this.value)">' : '✓') + '</td>' +
                '<td>' + (left > 0 ? '<input type="number" min="0" step="0.1" style="width:90px" value="' + esc(d.kg[i] || '') + '" placeholder="' + (theo ? fmt(theo, 1) : '') + '" onchange="KlilPurchase.dlgKg(' + i + ',this.value)"> ק״ג' : '') + '</td></tr>';
        });
        h += '</tbody></table></div>';
        if (num(po.received_weight) > 0 || (po.received_items || []).length) h += '<div class="muted" style="margin-top:6px">נקלט עד עכשיו: ' + fmt(po.received_weight, 1) + ' ק״ג' +
            (po.cost_per_kg_ils != null ? ' · עלות לק״ג נוכחית ₪' + fmt(po.cost_per_kg_ils, 2) : '') + '</div>';
        h += '<div class="warn">חשוב לרשום משקל בפועל: לפיו מחושבת העלות לק״ג. העלות לק״ג זמנית עד שההזמנה מתקבלת במלואה או נסגרת ידנית.</div>';
        return h + busyBtns('✅ קלוט', 'doReceive');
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
        var shipped = shippedPerLine(o.orderNumber), tu = 0;
        var h = '<h3>🚚 יציאה ללקוח: ' + esc(o.orderNumber) + '</h3><div class="muted" style="margin-bottom:8px">' + esc(orderCustomer(o)) +
            ' · אפשר להוציא רק חלק. המלאי יורד עכשיו, והשמירות של ההזמנה מנוצלות קודם.</div>';
        if (!st.availLoaded) h += '<div class="muted">טוען מלאי…</div>';
        h += '<div class="wrap"><table><thead><tr><th>פרופיל</th><th>אורך</th><th>ממלאי</th><th>בהזמנה</th><th>כבר יצא</th><th>זמין להזמנה</th><th>יוצא עכשיו</th><th>משקל (לא חובה)</th></tr></thead><tbody>';
        (o.items || []).forEach(function (it, i) {
            var stt = d.state[i], c = stt === 'raw' ? '' : lineColor(o, it), len = num(it.length) || 6;
            var a = availRow(it.itemId, len, stt, c);
            var can = (a ? num(a.available) : 0) + ownReserved(o.orderNumber, it.itemId, len, stt, c);
            var left = Math.max(0, num(it.qty) - num(shipped[i])), q = num(d.qty[i]);
            tu += q;
            var theo = num(it.qty) ? num(it.weight) * q / num(it.qty) : 0;
            h += '<tr><td><b>' + esc(it.cat || it.itemId) + '</b><div class="muted">' + esc(it.desc || '') + '</div></td><td>' + fmt(len, 1) + ' מ׳</td>' +
                '<td>' + stateSelect(i, o, it, stt) + '</td><td>' + fmt(it.qty, 0) + '</td><td>' + fmt(shipped[i] || 0, 0) + '</td>' +
                '<td class="' + (can >= q ? 'free' : 'neg') + '">' + fmt(can, 0) + '</td>' +
                '<td>' + (left > 0 ? '<input type="number" min="0" max="' + left + '" step="1" style="width:80px" value="' + esc(q) + '" onchange="KlilPurchase.dlgQty(' + i + ',this.value)">' : '✓') + '</td>' +
                '<td>' + (left > 0 ? '<input type="number" min="0" step="0.1" style="width:90px" value="' + esc(d.kg[i] || '') + '" placeholder="' + (theo ? fmt(theo, 1) : '') + '" onchange="KlilPurchase.dlgKg(' + i + ',this.value)"> ק״ג' : '') + '</td></tr>';
        });
        h += '</tbody></table></div>';
        var short = (o.items || []).some(function (it, i) {
            var stt = d.state[i], c = stt === 'raw' ? '' : lineColor(o, it), len = num(it.length) || 6, a = availRow(it.itemId, len, stt, c);
            return num(d.qty[i]) > (a ? num(a.available) : 0) + ownReserved(o.orderNumber, it.itemId, len, stt, c);
        });
        if (short) h += '<div class="warn">בחלק מהשורות אין מספיק מלאי. השרת לא ירשום יציאה שאין לה מלאי.</div>';
        h += '<div class="muted" style="margin-top:6px"><b>' + fmt(tu, 0) + '</b> מוטות · רישום פנימי, לא תעודת משלוח רשמית</div>';
        return h + busyBtns('✅ רשום יציאה', 'doShip', 'org');
    }

    // ---------- API ----------
    function setPath(path, v) {
        var d = st.dlg; if (!d) return;
        var parts = path.split('.'), obj = d[parts[0]];
        if (!obj) return;
        obj[parts[1]] = v;
        if (d.kind === 'po' && parts[1] === 'supplier_id') {
            var s = supplierById(v);
            if (s) { if (!d.locked) d.p.po_type = s.origin; d.p.currency = s.currency || 'ILS'; }
            if (d.p.po_type !== 'local') d.p.customer_order_number = '';
        }
        if (d.kind === 'po' && parts[1] === 'po_type' && v !== 'local') d.p.customer_order_number = '';
        if (d.kind === 'po' && parts[1] === 'customer_order_number') { var o = findOrder(v); if (o) d.p.customer_order_number = o.orderNumber; }
        renderDlg();
    }
    window.KlilPurchase = {
        __init: true,
        refresh: refresh, loadAvail: loadAvail, reservedFor: reservedFor,
        view: function (v) { st.view = v; renderTab(); if (v === 'stock') loadAvail(); },
        search: function (v) {
            st.q = v; renderTab();
            var i = document.querySelector('#mgrTabPurchase .u-bar input[type=text]');
            if (i) { i.focus(); i.setSelectionRange(v.length, v.length); }
        },
        supplier: openSupplier, saveSupplier: saveSupplier,
        newPo: function (orderNo) { openPo(null, orderNo || null); },
        editPo: function (no) { openPo(no); }, savePo: savePo, setStatus: setStatus,
        receive: openReceive, doReceive: doReceive, print: printPo,
        gaps: openGaps, doClose: doClose, doCarry: doCarry, closeNote: function (v) { if (st.dlg && st.dlg.kind === 'gaps') st.dlg.note = v; },
        reserve: openReserve, doReserve: doReserve, release: release,
        ship: openShip, doShip: doShip,
        close: function () { if (!st.busy) { st.dlg = null; renderDlg(); } },
        set: setPath,
        item: function (i, k, v) {
            var d = st.dlg; if (!d || d.kind !== 'po' || d.locked) return;
            var it = d.p.items[i]; if (!it) return;
            it[k] = (k === 'color' || k === 'ptype') ? v : (v === '' ? '' : num(v));
            renderDlg();
        },
        addItem: function (text) {
            var d = st.dlg; if (!d || d.kind !== 'po' || d.locked) return;
            var c = findCat(text);
            if (!c) { toast('הפרופיל לא נמצא בקטלוג', 'error'); return; }
            d.p.items.push({ itemId: c.id, cat: c.cat, desc: c.desc, qty: '', length: 6, color: '', price: '', ptype: 'unit' });
            renderDlg();
            var a = document.getElementById('klilPurAdd'); if (a) { a.value = ''; a.focus(); }
        },
        removeItem: function (i) { var d = st.dlg; if (d && d.kind === 'po' && !d.locked) { d.p.items.splice(i, 1); renderDlg(); } },
        dlgQty: function (i, v) { if (st.dlg) { st.dlg.qty[i] = Math.max(0, Math.floor(num(v))); renderDlg(); } },
        dlgKg: function (i, v) { if (st.dlg) { st.dlg.kg[i] = num(v); renderDlg(); } },
        dlgState: function (i, v) { if (st.dlg && st.dlg.state) { st.dlg.state[i] = v === 'raw' ? 'raw' : 'painted'; renderDlg(); } },
        forOrder: function () { return st.ord; },
        _state: st
    };

    function boot() { wrapSwitch(); ensureTab(); wrapOrderView(); watchOrderView(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
    window.addEventListener('load', function () { setTimeout(boot, 0); });
})(window, document);
