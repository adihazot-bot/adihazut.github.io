// TEST PAGE ONLY. A small in-page server for klil_rep_* and klil_visit_*, same answers and rules as sql/rep_visits. Sample names only.
(function () {
  var MANY = /many/.test(location.hash), KEY = 'tv_db', TD = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
  function d(n) { return new Date(Date.parse(TD) + n * 864e5).toISOString().slice(0, 10); }
  function fresh() {
    var b = { seq: 10, groups: ["יורם א'", "יורם ב'", "יורם ג'"].map(function (n, i) { return { id: i + 1, name: n, repName: '', repPhone: '', username: '', active: false, pw: null, lastLogin: null }; }), sess: {}, cust: [], visits: [] };
    var city = ['אשקלון', 'שדרות', 'חולון', 'רמלה', 'יבנה'];
    b.cust.push({ id: 1, username: 'yoram_test', name: 'יורם בדיקה', contact: 'יורם', phone: '050-0000000', address: 'הדוגמה 1, אשקלון', groupId: 1 }, { id: 2, username: 'second', name: 'לקוח שני', contact: 'שני', phone: '050-0000001', address: '', groupId: null });
    for (var i = 3; i <= (MANY ? 703 : 60); i++) b.cust.push({ id: i, username: 'cust' + i, name: 'אלומיניום לדוגמה ' + i, contact: 'איש קשר ' + i, phone: '050-' + (1000000 + i), address: 'רחוב ' + i + ', ' + city[i % 5], groupId: i % 7 === 0 ? null : i % 5 === 0 ? 2 : 1, frozen: i === 9 });
    b.visits = [
      { id: 1, customerId: 3, date: d(-20), metWith: 'איש קשר 3', summary: 'סיור היכרות. עובדים היום עם ספק אחר, פתוחים לשמוע מחיר על קורות 200X50.', nextStep: 'להביא דוגמת צבע 9006', nextDate: d(-4), by: 'אבי לדוגמה', byKind: 'rep', groupId: 1 },
      { id: 2, customerId: 4, date: d(-7), metWith: 'איש קשר 4', summary: 'סוכם על הזמנה קטנה לניסיון. ביקשו שהמשלוח יגיע לפני הצהריים.', nextStep: 'לבדוק איתם איך עבר המשלוח', nextDate: d(0), by: 'אבי לדוגמה', byKind: 'rep', groupId: 1 },
      { id: 3, customerId: 6, date: d(-2), metWith: '', summary: 'לא היו במקום. השארתי קטלוג.', nextStep: 'לתאם בטלפון', nextDate: d(3), by: 'אבי לדוגמה', byKind: 'rep', groupId: 1 },
      { id: 4, customerId: 11, date: d(-1), metWith: 'איש קשר 11', summary: 'הכול בסדר, אין בקשות.', nextStep: '', nextDate: null, by: 'מנהל', byKind: 'admin', groupId: null }];
    return b;
  }
  if (/run=visits/.test(location.hash)) try { sessionStorage.removeItem(KEY); Object.keys(localStorage).forEach(function (k) { if (/^klil_rep_/.test(k)) localStorage.removeItem(k); }); } catch (e) {}
  var db; try { db = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) {} if (!db || MANY) db = fresh();
  if (/rep/.test(location.search)) { db.groups[0].repName = 'אבי לדוגמה'; db.groups[0].repPhone = db.groups[0].username = '0501112222'; db.groups[0].active = true; db.groups[0].pw = 'test-1234'; }
  if (/auto/.test(location.search)) { db.sess['rep-auto'] = 1; try { localStorage.setItem('klil_rep_token_v1', 'rep-auto'); } catch (e) {} }
  window.__tv = { get db() { return db; }, off: false, calls: [] };
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
  function g(id) { return db.groups.filter(function (x) { return x.id === +id; })[0]; }
  function cur(cid) { return db.visits.filter(function (v) { return v.customerId === cid && !v.del; }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id; }); }
  function pub(v) { return { id: v.id, customerId: v.customerId, date: v.date, metWith: v.metWith, summary: v.summary, nextStep: v.nextStep, nextDate: v.nextDate || null, by: v.by, byKind: v.byKind, groupId: v.groupId, edited: !!v.edited }; }
  function no(r) { return { ok: false, reason: r }; }
  function run(n, a) {
    var t = a.p_token, adm = t === 'test-token', rep = db.sess[t] && g(db.sess[t]); if (rep && !rep.active) rep = null;
    if (n === 'klil_rep_login') { var u = String(a.p_username || '').replace(/\D/g, ''); if (!u || !a.p_password) return no('missing'); var x = db.groups.filter(function (y) { return y.active && y.username === u && y.pw && y.pw === a.p_password; })[0]; if (!x) return no('bad'); var k = 'rep-' + (++db.seq); db.sess[k] = x.id; x.lastLogin = new Date().toISOString(); return { ok: true, token: k }; }
    if (n === 'klil_rep_logout') { delete db.sess[t]; return { ok: true }; }
    if (n === 'klil_rep_home') { if (!rep) return no('auth'); return { ok: true, rep: rep.repName, group: rep.name, today: TD, customers: db.cust.filter(function (c) { return c.groupId === rep.id; }).map(function (c) { var v = cur(c.id)[0] || {}; return { id: c.id, name: c.name, contact: c.contact, phone: c.phone, address: c.address, key: '', frozen: !!c.frozen, lastVisit: v.date || null, nextDate: v.nextDate || null, nextStep: v.nextStep || '' }; }) }; }
    if (!adm && !rep) return no('auth');
    var c = db.cust.filter(function (y) { return y.id === +(a.p_customer || (a.p && a.p.customerId)); })[0];
    if (n === 'klil_visit_list') { if (rep && (!c || c.groupId !== rep.id)) return no('not_yours'); return { ok: true, today: TD, visits: cur(c.id).map(function (v) { var p = pub(v); p.canEdit = adm || (v.byKind === 'rep' && v.groupId === rep.id && v.by === rep.repName); return p; }) }; }
    if (n === 'klil_visit_save') { var p = a.p; if (!String(p.summary || '').trim()) return no('summary_required'); if (!p.date || p.date > TD) return no('bad_date'); if (p.nextDate && p.nextDate <= p.date) return no('bad_next'); if (rep && c.groupId !== rep.id) return no('not_yours');
      var v = p.id ? db.visits.filter(function (y) { return y.id === +p.id; })[0] : { id: ++db.seq, customerId: c.id, by: adm ? 'בודק' : rep.repName, byKind: adm ? 'admin' : 'rep', groupId: adm ? null : rep.id };
      ['date', 'metWith', 'summary', 'nextStep', 'nextDate'].forEach(function (k) { v[k] = p[k]; }); if (p.id) v.edited = true; else db.visits.push(v); return { ok: true, visit: pub(v) }; }
    if (!adm) return no('auth');
    if (n === 'klil_rep_admin_get') return { ok: true, today: TD, master: true, groups: db.groups.map(function (y) { return { id: y.id, name: y.name, repName: y.repName, repPhone: y.repPhone, username: y.username, active: y.active, hasPassword: !!y.pw, lastLogin: y.lastLogin, customers: db.cust.filter(function (z) { return z.groupId === y.id; }).length }; }), customers: db.cust.map(function (z) { return { id: z.id, username: z.username, name: z.name, contact: z.contact, groupId: z.groupId }; }),
      visits: db.visits.filter(function (v) { return !v.del; }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id; }).map(function (v) { var q = pub(v); q.last = cur(v.customerId)[0].id === v.id; return q; }) };
    if (n === 'klil_rep_group_save') { var q = a.p, ph = String(q.repPhone || '').replace(/\D/g, ''); if (!q.name) return no('name_required'); if (q.repName && ph.length < 9) return no('phone_required'); if (db.groups.some(function (y) { return y.name === q.name && y.id !== +q.id; })) return no('name_taken'); if (q.repName && db.groups.some(function (y) { return y.username === ph && y.id !== +q.id; })) return no('phone_taken');
      var e = q.id ? g(q.id) : { id: ++db.seq, pw: null, repName: '' }; if (e.repName !== q.repName) { e.pw = null; e.lastLogin = null; Object.keys(db.sess).forEach(function (k) { if (db.sess[k] === e.id) delete db.sess[k]; }); }
      e.name = q.name; e.repName = q.repName; e.repPhone = e.username = q.repName ? ph : ''; e.active = !!(q.active && q.repName); if (!q.id) db.groups.push(e); return { ok: true, id: e.id, hasPassword: !!e.pw }; }
    if (n === 'klil_rep_password_new') { var h = g(a.p_id); h.pw = 'demo' + (++db.seq) + 'xyz'; return { ok: true, username: h.username, password: h.pw }; }
    if (n === 'klil_rep_assign') { db.cust.forEach(function (y) { if (a.p_customers.indexOf(y.id) >= 0) y.groupId = a.p_group; }); return { ok: true, n: 1 }; }
    if (n === 'klil_visit_delete') { db.visits.forEach(function (y) { if (y.id === a.p_id) y.del = true; }); return { ok: true }; }
    return no('server');
  }
  var prev = window.fetch;
  window.fetch = function (url, o) {
    var m = String(url && url.url || url).match(/\/rpc\/(klil_(?:rep|visit)_[a-z_]+)/); if (!m) { if (/supabase\.co/.test(String(url)) && !window.__testCalls) return Promise.reject(new Error('blocked')); return prev.apply(this, arguments); }
    window.__tv.calls.push(m[1]); if (window.__tv.off) return Promise.reject(new Error('offline'));
    var r = run(m[1], JSON.parse(o.body)); save();
    return Promise.resolve(new Response(JSON.stringify(r), { status: 200, headers: { 'content-type': 'application/json' } }));
  };
})();
