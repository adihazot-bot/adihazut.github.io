/* klil-order-print.js — הדפסת אישור הזמנה בעיצוב אסקור (16.12.2026). להסרה: למחוק את תגית הסקריפט ב-index.html. */
(function () {
    'use strict';
    var prevPrint = window.printOrderClean;
    var C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
    var NAVY = '#002060', GOLD = '#c9a227';
    var CO = { name: 'קליל גולן בע"מ', addr: 'שתולים 70, תל אביב', vat: '517255683', mail: 'golan@gnz.co.il' };

    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
    function money(v) { return '₪' + num(v).toLocaleString('he-IL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function kg(v) { return num(v).toLocaleString('he-IL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ק"ג'; }
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function dmy(d) { return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2); }
    function dateText(v) {
        if (!v) return '';
        var d = new Date(v);
        return isNaN(d.getTime()) ? String(v) : dmy(d);
    }

    // Code128-B כ-SVG
    function barcodeSvg(text) {
        var codes = [104], sum = 104, i;
        for (i = 0; i < text.length; i++) {
            var v = text.charCodeAt(i) - 32;
            if (v < 0 || v > 94) v = 0;
            codes.push(v); sum += v * (i + 1);
        }
        codes.push(sum % 103); codes.push(106);
        var x = 10, u = 2, h = 46, rects = '';
        codes.forEach(function (c) {
            var w = C128[c], bar = true;
            for (var j = 0; j < w.length; j++) {
                var len = Number(w[j]) * u;
                if (bar) rects += '<rect x="' + x + '" y="0" width="' + len + '" height="' + h + '"/>';
                x += len; bar = !bar;
            }
        });
        return '<svg xmlns="http://www.w3.org/2000/svg" width="' + (x + 10) + '" height="' + h + '" viewBox="0 0 ' + (x + 10) + ' ' + h + '">' + rects + '</svg>';
    }

    function itemImage(item) {
        try {
            var rowEl = item.itemId
                ? document.querySelector('.item-row[data-id="' + String(item.itemId).replace(/"/g, '') + '"]')
                : Array.prototype.find.call(document.querySelectorAll('.item-row'), function (r) { return r.dataset.desc === item.desc; });
            var imgEl = rowEl ? rowEl.querySelector('.item-img') : null;
            var src = (rowEl && rowEl.dataset.imgDataUri) ? rowEl.dataset.imgDataUri : (imgEl ? imgEl.src : (item.imgSrc || ''));
            return /^(data:image\/|https?:\/\/)/i.test(src || '') ? src : '';
        } catch (e) { return ''; }
    }

    function findOrder() {
        var no = typeof activeExcelModalOrderNumber !== 'undefined' ? activeExcelModalOrderNumber : null;
        if (!no) return null;
        try { if (typeof loadOrdersRepositoryData === 'function') loadOrdersRepositoryData(); } catch (e) {}
        var list = (typeof ordersRepository !== 'undefined' && Array.isArray(ordersRepository)) ? ordersRepository : [];
        return list.find(function (o) { return o.orderNumber === no; }) || null;
    }

    // 18.12 (יורם): טבלת סיכום לפי סדרה, רק בהזמנת סיסטמות
    function seriesTable(items) {
        var rows = [];
        try { rows = (window.KlilDivisions && typeof window.KlilDivisions.seriesSummary === 'function') ? window.KlilDivisions.seriesSummary(items) : []; } catch (e) { rows = []; }
        if (!rows.length) return '';
        // 18.12 (יורם): קבוצה (בייסיק, באוהאוס...), מתחתיה הסדרות שלה, וסיכום לכל קבוצה (פריטים, מוטות, משקל)
        var groups = [], byG = {};
        rows.forEach(function (r) {
            var g = r.group || 'ללא קבוצה';
            if (!byG[g]) { byG[g] = { name: g, rows: [] }; groups.push(byG[g]); }
            byG[g].rows.push(r);
        });
        var ti = 0, tb = 0, tk = 0, h = '';
        groups.forEach(function (g) {
            var gi = 0, gb = 0, gk = 0;
            h += '<tr class="grh"><td class="desc" colspan="4">' + esc(g.name) + '</td></tr>';
            g.rows.forEach(function (r, i) {
                gi += r.items; gb += r.bars; gk += r.kg;
                h += '<tr' + (i % 2 ? ' class="alt"' : '') + '><td class="desc">' + esc(r.label) + '</td><td>' + r.items + '</td><td>' + r.bars + '</td><td>' + (r.kg > 0 ? kg(r.kg) : '—') + '</td></tr>';
            });
            h += '<tr class="gsub"><td class="desc">סה"כ ' + esc(g.name) + '</td><td>' + gi + '</td><td>' + gb + '</td><td>' + kg(gk) + '</td></tr>';
            ti += gi; tb += gb; tk += gk;
        });
        return '<table class="lines ser"><thead><tr><th>סדרה</th><th>פריטים</th><th>כמות מוטות</th><th>משקל</th></tr></thead><tbody>' + h +
            '<tr class="tot"><td class="desc">סה"כ</td><td>' + ti + '</td><td>' + tb + '</td><td>' + kg(tk) + '</td></tr></tbody></table>';
    }

    function buildHtml(ord) {
        var items = ord.items || [];
        var cust = null;
        try { cust = getPricingCustomerForActiveOrder(ord); } catch (e) {}
        var fin = calculateOrderFinancialTotals(items, cust, ord.defaultColor || 'לבן');
        var allKg = true, rows = '', tq = 0, tw = 0;
        items.forEach(function (it, i) {
            var p = fin.itemBreakdowns[i] || {};
            if (p.unitType && p.unitType !== 'kg') allKg = false;
        });
        items.forEach(function (it, i) {
            var p = fin.itemBreakdowns[i] || {};
            var q = it.originalQty != null ? num(it.originalQty) : num(it.qty);
            var w = num(it.weight);
            tq += q; tw += w;
            var sku = (typeof getProfileBarcodeCode === 'function') ? getProfileBarcodeCode(it.itemId, it.cat) : (it.cat || '');
            var img = itemImage(it);
            var price = num(p.unitPrice) > 0 ? money(p.unitPrice) + (allKg ? '' : ' <span class="u">' + esc(p.unitLabel || '') + '</span>') : '—';
            rows += '<tr' + (i % 2 ? ' class="alt"' : '') + '>' +
                '<td>' + (i + 1) + '</td>' +
                '<td class="sku">' + esc(sku) + (function () { var g = lineGrp(it); return g ? '<div class="grp">' + esc(g) + '</div>' : ''; })() + '</td>' +
                '<td class="img">' + (img ? '<img src="' + esc(img) + '">' : '') + '</td>' +
                '<td class="desc">' + esc(it.desc || '') + (it.note ? '<div class="note">' + esc(it.note) + '</div>' : '') + '</td>' +
                '<td><b>' + q + '</b></td>' +
                '<td>' + esc(it.color || ord.defaultColor || '') + '</td>' +
                '<td>' + num(it.length || 6).toFixed(2) + '</td>' +
                '<td>' + (w > 0 ? kg(w) : '—') + '</td>' +
                '<td>' + price + '</td>' +
                '<td><b>' + (num(p.lineSubtotal) > 0 ? money(p.lineSubtotal) : '—') + '</b></td></tr>';
        });
        var now = new Date();
        var custName = ord.businessName || (cust && cust.businessName) || '';
        var addr = ord.deliveryLocation || (cust && cust.deliveryLocation) || '';
        var contact = cust ? [cust.contactName, cust.phone].filter(Boolean).join(', ') : '';
        var src = ord.supplierNotes && /QT-\d+/.test(ord.supplierNotes) ? 'הצעת מחיר ' + ord.supplierNotes.match(/QT-\d+/)[0] : '';
        var logo = new URL('klil-logo-full.png', document.baseURI).href;
        var bc = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(barcodeSvg(String(ord.orderNumber || '')));
        var css = '@page{size:A4 portrait;margin:12mm}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
            'body{font-family:Arial,Tahoma,sans-serif;direction:rtl;color:#1e293b;margin:0;font-size:12px}' +
            '.top{display:flex;justify-content:space-between;align-items:flex-start}.co b{font-size:20px;color:' + NAVY + '}.co div{color:#475569;line-height:1.5}' +
            '.brand{display:flex;flex-direction:row;flex-wrap:nowrap;align-items:flex-end;gap:0;direction:rtl}.brand .gw{color:#EC8F56;font-family:\'Arial Black\',Heebo,Rubik,\'Segoe UI\',Tahoma,sans-serif;font-weight:900;letter-spacing:-0.5px;line-height:0.78;position:relative;z-index:10;white-space:nowrap;display:inline-block;font-size:18.55px;letter-spacing:-0.27px;margin:0 0 5.93px -13.48px;padding:2.16px 3.23px}.logo{height:62px;width:auto;display:block;flex-shrink:0;margin:0}.gold{height:3px;background:' + GOLD + ';margin:10px 0 12px}.gold.thin{height:2px;margin-top:18px}' +
            '.to{display:flex;justify-content:space-between;margin-bottom:14px;line-height:1.5}.to .lbl{color:' + GOLD + ';font-weight:bold}.mut{color:#475569}' +
            '.title{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}.title h1{margin:0;font-size:22px;color:' + NAVY + '}.title img{height:40px}' +
            'table.lines{width:100%;border-collapse:collapse}table.lines th{background:' + NAVY + ';color:#fff;padding:6px 4px;font-size:11px}' +
            'table.lines td{border:1px solid #cbd5e1;padding:5px 4px;text-align:center;font-size:11px;vertical-align:middle}table.lines tr.alt td{background:#f8fafc}' +
            'td.sku{color:' + NAVY + ';font-weight:bold;white-space:nowrap}td.sku .grp{font-size:9px;color:#7a5a00;font-weight:bold;margin-top:2px}td.desc{text-align:right}td.img img{max-width:70px;max-height:40px;object-fit:contain;mix-blend-mode:multiply}' +
            '.note{color:#92400e;font-size:10px}.u{color:#64748b;font-size:10px}tr{page-break-inside:avoid}' +
            '.bottom{display:flex;justify-content:space-between;gap:16px;margin-top:14px}.meta{line-height:1.6}' +
            'table.sum{border-collapse:collapse;min-width:300px}table.sum th{background:' + NAVY + ';color:#fff;padding:6px}table.sum td{border:1px solid ' + GOLD + ';padding:6px 10px}' +
            'table.sum td:last-child{text-align:center}table.sum tr.grand td{background:#fef9e7;font-weight:bold;color:' + NAVY + '}' +
            'table.ser{width:auto;min-width:420px;margin-top:12px}table.ser tr.tot td{background:#fef9e7;font-weight:bold;color:' + NAVY + '}table.ser tr.grh td{background:#e8eef8;font-weight:bold;color:' + NAVY + '}table.ser tr.gsub td{font-weight:bold;background:#f8fafc}' +
            '.sign{margin-top:22px;line-height:1.5}.sign b{color:' + NAVY + '}.foot{text-align:center;color:#64748b;font-size:9px;margin-top:4px}';
        return '<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="utf-8"><title>' + (ord.__draftTitle ? esc(ord.__draftTitle) : 'אישור הזמנה ' + esc(ord.orderNumber)) + '</title>' + (window.klilScoreFontsLink || '') + '<style>' + css + '</style></head><body>' +
            '<div class="top"><div class="co"><b>' + esc(CO.name) + '</b><div>' + esc(CO.addr) + '<br>עוסק מורשה ומספר תיק במע"מ: ' + esc(CO.vat) + '<br>' + esc(CO.mail) + '</div></div>' +
            '<div class="brand"><span class="gw">גולן</span><img class="logo" src="' + esc(logo) + '"></div></div><div class="gold"></div>' +
            '<div class="to"><div><span class="lbl">לכבוד</span><br><b>' + esc(custName) + '</b>' + (addr ? '<br>' + esc(addr) : '') + (contact ? '<br>איש קשר: ' + esc(contact) : '') + '</div>' +
            '<div style="text-align:left"><span class="mut">תאריך ההזמנה:</span> <b>' + esc(dateText(ord.createdAt)) + '</b><br><span class="mut">תאריך הדפסה:</span> ' + dmy(now) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes()) + '</div></div>' +
            '<div class="title"><h1>' + (ord.__draftTitle ? esc(ord.__draftTitle) : 'אישור הזמנה ' + esc(ord.orderNumber)) + (window.KlilDivisions ? ' · ' + esc(window.KlilDivisions.docLabel(ord.items)) : '') + '</h1>' + (ord.__draftTitle ? '' : '<img src="' + bc + '">') + '</div>' +
            '<table class="lines"><thead><tr><th>שורה</th><th>מק"ט</th><th>תמונה</th><th>תאור מוצר</th><th>כמות מוטות</th><th>צבע</th><th>אורך (מ\')</th><th>משקל</th><th>' + (allKg ? 'מחיר לק"ג' : 'מחיר') + '</th><th>סה"כ שורה</th></tr></thead><tbody>' + rows + '</tbody></table>' +
            seriesTable(items) +
            '<div class="bottom"><div class="meta"><span class="mut">הזמנתכם:</span><br>' + (src ? '<span class="mut">מקור:</span> ' + esc(src) + '<br>' : '') +
            (addr ? '<span class="mut">כתובת אספקה:</span> ' + esc(addr) + '<br>' : '') + '<span class="mut">סוכן:</span><br>' +
            (cust && cust.accountKey ? '<span class="mut">מס\' לקוח:</span> ' + esc(cust.accountKey) + '<br>' : '') + (cust && cust.companyId ? '<span class="mut">ח.פ לקוח:</span> ' + esc(cust.companyId) + '<br>' : '') +
            (ord.orderNotes ? '<span class="mut">הערות:</span> ' + esc(ord.orderNotes) + '<br>' : '') +
            '<br><span class="mut">פריטים: <b>' + items.length + '</b> | מוטות: <b>' + tq + '</b> | משקל: <b>' + kg(tw) + '</b></span></div>' +
            '<div class="sumwrap"><table class="sum"><tr><th colspan="2">סיכום לתשלום</th></tr><tr><td>סה"כ לפני מע"מ</td><td>' + money(fin.subtotal) + '</td></tr>' + (function () { var d = num(ord.discountAmount != null ? ord.discountAmount : fin.discount); return d > 0 ? '<tr><td>הנחה</td><td>-' + money(d) + '</td></tr>' : ''; })() + '' +
            '<tr><td>מע"מ ' + esc(fin.vatRatePct) + '%</td><td>' + money(fin.vatAmount) + '</td></tr><tr class="grand"><td>סה"כ כולל מע"מ</td><td>' + money(fin.totalWithVat) + '</td></tr></table><div class="mut" style="font-size:11px;margin-top:4px;">המחיר משוער לפי משקל תאורטי, החיוב הסופי לפי משקל בפועל.</div></div></div>' +
            '<div class="sign">בברכה,<br><b>' + esc(CO.name) + '</b></div><div class="gold thin"></div><div class="foot">הופק באמצעות ' + (window.klilScoreLogo ? window.klilScoreLogo(16, { valign: 'baseline' }) : 'SCORE') + '</div></body></html>';
    }

    window.klilBuildOrderPrintHtml = buildHtml;
    function lineGrp(it) { try { return (window.KlilDivisions && window.KlilDivisions.lineGroup) ? window.KlilDivisions.lineGroup(it) : ''; } catch (e) { return ''; } }
    // 18.12 (יורם): שם הקבוצה גם בתצוגה של הזמנה שעוד לא נשלחה, מתחת למק"ט
    function addDraftGroups(body, items) {
        items = (items || []);
        var tabs = body.querySelectorAll('table');
        for (var t = 0; t < tabs.length; t++) {
            var trs = tabs[t].querySelectorAll('tbody tr');
            if (!items.length || trs.length < items.length) continue;
            var okRows = true;
            for (var i = 0; i < items.length; i++) { var c0 = trs[i].children[0]; if (!c0 || c0.textContent.trim() !== String(i + 1) || trs[i].children.length < 4) { okRows = false; break; } }
            if (!okRows) continue;
            for (var j = 0; j < items.length; j++) {
                var g = lineGrp(items[j]); if (!g) continue;
                var d = document.createElement('div');
                d.className = 'kdiv-gchip'; d.textContent = g;
                trs[j].children[2].appendChild(d);
            }
            return;
        }
    }
    function addDraftSeries(body, ord) {
        var old = document.getElementById('klilSerDraft'); if (old) old.remove();
        var t = seriesTable(ord && ord.items);
        if (!t) return;
        var host = document.createElement('div');
        host.id = 'klilSerDraft';
        host.style.cssText = 'margin-top:12px;';
        var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
        root.innerHTML = '<style>table{border-collapse:collapse;min-width:420px;font-family:Arial,sans-serif;font-size:13px}th{background:' + NAVY + ';color:#fff;padding:6px 10px}' +
            'td{border:1px solid ' + GOLD + ';padding:5px 10px;text-align:center}td.desc{text-align:right}tr.alt td{background:#f8fafc}tr.tot td{background:#fef9e7;font-weight:bold;color:' + NAVY + '}tr.grh td{background:#e8eef8;font-weight:bold;color:' + NAVY + ';text-align:right}tr.gsub td{font-weight:bold;background:#f1f5f9}</style><div dir="rtl">' + t + '</div>';
        body.appendChild(host);
    }
    // חלון "צפייה בהזמנה" על המסך באותו עיצוב (יורם 16.12). הכפתורים, ה-QR, קובץ האקסל ותיבת המלאי נשארים מהפונקציה המקורית.
    var prevRender = window.renderOrderFormWithQrIntoModal;
    if (typeof prevRender === 'function') {
        window.renderOrderFormWithQrIntoModal = function (ord) {
            var res = prevRender.apply(this, arguments);
            try {
                var body = document.getElementById('excelModalBody'); if (!body) return res;
                // 18.12 (יורם): הזמנה שעוד לא נשלחה נשארת בתצוגה הקיימת, ומתחתיה טבלת הסיכום לפי סדרה
                if (!ord || !ord.orderNumber || ord.orderNumber === 'טיוטה-בסל') { try { addDraftGroups(body, ord && ord.items); } catch (e) {} addDraftSeries(body, ord); return res; }
                var html = buildHtml(ord);
                var css = html.slice(html.indexOf('<style>') + 7, html.indexOf('</style>'));
                var inner = html.slice(html.indexOf('<body>') + 6, html.lastIndexOf('</body>'));
                css = css.replace('body{', ':host{display:block;background:#fff;padding:18px;border-radius:8px;');
                var host = document.createElement('div');
                host.id = 'klilOrderView';
                body.innerHTML = '';
                var cb = (typeof window.klilCreatedByText === 'function') ? window.klilCreatedByText(ord) : '';
                if (cb) {
                    var line = document.createElement('div');
                    line.dir = 'rtl';
                    line.style.cssText = 'font-size:0.85rem;color:#475569;margin:0 0 8px;';
                    line.textContent = '🧾 ' + cb;
                    body.appendChild(line);
                }
                body.appendChild(host);
                var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
                root.innerHTML = '<style>' + css + '</style><div dir="rtl">' + inner + '</div>';
            } catch (e) { console.error('order view', e); }
            return res;
        };
    }
    // מסמך ההזמנה ללקוח, לאותו מסך שליחה בטלפון (יורם 22.12)
    window.KlilOrderDoc = {
        html: function (ord) { return buildHtml(ord); },
        list: function () {
            try { if (typeof loadOrdersRepositoryData === 'function') loadOrdersRepositoryData(); } catch (e) {}
            return (typeof ordersRepository !== 'undefined' && Array.isArray(ordersRepository)) ? ordersRepository.slice() : [];
        }
    };
    window.printOrderClean = function () {
        var ord = findOrder();
        if (!ord) { if (typeof prevPrint === 'function') return prevPrint(); window.print(); return; }
        var html;
        try { html = buildHtml(ord); } catch (e) { console.error('order print', e); if (typeof prevPrint === 'function') return prevPrint(); return; }
        var win = window.open('', '_blank', 'width=1000,height=800');
        if (!win) { alert('נא לאפשר חלונות קופצים (Pop-ups) בדפדפן.'); return; }
        win.document.open(); win.document.write(html); win.document.close(); win.focus();
        var done = false;
        function go() { if (done) return; done = true; win.print(); setTimeout(function () { try { win.close(); } catch (e) {} }, 300); }
        var imgs = win.document.images, left = imgs.length;
        if (!left) return setTimeout(go, 300);
        Array.prototype.forEach.call(imgs, function (im) {
            if (im.complete) { if (--left === 0) setTimeout(go, 200); }
            else { im.onload = im.onerror = function () { if (--left === 0) setTimeout(go, 200); }; }
        });
        setTimeout(go, 3000);
    };
})();
