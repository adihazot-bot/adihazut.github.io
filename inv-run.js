// TEST PAGE ONLY. #run=inv opens "מצב מלאי"; with &check=1 it also checks it and writes PASS/FAIL. s = a search to start with, div/scroll as is
(function () {
  if (!window.__inv) return; var Q = window.__inv, W = window, wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var out = document.createElement('pre'), pass = 0, fail = 0; out.id = 'invOut'; out.style.cssText = 'position:fixed;bottom:0;left:0;z-index:999999;background:#fff;font-size:11px;max-height:45vh;max-width:60vw;overflow:auto;margin:0;border:1px solid #000;direction:ltr;white-space:pre-wrap';
  function ok(w, c, x) { if (c) pass++; else fail++; out.textContent += (c ? 'PASS ' : 'FAIL ') + w + (c ? '' : ' :: ' + String(x == null ? '' : x).slice(0, 400)) + '\n'; }
  function tab() { return document.getElementById('mgrTabInventory'); } function T() { return tab().innerText.replace(/\s+/g, ' '); }
  function rows() { return Array.prototype.slice.call(tab().querySelectorAll('.ist tbody tr')); } function rt(r) { return r.innerText.replace(/\s+/g, ' '); }
  function find(re) { return rows().filter(function (r) { return re.test(rt(r)); })[0]; }
  function cell(r, l) { var c = r && r.querySelector('td[data-l="' + l + '"]'); return c ? c.innerText.trim() : 'NONE'; }
  async function run() {
    for (var i = 0; i < 80 && !(W.KlilAdminNav && document.getElementById('klilAdminNav') && document.querySelector('.item-row')); i++) await wait(250);
    await wait(1200); (Q.n || '').split(';').filter(Boolean).forEach(function (t) { var a = t.split(','); if (document.querySelector('.item-row[data-id="' + a[0] + '"]')) return; var e = document.createElement('div'); e.className = 'item-row'; e.style.display = 'none'; e.dataset.id = a[0]; e.dataset.cat = a[1]; e.dataset.weight = a[2]; e.dataset.desc = a[3]; document.body.appendChild(e); }); W.KlilAdminNav.go('stock'); await wait(2500);
    if (Q.s) { W.KlilInventory.setFilter('q', Q.s); await wait(300); }
    if (!Q.check) { document.title = 'READY rows ' + rows().length + ' errors ' + (W.__testErrors || []).length; return; }
    document.body.appendChild(out); var nm = function (id) { return document.querySelector('.item-row[data-id="' + id + '"]').dataset.cat; }, A = nm(1), B = nm(62), D3 = nm(3);
    var a = rows().filter(function (r) { return rt(r).indexOf(A) >= 0; }), raw = a.filter(function (r) { return cell(r, 'צבע') === 'גולמי'; })[0], white = a.filter(function (r) { return /9016/.test(cell(r, 'צבע')); })[0];
    ok('a row per colour', a.length === 2 && raw && white, a.map(rt).join(' / '));
    ok('free = in stock less reserved, per colour', cell(white, 'במחסן') === '50' && cell(white, 'שמור') === '10' && cell(white, 'פנוי') === '40' && cell(raw, 'פנוי') === '32', rt(white));
    ok('on the way: no draft, customer part included', cell(raw, 'בדרך') === '75', rt(raw));
    ok('mill finish on the way joins the raw row', !!find(/200/) && rows().filter(function (r) { return rt(r).indexOf(D3) >= 0 && cell(r, 'בדרך') === '200' && cell(r, 'צבע') === 'גולמי'; }).length === 1, T());
    ok('at the paint shop', rows().some(function (r) { return cell(r, 'במצבעה') === '3'; }) && !/הצבעי/.test(T()), T());
    ok('colour in words before the code', rows().some(function (r) { return /^9007.*TESTCODE9$/.test(cell(r, 'צבע')); }), T());
    ok('shelf is written', cell(raw, 'מדף') === 'B-6', rt(raw)); ok('three shelves all written', /GL7-6, GL7-7, GL7-8/.test(T()), T());
    ok('no internal number, no pill, no coloured status', !tab().querySelector('.ist .chip,.ist .len,.ist .badge-low'));
    var cs = getComputedStyle(raw.querySelector('td[data-l="אורך"]')); ok('length is plain text on white', cs.backgroundColor === 'rgb(255, 255, 255)' && cs.fontWeight === '400', cs.backgroundColor + cs.fontWeight);
    ok('row is tight', raw.offsetHeight <= 32, raw.offsetHeight);
    W.KlilInventory.setFilter('q', '9016'); await wait(200); ok('colour search: only rows in that colour', rows().length >= 1 && rows().every(function (r) { return /9016/.test(cell(r, 'צבע')); }), rows().map(rt).join(' / '));
    W.KlilInventory.setFilter('q', '9007'); await wait(200); ok('search finds a supplier code by its colour', rows().length === 1, rows().map(rt).join(' / '));
    W.KlilInventory.setFilter('q', ''); await wait(200); var n = rows().length; W.KlilInventory.setFilter('all', true); await wait(500); ok('without stock only when asked', rows().length > n, n + '/' + rows().length); W.KlilInventory.setFilter('all', false); await wait(300);
    var hasMin = !!document.getElementById('invMinEdit'); if (Q.min) ok('the minimum button is there', hasMin); else ok('the minimum is not on the screen at all', !hasMin && !tab().querySelector('.mn') && !/מינימום|חסר להזמנה|מה שחסר/.test(T()));
    ok('bars without a shelf are written', /X1-2 \(10 בלי מדף\)/.test(T()), T());
    if (hasMin) {
    ok('no minimum set: no empty columns and no fields', !/חסר להזמנה/.test(T()) && !tab().querySelector('.mn')); document.getElementById('invMinEdit').click(); await wait(200); var b = document.getElementById('invMinSave'); ok('save is white before a change', b.disabled && b.classList.contains('klil-sr-off'));
    var inp = find(new RegExp(A + '.*גולמי')).querySelector('.mn'); inp.value = '150'; inp.dispatchEvent(new Event('input', { bubbles: true })); ok('save turns blue', !b.disabled && b.classList.contains('klil-sr-on'));
    W.KlilInventory.render(); ok('a redraw keeps what was typed', tab().querySelector('.mn[data-k="' + inp.dataset.k + '"]').value === '150');
    W.__minsChanged = true; document.getElementById('invMinSave').click(); await wait(300); ok('changed by someone else: not saved, still typed', !document.getElementById('invMinSave').disabled); W.__minsChanged = false;
    document.getElementById('invMinSave').click(); await wait(400); raw = find(new RegExp(A + '.*גולמי')); ok('missing = minimum - free - on the way to stock (150-32-70)', cell(raw, 'חסר להזמנה') === '48', rt(raw)); ok('after saving the number is plain text, no field', cell(raw, 'מינימום') === '150' && !tab().querySelector('.mn') && !document.getElementById('invMinSave'));
    W.KlilInventory.setFilter('onlyLow', true); await wait(200); ok('only what is missing', rows().length === 1); W.KlilInventory.setFilter('onlyLow', false); await wait(200);
    }
    find(new RegExp(A + '.*גולמי')).querySelector('td[data-l="בדרך"] a').click(); await wait(500); var ps = document.getElementById('klilProfStat'); ok('press on the way: which PO and when', !!ps && /PO-9001/.test(ps.innerText) && /PO-9002/.test(ps.innerText) && !/PO-9003/.test(ps.innerText) && /10\.0?3\.2027/.test(ps.innerText), ps && ps.innerText.slice(0, 500)); W.KlilPurchase.profileStatusClose(); await wait(200);
    W.KlilInventory.setFilter('q', B); await wait(200); find(/T-1/).querySelector('td[data-l="מדף"] a').click(); await wait(1500);
    ok('press a shelf: opens the place screen', getComputedStyle(tab()).display === 'none' && document.querySelector('#klilAdminNav .kn-item.active').textContent === 'מלאי לפי מיקום');
    var bk = document.getElementById('whFrom'); ok('a way back is written on the shelf screen', bk && /חזור למצב מלאי/.test(bk.innerText)); ok('the profile is marked on the shelf', !!document.querySelector('.kwh tr.at')); if (bk) bk.click(); await wait(1200); var mk = tab().querySelector('tr.mark'); ok('back: same search, the row he left is marked', document.getElementById('invSearch').value === B && mk && /T-1/.test(rt(mk)), T().slice(0, 200));
    W.KlilInventory.setView('log'); await wait(200); ok('the log still draws', /אסמכתא/.test(T())); W.KlilAdminNav.go('count'); await wait(400); ok('count window still opens', !!document.getElementById('klilInvDialog') && /במצבעה/.test(document.getElementById('klilInvDialog').innerText)); W.KlilInventory._close();
    W.__noMins = true; W.KlilAdminNav.go('stock'); await W.KlilInventory.refresh(); await wait(900); ok('no server part: the minimum columns are not shown', !tab().querySelector('.mn') && !document.getElementById('invMinSave') && rows().length > 0);
    ok('no script errors', !(W.__testErrors || []).length, (W.__testErrors || []).join(' | ')); ok('no emoji', !/\p{Extended_Pictographic}/u.test(T()), T());
    out.textContent += 'SUMMARY pass ' + pass + ' fail ' + fail + '\n'; document.title = 'DONE ' + pass + '/' + fail;
  }
  // ---- fit=1: called by fit.html at each window size ----
  function shut() { ['klilInvDialog', 'klilProfStat', 'klilCfPop'].forEach(function (i) { var e = document.getElementById(i); if (e) { if (i === 'klilInvDialog') W.KlilInventory._close(); else if (i === 'klilProfStat') W.KlilPurchase.profileStatusClose(); else W.KlilColFilter.close(); } }); var p = document.getElementById('klilPurDlg'); if (p) { var c = W.confirm; W.confirm = function () { return true; }; W.KlilPurchase.close(); W.confirm = c; } }
  W.__fitOpen = async function (k) {
    shut(); var a = k.split('>'); W.KlilAdminNav.go(a[0]); await wait(500);
    if (a[1] === 'status') { W.KlilPurchase.profileStatus(1); await wait(400); } if (a[1] === 'po') { W.KlilPurchase.editPo('PO-9110-ARZ'); await wait(900); }
    if (/^cf/.test(a[1] || '')) { var b = document.querySelector('.cf-btn[data-cf="incoming|' + a[1].slice(2) + '"]'); if (b) { b.scrollIntoView({ block: 'nearest' }); b.click(); await wait(250); } }
  };
  function scr() { return document.getElementById(document.getElementById('mgrTabInventory').offsetParent ? 'mgrTabInventory' : 'mgrTabPurchase'); }
  W.__fitDown = function (n) { var e = scr(); while (e && e.scrollHeight <= e.clientHeight + 1) e = e.parentElement; if (e) e.scrollTop = n; };
  function name(e) { return (e.tagName + ' ' + (e.innerText || e.value || e.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 26)).trim(); }
  function look(box, area, bad) {
    var L = Math.max(0, area.left), R = Math.min(innerWidth, area.right), cut = [];
    box.querySelectorAll('td,th,button,input,select,a,h3,h4,label,span,.muted').forEach(function (e) { if (!e.offsetWidth || getComputedStyle(e).visibility === 'hidden') return; var r = e.getBoundingClientRect(); if (r.left < L - 1 || r.right > R + 1) cut.push(name(e)); });
    if (cut.length) bad.push('cut ' + cut.length + ': ' + cut.slice(0, 3).join(', '));
    [box].concat(Array.prototype.slice.call(box.querySelectorAll('*'))).forEach(function (e) { if (e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)) bad.push('sideways ' + (e.id || e.className || e.tagName) + ' ' + e.scrollWidth + '>' + e.clientWidth); });
    // text wider than its own cell runs over the next one
    var over = []; box.querySelectorAll('td,th').forEach(function (e) { if (e.offsetWidth && e.scrollWidth > e.clientWidth + 1) over.push(name(e) + ' ' + e.scrollWidth + '>' + e.clientWidth); }); if (over.length) bad.push('runs over its column ' + over.length + ': ' + over.slice(0, 3).join(', '));
  }
  function reach(box, bad) { box.querySelectorAll('button,input,select').forEach(function (e) { if (!e.offsetWidth || e.disabled) return; e.scrollIntoView({ block: 'center', inline: 'nearest' }); var r = e.getBoundingClientRect(), p = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!p || !(e === p || e.contains(p) || p.contains(e))) bad.push('not reachable: ' + name(e)); }); }
  W.__fit = async function () {
    var out = [], K = ['stock', 'reserved', 'incoming', 'log', 'count', 'stock>status', 'incoming>cfprof', 'incoming>cfdest', 'incoming>po'];
    for (var i = 0; i < K.length; i++) {
      var k = K[i], bad = []; await W.__fitOpen(k);
      var d = k === 'count' ? document.querySelector('#klilInvDialog .dlg') : />status/.test(k) ? document.querySelector('#klilProfStat .box') : />cf/.test(k) ? document.getElementById('klilCfPop') : />po/.test(k) ? document.querySelector('#klilPurDlg .box') : null;
      if (k === 'count' || k.indexOf('>') > 0) { if (!d) { bad.push('did not open'); } else { var r = d.getBoundingClientRect(); if (r.left < -1 || r.right > innerWidth + 1) bad.push('window wider than the screen'); if (!/>status/.test(k) && (r.top < -1 || r.bottom > innerHeight + 1)) bad.push('window higher than the screen ' + Math.round(r.top) + '..' + Math.round(r.bottom) + '/' + innerHeight); look(d, r, bad); reach(d, bad); } }
      else {
        var t = scr(), v = t.getBoundingClientRect(), th; W.__fitDown(0); look(t, v, bad); reach(t.querySelector('.klil-stk-own,.inv-filters') || t, bad); W.__fitDown(500); await wait(150);
        th = innerWidth > 760 && t.querySelector('table thead th'); if (th) { var h = th.getBoundingClientRect(); if (h.top < v.top - 1 || h.top > v.bottom) bad.push('table header not staying up (' + Math.round(h.top) + ')'); }
        W.__fitDown(99999); await wait(150); var last = t.querySelectorAll('tbody tr'); last = last[last.length - 1]; if (last) { var b = last.getBoundingClientRect().bottom, lim = Math.min(innerHeight, document.querySelector('.mgr-modal-footer').getBoundingClientRect().top || innerHeight); if (b > lim + 1) bad.push('last row hidden under the bottom bar'); } W.__fitDown(0);
      }
      out.push({ k: k, bad: bad });
    }
    shut(); return out;
  };
  if (document.readyState === 'complete') run(); else window.addEventListener('load', run);
})();
