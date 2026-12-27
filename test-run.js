// TEST PAGE ONLY. Runs Yoram's click paths in this real browser and writes what happened into the page.
(function () {
  var out = [], d = document;
  function vis(id) { var e = d.getElementById(id); return !!(e && e.style.display && e.style.display !== 'none'); }
  function g(s) { try { return eval(s); } catch (e) { return 'ERR ' + e.message; } }
  function where() { return 'tab=' + (window.KlilAdminBack ? JSON.stringify(window.KlilAdminBack._stack()) : '?') + ' admin=' + vis('profileManagerOverlay') + ' orders=' + (d.getElementById('mgrTabOrders') || {style:{}}).style.display + ' drill=' + g('supplierSelectedCustomer') + ' form=' + vis('excelModalOverlay') + ' welcomeVisible=' + (getComputedStyle(d.getElementById('welcome-screen')).visibility) + ' pops=' + (window.__testLog || []).length; }
  function say(s) { out.push(s); var p = d.getElementById('testOut'); if (p) p.textContent = out.join('\n'); }
  function click(el, what) { if (!el) { say('  MISSING ' + what); return; } var r = el.getBoundingClientRect(); var top = d.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); say('  click ' + what + (top === el || el.contains(top) ? '' : ' (covered by ' + (top ? top.tagName + '#' + top.id + '.' + top.className : 'nothing') + ')')); el.click(); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function row(name) { return Array.prototype.find.call(d.querySelectorAll('#adminOrdersListContainer .supplier-group-row'), function (r) { return r.textContent.indexOf(name) >= 0; }); }
  function btn(root, rx) { return root && Array.prototype.find.call(root.querySelectorAll('button'), function (b) { return rx.test(b.textContent); }); }
  async function run() {
    var p = d.createElement('pre'); p.id = 'testOut'; p.setAttribute('role', 'log'); p.style.cssText = 'position:fixed;bottom:0;left:0;z-index:2147483647;background:#fff;color:#000;font:11px monospace;max-height:40vh;overflow:auto;margin:0;padding:4px;border:1px solid #000;white-space:pre-wrap;max-width:60vw;pointer-events:none';
    d.body.appendChild(p);
    await sleep(6000);
    ['switchMgrTab', 'closeProfileManager', 'openProfileManager', 'clearSupplierDrilldown'].forEach(function (n) {
      var f = window[n]; if (typeof f !== 'function') return;
      window[n] = function () { var st = (new Error().stack || '').split('\n').slice(2, 5).map(function (l) { return l.trim().replace(/https:\/\/raw\.githack\.com\/[^ )]*\//, '').slice(0, 60); }).join(' < '); window.__testLog.push(n + '(' + [].slice.call(arguments).join(',') + ') from ' + st); return f.apply(this, arguments); };
    });
    window.__testLog.length = 0;
    say('0 loaded: ' + where());
    say('stubbed calls: ' + (window.__testCalls || []).join(','));
    say('real network to supabase: ' + performance.getEntriesByType('resource').filter(function (e) { return /supabase/.test(e.name); }).map(function (e) { return e.name.replace(/^https?:\/\/[^/]+/, '').slice(0, 50); }).join(','));
    say('orders in page: ' + (typeof ordersRepository !== 'undefined' ? ordersRepository.map(function (o) { return o.orderNumber + ' ' + o.businessName; }).join(' / ') : '?'));
    window.KlilAdminNav.go('orders'); await sleep(500); say('1 menu הזמנות: ' + where());
    var r0 = d.querySelector('#adminOrdersListContainer .supplier-group-row'); click(r0 && r0.querySelector('.kord-go'), 'כנס להזמנות of the first customer'); await sleep(600); say('2 ' + where());
    var card = d.querySelector('#adminOrdersListContainer .supplier-order-card');
    click(btn(card, /צפה בטופס/), 'צפה בטופס הזמנה'); await sleep(800); say('3 ' + where());
    click(d.querySelector('#excelModalOverlay .excel-modal-close'), 'X of the form'); await sleep(1200); say('4 after X: ' + where());
    card = d.querySelector('#adminOrdersListContainer .supplier-order-card');
    click(btn(card, /ערוך הזמנה/), 'ערוך הזמנה'); await sleep(800); say('5 editor=' + vis('supplierOrderEditorOverlay') + ' ' + where());
    // his state: menu הזמנות again after a remembered customer window, then the same path
    window.KlilAdminNav.go('profiles'); await sleep(600); say('6 catalog: ' + where());
    window.KlilAdminNav.go('orders'); await sleep(600); say('7 menu הזמנות again: ' + where());
    card = d.querySelector('#adminOrdersListContainer .supplier-order-card');
    if (!card) { var r1 = d.querySelector('#adminOrdersListContainer .supplier-group-row'); click(r1 && r1.querySelector('.kord-go'), 'כנס להזמנות'); await sleep(600); card = d.querySelector('#adminOrdersListContainer .supplier-order-card'); }
    click(btn(card, /צפה בטופס/), 'צפה בטופס הזמנה'); await sleep(800); say('8 ' + where());
    click(d.querySelector('#excelModalOverlay .excel-modal-close'), 'X of the form'); await sleep(1200); say('9 after X: ' + where());
    history.back(); await sleep(800); say('10 browser Back: ' + where());
    say('log: ' + (window.__testLog || []).join(' | '));
    say('DONE');
  }
  if (/run=1/.test(location.hash)) { if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', run); else run(); }
})();
