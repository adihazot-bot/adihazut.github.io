// TEST PAGE ONLY. #tidy: sample cards for the details side of the customer list. Invented data, nothing real.
(function () { if (!/tidy/.test(location.hash)) return;
  var A = [
    { id: 21, username: 'dana-aluminium', password: 'sample-1', businessName: 'כרטיס מלא בע"מ', contactName: 'דנה לדוגמה', phone: '050-0000021', email: 'dana.orders.department@long-company-name-example.com', deliveryLocation: 'אזור התעשייה הצפוני, רחוב הדוגמה 118, מבנה 4 כניסה ב, שדרות', companyId: '500000000', accountKey: 'K-21', approved: true, active: true, prices: { A40: 23 } },
    { id: 22, username: 'cust22', password: 'sample-2', businessName: 'כרטיס רגיל', contactName: 'אבי לדוגמה', phone: '050-0000022', email: 'avi@example.com', deliveryLocation: 'הדוגמה 5, אשדוד', companyId: '000000000', accountKey: 'K-22', approved: true, active: true, prices: { A40: 23 } },
    { id: 23, username: 'cust23', password: '', businessName: 'כרטיס כמעט ריק', contactName: '', phone: '050-0000023', email: '', deliveryLocation: '', approved: true, active: true, missingFields: ['ח.פ', 'אימייל', 'כתובת אספקה'] },
    { id: 24, username: 'cust24', password: 'sample-4', businessName: 'כרטיס מוקפא', contactName: 'רון לדוגמה', phone: '050-0000024', email: 'ron@example.com', deliveryLocation: 'הדוגמה 7, חיפה', companyId: '500000000', approved: true, active: true, frozen: true, frozenReason: 'חוב פתוח', frozenAt: '2026-12-20T08:00:00Z', frozenBy: 'בודק', prices: { A40: 23 } },
    { id: 25, username: 'cust25', password: 'sample-5', businessName: 'כרטיס לא פעיל', contactName: 'גיל לדוגמה', phone: '050-0000025', email: 'gil@example.com', deliveryLocation: 'הדוגמה 9, לוד', companyId: '000000000', approved: true, active: false, inactiveReason: 'העסק נסגר', inactiveAt: '2026-12-10T08:00:00Z', inactiveBy: 'בודק' }];
  try { var os = JSON.parse(localStorage.getItem('klil_golan_orders_v5') || '[]'), o0 = os[0]; [21, 21, 21, 22].forEach(function (id, i) { var c = A[id - 21], o = JSON.parse(JSON.stringify(o0)); o.id = 900 + i; o.orderNumber = 'KG-99' + i; o.orderSeq = 9900 + i; o.customerUsername = c.username; o.businessName = c.businessName; os.push(o); }); localStorage.setItem('klil_golan_orders_v5', JSON.stringify(os)); } catch (e) {}
  var prev = window.fetch;
  window.fetch = function (url, o) { var u = String(url && url.url || url);
    function js(x) { return new Response(JSON.stringify(x), { status: 200, headers: { 'content-type': 'application/json' } }); }
    if (/klil_admin_list_customers/.test(u)) return Promise.resolve(js({ ok: true, customers: A }));
    if (/klil_supplier_colors_get/.test(u)) return Promise.resolve(js({ ok: true, codes: [], customers: { '21': 'jumbo' } }));
    return prev.apply(this, arguments); };
})();
