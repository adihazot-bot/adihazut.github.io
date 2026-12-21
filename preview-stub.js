// =========================================================================
// preview-stub.js — לתצוגה מקדימה בלבד (preview-admin.html).
// במקום supabase-config.js: אין חיבור לשרת, כל הנתונים לדוגמה ובדויים.
// שום דבר כאן לא נשמר ולא נשלח.
// =========================================================================
(function (window) {
    'use strict';
    window.SUPABASE_URL = '';
    window.SUPABASE_ANON_KEY = '';
    window.STORAGE_BASE_URL = '';
    window.KLIL_PREVIEW = true;
    // בתצוגה מקדימה בתוך מסגרת סגורה, גישה לאחסון הדפדפן זורקת שגיאה: מחליפים באחסון בזיכרון
    function memStore() {
        var m = {};
        return { getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
                 setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; },
                 clear: function () { m = {}; }, key: function (i) { return Object.keys(m)[i] || null; },
                 get length() { return Object.keys(m).length; } };
    }
    ['sessionStorage', 'localStorage'].forEach(function (n) {
        var ok = false;
        try { var st = window[n]; st.setItem('__klil_t', '1'); st.removeItem('__klil_t'); ok = true; } catch (e) {}
        if (!ok) { try { Object.defineProperty(window, n, { value: memStore(), configurable: true }); } catch (e) {} }
    });
    try { window.sessionStorage.setItem('klil_auth_admin_token_v1', 'PREVIEW'); } catch (e) {}

    var now = new Date();
    function iso(d) { var x = new Date(now.getTime() - d * 86400000); return x.toISOString(); }
    var J = function (x) { return JSON.parse(JSON.stringify(x)); };
    var admin = { id: 1, username: 'preview', fullName: 'יורם (תצוגה מקדימה)', isMaster: true, canManageProfiles: true, data: {} };
    var customers = [
        { id: 1, username: '0500000001', businessName: 'לקוח לדוגמה א׳', deliveryLocation: 'חולון', status: 'approved', active: true },
        { id: 2, username: '0500000002', businessName: 'לקוח לדוגמה ב׳', deliveryLocation: 'אשדוד', status: 'approved', active: true },
        { id: 3, username: '0500000003', businessName: 'לקוח חדש לאישור', deliveryLocation: 'באר שבע', status: 'pending', active: false }
    ];
    var line = function (id, cat, desc, qty, w6, color, price) { return { itemId: id, cat: cat, desc: desc, qty: qty, length: 6, color: color, weight: Math.round(qty * w6 * 10) / 10, unitPrice: price, customUnitPrice: price, note: '' }; };
    var orders = [
        { id: 12, order_number: 'KG-1012', order_seq: 1012, customer_username: '0500000001', business_name: 'לקוח לדוגמה א׳', delivery_location: 'חולון', default_color: 'עץ', status: 'לא טופל', revision: 1, created_at: iso(1), updated_at: iso(1), items: [line('66', 'KGP1044', '70X20X0.9', 200, 2.604, 'עץ', 34)], total_units: 200, total_weight: 520.8 },
        { id: 11, order_number: 'KG-1011', order_seq: 1011, customer_username: '0500000002', business_name: 'לקוח לדוגמה ב׳', delivery_location: 'אשדוד', default_color: 'לבן', status: 'בטיפול', revision: 1, created_at: iso(3), updated_at: iso(2), items: [line('12', 'KGP2000', '40X40X1.5', 60, 3.1, 'לבן', 28)], total_units: 60, total_weight: 186 },
        { id: 10, order_number: 'KG-1010', order_seq: 1010, customer_username: '0500000001', business_name: 'לקוח לדוגמה א׳', delivery_location: 'חולון', default_color: 'אפור', status: 'סופק', revision: 1, created_at: iso(8), updated_at: iso(5), items: [line('15', 'KGP1015', '100X50X1.5', 40, 7.2, 'אפור', 27)], total_units: 40, total_weight: 288 }
    ];
    var quotes = [
        { quote_number: 'QT-1002', status: 'פתוחה', business_name: 'לקוח לדוגמה ב׳', customer_username: '0500000002', created_at: iso(0), items: [line('12', 'KGP2000', '40X40X1.5', 120, 3.1, 'לבן', 28)], total_weight: 372, subtotal_before_vat: 10416, vat_amount: 1874.88, total_with_vat: 12290.88 },
        { quote_number: 'QT-1001', status: 'אושרה', order_number: 'KG-1012', business_name: 'לקוח לדוגמה א׳', customer_username: '0500000001', created_at: iso(2), items: [line('66', 'KGP1044', '70X20X0.9', 200, 2.604, 'עץ', 34)], total_weight: 520.8, subtotal_before_vat: 17707.2, vat_amount: 3187.3, total_with_vat: 20894.5 }
    ];
    var shops = [{ id: 1, code: 'GS', name: 'גלוסי' }, { id: 2, code: 'KL', name: 'קולורס' }, { id: 3, code: 'BR', name: 'ברקן' }];
    var paint = [{ dispatch_number: 'GS-1001', shop_id: 1, shop_name: 'גלוסי', order_number: 'KG-1012', customer_name: 'לקוח לדוגמה א׳', status: 'נשלח', sent_at: iso(1), total_units: 200, total_weight: 520.8, received_units: 0, received_weight: 0, received_items: [], items: [line('66', 'KGP1044', '70X20X0.9', 200, 2.604, 'עץ', 34)] }];
    var sups = [{ id: 1, name: 'ספק חו״ל לדוגמה', origin: 'abroad', currency: 'USD', active: true }, { id: 3, name: 'ספק מקומי לדוגמה', origin: 'local', currency: 'ILS', active: true }];
    var pos = [
        { id: 1, po_number: 'PO-1001', po_type: 'abroad', supplier_id: 1, supplier_name: 'ספק חו״ל לדוגמה', status: 'התקבל חלקית', currency: 'USD', exchange_rate: 3.7, order_date: iso(40).slice(0, 10), expected_date: iso(-10).slice(0, 10), items: [{ itemId: '66', cat: 'KGP1044', desc: '70X20X0.9', qty: 1000, length: 6, color: '', weight: 2604, price_per_kg: 3.2 }], received_items: [{ line: 0, qty: 800, weight: 2083 }], received_weight: 2083, total_amount: 8332.8, cost_per_kg_ils: 13.6, cost_final: false },
        { id: 2, po_number: 'PO-1002', po_type: 'local', supplier_id: 3, supplier_name: 'ספק מקומי לדוגמה', status: 'נשלח לספק', currency: 'ILS', order_date: iso(3).slice(0, 10), expected_date: iso(-4).slice(0, 10), customer_order_number: 'KG-1011', items: [{ itemId: '12', cat: 'KGP2000', desc: '40X40X1.5', qty: 60, length: 6, color: '', weight: 186, unit_price: 70 }], received_items: [], total_amount: 4200 }
    ];
    var avail = [
        { profile_id: '66', profile_desc: 'KGP1044 70X20X0.9', length_m: 6, state: 'raw', color: '', on_hand: 270, reserved: 20, available: 250 },
        { profile_id: '66', profile_desc: 'KGP1044 70X20X0.9', length_m: 6, state: 'painter', color: 'עץ', on_hand: 200, reserved: 0, available: 200 },
        { profile_id: '12', profile_desc: 'KGP2000 40X40X1.5', length_m: 6, state: 'painted', color: 'לבן', on_hand: 85, reserved: 60, available: 25 }
    ];
    var res = [{ id: 7, order_number: 'KG-1011', profile_id: '12', profile_desc: 'KGP2000 40X40X1.5', length_m: 6, state: 'painted', color: 'לבן', qty: 60, status: 'פעיל', source_ref: 'ידני' }];
    var stock = [
        { id: 1, created_at: iso(30), mtype: 'receipt', profile_id: '66', profile_desc: 'KGP1044 70X20X0.9', from_state: '', to_state: 'raw', to_color: '', qty: 470, length_m: 6, weight_kg: 1223.9, ref: 'PO-1001', note: '', admin_name: 'יורם' },
        { id: 2, created_at: iso(1), mtype: 'to_painter', profile_id: '66', profile_desc: 'KGP1044 70X20X0.9', from_state: 'raw', to_state: 'painter', to_color: 'עץ', qty: 200, length_m: 6, weight_kg: 520.8, ref: 'GS-1001', note: 'נשלח למצבעה', admin_name: 'יורם' },
        { id: 3, created_at: iso(10), mtype: 'receipt', profile_id: '12', profile_desc: 'KGP2000 40X40X1.5', from_state: '', to_state: 'painted', to_color: 'לבן', qty: 85, length_m: 6, weight_kg: 263.5, ref: 'פתיחה', note: '', admin_name: 'יורם' }
    ];
    var chat = [
        { id: 1, thread: '0500000001', from_user: '0500000001', from_name: 'לקוח לדוגמה א׳', text: 'שלום, מתי ההזמנה מגיעה?', created_at: iso(0), read: false }
    ];

    function rpc(name, a) {
        a = a || {};
        switch (name) {
            case 'klil_admin_whoami': return { ok: true, admin: J(admin) };
            case 'klil_admin_list_customers': return { ok: true, customers: J(customers) };
            case 'klil_admin_list_admins': return { ok: true, admins: [J(admin)] };
            case 'klil_orders_sigs': return { ok: true, rows: orders.map(function (o) { return { order_number: o.order_number, revision: o.revision, updated_at: o.updated_at, status: o.status, deleted_at: null }; }) };
            case 'klil_orders_get': return { ok: true, rows: J(orders.filter(function (o) { return (a.p_numbers || []).indexOf(o.order_number) >= 0; })) };
            case 'klil_chat_list': return { ok: true, rows: J(chat) };
            case 'klil_quotes_list': return { ok: true, rows: J(quotes) };
            case 'klil_paint_list': return { ok: true, rows: J(paint), shops: J(shops) };
            case 'klil_purchase_list': return { ok: true, suppliers: J(sups), pos: J(pos) };
            case 'klil_stock_available_list': return { ok: true, rows: J(avail), reservations: J(res) };
            case 'klil_stock_list': return { ok: true, movements: J(stock), settings: {}, lengths: {} };
            case 'klil_order_purchase': return { ok: true, reservations: J(res.filter(function (r) { return r.order_number === a.p_order; })), pos: J(pos.filter(function (p) { return p.customer_order_number === a.p_order; })) };
            case 'klil_order_shipments': return { ok: true, rows: [] };
            case 'klil_sales_orders': return { ok: true, rows: J(orders) };
            case 'klil_catalog_list': return { ok: true, rows: [], now: new Date().toISOString() };
            case 'klil_catalog_backup_status': return { ok: true, ids: [], noImg: [] };
            case 'klil_po_gaps': {
                var p = pos.find(function (x) { return x.po_number === a.p_po; }) || pos[0];
                return { ok: true, po: p.po_number, status: p.status, cost_per_kg_ils: p.cost_per_kg_ils, cost_final: !!p.cost_final,
                    rows: p.items.map(function (it, i) { var rq = p.received_items.filter(function (x) { return x.line === i; }).reduce(function (t, x) { return t + x.qty; }, 0);
                        return { item_id: it.itemId, descr: it.cat + ' ' + it.desc, length_m: it.length, color: it.color, ordered_qty: it.qty, received_qty: rq, diff_qty: rq - it.qty, ordered_weight: it.weight, received_weight: 2083, gap: rq < it.qty ? 'חוסר' : 'תקין' }; }) };
            }
            default:
                // בתצוגה מקדימה שום פעולה לא נשמרת
                if (/save|upsert|update|delete|send|receive|close|carry|reserve|release|ship|cancel|add|set_|convert|import|logout|mark_read/.test(name)) {
                    try { if (typeof showToast === 'function') showToast('תצוגה מקדימה: שום דבר לא נשמר.', 'info'); } catch (e) {}
                    return { ok: false, reason: 'preview' };
                }
                return { ok: true, rows: [] };
        }
    }
    function chain(result) {
        var c = {};
        ['select', 'eq', 'is', 'in', 'order', 'limit', 'gt', 'gte', 'lt', 'lte', 'neq', 'range', 'match', 'filter', 'single', 'maybeSingle', 'upsert', 'update', 'insert', 'delete'].forEach(function (k) { c[k] = function () { return c; }; });
        c.then = function (ok, bad) { return Promise.resolve(result).then(ok, bad); };
        return c;
    }
    var channel = function () { var ch = { on: function () { return ch; }, subscribe: function (cb) { try { cb && cb('CLOSED'); } catch (e) {} return ch; }, send: function () { return Promise.resolve('ok'); }, unsubscribe: function () {} }; return ch; };
    window.supabaseClient = {
        rpc: function (name, a) { return Promise.resolve({ data: rpc(name, a), error: null }); },
        from: function () { return chain({ data: [], error: null }); },
        channel: channel,
        removeChannel: function () {},
        storage: { from: function () { return { upload: function () { return Promise.resolve({ data: null, error: { message: 'preview' } }); }, getPublicUrl: function () { return { data: { publicUrl: '' } }; } }; } }
    };
})(window);
