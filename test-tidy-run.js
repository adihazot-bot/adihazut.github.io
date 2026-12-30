// TEST PAGE ONLY. #tidy: measures the details side of the cards in the customer list. Result: #tvlog. #tidy&pic: no log, for pictures.
(async function () { if (!/tidy/.test(location.hash)) return;
  var L = [], ok = 0, bad = 0; addEventListener('error', function (e) { L.push('ERR ' + e.message + ' ' + e.filename + ':' + e.lineno); bad++; });
  function t(n, c, x) { c ? ok++ : bad++; L.push((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' | ' + String(x).slice(0, 400))); }
  function w(ms) { return new Promise(function (r) { setTimeout(r, ms); }); } function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  for (var i = 0; i < 80 && !(document.body.classList.contains('admin-mode') && typeof switchMgrTab === 'function'); i++) await w(250);
  await w(1500); switchMgrTab('customers'); await w(1200);
  var se = document.getElementById('adminCustomersSearchInput') || $$('#mgrTabCustomers input').filter(function (x) { return /חיפוש|חפש/.test(x.placeholder); })[0];
  if (se) { se.value = 'כרטיס'; se.dispatchEvent(new Event('input', { bubbles: true })); se.dispatchEvent(new Event('keyup', { bubbles: true })); } await w(1500);
  var R = $$('#mgrTabCustomers .kcc-row'); t('5 cards', R.length === 5, R.length);
  function card(s) { return R.filter(function (r) { return r.querySelector('.kcc-name').textContent.indexOf(s) >= 0; })[0]; }
  function x(e) { var b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right)].join('-'); }
  var base = null;
  R.forEach(function (r) { var n = r.querySelector('.kcc-name').textContent.trim(), g = r.querySelector('.kcc-grid'), cs = $$('.kcc-cell', g), ls = $$('.kcc-lbl', g);
    var wide = getComputedStyle(g).gridAutoFlow.indexOf('column') >= 0, cols = getComputedStyle(g).gridTemplateColumns.split(' ').map(parseFloat);
    t(n + ': equal columns (' + cols.length + ' of ' + Math.round(cols[0]) + ')', cols.every(function (c) { return Math.abs(c - cols[0]) < 1; }), cols);
    var key = cs.slice(0, 11).map(x).join('|'); if (!base) base = key; t(n + ': same columns as the first card', key === base, key + ' / ' + base);
    if (wide) [0, 1, 2, 3].forEach(function (k) { var y = [ls[k], ls[4 + k], ls[8 + k]].filter(Boolean).map(function (e) { return Math.round(e.getBoundingClientRect().top); }); t(n + ': row ' + (k + 1) + ' on one line', y.every(function (v) { return Math.abs(v - y[0]) <= 1; }), y); });
    var gr = r.querySelector('.kcc-left').getBoundingClientRect(), out = $$('*', r.querySelector('.kcc-left')).filter(function (e) { var b = e.getBoundingClientRect(); return b.width && (b.left < gr.left - 1 || b.right > gr.right + 1); }); t(n + ': nothing outside', !out.length, out.map(function (e) { return e.className + e.textContent.slice(0, 30); }));
    t(n + ': text not cut', $$('.kcc-cell,.kcc-notes', r).every(function (e) { return e.scrollWidth <= e.clientWidth + 1; }), '');
    t(n + ': no bold in the details', $$('.kcc-left *', r).every(function (e) { return /BUTTON|SELECT|OPTION/.test(e.tagName) || +getComputedStyle(e).fontWeight < 600; }), '');
    t(n + ': no emoji', !/\p{Extended_Pictographic}/u.test(r.querySelector('.kcc-left').innerText), r.querySelector('.kcc-left').innerText);
  });
  function has(s, a) { var v = card(s).querySelector('.kcc-left').innerText; a.forEach(function (z) { t(s + ': shows ' + z, v.indexOf(z) >= 0, v); }); }
  has('מלא', ['050-0000021', 'long-company-name-example.com', 'מבנה 4', 'ח"פ', 'dana-aluminium', 'sample-1', '3', 'היסטוריית הזמנות', 'K-21', 'יש מחירון', 'שנה ללקוח', 'קודי צבע אצל ספק']);
  has('ריק', ['חסרה סיסמה ללקוח', 'פרטים חסרים להשלמה', 'טרם שויך מחירון', 'מספר מזהה']); has('מוקפא', ['מוקפא. סיבה: חוב פתוח', '20.12.2026', 'בודק']); has('לא פעיל', ['לא פעיל. סיבה: העסק נסגר', '10.12.2026', 'ע"מ / ת"ז']);
  t('no notes on a card with nothing missing', !card('רגיל').querySelector('.kcc-notes'), '');
  t('colour codes: choice only for the special set, a dash for the rest', !card('רגיל').querySelector('select') && !!card('מלא').querySelector('select') && card('רגיל').querySelector('[data-kpur-ccell]').textContent === '-', '');
  t('no sideways scroll', document.documentElement.scrollWidth <= innerWidth + 1, document.documentElement.scrollWidth);
  if (!/pic/.test(location.hash)) { var b = [].slice.call(card('מלא').querySelectorAll('.kcc-btn'));
    b[1].click(); await w(900); var dl = $$('div').filter(function (e) { return getComputedStyle(e).position === 'fixed' && e.offsetWidth > 200 && /סיסטמות/.test(e.innerText || ''); }); t('change button opens the systems price window', dl.length > 0, '');
    openCustomerOrderHistory('21'); await w(900); t('history button opens his orders', /KG-990/.test(document.body.innerText), '');
  }
  var p = document.createElement('pre'); p.id = 'tvlog'; p.style.cssText = 'position:fixed;inset:0;z-index:99999999;background:#fff;color:#000;direction:ltr;text-align:left;overflow:auto;margin:0;padding:8px;font-size:12px' + (/pic/.test(location.hash) ? ';display:none' : ''); p.textContent = 'TIDY at ' + innerWidth + ': ' + ok + ' ok, ' + bad + ' fail DONE\n' + L.filter(function (l) { return !/^ok/.test(l); }).concat(L.filter(function (l) { return /^ok/.test(l); })).join('\n'); document.body.appendChild(p);
  if (/pic/.test(location.hash)) { document.title = 'READY'; R[0].scrollIntoView(); }
})();
