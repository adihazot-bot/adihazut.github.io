// TEST PAGE ONLY. #run=wh&fresh : walks through the warehouse screens like a person: types, presses, checks what is written on the screen.
(function () {
  if (!/run=wh\b/.test(location.hash)) return;
  var out = document.createElement('pre'); out.id = 'whOut'; out.style.cssText = 'position:fixed;bottom:0;left:0;z-index:999999;background:#fff;font-size:11px;max-height:30vh;max-width:50vw;overflow:auto;direction:rtl;margin:0;border:1px solid #000;pointer-events:none';
  var pass = 0, fail = 0, W = window, wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function log(t) { out.textContent += t + '\n'; } function ok(w, c, x) { if (c) pass++; else fail++; log((c ? 'PASS ' : 'FAIL ') + w + (c ? '' : ' :: ' + String(x == null ? '' : x).slice(0, 300))); }
  function $(s) { return document.querySelector(s); } function tab() { return $('#mgrTabWarehouse'); } function T() { return (tab().innerText || '').replace(/\s+/g, ' '); }
  function btn(root, t, i) { return Array.prototype.filter.call(root.querySelectorAll('button,a[role=button]'), function (b) { return b.textContent.trim() === t; })[i || 0]; }
  async function press(root, t, i) { var b = btn(root, t, i); if (!b) { ok('button "' + t + '" exists', false, root.innerText); return; } b.click(); await wait(250); }
  async function type(id, v) { var e = $('#' + id); e.value = v; e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); await wait(60); }
  function dlg() { return $('#klilWhDlg'); } function on() { var b = $('#whSave'); return !!b && !b.disabled && b.classList.contains('klil-sr-on'); }
  function row(t) { return Array.prototype.filter.call(tab().querySelectorAll('tbody tr'), function (r) { return r.innerText.replace(/\s+/g, ' ').indexOf(t) >= 0; })[0]; }
  function optOf(sel, t) { return Array.prototype.filter.call($(sel).options, function (o) { return o.textContent.trim() === t; })[0].value; }
  async function run() {
    document.body.appendChild(out);
    var go = W.KlilAdminNav.go;
    if (sessionStorage.getItem('wh_phase') === 'reload') { sessionStorage.removeItem('wh_phase'); await wait(1500);
      ok('F5 stays on the same shelf', /מחסן ראשי · קנטיליבר 2 · מדף 1/.test(T()), T()); history.back(); await wait(500); ok('Back after F5: one step, to the list', /לפי מדף/.test(T()) && !/שים כאן סחורה/.test(T()), T()); return done(); }
    // 1. empty system
    go('wh-stock'); await wait(700);
    ok('menu: first in the group is the real-place screen', $('#klilAdminNav .kn-item.active').textContent === 'מלאי לפי מיקום');
    ok('before a warehouse is defined: everything is "ללא מיקום", link to build', /ללא מיקום/.test(T()) && /לבניית המחסן/.test(T()) && !btn(tab(), 'שים במקום'), T().slice(0, 300));
    ok('the old screen is still there as "מצב מלאי"', Array.prototype.some.call(document.querySelectorAll('#klilAdminNav .kn-item'), function (b) { return b.textContent === 'מצב מלאי'; }));
    // 2. build
    go('wh-build'); await wait(400); ok('builder: empty message', /עוד לא הוגדר מחסן/.test(T()));
    await press(tab(), 'הוסף מחסן'); ok('save is locked before a change', !on()); await type('whName', 'ראשי'); ok('save turns blue after a change', on());
    await press(dlg(), 'שמור'); ok('warehouse added, window closed', !dlg() && !!row('מחסן ראשי'), T());
    await press(row('מחסן ראשי'), 'פתח'); await press(tab(), 'יצירה מהירה'); ok('quick: locked until a number', !on());
    await type('whN1', 3); await type('whN2', 4); await type('whL', 800); await type('whD', 80); await type('whH', 100); await type('whKg', 1000);
    ok('quick: says what will be created', /קנטיליבר: 3, מדף: 12\. מ-קנטיליבר 1, מדף 1 עד קנטיליבר 3, מדף 4/.test($('#whPrev').textContent), $('#whPrev').textContent);
    await press(dlg(), 'צור'); ok('3 cantilevers x 4 shelves', /קנטיליבר: 3, מדף: 12\. ביחד עד 12 טון/.test(T()), T());
    await press(tab(), 'יצירה מהירה'); await type('whN1', 1); ok('a taken name is refused in words, at once', !on() && /כבר יש כאן קנטיליבר 1/.test($('#whMsg').textContent), $('#whMsg').textContent);
    W.__confirmAnswer = false; await press(dlg(), '✕'); ok('X with typed text asks first', !!dlg()); W.__confirmAnswer = true; await press(dlg(), '✕'); ok('X closes after yes', !dlg());
    await press(tab(), 'הוסף מקום'); await type('whKind', 'גלריה'); await type('whName', 'עליונה'); $('#whNo').click(); await type('whNote', 'העומס עוד לא נבדק'); await press(dlg(), 'שמור');
    await press(row('גלריה עליונה'), 'פתח'); await press(tab(), 'יצירה מהירה'); await type('whN1', 2); await type('whF1', 'A'); await type('whN2', 2); await type('whF2', '01'); await type('whL', 700); await type('whD', 80); await type('whH', 100); await type('whKg', 1000); await press(dlg(), 'צור');
    ok('letters and 01 names', !!row('קנטיליבר A') && !!row('קנטיליבר B'), T()); await press(row('קנטיליבר B'), 'פתח'); ok('drill two levels', !!row('מדף 02') && /גלריה עליונה/.test(T()), T());
    history.back(); await wait(450); ok('Back: one level up', !!row('קנטיליבר B') && !row('מדף 02'), T()); history.back(); await wait(450); ok('Back: again one level', !!row('קנטיליבר 3') && !!row('גלריה עליונה'), T());
    var codeOf = function (n) { return (W.KlilWarehouse._state.places.filter(function (p) { return p.name === n; })[0] || {}).code; }, code = codeOf('3'); await press(row('קנטיליבר 3'), 'ערוך'); ok('a place with shelves: name only, no sizes', !$('#whLift').offsetParent && !$('#whKg').offsetParent);
    await type('whName', '3B'); await press(dlg(), 'שמור'); ok('renamed, same permanent code', !!code && codeOf('3B') === code, code + '/' + codeOf('3B'));
    await press(row('קנטיליבר 3B'), 'פתח'); await press(tab(), 'מידות לכל 4 מדפים'); ok('sizes: shows the common values', $('#whKg').value === '1000' && !on()); await type('whKg', 800); await press(dlg(), 'שמור'); ok('all 4 shelves updated', (T().match(/800/g) || []).length === 4, T());
    ok('only the changed size was sent', JSON.stringify(W.__whCalls[W.__whCalls.length - 1][1].p) === '{"maxKg":"800"}', JSON.stringify(W.__whCalls[W.__whCalls.length - 1]));
    // 3. put in place
    go('wh-stock'); await wait(400); ok('columns come from the definition', /גלריה/.test(tab().querySelector('thead').textContent) && /מחסן/.test(tab().querySelector('thead').textContent) && /קנטיליבר/.test(tab().querySelector('thead').textContent) && /מדף/.test(tab().querySelector('thead').textContent), tab().querySelector('thead').textContent);
    var b0 = W.KlilWarehouse._index().bucket, k0 = Object.keys(b0).filter(function (k) { return b0[k].len === 7 && b0[k].total > 0; })[0], B = b0[k0], total0 = T().match(/([\d,]+) מוטות במחסן/)[1];
    var pr = document.querySelector('.item-row[data-id="' + B.pid + '"]'), name = W.getProfileBarcodeCode ? W.getProfileBarcodeCode(B.pid, pr.dataset.cat) : pr.dataset.cat;
    await type('whPq', name); ok('search by code', tab().querySelectorAll('#whBody tr').length > 0 && tab().querySelectorAll('#whBody tr').length < 10, tab().querySelectorAll('#whBody tr').length);
    var r7 = Array.prototype.filter.call(tab().querySelectorAll('#whBody tr'), function (r) { return /7 מ/.test(r.innerText) && btn(r, 'שים במקום'); })[0]; btn(r7, 'שים במקום').click(); await wait(200);
    ok('move: locked until a shelf is picked', !on()); await type('whLv0', optOf('#whLv0', 'מחסן ראשי')); await type('whLv1', optOf('#whLv1', 'קנטיליבר 2')); await type('whLv2', optOf('#whLv2', 'מדף 3')); ok('no side is asked: a shelf is one place', !btn(dlg(), 'צד ב'));
    ok('blue, and says what will be there', on() && /אחרי זה יהיו שם/.test(dlg().innerText)); await type('whQty', B.total + 1); ok('more than there is: locked, in words', !on() && /יש שם רק/.test(dlg().innerText)); await type('whQty', 10); await press(dlg(), 'שמור');
    ok('split: 10 on the shelf, the rest with no place', !dlg() && Array.prototype.some.call(tab().querySelectorAll('#whBody tr'), function (r) { return /2/.test(r.innerText) && btn(r, 'העבר'); }), T());
    await type('whPq', ''); ok('total in the warehouse unchanged', T().match(/([\d,]+) מוטות במחסן/)[1] === total0, T().slice(0, 120));
    // 4. shelf
    await press(tab(), 'לפי מדף'); ok('counts of places', /16 מדפים, 1 עם סחורה, 15 ריקים/.test(T()), T().slice(0, 200));
    await type('whQ', 'קנטיליבר 2 מדף 3'); ok('search "קנטיליבר 2 מדף 3" finds one', tab().querySelectorAll('#whBody tr').length === 1, tab().querySelectorAll('#whBody tr').length); await type('whQ', 'קנטיליבר 1'); ok('"קנטיליבר 1" finds its 4 shelves only', tab().querySelectorAll('#whBody tr').length === 4, tab().querySelectorAll('#whBody tr').length); await type('whQ', '');
    $('#whEm').click(); await wait(100); ok('empty shelves: 11, the unchecked gallery is not offered, with the reason', tab().querySelectorAll('#whBody tr').length === 11 && /4 מקומות ריקים לא מוצעים: גלריה עליונה \(העומס עוד לא נבדק\)/.test(T()), T().slice(0, 400)); $('#whEm').click(); await wait(100);
    await press(row('10 מוטות'), 'פתח'); ok('shelf: weight left', /מתוך 1,000 ק״ג, נשארו/.test(T()), T()); ok('shelf: a channel is not guessed, asks', /צריך תכנון חבילה/.test(T()), T()); ok('shelf: sticker button', !!btn(tab(), 'הדפס מדבקה')); await press(tab(), name);
    // 5. packing plan. This profile is a channel: SCore does not guess, it asks for height and width once
    var out5 = function () { return ($('#whCout') || {}).innerText || ''; }, st5 = function () { return ($('#whPst') || {}).innerText || ''; };
    ok('packing plan opens on that profile, and says where it is', T().indexOf(name) > 0 && /איפה הוא נמצא/.test(T()) && /ראשי/.test(T()), T().slice(0, 300)); ok('plan: barcode drawn', !!tab().querySelector('svg path')); ok('plan: channel asks to measure', /לא יודע לבד/.test(st5()), st5()); ok('plan: no rows field when not sure', !$('#whCr')); ok('plan save locked at first', $('#whCsave').disabled);
    ok('lengths are a choice of 5 6 7 8, those in stock are ticked', Array.prototype.map.call(document.querySelectorAll('#whLens input'), function (e) { return e.value + (e.checked ? '+' : ''); }).join() === '5,6+,7+,8');
    await type('whCb', 8); ok('8 of a channel: asks to measure once', /מדוד פעם אחת/.test(st5()), st5()); await type('whCw', 20); await type('whCh', 20); var sel = $('#whCs'); await type('whCs', Array.prototype.filter.call(sel.options, function (o) { return /מוט עד 8 מטר.*1,000/.test(o.textContent); })[0].value);
    var F5 = function (len) { return W.KlilWarehouse._fit({ lengthCm: 800, depthCm: 80, heightCm: 100, liftCm: 20, maxKg: 1000, barsInLength: 1 }, len, { w: 20, h: 20, bars: 8 }, 0); }, line5 = function (len) { return (Array.prototype.filter.call($('#whCout').querySelectorAll('tbody tr'), function (t) { return t.cells[0].innerText.trim() === len + ' מ׳'; })[0] || {}).innerText || ''; };
    ok('6 m: 16 by volume (4 deep, 4 high)', F5(6).space === 16 && /חבילות/.test(line5(6)), F5(6).space + ' ' + line5(6)); ok('7 m: the same 16', F5(7).space === 16 && /חבילות/.test(line5(7)), F5(7).space + ' ' + line5(7));
    document.querySelectorAll('#whLens input')[3].click(); await wait(60); ok('8 m fits', /חבילות/.test(line5(8)), out5()); document.querySelectorAll('#whLens input')[0].click(); await wait(60); ok('5 m fits', /חבילות/.test(line5(5)), out5());
    ok('save is blue', !$('#whCsave').disabled); $('#whCsave').click(); await wait(250); ok('after saving: locked, confirmed with a name', $('#whCsave').disabled && $('#whCsave').classList.contains('klil-sr-off') && /מאושר על ידי/.test(st5()), st5());
    await type('whCb', 6); ok('another count is asked separately', !/מאושר/.test(st5()), st5()); await type('whCb', 8); ok('8 again: remembered, not asked', /מאושר/.test(st5()) && $('#whCsave').disabled, st5());
    history.back(); await wait(450); ok('Back from the plan: the shelf, now with room left', /נפח: נשארו כ-\d+%/.test(T()), T().slice(0, 400));
    // 5b. a rectangle is worked out alone: 8 = 2 rows of 4, shown as a suggestion until confirmed
    go('wh-stock'); await wait(300); await press(tab(), 'תכנון חבילה');
    ok('list of plans: counts of confirmed / worked out / waiting', /מאושרים: 1\. מחושבים לבד: \d+\. מחכים לתשובה: \d+/.test(T()), T().slice(0, 300)); await type('whPf', 'ask'); ok('only those waiting for an answer', !/הצעה, מחושב לבד/.test($('#whBody').innerText) && /מחכה לתשובה/.test($('#whBody').innerText)); await type('whPf', 'all'); await type('whRq', '40X20X0.9');
    await press(tab(), 'פתח'); await type('whCb', 8); ok('8 of 40x20: 2 rows of 4, a suggestion', /הצעה, עוד לא אושרה: 2 שורות של 4, 9 על 9 ס״מ/.test(st5()), st5()); ok('fields filled: 2, 4, 9, 9', [$('#whCr').value, $('#whCp').value, $('#whCw').value, $('#whCh').value].join() === '2,4,9,9'); await press(tab(), 'הפוך צד'); ok('other side: 17 by 5', $('#whCw').value === '17' && $('#whCh').value === '5', $('#whCw').value + ',' + $('#whCh').value);
    await type('whCb', 7); ok('7: no guess', /מדוד פעם אחת/.test(st5()), st5()); await type('whCb', 8); await type('whCr', 3); ok('3 rows of 4 for 8: a note, not a block', /שים לב/.test(st5()) && !$('#whCsave').disabled, st5()); await type('whCw', 12); ok('typed width counts as measured, can go back', !!btn(tab(), 'חזור לחישוב') && $('#whCauto').style.display !== 'none'); await press(tab(), 'חזור לחישוב'); ok('back to worked out', $('#whCw').value !== '12');
    document.querySelectorAll('#whLens input').forEach(function (e) { if (e.checked) e.click(); }); await wait(60); ok('no length: cannot save', $('#whCsave').disabled && /לפחות אורך אחד/.test(st5()), st5());
    ok('nothing wider than the screen (plan)', tab().scrollWidth <= tab().clientWidth + 1, tab().scrollWidth + ' > ' + tab().clientWidth);
    history.back(); await wait(450); ok('Back from a plan: the list of plans', !!$('#whRq'), T().slice(0, 200)); go('wh-stock'); await wait(300); await type('whPq', name); ok('barcode column', /ברקוד/.test(tab().querySelector('thead').textContent) && !!tab().querySelector('tbody svg')); ok('packing plan button in the list', !!btn(tab(), 'תכנון חבילה')); await type('whPq', ''); await press(tab(), 'לפי מדף'); await press(row('10 מוטות'), 'פתח');
    // 6. move, take off, delete
    await press(tab(), 'שים כאן סחורה'); var o6 = Array.prototype.filter.call($('#whWhat').options, function (o) { return o.value && / 6 מ/.test(o.textContent); })[0]; await type('whWhat', o6.value); ok('put from the shelf: quantity filled in', Number($('#whQty').value) > 0 && on()); await type('whQty', 5); await press(dlg(), 'שמור'); ok('6 m and 7 m on the same shelf', tab().querySelectorAll('tbody tr').length === 2, T());
    var rB = row('7 מ'); await press(rB, 'העבר'); await type('whLv0', 'off'); await type('whQty', 4); ok('take off the shelf is possible', on()); await press(dlg(), 'שמור'); ok('6 left on the shelf', /ב\s*6\s/.test(row('7 מ').innerText.replace(/\s+/g, ' ')) || row('7 מ').querySelector('[data-l="מוטות"]').textContent.trim() === '6', row('7 מ').innerText);
    history.back(); await wait(400); go('wh-build'); await wait(300); await press(row('מחסן ראשי'), 'פתח'); ok('a cantilever with stock has no delete button', !btn(row('קנטיליבר 2'), 'מחק')); await press(row('קנטיליבר 1'), 'מחק'); ok('delete asks again and names it', /קנטיליבר 1, יחד עם 4 המקומות שבתוכו/.test(($('#klilDelConfirm') || {}).innerText || ''), ($('#klilDelConfirm') || {}).innerText); await press($('#klilDelConfirm'), 'ביטול'); ok('cancel keeps it', !!row('קנטיליבר 1')); await press(row('קנטיליבר 1'), 'מחק'); await press($('#klilDelConfirm'), 'כן, למחוק'); await wait(200); ok('deleted after yes', !row('קנטיליבר 1'), T());
    // 6b. a bar of 7.4 m takes the space of 8 m, and stays written as 7.4
    go('wh-stock'); await wait(400); await type('whPq', ''); var X4 = W.KlilWarehouse._index(), b4 = Object.keys(X4.bucket).map(function (k) { return X4.bucket[k]; }).filter(function (b) { return b.len === 7.4; })[0]; W.KlilWarehouse.prod(b4.pid); await wait(300);
    ok('7.4 m in stock: 8 is ticked in the plan', document.querySelectorAll('#whLens input')[3].checked, T().slice(0, 300)); await press(Array.prototype.filter.call(tab().querySelectorAll('tbody tr'), function (r) { return /7\.4/.test(r.innerText); })[0], 'שים במקום');
    await type('whLv0', optOf('#whLv0', 'מחסן ראשי')); await type('whLv1', optOf('#whLv1', 'קנטיליבר 2')); await type('whLv2', optOf('#whLv2', 'מדף 3')); ok('7.4 on an 8 m shelf: counts as 8, no warning', /תופס מקום של 8 מטר/.test(dlg().innerText) && !/המוט ארוך מדי/.test(dlg().innerText) && on(), dlg().innerText);
    await type('whLv1', optOf('#whLv1', 'גלריה עליונה')); await type('whLv2', optOf('#whLv2', 'קנטיליבר A')); await type('whLv3', optOf('#whLv3', 'מדף 01')); ok('on a 7 m shelf: said in words, not blocked', /המוט ארוך מדי. שם נכנס מוט עד 7 מטר/.test(dlg().innerText) && on(), dlg().innerText); await type('whLv1', optOf('#whLv1', 'קנטיליבר 2'));
    await type('whLv2', optOf('#whLv2', 'מדף 1')); ok('alone on a shelf: no warning', /תופס מקום של 8 מטר/.test(dlg().innerText) && !/המוט ארוך/.test(dlg().innerText) && on(), dlg().innerText); await press(dlg(), 'שמור'); var c4 = W.__whCalls[W.__whCalls.length - 1]; ok('saved as 7.4', c4[0] === 'klil_wh_move' && c4[1].p.lengthM === 7.4 && !dlg(), JSON.stringify(c4)); 
    // 7. shipped with no place recorded
    W.__whShip(B.pid, 7, B.total - 2); go('wh-stock'); await wait(400); await type('whPq', name); ok('left without a place: said in words, no button to place', /במקומות רשומים 4 יותר ממה שיש במלאי/.test(T()), T().slice(0, 600)); await type('whPq', '');
    ok('minus stock: said in words', /יתרה שלילית במלאי/.test(T()));
    // stickers: the print window is caught, nothing is printed
    var cap = catchPrint(), K2 = W.KlilWarehouse, X2 = K2._index(), cant = K2._state.places.filter(function (p) { return p.name === '2' && p.kind === 'קנטיליבר'; })[0]; K2.placeSticker(cant.id);
    ok('stickers of a cantilever: one page for each shelf, short name, permanent code', (cap.html.match(/class="s"/g) || []).length === 4 && />[^<>]+-\d+</.test(cap.html) && /M0000\d\d/.test(cap.html) && (cap.html.match(/<path/g) || []).length === 4, cap.html.slice(-600)); K2.sticker(B.pid); ok('sticker of a profile: its code and barcode', cap.html.indexOf('>' + name + '<') > 0 && /<path/.test(cap.html) && !/undefined|QR/.test(cap.html)); cap.stop();
    // general
    ok('no emoji, no undefined / NaN', !/undefined|NaN|null|\p{Extended_Pictographic}/u.test(T().replace(/[®©™]/g, '')), T().match(/.{0,20}(undefined|NaN|null|\p{Extended_Pictographic}).{0,20}/u)); ok('no script errors', !W.__testErrors.length, W.__testErrors.join(' | ')); ok('no window missing from the Back list', !W.KlilNav._state().unknown.length, W.KlilNav._state().unknown.join());
    ok('nothing wider than the screen', tab().scrollWidth <= tab().clientWidth + 1, tab().scrollWidth + ' > ' + tab().clientWidth);
    await press(tab(), 'לפי מדף'); ok('nothing wider than the screen (shelves)', tab().scrollWidth <= tab().clientWidth + 1, tab().scrollWidth + ' > ' + tab().clientWidth);
    go('stock'); await wait(500); ok('the old stock screen opens as before', getComputedStyle($('#mgrTabInventory')).display !== 'none' && getComputedStyle(tab()).display === 'none'); go('wh-stock'); await wait(300);
    sessionStorage.setItem('wh_calls', JSON.stringify(W.__whCalls)); await press(tab(), 'לפי מדף'); await press(Array.prototype.filter.call(tab().querySelectorAll('tbody tr'), function (r) { return /מוטות/.test(r.innerText); })[0], 'פתח');
    sessionStorage.setItem('wh_phase', 'reload'); sessionStorage.setItem('navtest_phase', 'refresh-run'); sessionStorage.setItem('wh_log', out.textContent + '\u0001' + pass + '\u0001' + fail); location.reload();
  }
  function catchPrint() { var o = W.open, c = { html: '', stop: function () { W.open = o; } }; W.open = function () { return { document: { write: function (h) { c.html = h; }, close: function () {} }, focus: function () {}, print: function () {} }; }; return c; }
  // #run=wh&demo=20,24,1300,80,100,1500,2;8,8,700,80,100,1500,1 : fills a warehouse of that shape for pictures. The numbers stay in this browser
  async function demo(list) {
    var W2 = W.KlilWarehouse, q = async function (n, a) { return W.__wh(n, a); };
    var g = list.split(';').map(function (x) { return x.split(',').map(Number); }), par = [];
    var a = await q('klil_wh_place_save', { p: { kind: 'מחסן', name: 'ראשי' } }); par.push(a.place.id);
    if (g[1]) { a = await q('klil_wh_place_save', { p: { kind: 'גלריה', name: 'גלריה', parentId: par[0], noAdvice: true, note: 'העומס על רצפת הגלריה עוד לא נבדק' } }); par.push(a.place.id); }
    var N = function (n) { return Array.from({ length: n }, function (_, i) { return String(i + 1); }); }, first = [];
    for (var i = 0; i < g.length; i++) { var z = g[i]; await q('klil_wh_build', { p: { parentId: par[i], levels: [{ kind: 'קנטיליבר', names: N(z[0]) }, { kind: 'מדף', names: N(z[1]) }], leaf: { lengthCm: z[2], depthCm: z[3], heightCm: z[4], liftCm: 20, maxKg: z[5], barsInLength: z[6] } } }); }
    var d = await q('klil_wh_get', {}), sh = d.places.filter(function (p) { return p.kind === 'מדף'; }), put = d.stock.filter(function (s) { return s.qty > 20; }).slice(0, 60);
    for (i = 0; i < put.length; i++) { var s = put[i], t = sh[Math.floor(i / 2) * 3]; if (!d.bundles[s.profileId]) await q('klil_wh_bundle_save', { p_profile: s.profileId, p: { w: 18, h: 16, bars: 8 } });
      await q('klil_wh_move', { p: { profileId: s.profileId, lengthM: s.lengthM, state: s.state, color: s.color, qty: i % 4 === 1 ? Math.floor(s.qty / 2) : s.qty, toPlace: t.id, toSide: (i % 2) + 1 } }); }
    W.KlilAdminNav.go('wh-build'); await wait(400); document.title = 'DEMO READY';
    window.addEventListener('hashchange', view);
  }
  // &view=quick | profile | place | shelf | empty | calc : the same page, no reload, for a picture of one screen
  // sending to paint / to a customer takes the goods off the shelf. linkspaint / linksship / linksshop : stop with that window open, for a picture
  async function links(v) {
    if (!out.parentNode) document.body.appendChild(out); out.textContent = ''; pass = fail = 0; W.__confirmAnswer = true; W.__noLinks = false; var K = W.KlilWarehouse;
    K.close(); W.KlilAdminNav.go('wh-build'); await wait(500); await K.refresh();
    var X = function () { return K._index(); }, L = function () { return Object.keys(X().bucket).map(function (k) { return X().bucket[k]; }).filter(function (b) { return b.total > 5 && b.len === 6; }); }, sum = function (b) { return b.rows.reduce(function (s, r) { return s + r.qty; }, 0); };
    var one = L().filter(function (b) { return b.state === 'raw' && b.rows.length === 1 && b.total === b.placed; }), part = L().filter(function (b) { return b.state === 'raw' && b.rows.length === 1 && b.total > b.placed; }), none = L().filter(function (b) { return b.state === 'raw' && !b.rows.length; }), pnt = L().filter(function (b) { return b.state === 'painted' && b.rows.length === 1; });
    // one profile on two shelves
    var two = one[1], sh = X().leaves.filter(function (p) { return !(X().at[p.id] || []).length && !p.shut; })[0]; await W.__wh('klil_wh_move', { p: { profileId: two.pid, lengthM: 6, state: 'raw', color: '', qty: 20, fromPlace: two.rows[0].place, fromSide: two.rows[0].side, toPlace: sh.id, toSide: 1 } }); await K.refresh();
    var it = function (b, q) { return { itemId: b.pid, cat: b.pid, desc: 'פרופיל בדיקה', qty: q, length: 6, color: b.state === 'painted' ? b.color : 'RAL 9016', weight: q }; };
    var mk = function (no, items, st) { var o = { orderNumber: no, businessName: 'לקוח לדוגמה', customerUsername: 'yoram_test', status: st || 'בטיפול', items: items }; ordersRepository = ordersRepository.filter(function (x) { return x.orderNumber !== no; }).concat(o); W.__whOrders[no] = o; };
    var keep = function () { Object.keys(W.__whOrders).forEach(function (no) { if (!ordersRepository.some(function (x) { return x.orderNumber === no; })) ordersRepository = ordersRepository.concat(W.__whOrders[no]); }); }; clearInterval(W.__keep); W.__keep = setInterval(keep, 40); // the site takes orders from the server list; the samples are put back
    mk('KG-9901', [it(one[0], 5), it(two, 12), it(part[0], 3), it(none[0], 4)]); mk('KG-9902', [it(pnt[0], 2)], 'מוכן לאספקה'); mk('KG-9903', [it(none[1], 2), it(two, 1)]);
    var B = function (b) { return X().bucket[b.key]; }, a0 = sum(B(one[0])), t0 = B(two).total, all0 = Object.keys(X().bucket).reduce(function (s, k) { return s + X().bucket[k].total; }, 0), pd = function () { return $('#klilPaintDlg'); }, sd = function () { return $('#klilPurDlg'); };
    if (v !== 'linksship') {
      await W.KlilPaint.refresh(); W.KlilPaint.send ? W.KlilPaint.send('KG-9901') : W.KlilPaint.openSend('KG-9901'); await wait(500);
      var t = pd().innerText.replace(/\s+/g, ' '); ok('paint: asks from which shelf', /מאיזה מדף זה יורד/.test(t), t.slice(0, 500)); ok('one shelf: by itself, no question', /יורד לבד/.test(t));
      var box = Array.prototype.filter.call(pd().querySelectorAll('.wh-from input'), function (x) { return x; }); ok('two shelves: a field for each', box.length >= 2, box.length); ok('a profile with no place is not asked about', t.indexOf('יוצאים 4') < 0);
      if (v === 'linkspaint') { document.title = 'VIEW ' + v; return; }
      var i12 = Array.prototype.filter.call(pd().querySelectorAll('.wh-from > div'), function (d) { return /יוצאים 12/.test(d.innerText); })[0].querySelectorAll('input'); i12[0].value = 7; i12[0].dispatchEvent(new Event('change', { bubbles: true })); await wait(100);
      ok('says what is not picked yet', /עוד לא נבחר מאיפה: 5/.test(pd().innerText), pd().innerText.slice(-500)); i12 = Array.prototype.filter.call(pd().querySelectorAll('.wh-from > div'), function (d) { return /יוצאים 12/.test(d.innerText); })[0].querySelectorAll('input'); i12[1].value = 5; i12[1].dispatchEvent(new Event('change', { bubbles: true })); await wait(100); ok('all picked', /נבחר הכול/.test(pd().innerText));
      W.KlilPaint.doSend(false); await wait(900); ok('paint note saved, window closed', !pd());
      ok('one shelf went down by 5', sum(B(one[0])) === a0 - 5, sum(B(one[0])) + '/' + a0); var q2 = B(two).rows.map(function (r) { return r.qty; }); ok('two shelves went down as picked (7 + 5)', B(two).total === t0 - 12 && B(two).placed === B(two).total, JSON.stringify(q2)); ok('nothing left with a place that is not in stock', B(two).total >= B(two).placed && B(part[0]).total >= B(part[0]).placed);
      var all1 = Object.keys(X().bucket).reduce(function (s, k) { return s + X().bucket[k].total; }, 0), shp = K._state.paint.rows.reduce(function (s, x) { return s + x.qty; }, 0); ok('nothing counted twice: stock + paint shop = before', all1 + shp === all0 + (K.__shp || 0), all1 + '+' + shp + '/' + all0); 
      W.KlilAdminNav.go('wh-stock'); await wait(300); ok('the list says how many are at the paint shops', /במצבעות/.test(T()), T().slice(0, 200)); K.mode('place'); await wait(300); await press(tab(), btn(tab(), 'קולורס: ריקה') ? 'קולורס: ריקה' : 'x'); ok('empty shop', /אין שם עכשיו סחורה/.test(T())); history.back(); await wait(500); ok('Back: to the shelves list', /מצבעות:/.test(T()), T().slice(0, 200));
      K.shop(1); await wait(300); ok('the paint shop as a warehouse', /מצבעה גלוסי/.test(T()) && /KG-9901/.test(T()) && tab().querySelectorAll('tbody tr').length === 4, T().slice(0, 400)); if (v === 'linksshop') { document.title = 'VIEW ' + v; return; }
    }
    var p0 = sum(B(pnt[0])), s0 = B(pnt[0]).total; await W.KlilPurchase.ship('KG-9902'); await wait(600); ok('shipment window opens with the shelf', !!sd() && /מאיזה מדף זה יורד/.test(sd().innerText), sd() && sd().innerText.slice(0, 400)); if (v === 'linksship') { document.title = 'VIEW ' + v; return; }
    W.KlilPurchase.doShip(); await wait(900); ok('shipped: stock down by 2', B(pnt[0]).total === s0 - 2 && !sd(), B(pnt[0]).total + '/' + s0); ok('shelf not above stock', B(pnt[0]).total >= sum(B(pnt[0])), B(pnt[0]).total + '/' + sum(B(pnt[0])));
    // the server part is missing: the note is saved as today
    W.__noLinks = true; W.__oldCalls = 0; await W.KlilPaint.refresh(); (W.KlilPaint.send || W.KlilPaint.openSend)('KG-9903'); await wait(400); W.KlilPaint.doSend(false); await wait(700); ok('no server part: the note still goes (old call)', !pd() && W.__oldCalls === 1, pd() && pd().innerText.slice(0, 200)); W.__noLinks = false; await K.refresh(); clearInterval(W.__keep); W.KlilAdminNav.go('wh-build'); await wait(300);
    log('SUMMARY ' + pass + '/' + fail); document.title = 'LINKS ' + pass + '/' + fail; out.textContent = out.textContent.split('\n').filter(function (x) { return /FAIL|SUMMARY/.test(x); }).join('\n');
  }
  // quick check of the clean-up: a new warehouse has a name only, quick creation, edit, save colours, X and Back one step each
  async function smoke() {
    if (!out.parentNode) document.body.appendChild(out); out.textContent = ''; pass = fail = 0; W.__confirmAnswer = true;
    var K = W.KlilWarehouse, vis = function () { return Array.prototype.filter.call(dlg().querySelectorAll('label'), function (l) { return l.offsetParent; }).map(function (l) { return l.firstChild.textContent.trim(); }).join('|'); }, nm = 'בדיקה' + Date.now() % 10000, white = function () { var b = $('#whSave'); return b.disabled && !b.classList.contains('klil-sr-on'); };
    K.close(); W.KlilAdminNav.go('wh-build'); await wait(400);
    await press(tab(), 'הוסף מחסן'); ok('new warehouse: name only', vis() === 'שם המחסן', vis()); ok('save white and locked before', white());
    await type('whName', nm); ok('save blue after typing', on() && getComputedStyle($('#whSave')).color === 'rgb(255, 255, 255)', getComputedStyle($('#whSave')).color); await press(dlg(), 'שמור'); await wait(300);
    ok('warehouse saved, old one still there', !dlg() && !!row('מחסן ' + nm) && !!row('מחסן ראשי'), T());
    ok('empty warehouse row: open, edit, delete only', Array.prototype.map.call(row(nm).querySelectorAll('button'), function (b) { return b.textContent; }).join('|') === 'פתח|ערוך|מחק', row(nm).innerText);
    await press(row(nm), 'פתח'); ok('empty warehouse: two buttons', !btn(tab(), 'הדפס מדבקות ל-0 מדפים') && !!btn(tab(), 'הוסף מקום') && !!btn(tab(), 'יצירה מהירה'), T());
    await press(tab(), 'הוסף מקום'); ok('add in a warehouse: cantilever = kind and name', vis() === 'סוג|שם או מספר', vis()); await type('whKind', 'מדף'); ok('fields follow the kind, no bars-along field', /^סוג\|שם או מספר\|המוט הכי ארוך שנכנס \(מטר\)\|עומק.*גובה.*משקל[^|]*$/.test(vis()), vis()); await type('whKind', 'גלריה'); ok('gallery: no sizes', !/ארוך|עומק/.test(vis()) && /לא להציע/.test(dlg().innerText), vis()); await press(dlg(), '✕'); ok('X closes to the same screen', !dlg() && T().indexOf(nm) >= 0, T());
    await press(tab(), 'יצירה מהירה'); await type('whN1', 20); await type('whN2', 24); await type('whL', 800); await type('whD', 80); await type('whH', 100); await type('whKg', 1500); await press(dlg(), 'צור'); await wait(900); var lf = (W.__whCalls.filter(function (c) { return c[0] === 'klil_wh_build'; }).pop() || [])[1].p.leaf; ok('length is still saved in cm, one bar', lf.lengthCm === '800' && lf.barsInLength === 1, JSON.stringify(lf));
    ok('20 x 24 created', !dlg() && /קנטיליבר: 20, מדף: 480/.test(T()), T());
    await press(row('קנטיליבר 3 '), 'פתח'); await press(row('מדף 5 '), 'ערוך'); ok('edit shelf shows what was saved', $('#whKg').value === '1500' && $('#whL').value === '800' && white(), vis()); await type('whKg', 900); await press(dlg(), 'שמור'); await wait(300); ok('shelf saved', /900/.test(row('מדף 5 ').innerText), row('מדף 5 ').innerText);
    await press(row('מדף 5 '), 'ערוך'); history.back(); await wait(500); ok('Back closes the window first', !dlg() && !!row('מדף 5 '), T()); history.back(); await wait(500); ok('Back: up to the warehouse', !!row('קנטיליבר 3 ') && !row('מדף 5 '), T()); history.back(); await wait(500); ok('Back: up to all', !!row('מחסן ראשי') && !!row(nm), T());
    // the same name twice in one place
    var said = function () { return /כבר יש כאן/.test($('#whMsg').textContent) && $('#whSave').disabled; };
    await press(tab(), 'הוסף מחסן'); await type('whName', ' ראשי '); ok('second warehouse with a taken name: said at once, cannot save', said(), $('#whMsg').textContent); await type('whName', 'מחסן ראשי'); ok('"מחסן ראשי" is the same name', said()); await type('whName', 'ראשי 2'); ok('another name is fine', !said() && !$('#whSave').disabled && !$('#whMsg').textContent); await press(dlg(), '✕');
    await press(row(nm), 'פתח'); await press(tab(), 'הוסף מקום'); await type('whKind', 'גלריה'); await type('whName', '3'); ok('another kind with a taken name', said(), $('#whMsg').textContent); await press(dlg(), '✕'); await press(tab(), 'יצירה מהירה'); await type('whN1', 2); ok('quick creation over taken names', said(), $('#whMsg').textContent); await type('whF1', '21'); ok('quick creation from 21 is fine', !$('#whSave').disabled, $('#whMsg').textContent); await press(dlg(), '✕');
    await press(row('קנטיליבר 3 '), 'ערוך'); await type('whName', '4'); ok('rename to a taken name', said()); await type('whName', '3'); ok('its own name is fine', !/כבר יש/.test($('#whMsg').textContent)); await press(dlg(), '✕'); await press(row('קנטיליבר 3 '), 'פתח'); await press(tab(), 'הוסף מקום'); ok('window names the full path', dlg().innerText.indexOf('מחסן ' + nm + ' · קנטיליבר 3') >= 0, dlg().innerText); await type('whKind', 'מדף'); await type('whName', '25'); ok('shelf name used elsewhere or new: allowed', !$('#whSave').disabled); await press(dlg(), '✕'); 
    W.KlilAdminNav.go('wh-stock'); await wait(400); K.mode('profile'); K.set('pq', 'KGP10'); await wait(500); var t = tab().querySelector('table.t'); ok('stock table fits the screen', t.offsetWidth <= t.parentNode.clientWidth + 1, t.offsetWidth + '/' + t.parentNode.clientWidth);
    await press(tab(), 'תכנון חבילה', 1); ok('packing plan opens from the row', /איפה הוא נמצא/.test(T()), T().slice(0, 200)); history.back(); await wait(500); ok('Back from the plan: to the same search', $('#whBody') && /KGP10/.test(T()), T().slice(0, 200)); await press(tab(), 'נקה'); await wait(300); ok('clear empties the search', !Array.prototype.some.call(tab().querySelectorAll('input[type=text]'), function (i) { return i.value; }));
    ok('no emoji', !/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(T().replace(/✕/g, ''))); log('SUMMARY ' + pass + '/' + fail); document.title = 'SMOKE ' + pass + '/' + fail; out.textContent = out.textContent.split('\n').filter(function (x) { return /FAIL|SUMMARY/.test(x); }).join('\n');
  }
  async function view() {
    var v = (location.hash.match(/view=(\w+)/) || [])[1], K = W.KlilWarehouse, X; if (!v) return; document.title = 'WAIT';
    if (/^links/.test(v)) return links(v).catch(function (e) { document.title = 'LINKS CRASH ' + e.message; });
    if (v === 'smoke') return smoke().catch(function (e) { document.title = 'SMOKE CRASH ' + e.message; });
    if (/^(new|root|add|cant|quick|edit|sizes|leaf|gal)$/.test(v)) { K.close(); W.KlilAdminNav.go('wh-build'); await wait(300);
      if (v === 'new') await press(tab(), 'הוסף מחסן');
      else if (v !== 'root') { await press(row('מחסן ראשי'), 'פתח'); if (v === 'quick') await press(tab(), 'יצירה מהירה'); if (v === 'add' || v === 'gal') await press(tab(), 'הוסף מקום'); if (v === 'gal') { await type('whKind', 'גלריה'); $('#whNo').click(); }
        if (v === 'edit') await press(row('קנטיליבר 2'), 'ערוך'); if (v === 'sizes') { K.sizes(); } if (v === 'cant' || v === 'leaf') await press(row('קנטיליבר 2'), 'פתח'); if (v === 'leaf') await press(row('מדף 2'), 'ערוך'); } }
    else if (v === 'other') { K.close(); W.KlilAdminNav.go(location.hash.match(/go=([\w-]+)/)[1]); await wait(900); }
    else if (v === 'build') { W.KlilAdminNav.go('wh-build'); await wait(300); await press(row('מחסן ראשי'), 'פתח'); }
    else { W.KlilAdminNav.go('wh-stock'); await wait(400); X = K._index();
      var bs = Object.keys(X.bucket).map(function (k) { return X.bucket[k]; }).filter(function (b) { return b.rows.length && b.un > 0; }), b = bs[0];
      var name = (X.at[b.rows[0].place][0].b.pid), sh = b.rows[0].place;
      K.set('emptyOnly', false); K.set('q', ''); K.set('pq', '');
      if (v === 'profile') { K.mode('profile'); K.set('pq', 'KGP10'); }
      if (v === 'place') { K.mode('place'); K.set('q', 'קנטיליבר 1'); }
      if (v === 'empty') { K.mode('place'); K.set('emptyOnly', true); K.set('q', 'קנטיליבר 5'); }
      if (v === 'shelf') { K.mode('place'); K.shelf(sh); }
      if (v === 'calc') { K.mode('prod'); K.set('prq', ''); var q = Array.prototype.filter.call(document.querySelectorAll('.item-row'), function (e) { return /80X40X1.4/.test(e.dataset.desc) && /מלבן/.test(e.dataset.desc); })[0]; K.prod(q.dataset.id); await type('whCb', 8); }
      if (v === 'ask') { K.mode('prod'); }
      if (v === 'sticker') { var cp = catchPrint(); K.placeSticker(X.leaves.filter(function (p) { return p.path.length === 3 && p.path[1].name === '3'; })[11].path[1].id); var h1 = cp.html.match(/<style>.*<\/style>/)[0], ss = cp.html.match(/<div class="s">[\s\S]*?<\/div><\/div><\/div>/g) || [], one = cp.html.split('<div class="s">')[12]; K.sticker(name); var two = cp.html.split('<div class="s">')[1]; cp.stop();
        var fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:999999;border:0;background:#cbd5e1'; fr.srcdoc = '<html dir="rtl"><head>' + h1 + '<style>body{padding:30px}.s{background:#fff;margin:0 0 24px}</style></head><body><div class="s">' + one + '<div class="s">' + two.replace('</body></html>', '') + '</body></html>'; document.body.appendChild(fr); }
    }
    await wait(500); document.title = 'VIEW ' + v;
  }
  function done() { var l = (sessionStorage.getItem('wh_log') || '\u00010\u00010').split('\u0001'); out.textContent = l[0] + out.textContent; pass += Number(l[1]); fail += Number(l[2]); log('SUMMARY ' + pass + ' pass, ' + fail + ' fail DONE'); log('CALLS ' + sessionStorage.getItem('wh_calls')); out.textContent = 'RESULT ' + pass + '/' + fail + ' ' + out.textContent.split('\n').filter(function (x) { return /FAIL|CRASH/.test(x); }).join(' | ').slice(0, 300) + '\n' + out.textContent; }
  var t = setInterval(function () { if (W.KlilAdminNav && W.KlilWarehouse && document.body.classList.contains('admin-mode') && document.getElementById('klilAdminNav') && document.querySelectorAll('.item-row').length > 100) { clearInterval(t); setTimeout(function () { var dm = location.hash.match(/demo=([\d,;.]+)/); if (dm) { if (sessionStorage.getItem('wh_demo') !== location.search) { sessionStorage.setItem('wh_demo', location.search); demo(dm[1]).catch(function (e) { document.title = 'DEMO CRASH ' + e.message; log('CRASH ' + e.stack); }); } return; } sessionStorage.removeItem('wh_demo'); run().catch(function (e) { log('CRASH ' + e.stack); }); }, 1200); } }, 200);
})();
