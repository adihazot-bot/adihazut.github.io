// TEST PAGE ONLY. For run=jump: every server answer waits like a real connection, and sample purchase orders and warehouse places. Invented names.
(function () {
  if (!/run=jump/.test(location.hash)) return;
  window.__net = +((location.hash.match(/net=(\d+)/) || [])[1] || 300);
  var it = [{ itemId: '1', cat: 'KGP2020', desc: 'מרובע', qty: 10, length: 6, color: '', price: 50, unit_price: 50, ptype: 'unit' }];
  function po(n, st, x) { return Object.assign({ po_number: n, supplier_id: 1, supplier_name: 'ספק לדוגמה', po_type: 'local', currency: 'ILS', purpose: 'stock', for_stock: true, status: st, expected_date: '2027-01-20', created_at: '2026-12-20T08:00:00Z', items: it, received_items: [], costs: [], status_history: [] }, x || {}); }
  var POS = [po('PO-9001', 'טיוטה'), po('PO-9002', 'נשלח לספק'), po('PO-9003', 'בדרך', { sea_items: [{ i: 0, qty: 6, container: 'TEST1234567', eta: '2027-01-10' }, { i: 0, qty: 4, container: 'TEST7654321', eta: '2027-02-10' }] })];
  var pl = function (id, par, kind, name) { return { id: id, code: 'M00000' + id, parentId: par, kind: kind, name: name, sort: id, noAdvice: false, note: '', updatedAt: 't' + id + '.0', lengthCm: 700, depthCm: 100, heightCm: 60, liftCm: null, maxKg: 1500, barsInLength: 1 }; };
  var A = {
    klil_purchase_list: { ok: true, suppliers: [{ id: 1, name: 'ספק לדוגמה', origin: 'local', po_type: 'local', currency: 'ILS', active: true, email: 'supplier@example.com' }], pos: POS },
    klil_sku_list: { ok: true, reserved: [], rows: [{ id: 1, supplier_id: 1, our_code: 'KGP2020', supplier_code: 'S-2020', note: '' }] },
    klil_wh_get: { ok: true, places: [pl(1, null, 'מחסן', 'ראשי'), pl(2, 1, 'קנטיליבר', 'A'), pl(3, 2, 'מדף', '1'), pl(4, 2, 'מדף', '2')], placed: [], stock: [], bundles: {} }
  };
  if (/sync/.test(location.hash)) try { var L = JSON.parse(localStorage.getItem('klil_golan_orders_v5') || '[]'); if (L[0]) { L.push(Object.assign({}, L[0], { id: 9999, orderNumber: 'KG-9999', orderSeq: 9999 })); localStorage.setItem('klil_golan_orders_v5', JSON.stringify(L)); } } catch (e) {}
  if (/sync/.test(location.hash)) { // the server knows one order, with another status: the window with the differences opens by itself
    var so = { id: 304, order_number: 'KG-9304', order_seq: 9304, revision: 2, status: 'בטיפול', customer_username: 'cust3', business_name: 'אלומיניום לדוגמה 3', items: [], total_weight: 10, updated_at: '2026-12-30T08:00:00Z', created_at: '2026-12-29T08:00:00Z', deleted_at: null };
    A.klil_orders_sigs = { ok: true, rows: [so] }; A.klil_orders_get = { ok: true, rows: [so] };
  }
  window.__alerts = []; window.addEventListener('DOMContentLoaded', function () { window.alert = function (m) { window.__alerts.push(String(m)); }; });
  var prev = window.fetch;
  window.fetch = function (u) {
    var a = arguments, s = this, m = String(u && u.url || u).match(/\/rpc\/([a-z_0-9]+)/); if (!m) return prev.apply(s, a);
    return new Promise(function (r) { setTimeout(r, window.__net); }).then(function () { return A[m[1]] ? new Response(JSON.stringify(A[m[1]]), { status: 200, headers: { 'content-type': 'application/json' } }) : prev.apply(s, a); });
  };
})();
