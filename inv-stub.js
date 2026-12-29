// TEST PAGE ONLY. #run=inv : answers for "מצב מלאי" with made-up data, or with data given in the address after "#" (never sent anywhere, never saved in the repo).
// d = "pid:LEN(r|p|s).colorNo.qty.reserved*SHELF.qty+SHELF.qty_...~pid:..."  c = colours by number, "|" between  k = supplier code=colour  p = "PO,customerOrder,date,supplier,status,type:pid.qty.len.colour;..."  m = "pid|len|colour=qty,..."
(function () {
  if (!/run=inv/.test(location.hash)) return;
  var q = {}; decodeURIComponent(location.hash.slice(1)).split('&').forEach(function (x) { var i = x.indexOf('='); q[x.slice(0, i)] = x.slice(i + 1); });
  var DEF = { d: '1:6p.1.50.10*X2-8.50_6r.0.32.0*B-6.32~62:6p.1.1000.0*GL7-6.448+GL7-7.448+GL7-8.104_6r.0.874.0*A-1.512+A-2.362_7r.0.500.0*T-1.500~2:6s.1.3.3_6r.0.9.0*C-1.9~3:6p.2.40.0*X1-2.30',
    c: '|9016 לבן|TESTCODE9', k: 'TESTCODE9=9007', p: 'PO-9001,,2027-03-10,ספק לדוגמה,נשלח לספק,abroad:3.200.6.MF;1.70.6.;PO-9002,KG-9001,2027-03-20,ספק לדוגמה,אושר ע"י ספק,abroad:1.5.6.;PO-9003,,2027-03-20,ספק לדוגמה,טיוטה,abroad:1.999.6.', m: '' };
  try { if (q.keep) localStorage.setItem('inv_keep', JSON.stringify(q)); if (q.kept) { var kp = JSON.parse(localStorage.getItem('inv_keep')); Object.keys(kp).forEach(function (k) { if (!(k in q)) q[k] = kp[k]; }); } } catch (e) {} var own = !!q.d; Object.keys(DEF).forEach(function (k) { if (!own) q[k] = DEF[k]; else if (!(k in q)) q[k] = k === 'c' ? DEF.c : ''; });
  var C = q.c.split('|'), mv = [], av = [], res = [], placed = [], places = [], byName = {}, id = 0, ST = { r: 'raw', p: 'painted', s: 'painter' };
  function place(name, par, kind) { var k = (par || '') + '/' + name; if (!byName[k]) { byName[k] = ++id; places.push({ id: id, code: 'M' + id, parentId: par || null, kind: kind, name: name, sort: id, lengthCm: 800, depthCm: 80, heightCm: 100, liftCm: 20, maxKg: 1500, barsInLength: 1, noAdvice: false, note: '', updatedAt: 't' }); } return byName[k]; }
  q.d.split('~').forEach(function (g) { var i = g.indexOf(':'), pid = g.slice(0, i); g.slice(i + 1).split('_').forEach(function (t) {
    var a = t.split('*'), h = a[0].match(/^([\d.]+)([rps])\.(\d+)\.(-?\d+)\.(\d+)$/); if (!h) { console.error('bad ' + t); return; } var s = ST[h[2]], col = C[+h[3]] || '', n = +h[4], len = +h[1];
    mv.push({ id: mv.length + 1, createdAt: '2026-12-11T08:00:00Z', mtype: 'receipt', profileId: pid, profileDesc: '', fromState: '', fromColor: '', toState: s, toColor: col, qty: n, lengthM: len, weightKg: '', ref: '', note: '', adminName: 'בודק' });
    av.push({ profile_id: pid, profile_desc: '', length_m: len, state: s, color: col, on_hand: n, reserved: +h[5], available: n - h[5] });
    if (+h[5]) res.push({ id: res.length + 1, order_number: 'KG-9001', profile_id: pid, profile_desc: '', length_m: len, state: s, color: col, qty: +h[5], status: 'פעיל', source_ref: '' });
    (a[1] ? a[1].split('+') : []).forEach(function (x) { var y = x.match(/^([A-Z]+\d*)-(\d+)\.(\d+)$/), w = place(/^GL/.test(y[1]) ? 'גלריה' : /^X/.test(y[1]) ? 'חצר' : 'ראשי', 0, 'מחסן'), k = place(y[1], w, 'קנטיליבר'); placed.push({ placeId: place(y[2], k, 'מדף'), side: 1, profileId: pid, lengthM: len, state: s, color: col, qty: +y[3] }); });
  }); });
  var pos = [], cur = null; (q.p || '').split(';').filter(Boolean).forEach(function (t) { var i = t.indexOf(':'); if (i > 0) { var h = t.slice(0, i).split(','); cur = { po_number: h[0], customer_order_number: h[1] || null, expected_date: h[2], supplier_name: h[3], supplier_id: 1, status: h[4], po_type: h[5], currency: 'USD', items: [], received_items: [], sea_items: [] }; pos.push(cur); t = t.slice(i + 1); } var b = t.split('.'); cur.items.push({ itemId: b[0], cat: '', desc: '', qty: +b[1], length: +b[2], color: b[3] || '' }); });
  var mins = []; (q.m || '').split(',').filter(Boolean).forEach(function (t) { var a = t.split('='), k = a[0].split('|'); mins.push({ profileId: k[0], lengthM: +k[1], color: k[2] || '', qty: +a[1] }); });
  var codes = (q.k || '').split(',').filter(Boolean).map(function (t) { var a = t.split('='); return { supplier_id: 1, color_key: a[1], color_set: 'regular', supplier_code: a[0] }; });
  // fit=1: long real-life texts, to see that nothing is cut on a laptop
  if (q.fit) {
    var LONG = [['KGA6102', 'מסעד יד מלבני למעקה 120 מ"מ'], ['KGP2125', 'קורה כפולה למילוי רצועות 160 בודדת'], ['7046', 'מלבן 100X40X1.8'], ['KGP1272', 'דאבל T משולש 120']], CO = ['GJH7887G25', '9007 מטאלי', 'GCG9084G68', 'עץ בהיר', ''];
    for (var i = 0; i < 24; i++) pos.push({ po_number: 'PO-91' + (10 + i) + (i % 3 ? '' : '-ARZ'), customer_order_number: i % 2 ? 'KG-10' + (10 + i) : null, expected_date: i % 5 ? '2027-03-1' + i % 9 : '2026-12-01', supplier_name: ["וואצ'אנג", 'ריינה', 'ספק מקומי עם שם ארוך בע"מ'][i % 3], supplier_id: 1, status: ['נשלח לספק', 'אושר ע"י ספק', 'בדרך', 'התקבל חלקית'][i % 4], po_type: 'abroad', currency: 'USD',
      items: [{ itemId: String(1 + i), cat: LONG[i % 4][0], desc: LONG[i % 4][1], qty: 1250, length: 6, color: CO[i % 5] }], received_items: i % 4 === 3 ? [{ line: 0, qty: 250 }] : [], sea_items: i % 3 ? [] : [{ line: 0, qty: 600, container: 'TGHU1234567', eta: '2027-03-12' }, { line: 0, qty: 300, container: 'MSKU7654321', eta: '2027-03-20' }] });
    for (i = 0; i < 60; i++) mv.push({ id: 300 + i, createdAt: '2026-12-2' + i % 9 + 'T10:30:00Z', mtype: ['receipt', 'to_painter', 'from_painter', 'adjust', 'issue'][i % 5], profileId: String(1004 + i % 3), profileDesc: LONG[i % 4][1], fromState: ['', 'raw', 'painter', '', 'painted'][i % 5], fromColor: i % 5 > 1 ? CO[i % 4] : '', toState: ['raw', 'painter', 'painted', 'raw', ''][i % 5], toColor: i % 5 ? CO[i % 4] : '', qty: 0, lengthM: 6, weightKg: 1234.5, ref: 'GS-1005 / PO-1016-ARZ', note: i % 2 ? 'ספירה שנתית, נמצאו מוטות פגומים בקצה' : 'הועבר לפי תעודה', adminName: 'יורם מנהל ראשי', canceledBy: null });
    for (i = 0; i < 30; i++) { res.push({ id: 100 + i, order_number: 'KG-10' + (10 + i), profile_id: String(1004 + i % 3), profile_desc: LONG[i % 4][1], length_m: 6, state: ['raw', 'painted', 'painter'][i % 3], color: CO[i % 5], qty: 142, status: i % 6 ? 'פעיל' : 'שוחרר', source_ref: i % 2 ? 'PO-1016-ARZ' : 'GS-1005' }); av.push({ profile_id: String(20 + i), profile_desc: LONG[i % 4][1], length_m: 7, state: ['raw', 'painted', 'painter'][i % 3], color: CO[i % 4], on_hand: 1250, reserved: 142, available: 1108 }); }
  }
  window.__invCalls = [];
  var F = window.fetch; window.fetch = function (u, o) {
    var m = String(u && u.url || u).match(/\/rpc\/([a-z_0-9]+)/), n = m && m[1], A = null, r = null; try { A = JSON.parse(o.body); } catch (e) {}
    if (n === 'klil_stock_list') r = { ok: true, movements: mv, settings: {}, lengths: {} };
    if (n === 'klil_stock_available_list') r = { ok: true, rows: av, reservations: res };
    if (n === 'klil_purchase_list') r = { ok: true, suppliers: [{ id: 1, name: 'ספק', origin: 'abroad', currency: 'USD', active: true }], pos: pos };
    if (n === 'klil_wh_get') r = { ok: true, places: places, placed: placed, stock: av.filter(function (x) { return x.state !== 'painter'; }).map(function (x) { return { profileId: x.profile_id, desc: '', lengthM: x.length_m, state: x.state, color: x.color, qty: x.on_hand }; }), bundles: {} };
    if (n === 'klil_supplier_colors_get') r = { ok: true, customers: {}, codes: codes };
    if (n === 'klil_stock_mins_get') r = window.__noMins ? { code: 'PGRST202' } : { ok: true, mins: mins };
    if (n === 'klil_stock_mins_save') { window.__invCalls.push(A.p); if (window.__minsChanged) r = { ok: false, reason: 'changed' }; else { A.p.forEach(function (x) { mins = mins.filter(function (y) { return !(y.profileId === x.profileId && y.lengthM === x.lengthM && y.color === x.color); }); if (x.qty) mins.push(x); }); r = { ok: true, mins: mins }; } }
    if (n === 'klil_stock_mins_get' && window.__noMins) return Promise.resolve(new Response(JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.klil_stock_mins_get' }), { status: 404, headers: { 'content-type': 'application/json' } }));
    return r ? Promise.resolve(new Response(JSON.stringify(r), { status: 200, headers: { 'content-type': 'application/json' } })) : F.apply(this, arguments);
  };
  window.__inv = q;
})();
