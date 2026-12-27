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
  function start() { document.body.appendChild(out); (MODE === 'cust' ? custRun() : MODE === 'refresh' ? refreshRun() : MODE === 'pur' ? purRun() : MODE === 'phone' ? phoneRun() : adminRun()).catch(function (e) { log('RUN ERROR ' + e.message + ' ' + (e.stack || '').slice(0, 300)); finish(); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
