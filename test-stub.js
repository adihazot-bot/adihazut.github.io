/* 30.12 #...mtime: time every timer callback, to find work that blocks a click (test page only) */
(function () {
  if (!/mtime/.test(location.hash)) return;
  var slow = window.__slowTimers = [];
  function wrap(orig, kind) {
    return function (fn, ms) {
      if (typeof fn !== 'function') return orig.apply(this, arguments);
      var args = Array.prototype.slice.call(arguments);
      args[0] = function () {
        var t = performance.now();
        try { return fn.apply(this, arguments); } finally {
          var d = performance.now() - t;
          if (d > 40) slow.push({ kind: kind, ms: Math.round(d), every: ms || 0, at: Math.round(t), src: String(fn).replace(/\s+/g, ' ').slice(0, 140) });
        }
      };
      return orig.apply(this, args);
    };
  }
  document.addEventListener('DOMContentLoaded', function () { window.__dclAt = Math.round(performance.now()); });
  window.addEventListener('load', function () { window.__loadAt = Math.round(performance.now()); });
  // from page load (F5) to the first customer rows on screen
  (function watchRows() {
    var t0 = performance.now();
    (function tick() {
      var el = document.getElementById('adminCustomersListContainer'), ov = document.getElementById('profileManagerOverlay');
      var shown = el && ov && ov.getClientRects().length > 0 && el.getClientRects().length > 0 && el.querySelectorAll('.kcc-row').length >= 5;
      if (!window.__ovAt && ov && ov.getClientRects().length > 0) window.__ovAt = Math.round(performance.now());
      if (!window.__listAt && el && el.getClientRects().length > 0) window.__listAt = Math.round(performance.now());
      if (shown) { window.__firstRows = Math.round(performance.now()); return; }
      if (performance.now() - t0 < 30000) requestAnimationFrame(tick);
    })();
  })();
  window.setInterval = wrap(window.setInterval, 'interval');
  window.setTimeout = wrap(window.setTimeout, 'timeout');
})();
// TEST PAGE ONLY. Not part of SCore. Answers every server call with sample data, nothing leaves the browser.
// #run=1 (or anything without "cust"): signed in as a sample admin. #run=cust: signed in as a sample customer.
(function () {
  var CUST = /run=cust/.test(location.hash);
  var admin = { username: 'tester', fullName: 'בודק', isMaster: true, approved: true, active: true, permissions: {} };
  var customers = [
    { id: 1, username: 'yoram_test', businessName: 'יורם בדיקה', contactName: 'יורם', phone: '050-0000000', approved: true, active: true },
    { id: 2, username: 'second', businessName: 'לקוח שני', contactName: 'שני', phone: '050-0000001', approved: true, active: true }
  ];
  // #run=plink (28.12): the price page link. Sample customers only: an old row customer, pergola customers with no row,
  // a systems-only customer, and two that share one account key (the duplicate found in the real data)
  var PLINK = /run=(plink|taxln|pmgr)/.test(location.hash); var PMGR = /run=pmgr/.test(location.hash);
  var priceState = { edits: {}, editsUpdatedAt: {}, effectiveDates: {}, priceHistory: {}, priceAuditLog: [] };
  if (PLINK) {
    customers.push(
      { id: 1007, username: 'row7', businessName: 'לקוח שורה 7 לדוגמה', contactName: 'א', phone: '050-1000007', accountKey: '900007', companyId: '510000007', approved: true, active: true, divisions: ['pergola'], prices: { A40: 24, A00: 19.8 } },
      { id: 1037, username: 'row37', businessName: 'לקוח שורה 37 לדוגמה', contactName: 'ב', phone: '050-1000037', accountKey: '900099', approved: true, active: true, divisions: ['pergola'], prices: { A40: 25 } },
      { id: 5001, username: 'perg_new', businessName: 'פרגולות חדש לדוגמה', contactName: 'ג', phone: '050-5000001', accountKey: '900099', companyId: '515000001', approved: true, active: true, divisions: ['pergola'], prices: { A40: 26 } },
      { id: 5002, username: 'sys_only', businessName: 'סיסטמות בלבד לדוגמה', contactName: 'ד', phone: '050-5000002', approved: true, active: true, divisions: ['windows'], prices: { A40: 30 } },
      { id: 5003, username: 'both_div', businessName: 'שני התחומים לדוגמה', contactName: 'ה', phone: '050-5000003', approved: true, active: true, divisions: ['pergola', 'windows'] }
    );
    priceState.edits = { '7': { A40: 24, A00: 19.8 }, '37': { A40: 25 }, 'id:5001': { A40: 26 } };
    priceState.editsUpdatedAt = { '7': 1, '37': 1, 'id:5001': 1 };
    window.__plinkPuts = [];
    // every run starts clean: no price edits or history left in this browser from an earlier test run
    try { ['klil_golan_price_edits_v1', 'klil_golan_edits_updated_at_v1', 'klil_golan_custom_customers_v1', 'klil_golan_effective_dates_v1', 'klil_golan_price_history_v1', 'klil_golan_price_audit_log_v1', 'klil_golan_customers_v4'].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
    try { if (PMGR) { ['klil_auth_admin_token_v1', 'klil_golan_current_admin_session_v1'].forEach(function (k) { sessionStorage.removeItem(k); localStorage.removeItem(k); }); } else sessionStorage.setItem('klil_auth_admin_token_v1', 'test-admin'); } catch (e) {}
  }
  // #...many: 703 customers, like the real list after the 27.12 import (sample names only)
  if (/many/.test(location.hash)) { for (var ci = 3; ci <= 703; ci++) customers.push({ id: ci, username: 'cust' + ci, businessName: 'לקוח לדוגמה ' + ci, contactName: 'איש קשר ' + ci, phone: '050-' + String(1000000 + ci), approved: true, active: ci % 50 !== 0, agent: "יורם א'", deliveryLocation: 'עיר לדוגמה' }); }
  var orders = [
    { orderNumber: 'KG-9001', businessName: 'יורם בדיקה', user: 'yoram_test', status: 'לא טופל', items: [{ itemId: '1', profileId: 1, cat: 'KGP2020', qty: 2, length: 6, color: 'RAL 9016' }] },
    { orderNumber: 'KG-9002', businessName: 'יורם בדיקה', user: 'yoram_test', status: 'בטיפול', items: [{ itemId: '1', profileId: 1, cat: 'KGP2020', qty: 1, length: 6, color: 'RAL 7016' }] },
    { orderNumber: 'KG-9003', businessName: 'לקוח שני', user: 'second', status: 'לא טופל', items: [{ itemId: '1', profileId: 1, cat: 'KGP2020', qty: 3, length: 6, color: 'RAL 9016' }] }
  ];
  // #...many: 14 orders over the statuses, like the live count (sample data only)
  if (/many/.test(location.hash)) { var ST = ['לא טופל', 'בטיפול', 'מוכן לאספקה', 'סופק', 'בוטל']; for (var oi = 4; oi <= 14; oi++) orders.push({ orderNumber: 'KG-90' + (oi < 10 ? '0' + oi : oi), businessName: 'לקוח לדוגמה ' + (oi + 2), user: 'cust' + (oi + 2), status: ST[oi % 5], items: [{ itemId: '1', profileId: 1, cat: 'KGP2020', qty: oi, length: 6, color: 'RAL 9016' }, { itemId: '2', profileId: 1, cat: 'KGP2020', qty: 1, length: 6.5, color: 'RAL 7016' }] }); }
  // a new test run starts on the main screen (a refresh inside the run keeps the place, that is what it tests)
  try { if (CUST && !sessionStorage.getItem('cnav_phase')) { sessionStorage.removeItem('klil_custnav_place_v1'); sessionStorage.removeItem('stub_drafts'); sessionStorage.removeItem('klil_last_place_v1'); } } catch (e) {}
  try { if (!sessionStorage.getItem('navtest_phase')) sessionStorage.removeItem('klil_nav_place_v1'); if (sessionStorage.getItem('navtest_phase') === 'refresh-run') sessionStorage.removeItem('navtest_phase'); } catch (e) {}
  try {
    if (CUST) {
      sessionStorage.removeItem('klil_auth_admin_token_v1'); localStorage.removeItem('klil_auth_admin_token_v1');
      localStorage.removeItem('klil_golan_current_admin_session_v1'); sessionStorage.removeItem('klil_golan_current_admin_session_v1');
      sessionStorage.setItem('klil_auth_cust_token_v1', 'test-cust');
      sessionStorage.setItem('klil_golan_logged_customer_session_v2', JSON.stringify(customers[0]));
    } else {
      sessionStorage.removeItem('klil_auth_cust_token_v1'); sessionStorage.removeItem('klil_golan_logged_customer_session_v2');
      localStorage.removeItem('klil_golan_logged_customer_session_v2'); localStorage.removeItem('klil_golan_logged_customer_remember_v2');
      if (!/run=pmgr/.test(location.hash)) {
        sessionStorage.setItem('klil_auth_admin_token_v1', 'test-token');
        sessionStorage.setItem('klil_golan_current_admin_session_v1', JSON.stringify(admin));
        localStorage.setItem('klil_golan_current_admin_session_v1', JSON.stringify(admin));
      }
    }
  } catch (e) {}
  function row(o) {
    return { id: o.orderNumber, order_number: o.orderNumber, customer_username: o.user, business_name: o.businessName, status: o.status, revision: 1,
      updated_at: '2026-12-27T08:00:00Z', created_at: '2026-12-26T08:00:00Z', deleted_at: null,
      data: { orderNumber: o.orderNumber, businessName: o.businessName, username: o.user, status: o.status, items: o.items, deliveryLocation: 'כתובת לדוגמה', dateStr: '27/12/2026', createdAt: '2026-12-26T08:00:00Z' } };
  }
  // purchase coverage per order (27.12): KG-9001 short and no PO; KG-9002 short 1 covered by a draft PO; KG-9003 all held from stock
  var SHORT = { 'KG-9001': 2, 'KG-9002': 1, 'KG-9003': 0 };
  var OPOS = { 'KG-9002': [{ po_number: 'PO-9001', status: 'טיוטה', supplier_name: 'ספק לדוגמה', customer_order_number: 'KG-9002', items: [{ itemId: '1', cat: 'KGP2020', desc: 'מרובע', qty: 1, length: 6, color: '' }], received_items: [] }] };
  // the browser that runs the tests kept old orders with real customer details: the test page shows sample names only
  // the audit run uses the sample orders only (with lines), not what the browser kept from earlier runs
  try { if (/run=audit/.test(location.hash)) localStorage.setItem('klil_golan_orders_v5', JSON.stringify(orders.map(function (o) { var d = row(o).data; d.customerUsername = o.user; return d; }))); } catch (e) {}
  try {
    var OK = 'klil_golan_orders_v5', raw = localStorage.getItem(OK);
    if (raw) {
      var arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        var names = {}, n = 0;
        arr.forEach(function (o) {
          var real = o.businessName || o.customerName || o.username || '';
          if (!names[real]) names[real] = 'לקוח לדוגמה ' + (++n);
          ['businessName', 'customerName', 'companyName', 'contactName'].forEach(function (k) { if (o[k]) o[k] = names[real]; });
          ['deliveryLocation', 'address', 'city', 'projectName', 'phone', 'email', 'customerPhone', 'notes', 'supplierNotes'].forEach(function (k) { if (o[k]) o[k] = k === 'deliveryLocation' || k === 'city' ? 'עיר לדוגמה' : ''; });
        });
        localStorage.setItem(OK, JSON.stringify(arr));
      }
    }
  } catch (e) {}
  function answer(name, args) {
    try { (window.__rpcLog = window.__rpcLog || []).push(name); } catch (e) {}
    if (window.__paintCalls && name === 'klil_paint_receive') { window.__paintCalls.push(args); return { ok: true, status: 'נקלט' }; }
    if (window.__paintCalls && name === 'klil_paint_list') return { ok: true, rows: window.__paintRows || [], shops: [] };
    if (window.__stockPerf && name === 'klil_stock_list') return { ok: true, movements: window.__stockPerf.mv, settings: window.__stockPerf.settings || {}, lengths: {} };
    if (window.__stockPerf && name === 'klil_stock_available_list') return { ok: true, rows: window.__stockPerf.avail, reservations: [] };
    var no = args && args.p_order;
    if (name === 'klil_order_line_short' && window.__purLines && window.__purLines[no]) return { ok: true, lines: window.__purLines[no] };
    if (name === 'klil_order_purchase' && window.__purPos && window.__purPos[no]) return { ok: true, reservations: [], pos: window.__purPos[no] };
    if (name === 'klil_order_line_short') return { ok: true, lines: [{ i: 0, cat: 'KGP2020', short: SHORT[no] != null ? SHORT[no] : 0, held: 0, used: 0, ships: 0, ordered: 1, freeRaw: 0, freePainted: 0 }] };
    if (name === 'klil_order_purchase') return { ok: true, reservations: [], pos: OPOS[no] || [] };
    if (name === 'klil_order_shipments') return { ok: true, rows: [] };
    if (name === 'klil_admin_whoami') return { ok: true, admin: admin };
    if (name === 'klil_customer_me') return { ok: true, customer: customers[0] };
    if (PMGR && name === 'klil_admin_login') return args && args.p_username === 'pm' && args.p_password === 'pm12345' ? { ok: true, token: '11111111-1111-1111-1111-111111111111', admin: { username: 'pm', fullName: 'מנהל מחירונים לדוגמה', role: 'prices', isMaster: false, approved: true, active: true } } : { ok: false, reason: 'bad' };
    if (PLINK && name === 'klil_prices_customers') { var tk = args && args.p_token; if (!tk || tk === 'expired') return { ok: false, reason: 'auth' }; return { ok: true, customers: customers.filter(function (c) { return Array.isArray(c.divisions) && c.divisions.indexOf('pergola') >= 0; }).map(function (c) { return { id: c.id, businessName: c.businessName, contactName: c.contactName, phone: c.phone, companyId: c.companyId, active: c.active, accountKey: c.accountKey, divisions: c.divisions, prices: c.prices }; }) }; }
    if (/run=ordtwo/.test(location.hash) && name === 'klil_order_checks_get') { window.__ocCalls = (window.__ocCalls || []).concat([['get']]); return { ok: true, checks: window.__ocChecks || {} }; }
    if (/run=ordtwo/.test(location.hash) && name === 'klil_order_check_mark') { window.__ocCalls = (window.__ocCalls || []).concat([['mark', args && args.p_order]]); if (window.__ocFail) return { ok: false, reason: 'failed' }; var at = new Date(Date.now()).toISOString(); window.__ocChecks = Object.assign({}, window.__ocChecks || {}, { [args.p_order]: at }); return { ok: true, order_number: args.p_order, checked_at: at }; }
    if (/run=impcat/.test(location.hash) && name === 'klil_prices_admin_get') return { ok: true, state: { windowsBase: { 'BASIC|A40': 30, 'BASIC|V40': 18, 'BASIC|V15': 19, 'BASIC|V20': 20 }, windowsEdits: {} }, updatedAt: new Date().toISOString() };
    if (PLINK && name === 'klil_prices_admin_get') return { ok: true, state: priceState, updatedAt: new Date().toISOString() };
    if (PLINK && name === 'klil_prices_admin_put') {
      window.__plinkPuts.push(args && args.p);
      var ie = (args && args.p && args.p.edits) || {}; Object.keys(ie).forEach(function (k) { priceState.edits[k] = ie[k]; priceState.editsUpdatedAt[k] = Date.now(); });
      return { ok: true, state: priceState, changedRows: Object.keys(ie).length, updatedAt: new Date().toISOString() };
    }
    if (PLINK && name === 'klil_admin_save_customers') { window.__plinkSaves = (window.__plinkSaves || []).concat([args && args.p]); return { ok: true, saved: (args && args.p || []).length }; }
    if (name === 'klil_admin_list_customers') { if (!window.__custAt) window.__custAt = Math.round(performance.now()); return { ok: true, customers: customers }; }
    if (name === 'klil_admin_list_admins') return { ok: true, admins: [admin] };
    // customer side: the sync reads { ok, rows } (the admin test keeps its own stored orders, unchanged)
    if (CUST && name === 'klil_orders_sigs') return { ok: true, rows: orders.filter(function (o) { return o.user === 'yoram_test'; }).map(function (o) { return { order_number: o.orderNumber, revision: 1, status: o.status, updated_at: '2026-12-27T08:00:00Z', deleted_at: null }; }) };
    if (CUST && name === 'klil_orders_get') return { ok: true, rows: orders.filter(function (o) { return o.user === 'yoram_test'; }).map(row) };
    if (name === 'klil_orders_sigs') return orders.filter(function (o) { return !CUST || o.user === 'yoram_test'; }).map(function (o) { return { order_number: o.orderNumber, revision: 1, status: o.status, updated_at: '2026-12-27T08:00:00Z', deleted_at: null }; });
    if (name === 'klil_orders_get') return orders.filter(function (o) { return !CUST || o.user === 'yoram_test'; }).map(row);
    // 30.12: the colour list as the server has it today (mixed "9016 לבן" and "RAL 9010" names)
    if (name === 'klil_colors_list') return { ok: true, colors: [
      { name: 'ללא ציפוי (מילפיניש)', pick: true, group: 'A00', aliases: ['ללא ציפוי', 'גולמי', 'גולמי (מילפיניש)', 'מילפיניש', 'ללא צבע', 'ללא', 'raw', 'טבעי', 'A00'] },
      { name: '9016 לבן', pick: true, group: 'A40', aliases: ['לבן', '9016', 'RAL 9016', 'RAL 9016 לבן'] },
      { name: 'RAL 9010', pick: true, group: 'A40', aliases: ['9010', '9010 לבן שבור', 'RAL 9010', 'לבן שבור'] },
      { name: '9005 שחור', pick: true, group: 'A40', aliases: ['שחור', '9005', 'RAL 9005', 'RAL 9005 שחור', '9005 מט'] },
      { name: 'RAL 7016', pick: true, group: 'A40', aliases: ['7016', '7016 אפור אנטרציט', 'RAL 7016', 'אנטרציט'] },
      { name: 'RAL 7024', pick: true, group: 'A40', aliases: ['7024', '7024 אפור גרפיט', 'RAL 7024', 'גרפיט'] },
      { name: '8017 חום', pick: true, group: 'A40', aliases: ['8017', 'RAL 8017', 'חום'] },
      { name: 'RAL 1015', pick: true, group: 'A40', aliases: ['1015', '1015 שמנת', 'RAL 1015', 'שמנת'] },
      { name: '9006 מטאלי', pick: true, group: 'A50_A70', aliases: ['9006', 'RAL 9006'] },
      { name: '9007 מטאלי', pick: true, group: 'A50_A70', aliases: ['9007', 'RAL 9007'] },
      { name: '1035 מטאלי', pick: true, group: 'A50_A70', aliases: ['1035', 'RAL 1035'] },
      { name: 'עץ מקומי', pick: true, group: 'A60', aliases: ['עץ בארץ', 'A60'] },
      { name: 'עץ יבוא', pick: false, group: 'V60', aliases: ['עץ ייבוא', 'V60'] },
      { name: 'עץ כהה', pick: true, group: 'V60', aliases: ['כהה', 'עץ יבוא כהה'] },
      { name: 'עץ בהיר', pick: true, group: 'V60', aliases: ['בהיר', 'עץ יבוא בהיר'] },
      { name: 'פסיבציה', pick: true, group: 'A01', aliases: ['פאסיבציה', 'A01'] },
      { name: 'אנודייז שחור', pick: true, group: 'AN220', aliases: ['אנודייז', 'אנודיז שחור', 'אנודייז שחור'] },
      { name: 'RAL 9001', pick: true, group: 'A40', aliases: ['9001', '9001 ראל'] }] };
    // 30.12: a quote autosave gets its row back, as the server does
    if (name === 'klil_quotes_save') { var qp = (args && args.p) || {}; return { ok: true, row: Object.assign({}, qp, { quote_number: qp.quote_number || 'QT-9901', status: qp.status || 'פתוחה', created_at: qp.created_at || new Date().toISOString() }) }; }
    // customer side (27.12): one sample quote in the chat, and open orders (drafts) kept in this tab
    if (name === 'klil_chat_list') return CUST ? { ok: true, rows: [{ id: 1767000000001, thread_username: 'yoram_test', business_name: 'יורם בדיקה', sender_role: 'admin', sender_name: 'קליל גולן', text_content: 'הצעת מחיר QT-9001', order_number: 'QT-9001', timestamp_display: '27/12 10:00', read_by_customer: true, read_by_admin: true }] } : [];
    if (name === 'klil_quote_customer_state') return { ok: true, rows: { 'QT-9001': { quote_number: 'QT-9001', status: 'נשלחה', open: true, valid_until: '2027-01-10', items: [{ itemId: '1', cat: 'KGP2020', desc: 'מרובע לדוגמה', color: '9016', qty: 2, length: 6, weight: 10, unitPrice: 30, unitType: 'kg', lineTotal: 300 }], total: 300 } } };
    if (/^klil_draft3_/.test(name)) {
      var dr = []; try { dr = JSON.parse(sessionStorage.getItem('stub_drafts') || '[]'); } catch (e) {}
      if (name === 'klil_draft3_list') return { ok: true, drafts: dr };
      if (name === 'klil_draft3_put') {
        var id = args.p_id; if (id == null) id = 500 + dr.length + Math.floor(Math.random() * 1000);
        dr = dr.filter(function (d) { return String(d.id) !== String(id); });
        dr.unshift({ id: id, division: args.p_division, items: args.p_items, notes: args.p_notes || '', updated_at: new Date().toISOString() });
        sessionStorage.setItem('stub_drafts', JSON.stringify(dr)); return { ok: true, id: id };
      }
      if (name === 'klil_draft3_delete') { dr = dr.filter(function (d) { return String(d.id) !== String(args.p_id); }); sessionStorage.setItem('stub_drafts', JSON.stringify(dr)); return { ok: true }; }
    }
    // 27.12 password requests (test page only)
    if (/^klil_(customer_request_password|admin_password_request)/.test(name) || name === 'klil_admin_password_requests') {
      var pr = JSON.parse(sessionStorage.getItem('stub_pr') || '[]');
      if (name === 'klil_customer_request_password') {
        var cu = customers.find(function (c) { return c.username === args.p_ident || String(c.phone).replace(/\D/g, '') === String(args.p_ident).replace(/\D/g, ''); });
        pr.unshift({ id: pr.length + 1, ident: args.p_ident, status: 'pending', createdAt: new Date().toISOString(), customerId: cu ? cu.id : null,
          businessName: cu ? cu.businessName : null, contactName: cu ? cu.contactName : null, username: cu ? cu.username : null, phone: cu ? cu.phone : null });
        sessionStorage.setItem('stub_pr', JSON.stringify(pr)); return { ok: true };
      }
      if (name === 'klil_admin_password_requests') return { ok: true, rows: pr };
      var it = pr.find(function (r) { return String(r.id) === String(args.p_id); });
      if (!it || it.status !== 'pending') return { ok: false, reason: 'not_pending' };
      it.status = /approve/.test(name) ? 'approved' : 'rejected'; it.handledBy = 'tester'; it.handledAt = new Date().toISOString();
      sessionStorage.setItem('stub_pr', JSON.stringify(pr));
      if (/reject/.test(name)) return { ok: true };
      return { ok: true, customerId: it.customerId, username: it.username, password: 'abcd2345', phone: it.phone || '', businessName: it.businessName, contactName: it.contactName || '' };
    }
    if (name === 'klil_purchase_list') return { ok: true, suppliers: [{ id: 1, name: 'ספק לדוגמה', po_type: 'local', currency: 'ILS', active: true }], pos: [] };
    return { ok: true, items: [], rows: [], list: [] };
  }
  window.__testCalls = []; window.__testNet = [];
  var realFetch = window.fetch;
  window.fetch = function (url, opt) {
    var u = String(url && url.url || url);
    if (!/supabase\.co/.test(u)) return realFetch.apply(this, arguments);
    var m = u.match(/\/rpc\/([a-z_0-9]+)/), name = m ? m[1] : u.replace(/^https?:\/\/[^/]+/, '').slice(0, 60);
    window.__testCalls.push(name);
    var args = null; try { args = opt && opt.body ? JSON.parse(opt.body) : null; } catch (e) {}
    var body = JSON.stringify(m ? answer(name, args) : []);
    return Promise.resolve(new Response(body, { status: 200, headers: { 'content-type': 'application/json' } }));
  };
  // no real sockets to the server from the test page
  var RealWS = window.WebSocket;
  window.WebSocket = function (u) { if (/supabase\.co/.test(String(u))) { window.__testNet.push('ws blocked'); return { close: function () {}, send: function () {}, readyState: 3, addEventListener: function () {}, removeEventListener: function () {} }; } return new RealWS(u); };
  window.__pops = 0;
  window.addEventListener('popstate', function () { window.__pops++; }, true);
  window.__testErrors = [];
  window.addEventListener('error', function (e) { window.__testErrors.push(String(e.message || e).slice(0, 200)); });
  window.__consoleErrors = []; (function () { var ce = console.error; console.error = function () { try { window.__consoleErrors.push(Array.prototype.map.call(arguments, function (x) { return x && x.message ? x.message : String(x); }).join(' ').slice(0, 200)); } catch (e) {} return ce.apply(console, arguments); }; })();
  window.addEventListener('unhandledrejection', function (e) { window.__testErrors.push('promise: ' + String(e.reason && e.reason.message || e.reason).slice(0, 200)); });
  // window.confirm / alert / prompt never block the test page; a test can set __confirmAnswer
  window.__confirmAnswer = true; window.__confirms = [];
  window.confirm = function (m) { window.__confirms.push(String(m).slice(0, 80)); return window.__confirmAnswer; };
  window.alert = function () {}; window.prompt = function () { return null; };
  try { window.open = function () { return null; }; } catch (e) {}
})();
