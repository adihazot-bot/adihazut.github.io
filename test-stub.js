// TEST PAGE ONLY. Not part of SCore. Answers every server call with sample data, nothing leaves the browser.
(function () {
  var admin = { username: 'tester', fullName: 'בודק', isMaster: true, approved: true, active: true, permissions: {} };
  var orders = [
    { orderNumber: 'KG-9001', businessName: 'יורם בדיקה', status: 'לא טופל', items: [{ profileId: 1, qty: 2, length: 6, color: 'RAL 9016' }], deliveryLocation: 'כתובת לדוגמה', dateStr: '27/12/2026' },
    { orderNumber: 'KG-9002', businessName: 'יורם בדיקה', status: 'בטיפול', items: [{ profileId: 1, qty: 1, length: 6, color: 'RAL 7016' }], deliveryLocation: 'כתובת לדוגמה', dateStr: '26/12/2026' },
    { orderNumber: 'KG-9003', businessName: 'לקוח שני', status: 'לא טופל', items: [{ profileId: 1, qty: 3, length: 6, color: 'RAL 9016' }], deliveryLocation: 'כתובת', dateStr: '25/12/2026' }
  ];
  var customers = [
    { id: 1, username: 'yoram_test', businessName: 'יורם בדיקה', contactName: 'יורם', phone: '050-0000000', approved: true, active: true },
    { id: 2, username: 'second', businessName: 'לקוח שני', contactName: 'שני', phone: '050-0000001', approved: true, active: true }
  ];
  try {
    sessionStorage.setItem('klil_auth_admin_token_v1', 'test-token');
    sessionStorage.setItem('klil_golan_current_admin_session_v1', JSON.stringify(admin));
    localStorage.setItem('klil_golan_current_admin_session_v1', JSON.stringify(admin));
  } catch (e) {}
  function answer(name) {
    if (name === 'klil_admin_whoami') return { ok: true, admin: admin };
    if (name === 'klil_admin_list_customers') return { ok: true, customers: customers };
    if (name === 'klil_admin_list_admins') return { ok: true, admins: [admin] };
    if (name === 'klil_orders_sigs') return orders.map(function (o) { return { order_number: o.orderNumber, revision: 1, status: o.status, updated_at: '2026-12-27T08:00:00Z', deleted_at: null }; });
    if (name === 'klil_orders_get') return orders.map(function (o) { return { id: o.orderNumber, order_number: o.orderNumber, customer_username: o.businessName === 'יורם בדיקה' ? 'yoram_test' : 'second', business_name: o.businessName, delivery_location: o.deliveryLocation, items: o.items, total_units: 2, total_weight: 10, status: o.status, revision: 1, created_at: o.dateStr, updated_at: '2026-12-27T08:00:00Z' }; });
    if (name === 'klil_chat_list') return [];
    return { ok: true, items: [], rows: [], list: [] };
  }
  window.__testCalls = [];
  var realFetch = window.fetch;
  window.fetch = function (url, opt) {
    var u = String(url && url.url || url);
    if (!/supabase\.co/.test(u)) return realFetch.apply(this, arguments);
    var m = u.match(/\/rpc\/([a-z_0-9]+)/), name = m ? m[1] : u.replace(/^https?:\/\/[^/]+/, '').slice(0, 60);
    window.__testCalls.push(name);
    var body = JSON.stringify(m ? answer(name) : []);
    return Promise.resolve(new Response(body, { status: 200, headers: { 'content-type': 'application/json' } }));
  };
  // a log line on the page for each Back and each history step, so the test can read what happened
  window.__testLog = [];
  window.addEventListener('popstate', function (e) { window.__testLog.push('pop ' + JSON.stringify(e.state) + ' ign=' + window.__klilIgnorePops); }, true);
  var hb = history.back.bind(history), hp = history.pushState.bind(history);
  history.back = function () { window.__testLog.push('back() ign=' + window.__klilIgnorePops + ' from ' + ((new Error().stack || '').split('\n')[2] || '').trim().slice(0, 90)); return hb(); };
  history.pushState = function (st) { window.__testLog.push('push ' + JSON.stringify(st)); return hp.apply(null, arguments); };
  window.addEventListener('error', function (e) { window.__testLog.push('error: ' + (e.message || e)); });
})();
