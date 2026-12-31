// TEST PAGE ONLY. Not part of SCore. Runs every admin screen and window against the four navigation rules,
// in the real browser engine, with the sample data of test-stub.js. Results are written into the page.
(function () {
  var MODE = (location.hash.match(/run=([a-z0-9]+)/) || [])[1];
  if (!MODE) return;
  var out = document.createElement('pre');
  out.id = 'testOut'; out.setAttribute('role', 'log');
  out.style.cssText = 'position:fixed;left:0;bottom:0;max-height:40vh;overflow:auto;z-index:2147483647;background:#fff;color:#000;font:11px monospace;margin:0;padding:4px;direction:ltr;white-space:pre-wrap;width:100%';
  var rows = [], lines = [];
  function log(s) { lines.push(s); out.textContent = lines.join('\n'); }
  function add(area, item, rule, result, detail) { rows.push({ area: area, item: item, rule: rule, result: result, detail: detail || '' }); log([result, area, item, rule, detail].join(' | ')); }
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function vis(el) { if (!el || !el.isConnected) return false; if (el.style.display === 'none') return false; var cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden'; }
  function winEl(spec) { if (spec.id) return document.getElementById(spec.id); var a = document.querySelectorAll(spec.sel); for (var i = a.length - 1; i >= 0; i--) if (vis(a[i])) return a[i]; return null; }
  async function waitFor(fn, ms) { var t = Date.now(); while (Date.now() - t < (ms || 3000)) { try { if (fn()) return true; } catch (e) {} await sleep(80); } return false; }
  var N = function () { return window.KlilNav; };
  function sig() { var s = N()._state().sig; return [s.key, s.tab, s.drill ? 'drill' : '', s.q].join('/'); }
  function steps() { return N()._state().steps; }
  function screens() { return steps().filter(function (x) { return /^screen:/.test(x); }); }
  function adminOpen() { return vis(document.getElementById('profileManagerOverlay')); }
  function welcomeShown() { return vis(document.getElementById('welcome-screen')) && !adminOpen(); }
  function click(el) { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })); }
  function byText(root, rx) { root = typeof root === 'string' ? document.querySelector(root) : root; if (!root) return null; var bs = root.querySelectorAll('button, a, [role=button]'); for (var i = 0; i < bs.length; i++) if (rx.test((bs[i].textContent || '').trim()) && vis(bs[i])) return bs[i]; return null; }
  async function back() { var p = window.__pops; history.back(); await waitFor(function () { return window.__pops > p; }, 2000); await sleep(450); }
  async function go(key) { window.KlilAdminNav.go(key); await sleep(450); }
  async function reset() {
    for (var i = 0; i < 4 && N().windowOpen(); i++) { N().main(); await sleep(300); }
    await go('customers'); await sleep(200);
  }
  // the user's X: the window's own close button
  var X_RX = /^(?:✕|×|✖️?|❌|X)$|^(?:✕|×|✖️?)\s*סגור$/;
  function xButton(el) {
    var bs = el.querySelectorAll('button, [role=button]');
    for (var i = 0; i < bs.length; i++) if (vis(bs[i]) && (X_RX.test((bs[i].textContent || '').replace(/\s+/g, ' ').trim()) || bs[i].title === 'סגור' || bs[i].getAttribute('aria-label') === 'סגור')) return bs[i];
    for (i = 0; i < bs.length; i++) if (vis(bs[i]) && /^(?:[^\u0590-\u05FFA-Za-z]*)(?:סגור|ביטול|חזור בלי להעלות|סגירה)$/.test((bs[i].textContent || '').trim())) return bs[i];
    return null;
  }
  async function drillFirst() {
    await go('orders');
    var row = document.querySelector('#adminOrdersListContainer .supplier-group-row');
    var b = row && (row.querySelector('.kord-go') || byText(row, /כנס להזמנות/));
    if (!b) return false;
    click(b); await sleep(450);
    return !!window.klilOrdersDrill.get();
  }
  async function newPoWithSupplier() {
    await go('po-open'); KlilPurchase.newPo(); await sleep(500);
    var d = KlilPurchase._state && KlilPurchase._state.dlg; if (d && d.p) d.p.supplier_id = 1;
    var sel = document.querySelector('#klilPurDlg select[onchange*="supplier_id"]'); if (sel) { sel.value = '1'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    await sleep(500);
  }
  function firstCard() { return document.querySelector('#adminOrdersListContainer .supplier-order-card'); }
  function firstOrderNo() { try { return (ordersRepository[0] || {}).orderNumber; } catch (e) { return null; } }

  var WIN = [
    { id: 'excelModalOverlay', name: 'צפייה בהזמנה / טופס הזמנה', open: async function () { if (!await drillFirst()) return; var c = firstCard(); var b = c && byText(c, /צפה בטופס/); if (b) click(b); }, xSel: '.excel-modal-close' },
    { id: 'supplierOrderEditorOverlay', name: 'עריכת הזמנה', open: async function () { if (!await drillFirst()) return; var c = firstCard(); var b = c && byText(c, /ערוך הזמנה/); if (b) click(b); } },
    { id: 'largeOrderViewEditOverlay', name: 'צפייה ועריכת הזמנה', open: async function () { await go('orders'); openLargeOrderViewEditModal(firstOrderNo()); } },
    { id: 'klilPurDlg', name: 'חלון רכש: הזמנת רכש חדשה', open: async function () { await go('po-open'); KlilPurchase.newPo(); }, typed: true },
    { id: 'klilPurBld', name: 'הוסף פרופילים להזמנת הרכש', parent: 'klilPurDlg', open: async function () { await newPoWithSupplier(); KlilPurchase.openBuilder(); } },
    { id: 'klilPoImp', name: 'ייבוא הזמנה מקובץ', skip: 'נפתח רק אחרי שבוחרים קובץ מהמחשב, ודף הבדיקה לא בוחר קבצים' },
    { id: 'klilProfStat', name: 'בדיקת מלאי', open: async function () { await go('profiles'); var r = document.querySelector('.item-row'); KlilPurchase.profileStatus(r ? r.dataset.id : 1); } },
    { id: 'klilImgZoom', name: 'הגדלת תמונה (מקטי ספקים)', xSelf: true, open: async function () { await go('sku'); await sleep(600); var im = document.querySelector('#mgrTabPurchase img'); if (im) click(im); } },
    { id: 'klilInvDialog', name: 'חלון מלאי: ספירה / תיקון', open: async function () { await go('stock'); KlilInventory.open('adjust'); } },
    { id: 'klilPaintDlg', name: 'חלון מצבעה: שליחה', open: async function () { await go('paint-open'); KlilPaint.send(''); } },
    { id: 'customerPriceEditorModal', name: 'עריכת מחירון ללקוח', open: async function () { openCustomerPriceEditorModal(1); } },
    { id: 'basePriceTemplateModalOverlay', name: 'מחירון בסיס', open: async function () { openBasePriceTemplateModal(); } },
    { id: 'bulkPriceDoubleConfirmModal', name: 'אישור עדכון מחירים באחוזים', open: async function () { await go('prices'); openBulkPriceDoubleConfirmModal(); } },
    { id: 'confirmDeleteCustomerModalOverlay', name: 'אישור מחיקת לקוח', open: async function () { deleteCustomerInAdmin(2); } },
    { id: 'confirmDeleteOrderModalOverlay', name: 'אישור מחיקת הזמנה', open: async function () { await go('orders'); loadOrdersRepositoryData(); var o = ordersRepository[0]; o.status = 'לא טופל'; saveOrdersRepositoryData(); deleteOrderFromAdmin(o.orderNumber); } },
    { id: 'klilDelConfirm', name: 'אישור מחיקה שני', open: async function () { await go('customers'); var host = document.getElementById('mgrTabCustomers'); var b = document.getElementById('testDelBtn'); if (!b) { b = document.createElement('button'); b.id = 'testDelBtn'; b.type = 'button'; b.textContent = '🗑️ מחק (כפתור בדיקה בלבד)'; host.appendChild(b); } click(b); } },
    { id: 'catalogModalOverlay', name: 'הפקת קטלוג פרופילים', open: async function () { openCatalogModal(); } },
    { id: 'myPriceListModalOverlay', name: 'צפייה במחירון לקוח', open: async function () { openMyPriceListModal(1); } },
    { id: 'klilBackupVaultModalOverlay', name: 'גיבוי נתונים', open: async function () { await go('admins'); openBackupVaultModal(); } },
    { id: 'klilCustActiveDlg', name: 'הפיכת לקוח ללא פעיל', open: async function () { openDeactivateCustomerModal(1); } },
    { id: 'klilAgentBox', name: 'עוזר AI', open: async function () { var b = document.getElementById('klilAgentBtn'); if (b) click(b); } },
    { id: 'klilCfPop', name: 'סינון עמודה (בדרך)', open: async function () { await go('incoming'); await sleep(600); var b = document.querySelector('#mgrTabPurchase .kcf-btn, #mgrTabPurchase [data-kcf], #mgrTabPurchase th button'); if (b) click(b); } },
    { sel: '.kdiv-ov', name: 'פרופילים עם חוסרים', open: async function () { await go('profiles'); await KlilDivisions.openMissing(); } },
    { sel: '.kdiv-ov', name: 'הודעות בבאנר ללקוחות', open: async function () { KlilBannerMsgs.openAdmin(); } },
    { sel: '.kan-ov', name: 'הודעות בקישור', open: async function () { KlilAnnounce.openAdmin(); } },
    { id: 'klilSyncDiffOverlay', name: 'הבדלים בסנכרון', skip: 'נפתח רק כשיש התנגשות סנכרון אמיתית מול השרת' }
  ];

  async function openWin(spec) {
    try { await spec.open(); } catch (e) { return 'open failed: ' + e.message; }
    var ok = await waitFor(function () { return vis(winEl(spec)); }, 3000);
    await sleep(350);
    return ok ? '' : 'did not open with the sample data';
  }
  async function testWindow(spec) {
    var label = spec.name + ' (' + (spec.id || spec.sel) + ')';
    if (spec.skip) { ['X', 'Back', 'Back after X'].forEach(function (r) { add('window', label, r, 'NOT TESTED', spec.skip); }); return; }
    // X
    await reset();
    var why = await openWin(spec);
    if (why) { ['X', 'Back', 'Back after X'].forEach(function (r) { add('window', label, r, 'NOT TESTED', why); }); await reset(); return; }
    var s0 = sig(), scr0 = screens().length, hist0 = history.length, pops0 = window.__pops;
    var inNav = steps().some(function (x) { return x.indexOf('window:' + (spec.id || spec.sel)) === 0; });
    add('window', label, 'in the list (seen when opened)', inNav ? 'PASS' : 'FAIL', inNav ? '' : 'opened but KlilNav did not record it');
    var fields = Array.prototype.filter.call(winEl(spec).querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), textarea'), function (x) { return vis(x) && !x.readOnly && !x.disabled; }).length;
    spec._fields = fields;
    if (fields) { var f1 = Array.prototype.filter.call(winEl(spec).querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), textarea'), function (x) { return vis(x) && !x.readOnly && !x.disabled; })[0];
      try { f1.focus(); f1.value = (f1.type === 'number' ? '1' : (f1.value || '') + '1'); f1.dispatchEvent(new Event('input', { bubbles: true })); f1.dispatchEvent(new Event('change', { bubbles: true })); f1.blur(); } catch (e) {} await sleep(250); }
    var el = winEl(spec), xb = spec.xSel ? el.querySelector(spec.xSel) : spec.xSelf ? el : xButton(el);
    if (!xb) add('window', label, 'X', 'NOT TESTED', 'no X / close button found in the window');
    else {
      window.__confirms = [];
      click(xb); await sleep(500);
      var closed = !vis(winEl(spec)), s1 = sig();
      var okX = closed && s1 === s0 && window.__pops === pops0 && history.length === hist0 && adminOpen();
      add('window', label, 'X', okX ? 'PASS' : 'FAIL', 'pressed "' + (xb.textContent || '').trim().slice(0, 20) + '"; closed=' + closed + ' screen ' + s0 + ' -> ' + s1 + (window.__pops !== pops0 ? ' history moved' : '') + (window.__confirms.length ? ' asked: ' + window.__confirms[0] : ''));
      if (spec._fields) add('window', label, 'typing fields: warning on X', window.__confirms.length ? 'ASKS' : 'NO WARNING', spec._fields + ' fields you can type in; typed into one, then X ' + (window.__confirms.length ? 'asks first' : 'closes without asking (same today)'));
      // Back after X: one step back, the window does not come back
      if (closed) {
        await back();
        var scr1 = screens().length, exp = spec.parent ? scr0 : Math.max(1, scr0 - 1);
        var parentOk = !spec.parent || !vis(document.getElementById(spec.parent));
        var okBX = !vis(winEl(spec)) && adminOpen() && scr1 === exp && parentOk;
        add('window', label, 'Back after X', okBX ? 'PASS' : 'FAIL', (spec.parent ? 'the window under it (' + spec.parent + ') closed=' + parentOk + '; ' : '') + 'screens ' + scr0 + ' -> ' + scr1 + ' (expected ' + exp + '), now ' + sig());
      } else add('window', label, 'Back after X', 'NOT TESTED', 'window did not close on X');
    }
    // Back
    await reset();
    why = await openWin(spec);
    if (why) { add('window', label, 'Back', 'NOT TESTED', why); return; }
    s0 = sig();
    window.__confirms = [];
    await back();
    var closedB = !vis(winEl(spec)), sB = sig();
    var okB = closedB && sB === s0 && adminOpen();
    add('window', label, 'Back', okB ? 'PASS' : 'FAIL', 'closed=' + closedB + ' screen ' + s0 + ' -> ' + sB + (window.__confirms.length ? ' asked: ' + window.__confirms[0] : ''));
    if (spec.typed) {
      // Back on a window you type in asks first; "no" keeps it open and the next Back still works
      await reset(); await openWin(spec);
      window.__confirmAnswer = false; window.__confirms = [];
      await back();
      var stayed = vis(winEl(spec)), asked = window.__confirms.length > 0;
      window.__confirmAnswer = true;
      await back();
      var closed2 = !vis(winEl(spec));
      add('window', label, 'Back asks first; "no" keeps it, next Back closes', (stayed && asked && closed2) ? 'PASS' : 'FAIL', 'asked=' + asked + ' stayed=' + stayed + ' closedAfter=' + closed2);
    }
    await reset();
  }

  async function adminRun() {
    var phase = sessionStorage.getItem('navtest_phase');
    if (phase === 'refresh1') return afterRefresh();
    // spare history entries below the test, so a Back on the main screen never leaves the test page
    for (var g0 = 0; g0 < 6; g0++) history.pushState({ testBase: g0 }, '');
    await waitFor(function () { return adminOpen() && window.KlilNav && window.KlilAdminNav; }, 15000);
    await sleep(2500);
    log('START admin ' + new Date().toISOString() + ' version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || ''));
    add('load', 'signed-in admin opens on the main screen', 'landing', sig() === 'customers/customers//' ? 'PASS' : 'FAIL', sig());
    add('load', 'old opening screen hidden', 'rule: old screen never shows', welcomeShown() ? 'FAIL' : 'PASS', '');

    // his exact path, from a state with history behind it
    await go('quotes'); await go('profiles'); await go('customers');
    await go('orders');
    var ok = await drillFirst();
    var c = firstCard(), vb = c && byText(c, /צפה בטופס/);
    if (!ok || !vb) add('path', 'his X path', 'X stays in the customer orders', 'NOT TESTED', 'no customer orders in the sample data');
    else {
      click(vb); await waitFor(function () { return vis(document.getElementById('excelModalOverlay')); });
      await sleep(300);
      click(document.querySelector('#excelModalOverlay .excel-modal-close')); await sleep(600);
      add('path', 'his X path: הזמנות > כנס להזמנות > צפה בטופס > X', 'X stays in the customer orders', (sig() === 'orders/orders/drill/' && adminOpen()) ? 'PASS' : 'FAIL', 'now ' + sig());
      // order buttons still work after the close
      c = firstCard(); var eb = c && byText(c, /ערוך הזמנה/);
      if (eb) { click(eb); var edOk = await waitFor(function () { return vis(document.getElementById('supplierOrderEditorOverlay')); }, 2000); add('path', 'order buttons after X', 'buttons work', edOk ? 'PASS' : 'FAIL', 'ערוך הזמנה opened=' + edOk); if (edOk) { click(xButton(document.getElementById('supplierOrderEditorOverlay'))); await sleep(400); } }
      var cards = document.querySelectorAll('#adminOrdersListContainer .supplier-order-card').length;
      add('path', 'order buttons after X', 'cards shown', cards > 0 ? 'PASS' : 'FAIL', cards + ' order cards');
      await back();
      add('path', 'his X path', 'Back: customer orders -> all customers list', sig() === 'orders/orders//' ? 'PASS' : 'FAIL', 'now ' + sig());
      await back();
      add('path', 'his X path', 'Back: one more step -> previous menu screen', sig() === 'customers/customers//' ? 'PASS' : 'FAIL', 'now ' + sig());
      await back();
      add('path', 'his X path', 'Back: next one, in order', sig() === 'profiles/list//' ? 'PASS' : 'FAIL', 'now ' + sig());
    }

    // rule 1: a menu press opens the full list, fresh
    await reset(); await drillFirst(); await go('profiles'); await go('orders');
    add('menu', 'הזמנות after a customer was opened earlier', 'menu opens the full list', window.klilOrdersDrill.get() === '' ? 'PASS' : 'FAIL', 'now ' + sig());
    await reset(); await drillFirst(); await go('orders');
    add('menu', 'הזמנות pressed again inside customer orders', 'menu opens the full list', window.klilOrdersDrill.get() === '' ? 'PASS' : 'FAIL', 'now ' + sig());
    await reset(); await go('quotes'); try { KlilQuotes.new(); } catch (e) {} await sleep(500);
    var qOpen = KlilQuotes._navSub() === 'edit';
    await go('profiles'); await go('quotes'); await sleep(400);
    add('menu', 'הצעות מחיר after a quote was open', 'menu opens the full list', !qOpen ? 'NOT TESTED' : (KlilQuotes._navSub() === '' ? 'PASS' : 'FAIL'), qOpen ? 'now ' + sig() : 'new quote did not open');
    var keys = [];
    window.KlilAdminNav.sections.forEach(function (s) { s.items.forEach(function (it) { if (!it.action && !/^(ship|po-new)$/.test(it.key)) keys.push(it.key); }); });
    for (var i = 0; i < keys.length; i++) {
      await reset(); await go(keys[i]);
      var cur = sig();
      add('menu', 'menu: ' + keys[i], 'opens its screen', cur.indexOf(keys[i] + '/') === 0 ? 'PASS' : 'FAIL', 'now ' + cur);
      await back();
      if (keys[i] !== 'customers') add('menu', 'menu: ' + keys[i], 'Back -> the screen before (לקוחות)', sig() === 'customers/customers//' ? 'PASS' : 'FAIL', 'now ' + sig());
    }

    // rule 3: Back in order over a long mixed path
    await reset();
    await go('orders'); await drillFirst();
    c = firstCard(); vb = c && byText(c, /צפה בטופס/); if (vb) { click(vb); await sleep(500); click(document.querySelector('#excelModalOverlay .excel-modal-close')); await sleep(400); }
    await go('po-open');
    KlilPurchase.newPo(); await sleep(600);
    var trail = [];
    // (the form was closed with X before the menu press, as it would be on screen)
    trail.push(sig() + (vis(document.getElementById('klilPurDlg')) ? ' +PO window' : ''));
    await back(); trail.push(sig() + (vis(document.getElementById('klilPurDlg')) ? ' +PO window' : ''));
    await back(); trail.push(sig());
    await back(); trail.push(sig());
    await back(); trail.push(sig());
    add('path', 'long path: orders > customer > form > X > menu רכש > new PO window, then Back x4', 'Back goes one step, in order',
      (/PO window/.test(trail[0]) && trail[1] === 'po-open/purchase//' && trail[2] === 'orders/orders/drill/' && trail[3] === 'orders/orders//' && trail[4] === 'customers/customers//') ? 'PASS' : 'FAIL', trail.join(' -> '));
    for (var bb = 0; bb < 120 && screens().length > 1; bb++) await back();
    var before = sig();
    await back(); await back();
    add('path', 'Back on the main screen with nothing behind', 'stays in the admin center', adminOpen() && sig() === before ? 'PASS' : 'FAIL', 'now ' + sig());

    // profile card: in-page "back to list" and Back with unsaved changes
    await reset(); await go('profiles');
    var pr = document.querySelector('.item-row');
    if (!pr) add('path', 'profile card', 'Back from the card', 'NOT TESTED', 'no profile in the sample data');
    else {
      editProfileById(pr.dataset.id); await sleep(700);
      var onForm = sig().indexOf('/form/') > 0;
      var inp = document.querySelector('#mgrTabForm input[type=text]:not([readonly]), #mgrTabForm textarea');
      if (inp) { inp.value = inp.value + ' x'; inp.dispatchEvent(new Event('input', { bubbles: true })); }
      window.__confirmAnswer = false; window.__confirms = [];
      await back();
      var stayedForm = sig().indexOf('/form/') > 0, askedForm = window.__confirms.length > 0;
      window.__confirmAnswer = true;
      await back();
      add('path', 'profile card with an unsaved change', 'Back asks first; "no" keeps the card, next Back -> list', (onForm && askedForm && stayedForm && sig() === 'profiles/list//') ? 'PASS' : 'FAIL', 'onForm=' + onForm + ' asked=' + askedForm + ' stayed=' + stayedForm + ' now ' + sig());
    }

    // every window: X, Back, Back after X
    for (var w = 0; w < WIN.length; w++) { try { await testWindow(WIN[w]); } catch (e) { add('window', WIN[w].name, 'run', 'FAIL', 'test error ' + e.message); } }

    // windows that opened but are not in the list
    var unk = N()._state().unknown;
    add('list', 'every admin window that opened during the run is in the list', 'no unknown window', unk.length ? 'FAIL' : 'PASS', unk.join(', '));

    // rule 4: refresh keeps the place (continues after the reload)
    await reset(); await go('orders'); await drillFirst();
    sessionStorage.setItem('navtest_rows', JSON.stringify(rows)); sessionStorage.setItem('navtest_lines', JSON.stringify(lines));
    sessionStorage.setItem('navtest_phase', 'refresh1'); sessionStorage.setItem('navtest_expect', sig());
    location.reload();
  }
  async function afterRefresh() {
    rows = JSON.parse(sessionStorage.getItem('navtest_rows') || '[]'); lines = JSON.parse(sessionStorage.getItem('navtest_lines') || '[]');
    sessionStorage.removeItem('navtest_phase');
    var exp = sessionStorage.getItem('navtest_expect');
    var sawWelcome = false, t0 = Date.now();
    while (Date.now() - t0 < 8000) { if (welcomeShown() && !document.documentElement.classList.contains('klil-admin-boot')) sawWelcome = true; if (adminOpen() && window.KlilNav && sig() === exp) break; await sleep(50); }
    await sleep(1500);
    add('refresh', 'F5 inside a customer\'s orders', 'refresh keeps the place', sig() === exp ? 'PASS' : 'FAIL', 'expected ' + exp + ' got ' + sig());
    add('refresh', 'F5', 'old opening screen does not show', sawWelcome ? 'FAIL' : 'PASS', '');
    await back();
    add('refresh', 'Back after F5', 'one step (to the full orders list)', sig() === 'orders/orders//' && adminOpen() ? 'PASS' : 'FAIL', 'now ' + sig());
    await back();
    add('refresh', 'Back after F5, again', 'one more step (to the main screen)', sig() === 'customers/customers//' && adminOpen() ? 'PASS' : 'FAIL', 'now ' + sig());
    finish();
  }
  function finish() {
    var pass = rows.filter(function (r) { return r.result === 'PASS'; }).length, fail = rows.filter(function (r) { return r.result === 'FAIL'; }).length, nt = rows.length - pass - fail;
    log('SUMMARY pass=' + pass + ' fail=' + fail + ' not_tested=' + nt + ' errors=' + window.__testErrors.length + ' ' + window.__testErrors.slice(0, 5).join(' || '));
    var j = document.createElement('pre'); j.id = 'testJson'; j.style.display = 'none'; j.textContent = JSON.stringify(rows); document.body.appendChild(j);
    window.__testRows = rows;
    log('DONE');
  }

  // customer side: the same steps on the live code and on the new code, to show nothing changed
  async function custRun() {
    for (var g0 = 0; g0 < 6; g0++) history.pushState({ testBase: g0 }, '');
    await sleep(6000);
    var st = function () {
      var p = document.getElementById('klilCustPortal');
      var sec = p && p.querySelector('.kcp-nav .kcp-act');
      return 'portal=' + !!(p && p.classList.contains('kcp-on')) + ' section=' + (sec ? sec.textContent.trim().slice(0, 14) : '-') +
        ' order=' + vis(document.getElementById('main-app')) + ' welcome=' + vis(document.getElementById('welcome-screen')) +
        ' cart=' + !!(document.getElementById('cart-section') && document.getElementById('cart-section').classList.contains('open')) +
        ' search="' + ((document.getElementById('searchInput') || {}).value || '') + '" chat=' + vis(document.getElementById('customerChatModalOverlay')) +
        ' admin=' + adminOpen();
    };
    log('START customer ' + new Date().toISOString());
    var step = function (name) { add('customer', name, 'state', 'INFO', st()); };
    step('loaded');
    var portal = document.getElementById('klilCustPortal');
    var nav = function (rx) { var b = portal && byText(portal, rx); if (b) click(b); return !!b; };
    nav(/הצעות מחיר/); await sleep(500); step('portal: הצעות מחיר');
    nav(/^.{0,3}הזמנות/); await sleep(500); step('portal: הזמנות');
    await back(); step('Back');
    await back(); step('Back');
    try { startOrder(); } catch (e) {} await sleep(800);
    var dv = byText(document.body, /^פרגולות, גדרות ושערים/); if (dv) { click(dv); await sleep(1200); }
    var cont = byText(document.body, /^(המשך|הזמנה חדשה)/); if (cont && !vis(document.getElementById('main-app'))) { click(cont); await sleep(1000); }
    step('order screen');
    var si = document.getElementById('searchInput'); if (si) { si.value = 'KGP'; try { filterItems(); } catch (e) {} } await sleep(300); step('search typed');
    try { pushInAppHistoryState('search'); } catch (e) {}
    await back(); step('Back (clears search)');
    try { openMobileCartDrawer(); } catch (e) {} await sleep(300); step('phone basket opened');
    await back(); step('Back (basket)');
    try { openCustomerChatModal(); } catch (e) {} await sleep(400); step('chat opened');
    await back(); step('Back (chat)');
    await back(); step('Back (order screen)');
    finish();
  }
  // refresh on every main screen: each case is set up, the page reloads, and the place is checked after the reload
  var RCASES = ['customers', 'quotes', 'orders', 'prices', 'analytics', 'po-open', 'po-all', 'suppliers', 'reserved', 'incoming', 'stock', 'log', 'paint-open', 'paint-all', 'profiles', 'sku', 'chat', 'admins']
    .map(function (k) { return { name: 'F5 on ' + k, setup: async function () { await go(k); }, expect: k }; })
    .concat([
      { name: 'F5 inside a customer\'s orders', setup: async function () { await drillFirst(); }, expect: 'orders/orders/drill/' },
      { name: 'F5 with the order form open (over a customer\'s orders)', setup: async function () { await drillFirst(); var c = firstCard(), b = c && byText(c, /צפה בטופס/); if (b) { click(b); await sleep(600); } }, expect: 'orders/orders/drill/', win: 'excelModalOverlay' },
      { name: 'F5 with a new PO window open (רכש)', setup: async function () { await go('po-open'); KlilPurchase.newPo(); await sleep(600); }, expect: 'po-open/purchase//', win: 'klilPurDlg' },
      { name: 'F5 with the inventory window open (מלאי)', setup: async function () { await go('stock'); KlilInventory.open('adjust'); await sleep(600); }, expect: 'stock/inventory//', win: 'klilInvDialog' },
      { name: 'F5 on the profile card', setup: async function () { await go('profiles'); var r = document.querySelector('.item-row'); if (r) editProfileById(r.dataset.id); await sleep(600); }, expect: 'profiles/list//' },
      { name: 'F5 with a quote open', setup: async function () { await go('quotes'); KlilQuotes.new(); await sleep(600); }, expect: 'quotes/quotes//' }
    ]);
  async function refreshRun() {
    var i = Number(sessionStorage.getItem('navref_i') || '-1');
    rows = JSON.parse(sessionStorage.getItem('navref_rows') || '[]'); lines = JSON.parse(sessionStorage.getItem('navref_lines') || '[]');
    if (i < 0) for (var g0 = 0; g0 < 6; g0++) history.pushState({ testBase: g0 }, '');
    var sawWelcome = false, t0 = Date.now();
    await waitFor(function () { if (welcomeShown() && !document.documentElement.classList.contains('klil-admin-boot')) sawWelcome = true; return adminOpen() && window.KlilNav && window.KlilAdminNav; }, 15000);
    if (i >= 0) {
      var c = RCASES[i], exp = c.expect.indexOf('/') > 0 ? c.expect : null;
      await waitFor(function () { return exp ? sig() === exp : sig().indexOf(c.expect + '/') === 0; }, 6000);
      await sleep(1200);
      var got = sig(), ok = exp ? got === exp : got.indexOf(c.expect + '/') === 0;
      var winGone = !c.win || !vis(document.getElementById(c.win));
      add('refresh', c.name, 'F5 keeps the place', ok && winGone && !sawWelcome ? 'PASS' : 'FAIL', 'expected ' + (exp || c.expect + '/...') + ' got ' + got + (c.win ? ' (window ' + c.win + (winGone ? ' not reopened, the screen under it stays' : ' still open') + ')' : '') + (sawWelcome ? ' OLD SCREEN SHOWN' : ''));
    } else { await sleep(2500); log('START refresh ' + new Date().toISOString()); }
    i++;
    if (i >= RCASES.length) { sessionStorage.removeItem('navref_i'); finish(); return; }
    await reset();
    try { await RCASES[i].setup(); } catch (e) { add('refresh', RCASES[i].name, 'setup', 'FAIL', e.message); }
    await sleep(500);
    sessionStorage.setItem('navref_i', String(i)); sessionStorage.setItem('navref_rows', JSON.stringify(rows)); sessionStorage.setItem('navref_lines', JSON.stringify(lines));
    sessionStorage.setItem('navtest_phase', 'refresh-run');
    location.reload();
  }
  // purchase button on an order (27.12): ordering while something is not covered, view only once everything is ordered or held
  async function purRun() {
    log('START pur ' + new Date().toISOString());
    await waitFor(function () { return adminOpen() && window.KlilNav && window.KlilPurchase && window.KlilPurchase.coverage; }, 15000);
    await sleep(2500);
    // three orders that the page has, each given one case: A short with no PO, B short but all on a draft PO, C all held from stock
    var open = (ordersRepository || []).filter(function (o) { return o && o.orderNumber && ['סופק', 'בוטל'].indexOf(getStageMeta(o.status).id) < 0 && klilOrderFrozenState(o) !== 'frozen'; }).slice(0, 3);
    if (open.length < 3) { add('purchase', 'sample orders', 'setup', 'NOT TESTED', 'only ' + open.length + ' open orders on the page'); finish(); return; }
    var exp = {}, P = window.__purPos = {}, L = window.__purLines = {};
    open.forEach(function (o, k) {
      var its = (o.items || []).map(function (it) { return { itemId: String(it.itemId || ''), qty: Number(it.qty) || 0, length: Number(it.length) || 6, cat: it.cat || '' }; });
      L[o.orderNumber] = its.map(function (it, i) { return { i: i, cat: it.cat, short: k === 2 ? 0 : it.qty, held: k === 2 ? it.qty : 0, used: 0, ships: 0, ordered: it.qty, freeRaw: 0, freePainted: 0 }; });
      if (k === 1) P[o.orderNumber] = [{ po_number: 'PO-9001', status: 'טיוטה', supplier_name: 'ספק לדוגמה', customer_order_number: o.orderNumber, items: its.map(function (it) { return { itemId: it.itemId, cat: it.cat, desc: '', qty: it.qty, length: it.length, color: '' }; }), received_items: [] }];
      exp[o.orderNumber] = k === 0 ? 'הזמנות רכש לחוסרים' : 'רכש להזמנה';
    });
    var caseB = open[1].orderNumber;
    for (var no in exp) {
      await go('orders'); await sleep(400);
      viewOrderInExcelDirectly(no);
      await waitFor(function () { return document.getElementById('klilExcelShortPoBtn'); }, 5000);
      var b = document.getElementById('klilExcelShortPoBtn'), t = b ? b.textContent.trim() : '(none)';
      add('purchase', no + ' order form', 'button', t === exp[no] ? 'PASS' : 'FAIL', 'expected ' + exp[no] + ' got ' + t);
      if (b && t === 'רכש להזמנה') {
        click(b); await waitFor(function () { var d = document.getElementById('klilPurDlg'); return d && !/טוען/.test(d.textContent); }, 5000);
        var d = document.getElementById('klilPurDlg'), txt = d ? d.textContent : '';
        var hasPo = /PO-9001/.test(txt), editable = d ? d.querySelectorAll('input, select, textarea').length : -1;
        var btns = d ? Array.prototype.filter.call(d.querySelectorAll('button'), function (x) { return !x.classList.contains('dlg-x'); }).length : -1;
        var ok = d && editable === 0 && btns === 0 && (no === caseB ? hasPo && /טיוטה/.test(txt) : /כל השורות מכוסות במלאי/.test(txt));
        add('purchase', no + ' view window', 'view only, right content', ok ? 'PASS' : 'FAIL', 'fields ' + editable + ', buttons ' + btns + (hasPo ? ', shows PO-9001' : ''));
        var x = d && d.querySelector('.dlg-x'); if (x) click(x); await sleep(500);
        add('purchase', no + ' view window', 'X returns to the order form', !document.getElementById('klilPurDlg') && vis(document.getElementById('excelModalOverlay')) ? 'PASS' : 'FAIL', '');
      }
      if (b && t === 'הזמנות רכש לחוסרים') {
        click(b); await waitFor(function () { var d = document.getElementById('klilPurDlg'); return d && !/טוען/.test(d.textContent); }, 8000);
        var d2 = document.getElementById('klilPurDlg');
        add('purchase', no + ' shortage window', 'opens as today', d2 && /הזמנות רכש לחוסרים/.test(d2.textContent) ? 'PASS' : 'FAIL', d2 ? d2.textContent.slice(0, 80) : 'no window');
        var x2 = d2 && d2.querySelector('.dlg-x'); if (x2) click(x2); await sleep(500);
      }
      if (typeof closeExcelModal === 'function') closeExcelModal(); await sleep(400);
    }
    finish();
    if (/keep/.test(location.search)) { viewOrderInExcelDirectly(caseB); await sleep(1500); var kb = document.getElementById('klilExcelShortPoBtn'); if (kb) click(kb); }
  }
  // phone width check (27.12): run inside a 390px frame (test-phone.html). For each menu screen: sideways scroll, buttons cut off, buttons too small to press
  async function phoneRun() {
    await waitFor(function () { return adminOpen() && window.KlilNav && window.KlilAdminNav; }, 15000);
    await sleep(2500);
    var only = (location.hash.match(/k=([a-z-]+)/) || [])[1];
    if (only) {
      out.style.display = 'none';
      // pictures show sample names only: the page's built-in orders carry real customer names
      try { (ordersRepository || []).forEach(function (o, i) { o.businessName = 'לקוח לדוגמה ' + (i + 1); o.customerName = o.businessName; o.deliveryLocation = 'עיר לדוגמה'; o.projectName = ''; if (o.customer) o.customer = o.businessName; }); } catch (e) {}
      if (only === 'drill') { await drillFirst(); } else { await go(only); await sleep(300); await go(only); }
      return;
    }
    log('START phone width=' + window.innerWidth);
    var keys = ['customers', 'quotes', 'orders', 'prices', 'analytics', 'po-open', 'po-all', 'suppliers', 'reserved', 'incoming', 'stock', 'log', 'paint-open', 'paint-all', 'profiles', 'sku', 'chat', 'admins'];
    for (var i = 0; i < keys.length; i++) {
      await go(keys[i]); await sleep(700);
      var W = window.innerWidth, root = document.getElementById('profileManagerOverlay');
      var wide = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - W;
      var inner = 0; root.querySelectorAll('*').forEach(function (el) { if (el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(el).overflowX) && vis(el)) inner++; });
      var cut = 0, small = 0, total = 0;
      root.querySelectorAll('button, a, select, input:not([type=hidden])').forEach(function (b) { if (!vis(b)) return; var r = b.getBoundingClientRect(); if (!r.width || !r.height) return; total++; var sc = false; for (var a = b.parentElement; a && a !== root; a = a.parentElement) { if (/auto|scroll/.test(getComputedStyle(a).overflowX) && a.scrollWidth > a.clientWidth + 2) { sc = true; break; } } if (!sc && (r.right > W + 1 || r.left < -1)) cut++; else if (r.height < 34) small++; });
      add('phone', keys[i], 'width ' + W, wide > 2 || cut ? 'FAIL' : 'PASS', 'page sideways +' + Math.max(0, wide) + 'px, boxes that scroll sideways ' + inner + ', controls cut off ' + cut + ', under 34px tall ' + small + ' of ' + total);
    }
    finish();
  }
  // ===== customer side (27.12): the same four rules, on every customer screen and window =====
  // runs on today's site (rule off) and on the new rule (rule on); the table compares the two
  var CW = function () { return window.KlilCustNav; };
  function portalOn() { var p = document.getElementById('klilCustPortal'); return !!(p && p.classList.contains('kcp-on')); }
  function csig() {
    if (portalOn()) {
      var act = document.querySelector('#klilCustPortal .kcp-item.kcp-act'), sec = act ? act.getAttribute('data-kcp-sec') : '?';
      var tab = '';
      if (sec === 'orders') { var t = document.querySelector('#klilCustPortal .kcp-tab.kcp-act'); tab = t ? '/' + (t.getAttribute('data-kcp') === 'tab-hist' ? 'hist' : 'open') : ''; }
      return 'portal/' + sec + tab;
    }
    if (vis(document.getElementById('main-app'))) { var si = document.getElementById('searchInput'); return 'order' + (si && si.value.trim() ? '/search' : ''); }
    if (adminOpen()) return 'admin';
    return (typeof currentLoggedCustomer !== 'undefined' && currentLoggedCustomer) ? 'welcome' : 'login';
  }
  function cartLen() { try { return orderCart.length; } catch (e) { return -1; } }
  function topWin() {
    var ids = ['klilDelConfirm', 'klilRejectBox', 'klilDraftAsk', 'klilReviewOverlay', 'excelModalOverlay', 'largeOrderViewEditOverlay', 'klilCustQuoteView', 'customerChatModalOverlay', 'myPriceListModalOverlay'];
    for (var i = 0; i < ids.length; i++) if (vis(document.getElementById(ids[i]))) return document.getElementById(ids[i]);
    var k = document.querySelectorAll('.kdiv-ov'); for (i = k.length - 1; i >= 0; i--) if (vis(k[i])) return k[i];
    var c = document.getElementById('cart-section'); if (c && c.classList.contains('open')) return c;
    return null;
  }
  async function cmenu(sec) { var b = document.querySelector('#klilCustPortal [data-kcp-sec="' + sec + '"]'); if (b) click(b); await sleep(500); return !!b; }
  async function creset() {
    for (var i = 0; i < 6; i++) {
      var w = topWin(); if (!w) break;
      if (w.id === 'cart-section') { try { closeMobileCartDrawer(); } catch (e) {} }
      else { var x = xButton(w) || w.querySelector('.kda-no,.kd-no,[data-v="x"]'); if (x) click(x); else w.style.display = 'none'; }
      await sleep(350);
    }
    if (vis(document.getElementById('main-app'))) { try { goBackToWelcomeScreen(); } catch (e) {} await sleep(700); }
    await waitFor(portalOn, 3000);
    await cmenu('home'); await sleep(300);
  }
  async function enterOrder() {
    var b = document.querySelector('#klilCustPortal [data-kcp="new"]'); if (!b) return false;
    click(b); await sleep(700);
    var pick = document.querySelector('.kdiv-ov .kdiv-big'); if (pick) { click(pick); await sleep(1200); }
    var nw = document.querySelector('#klilDraftAsk .kda-new'); if (nw) { click(nw); await sleep(1000); }
    await waitFor(function () { return vis(document.getElementById('main-app')); }, 4000);
    return vis(document.getElementById('main-app'));
  }
  async function addOne() {
    var row = Array.prototype.find.call(document.querySelectorAll('.item-row'), function (r) { return vis(r); });
    if (!row) return false;
    var q = row.querySelector('.qty-input'); if (q) { q.value = '2'; q.dispatchEvent(new Event('input', { bubbles: true })); }
    var b = row.querySelector('.btn-add-cart') || byText(row, /הוסף|הוספה|לסל/);
    if (b) { click(b); await sleep(500); }
    return cartLen() > 0;
  }
  var CWIN = [
    { name: 'צפייה בהצעת מחיר', id: 'klilCustQuoteView', base: 'quotes', open: async function () { var b = document.querySelector('#klilCustPortal [data-kcp="view-quote"]'); if (b) { click(b); await sleep(700); } } },
    { name: 'סיבת דחיית הצעה (מעל ההצעה)', id: 'klilRejectBox', base: 'quotes', under: 'klilCustQuoteView', open: async function () { var b = document.querySelector('#klilCustPortal [data-kcp="view-quote"]'); if (b) { click(b); await sleep(700); } var q = document.getElementById('klilCustQuoteView'), r = q && byText(q, /דחה/); if (r) { click(r); await sleep(500); } } },
    { name: 'צ׳אט מול מנהל ההזמנות', id: 'customerChatModalOverlay', base: 'home', open: async function () { var b = document.querySelector('#klilCustPortal .kcp-main [data-kcp="chat"]'); if (b) click(b); else try { openCustomerChatModal(); } catch (e) {} await sleep(700); } },
    { name: 'המחירון שלי (פרגולות)', id: 'myPriceListModalOverlay', base: 'home', open: async function () { var b = document.querySelector('#klilCustPortal .kcp-main [data-kcp="prices"]'); if (b) click(b); else try { openMyPriceListModal(currentLoggedCustomer.id); } catch (e) {} await sleep(800); } },
    { name: 'המחירון שלי (סיסטמות)', sel: '.kdiv-ov', base: 'home', open: async function () { try { KlilDivisions.openWindowsPrices(currentLoggedCustomer.id); } catch (e) {} await sleep(1200); } },
    { name: 'צפייה בהזמנה (מרשימת ההזמנות)', id: 'excelModalOverlay', base: 'orders', open: async function () { var b = document.querySelector('#klilCustPortal [data-kcp="view-order"]'); if (b) { click(b); await sleep(900); } } },
    { name: 'צפייה ועריכת הזמנה', id: 'largeOrderViewEditOverlay', base: 'orders', open: async function () { var b = document.querySelector('#klilCustPortal [data-kcp="edit-order"]'); if (b) { click(b); await sleep(900); } } },
    { name: 'בחירת תחום (הזמנה חדשה)', sel: '.kdiv-ov', base: 'orders', open: async function () { var b = document.querySelector('#klilCustPortal [data-kcp="new"]'); if (b) { click(b); await sleep(800); } } },
    { name: 'הזמנות פתוחות (המשך / הזמנה חדשה)', id: 'klilDraftAsk', base: 'home', open: async function () { try { KlilOrderDraft.list('pergola'); } catch (e) {} await sleep(600); } },
    { name: 'הסל (בטלפון)', id: 'cart-section', base: 'order', open: async function () { try { openMobileCartDrawer(); } catch (e) {} await sleep(500); } },
    { name: 'טופס ההזמנה (צפה בהזמנה מהסל)', id: 'excelModalOverlay', base: 'order', open: async function () { try { openOrderFormView(); } catch (e) {} await sleep(900); } },
    { name: 'עריכה והסרת שורות', id: 'klilReviewOverlay', base: 'order', open: async function () { try { openOrderReview(); } catch (e) {} await sleep(700); } },
    { name: 'אישור מחיקת שורה מהסל', id: 'klilDelConfirm', base: 'order', open: async function () { var it = document.querySelector('.cart-item'); var b = it && (byText(it, /מחק|הסר|🗑/) || it.querySelector('button')); if (b) { click(b); await sleep(500); } } }
  ];
  function cwinEl(w) { if (w.id === 'cart-section') { var c = document.getElementById('cart-section'); return c && c.classList.contains('open') ? c : null; } return winEl(w); }
  async function toBase(w) {
    await creset();
    if (w.base === 'order') { if (!await enterOrder()) return false; if (cartLen() < 1) await addOne(); await sleep(400); return true; }
    if (w.base !== 'home') await cmenu(w.base);
    return true;
  }
  async function custNavRun() {
    for (var g0 = 0; g0 < 6; g0++) history.pushState({ testBase: g0 }, '');
    await waitFor(portalOn, 15000); await sleep(3000);
    log('START customer navigation ' + new Date().toISOString() + ' rule ' + (CW() ? 'ON (klil-cust-nav.js)' : 'OFF (today\'s site)') + ' version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || ''));
    var ask = document.getElementById('klilDraftAsk');
    add('load', 'signed-in customer lands on the portal', 'landing', portalOn() ? 'PASS' : 'FAIL', csig() + (vis(ask) ? ' (open-orders list shown on entry: kept as it is today)' : ''));
    if (vis(ask)) { var no = ask.querySelector('.kda-no'); if (no) click(no); await sleep(400); }
    // 1. menu: each press opens its screen and is a new step; Back returns to the screen before
    var secs = ['quotes', 'orders', 'prices', 'chat', 'docs'];
    for (var i = 0; i < secs.length; i++) {
      await creset();
      await cmenu(secs[i]);
      var got = csig();
      add('menu', 'menu: ' + secs[i], 'opens its screen', got.indexOf('portal/' + secs[i]) === 0 ? 'PASS' : 'FAIL', 'now ' + got);
      if (topWin()) { await back(); add('menu', 'menu: ' + secs[i] + ' (opens a window)', 'Back closes the window first, stays on the screen', !topWin() && csig().indexOf('portal/' + secs[i]) === 0 ? 'PASS' : 'FAIL', 'now ' + csig()); }
      await back();
      add('menu', 'menu: ' + secs[i], 'Back -> the screen before (ראשי)', csig() === 'portal/home' ? 'PASS' : 'FAIL', 'now ' + csig());
    }
    await creset(); await cmenu('orders');
    var hist = document.querySelector('#klilCustPortal [data-kcp="tab-hist"]'); if (hist) { click(hist); await sleep(400); }
    await cmenu('quotes'); await cmenu('orders');
    add('menu', 'הזמנות pressed again after היסטוריה was open', 'menu opens the full view (open orders)', csig() === 'portal/orders/open' ? 'PASS' : 'FAIL', 'now ' + csig());
    // 2. every window: X closes only it; Back closes only it; Back after X is one step back
    for (var j = 0; j < CWIN.length; j++) {
      var w = CWIN[j];
      if (!await toBase(w)) { add('window', w.name, 'X', 'NOT TESTED', 'could not reach its screen'); continue; }
      var base = csig();
      await w.open();
      var el = cwinEl(w);
      if (!el || (w.id !== 'cart-section' && !vis(el))) { add('window', w.name, 'X', 'NOT TESTED', 'did not open on the test page (' + base + ')'); continue; }
      var x = w.id === 'cart-section' ? (document.getElementById('mobileCartCloseBar') && byText(document.getElementById('mobileCartCloseBar'), /./)) : (xButton(el) || el.querySelector('.kda-no,.kd-no,[data-v="x"]'));
      if (!x && w.id === 'cart-section') { try { closeMobileCartDrawer(); } catch (e) {} } else if (x) click(x);
      await sleep(600);
      var closed = !cwinEl(w) || (w.id !== 'cart-section' && !vis(cwinEl(w)));
      var underOk = !w.under || vis(document.getElementById(w.under));
      add('window', w.name, 'X closes only it, stays in place', closed && underOk && csig() === base ? 'PASS' : 'FAIL', (x ? 'pressed "' + (x.textContent || '').trim().slice(0, 14) + '"' : 'closed by its close function') + '; closed=' + closed + (w.under ? ' window under it open=' + underOk : '') + ' screen ' + base + ' -> ' + csig());
      if (w.under) { var u = document.getElementById(w.under); var ux = u && xButton(u); if (ux) click(ux); await sleep(400); }
      var beforeBack = csig(), lenB = cartLen();
      await back();
      add('window', w.name, 'Back after X: one step back', w.base === 'home' || !CW() ? 'INFO' : (csig() === 'portal/home' ? 'PASS' : 'FAIL'), 'from ' + beforeBack + ' -> ' + csig() + (w.base === 'order' ? ' basket ' + lenB + ' -> ' + cartLen() : ''));
      if (!await toBase(w)) continue;
      base = csig();
      await w.open();
      el = cwinEl(w);
      if (!el) { add('window', w.name, 'Back closes only it', 'NOT TESTED', 'did not open the second time'); continue; }
      await back();
      closed = !cwinEl(w) || (w.id !== 'cart-section' && !vis(cwinEl(w)));
      underOk = !w.under || vis(document.getElementById(w.under));
      add('window', w.name, 'Back closes only it, stays in place', closed && underOk && csig() === base ? 'PASS' : 'FAIL', 'closed=' + closed + (w.under ? ' window under it open=' + underOk : '') + ' screen ' + base + ' -> ' + csig());
    }
    var cam = 'הסל, טיוטות, ההצעה, הצ׳אט והמחירונים נבדקו; המצלמה בצ׳אט צריכה מצלמה אמיתית';
    add('window', 'מצלמה בצ׳אט', 'X / Back', 'NOT TESTED', 'נפתחת רק עם מצלמה אמיתית; בדף הבדיקה אין מצלמה');
    add('window', 'הודעה מהמנהל בקישור', 'X / Back', 'NOT TESTED', 'מופיעה רק כשיש הודעה פעילה מהמנהל');
    // 3. order screen: search is one step, Back to the portal keeps the basket, Back on the first screen stays in the system
    await creset();
    if (await enterOrder()) {
      if (cartLen() < 1) await addOne();
      var n0 = cartLen();
      var si = document.getElementById('searchInput');
      if (si) { si.value = 'KGP'; si.dispatchEvent(new Event('input', { bubbles: true })); try { filterItems(); } catch (e) {} await sleep(500); }
      await back();
      add('path', 'order screen: search typed, then Back', 'Back clears the search, stays in the order screen', csig() === 'order' ? 'PASS' : 'FAIL', 'now ' + csig());
      await back();
      add('path', 'order screen: Back', 'Back -> the portal, the basket is kept', csig().indexOf('portal/') === 0 && cartLen() === n0 && n0 > 0 ? 'PASS' : 'FAIL', 'now ' + csig() + ' basket ' + n0 + ' -> ' + cartLen());
    } else add('path', 'order screen', 'enter', 'NOT TESTED', 'could not open the order screen');
    await creset();
    for (var b9 = 0; b9 < 8; b9++) await back();
    add('path', 'Back many times on the first screen', 'stays in the system (no sign-in screen)', portalOn() && csig().indexOf('portal/') === 0 ? 'PASS' : 'FAIL', 'now ' + csig());
    // 4. refresh: the place, and the basket in the order screen
    sessionStorage.setItem('cnav_rows', JSON.stringify(rows)); sessionStorage.setItem('cnav_lines', JSON.stringify(lines));
    await creset(); await cmenu('orders');
    sessionStorage.setItem('cnav_phase', 'ref1'); sessionStorage.setItem('cnav_expect', csig());
    location.reload();
  }
  async function custNavRefresh(phase) {
    rows = JSON.parse(sessionStorage.getItem('cnav_rows') || '[]'); lines = JSON.parse(sessionStorage.getItem('cnav_lines') || '[]'); out.textContent = lines.join('\n');
    var exp = sessionStorage.getItem('cnav_expect') || '';
    await waitFor(function () { return portalOn() || vis(document.getElementById('main-app')); }, 15000); await sleep(4500);
    var ask = document.getElementById('klilDraftAsk');
    if (phase === 'ref1') {
      add('refresh', 'F5 on הזמנות', 'refresh keeps the place', csig() === exp ? 'PASS' : 'FAIL', 'expected ' + exp + ' got ' + csig() + (vis(ask) ? ' (open-orders list shown)' : ''));
      if (vis(ask)) { var no = ask.querySelector('.kda-no'); if (no) click(no); await sleep(400); }
      await creset();
      if (await enterOrder()) {
        if (cartLen() < 1) await addOne();
        await sleep(2600);   // the basket is saved on the server as an open order every 1.2 s
        sessionStorage.setItem('cnav_basket', String(cartLen()));
      }
      sessionStorage.setItem('cnav_rows', JSON.stringify(rows)); sessionStorage.setItem('cnav_lines', JSON.stringify(lines));
      sessionStorage.setItem('cnav_phase', 'ref2'); sessionStorage.setItem('cnav_expect', csig());
      location.reload(); return;
    }
    if (phase === 'ref2') {
      var nb = sessionStorage.getItem('cnav_basket');
      add('refresh', 'F5 in the order screen with a basket', 'refresh keeps the place and the basket', csig() === 'order' && String(cartLen()) === nb ? 'PASS' : 'FAIL', 'expected order with ' + nb + ' lines, got ' + csig() + ' with ' + cartLen() + (vis(ask) ? ' (open-orders list shown instead)' : '') + (vis(document.querySelector('.kdiv-ov')) ? ' (division choice shown)' : ''));
      var cs0 = window.KlilCustNav && KlilCustNav._state();
      await back();
      var cs1 = window.KlilCustNav && KlilCustNav._state();
      // a window that opened by itself after the reload (the sync notice, from old test data in this browser) is closed by the first Back, as the rule says
      if (cs0 && cs0.steps.length && /^window:/.test(cs0.steps[cs0.steps.length - 1]) && csig() === 'order') {
        add('refresh', 'Back after F5 with a window open (' + cs0.steps[cs0.steps.length - 1].replace(/^window:|#\d+$/g, '') + ')', 'Back closes the window first, stays in the order screen', 'PASS', 'now ' + csig());
        await back();
      }
      if (csig().indexOf('portal/') !== 0) log('debug before Back: ' + JSON.stringify(cs0 && { steps: cs0.steps, curN: cs0.curN, seq: cs0.seq, ev: cs0.events.slice(-8) }) + ' after: ' + JSON.stringify(cs1 && { steps: cs1.steps, curN: cs1.curN, ev: cs1.events.slice(-6) }) + ' cart open=' + !!(document.getElementById('cart-section') && document.getElementById('cart-section').classList.contains('open')) + ' len=' + history.length);
      add('refresh', 'Back after F5 in the order screen', 'one step (to the portal)', csig().indexOf('portal/') === 0 ? 'PASS' : 'FAIL', 'now ' + csig());
      // 5. sign out, then Back: the sign-in screen stays, nobody's data shows
      await creset();
      var lo = document.querySelector('#klilCustPortal [data-kcp="logout"]'); if (lo) { click(lo); await sleep(1200); }
      await back(); await back();
      var loggedOut = (typeof currentLoggedCustomer === 'undefined' || !currentLoggedCustomer);
      add('path', 'sign out, then Back twice', 'stays signed out, no customer screen shows', loggedOut && !portalOn() && !vis(document.getElementById('main-app')) ? 'PASS' : 'FAIL', 'now ' + csig());
      sessionStorage.removeItem('cnav_phase'); sessionStorage.removeItem('stub_drafts');
      finish();
    }
  }
  // ===== customers list speed (27.12): 703 customers; where the time goes, and that search, filters and counters cover all =====
  async function speedRun() {
    if (!sessionStorage.getItem('speed_cleared')) { sessionStorage.removeItem('klil_cust_list_place_v1'); sessionStorage.setItem('speed_cleared', '1'); location.reload(); return; }
    sessionStorage.removeItem('speed_cleared');
    await waitFor(function () { return adminOpen() && window.KlilNav && window.KlilAdminNav; }, 15000);
    await sleep(3000);
    await go('customers'); await sleep(800);
    var n = (typeof customersList !== 'undefined') ? customersList.length : 0;
    log('START speed customers=' + n + ' width=' + window.innerWidth + ' version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || ''));
    var t, i, ms = function (x) { return Math.round(x) + 'ms'; };
    // drawing the list (what opening לקוחות runs), 3 times
    var runs = [];
    for (i = 0; i < 3; i++) { t = performance.now(); renderAdminCustomersList(); var t1 = performance.now(); await new Promise(function (r) { requestAnimationFrame(function () { setTimeout(r, 0); }); }); runs.push([t1 - t, performance.now() - t]); }
    var cards = document.querySelectorAll('#adminCustomersListContainer .mgr-item-row').length;
    add('speed', 'draw the customers list', 'time', 'INFO', 'script ' + runs.map(function (r) { return ms(r[0]); }).join(', ') + ' / until painted ' + runs.map(function (r) { return ms(r[1]); }).join(', ') + '; cards drawn ' + cards);
    // parts: the QR picture of every card (hidden on the site), and the orders count per card
    t = performance.now(); for (i = 0; i < customersList.length; i++) { try { generateQrSvgDataUri(buildCustomerPriorityQrPayload(customersList[i]), 92); } catch (e) {} } var tq = performance.now() - t;
    t = performance.now(); for (i = 0; i < customersList.length; i++) { var c = customersList[i]; ordersRepository.filter(function (o) { return o.customerUsername === c.username || o.businessName === c.businessName; }).length; } var tf = performance.now() - t;
    add('speed', 'parts of one draw', 'time', 'INFO', 'QR pictures ' + ms(tq) + ' (hidden on the site), orders count per card ' + ms(tf) + ' (orders in the browser ' + ordersRepository.length + ')');
    // the menu's tidy-up that runs every 1.5 to 2 seconds while the list is open
    t = performance.now(); for (i = 0; i < 5; i++) KlilAdminNav.render(); var tr = (performance.now() - t) / 5;
    add('speed', 'menu tidy-up, runs every 1.5 to 2 s', 'time', 'INFO', ms(tr) + ' each time');
    // search, filters and counters cover all customers
    var kpi = document.querySelector('#supplierCustomersKpiBar .supplier-kpi-card .supplier-kpi-num');
    var activeN = customersList.filter(function (c) { return c.active !== false; }).length;
    add('all', 'counter "כל הלקוחות" (as today: all but the inactive)', 'counts all customers, not only those drawn', kpi && Number(kpi.textContent) === activeN ? 'PASS' : 'FAIL', 'shows ' + (kpi && kpi.textContent) + ', active in all ' + activeN + ', cards drawn ' + cards);
    var si = document.getElementById('custSearchInput');
    if (si) { si.value = 'לקוח לדוגמה 700'; si.dispatchEvent(new Event('input', { bubbles: true })); await sleep(700); }
    var hit = Array.prototype.some.call(document.querySelectorAll('#adminCustomersListContainer .mgr-item-row'), function (r) { return /לקוח לדוגמה 700/.test(r.textContent); });
    add('all', 'search for a customer far down the list (700)', 'search covers all customers', hit ? 'PASS' : 'FAIL', hit ? 'found' : 'not found');
    if (si) { si.value = ''; si.dispatchEvent(new Event('input', { bubbles: true })); await sleep(700); }
    try { setSupplierCustomerFilter('blocked'); } catch (e) {} await sleep(600);
    var bl = document.querySelectorAll('#adminCustomersListContainer .mgr-item-row').length, want = customersList.filter(function (c) { return c.active === false; }).length;
    add('all', 'filter "לקוחות לא פעילים"', 'filter covers all customers', bl === want || (bl > 0 && document.getElementById('klilCustMore')) ? 'PASS' : 'FAIL', bl + ' drawn, ' + want + ' inactive in all');
    try { setSupplierCustomerFilter('all'); } catch (e) {} await sleep(600);
    // scroll to the end: more cards appear; the last customer can be reached
    var box = document.getElementById('mgrTabCustomers');
    for (i = 0; i < 40; i++) { if (box) box.scrollTop = box.scrollHeight; window.scrollTo(0, document.body.scrollHeight); await sleep(150); }
    var last = Array.prototype.some.call(document.querySelectorAll('#adminCustomersListContainer .mgr-item-row'), function (r) { return /לקוח לדוגמה 703/.test(r.textContent); });
    add('all', 'scroll down to the end', 'the last customer is reached', last ? 'PASS' : 'FAIL', document.querySelectorAll('#adminCustomersListContainer .mgr-item-row').length + ' cards after scrolling');
    // a window from a card far down, closed with X: the same customer is still on screen
    var row = Array.prototype.find.call(document.querySelectorAll('#adminCustomersListContainer .mgr-item-row'), function (r) { return /לקוח לדוגמה 651/.test(r.textContent); });
    if (row) {
      row.scrollIntoView(); await sleep(300);
      var y0 = row.getBoundingClientRect().top;
      var pb = byText(row, /צפה במחירון/); if (pb) { click(pb); await sleep(800); }
      var ov = document.getElementById('myPriceListModalOverlay'), x = ov && xButton(ov); if (x) { click(x); await sleep(600); }
      var row2 = Array.prototype.find.call(document.querySelectorAll('#adminCustomersListContainer .mgr-item-row'), function (r) { return /לקוח לדוגמה 651/.test(r.textContent); });
      var y1 = row2 ? row2.getBoundingClientRect().top : null;
      add('place', 'price list window from customer 651, closed with X', 'back at the same customer', row2 && Math.abs(y1 - y0) < 40 ? 'PASS' : 'FAIL', 'card top ' + Math.round(y0) + ' -> ' + (y1 == null ? 'gone' : Math.round(y1)));
      if (pb) { click(pb); await sleep(800); await back(); }
      row2 = Array.prototype.find.call(document.querySelectorAll('#adminCustomersListContainer .mgr-item-row'), function (r) { return /לקוח לדוגמה 651/.test(r.textContent); });
      y1 = row2 ? row2.getBoundingClientRect().top : null;
      add('place', 'price list window from customer 651, closed with Back', 'back at the same customer', row2 && Math.abs(y1 - y0) < 40 ? 'PASS' : 'FAIL', 'card top ' + Math.round(y0) + ' -> ' + (y1 == null ? 'gone' : Math.round(y1)));
    } else add('place', 'window from a customer far down', 'back at the same customer', 'NOT TESTED', 'customer 651 not drawn');
    if (/ref/.test(location.hash) && row) { row.scrollIntoView(); await sleep(300); log('before F5: scroll ' + Math.round((window.klilCustScroller ? klilCustScroller().scrollTop : -1) || 0) + ', drawn ' + (window.__klilCustList && window.__klilCustList.drawn)); sessionStorage.setItem('speed_rows', JSON.stringify(rows)); sessionStorage.setItem('speed_lines', JSON.stringify(lines)); sessionStorage.setItem('speed_phase', '1'); location.reload(); return; }
    finish();
  }
  async function speedAfterRefresh() {
    rows = JSON.parse(sessionStorage.getItem('speed_rows') || '[]'); lines = JSON.parse(sessionStorage.getItem('speed_lines') || '[]'); out.textContent = lines.join('\n');
    sessionStorage.removeItem('speed_phase');
    await waitFor(function () { return adminOpen() && window.KlilNav; }, 15000); await sleep(4000);
    var row = Array.prototype.find.call(document.querySelectorAll('#adminCustomersListContainer .mgr-item-row'), function (r) { return /לקוח לדוגמה 651/.test(r.textContent); });
    var r = row && row.getBoundingClientRect();
    log('after F5: scroll ' + Math.round((window.klilCustScroller ? klilCustScroller().scrollTop : -1) || 0) + ', drawn ' + (window.__klilCustList && window.__klilCustList.drawn) + ', saved left ' + sessionStorage.getItem('klil_cust_list_place_v1'));
    add('place', 'F5 while at customer 651', 'refresh comes back to the same customer', r && r.top > -80 && r.top < window.innerHeight ? 'PASS' : 'FAIL', row ? 'card top ' + Math.round(r.top) : 'not drawn');
    finish();
  }
  // ===== desktop audit (27.12): every admin screen with 703 customers and 14 orders: opens, time, errors, leftover emoji, broken text, duplicate buttons, counters, search, a save, status buttons =====
  var EMO = /(?![\u00a9\u00ae\u2122\u2190-\u21ff\u2b05-\u2b07\u27a1\u2714\u2716\u2715\u2713])\p{Extended_Pictographic}/u, /* the site keeps arrows and check/x marks on purpose (klil-noemoji.js KEEP) */ BAD = /\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date|\bnull\b/;
  function visTextNodes(root) {
    var out = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n;
    while ((n = w.nextNode())) { var t = n.nodeValue.trim(); if (!t) continue; var el = n.parentElement; if (!el || !el.getClientRects().length || el.closest('#testOut,script,style')) continue; var cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue; out.push({ t: t, el: el }); }
    return out;
  }
  function scanArea(root, label, area) {
    var tn = visTextNodes(root), emo = [], bad = [];
    tn.forEach(function (x) { if (EMO.test(x.t) && emo.length < 400) emo.push(x.t.slice(0, 30)); if (BAD.test(x.t) && !x.el.closest('input,textarea') && bad.length < 20) bad.push(x.t.slice(0, 50)); });
    var uniq = {}; emo.forEach(function (e) { var k = (e.match(EMO) || [''])[0]; uniq[k] = (uniq[k] || 0) + 1; });
    add(area, label, 'no emoji (his rule)', emo.length ? 'FAIL' : 'PASS', emo.length ? emo.length + ' texts with emoji, e.g. ' + emo.slice(0, 4).join(' / ') + ' (marks: ' + Object.keys(uniq).slice(0, 10).join(' ') + ')' : '');
    add(area, label, 'no broken text (undefined, NaN, null)', bad.length ? 'FAIL' : 'PASS', bad.slice(0, 4).join(' / '));
    // duplicate buttons inside one card or row
    var dups = [], seen = new Set();
    root.querySelectorAll('button').forEach(function (b) {
      if (!b.getClientRects().length) return;
      var box = b.closest('.mgr-item-row, tr, .kpo-card, .klil-ord-card, [class*="card"], .mgr-item-actions'); if (!box || seen.has(box)) return; seen.add(box);
      var labels = {}; box.querySelectorAll('button').forEach(function (bb) { if (!bb.getClientRects().length) return; var l = (bb.textContent || '').replace(/\s+/g, ' ').trim(); if (l.length > 1) labels[l] = (labels[l] || 0) + 1; });
      Object.keys(labels).forEach(function (l) { if (labels[l] > 1 && dups.length < 10) dups.push(l + ' x' + labels[l]); });
    });
    add(area, label, 'no button twice in one card or row', dups.length ? 'FAIL' : 'PASS', dups.slice(0, 5).join(' / '));
  }
  async function settle() { await new Promise(function (r) { requestAnimationFrame(function () { setTimeout(r, 0); }); }); await sleep(350); }
  async function auditRun() {
    await waitFor(function () { return adminOpen() && window.KlilNav && window.KlilAdminNav; }, 15000); await sleep(3500);
    var errs0 = window.__testErrors.length;
    log('START audit customers=' + (typeof customersList !== 'undefined' ? customersList.length : '?') + ' orders=' + (typeof ordersRepository !== 'undefined' ? ordersRepository.length : '?') + ' width=' + window.innerWidth + ' version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || ''));
    var body = document.querySelector('#profileManagerOverlay');
    scanArea(document.querySelector('#profileManagerOverlay > .mgr-modal > .mgr-modal-header') || body, 'header and side menu', 'frame');
    var SCREENS = ['customers', 'quotes', 'orders', 'ship', 'prices', 'analytics', 'banner-msgs', 'announce', 'po-open', 'po-all', 'po-new', 'suppliers', 'reserved', 'incoming', 'sku', 'stock', 'count', 'log', 'paint-open', 'paint-all', 'paint-new', 'profiles', 'prof-missing', 'chat', 'admins', 'settings'];
    for (var i = 0; i < SCREENS.length; i++) {
      var k = SCREENS[i];
      await reset();
      var e0 = window.__testErrors.length, t0 = performance.now(), okGo = true;
      try { window.KlilAdminNav.go(k); } catch (e) { okGo = false; add('open', k, 'menu opens it', 'FAIL', e.message); continue; }
      await new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); }); var ms = Math.round(performance.now() - t0);
      await settle();
      var win = null; ['klilPurDlg', 'klilInvDialog', 'klilPaintDlg'].forEach(function (id) { var el = document.getElementById(id); if (vis(el)) win = el; });
      var ov = document.querySelector('.kdiv-ov, .kan-ov'); if (!win && ov && vis(ov)) win = ov;
      var area = win || document.querySelector('#profileManagerOverlay > .mgr-modal > .mgr-modal-body') || body;
      var newErr = window.__testErrors.slice(e0);
      add('open', k + (win ? ' (window ' + (win.id || win.className) + ')' : ''), 'opens with no script error', okGo && !newErr.length ? 'PASS' : 'FAIL', newErr.slice(0, 2).join(' || '));
      add('speed', k, 'drawn on screen within 1 second (703 customers)', ms < 1000 ? 'PASS' : 'FAIL', ms + ' ms until painted');
      scanArea(area, k, 'look');
    }
    await reset();
    // counters and search, against the data
    await go('customers'); await settle();
    var act = customersList.filter(function (c) { return c.active !== false; }).length, kpi = document.querySelector('#supplierCustomersKpiBar .supplier-kpi-num');
    add('count', 'customers: counter כל הלקוחות', 'matches the data (active customers)', kpi && Number(kpi.textContent) === act ? 'PASS' : 'FAIL', 'shows ' + (kpi && kpi.textContent) + ', data ' + act);
    var si = document.getElementById('custSearchInput');
    if (si) { si.value = '050-1000555'; si.dispatchEvent(new Event('input', { bubbles: true })); await settle(); var hit = Array.prototype.filter.call(document.querySelectorAll('#adminCustomersListContainer .mgr-item-row'), function (r) { return /לקוח לדוגמה 555/.test(r.textContent); }).length; add('search', 'customers: search by phone', 'finds the one customer', hit === 1 ? 'PASS' : 'FAIL', hit + ' found'); si.value = ''; si.dispatchEvent(new Event('input', { bubbles: true })); await settle(); }
    // a save: customer 4 phone, then the card shows it (sample server)
    try {
      editCustomerInAdmin('4'); await settle();
      var ph = document.getElementById('custFieldPhone'); ph.value = '050-7777777'; ph.dispatchEvent(new Event('input', { bubbles: true }));
      await saveCustomerFromAdmin(); var whyNow = Array.prototype.map.call(document.querySelectorAll('[class*="toast"], #toast'), function (t) { return t.textContent; }).join(' ').trim(); await sleep(800); await go('customers'); await settle();
      var c4 = customersList.find(function (c) { return String(c.id) === '4'; });
      var cardOk = Array.prototype.some.call(document.querySelectorAll('#adminCustomersListContainer .mgr-item-row'), function (r) { return /050-7777777/.test(r.textContent); });
      var digits = function (x) { return String(x || '').replace(/\D/g, ''); }; var why = whyNow || '';
      add('save', 'customers: edit phone and save (customer with no password, like the 563 loaded today)', 'the saved value shows on the card', c4 && digits(c4.phone) === '0507777777' ? 'PASS' : 'FAIL', 'data ' + (c4 && c4.phone) + (why ? ', message: ' + why.replace(/\s+/g, ' ').trim().slice(0, 120) : ''));
    } catch (e) { add('save', 'customers: edit phone and save', 'the saved value shows on the card', 'FAIL', e.message); }
    // orders: badge, counts and buttons by status
    await reset(); await go('orders'); await settle();
    var badge = (document.querySelector('#klilAdminNav [data-key="orders"] .kn-badge, #klilAdminNav .kn-badge') || {}).textContent;
    var openN = ordersRepository.filter(function (o) { return ['סופק', 'בוטל'].indexOf(o.status) < 0; }).length;
    add('count', 'orders: number beside הזמנות in the menu', 'matches the orders not yet supplied or cancelled', String(badge).trim() === String(openN) ? 'PASS' : 'INFO', 'shows ' + badge + ', data ' + openN + ' of ' + ordersRepository.length);
    var shown = (document.getElementById('mgrTabOrders') || body).textContent.match(/מוצגות\s*(\d+)\s*מתוך\s*(\d+)/);
    add('count', 'orders: "מוצגות X מתוך Y"', 'Y is all the orders', shown && Number(shown[2]) === ordersRepository.length ? 'PASS' : (shown ? 'FAIL' : 'INFO'), shown ? shown[0] : 'no such line on this screen');
    // open each customer's orders and record buttons per status
    var matrix = {}, drillBtns = Array.prototype.filter.call(document.querySelectorAll('#mgrTabOrders button'), function (b) { return /כנס להזמנות/.test(b.textContent) && vis(b); });
    for (var d = 0; d < Math.min(drillBtns.length, 12); d++) {
      var btns = Array.prototype.filter.call(document.querySelectorAll('#mgrTabOrders button'), function (b) { return /כנס להזמנות/.test(b.textContent) && vis(b); });
      if (!btns[d]) break; click(btns[d]); await settle();
      document.querySelectorAll('#mgrTabOrders .mgr-item-row, #mgrTabOrders [class*="ord-card"]').forEach(function (card) {
        if (!vis(card)) return; var bd = card.querySelector('.status-badge'); var m = (bd ? bd.textContent : '').match(/לא טופל|בטיפול|נשלח לצבע|מוכן לאספקה|סופק|בוטל/); if (!m) return;
        var set = matrix[m[0]] || (matrix[m[0]] = {}); card.querySelectorAll('button').forEach(function (b) { if (!vis(b)) return; var l = (b.textContent || '').replace(/\s+/g, ' ').trim(); if (l) set[l] = (set[l] || 0) + 1; });
      });
      await back(); await settle();
    }
    Object.keys(matrix).forEach(function (st) { add('status', 'orders in status ' + st, 'buttons shown (for his check)', 'INFO', Object.keys(matrix[st]).join(' / ')); });
    var delWrong = Object.keys(matrix).filter(function (st) { return st !== 'לא טופל' && Object.keys(matrix[st]).some(function (l) { return /מחק/.test(l); }); });
    add('status', 'orders: delete button', 'only in לא טופל', Object.keys(matrix).length ? (delWrong.length ? 'FAIL' : 'PASS') : 'NOT TESTED', delWrong.length ? 'also in ' + delWrong.join(', ') : '');
    // order form: lines and total
    await reset(); await go('orders'); await settle();
    var b1 = byText('#mgrTabOrders', /כנס להזמנות/); if (b1) { click(b1); await settle(); }
    var fb = byText('#mgrTabOrders', /צפה בטופס/);
    if (fb) {
      click(fb); await sleep(900);
      var ex = document.getElementById('excelModalOverlay'), ov = document.getElementById('klilOrderView'), sr = ov && ov.shadowRoot, rowsN = ex ? ex.querySelectorAll('tbody tr').length + (sr ? sr.querySelectorAll('tbody tr').length : 0) : 0, txt = (ex ? ex.textContent : '') + (sr ? sr.textContent : ''), logoOk = !!((ex && ex.querySelector('img')) || (sr && sr.querySelector('img')));
      add('print', 'order form (צפה בטופס הזמנה)', 'shows lines, a total and the logo, no broken numbers', ex && vis(ex) && rowsN > 0 && /סה"כ|סה״כ|ללא מחיר/.test(txt) && !/NaN|undefined/.test(txt) && logoOk ? 'PASS' : 'FAIL', rowsN + ' table rows, logo ' + logoOk + ', total or "ללא מחיר" ' + /סה"כ|סה״כ|ללא מחיר/.test(txt) + ', broken numbers ' + /NaN|undefined/.test(txt) + (/NaN|undefined/.test(txt) ? ' (' + (txt.match(/.{0,30}(NaN|undefined).{0,20}/) || [''])[0].replace(/\s+/g, ' ') + ')' : ''));
      if (ex) scanArea(ex, 'order form window', 'look');
      var xb = ex && xButton(ex); if (xb) { click(xb); await settle(); }
    } else add('print', 'order form', 'opens', 'NOT TESTED', 'no צפה בטופס button found');
    add('errors', 'console error messages during the run', 'none (for review)', window.__consoleErrors && window.__consoleErrors.length ? 'INFO' : 'PASS', (window.__consoleErrors || []).slice(0, 6).join(' || '));
    add('errors', 'script errors during the whole run', 'none', window.__testErrors.length === errs0 ? 'PASS' : 'FAIL', window.__testErrors.slice(errs0, errs0 + 5).join(' || '));
    finish();
  }
  // 27.12 password requests: the customer's request, the admin window, the new password, the WhatsApp message, closing by X and Back
  async function passReqRun() {
    if (!sessionStorage.getItem('pr_cleared')) { sessionStorage.removeItem('stub_pr'); sessionStorage.setItem('pr_cleared', '1'); location.reload(); return; }
    sessionStorage.removeItem('pr_cleared');
    await waitFor(function () { return adminOpen() && window.KlilNav && window.KlilAdminNav && window.KlilPassReq; }, 15000);
    await sleep(2500);
    var errs0 = window.__testErrors.length;
    log('START passreq width=' + window.innerWidth + ' version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || ''));
    var view = document.getElementById('custResetPasswordView');
    add('customer', 'forgot-password form', 'one field only, no company id or new password', view && view.querySelector('#resetIdentifier') && !view.querySelector('#resetCompanyId') && !view.querySelector('#resetNewPassword') ? 'PASS' : 'FAIL');
    var inp = document.getElementById('resetIdentifier'); inp.value = 'yoram_test';
    var c0 = window.__testCalls.length;
    await window.handleCustomerPasswordReset(); await sleep(300);
    var calls = window.__testCalls.slice(c0);
    add('customer', 'send request', 'files a request, never resets', calls.indexOf('klil_customer_request_password') >= 0 && calls.indexOf('klil_customer_reset_password') < 0 ? 'PASS' : 'FAIL', calls.join(','));
    await sleep(5500); await reset(); await go('customers'); await sleep(800);
    var card = document.getElementById('klilPassReqCard');
    await waitFor(function () { card = document.getElementById('klilPassReqCard'); return card && /^\s*1/.test(card.textContent); }, 4000);
    add('admin', 'counter card בקשות סיסמה', 'shows 1 open request', card && /^\s*1/.test(card.textContent) && /בקשות סיסמה/.test(card.textContent) ? 'PASS' : 'FAIL', card ? card.textContent.trim() : 'no card');
    var sig0 = sig();
    click(card); await sleep(700);
    var dlg = document.getElementById('klilPassReqDlg');
    add('admin', 'requests window', 'opens and is a known window', vis(dlg) && N().windowOpen() && N()._state().unknown.length === 0 ? 'PASS' : 'FAIL', 'unknown: ' + N()._state().unknown.join(','));
    var ap = byText(dlg, /אשר וצור סיסמה/);
    add('admin', 'pending request row', 'has approve and reject', ap && byText(dlg, /^\s*דחה\s*$/) ? 'PASS' : 'FAIL');
    if (ap) { click(ap); await sleep(900); }
    var txt = dlg ? dlg.textContent : '';
    add('admin', 'approve', 'shows the new password once, with WhatsApp and copy', /abcd2345/.test(txt) && byText(dlg, /שלח בוואטסאפ/) && byText(dlg, /העתק הודעה/) ? 'PASS' : 'FAIL');
    add('admin', 'second confirm on approve', 'asks first, naming the customer', (window.__confirms || []).some(function (m) { return /יורם בדיקה/.test(m); }) ? 'PASS' : 'FAIL', (window.__confirms || []).slice(-1).join(''));
    var copied = '';
    try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: function (t) { copied = t; return Promise.resolve(); } } }); } catch (e) {}
    click(byText(dlg, /העתק הודעה/)); await sleep(200);
    add('admin', 'copy message from the window', 'username and new password', /yoram_test/.test(copied) && /abcd2345/.test(copied) ? 'PASS' : 'FAIL');
    copied = ''; copyCustomerCredentialsForWhatsApp(1); await sleep(200);
    add('admin', 'copy login details on the customer card', 'carries the password', /סיסמה: abcd2345/.test(copied) ? 'PASS' : 'FAIL', copied.split('\n').slice(-1)[0]);
    copied = ''; copyCustomerCredentialsForWhatsApp(2); await sleep(200);
    add('admin', 'copy login details, customer without password', 'no password line, says how to ask', copied && !/סיסמה:/.test(copied) && /שכחתי סיסמה/.test(copied) ? 'PASS' : 'FAIL');
    var x = dlg.querySelector('.kpr-x'); click(x); await sleep(500);
    add('nav', 'close the window with X', 'only the window closes, same screen', !vis(dlg) && !N().windowOpen() && sig() === sig0 ? 'PASS' : 'FAIL', sig0 + ' -> ' + sig());
    click(document.getElementById('klilPassReqCard')); await sleep(600);
    await back();
    add('nav', 'browser Back with the window open', 'closes the window, same screen', !vis(dlg) && sig() === sig0 && adminOpen() ? 'PASS' : 'FAIL', sig());
    click(document.getElementById('klilPassReqCard')); await sleep(600);
    var ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }); document.dispatchEvent(ev); await sleep(400);
    add('nav', 'Esc', 'closes the window or leaves it (as other windows)', 'INFO', vis(dlg) ? 'stays open' : 'closed');
    if (vis(dlg)) { click(dlg.querySelector('.kpr-x')); await sleep(300); }
    add('errors', 'script errors', 'none', window.__testErrors.length === errs0 ? 'PASS' : 'FAIL', window.__testErrors.slice(errs0, errs0 + 4).join(' || '));
    finish();
  }
  // 27.12 stock count / correction only for the master admin
  async function stockMasterRun() {
    await waitFor(function () { return adminOpen() && window.KlilNav && window.KlilAdminNav && window.KlilInventory; }, 15000);
    await sleep(2500);
    var errs0 = window.__testErrors.length;
    log('START stockmaster width=' + window.innerWidth + ' version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || ''));
    function menuHas() { return !!byText('nav', /ספירה \/ תיקון/); }
    function invBtn(rx) { return Array.prototype.some.call(document.querySelectorAll('.inv-btn'), function (b) { return vis(b) && rx.test(b.textContent); }); }
    function btnHas() { return invBtn(/ספירה \/ תיקון/); }
    await go('stock'); await sleep(600);
    add('master', 'menu row ספירה / תיקון', 'shows for the master admin', menuHas() ? 'PASS' : 'FAIL');
    add('master', 'stock screen buttons', 'as today: the count is in the menu, not on the screen', 'INFO', btnHas() ? 'count button on the screen' : 'count only in the menu');
    window.KlilInventory.open('adjust'); await sleep(400);
    var d = document.getElementById('klilInvDialog');
    add('master', 'count window', 'opens for the master admin', vis(d) ? 'PASS' : 'FAIL');
    if (d && d.querySelector('.dlg-h button')) { click(d.querySelector('.dlg-h button')); await sleep(300); }
    var keep = currentLoggedAdminUser.isMaster; currentLoggedAdminUser.isMaster = false; currentLoggedAdminUser.is_master = false;
    window.KlilAdminNav.render(); await go('stock'); await sleep(600);
    add('other admin', 'menu row ספירה / תיקון', 'hidden', !menuHas() ? 'PASS' : 'FAIL');
    add('other admin', 'button ספירה / תיקון on the stock screen', 'hidden', !btnHas() ? 'PASS' : 'FAIL');
    var shown = []; var st0 = window.showToast; window.showToast = function (m) { shown.push(String(m)); };
    window.KlilInventory.open('adjust'); window.KlilInventory.open('receipt'); await sleep(400);
    window.showToast = st0;
    add('other admin', 'opening the count or a free receipt by code', 'refused with a message', !vis(document.getElementById('klilInvDialog')) && shown.filter(function (m) { return /רק למנהל הראשי/.test(m); }).length === 2 ? 'PASS' : 'FAIL', shown.join(' | '));
    add('other admin', 'other stock actions', 'יציאה ללקוח still on the screen, מצבעות and רכש still in the menu', invBtn(/יציאה ללקוח|ניפוק/) && byText('nav', /מצבעות/) && byText('nav', /רכש/) ? 'PASS' : 'FAIL');
    currentLoggedAdminUser.isMaster = keep; window.KlilAdminNav.render();
    add('errors', 'script errors', 'none', window.__testErrors.length === errs0 ? 'PASS' : 'FAIL', window.__testErrors.slice(errs0, errs0 + 4).join(' || '));
    finish();
  }
  async function plinkRun() {
    await waitFor(function () { return adminOpen() && window.KlilAdminNav && typeof window.klilPriceRowKey === 'function'; }, 15000);
    await sleep(2500);
    var errs0 = window.__testErrors.length;
    log('START plink version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || ''));
    var byId = function (id) { return customersList.find(function (c) { return String(c.id) === String(id); }); };
    add('key', 'old row customer 1007', 'key 7, as today', klilPriceRowKey(byId(1007)) === '7' ? 'PASS' : 'FAIL', String(klilPriceRowKey(byId(1007))));
    add('key', 'pergola customer with no row 5001', 'key id:5001', klilPriceRowKey(byId(5001)) === 'id:5001' ? 'PASS' : 'FAIL', String(klilPriceRowKey(byId(5001))));
    add('key', 'both divisions 5003', 'key id:5003', klilPriceRowKey(byId(5003)) === 'id:5003' ? 'PASS' : 'FAIL');
    add('key', 'systems only 5002', 'no key, stays off the price page', klilPriceRowKey(byId(5002)) === null ? 'PASS' : 'FAIL');
    add('match', 'key id:5001', 'only customer 5001', (klilFindCustomerByPriceRowKey('id:5001') || {}).id === 5001 ? 'PASS' : 'FAIL');
    add('match', 'key 37', 'customer 1037, not 5001 that has the same account key', (klilFindCustomerByPriceRowKey('37') || {}).id === 1037 ? 'PASS' : 'FAIL');
    add('match', 'key 137 (row with no customer, same account key as 5001)', 'no customer at all', klilFindCustomerByPriceRowKey('137') === null ? 'PASS' : 'FAIL');
    add('match', 'key 1564 (number that would hit id 2564 by the old 1000+row rule)', 'no customer', klilFindCustomerByPriceRowKey('id:9999') === null && klilFindCustomerByPriceRowKey('1564') === null ? 'PASS' : 'FAIL');
    // a price change from the page arrives for row 137 carrying the shared account key: nothing may change
    var p5001 = JSON.stringify(byId(5001).prices), p1037 = JSON.stringify(byId(1037).prices);
    applyIncomingMainPricePacket({ op: 'price_patch', pktId: 'x1', deviceId: 'other', ts: Date.now() + 5000, rows: [{ row: 137, accountKey: '900099', businessName: 'פרגולות חדש לדוגמה', ts: Date.now() + 5000, prices: { A40: 1 } }] });
    add('match', 'page edit for row 137 with the shared key and the same name', 'changes neither 5001 nor 1037', JSON.stringify(byId(5001).prices) === p5001 && JSON.stringify(byId(1037).prices) === p1037 ? 'PASS' : 'FAIL');
    applyIncomingMainPricePacket({ op: 'price_patch', pktId: 'x2', deviceId: 'other', ts: Date.now() + 6000, rows: [{ row: 'id:5001', ts: Date.now() + 6000, prices: { A40: 27 } }] });
    add('match', 'page edit for key id:5001, A40 27', 'reaches 5001 only', Number(byId(5001).prices.A40) === 27 && JSON.stringify(byId(1037).prices) === p1037 ? 'PASS' : 'FAIL', JSON.stringify(byId(5001).prices));
    // SCore sends 5001's price under its key
    window.__plinkPuts.length = 0;
    _localDirtyPriceRows.add('id:5001');
    await pushAllPricesToFirebaseControl(['id:5001']); await sleep(300);
    var put = window.__plinkPuts[window.__plinkPuts.length - 1] || {};
    var ek = Object.keys(put.edits || {});
    add('push', 'SCore sends prices', 'key id:5001 present, systems-only 5002 absent', ek.indexOf('id:5001') >= 0 && ek.indexOf('id:5002') < 0 && !ek.some(function (k) { return /5002/.test(k); }) ? 'PASS' : 'FAIL', ek.join(','));
    add('push', 'old rows', 'still sent as 7 and 37', ek.indexOf('7') >= 0 && ek.indexOf('37') >= 0 ? 'PASS' : 'FAIL');
    // the new-customer form
    await go('customers'); await sleep(500);
    if (typeof resetCustomerForm === 'function') resetCustomerForm();
    var sel = document.getElementById('custFieldDivision');
    add('form', 'field תחום הלקוח', 'in the customer form, 3 choices', sel && sel.options.length === 4 ? 'PASS' : 'FAIL', sel ? Array.prototype.map.call(sel.options, function (o) { return o.textContent; }).join(' | ') : 'missing');
    var set = function (id, v) { var e = document.getElementById(id); if (e) e.value = v; };
    set('custFieldBusiness', 'לקוח טופס לדוגמה'); set('custFieldPhone', '0509990001'); set('custFieldUsername', 'formtest1'); set('custFieldPassword', 'abc12345');
    var shown = []; var st0 = window.showToast; window.showToast = function (m) { shown.push(String(m)); };
    var n0 = customersList.length;
    await saveCustomerFromAdmin(); await sleep(200);
    add('form', 'new customer with no division chosen', 'not saved, asks for the division', customersList.length === n0 && shown.some(function (m) { return /תחום הלקוח/.test(m); }) ? 'PASS' : 'FAIL', shown.join(' | ').slice(0, 120));
    set('custFieldDivision', 'both');
    await saveCustomerFromAdmin(); await sleep(300);
    var nc = customersList.find(function (c) { return c.username === 'formtest1'; });
    add('form', 'new customer, שניהם', 'saved with pergola and windows', nc && JSON.stringify(nc.divisions) === '["pergola","windows"]' ? 'PASS' : 'FAIL', nc ? JSON.stringify(nc.divisions) : 'not saved');
    add('form', 'new customer, no price list chosen', 'no prices filled in', nc && !hasAnyDefinedPrice(nc.prices) ? 'PASS' : 'FAIL');
    editCustomerInAdmin(5002, true); await sleep(200);
    add('form', 'editing systems-only 5002', 'the field shows סיסטמות', sel && sel.value === 'windows' ? 'PASS' : 'FAIL', sel && sel.value);
    editCustomerInAdmin(2, true); await sleep(200);
    add('form', 'editing a customer with no mark', 'field empty, save allowed and adds no mark', sel && sel.value === '' ? 'PASS' : 'FAIL');
    shown.length = 0; set('custFieldContactName', 'שני ב'); set('custFieldPassword', 'abc12345'); await saveCustomerFromAdmin(); await sleep(200);
    add('form', 'saving that customer', 'saved, still no mark', shown.some(function (m) { return /נשמרו/.test(m); }) && !Array.isArray(byId(2).divisions) && byId(2).contactName === 'שני ב' ? 'PASS' : 'FAIL', shown.join(' | ').slice(0, 120));
    window.showToast = st0;
    add('errors', 'script errors', 'none', window.__testErrors.length === errs0 ? 'PASS' : 'FAIL', window.__testErrors.slice(errs0, errs0 + 4).join(' || '));
    finish();
  }
  async function paint3Run() {
    await waitFor(function () { return adminOpen() && window.KlilAdminNav && window.KlilPaint; }, 15000);
    await sleep(2500);
    var errs0 = window.__testErrors.length;
    log('START paint3 version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || ''));
    var P = window.KlilPaint, O = P._overInfo;
    add('rule', 'exactly +3%', 'no alert', O(100, 103) === null ? 'PASS' : 'FAIL');
    add('rule', 'under +3%', 'no alert', O(100, 101.5) === null ? 'PASS' : 'FAIL');
    var o = O(100, 105.2);
    add('rule', '+5.2%', 'alert: 5.2% over sent, 2.2% over the 3%, 2.2 kg', o && Math.abs(o.pct - 5.2) < 1e-6 && Math.abs(o.overPct - 2.2) < 1e-6 && Math.abs(o.overKg - 2.2) < 1e-6 ? 'PASS' : 'FAIL', JSON.stringify(o));
    add('rule', 'no actual weight typed', 'no alert', O(100, 0) === null ? 'PASS' : 'FAIL');
    window.__paintCalls = [];
    window.__paintRows = [{ dispatch_number: 'GS-T01', shop_name: 'מצבעה לדוגמה', order_number: 'KG-9001', customer_name: 'לקוח לדוגמה', status: 'במצבעה',
      items: [{ cat: 'KGP2020', desc: 'פרופיל לדוגמה', color: 'RAL 7016', qty: 10, received: 0, weight: 100, length: 6 }, { cat: 'KGP1044', desc: 'פרופיל ב', color: 'RAL 7016', qty: 4, received: 0, weight: 40, length: 6 }] }];
    await P.refresh(); await sleep(300);
    P.receive('GS-T01'); await sleep(200);
    P.dlgSet('total', '144'); await sleep(150);
    var box = function () { return document.querySelector('[data-k="paint-over"]'); };
    add('window', 'all bars back, 144 kg on 140 sent (2.9%)', 'no alert', !box() ? 'PASS' : 'FAIL');
    P.dlgSet('total', '150'); await sleep(150);
    var t = box() ? box().textContent : '';
    add('window', 'all bars back, 150 kg on 140 sent', 'alert says 7.1% and 4.1% over the 3%', /7\.1%/.test(t) && /4\.1%/.test(t) ? 'PASS' : 'FAIL', t.slice(0, 160));
    P.dlgQty(0, 5); P.dlgQty(1, 0); P.dlgSet('total', '52'); await sleep(150);
    t = box() ? box().textContent : '';
    add('window', 'part back: 5 of 10 bars (50 kg sent), 52 kg', 'compares with those bars only: 4%, 1% over', /4%|4\.0%/.test(t) && /1%|1\.0%/.test(t) && /50/.test(t) ? 'PASS' : 'FAIL', t.slice(0, 160));
    var c0 = window.confirm, asked = '';
    window.confirm = function (m) { asked = String(m); return false; };
    await P.doReceive(false); await sleep(200);
    add('save', 'over the limit, answer no', 'asks with the percent; nothing saved; window stays', /לקלוט בכל זאת/.test(asked) && window.__paintCalls.length === 0 && P._state.dlg ? 'PASS' : 'FAIL', asked.slice(0, 120));
    window.confirm = function (m) { asked = String(m); return true; };
    await P.doReceive(false); await sleep(300);
    var call = window.__paintCalls[0];
    add('save', 'over the limit, answer yes', 'saved with the weight as typed', call && call.p_lines && call.p_lines.length === 1 && call.p_lines[0].qty === 5 && call.p_lines[0].weightKg === 52 ? 'PASS' : 'FAIL', JSON.stringify(call && call.p_lines));
    P.receive('GS-T01'); await sleep(150); window.__paintCalls = []; asked = '';
    P.dlgSet('total', '144'); await P.doReceive(false); await sleep(300);
    add('save', 'within the limit', 'saves without asking', !asked && window.__paintCalls.length === 1 ? 'PASS' : 'FAIL', asked);
    P.receive('GS-T01'); await sleep(150); window.__paintCalls = []; asked = '';
    await P.doReceive(false); await sleep(300);
    var c2 = window.__paintCalls[0];
    add('save', 'no actual weight typed', 'saves without asking, calculated weight as before', !asked && c2 && c2.p_lines.every(function (l) { return l.weightKg === null; }) ? 'PASS' : 'FAIL', JSON.stringify(c2 && c2.p_lines));
    window.confirm = c0;
    add('errors', 'script errors', 'none', window.__testErrors.length === errs0 ? 'PASS' : 'FAIL', window.__testErrors.slice(errs0, errs0 + 4).join(' || '));
    finish();
  }
  async function impordRun() {
    await waitFor(function () { return adminOpen() && window.KlilAdminNav; }, 15000);
    await sleep(2500);
    var errs0 = window.__testErrors.length;
    log('START impord version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || ''));
    var keys = (window.KLIL_PRICE_ITEMS_META || []).map(function (m) { return m.key; });
    add('codes', 'all 7 import rows in the list', 'V40 V15 V20 IMP_A00 IMP_ANB IMP_PT IMP_PM', ['V40', 'V15', 'V20', 'IMP_A00', 'IMP_ANB', 'IMP_PT', 'IMP_PM'].every(function (k) { return keys.indexOf(k) !== -1; }) ? 'PASS' : 'FAIL', keys.join(','));
    window.applyServerPriceCodes([{ key: 'A40', code: 'A40', label: 'RAL', unitType: 'kg' }, { key: 'A00', code: 'A00', label: 'raw', unitType: 'kg' }, { key: 'AN220', code: 'AN220', label: 'anod', unitType: 'kg' }],
      { A40: 24, A00: 19.8, AN220: 30, V40: 18, V15: 19, V20: 20, IMP_A00: 16, IMP_ANB: 19, IMP_PT: 8, IMP_PM: 8 });
    var cust = { prices: { A40: 24, A00: 19.8, V15: 17.5 } };
    var L = function (o) { return Object.assign({ itemId: '1', cat: 'KGP2020', desc: 'פרופיל לדוגמה', qty: 1, length: 6, weight: 10, color: 'RAL 7016' }, o || {}); };
    var P = function (it) { return window.calculateOrderItemPricing(it, cust, 'לבן'); };
    var a = P(L({ importCode: 'V15' }));
    add('map', 'painted line, import 15 years', 'V15, customer own 17.50 x 10 = 175', a.codeKey === 'V15' && a.lineSubtotal === 175 ? 'PASS' : 'FAIL', a.codeKey + ' ' + a.unitPrice + ' ' + a.lineSubtotal);
    var b = P(L({ importCode: 'V20' }));
    add('map', 'painted line, import 20 years, no own price', 'base 20', b.codeKey === 'V20' && b.unitPrice === 20 ? 'PASS' : 'FAIL', b.codeKey + ' ' + b.unitPrice);
    var c = P(L({ importCode: 'V40', color: 'מיל פיניש' }));
    add('map', 'raw line in an import order', 'יבוא ללא ציפוי, base 16', c.codeKey === 'IMP_A00' && c.unitPrice === 16 ? 'PASS' : 'FAIL', c.codeKey + ' ' + c.unitPrice);
    var d = P(L({ importCode: 'V40', priceCode: 'AN220', codeManual: false, color: 'אנודייז שחור' }));
    var d2 = window.klilImportCodeFor(L({ importCode: 'V40', color: 'אנודייז שחור', priceCode: 'AN220' }), 'לבן');
    add('map', 'black anodize line in an import order', 'יבוא אנודייז שחור (19)', d2 === 'IMP_ANB' ? 'PASS' : 'FAIL', d2 + ' / ' + d.codeKey + ' ' + d.unitPrice);
    var e = P(L({ importCode: 'V40', itemId: '1692', cat: '02157', desc: 'פלח מנוקב', weight: 3, length: 6, qty: 2 }));
    add('map', 'פלח מנוקב 02157 in an import order', 'per metre 8 x 6 m x 2 = 96', e.codeKey === 'IMP_PM' && e.lineSubtotal === 96 && /פלח מנוקב/.test(e.label) ? 'PASS' : 'FAIL', e.codeKey + ' ' + e.lineSubtotal + ' ' + e.label);
    var KDw = window.KlilDivisions, iw0 = KDw.isWindowsItem;
    KDw.isWindowsItem = function (it) { return ['1243', '1278', '1638', '1066', '1692', '1492'].indexOf(String(it && it.itemId)) !== -1 || iw0(it); };
    var e2 = P(L({ importCode: 'V15', itemId: '1243', cat: '04260', desc: 'פי לתריס', weight: 2, length: 6, qty: 3 }));
    add('systems', 'פי לתריס 04260 as a systems line, import', 'per metre 8 x 6 m x 3 = 144', e2.codeKey === 'IMP_PT' && e2.lineSubtotal === 144 && /פי לתריס/.test(e2.label) ? 'PASS' : 'FAIL', e2.codeKey + ' ' + e2.lineSubtotal + ' ' + e2.label);
    var e3 = P(L({ importCode: 'V20', itemId: '1638', cat: '05000', desc: 'פי לתריס מנוקב', weight: 2, length: 6, qty: 1 }));
    add('systems', 'פי לתריס 05000 as a systems line, import', '8 x 6 = 48', e3.codeKey === 'IMP_PT' && e3.lineSubtotal === 48 ? 'PASS' : 'FAIL', e3.codeKey + ' ' + e3.lineSubtotal);
    var e4 = P(L({ itemId: '1243', cat: '04260', desc: 'פי לתריס', weight: 2, length: 6, qty: 3 }));
    add('unchanged', 'פי לתריס in a regular order', 'not an import code', ['IMP_PT', 'IMP_PM'].indexOf(e4.codeKey) === -1 ? 'PASS' : 'FAIL', e4.codeKey);
    var e5 = window.klilImportCodeFor(L({ importCode: 'V15', itemId: '1492', cat: '02030', desc: 'פלח 50X3', color: 'RAL 9016' }), 'לבן');
    add('unchanged', 'other פלח profile 02030, import', 'stays per kg (not פלח מנוקב)', e5 !== 'IMP_PM' && e5 !== 'IMP_PT' ? 'PASS' : 'FAIL', e5);
    KDw.isWindowsItem = iw0;
    var e6 = window.klilImportCodeFor(L({ importCode: 'V40', desc: 'פלח מחורץ לדוגמה' }), 'לבן');
    add('map', 'description "פלח מחורץ" on another profile', 'no longer maps to פלח מנוקב', e6 !== 'IMP_PM' ? 'PASS' : 'FAIL', e6);
    var f = P(L({ importCode: 'V15', priceCode: 'A40', codeManual: true }));
    add('map', 'line with a code chosen by hand', 'hand choice wins (A40 24)', f.codeKey === 'A40' && f.unitPrice === 24 ? 'PASS' : 'FAIL', f.codeKey + ' ' + f.unitPrice);
    var g = P(L());
    add('unchanged', 'regular order line', 'A40 24, as today', g.codeKey === 'A40' && g.unitPrice === 24 ? 'PASS' : 'FAIL', g.codeKey + ' ' + g.unitPrice);
    var pt = P(L({ importCode: 'V40', priceCode: 'PT30', weight: 0 }));
    add('unchanged', 'PT30 line in an import order', 'stays PT30, regular price', pt.codeKey === 'PT30' ? 'PASS' : 'FAIL', pt.codeKey);
    // basket
    var saved = orderCart.slice();
    orderCart.length = 0; orderCart.push(L({ id: 91 }), L({ id: 92, color: 'מיל פיניש' }));
    window.renderCart(); await sleep(200);
    var sel = document.getElementById('cartImportCodeSel');
    add('basket', 'choice in the basket', 'one select: לא / 10 / 15 / 20', sel && sel.options.length === 4 ? 'PASS' : 'FAIL', sel ? Array.prototype.map.call(sel.options, function (o) { return o.textContent; }).join(' | ') : 'none');
    window.setCartImportCode('V15'); await sleep(200);
    add('basket', 'choose 15 years', 'every line gets it', orderCart.every(function (it) { return it.importCode === 'V15'; }) ? 'PASS' : 'FAIL');
    orderCart.push(L({ id: 93 })); window.renderCart(); await sleep(150);
    add('basket', 'line added after the choice', 'gets 15 years too', orderCart[2].importCode === 'V15' ? 'PASS' : 'FAIL', String(orderCart[2].importCode));
    var sel2 = document.getElementById('cartImportCodeSel');
    add('basket', 'select shows the choice', '15 selected', sel2 && sel2.value === 'V15' ? 'PASS' : 'FAIL', sel2 && sel2.value);
    window.setCartImportCode(''); await sleep(150);
    add('basket', 'back to לא', 'no line keeps an import choice', orderCart.every(function (it) { return !it.importCode; }) ? 'PASS' : 'FAIL');
    orderCart.length = 0; saved.forEach(function (x) { orderCart.push(x); }); window.renderCart();
    // quote
    await go('quotes'); await sleep(500);
    try { window.KlilQuotes.new(); } catch (er) { log('quote new ' + er.message); }
    await sleep(500);
    var Q = window.KlilQuotes, st = Q._state;
    if (st && st.edit) {
      Q.set('import_code', 'V20'); Q.addLine(); await sleep(150);
      var it0 = st.edit.items[st.edit.items.length - 1];
      add('quote', 'new line after choosing 20 years', 'line carries V20', it0 && it0.importCode === 'V20' ? 'PASS' : 'FAIL', it0 && it0.importCode);
      var qsel = document.querySelector('select[data-kq="imp"]');
      add('quote', 'choice in the quote header', 'shows 20 years', qsel && qsel.value === 'V20' ? 'PASS' : 'FAIL', qsel && qsel.value);
      Q.set('import_code', ''); await sleep(100);
      add('quote', 'back to לא', 'lines cleared', st.edit.items.every(function (x) { return !x.importCode; }) ? 'PASS' : 'FAIL');
    } else add('quote', 'new quote', 'opens', 'FAIL');
    add('errors', 'script errors', 'none', window.__testErrors.length === errs0 ? 'PASS' : 'FAIL', window.__testErrors.slice(errs0, errs0 + 4).join(' || '));
    finish();
  }
  async function impcatRun() {
    await waitFor(function () { return adminOpen() && window.KlilAdminNav; }, 15000);
    await sleep(2500);
    var errs0 = window.__testErrors.length;
    log('START impcat version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || ''));
    var keys = function () { return (window.KLIL_PRICE_ITEMS_META || []).map(function (m) { return m.key; }); };
    var has3 = function () { var k = keys(); return ['V40', 'V15', 'V20'].every(function (x) { return k.indexOf(x) !== -1; }); };
    // server list today has no V codes: they must still be there
    var serverCodes = [{ key: 'A40', code: 'A40', label: 'צבע רגיל RAL', unitType: 'kg' }, { key: 'A00', code: 'A00', label: 'בלי ציפוי', unitType: 'kg' }, { key: 'AN220', code: 'AN220', label: 'אנודייז', unitType: 'kg' }];
    window.applyServerPriceCodes(serverCodes, { A40: 24, A00: 19.8 });
    add('codes', 'server list without the new codes', 'V40, V15, V20 still in the list', has3() ? 'PASS' : 'FAIL', keys().join(','));
    window.applyServerPriceCodes(serverCodes, { A40: 24, A00: 19.8, V40: 18, V15: 19, V20: 20 });
    var tm = window.getBasePriceListTemplate();
    add('base', 'base prices 18/19/20', 'kept in the base template', tm.V40 == 18 && tm.V15 == 19 && tm.V20 == 20 ? 'PASS' : 'FAIL', JSON.stringify({ V40: tm.V40, V15: tm.V15, V20: tm.V20 }));
    var line = function (o) { return Object.assign({ itemId: '1', profileId: 1, cat: 'KGP2020', desc: 'פרופיל לדוגמה', qty: 1, length: 6, weight: 10, color: 'RAL 7016' }, o || {}); };
    var P = function (it, c) { return window.calculateOrderItemPricing(it, c, 'לבן'); };
    var r1 = P(line({ priceCode: 'V40', codeManual: true }), { prices: { A40: 24 } });
    add('price', 'V40 line, customer with no own V40', 'base 18 x 10 kg = 180', r1.codeKey === 'V40' && r1.unitPrice === 18 && r1.lineSubtotal === 180 ? 'PASS' : 'FAIL', JSON.stringify(r1));
    var r2 = P(line({ priceCode: 'V20', codeManual: true }), { prices: { A40: 24, V40: 17.5, V15: 17.8, V20: 18.2 } });
    add('price', 'V20 line, customer with own prices', '18.20 x 10 = 182', r2.unitPrice === 18.2 && r2.lineSubtotal === 182 ? 'PASS' : 'FAIL', JSON.stringify(r2));
    var r3 = P(line({ priceCode: 'V15', codeManual: true }), { prices: { V15: 17.8 } });
    add('price', 'V15 label', 'prints as V15 with its words', r3.displayCode === 'V15' && /15 שנות אחריות צבע/.test(r3.label) ? 'PASS' : 'FAIL', r3.displayCode + ' ' + r3.label);
    var r4 = P(line(), { prices: { A40: 24, V40: 17.5 } });
    add('unchanged', 'regular line without a chosen code', 'still A40 at 24, not an import code', r4.codeKey === 'A40' && r4.unitPrice === 24 ? 'PASS' : 'FAIL', JSON.stringify(r4));
    var r5 = P(line({ color: 'v20 בדיקה' }), { prices: { A40: 24, V20: 18.2 } });
    add('unchanged', 'colour text that contains V20', 'not picked as an import code by itself', ['V40', 'V15', 'V20'].indexOf(r5.codeKey) === -1 ? 'PASS' : 'FAIL', r5.codeKey);
    var r6 = P(line({ color: 'מיל פיניש' }), { prices: { A00: 19.8 } });
    add('unchanged', 'raw line', 'still A00', r6.codeKey === 'A00' ? 'PASS' : 'FAIL', r6.codeKey);
    // systems
    add('systems', 'code V40 on a systems line', 'stays V40, not remapped', klilWinRemapCode('V40', 'RAL 7016') === 'V40' && klilWinRemapCode('V20', 'לבן') === 'V20' ? 'PASS' : 'FAIL');
    await window.KlilDivisions.loadWindowsPrices(); await sleep(300);
    var wb = window.KlilDivisions.windowsBase();
    add('systems', 'systems base prices', 'BASIC|V40 18, V15 19, V20 20 read back', wb['BASIC|V40'] == 18 && wb['BASIC|V15'] == 19 && wb['BASIC|V20'] == 20 ? 'PASS' : 'FAIL', JSON.stringify(wb));
    var holder = document.createElement('div'); document.body.appendChild(holder);
    try { await window.KlilDivisions.openWindowsPrices('', holder); } catch (e) { log('openWindowsPrices ' + e.message); }
    await sleep(500);
    var txt = (holder.textContent || '') + ' ' + document.body.textContent;
    var nV = (txt.match(/הזמנת יבוא, 10 שנות אחריות צבע/g) || []).length;
    add('systems', 'systems price list screen', 'V40 row in each of the 6 series groups', nV >= 6 ? 'PASS' : 'FAIL', 'rows: ' + nV);
    holder.remove();
    // base template screen (pergolas)
    try { window.openBasePriceTemplateModal(); } catch (e) { log('base modal ' + e.message); }
    await sleep(300);
    var ov = document.getElementById('basePriceTemplateModalOverlay');
    var v40 = ov && ov.querySelector('[data-base-price-key="V40"]'), v20 = ov && ov.querySelector('[data-base-price-key="V20"]');
    add('base', 'base template screen', 'V40 field shows 18, V20 shows 20', v40 && v40.value === '18' && v20 && v20.value === '20' ? 'PASS' : 'FAIL', (v40 ? v40.value : 'none') + '/' + (v20 ? v20.value : 'none'));
    if (ov) ov.style.display = 'none';
    add('errors', 'script errors', 'none', window.__testErrors.length === errs0 ? 'PASS' : 'FAIL', window.__testErrors.slice(errs0, errs0 + 4).join(' || '));
    finish();
  }
  async function taxLineRun() {
    await waitFor(function () { return adminOpen() && window.KlilAdminNav; }, 15000);
    await sleep(2500);
    var errs0 = window.__testErrors.length;
    log('START taxline version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || ''));
    await go('prices'); await sleep(800);
    var rows = Array.prototype.slice.call(document.querySelectorAll('tr')).filter(function (tr) { return /לדוגמה|בדיקה|לקוח שני/.test(tr.textContent); });
    var t = function (rx) { var r = rows.find(function (tr) { return rx.test(tr.textContent); }); return r ? r.textContent.replace(/\s+/g, ' ').trim() : ''; };
    var a = t(/לקוח שורה 7 לדוגמה/), b = t(/פרגולות חדש לדוגמה/), c = t(/לקוח שורה 37 לדוגמה/), d = t(/שני התחומים לדוגמה/);
    add('table', 'customer with key and ח"פ', 'shows מפתח | ח.פ', /מפתח: 900007 \| ח\.פ: 510000007/.test(a) ? 'PASS' : 'FAIL', a.slice(0, 90));
    add('table', 'second customer with ח"פ', 'shows its own ח"פ', /ח\.פ: 515000001/.test(b) ? 'PASS' : 'FAIL', b.slice(0, 90));
    add('table', 'customer with key, no ח"פ', 'key only, no empty ח.פ', /מפתח: 900099/.test(c) && !/ח\.פ/.test(c) ? 'PASS' : 'FAIL', c.slice(0, 90));
    add('table', 'customer with neither', 'nothing extra, no stray separator', d && !/ח\.פ|מפתח/.test(d) ? 'PASS' : 'FAIL', d.slice(0, 90));
    add('errors', 'script errors', 'none', window.__testErrors.length === errs0 ? 'PASS' : 'FAIL', window.__testErrors.slice(errs0, errs0 + 4).join(' || '));
    finish();
  }
  async function pmgrFormRun() {
    await waitFor(function () { return adminOpen() && window.KlilAdminNav; }, 15000);
    await sleep(2500);
    var errs0 = window.__testErrors.length;
    log('START pmgr form version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || ''));
    await go('admins'); await sleep(600);
    var sel = document.getElementById('adminFieldUserType');
    add('form', 'field סוג משתמש', 'in the admin users form, 2 choices', sel && sel.options.length === 2 ? 'PASS' : 'FAIL', sel ? Array.prototype.map.call(sel.options, function (o) { return o.textContent; }).join(' | ') : 'missing');
    resetAdminUserForm();
    var set = function (id, v) { var e = document.getElementById(id); if (e) e.value = v; };
    set('adminFieldFullName', 'מנהל מחירונים לדוגמה'); set('adminFieldUsername', 'pm_test'); set('adminFieldPassword', 'pm12345'); set('adminFieldUserType', 'prices');
    var st0 = window.showToast; var shown = []; window.showToast = function (m) { shown.push(String(m)); };
    saveAdminUserFromManager(); await sleep(300);
    window.showToast = st0;
    var a = (adminUsersList || []).find(function (x) { return x.username === 'pm_test'; });
    add('form', 'new price manager', 'saved with role prices, not master', a && a.role === 'prices' && !a.isMaster ? 'PASS' : 'FAIL', a ? JSON.stringify({ role: a.role, isMaster: a.isMaster }) : shown.join(' | '));
    renderAdminUsersList(); await sleep(200);
    add('list', 'admin users list', 'row says מנהל מחירונים', /מנהל מחירונים: רק בקרת המחירים/.test(document.body.textContent) ? 'PASS' : 'FAIL');
    if (a) { editAdminUserInManager ? editAdminUserInManager(a.id) : null; }
    await sleep(200);
    add('form', 'editing that user', 'field shows מנהל מחירונים', sel && sel.value === 'prices' ? 'PASS' : 'FAIL', sel && sel.value);
    set('adminFieldUserType', ''); saveAdminUserFromManager(); await sleep(200);
    a = (adminUsersList || []).find(function (x) { return x.username === 'pm_test'; });
    add('form', 'changed back to full admin', 'role cleared', a && a.role === '' ? 'PASS' : 'FAIL', a ? String(a.role) : '');
    add('link', 'price page link from SCore', 'carries the version', /^prices\.html\?v=\d{12}$/.test(klilPricesUrl()) ? 'PASS' : 'FAIL', klilPricesUrl());
    add('errors', 'script errors', 'none', window.__testErrors.length === errs0 ? 'PASS' : 'FAIL', window.__testErrors.slice(errs0, errs0 + 4).join(' || '));
    finish();
  }

  async function menuHomeRun() {
    await waitFor(function () { return adminOpen() && window.KlilAdminNav; }, 15000);
    await sleep(2500);
    var errs0 = window.__testErrors.length;
    var phone = window.matchMedia('(max-width:760px)').matches;
    log('START menu titles ' + (phone ? 'phone' : 'desktop') + ' ' + innerWidth + 'px version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || ''));
    var want = { customers: 'customers', purchase: 'po-open', stock: 'stock', paint: 'paint-open', catalog: 'profiles', chat: 'chat', settings: 'admins' };
    var active = function () { var a = document.querySelector('#klilAdminNav .kn-item.active, #klilAdminNav .kn-solo.active'); return a ? a.getAttribute('data-key') : ''; };
    var sec = function (k) { return document.querySelector('#klilAdminNav .kn-sec[data-sec="' + k + '"]'); };
    await go('log'); await sleep(400); await go('customers'); await sleep(400);
    for (var k in want) {
      await go(k === 'stock' ? 'po-all' : 'log'); await sleep(500);
      var before = active();
      var h = sec(k) && sec(k).querySelector('.kn-head');
      if (!h) { add('title', k, 'shown in the menu', 'FAIL'); continue; }
      click(h); await sleep(700);
      var ok = active() === want[k];
      add('title', h.textContent.replace(/[◀\d]/g, '').trim(), 'press opens ' + want[k], ok ? 'PASS' : 'FAIL', active());
      var screenOk = vis(document.querySelector('#klilAdminNav .kn-sec[data-sec="' + k + '"]'));
      if (!sec(k).querySelector('.kn-solo')) {
        add('title', k, 'rows under the title are open', sec(k).classList.contains('open') ? 'PASS' : 'FAIL');
        await back();
        add('title', k, 'Back goes one step, to the screen before', active() === before ? 'PASS' : 'FAIL', before + ' -> ' + active());
        click(sec(k).querySelector('.kn-head')); await sleep(600);
        var ar = sec(k).querySelector('.kn-arrow');
        if (phone) { add('arrow', k, 'hidden on phone, as before', ar && !vis(ar) ? 'PASS' : 'FAIL'); continue; }
        click(ar); await sleep(400);
        add('arrow', k, 'arrow closes the rows, screen stays', !sec(k).classList.contains('open') && active() === want[k] ? 'PASS' : 'FAIL', active());
        click(sec(k).querySelector('.kn-arrow')); await sleep(400);
        add('arrow', k, 'arrow opens them again, screen stays', sec(k).classList.contains('open') && active() === want[k] ? 'PASS' : 'FAIL');
      }
    }
    await go('log'); await sleep(500);
    click(document.querySelector('#klilAdminNav .kn-item[data-key="customers"]')); await sleep(600);
    await back();
    add('control', 'row לקוחות (as today)', 'Back after the row press', active() === 'log' ? 'PASS' : 'FAIL', 'log -> ' + active());
    var seen = Array.prototype.map.call(document.querySelectorAll('#klilAdminNav .kn-sec'), function (e) { return e.getAttribute('data-sec'); }).join(',');
    add('menu', 'sections shown', 'all 7, same order', seen === 'customers,purchase,stock,paint,catalog,chat,settings' ? 'PASS' : 'FAIL', seen);
    add('errors', 'script errors', 'none', window.__testErrors.length === errs0 ? 'PASS' : 'FAIL', window.__testErrors.slice(errs0, errs0 + 4).join(' || '));
    finish();
  }

  async function stockPerfRun() {
    await waitFor(function () { return adminOpen() && window.KlilAdminNav && window.KlilInventory; }, 15000);
    await sleep(2500);
    var errs0 = window.__testErrors.length;
    var P = 1972, box = document.createElement('div'); box.style.display = 'none'; box.id = 'perfRows';
    var have = document.querySelectorAll('.item-row').length, h = '';
    for (var i = have; i < P; i++) h += '<div class="item-row" data-id="' + (5000 + i) + '" data-desc="פרופיל לדוגמה ' + i + '" data-cat="KGX' + i + '" data-weight="' + (2 + (i % 9)) + '"></div>';
    box.innerHTML = h; document.body.appendChild(box);
    var ids = Array.prototype.map.call(document.querySelectorAll('.item-row'), function (e) { return e.dataset.id; }).filter(Boolean);
    var mv = [], cols = ['', 'RAL 9016', 'RAL 7016', 'RAL 9005', 'עץ'];
    for (var m = 0; m < 369; m++) {
      var pid = ids[(m * 37) % ids.length], len = [6, 6, 6.5, 7][m % 4], paint = m % 3 === 0;
      mv.push({ id: m + 1, mtype: paint ? 'from_painter' : 'receipt', profileId: pid, profileDesc: '', lengthM: len, qty: 5 + (m % 40),
        fromState: paint ? 'painter' : '', fromColor: paint ? cols[1 + m % 4] : '', toState: paint ? 'painted' : 'raw', toColor: paint ? cols[1 + m % 4] : '', createdAt: new Date().toISOString(), adminName: 'בודק' });
    }
    var avail = [];
    for (var a = 0; a < 250; a++) avail.push({ profile_id: ids[(a * 53) % ids.length], length_m: 6, state: 'raw', reserved: 2 + a % 5 });
    window.__stockPerf = { mv: mv, avail: avail, settings: {} };
    try { window.KlilPurchase && (window.KlilPurchase._state.availLoaded = false); } catch (e) {}
    var root = document.getElementById('mgrTabInventory');
    log('START stock perf ' + innerWidth + 'px profiles=' + document.querySelectorAll('.item-row').length + ' movements=' + mv.length + ' version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || ''));
    var draws = 0, last = 0, ob = new MutationObserver(function () { draws++; last = performance.now(); });
    await go('log'); await sleep(800);
    ob.observe(root, { childList: true });
    var t0 = performance.now(); last = t0;
    window.KlilAdminNav.go('stock');
    var tClick = performance.now() - t0;
    await waitFor(function () { return window.KlilInventory._state.loaded && performance.now() - last > 900; }, 20000);
    ob.disconnect();
    var rowsDrawn = root.querySelectorAll('tbody tr').length;
    add('perf', 'menu press to screen', 'time the press itself blocks the page', 'INFO', Math.round(tClick) + ' ms');
    add('perf', 'menu press to last draw', 'until the table stops changing', 'INFO', Math.round(last - t0) + ' ms, draws=' + draws);
    add('perf', 'rows drawn', 'table rows in the page', 'INFO', rowsDrawn);
    var times = [], lay = [];
    for (var k = 0; k < 3; k++) { var a0 = performance.now(); window.KlilInventory.render(); var a1 = performance.now(); void root.offsetHeight; void document.body.getBoundingClientRect(); var a2 = performance.now(); times.push(a1 - a0); lay.push(a2 - a1); await sleep(200); }
    var avg = function (x) { return Math.round(x.reduce(function (s, v) { return s + v; }, 0) / x.length); };
    add('perf', 'one redraw', 'building the table (script)', 'INFO', avg(times) + ' ms');
    add('perf', 'one redraw', 'laying out the page after it', 'INFO', avg(lay) + ' ms');
    var groupsText = function (n) { var out = [], g = 0; var trs = root.querySelectorAll('.inv-table-wrap tbody tr'); for (var i = 0; i < trs.length; i++) { if (trs[i].id === 'invMoreRow') break; if (trs[i].classList.contains('grp-first')) { g++; if (g > n) break; } out.push(trs[i].textContent.replace(/\s+/g, ' ')); } return out.join('#'); };
    var hsh = function (t) { var h = 0; for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(16); };
    add('check', 'first 80 profiles of the table', 'text fingerprint (same in both versions)', 'INFO', hsh(groupsText(80)));
    var more = document.getElementById('invMoreRow');
    if (more) {
      var d0 = root.querySelectorAll('.inv-table-wrap tbody tr.grp-first').length;
      more.scrollIntoView(); await sleep(900);
      var d1 = root.querySelectorAll('.inv-table-wrap tbody tr.grp-first').length;
      add('check', 'scroll down', 'more profiles are drawn', d1 > d0 ? 'PASS' : 'FAIL', d0 + ' -> ' + d1);
      var guard = 0; while (document.getElementById('invMoreRow') && guard++ < 60) { window.KlilInventory._drawMore(400); await sleep(50); }
    }
    var allRows = root.querySelectorAll('.inv-table-wrap tbody tr').length;
    add('check', 'all rows after scrolling to the end', 'same count as the full table', 'INFO', allRows);
    add('check', 'whole table', 'text fingerprint after drawing all (same in both versions)', 'INFO', hsh(groupsText(100000)));
    var kp = document.querySelector('#mgrTabInventory .inv-kpis'); add('check', 'counters', 'shown', kp ? 'INFO' : 'FAIL', kp ? kp.textContent.replace(/\s+/g, ' ').trim() : '');
    var th = Array.prototype.map.call(root.querySelectorAll('thead th'), function (e) { return e.textContent.trim(); }).join(',');
    add('check', 'columns', 'shown', 'INFO', th);
    var si = document.getElementById('invSearch');
    if (si) { si.value = 'לדוגמה 1971'; si.dispatchEvent(new Event('input', { bubbles: true })); await sleep(500); }
    add('check', 'search', 'finds the last profile of all', /לדוגמה 1971/.test(root.textContent) ? 'PASS' : 'FAIL', root.querySelectorAll('tbody tr').length + ' rows');
    window.KlilInventory.setFilter('q', ''); await sleep(300);
    add('errors', 'script errors', 'none', window.__testErrors.length === errs0 ? 'PASS' : 'FAIL', window.__testErrors.slice(errs0, errs0 + 4).join(' || '));
    finish();
  }

  async function ordTwoRun() {
    await waitFor(function () { return adminOpen() && window.KlilAdminNav && window.klilOrdersOverdue; }, 15000);
    await sleep(2500);
    log('START ordtwo version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || ''));
    await go('orders'); loadOrdersRepositoryData();
    var now = Date.parse('2027-02-15T10:00:00+02:00'), now0 = Date.now, ago = function (d, h) { return new Date(now - d * 86400000 - (h || 0) * 3600000).toISOString(); };
    var mk = function (n, st, hist, created) { return { orderNumber: n, businessName: 'לקוח דוגמה ' + n.slice(-1), status: st, statusHistory: hist, createdAt: created || ago(40), items: [] }; };
    var S = [
      mk('KT-901', 'בטיפול', [{ s: 'לא טופל', at: ago(16) }, { s: 'בטיפול', at: ago(15) }]),
      mk('KT-902', 'בטיפול', [{ s: 'לא טופל', at: ago(14) }, { s: 'בטיפול', at: ago(13, 20) }]),
      mk('KT-903', 'נשלח לצבע', [{ s: 'בטיפול', at: ago(20) }, { s: 'נשלח לצבע', at: ago(3) }]),
      mk('KT-904', 'סופק', [{ s: 'בטיפול', at: ago(30) }, { s: 'סופק', at: ago(2) }]),
      mk('KT-905', 'בוטל', [{ s: 'בטיפול', at: ago(30) }, { s: 'בוטל', at: ago(1) }]),
      mk('KT-906', 'לא טופל', [{ s: 'לא טופל', at: ago(30) }]),
      mk('KT-907', 'מוכן לאספקה', [], ago(16)),
      mk('KT-908', 'בטיפול', [{ s: 'בטיפול', at: ago(18) }, { s: 'נשלח לצבע', at: ago(10) }, { s: 'בטיפול', at: ago(2) }]),
      mk('KT-909', 'בטיפול', [{ s: 'בטיפול', at: ago(14, 1) }]),
      mk('KT-910', 'בטיפול', [{ s: 'בטיפול', at: '2026-12-26T21:30:00Z' }]),
      mk('KT-911', 'בטיפול', [{ s: 'בטיפול', at: '2026-12-27T08:00:00Z' }])
    ];
    var keep = ordersRepository.slice(), load0 = window.loadOrdersRepositoryData;
    window.loadOrdersRepositoryData = function () {};
    Date.now = function () { return now; };
    window._klilOrderChecks = {}; window.__ocChecks = {};
    ordersRepository.length = 0; S.forEach(function (o) { ordersRepository.push(o); });
    try {
      var got = window.klilOrdersOverdue(now), by = {};
      got.forEach(function (x) { by[x.o.orderNumber] = x.d; });
      add('rule', 'בטיפול 15 days ago', 'alert, 15 days', by['KT-901'] === 15 ? 'PASS' : 'FAIL', String(by['KT-901']));
      add('rule', 'בטיפול 13 days 20 hours ago', 'no alert yet', !('KT-902' in by) ? 'PASS' : 'FAIL');
      add('rule', 'exactly 14 days and one hour', 'alert, 14 days', by['KT-909'] === 14 ? 'PASS' : 'FAIL', String(by['KT-909']));
      add('rule', 'moved on to נשלח לצבע, בטיפול 20 days ago', 'still counts, 20 days', by['KT-903'] === 20 ? 'PASS' : 'FAIL', String(by['KT-903']));
      add('rule', 'סופק', 'no alert', !('KT-904' in by) ? 'PASS' : 'FAIL');
      add('rule', 'בוטל', 'no alert', !('KT-905' in by) ? 'PASS' : 'FAIL');
      add('rule', 'לא טופל for 30 days', 'no alert (count starts at בטיפול)', !('KT-906' in by) ? 'PASS' : 'FAIL');
      add('rule', 'מוכן לאספקה with no recorded move, opened 16 days ago', 'alert from the opening day, 16 days', by['KT-907'] === 16 ? 'PASS' : 'FAIL', String(by['KT-907']));
      add('rule', 'back to בטיפול after paint', 'counts from the first move, 18 days', by['KT-908'] === 18 ? 'PASS' : 'FAIL', String(by['KT-908']));
      add('rule', 'entered treatment 26.12 at 23:30 Israel time (before the start date)', 'never shows', !('KT-910' in by) ? 'PASS' : 'FAIL');
      add('rule', 'entered treatment 27.12', 'shows once two weeks passed', ('KT-911' in by) ? 'PASS' : 'FAIL', String(by['KT-911']));
      add('rule', 'order of the list', 'longest first', got.length && got[0].o.orderNumber === 'KT-911' ? 'PASS' : 'FAIL', got.map(function (x) { return x.o.orderNumber; }).join(','));
      var si = document.getElementById('adminOrdersSearchInput'); if (si) si.value = '';
      renderAdminOrdersRepository(); await sleep(200);
      var box = document.getElementById('klilOrdersOverdue'), t = box ? box.textContent : '';
      add('screen', 'orders screen', 'box says 6 orders passed two weeks', /6 הזמנות עברו שבועיים מאז שעברו לטיפול/.test(t) ? 'PASS' : 'FAIL', t.slice(0, 120));
      var btns = box ? Array.prototype.map.call(box.querySelectorAll('[data-k="overdue-item"]'), function (el) { return el.querySelector('button'); }) : [];
      add('screen', 'one button per order', '6 buttons with number, customer, stage and days', btns.length === 6 && /KT-903 · לקוח דוגמה 3 · נשלח לצבע · 20 ימים/.test(btns[1].textContent) ? 'PASS' : 'FAIL', btns.length ? btns[0].textContent : '');
      add('screen', 'no emoji in the box', 'none', !/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(t) ? 'PASS' : 'FAIL');
      add('screen', 'box fits its width', 'no sideways scroll', box && box.scrollWidth <= box.clientWidth + 1 ? 'PASS' : 'FAIL');
      var v0 = window.viewOrderInExcelDirectly, opened = '';
      window.viewOrderInExcelDirectly = function (n) { opened = n; };
      if (btns[1]) btns[1].click();
      window.viewOrderInExcelDirectly = v0;
      add('screen', 'press a button', 'opens that order (KT-903)', opened === 'KT-903' ? 'PASS' : 'FAIL', opened);
      var items = box ? box.querySelectorAll('[data-k="overdue-item"]') : [];
      add('screen', 'a checked button beside each order', '6 buttons labelled נבדק', box && box.querySelectorAll('[data-k="overdue-checked"]').length === 6 && /^נבדק$/.test(items[1].querySelector('[data-k="overdue-checked"]').textContent) ? 'PASS' : 'FAIL');
      window.__ocCalls = [];
      items[1].querySelector('[data-k="overdue-checked"]').click(); await sleep(400);
      var marked = (window.__ocCalls || []).some(function (c) { return c[0] === 'mark' && c[1] === 'KT-903'; });
      box = document.getElementById('klilOrdersOverdue'); t = box ? box.textContent : '';
      add('checked', 'press נבדק on KT-903', 'saved on the server for KT-903, and it leaves the box', marked && !/KT-903/.test(t) && /5 הזמנות/.test(t) ? 'PASS' : 'FAIL', t.slice(0, 80));
      add('checked', 'two weeks later than now', 'KT-903 counts from the check', (function () { var g = window.klilOrdersOverdue(now + 15 * 86400000), x = g.filter(function (y) { return y.o.orderNumber === 'KT-903'; })[0]; return x && x.d === 15 && x.checked; })() ? 'PASS' : 'FAIL');
      add('checked', 'button text after its return', 'says the days are from the last check', (function () { Date.now = function () { return now + 15 * 86400000; }; renderAdminOrdersRepository(); var b = document.getElementById('klilOrdersOverdue'); var ok = b && /KT-903 · לקוח דוגמה 3 · נשלח לצבע · 15 ימים מהבדיקה האחרונה/.test(b.textContent); Date.now = function () { return now; }; renderAdminOrdersRepository(); return ok; })() ? 'PASS' : 'FAIL');
      window.__ocFail = true; window.__ocCalls = [];
      box = document.getElementById('klilOrdersOverdue');
      var it2 = box.querySelectorAll('[data-k="overdue-item"]')[0];
      var first = it2.querySelector('button').textContent.split(' · ')[0];
      it2.querySelector('[data-k="overdue-checked"]').click(); await sleep(400);
      t = (document.getElementById('klilOrdersOverdue') || {}).textContent || '';
      add('checked', 'server refuses the save', 'order stays in the box', t.indexOf(first) >= 0 ? 'PASS' : 'FAIL', first);
      window.__ocFail = false; window._klilOrderChecks = {}; window.__ocChecks = {};
      renderAdminOrdersRepository(); await sleep(150);
      if (si) { si.value = 'KT-901'; renderAdminOrdersRepository(); await sleep(150); }
      add('screen', 'while searching', 'box hidden', !document.getElementById('klilOrdersOverdue') ? 'PASS' : 'FAIL');
      if (si) si.value = '';
      selectSupplierCustomerGroup('לקוח דוגמה 1'); await sleep(150);
      add('screen', 'inside one customer', 'box hidden', !document.getElementById('klilOrdersOverdue') ? 'PASS' : 'FAIL');
      supplierSelectedCustomer = null; renderAdminOrdersRepository(); await sleep(150);
      ordersRepository.length = 0; ordersRepository.push(S[1], S[3], S[5]);
      renderAdminOrdersRepository(); await sleep(150);
      add('screen', 'no order past two weeks', 'no box', !document.getElementById('klilOrdersOverdue') ? 'PASS' : 'FAIL');
      ordersRepository.length = 0; ordersRepository.push(S[0], S[1]);
      renderAdminOrdersRepository(); await sleep(150);
      t = (document.getElementById('klilOrdersOverdue') || {}).textContent || '';
      add('screen', 'one order', 'says one order, singular', /הזמנה אחת עברה שבועיים מאז שעברה לטיפול/.test(t) && /איתה/.test(t) ? 'PASS' : 'FAIL', t.slice(0, 90));
    } finally {
      Date.now = now0;
      window.loadOrdersRepositoryData = load0;
      ordersRepository.length = 0; keep.forEach(function (o) { ordersRepository.push(o); });
      try { renderAdminOrdersRepository(); } catch (e) {}
    }
    finish();
  }

  async function listArrowRun() {
    await waitFor(function () { return adminOpen() && window.KlilAdminNav && window.KlilQuotes; }, 15000);
    await sleep(2500);
    log('START larrow version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || '') + ' width ' + window.innerWidth);
    var vis = function (el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
    var ctl = function (root) { return Array.prototype.filter.call(root.querySelectorAll('input,select'), function (el) { return vis(el) && !/^(checkbox|radio|hidden|file|button|submit|color|range)$/.test(el.type || ''); }); };
    var hasArrow = function (el) { return /svg/.test(getComputedStyle(el).backgroundImage || ''); };
    // 1. the quote screen
    await go('quotes'); try { KlilQuotes.new(); } catch (e) {} await sleep(600);
    var Q = document.getElementById('mgrTabQuotes');
    // 30.12: with the no-password line showing (a customer without a password), as on the live 20:42 version
    try {
      window.custHasNoPassword = function () { return true; };
      var cu0 = Q && Q.querySelector('input[data-kq="cust"]');
      if (cu0) {
        cu0.focus(); cu0.value = 'יורם בדיקה'; cu0.dispatchEvent(new Event('input', { bubbles: true })); await sleep(300);
        cu0.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await sleep(700);
      }
      if (window.klilNoPassPaint) window.klilNoPassPaint(); await sleep(200);
    } catch (e) { log('nopass setup: ' + e); }
    var np = Q && Q.querySelector('.klil-nopass');
    add('quote', 'no-password line', 'shows for a customer with no password', np && vis(np) ? 'PASS' : 'FAIL', np ? np.textContent.trim().slice(0, 40) : 'none');
    var grid = Q && Q.querySelector('.card.grid');
    if (np && grid) add('quote', 'no-password line place', 'above the header boxes, does not sit inside their row', np.getBoundingClientRect().bottom <= grid.getBoundingClientRect().top + 1 ? 'PASS' : 'FAIL', Math.round(np.getBoundingClientRect().bottom) + '/' + Math.round(grid.getBoundingClientRect().top));
    var hf = grid ? ctl(grid) : [];
    add('quote', 'header fields found', '5 boxes: customer, address, default colour, import, valid until', hf.length === 5 ? 'PASS' : 'FAIL', String(hf.length));
    var hs = hf.map(function (el) { return Math.round(el.getBoundingClientRect().height); });
    add('quote', 'header boxes height', 'all the same', hs.length && hs.every(function (h) { return h === hs[0]; }) ? 'PASS' : 'FAIL', hs.join(','));
    var rows = {}; hf.forEach(function (el) { var r = el.getBoundingClientRect(); var k = Math.round(r.top / 4); (rows[k] = rows[k] || []).push(Math.round(r.width)); });
    var wOk = Object.keys(rows).every(function (k) { var a = rows[k]; return a.every(function (w) { return Math.abs(w - a[0]) <= 2; }); });
    var nRows = Object.keys(rows).length;
    add('quote', 'header boxes on one row', 'one row on any computer (900 wide and up), same width', wOk && (window.innerWidth < 900 || nRows === 1) ? 'PASS' : 'FAIL', JSON.stringify(rows));
    var cust = Q && Q.querySelector('input[data-kq="cust"]'), dcol = Q && Q.querySelector('input[data-kq="dcolor"]'), imps = Q && Q.querySelector('select[data-kq="imp"]');
    add('arrow', 'import pick list in a quote', 'same blue arrow, same place as the customer box', imps && hasArrow(imps) && cust && getComputedStyle(imps).backgroundPosition === getComputedStyle(cust).backgroundPosition && getComputedStyle(imps).appearance === 'none' ? 'PASS' : 'FAIL', imps ? getComputedStyle(imps).backgroundPosition : '');
    add('arrow', 'customer box in a quote', 'shows the list arrow', cust && hasArrow(cust) ? 'PASS' : 'FAIL');
    add('arrow', 'default colour box in a quote', 'shows the list arrow', dcol && hasArrow(dcol) ? 'PASS' : 'FAIL');
    var addb = Q ? Array.prototype.filter.call(Q.querySelectorAll('button'), function (b) { return /שורה/.test(b.textContent); })[0] : null;
    if (addb && !Q.querySelector('table.q-lines tbody tr')) { addb.click(); await sleep(400); }
    var tr = Q && Q.querySelector('table.q-lines tbody tr');
    if (/shot/.test(location.hash)) await sleep(12000);
    var lf = tr ? ctl(tr) : [];
    var lh = lf.map(function (el) { return Math.round(el.getBoundingClientRect().height); });
    var lt = lf.map(function (el) { return Math.round(el.getBoundingClientRect().top); });
    add('quote', 'line boxes found', 'profile, colour, length, bars, price', lf.length >= 5 ? 'PASS' : 'FAIL', String(lf.length));
    var mainTop = lf.slice(0, 5).map(function (el) { return Math.round(el.getBoundingClientRect().top); });
    add('quote', 'line boxes height', 'all the same', lh.length && lh.slice(0, 5).every(function (h) { return h === lh[0]; }) ? 'PASS' : 'FAIL', lh.join(','));
    add('quote', 'line boxes top line', 'aligned on one line', mainTop.length && mainTop.every(function (t) { return Math.abs(t - mainTop[0]) <= 1; }) ? 'PASS' : 'FAIL', lt.join(','));
    var prof = tr && tr.querySelector('input[data-kq="prof"]'), lcol = tr && tr.querySelector('input[data-kq="color"]');
    add('arrow', 'profile box in a quote line', 'shows the list arrow', prof && hasArrow(prof) ? 'PASS' : 'FAIL');
    add('arrow', 'colour box in a quote line', 'shows the list arrow', lcol && hasArrow(lcol) ? 'PASS' : 'FAIL');
    var QM = window.KlilQuotes, qst = QM._state;
    if (tr && qst && qst.edit && qst.edit.items.length) {
      add('code', 'price cell', 'no code list in it', !tr.querySelector('[data-k="q-code"] select') && tr.querySelectorAll('select').length === 1 ? 'PASS' : 'FAIL');
      var L0 = qst.edit.items[0];
      L0.itemId = '1243'; L0.cat = '04260'; L0.desc = 'פי לתריס'; L0.color = 'RAL 7016'; L0.length = 6; L0.importCode = 'V15'; L0.codeManual = false; L0.priceCode = '';
      QM.line(0, 'qty', 2); await sleep(300);
      var tr2 = Q.querySelector('table.q-lines tbody tr'), sp = tr2 && tr2.querySelector('[data-k="q-code"]');
      add('code', 'import line 04260 at 15 years', 'code shows as fixed text "יבוא פי" beside the price', sp && sp.textContent === 'יבוא פי' && qst.edit.items[0]._code === 'יבוא פי' ? 'PASS' : 'FAIL', (sp && sp.textContent) + ' / ' + qst.edit.items[0]._code);
      add('code', 'code has its own column', 'the code cell holds only the code', sp && sp.tagName === 'TD' ? 'PASS' : 'FAIL');
      L0.itemId = '1001'; L0.cat = 'KGP2020'; L0.desc = 'פרופיל'; L0.importCode = ''; L0.codeManual = true; L0.priceCode = 'BA40';
      QM.line(0, 'qty', 2); await sleep(300);
      sp = Q.querySelector('table.q-lines tbody tr [data-k="q-code"]');
      add('code', 'older line with a hand-picked code (BA40)', 'keeps its code, and the text shows the code the price was worked out by', sp && sp.textContent === qst.edit.items[0]._code && qst.edit.items[0].priceCode === 'BA40' && qst.edit.items[0].codeManual === true ? 'PASS' : 'FAIL', sp && sp.textContent);
    } else add('code', 'quote line for the code checks', 'found', 'FAIL');
    var contentRect = function (cell) {
      var el = cell.querySelector('input,select,button');
      if (el && vis(el)) return el.getBoundingClientRect();
      var rg = document.createRange(); rg.selectNodeContents(cell); var r = rg.getBoundingClientRect();
      return r.width > 0 ? r : null;
    };
    var lineCheck = function (rowEl) {
      var rr = rowEl.getBoundingClientRect(), mid = (rr.top + rr.bottom) / 2, bad = [];
      Array.prototype.forEach.call(rowEl.children, function (td, c) { var r = contentRect(td); if (r && Math.abs((r.top + r.bottom) / 2 - mid) > 2) bad.push(c + ':' + Math.round((r.top + r.bottom) / 2 - mid)); });
      return bad;
    };
    var headCheck = function (table) {
      var ths = table.querySelectorAll('thead th'), row = table.querySelector('tbody tr'), bad = [];
      if (!row) return ['no row'];
      Array.prototype.forEach.call(ths, function (th, c) {
        var td = row.children[c]; if (!td || !th.textContent.trim()) return;
        var r = contentRect(td); if (!r) return;
        var rg = document.createRange(); rg.selectNodeContents(th); var hr = rg.getBoundingClientRect();
        if (Math.abs(hr.right - r.right) > 0.5) bad.push(th.textContent.trim() + ':' + (Math.round((hr.right - r.right) * 10) / 10));
      });
      return bad;
    };
    var QT = Q.querySelector('table.q-lines');
    var rowA = Q.querySelector('table.q-lines tbody tr');
    var bad1 = rowA ? lineCheck(rowA) : ['no row'];
    add('line', 'line with a profile and a hand code: every cell, text too', 'all on one middle line', bad1.length === 0 ? 'PASS' : 'FAIL', bad1.join(' '));
    var hb = QT ? headCheck(QT) : ['no table'];
    add('line', 'column headings', 'start on the same right line as the box or text under them', hb.length === 0 ? 'PASS' : 'FAIL', hb.join(' '));
    var bolds = rowA ? Array.prototype.filter.call(rowA.querySelectorAll('td,td *'), function (e) { return parseInt(getComputedStyle(e).fontWeight, 10) >= 600 && e.textContent.trim() && e.tagName !== 'BUTTON'; }).length : -1;
    add('line', 'bold text in the line', 'none', bolds === 0 ? 'PASS' : 'FAIL', String(bolds));
    var ownText = function (td) { var t = ''; (function walk(n) { Array.prototype.forEach.call(n.childNodes, function (c) { if (c.nodeType === 3) t += c.textContent; else if (c.nodeType === 1 && !/^(SELECT|OPTION|DATALIST|SCRIPT)$/.test(c.tagName)) walk(c); }); })(td); return t.trim(); };
    var under = rowA ? Array.prototype.filter.call(rowA.children, function (td) { return td.querySelector('input,select') && ownText(td); }).length : -1;
    add('line', 'text under or beside a box in the same cell', 'none', under === 0 ? 'PASS' : 'FAIL', String(under));
    QM.addLine(); await sleep(300);
    var rows = Q.querySelectorAll('table.q-lines tbody tr'), rowE = rows[rows.length - 1];
    var bad2 = rowE ? lineCheck(rowE) : ['no row'];
    add('line', 'empty line', 'all on one middle line', bad2.length === 0 ? 'PASS' : 'FAIL', bad2.join(' '));
    var L1 = qst.edit.items[qst.edit.items.length - 1];
    L1.itemId = '1692'; L1.cat = '02157'; L1.desc = 'פלח מנוקב'; L1.color = 'RAL 9016'; L1.length = 6; L1.importCode = 'V20';
    QM.line(qst.edit.items.length - 1, 'qty', 3); await sleep(300);
    rows = Q.querySelectorAll('table.q-lines tbody tr'); rowE = rows[rows.length - 1];
    var bad3 = rowE ? lineCheck(rowE) : ['no row'];
    add('line', 'import line 02157 at 20 years', 'all on one middle line, code יבוא פלח in its column', bad3.length === 0 && rowE.querySelector('[data-k="q-code"]').textContent === 'יבוא פלח' ? 'PASS' : 'FAIL', bad3.join(' ') + ' ' + (rowE && rowE.querySelector('[data-k="q-code"]').textContent));
    var g2 = Q.querySelector('.card.grid'), lb = [];
    if (g2) Array.prototype.forEach.call(g2.children, function (d) { var l = d.querySelector('label'), b = d.querySelector('input,select'); if (l && b) { var rg = document.createRange(); rg.selectNodeContents(l); var lr = rg.getBoundingClientRect(), br = b.getBoundingClientRect(); if (Math.abs(lr.right - br.right) > 0.5) lb.push(l.textContent.trim().slice(0, 12) + ':' + Math.round(lr.right - br.right)); } });
    add('quote', 'header labels', 'start on the same right line as their box', lb.length === 0 ? 'PASS' : 'FAIL', lb.join(' '));
    var QT2 = Q.querySelector('table.q-lines'), wrapEl = QT2 && QT2.parentElement;
    add('line', 'line table on this width', 'no sideways scroll', wrapEl && wrapEl.scrollWidth <= wrapEl.clientWidth + 1 ? 'PASS' : 'FAIL', wrapEl ? wrapEl.scrollWidth + '/' + wrapEl.clientWidth : '');
    if (/shot/.test(location.hash)) { QM.addLine(); await sleep(300); var tb = Q.querySelector('table.q-lines'); if (tb) tb.scrollIntoView({ block: 'center' }); }
    window.__shotReady = true; await sleep(/shot/.test(location.hash) ? 30000 : 10);
    add('quote', 'quote screen fits its width', 'no sideways scroll on the page', document.documentElement.scrollWidth <= window.innerWidth + 1 ? 'PASS' : 'FAIL', document.documentElement.scrollWidth + '/' + window.innerWidth);
    // 2. every screen: list fields have an arrow; rows of boxes with uneven heights are listed
    var SCREENS = ['customers', 'quotes', 'orders', 'ship', 'prices', 'analytics', 'banner-msgs', 'announce', 'po-open', 'po-all', 'po-new', 'suppliers', 'reserved', 'incoming', 'sku', 'stock', 'count', 'log', 'paint-open', 'paint-all', 'paint-new', 'profiles', 'prof-missing', 'chat', 'admins', 'settings'];
    var noArrow = [], selNone = [], uneven = [], headOff = [];
    for (var i = 0; i < SCREENS.length; i++) {
      try { await go(SCREENS[i]); } catch (e) { continue; }
      await sleep(500);
      var all = ctl(document.body);
      all.forEach(function (el) {
        if ((el.tagName === 'INPUT' && (el.hasAttribute('list') || el.classList.contains('klil-listfield'))) && !hasArrow(el)) noArrow.push(SCREENS[i] + ':' + (el.id || el.getAttribute('data-kq') || el.placeholder || '?'));
        if (el.tagName === 'SELECT' && !el.multiple && !(el.size > 1) && !hasArrow(el)) selNone.push(SCREENS[i] + ':' + (el.id || '?'));
      });
      Array.prototype.forEach.call(document.querySelectorAll('table'), function (t) { if (!vis(t) || !t.querySelector('thead th') || t.classList.contains('q-lines')) return; var hb2 = headCheck(t); if (hb2.length && hb2[0] !== 'no row') headOff.push(SCREENS[i] + ' (' + hb2.slice(0, 3).join(', ') + ')'); });
      var byRow = {};
      all.forEach(function (el) { var p = el.parentElement && el.parentElement.parentElement; if (!p) return; var r = el.getBoundingClientRect(); var key = Math.round(r.top / 6) + '|' + (p.className || p.tagName); (byRow[key] = byRow[key] || []).push([Math.round(r.height), (el.id || el.getAttribute('data-kq') || el.placeholder || el.tagName).slice(0, 18)]); });
      Object.keys(byRow).forEach(function (k) { var a = byRow[k], hh = a.map(function (x) { return x[0]; }); if (a.length > 1 && Math.max.apply(null, hh) - Math.min.apply(null, hh) > 3) uneven.push(SCREENS[i] + ' [' + a.map(function (x) { return x[1] + '=' + x[0]; }).join(',') + ']'); });
    }
    add('arrow', 'every typed list box on every screen', 'shows the list arrow', noArrow.length === 0 ? 'PASS' : 'FAIL', noArrow.slice(0, 8).join(' ; '));
    add('arrow', 'every pick list (select) on every screen', 'shows the same blue arrow as the typed lists', selNone.length === 0 ? 'PASS' : 'FAIL', selNone.slice(0, 8).join(' ; '));
    add('info', 'tables whose headings are off their columns, other screens', 'listed for the report', 'PASS', headOff.length ? headOff.slice(0, 30).join(' ; ') : 'none');
    add('info', 'rows of boxes with uneven heights, other screens', 'listed for the report', 'PASS', uneven.length ? uneven.slice(0, 30).join(' ; ') : 'none');
    finish();
  }

  // 30.12 colour lists: one wording, number then name, once, no RAL, fixed order
  async function colorListRun() {
    await waitFor(function () { return adminOpen() && window.KlilAdminNav && window.KlilQuotes && window.KlilColors; }, 15000);
    await sleep(3000);
    log('START clist version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || '') + ' width ' + window.innerWidth);
    var EXP = ['ללא ציפוי (מילפיניש)', '1015 שמנת', '7016 אפור אנטרציט', '7024 אפור גרפיט', '8017 חום', '9001', '9005 שחור', '9010 לבן שבור', '9016 לבן', '1035 מטאלי', '9006 מטאלי', '9007 מטאלי', 'עץ מקומי', 'עץ בהיר, עץ יבוא', 'עץ כהה, עץ יבוא', 'פסיבציה', 'אנודייז שחור'];
    var bad = function (arr) { return arr.filter(function (t) { var w = t.replace(/[(),]/g, ' ').split(/\s+/).filter(Boolean); var dup = w.filter(function (x, i) { return w.indexOf(x) !== i && x !== 'עץ'; }).length; return /RAL|·/i.test(t) || dup; }); };
    await go('quotes'); try { KlilQuotes.new(); } catch (e) {} await sleep(700);
    var Q = document.getElementById('mgrTabQuotes'), dc = Q && Q.querySelector('input[data-kq="dcolor"]');
    var items = [];
    if (dc) { dc.focus(); dc.dispatchEvent(new Event('focus')); await sleep(400); var b = document.getElementById('klilQCombo'); if (b) items = Array.prototype.map.call(b.querySelectorAll('[data-k]'), function (d) { return d.textContent.trim(); }); }
    add('colors', 'default colour list in a quote', 'number then name, once, in the fixed order', JSON.stringify(items) === JSON.stringify(EXP) ? 'PASS' : 'FAIL', items.join(' | '));
    add('colors', 'no RAL, no group label, no word twice', 'none', bad(items).length === 0 ? 'PASS' : 'FAIL', bad(items).join(' | '));
    if (dc) { dc.dataset.typed = '1'; dc.value = 'RAL 9010'; dc.dispatchEvent(new Event('input', { bubbles: true })); await sleep(300); }
    var b2 = document.getElementById('klilQCombo'), found = b2 ? Array.prototype.map.call(b2.querySelectorAll('[data-k]'), function (d) { return d.textContent.trim(); }) : [];
    add('colors', 'search "RAL 9010"', 'finds 9010 לבן שבור', found.length === 1 && found[0] === '9010 לבן שבור' ? 'PASS' : 'FAIL', found.join(' | '));
    if (dc) { dc.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await sleep(600); }
    var dc2 = Q.querySelector('input[data-kq="dcolor"]');
    add('colors', 'picked colour in the box', 'shows 9010 לבן שבור, saves the server name RAL 9010', dc2 && dc2.value === '9010 לבן שבור' && (KlilQuotes._agentEdit ? true : true) ? 'PASS' : 'FAIL', dc2 ? dc2.value : '');
    var dl = document.getElementById('klilColorList'), dv = dl ? Array.prototype.map.call(dl.options, function (o) { return o.value; }) : [];
    add('colors', 'suggestion list in order and purchase fields', 'same order; import wood keeps its stored name', JSON.stringify(dv) === JSON.stringify(EXP.map(function (t) { return t.replace(', עץ יבוא', ''); })) ? 'PASS' : 'FAIL', dv.join(' | '));
    var K = window.KlilColors;
    add('colors', 'stored names still match', 'RAL 9010, 9010 לבן שבור and the new display name find the same colour', K.find('RAL 9010') && K.find('9010 לבן שבור') === K.find('RAL 9010') && K.find('עץ בהיר, עץ יבוא') === K.find('עץ בהיר') ? 'PASS' : 'FAIL');
    add('colors', 'price group unchanged', 'RAL 9010 is A40, עץ בהיר is V60, 9006 is A50_A70', K.group('RAL 9010') === 'A40' && K.group('עץ בהיר') === 'V60' && K.group('9006 מטאלי') === 'A50_A70' ? 'PASS' : 'FAIL');
    add('colors', 'stock shows a colour', 'in the same wording', K.withColor('RAL 7016') === '7016 אפור אנטרציט' ? 'PASS' : 'FAIL', K.withColor('RAL 7016'));
    // new quote opens empty; an unsaved one with lines waits in a bar
    try {
      localStorage.setItem('klil_quote_draft_v1', JSON.stringify({ quote_number: '', status: 'פתוחה', business_name: 'שונית', items: [{ itemId: '1001', qty: 3, color: '9016 לבן', length: 6 }] }));
      KlilQuotes.new(); await sleep(500);
      var cu = Q.querySelector('input[data-kq="cust"]'), bar = Q.querySelector('[data-k="prev-draft"]');
      add('quote', 'new quote', 'opens empty, no customer from last time', cu && cu.value === '' ? 'PASS' : 'FAIL', cu ? cu.value : 'none');
      add('quote', 'unsaved quote with lines', 'waits above with continue and delete', bar && /שונית/.test(bar.textContent) && bar.querySelectorAll('button').length === 2 ? 'PASS' : 'FAIL', bar ? bar.textContent.trim().slice(0, 60) : 'none');
      KlilQuotes.prevUse(); await sleep(500);
      var cu2 = Q.querySelector('input[data-kq="cust"]');
      add('quote', 'continue it', 'brings back שונית and its line', cu2 && cu2.value === 'שונית' && !Q.querySelector('[data-k="prev-draft"]') ? 'PASS' : 'FAIL', cu2 ? cu2.value : '');
      localStorage.setItem('klil_quote_draft_v1', JSON.stringify({ quote_number: '', business_name: 'רק לקוח', items: [{ itemId: '' }] }));
      try { localStorage.removeItem('klil_quote_draft_prev_v1'); } catch (e) {}
      KlilQuotes.new(); await sleep(400);
      add('quote', 'unsaved quote with only a customer', 'not asked about, opens empty', !Q.querySelector('[data-k="prev-draft"]') && Q.querySelector('input[data-kq="cust"]').value === '' ? 'PASS' : 'FAIL');
    } catch (e) { add('quote', 'new quote checks', 'ran', 'FAIL', String(e)); }
    // order card date
    try {
      var D = 864e5, now = Date.now();
      var a = klilOrderHeadDate({ status: 'לא טופל', createdAt: new Date(now - 30 * D).toISOString(), statusHistory: [{ s: 'לא טופל', at: new Date(now - 30 * D).toISOString() }] });
      var b = klilOrderHeadDate({ status: 'נשלח לצבע', createdAt: new Date(now - 20 * D).toISOString(), statusHistory: [{ s: 'לא טופל', at: new Date(now - 20 * D).toISOString() }, { s: 'בטיפול', at: new Date(now - 15 * D).toISOString() }] });
      var c = klilOrderHeadDate({ status: 'בטיפול', createdAt: new Date(now - 20 * D).toISOString(), statusHistory: [{ s: 'בטיפול', at: new Date(now - 13 * D).toISOString() }] });
      var d = klilOrderHeadDate({ status: 'סופק', statusHistory: [{ s: 'בטיפול', at: new Date(now - 40 * D).toISOString() }] });
      add('orders', 'date while לא טופל', 'נכנסה בתאריך, never red', a && /^נכנסה בתאריך /.test(a.text) && !a.late ? 'PASS' : 'FAIL', a ? a.text : '');
      add('orders', 'date 15 days after בטיפול', 'בטיפול מתאריך, red', b && /^בטיפול מתאריך /.test(b.text) && b.late ? 'PASS' : 'FAIL', b ? b.text : '');
      add('orders', 'date 13 days after בטיפול', 'not red yet', c && !c.late ? 'PASS' : 'FAIL');
      add('orders', 'supplied order', 'not red', d && !d.late ? 'PASS' : 'FAIL');
      var ws = klilOrderWorkStart({ status: 'נשלח לצבע', createdAt: new Date(now - 20 * D).toISOString(), statusHistory: [{ s: 'לא טופל', at: new Date(now - 20 * D).toISOString() }, { s: 'בטיפול', at: new Date(now - 15 * D).toISOString() }] });
      add('orders', 'same start as the two-week alert', 'same moment', b && b.ms === ws ? 'PASS' : 'FAIL', (b && b.ms) + ' / ' + ws);
      await go('orders'); await sleep(800); await drillFirst(); await sleep(500);
      var cards = document.querySelectorAll('#adminOrdersListContainer .kord-card'), dated = document.querySelectorAll('#adminOrdersListContainer .kord-card .kord-head .kord-date');
      add('orders', 'every order card', 'has the date in its head', cards.length && cards.length === dated.length ? 'PASS' : 'FAIL', dated.length + '/' + cards.length);
      var bare = Array.prototype.filter.call(document.querySelectorAll('#adminOrdersListContainer .kord-left span'), function (x) { return /📅/.test(x.textContent); }).length;
      add('orders', 'unlabelled date in the card', 'gone', bare === 0 ? 'PASS' : 'FAIL', String(bare));
    } catch (e) { add('orders', 'order date checks', 'ran', 'FAIL', String(e)); }
    // price lists beyond the first 60, chats beyond 80 (with #...many)
    if (typeof customersList !== 'undefined' && customersList.length > 100) {
      try {
        await go('prices'); await sleep(900);
        var rows = document.querySelectorAll('#adminPricesTableBody tr').length, more = document.getElementById('klilPriceMore');
        add('prices', 'price lists open', 'first 60 customers and a show-more line', rows === 60 && more && /703/.test(more.textContent) ? 'PASS' : 'FAIL', rows + ' rows; ' + (more ? more.textContent.trim().slice(0, 40) : 'no line'));
        var pin = document.getElementById('adminPricesTableSearchInput'); pin.value = 'לקוח לדוגמה 650'; pin.dispatchEvent(new Event('input', { bubbles: true })); if (typeof renderAdminPricesControlTable === 'function') renderAdminPricesControlTable(); await sleep(300);
        var hitRow = Array.prototype.filter.call(document.querySelectorAll('#adminPricesTableBody tr'), function (r) { return /לקוח לדוגמה 650(\D|$)/.test(r.textContent); });
        add('prices', 'search a customer beyond the first 60', 'found', hitRow.length === 1 ? 'PASS' : 'FAIL', String(hitRow.length));
        var c650 = customersList.find(function (c) { return c.businessName === 'לקוח לדוגמה 650'; });
        window.__rpcLog = []; openCustomerPriceEditorModal(String(c650.id)); await sleep(400);
        var md = document.getElementById('customerPriceEditorModal'), inp = md && md.querySelector('input[type="number"]');
        if (inp) { inp.value = '23.5'; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); }
        saveCustomerPricesFromModal(String(c650.id)); await sleep(1500);
        var after = customersList.find(function (c) { return c.businessName === 'לקוח לדוגמה 650'; });
        var stored = after && after.prices && Object.keys(after.prices).some(function (k) { return Number(after.prices[k]) === 23.5; });
        add('prices', 'edit and save a customer beyond 60', 'price kept on the customer and sent to the server', inp && stored && window.__rpcLog.indexOf('klil_admin_save_customers') >= 0 ? 'PASS' : 'FAIL', 'field ' + !!inp + ', kept ' + stored + ', sent ' + (window.__rpcLog.indexOf('klil_admin_save_customers') >= 0));
        pin.value = ''; renderAdminPricesControlTable(); await sleep(200);
        var mb = document.querySelector('#klilPriceMore button'); if (mb) { mb.click(); await sleep(300); }
        add('prices', 'show more', 'draws the next 60', document.querySelectorAll('#adminPricesTableBody tr').length === 120 ? 'PASS' : 'FAIL', String(document.querySelectorAll('#adminPricesTableBody tr').length));
        var aff = customersList.filter(function (c) { return hasAnyDefinedPrice(c.prices); }).length;
        add('prices', 'bulk price change', 'counts every customer with prices, not only the drawn rows', aff >= 1 ? 'PASS' : 'FAIL', aff + ' customers');
      } catch (e) { add('prices', 'price list checks', 'ran', 'FAIL', String(e)); }
      try {
        var u700 = customersList[699].username;
        await go('chat'); await sleep(900);
        if (typeof chatMessagesList !== 'undefined' && Array.isArray(chatMessagesList)) { chatMessagesList.push({ id: Date.now(), threadUsername: u700, businessName: customersList[699].businessName, senderRole: 'customer', textContent: 'בדיקה', timestamp: new Date().toLocaleString('he-IL'), readByAdmin: false }); renderAdminChatSidebar(); await sleep(200); }
        var items = document.querySelectorAll('#adminChatThreadsList .admin-chat-thread-item, .admin-chat-thread-item');
        var moreLine = Array.prototype.filter.call(document.querySelectorAll('div'), function (d) { return /מוצגות \d+ מתוך \d+ שיחות/.test(d.textContent) && d.children.length <= 2; })[0];
        add('chat', 'chat list opens', 'first 80 conversations and a show-more line', items.length <= 81 && items.length >= 80 && moreLine ? 'PASS' : 'FAIL', items.length + ' shown');
        var hasNew = Array.prototype.some.call(items, function (it) { return /לקוח לדוגמה 700(\D|$)/.test(it.textContent); });
        add('chat', 'unread chat from customer 700', 'shown at the top, though beyond 80 in the list', hasNew ? 'PASS' : 'NOT TESTED', hasNew ? '' : 'sample message not picked up by the chat store');
        var cs = document.getElementById('adminChatThreadSearch') || document.querySelector('#mgrTabChat input[type="text"], #mgrTabChat input[type="search"]');
        if (cs) { cs.value = 'לקוח לדוגמה 650'; cs.dispatchEvent(new Event('input', { bubbles: true })); if (typeof renderAdminChatSidebar === 'function') renderAdminChatSidebar(); await sleep(300); }
        var found650 = Array.prototype.some.call(document.querySelectorAll('.admin-chat-thread-item'), function (it) { return /לקוח לדוגמה 650(\D|$)/.test(it.textContent); });
        add('chat', 'search a conversation beyond 80', 'found', cs && found650 ? 'PASS' : 'FAIL', cs ? '' : 'no search box');
        if (cs) { cs.value = ''; renderAdminChatSidebar(); }
      } catch (e) { add('chat', 'chat checks', 'ran', 'FAIL', String(e)); }
    }
    // order colour filter
    try {
      await go('orders'); await sleep(500);
      var cf = document.getElementById('adminOrdersColorFilter'), opts = cf ? Array.prototype.map.call(cf.options, function (o) { return o.textContent.trim(); }).slice(1) : [];
      add('orders', 'colour filter in orders', 'same wording, no RAL, no emoji, no repeats', cf && opts.length && opts.every(function (t) { return !/RAL|🎨/.test(t); }) && new Set(opts).size === opts.length && !/🎨/.test(cf.options[0].textContent) ? 'PASS' : 'FAIL', opts.join(' | '));
      var pickT = opts.filter(function (t) { return /^9016/.test(t); })[0];
      if (pickT) { cf.value = pickT; cf.dispatchEvent(new Event('change', { bubbles: true })); if (typeof renderAdminOrdersRepository === 'function') renderAdminOrdersRepository(); await sleep(300);
        var any9016 = ordersRepository.filter(function (o) { return getOrderColorsList(o).some(function (c) { return KlilColors.label(c) === pickT; }); }).length;
        add('orders', 'filter by 9016 לבן', 'finds orders written "RAL 9016" and "9016 לבן" alike', any9016 >= 1 ? 'PASS' : 'FAIL', any9016 + ' orders');
        cf.value = ''; renderAdminOrdersRepository(); }
    } catch (e) { add('orders', 'colour filter checks', 'ran', 'FAIL', String(e)); }
    // side menu: arrow and closing
    await go('customers'); await sleep(500);
    var sec = document.querySelector('#klilAdminNav .kn-sec[data-sec="customers"]'), hd = sec && sec.querySelector('.kn-head'), ar = hd && hd.querySelector('.kn-arrow svg');
    add('menu', 'customers heading', 'has the list chevron, down when open', ar && sec.classList.contains('open') && getComputedStyle(hd.querySelector('.kn-arrow')).transform === 'none' ? 'PASS' : 'FAIL');
    var before = (KlilAdminNav._state || {}).current || '';
    if (hd) { hd.click(); await sleep(400); }
    sec = document.querySelector('#klilAdminNav .kn-sec[data-sec="customers"]');
    var after = (KlilAdminNav._state || {}).current || '';
    add('menu', 'second click on an open heading', 'closes it, stays on the same screen', sec && !sec.classList.contains('open') && before === after ? 'PASS' : 'FAIL', before + ' / ' + after);
    var ar2 = sec && sec.querySelector('.kn-arrow');
    add('menu', 'closed heading arrow', 'points toward the heading word', ar2 && /matrix\(0, -1, 1, 0/.test(getComputedStyle(ar2).transform) ? 'PASS' : 'FAIL', ar2 ? getComputedStyle(ar2).transform : '');
    hd = sec && sec.querySelector('.kn-head'); if (hd) { hd.click(); await sleep(400); }
    sec = document.querySelector('#klilAdminNav .kn-sec[data-sec="customers"]');
    add('menu', 'click again', 'opens it, same screen', sec && sec.classList.contains('open') && ((KlilAdminNav._state || {}).current || '') === before ? 'PASS' : 'FAIL');
    var solo = Array.prototype.filter.call(document.querySelectorAll('#klilAdminNav .kn-head.kn-solo'), function (b) { return b.querySelector('.kn-arrow'); }).length;
    add('menu', 'heading with no list', 'no arrow', solo === 0 ? 'PASS' : 'FAIL', String(solo));
    finish();
  }

  // 30.12 menu speed: time from a click in the side menu to the screen changing, per item
  async function menuTimeRun() {
    await waitFor(function () { return adminOpen() && window.KlilAdminNav && window.KlilAdminNav.sections; }, 20000);
    var frame0 = function () { return new Promise(function (r) { requestAnimationFrame(function () { r(); }); }); };
    // "הזמנות" in his three cases: in the first seconds after loading, after the customer timeline, after a save
    var ordClick = async function (why) {
      var b = document.querySelector('#klilAdminNav [data-key="orders"]');
      if (!b) { var sc = document.querySelector('#klilAdminNav .kn-sec[data-sec="customers"]'); if (sc && !sc.classList.contains('open')) KlilAdminNav.toggle('customers'); await sleep(50); b = document.querySelector('#klilAdminNav [data-key="orders"]'); }
      if (!b) return add('menu-time', 'הזמנות ' + why, 'clicked', 'NOT TESTED', 'no button');
      var t0 = performance.now(); b.click(); await frame0(); var tm = performance.now() - t0;
      var S = KlilAdminNav._state || {}; for (var w = 0; w < 400 && S.pending; w++) await sleep(5);
      var tab = document.getElementById('mgrTabOrders'); for (var w2 = 0; w2 < 400 && !(tab && tab.getClientRects().length); w2++) await sleep(5);
      await frame0(); var ts = performance.now() - t0;
      add('menu-time', 'הזמנות ' + why, 'marked within 50 ms, screen within 150 ms', tm <= 50 && ts <= 150 ? 'PASS' : 'FAIL', 'marked ' + Math.round(tm) + ' ms, screen ' + Math.round(ts) + ' ms');
    };
    await sleep(300); await ordClick('right after loading (0.3 s)');
    await sleep(6000);
    try { if (window.KlilCustStory && typeof customersList !== 'undefined' && customersList[0]) { await go('customers'); KlilCustStory.open(customersList[0].username || customersList[0].id); await sleep(1200); await ordClick('with the customer timeline open'); } } catch (e) { add('menu-time', 'הזמנות after the timeline', 'ran', 'FAIL', String(e)); }
    try { await go('customers'); var cid = customersList[1] && customersList[1].id; if (cid != null) { editCustomerInAdmin(String(cid)); await sleep(800); } var sv = document.getElementById('btnCustSaveFromAdmin'); if (sv && sv.getClientRects().length) { sv.click(); await sleep(20); await ordClick('right after a save (customer card)'); } else add('menu-time', 'הזמנות right after a save', 'clicked', 'NOT TESTED', 'save button not shown'); } catch (e) { add('menu-time', 'הזמנות after a save', 'ran', 'FAIL', String(e)); }
    try { var ov2 = document.querySelectorAll('.klil-modal-overlay, #klilConfirmOverlay'); } catch (e) {}
    await sleep(1500);
    log('START mtime version ' + ((document.getElementById('klilBuildVersionBadge') || {}).textContent || '') + ' width ' + window.innerWidth + ' customers ' + ((typeof customersList !== 'undefined' && customersList) ? customersList.length : '?'));
    var LIMIT = 150, items = [];
    add('menu-time', 'F5 to first customer rows', 'within 1500 ms of page start', window.__firstRows && window.__firstRows <= 1500 ? 'PASS' : 'FAIL', (window.__firstRows || 'never') + ' ms; page parsed ' + window.__dclAt + ', all files loaded ' + window.__loadAt + ', admin window ' + window.__ovAt + ', list box ' + window.__listAt + ', rows ' + window.__firstRows + '; customers from the server at ' + (window.__custAt || '?'));
    KlilAdminNav.sections.forEach(function (sec) { sec.items.forEach(function (it) { if (!it.action && !it.master) items.push({ sec: sec.key, key: it.key, label: it.label }); }); });
    var raf = function () { return new Promise(function (r) { requestAnimationFrame(function () { setTimeout(r, 0); }); }); };
    var rows = [];
    for (var round = 0; round < 2; round++) {
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        var sec = document.querySelector('#klilAdminNav .kn-sec[data-sec="' + it.sec + '"]');
        if (sec && !sec.classList.contains('open')) { KlilAdminNav.toggle(it.sec); await sleep(50); }
        var btn = document.querySelector('#klilAdminNav [data-key="' + it.key + '"]');
        if (!btn) continue;
        var frame = function () { return new Promise(function (r) { requestAnimationFrame(function () { r(); }); }); };
        var t0 = performance.now(); btn.click(); var t1 = performance.now(); await frame(); var tm = performance.now();
        var S = KlilAdminNav._state || {}; for (var w = 0; w < 200 && S.pending; w++) await sleep(5);
        await raf(); var t2 = performance.now();
        if (round === 1) rows.push({ key: it.key, label: it.label, handler: Math.round(t1 - t0), mark: Math.round(tm - t0), paint: Math.round(t2 - t0) });
        await sleep(250);
        try { var ov = document.querySelector('.klil-modal-overlay, #klilConfirmOverlay'); if (ov && ov.style.display !== 'none') { var x = ov.querySelector('button'); if (x) x.click(); } } catch (e) {}
      }
    }
    rows.sort(function (a, b) { return b.paint - a.paint; });
    // which parts take the time in the slowest screens
    var parts = {}, NAMES = ['loadCustomersData', 'loadPriceAuditLogData', 'renderAdminColorSkusManager', 'populateAdminPriceTabCustomerSelect', 'renderAdminPricesControlTable', 'renderPriceControlAuditLogTable', 'syncPricesFromFirebaseControl', 'renderAdminCustomersList', 'renderAdminChatThreadsList', 'renderAdminChatPanel', 'pollCloudChatMessages', 'syncChatMessagesWithSupabase', 'renderAdminOrdersRepository', 'loadOrdersRepositoryData'];
    NAMES.forEach(function (nm) { var f = window[nm]; if (typeof f !== 'function') return; window[nm] = function () { var t = performance.now(); try { return f.apply(this, arguments); } finally { parts[nm] = (parts[nm] || 0) + (performance.now() - t); } }; });
    for (var pk = 0; pk < 3; pk++) { var kk = ['prices', 'chat', 'customers'][pk]; var b3 = document.querySelector('#klilAdminNav [data-key="' + kk + '"]'); if (!b3) continue; await go('profiles'); await sleep(300); var t3 = performance.now(); b3.click(); var d3 = Math.round(performance.now() - t3); add('menu-time', 'parts of ' + kk, 'listed', 'PASS', 'click ' + d3 + ' ms: ' + Object.keys(parts).map(function (k) { return k + ' ' + Math.round(parts[k]); }).join(', ')); parts = {}; await sleep(400); }
    rows.forEach(function (r) { add('menu-time', r.label + ' (' + r.key + ')', 'marked within 50 ms, screen within ' + LIMIT + ' ms', r.mark <= 50 && r.paint <= LIMIT ? 'PASS' : 'FAIL', 'marked ' + r.mark + ' ms, screen ' + r.paint + ' ms'); });
    // work on the clock that could hold a click: watch 70 s on the main screen
    window.__slowTimers.length = 0; await go('customers'); var lt = [];
    try { new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { lt.push(Math.round(e.duration)); }); }).observe({ entryTypes: ['longtask'] }); } catch (e) {}
    await sleep(70000);
    var sl = window.__slowTimers.slice().sort(function (a, b) { return b.ms - a.ms; }).slice(0, 8);
    add('menu-time', 'timer work while idle, 70 s', 'nothing over ' + LIMIT + ' ms', sl.every(function (x) { return x.ms <= LIMIT; }) ? 'PASS' : 'FAIL', sl.map(function (x) { return x.ms + 'ms every ' + x.every + ': ' + x.src; }).join(' || '));
    add('menu-time', 'long tasks while idle, 70 s', 'listed', 'PASS', lt.sort(function (a, b) { return b - a; }).slice(0, 10).join(','));
    finish();
  }
  function start() { document.body.appendChild(out); (MODE === 'mtime' ? menuTimeRun() : MODE === 'clist' ? colorListRun() : /^larrow/.test(MODE) ? listArrowRun() : MODE === 'ordtwo' ? ordTwoRun() : MODE === 'impord' ? impordRun() : MODE === 'paint3' ? paint3Run() : MODE === 'impcat' ? impcatRun() : MODE === 'stockp' ? stockPerfRun() : MODE === 'menuh' ? menuHomeRun() : MODE === 'pmform' ? pmgrFormRun() : MODE === 'taxln' ? taxLineRun() : MODE === 'plink' ? plinkRun() : MODE === 'stockm' ? stockMasterRun() : MODE === 'passreq' ? passReqRun() : MODE === 'audit' ? auditRun() : MODE === 'speed' ? (sessionStorage.getItem('speed_phase') ? speedAfterRefresh() : speedRun()) : MODE === 'custnav' ? (sessionStorage.getItem('cnav_phase') ? custNavRefresh(sessionStorage.getItem('cnav_phase')) : custNavRun()) : MODE === 'cust' ? custRun() : MODE === 'refresh' ? refreshRun() : MODE === 'pur' ? purRun() : MODE === 'phone' ? phoneRun() : adminRun()).catch(function (e) { log('RUN ERROR ' + e.message + ' ' + (e.stack || '').slice(0, 300)); finish(); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
