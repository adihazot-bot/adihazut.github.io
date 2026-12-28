// TEST PAGE ONLY (28.12): the price control page with sample data from test-stub.js, #run=plink
(function () {
  var rows = [], lines = [], out = document.createElement('pre');
  out.id = 'test-out'; out.style.cssText = 'white-space:pre-wrap;font:12px monospace;background:#fff;border:2px solid #333;padding:8px;margin:8px;direction:ltr;text-align:left';
  function log(s) { lines.push(s); out.textContent = lines.join('\n'); }
  function add(area, item, rule, result, detail) { rows.push({ result: result }); log([result, area, item, rule, detail || ''].join(' | ')); }
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  async function waitFor(fn, ms) { var t = Date.now(); while (Date.now() - t < ms) { try { if (fn()) return true; } catch (e) {} await sleep(80); } return false; }
  function items() { return Array.prototype.slice.call(document.querySelectorAll('#customer-list .customer-item')); }
  function names() { return items().map(function (b) { return b.textContent.replace(/\s+/g, ' ').trim(); }); }
  async function pmgrRun() {
    document.body.appendChild(out);
    var errs0 = window.__testErrors.length;
    log('START prices pmgr');
    await sleep(1500);
    add('before sign-in', 'sign-in box', 'shown', getComputedStyle(document.getElementById('pricesAdminGateOverlay')).display !== 'none' ? 'PASS' : 'FAIL');
    add('before sign-in', 'customers in the page', 'none (no built-in list)', items().length === 0 && ORIGINAL_CUSTOMERS.length === 0 ? 'PASS' : 'FAIL', items().length + ' shown');
    add('before sign-in', 'customer names in the page code', 'none of the old list', !/Do-Deck|ע\.מ\.י\.ת|שגיב DS/.test(document.documentElement.innerHTML) ? 'PASS' : 'FAIL');
    document.getElementById('pricesGateUser').value = 'pm'; document.getElementById('pricesGatePass').value = 'wrong1';
    document.getElementById('pricesAdminGateForm').dispatchEvent(new Event('submit', { cancelable: true })); await sleep(700);
    add('sign-in', 'wrong password', 'refused, box stays', getComputedStyle(document.getElementById('pricesAdminGateOverlay')).display !== 'none' && items().length === 0 ? 'PASS' : 'FAIL');
    document.getElementById('pricesGatePass').value = 'pm12345';
    window.__testCalls.length = 0;
    document.getElementById('pricesAdminGateForm').dispatchEvent(new Event('submit', { cancelable: true }));
    await waitFor(function () { return items().length > 0; }, 6000); await sleep(400);
    add('sign-in', 'price manager signs in', 'box closes, the 4 pergola customers load', getComputedStyle(document.getElementById('pricesAdminGateOverlay')).display === 'none' && items().length === 4 ? 'PASS' : 'FAIL', items().length + ' shown');
    add('sign-in', 'server calls', 'customers from klil_prices_customers, never klil_admin_list_customers', window.__testCalls.indexOf('klil_prices_customers') >= 0 && window.__testCalls.indexOf('klil_admin_list_customers') < 0 ? 'PASS' : 'FAIL', window.__testCalls.join(','));
    add('sign-in', 'prices', 'loaded from the server', window.__testCalls.indexOf('klil_prices_admin_get') >= 0 ? 'PASS' : 'FAIL');
    var b = items().find(function (x) { return /פרגולות חדש לדוגמה/.test(x.textContent); }); if (b) b.click(); await sleep(300);
    window.__plinkPuts.length = 0;
    document.getElementById('btn-edit-mode').click(); await sleep(300);
    var inp = document.querySelector('#price-card input.price-input[data-price-key="A40"]');
    if (inp) { inp.value = '29'; inp.dispatchEvent(new Event('input', { bubbles: true })); }
    document.getElementById('btn-done-editing').click();
    await waitFor(function () { return window.__plinkPuts.length > 0; }, 6000); await sleep(300);
    var e = (window.__plinkPuts[window.__plinkPuts.length - 1] || {}).edits || {};
    add('prices', 'price manager edits A40 to 29', 'saved to the server under id:5001', e['id:5001'] && Number(e['id:5001'].A40) === 29 ? 'PASS' : 'FAIL');
    add('buttons', '+ לקוח חדש', 'not on the page', !/\+ לקוח חדש/.test(document.body.textContent) ? 'PASS' : 'FAIL');
    // the session ran out: the next list load gets "auth" and the sign-in box comes back
    sessionStorage.setItem('klil_auth_admin_token_v1', 'expired');
    state.editMode = false; await loadCustomersFromScore(); await sleep(300);
    add('session', 'session ran out (server says auth)', 'sign-in box comes back', getComputedStyle(document.getElementById('pricesAdminGateOverlay')).display !== 'none' ? 'PASS' : 'FAIL');
    add('build', 'version check', 'page has its build mark', !!document.querySelector('meta[name="klil-prices-build"]') ? 'PASS' : 'FAIL');
    add('errors', 'script errors', 'none', window.__testErrors.length === errs0 ? 'PASS' : 'FAIL', window.__testErrors.slice(errs0, errs0 + 4).join(' || '));
    var p = rows.filter(function (r) { return r.result === 'PASS'; }).length, f = rows.filter(function (r) { return r.result === 'FAIL'; }).length;
    log('SUMMARY pass=' + p + ' fail=' + f); log('DONE');
  }
  async function run() {
    if (/run=pmgr/.test(location.hash)) return pmgrRun();
    document.body.appendChild(out);
    var errs0 = window.__testErrors.length;
    log('START prices plink');
    await waitFor(function () { return names().some(function (n) { return /פרגולות חדש לדוגמה/.test(n); }); }, 8000);
    await sleep(400);
    var ns = names();
    add('list', 'customers on the page', 'only pergola-marked customers from SCore: 4', ns.length === 4 ? 'PASS' : 'FAIL', ns.length + ': ' + ns.map(function (n) { return n.slice(0, 22); }).join(' / '));
    add('list', 'systems-only customer', 'not on the page', !ns.some(function (n) { return /סיסטמות בלבד/.test(n); }) ? 'PASS' : 'FAIL');
    add('list', 'customer marked both', 'on the page', ns.some(function (n) { return /שני התחומים/.test(n); }) ? 'PASS' : 'FAIL');
    add('list', 'the fixed list of 137', 'not shown once SCore answered', !ns.some(function (n) { return /ע\.מ\.י\.ת|שגיב/.test(n); }) ? 'PASS' : 'FAIL');
    add('buttons', '+ לקוח חדש', 'gone', !document.getElementById('btn-open-add-customer') && !document.getElementById('modal-add-customer') && !/\+ לקוח חדש/.test(document.body.textContent) ? 'PASS' : 'FAIL');
    add('buttons', 'מחק לקוח', 'gone', !document.getElementById('btn-delete-custom-customer') ? 'PASS' : 'FAIL');
    var b = items().find(function (x) { return /פרגולות חדש לדוגמה/.test(x.textContent); });
    add('select', 'row key of 5001 in the list', 'id:5001', b && b.dataset.row === 'id:5001' ? 'PASS' : 'FAIL', b && b.dataset.row);
    if (b) b.click(); await sleep(400);
    var card = document.getElementById('price-card') || document.body;
    add('select', 'click 5001', 'its card opens with its own price 26', /פרגולות חדש לדוגמה/.test(document.body.textContent) && state.selectedRow === 'id:5001' && Number(getEffectivePrices(getAllCustomers().find(function (c) { return c.row === 'id:5001'; })).A40) === 26 ? 'PASS' : 'FAIL', String(state.selectedRow));
    add('select', 'its ח"פ', 'shown from SCore', /515000001/.test(card.textContent) || /515000001/.test(document.body.textContent) ? 'PASS' : 'FAIL');
    // edit A40 to 28 and save
    window.__plinkPuts.length = 0;
    document.getElementById('btn-edit-mode').click(); await sleep(300);
    var inp = document.querySelector('#price-card input.price-input[data-price-key="A40"]');
    if (inp) { inp.value = '28'; inp.dispatchEvent(new Event('input', { bubbles: true })); }
    document.getElementById('btn-done-editing').click();
    await waitFor(function () { return window.__plinkPuts.length > 0; }, 6000); await sleep(300);
    var put = window.__plinkPuts[window.__plinkPuts.length - 1] || {};
    var e = put.edits || {};
    add('save', 'edit A40 of 5001 to 28', 'sent to the server under id:5001', e['id:5001'] && Number(e['id:5001'].A40) === 28 ? 'PASS' : 'FAIL', JSON.stringify(e['id:5001'] || null));
    add('save', 'other customers', 'row 37 (same account key as 5001) unchanged', !e['37'] || Number(e['37'].A40) === 25 ? 'PASS' : 'FAIL', JSON.stringify(e['37'] || null));
    var h = put.priceHistory && put.priceHistory['id:5001'];
    add('save', 'price history', 'kept under id:5001, one line for the one price changed', Array.isArray(h) && h.length === 1 ? 'PASS' : 'FAIL', Array.isArray(h) ? h.length + ' lines' : 'none');
    // the same page keeps the selection after the minute reload
    await loadCustomersFromScore(); await sleep(300);
    add('reload', 'list reloads from SCore', 'selection and edit kept', state.selectedRow === 'id:5001' && Number(getEffectivePrices(getAllCustomers().find(function (c) { return c.row === 'id:5001'; })).A40) === 28 ? 'PASS' : 'FAIL');
    add('errors', 'script errors', 'none', window.__testErrors.length === errs0 ? 'PASS' : 'FAIL', window.__testErrors.slice(errs0, errs0 + 4).join(' || '));
    var p = rows.filter(function (r) { return r.result === 'PASS'; }).length, f = rows.filter(function (r) { return r.result === 'FAIL'; }).length;
    log('SUMMARY pass=' + p + ' fail=' + f); log('DONE');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(run, 300); }); else setTimeout(run, 300);
})();
