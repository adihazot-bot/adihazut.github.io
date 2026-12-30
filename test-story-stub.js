// TEST PAGE ONLY. One sample customer with a long history for the customer timeline. Invented names, nothing real.
(function () {
  try { Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true }); } catch (e) {} // earlier runs left sample orders there
  var DAY = 864e5, now = Date.now(); function at(d, h) { return new Date(now - d * DAY + (h || 0) * 36e5).toISOString(); }
  function dd(d) { return at(d).slice(0, 10); }
  var it = [{ itemId: '95', cat: 'KGP1274', desc: 'דבל T מעוצב 120', color: '9006 מטאלי', qty: 12, length: 7, weight: 239.1, unitPrice: 25, unitType: 'kg', lineTotal: 5977.5 }, { itemId: '66', cat: 'KGP1044', desc: 'מלבן 70X20X0.9', color: '9006 מטאלי', qty: 35, length: 6, weight: 91.1, unitPrice: 25, unitType: 'kg', lineTotal: 2278 }];
  function ord(n, st, d, hist, tot, units, w, notes) { return { id: n, orderNumber: 'KG-9' + n, orderSeq: 9000 + n, customerUsername: 'cust3', businessName: 'אלומיניום לדוגמה 3', deliveryLocation: 'רחוב הדוגמה 3, שדרות', defaultColor: '9006 מטאלי', orderNotes: notes || '', supplierNotes: '', items: it, totalUnits: units, totalWeight: w, status: st, revision: 1, createdAt: at(d), updatedAt: at(d), statusHistory: hist, subtotalBeforeVat: tot / 1.18, vatAmount: tot - tot / 1.18, totalWithVat: tot }; }
  var orders = [
    ord(301, 'סופק', 40, [{ s: 'לא טופל', at: at(40) }, { s: 'בטיפול', at: at(40, 2) }, { s: 'נשלח לצבע', at: at(38) }, { s: 'מוכן לאספקה', at: at(31) }, { s: 'סופק', at: at(30) }], 9640.2, 47, 330.2),
    ord(302, 'סופק', 25, [{ s: 'לא טופל', at: at(25) }, { s: 'בטיפול', at: at(25, 1) }, { s: 'סופק', at: at(22) }], 3120.9, 20, 118.4),
    ord(303, 'נשלח לצבע', 6, [{ s: 'לא טופל', at: at(6) }, { s: 'בטיפול', at: at(6, 1) }, { s: 'נשלח לצבע', at: at(5) }], 9741.5, 47, 330.2, 'לפרוק בחצר האחורית'),
    ord(304, 'לא טופל', 1, [{ s: 'לא טופל', at: at(1) }], 2210, 14, 84.6),
    ord(305, 'בוטל', 15, [{ s: 'לא טופל', at: at(15) }, { s: 'בוטל', at: at(14) }], 1000, 5, 20)];
  if (/lots/.test(location.hash)) for (var i = 0; i < 180; i++) orders.push(ord(400 + i, 'סופק', 45 + i, [{ s: 'לא טופל', at: at(45 + i) }, { s: 'סופק', at: at(44 + i) }], 1500 + i, 10, 60));
  try { localStorage.setItem('klil_golan_orders_v5', JSON.stringify(orders)); Object.keys(localStorage).forEach(function (k) { if (/chat/.test(k)) localStorage.removeItem(k); }); sessionStorage.removeItem('tv_db'); } catch (e) {}
  function q(n, st, d, hist, tot, ord, until) { return { id: n, quote_number: 'QT-9' + n, customer_username: 'cust3', business_name: 'אלומיניום לדוגמה 3', default_color: '9006 מטאלי', items: it, total_units: 47, total_weight: 330.2, subtotal_before_vat: tot / 1.18, vat_amount: tot - tot / 1.18, total_with_vat: tot, notes: '', status: st, order_number: ord || null, status_history: hist, created_at: at(d), updated_at: at(d), valid_until: until }; }
  var quotes = [
    q(12, 'נשלחה', 2, [{ s: 'טיוטה', at: at(2) }, { s: 'נשלח לצ\'אט', at: at(2, 1) }, { s: 'נשלח לצ\'אט', at: at(2, 3) }], 6400, null, dd(-12)),
    q(11, 'אושרה', 7, [{ s: 'טיוטה', at: at(7) }, { s: 'נשלחה', at: at(7, 1) }, { s: 'אושרה', at: at(6), order: 'KG-9303' }], 9741.5, 'KG-9303', dd(-7)),
    q(10, 'נדחתה', 28, [{ s: 'טיוטה', at: at(28) }, { s: 'נשלחה', at: at(28, 1) }, { s: 'נדחתה', at: at(27), note: 'זמן אספקה ארוך מדי' }], 12100, null, dd(14))];
  var paint = [{ id: 2, dispatch_number: 'GS-9007', shop_name: 'מצבעה לדוגמה', order_number: 'KG-9303', total_units: 47, total_weight: 330.2, status: 'נשלח', sent_at: at(5), created_at: at(5), status_history: [{ s: 'נשלח', at: at(5) }] },
    { id: 1, dispatch_number: 'GS-9001', shop_name: 'מצבעה לדוגמה', order_number: 'KG-9301', total_units: 47, total_weight: 330.2, received_weight: 338.9, status: 'התקבל', sent_at: at(38), created_at: at(38), status_history: [{ s: 'נשלח', at: at(38) }, { s: 'התקבל', at: at(31), units: 47 }] }];
  var ship = [{ id: 1, shipment_number: 'SH-9001', order_number: 'KG-9301', total_units: 47, total_weight: 338.9, shipped_at: at(30), created_at: at(30) }];
  var t0 = now - 4 * DAY, chat = [[t0, 'customer', 'אפשר לקבל את ההזמנה עד יום חמישי?'], [t0 + 9e5, 'admin', 'כן, היא בצבע ותהיה מוכנה ביום רביעי.'], [t0 + 1e6, 'admin', '🎨 הזמנה KG-9303 נשלחה לצביעה.'], [now - 11 * DAY, 'customer', 'שלחו לי בבקשה קטלוג']].map(function (m) { return { id: Math.round(m[0]), thread_username: 'cust3', business_name: 'אלומיניום לדוגמה 3', sender_role: m[1], sender_name: 'קליל גולן', message_type: 'text', text_content: m[2], order_number: '', timestamp_display: '', read_by_admin: true, read_by_customer: true, created_at: new Date(m[0]).toISOString(), updated_at: new Date(m[0]).toISOString() }; });
  var ph = [{ id: 1, code: 'A40', label: 'צבע רגיל RAL', newPrice: 23, oldPrice: 24, changedAtIso: at(20), changedBy: 'בודק' }, { id: 2, code: 'A50/A70', label: 'מטאלי, מגורען', newPrice: 24.5, oldPrice: 25, changedAtIso: at(20), changedBy: 'בודק' }];
  var cust = { id: 3, username: 'cust3', password: '', businessName: 'אלומיניום לדוגמה 3', contactName: 'דנה לדוגמה', phone: '050-0000003', email: 'dana@example.com', deliveryLocation: 'רחוב הדוגמה 3, שדרות', companyId: '', approved: true, active: true, divisions: ['pergola'], notes: 'מעדיפים משלוח לפני הצהריים', activeLog: [], freezeLog: [], prices: { A40: 23 } };
  var empty = { id: 4, username: 'cust4', password: '', businessName: 'לקוח חדש לדוגמה', contactName: 'לקוח חדש לדוגמה', phone: '050-0000004', email: '', deliveryLocation: '', approved: true, active: true, notes: '', activeLog: [], freezeLog: [] };
  window.__ts = { fail: {}, calls: [], quotes: quotes };
  function ans(n, a) {
    if (window.__ts.fail[n]) return { ok: false, reason: 'server' };
    if (n === 'klil_quotes_list') return { ok: true, rows: quotes }; if (n === 'klil_paint_list') return { ok: true, rows: paint, shops: [] };
    if (n === 'klil_order_shipments') return { ok: true, rows: ship.filter(function (s) { return !a.p_order || s.order_number === a.p_order; }) };
    if (n === 'klil_order_purchase') return { ok: true, reservations: [], pos: a.p_order === 'KG-9303' ? [{ po_number: 'PO-9019', supplier_name: 'ספק לדוגמה', status: 'אושר ע"י ספק', expected_date: dd(-9), items: [], received_items: [], created_at: at(5), status_history: [{ status: 'טיוטה', at: at(5) }, { status: 'אושר ע"י ספק', at: at(3) }] }] : [] };
    if (n === 'klil_chat_list') return { ok: true, rows: chat };
    if (n === 'klil_prices_admin_get') return { ok: true, state: { edits: {}, editsUpdatedAt: {}, priceHistory: { 'id:3': ph } }, updatedAt: at(0) };
  }
  var prev = window.fetch;
  window.fetch = function (url, o) {
    var m = String(url && url.url || url).match(/\/rpc\/([a-z_0-9]+)/), n = m && m[1], a = {}; try { a = JSON.parse(o.body); } catch (e) {}
    if (n) window.__ts.calls.push(n);
    if (n === 'klil_admin_list_customers') return prev.apply(this, arguments).then(function (r) { return r.json(); }).then(function (j) { j.customers = j.customers.filter(function (c) { return c.id !== 3 && c.id !== 4; }).concat([cust, empty]); return new Response(JSON.stringify(j), { status: 200, headers: { 'content-type': 'application/json' } }); });
    var r = n && ans(n, a); if (r) return Promise.resolve(new Response(JSON.stringify(r), { status: 200, headers: { 'content-type': 'application/json' } }));
    return prev.apply(this, arguments);
  };
})();
