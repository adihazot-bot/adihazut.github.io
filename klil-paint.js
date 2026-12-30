// =========================================================================
// klil-paint.js — תעודות שליחה למצבעה (קליל גולן)
//  * לשונית "🎨 מצבעות" בממשק הניהול: מה נמצא עכשיו אצל כל מצבעה, כל התעודות, ושליחה חדשה.
//  * בחלון ההזמנה: רשימת התעודות של ההזמנה, כפתור "שלח למצבעה" וקליטה מהמצבעה.
//  * לכל מצבעה מספור משלה: גלוסי GS-####, קולורס KL-####, ברקן BR-####.
//  * שליחה למצבעה לא מורידה מלאי: הכמות עוברת במלאי מ"גולמי" ל"במצבעה".
//    קליטה מעבירה מ"במצבעה" ל"צבוע" (אפשר חלקית, ואפשר משקל בפועל). המלאי יורד רק בניפוק ללקוח.
//  * הכול דרך פונקציות בשרת שבודקות טוקן מנהל (klil_paint_*).
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilPaint && window.KlilPaint.__init) return;

    var TOKEN_ADMIN = 'klil_auth_admin_token_v1';
    var WEIGHT_NOTE = 'משקל תיאורטי לפי קטלוג. המשקל בפועל נרשם בקליטה מהמצבעה.';
    var STATUS = {
        'נשלח': { cls: 'p-sent', label: 'אצל המצבעה' },
        'התקבל חלקית': { cls: 'p-part', label: 'התקבל חלקית' },
        'התקבל': { cls: 'p-ok', label: 'התקבל' },
        'בוטל': { cls: 'p-no', label: 'בוטל' }
    };
    var st = { rows: [], shops: [], loaded: false, loading: false, error: '', view: 'open', q: '', busy: false, dlg: null, orderNo: '' };

    // ---------- עזרים ----------
    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function jsq(s) { return esc(String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")); }
    function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
    function r3(v) { return Math.round(num(v) * 1000) / 1000; }
    function fmt(v, d) { return num(v).toLocaleString('he-IL', { maximumFractionDigits: d == null ? 2 : d }); }
    function dShort(v) { try { return v ? new Date(v).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''; } catch (e) { return ''; } }
    function daysSince(v) { if (!v) return 0; var d = (Date.now() - new Date(v).getTime()) / 86400000; return d > 0 ? Math.floor(d) : 0; }
    function toast(msg, type) { try { if (typeof showToast === 'function') showToast(msg, type || 'info'); else alert(msg); } catch (e) {} }
    function token() {
        try { var v = window.sessionStorage.getItem(TOKEN_ADMIN); if (v) return v; } catch (e) {}
        try { var w = window.localStorage.getItem(TOKEN_ADMIN); if (w) return w; } catch (e) {}
        return '';
    }
    async function rpc(name, args) {
        var c = window.supabaseClient;
        if (!c || typeof c.rpc !== 'function') return { ok: false, reason: 'no-client' };
        try {
            var r = await c.rpc(name, args);
            if (r.error) return { ok: false, reason: r.error.message || 'error' };
            return r.data || { ok: false, reason: 'empty' };
        } catch (e) { return { ok: false, reason: String(e && e.message || e) }; }
    }
    function reasonText(r) {
        var d = String(r && (r.detail || r.reason) || '');
        if (r && r.reason === 'auth') return 'צריך להתחבר שוב כמנהל';
        if (r && r.reason === 'no_cancel') return 'תעודה שיצאה למצבעה לא מבוטלת';
        if (/already supplied/.test(d)) return 'ההזמנה כבר סופקה';
        if (/already partly received/.test(d)) return 'כבר נקלטו מוטות מהתעודה הזו, אי אפשר לבטל אותה';
        if (/nothing to receive/.test(d)) return 'אין מה לקלוט, הכול כבר התקבל';
        if (/nothing to send/.test(d)) return 'לא נבחרו מוטות לשליחה';
        if (/is cancelled/.test(d)) return 'התעודה בוטלה';
        if (/order .* not found/.test(d)) return 'ההזמנה לא נמצאה';
        return d || 'שגיאה';
    }
    function profileImg(id) {
        var row = id ? document.querySelector('.item-row[data-id="' + String(id).replace(/"/g, '') + '"]') : null;
        var img = row ? row.querySelector('img') : null;
        return img ? img.getAttribute('src') : '';
    }

    // ---------- הזמנות (מהמאגר של האתר) ----------
    function orders() {
        try { return (typeof ordersRepository !== 'undefined' && Array.isArray(ordersRepository)) ? ordersRepository : []; } catch (e) { return []; }
    }
    function findOrder(no) {
        var n = String(no || '').trim().toUpperCase();
        if (!n) return null;
        if (/^\d+$/.test(n)) n = 'KG-' + n;
        var list = orders();
        for (var i = 0; i < list.length; i++) if (String(list[i].orderNumber || '').toUpperCase() === n) return list[i];
        return null;
    }
    function orderCustomer(o) { return o ? (o.businessName || o.clientLabel || o.customerUsername || '') : ''; }
    // כמה כבר נשלח מכל שורה של ההזמנה (בלי תעודות שבוטלו)
    function sentPerLine(orderNo) {
        var out = {};
        st.rows.forEach(function (d) {
            if (d.order_number !== orderNo || d.status === 'בוטל') return;
            (d.items || []).forEach(function (it, i) {
                var k = it.orderLine != null ? it.orderLine : i;
                out[k] = (out[k] || 0) + num(it.qty);
            });
        });
        return out;
    }
    // הזמנה שסופקה או בוטלה לא נשלחת למצבעה; שורה שכבר נשלחה כולה (כולל מה שחזר ונקלט) לא נשלחת שוב
    function orderClosed(o) { var s = String((o && o.status) || '').trim(); return s === 'סופק' || s === 'בוטל' || s === 'בוטלה'; }
    function leftPerLine(o) {
        var sent = sentPerLine(o.orderNumber), out = {};
        (o.items || []).forEach(function (it, i) { out[i] = Math.max(0, num(it.qty) - num(sent[i])); });
        return out;
    }
    function canPaint(o) {
        if (!o || o.deletedAt || o.deleted || orderClosed(o)) return false;
        var left = leftPerLine(o);
        return Object.keys(left).some(function (k) { return left[k] > 0; });
    }
    function rowsFor(orderNo) { return st.rows.filter(function (d) { return d.order_number === orderNo; }); }
    function atShop(d) { return Math.max(0, num(d.total_units) - num(d.received_units)); }

    // טעינה שכבר רצה מחזירה את אותה טעינה, כדי שמי שמחכה לה יחכה באמת (בלי לולאה שתוקעת את הדף)
    function refresh() {
        if (st.loading && st.pending) return st.pending;
        st.pending = loadList();
        return st.pending;
    }
    async function loadList() {
        st.loading = true; st.error = '';
        renderAll();
        var r = await rpc('klil_paint_list', { p_token: token(), p_order: null });
        st.loading = false;
        if (!r || !r.ok) { st.error = reasonText(r); renderAll(); return; }
        st.rows = r.rows || []; st.shops = r.shops || []; st.loaded = true;
        renderAll();
    }

    // ---------- פעולות ----------
    function openSend(orderNo) {
        var o = findOrder(orderNo);
        st.dlg = { kind: 'send', orderNo: o ? o.orderNumber : String(orderNo || '').trim(), shop: (st.shops[0] && st.shops[0].code) || '', notes: '', qty: {} };
        if (o) {
            var left = orderClosed(o) ? {} : leftPerLine(o);
            (o.items || []).forEach(function (it, i) { st.dlg.qty[i] = num(left[i]); });
        }
        if (!st.loaded) refresh().then(function () { if (st.loaded && st.dlg && st.dlg.kind === 'send') openSend(st.dlg.orderNo); });
        renderDlg();
    }
    async function doSend(withPrint) {
        var d = st.dlg;
        if (!d || st.busy) return;
        var o = findOrder(d.orderNo);
        if (!o) { toast('ההזמנה לא נמצאה', 'error'); return; }
        if (orderClosed(o)) { toast('ההזמנה ' + o.orderNumber + ' כבר סופקה. אי אפשר לשלוח אותה למצבעה.', 'error'); return; }
        if (!d.shop) { toast('צריך לבחור מצבעה', 'error'); return; }
        var lines = [], leftNow = leftPerLine(o), tooMuch = false;
        Object.keys(d.qty).forEach(function (k) { var q = num(d.qty[k]); if (q > 0) { if (q > num(leftNow[k])) tooMuch = true; lines.push({ i: Number(k), qty: q }); } });
        if (tooMuch) { toast('בחלק מהשורות מנסים לשלוח יותר ממה שנשאר לשלוח. שורה שכבר נשלחה כולה לא נשלחת שוב.', 'error'); return; }
        if (!lines.length) { toast('לא נבחרו מוטות לשליחה', 'error'); return; }
        st.busy = true; renderDlg();
        var r = await rpc('klil_paint_send', { p_token: token(), p_shop: d.shop, p_order: o.orderNumber, p_lines: lines, p_notes: d.notes || '' });
        st.busy = false;
        if (!r || !r.ok) { toast('השליחה לא נשמרה: ' + reasonText(r), 'error'); renderDlg(); return; }
        st.dlg = null; renderDlg();
        toast('נפתחה תעודה ' + r.dispatch_number + '. הכמות עברה במלאי ל"במצבעה".', 'success');
        await refresh();
        if (withPrint === true) printNote(r.dispatch_number); // הדפסה רק כשביקשו (15.12.2026); אפשר להדפיס אחר כך מהרשימה 🖨️
    }
    function openReceive(no) {
        var d = byNumber(no);
        if (!d) return;
        st.dlg = { kind: 'recv', no: no, qty: {}, kg: {} };
        (d.items || []).forEach(function (it, i) { st.dlg.qty[i] = Math.max(0, num(it.qty) - num(it.received)); });
        renderDlg();
    }
    // משקל בפועל כולל אחד לקליטה (15.12.2026): מתחלק בין השורות לפי המשקל המחושב של מה שנקלט עכשיו.
    // בלי משקל כולל נרשם המשקל המחושב, כמו קודם.
    function calcKg(x, d, i) { var it = (x.items || [])[i] || {}; return num(it.qty) ? num(it.weight) * num(d.qty[i]) / num(it.qty) : 0; }
    function splitTotal(d) {
        var x = byNumber(d.no), out = {}, total = num(d.total);
        if (!x || !(total > 0)) return out;
        var keys = Object.keys(d.qty).filter(function (k) { return num(d.qty[k]) > 0; });
        var calc = 0; keys.forEach(function (k) { calc += calcKg(x, d, k); });
        var left = Math.round(total * 1000) / 1000;
        keys.forEach(function (k, n) {
            var w = n === keys.length - 1 ? left : Math.round((calc > 0 ? total * calcKg(x, d, k) / calc : total / keys.length) * 1000) / 1000;
            out[k] = w; left = Math.round((left - w) * 1000) / 1000;
        });
        return out;
    }
    // 30.12 (יורם): צבע מוסיף בערך 3% למשקל. משקל בפועל מעל משקל המוטות שחזרו + 3% = התראה עם אחוז החריגה
    var PAINT_ADD = 0.03;
    function overInfo(base, actual) {
        base = num(base); actual = num(actual);
        if (!(base > 0) || !(actual > 0)) return null;
        var limit = base * (1 + PAINT_ADD);
        if (actual <= limit + 1e-9) return null;
        return { base: base, limit: limit, actual: actual, pct: (actual - base) / base * 100, overPct: (actual - base) / base * 100 - PAINT_ADD * 100, overKg: actual - limit };
    }
    function overText(o) {
        return 'המשקל בפועל גבוה ב-' + fmt(o.pct, 1) + '% מהמשקל שנשלח של המוטות שחזרו (' + fmt(o.base, 1) + ' ק״ג). ' +
            'זה ' + fmt(o.overPct, 1) + '% מעל התוספת של 3% (עד ' + fmt(o.limit, 1) + ' ק״ג), חריגה של ' + fmt(o.overKg, 1) + ' ק״ג.';
    }
    function recvOver(d) {
        var x = byNumber(d.no); if (!x) return null;
        var calc = 0; Object.keys(d.qty).forEach(function (k) { if (num(d.qty[k]) > 0) calc += calcKg(x, d, k); });
        return overInfo(calc, d.total);
    }
    async function doReceive(all) {
        var d = st.dlg;
        if (!d || st.busy) return;
        if (!all) {
            var ov = recvOver(d);
            if (ov && !window.confirm(overText(ov) + '\n\nלקלוט בכל זאת?')) return;
        }
        var lines = null;
        if (!all) {
            lines = [];
            var split = splitTotal(d);
            Object.keys(d.qty).forEach(function (k) {
                var q = num(d.qty[k]);
                if (q > 0) lines.push({ i: Number(k), qty: q, weightKg: split[k] > 0 ? split[k] : null });
            });
            if (!lines.length) { toast('לא סומנו מוטות לקליטה', 'error'); return; }
        }
        st.busy = true; renderDlg();
        var r = await rpc('klil_paint_receive', { p_token: token(), p_number: d.no, p_lines: lines });
        st.busy = false;
        if (!r || !r.ok) { toast('הקליטה לא נשמרה: ' + reasonText(r), 'error'); renderDlg(); return; }
        st.dlg = null; renderDlg();
        toast(d.no + ': ' + r.status + '. הכמות עברה במלאי ל"צבוע".', 'success');
        refresh();
    }
    async function cancel(no) {
        if (st.busy) return;
        toast('תעודה שיצאה למצבעה לא מבוטלת.', 'error'); return;
        st.busy = true;
        var r = await rpc('klil_paint_cancel', { p_token: token(), p_number: no });
        st.busy = false;
        if (!r || !r.ok) { toast('הביטול לא בוצע: ' + reasonText(r), 'error'); return; }
        toast('תעודה ' + no + ' בוטלה', 'success');
        refresh();
    }
    function byNumber(no) { for (var i = 0; i < st.rows.length; i++) if (st.rows[i].dispatch_number === no) return st.rows[i]; return null; }

    // ---------- הדפסת תעודה ----------
    function printNote(no) {
        var d = byNumber(no);
        if (!d) { toast('התעודה לא נמצאה', 'error'); return; }
        var rows = (d.items || []).map(function (it) {
            var img = profileImg(it.itemId);
            return '<tr><td>' + (img ? '<img src="' + esc(img) + '">' : '') + '</td><td><b>' + esc(it.cat || it.itemId || '') + '</b><div>' + esc(it.desc || '') + '</div></td>' +
                '<td class="col">' + esc(it.color || '') + '</td><td>' + fmt(it.length || 6, 1) + ' מ׳</td><td><b>' + fmt(it.qty, 0) + '</b></td><td>' + fmt(it.weight, 1) + ' ק״ג</td>' +
                (it.note ? '' : '') + '</tr>';
        }).join('');
        var html = '<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="UTF-8"><title>תעודת שליחה למצבעה ' + esc(d.dispatch_number) + '</title><style>' +
            'body{font-family:Arial,sans-serif;margin:24px;color:#0f172a}h1{color:#002060;margin:0 0 4px;font-size:24px}' +
            '.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #002060;padding-bottom:10px;margin-bottom:14px}' +
            '.num{font-size:28px;font-weight:bold;color:#002060}.meta{display:grid;grid-template-columns:repeat(2,1fr);gap:6px 24px;font-size:15px;margin-bottom:14px}' +
            'table{width:100%;border-collapse:collapse;font-size:15px}th{background:#002060;color:#fff;padding:8px;text-align:right}td{padding:7px 8px;border-bottom:1px solid #cbd5e1;vertical-align:middle}' +
            'td img{height:46px;max-width:90px;object-fit:contain}.col{font-weight:bold;font-size:17px}.tot{margin-top:12px;font-size:17px;text-align:left}' +
            '.note{margin-top:10px;font-size:13px;color:#475569}.sign{margin-top:40px;display:flex;gap:60px;font-size:15px}.sign div{border-top:1px solid #0f172a;padding-top:6px;min-width:200px}' +
            '@media print{.noprint{display:none}}</style></head><body>' +
            '<div class="top"><div><h1>קליל גולן</h1><div>תעודת שליחה למצבעה</div></div><div class="num">' + esc(d.dispatch_number) + '</div></div>' +
            '<div class="meta"><div>מצבעה: <b>' + esc(d.shop_name || '') + '</b></div><div>תאריך: <b>' + esc(dShort(d.sent_at || d.created_at)) + '</b></div>' +
            '<div>הזמנה: <b>' + esc(d.order_number || '') + '</b></div><div>לקוח: <b>' + esc(d.customer_name || '') + '</b></div></div>' +
            '<table><thead><tr><th></th><th>פרופיל</th><th>צבע</th><th>אורך</th><th>מוטות</th><th>משקל</th></tr></thead><tbody>' + rows + '</tbody></table>' +
            '<div class="tot">סה״כ <b>' + fmt(d.total_units, 0) + '</b> מוטות · <b>' + fmt(d.total_weight, 1) + '</b> ק״ג</div>' +
            (d.notes ? '<div class="note" style="font-size:15px;color:#0f172a">הערה: <b>' + esc(d.notes) + '</b></div>' : '') +
            '<div class="note">' + WEIGHT_NOTE + '</div>' +
            '<div class="sign"><div>נמסר ע״י</div><div>התקבל במצבעה ע״י</div></div>' +
            '<div class="noprint" style="margin-top:20px"><button onclick="window.print()" style="padding:10px 18px;font-size:16px">🖨️ הדפס / שמור PDF</button></div>' +
            '</body></html>';
        var w = window.open('', '_blank');
        if (!w) { toast('הדפדפן חסם חלון חדש. צריך לאפשר חלונות קופצים לאתר.', 'error'); return; }
        w.document.open(); w.document.write(html); w.document.close();
    }

    // ---------- עיצוב ----------
    function injectCss() {
        if (document.getElementById('klilPaintCss')) return;
        var s = document.createElement('style');
        s.id = 'klilPaintCss';
        var P = '.klil-paint';
        s.textContent = [
            P + '{direction:rtl}',
            P + ' .p-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}',
            P + ' .p-btn{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:7px 12px;font-size:0.88rem;cursor:pointer;color:#0f172a;font-family:inherit}',
            P + ' .p-btn.on,' + P + ' .p-btn.pri{background:#002060;color:#fff;border-color:#002060;font-weight:bold}',
            P + ' .p-btn.go{background:#15803d;color:#fff;border-color:#15803d;font-weight:bold}',
            P + ' .p-btn.del{color:#b91c1c;border-color:#fecaca}',
            P + ' .p-btn.sm{padding:4px 9px;font-size:0.8rem}',
            P + ' .p-btn[disabled]{opacity:.5;cursor:default}',
            P + ' input,' + P + ' select,' + P + ' textarea{padding:6px 8px;border:1px solid #94a3b8;border-radius:7px;font-size:0.9rem;font-family:inherit}',
            P + ' table{width:100%;border-collapse:collapse;font-size:0.87rem;background:#fff}',
            P + ' th{background:#002060;color:#fff;padding:7px 6px;text-align:right;white-space:nowrap}',
            P + ' td{padding:6px;border-bottom:1px solid #eef2f7;vertical-align:middle}',
            P + ' .badge{border-radius:10px;padding:2px 9px;font-size:0.78rem;white-space:nowrap}',
            P + ' .p-sent{background:#fef3c7;color:#92400e}' + P + ' .p-part{background:#e0e7ff;color:#1e3a8a}',
            P + ' .p-ok{background:#dcfce7;color:#166534}' + P + ' .p-no{background:#f1f5f9;color:#64748b;text-decoration:line-through}',
            P + ' .card{background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:12px;margin-bottom:12px}',
            P + ' .shops{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:12px}',
            P + ' .shop h4{margin:0 0 6px;color:#002060}' + P + ' .shop .big{font-size:1.4rem;font-weight:bold;color:#002060}',
            P + ' .muted{color:#64748b;font-size:0.8rem}' + P + ' .late{color:#b91c1c;font-weight:bold}',
            P + ' .empty{padding:14px;text-align:center;color:#64748b}' + P + ' .wrap{overflow-x:auto}',
            P + ' .warn{background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;border-radius:8px;padding:7px 10px;font-size:0.85rem;margin:8px 0}',
            '#klilPaintDlg{position:fixed;inset:0;z-index:1000005;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:14px}',
            '#klilPaintDlg .box{background:#f8fafc;border-radius:12px;max-width:820px;width:100%;max-height:90vh;overflow:auto;padding:16px;box-shadow:0 20px 50px rgba(0,0,0,.3)}',
            '#klilPaintDlg h3{margin:0 0 10px;color:#002060}',
            '#klilOrderPaint{margin-top:12px}#klilOrderPaint>.muted,#klilOrderPaint>.empty,#klilOrderPaint>.wrap{min-height:104px;box-sizing:border-box}'
        ].join('\n');
        document.head.appendChild(s);
    }
    function badge(s) { var m = STATUS[s] || { cls: 'p-no', label: s || '' }; return '<span class="badge ' + m.cls + '">' + esc(m.label) + '</span>'; }

    // ---------- טבלת תעודות (משותפת ללשונית ולחלון ההזמנה) ----------
    function tableHtml(list, showOrder) {
        if (!list.length) return '<div class="empty">אין תעודות</div>';
        var h = '<div class="wrap"><table><thead><tr><th>תעודה</th><th>מצבעה</th>' + (showOrder ? '<th>הזמנה</th><th>לקוח</th>' : '') +
            '<th>נשלח</th><th>מוטות</th><th>התקבל</th><th>אצל המצבעה</th><th>סטטוס</th><th></th></tr></thead><tbody>';
        list.forEach(function (d) {
            var open = d.status === 'נשלח' || d.status === 'התקבל חלקית';
            var days = open ? daysSince(d.sent_at) : 0;
            h += '<tr><td><b>' + esc(d.dispatch_number) + '</b></td><td>' + esc(d.shop_name || '') + '</td>' +
                (showOrder ? '<td>' + esc(d.order_number || '') + '</td><td>' + esc(d.customer_name || '') + '</td>' : '') +
                '<td>' + esc(dShort(d.sent_at)) + (open ? '<div class="' + (days >= 7 ? 'late' : 'muted') + '">' + days + ' ימים</div>' : '') + '</td>' +
                '<td>' + fmt(d.total_units, 0) + '<div class="muted">' + fmt(d.total_weight, 1) + ' ק״ג</div></td>' +
                '<td>' + fmt(d.received_units, 0) + '</td><td><b>' + (d.status === 'בוטל' ? 0 : fmt(atShop(d), 0)) + '</b></td><td>' + badge(d.status) + '</td><td style="white-space:nowrap">' +
                (open ? '<button class="p-btn sm go" onclick="KlilPaint.receive(\'' + jsq(d.dispatch_number) + '\')">📥 קליטה</button> ' : '') +
                '<button class="p-btn sm" onclick="KlilPaint.print(\'' + jsq(d.dispatch_number) + '\')">🖨️</button>' +
                '' +
                '</td></tr>';
        });
        return h + '</tbody></table></div>';
    }

    // ---------- לשונית "מצבעות" ----------
    function ensureTab() {
        var bar = document.querySelector('#profileManagerOverlay .mgr-tabs');
        var body = document.querySelector('#profileManagerOverlay .mgr-modal-body');
        if (!bar || !body) return false;
        injectCss();
        if (!document.getElementById('mgrTabPaintBtn')) {
            var btn = document.createElement('button');
            btn.type = 'button'; btn.id = 'mgrTabPaintBtn'; btn.className = 'mgr-tab-btn';
            btn.textContent = '🎨 מצבעות';
            btn.onclick = function () { window.switchMgrTab('paint'); };
            var after = document.getElementById('mgrTabQuotesBtn') || document.getElementById('mgrTabOrdersBtn');
            if (after && after.parentNode === bar) bar.insertBefore(btn, after.nextSibling); else bar.appendChild(btn);
        }
        if (!document.getElementById('mgrTabPaint')) {
            var div = document.createElement('div');
            div.id = 'mgrTabPaint'; div.className = 'klil-paint'; div.style.display = 'none';
            body.appendChild(div);
        }
        return true;
    }
    function showTab() {
        if (!ensureTab()) return;
        var body = document.querySelector('#profileManagerOverlay .mgr-modal-body');
        Array.prototype.forEach.call(body.children, function (ch) { if (ch.id !== 'mgrTabPaint') ch.style.display = 'none'; });
        document.querySelectorAll('#profileManagerOverlay .mgr-tab-btn').forEach(function (b) { b.classList.remove('active'); });
        document.querySelectorAll('.active-header-tab').forEach(function (b) { b.classList.remove('active-header-tab'); });
        document.body.classList.remove('admin-chat-tab-open');
        document.getElementById('mgrTabPaintBtn').classList.add('active');
        document.getElementById('mgrTabPaint').style.display = 'block';
        renderTab();
        refresh();
    }
    function wrapSwitch() {
        var orig = window.switchMgrTab;
        if (typeof orig !== 'function' || orig.__klilPaint) return;
        var wrapped = function (tab) {
            if (tab === 'paint') { showTab(); return; }
            var el = document.getElementById('mgrTabPaint');
            if (el) el.style.display = 'none';
            var b = document.getElementById('mgrTabPaintBtn');
            if (b) b.classList.remove('active');
            var res = orig.apply(this, arguments);
            ensureTab();
            return res;
        };
        Object.keys(orig).forEach(function (k) { if (!(k in wrapped)) wrapped[k] = orig[k]; });
        wrapped.__klilPaint = true;
        window.switchMgrTab = wrapped;
    }
    function renderTab() {
        var root = document.getElementById('mgrTabPaint');
        if (!root || root.style.display === 'none') return;
        var box = root.closest('.mgr-modal-body') || document.scrollingElement;
        var y = box ? box.scrollTop : 0;
        var h = '<div class="p-bar">' +
            '<button class="p-btn' + (st.view === 'open' ? ' on' : '') + '" onclick="KlilPaint.view(\'open\')">אצל המצבעות</button>' +
            '<button class="p-btn' + (st.view === 'all' ? ' on' : '') + '" onclick="KlilPaint.view(\'all\')">כל התעודות</button>' +
            '<button class="p-btn go" onclick="KlilPaint.send()">🎨 שליחה חדשה למצבעה</button>' +
            '<input type="text" placeholder="חיפוש: תעודה, הזמנה, לקוח" value="' + esc(st.q) + '" oninput="KlilPaint.search(this.value)" style="min-width:200px">' +
            '<button class="p-btn" onclick="KlilPaint.refresh()">🔄</button></div>';
        if (st.error) h += '<div class="warn">' + esc(st.error) + '</div>';
        if (st.loading && !st.loaded) h += '<div class="empty">טוען…</div>';
        else {
            var q = st.q.trim().toLowerCase();
            var list = st.rows.filter(function (d) {
                if (st.view === 'open' && !(d.status === 'נשלח' || d.status === 'התקבל חלקית')) return false;
                if (!q) return true;
                return [d.dispatch_number, d.order_number, d.customer_name, d.shop_name].join(' ').toLowerCase().indexOf(q) >= 0;
            });
            if (st.view === 'open') {
                h += '<div class="shops">' + st.shops.map(function (s) {
                    var mine = st.rows.filter(function (d) { return d.shop_id === s.id && (d.status === 'נשלח' || d.status === 'התקבל חלקית'); });
                    var units = 0, kg = 0, oldest = 0;
                    mine.forEach(function (d) {
                        var left = atShop(d); units += left;
                        kg += num(d.total_units) ? num(d.total_weight) * left / num(d.total_units) : 0;
                        oldest = Math.max(oldest, daysSince(d.sent_at));
                    });
                    return '<div class="card shop"><h4>' + esc(s.name) + ' <span class="muted">' + esc(s.code) + '</span></h4>' +
                        '<div class="big">' + fmt(units, 0) + ' מוטות</div><div class="muted">' + fmt(kg, 1) + ' ק״ג · ' + mine.length + ' תעודות פתוחות' +
                        (mine.length ? ' · הוותיקה ' + oldest + ' ימים' : '') + '</div></div>';
                }).join('') + '</div>';
            }
            h += tableHtml(list, true);
        }
        root.innerHTML = h;
        if (box) box.scrollTop = y;
    }

    // ---------- בחלון ההזמנה ----------
    function orderPanelHtml(orderNo) {
        var list = rowsFor(orderNo);
        var h = '<div class="card klil-paint" id="klilOrderPaint" data-order="' + esc(orderNo) + '">' +
            '<div class="p-bar" style="justify-content:space-between;margin-bottom:6px"><b style="color:#002060">🎨 מצבעה להזמנה הזו</b>' +
            (canPaint(findOrder(orderNo)) ? '<button class="p-btn go sm" onclick="KlilPaint.send(\'' + jsq(orderNo) + '\')">🎨 שלח למצבעה</button>' : '') + '</div>';
        if (st.error) h += '<div class="warn">' + esc(st.error) + '</div>';
        else if (!st.loaded) h += '<div class="muted">טוען…</div>';
        else h += tableHtml(list, false);
        return h + '</div>';
    }
    // 20.12 (יורם): הפאנלים של מלאי, רכש, מצבעה ויציאה בחלון ההזמנה הם למנהל בלבד. לקוח לא רואה אותם
    function adminNow() { try { return typeof isAdminAuthenticated !== 'undefined' && !!isAdminAuthenticated; } catch (e) { return false; } }
    function injectOrderPanel() {
        var ov = document.getElementById('largeOrderViewEditOverlay');
        if (!adminNow()) { var x = ov && ov.querySelector('#klilOrderPaint'); if (x) x.remove(); return; }
        if (!ov || ov.style.display === 'none' || !st.orderNo) return;
        var anchor = ov.querySelector('#largeOrdTotalsBar + .klil-price-note') || ov.querySelector('#largeOrdTotalsBar'); // 30.12: אחרי הערת המחיר, כדי שהיא לא תזוז כשהרשימות נטענות
        if (!anchor) return;
        var old = ov.querySelector('#klilOrderPaint');
        var html = orderPanelHtml(st.orderNo);
        if (old) { if (old.getAttribute('data-order') === st.orderNo && old.__html === html) return; old.remove(); }
        injectCss();
        var tmp = document.createElement('div');
        tmp.innerHTML = html;
        var el = tmp.firstChild;
        el.__html = html;
        anchor.parentNode.insertBefore(el, anchor.nextSibling);
    }
    function wrapOrderView() {
        var orig = window.openLargeOrderViewEditModal;
        if (typeof orig !== 'function' || orig.__klilPaint) return;
        var wrapped = function (orderNumber) {
            st.orderNo = String(orderNumber || '');
            var res = orig.apply(this, arguments);
            injectOrderPanel();
            refresh();
            return res;
        };
        Object.keys(orig).forEach(function (k) { if (!(k in wrapped)) wrapped[k] = orig[k]; });
        wrapped.__klilPaint = true;
        window.openLargeOrderViewEditModal = wrapped;
    }
    var obs = null;
    function watchOrderView() {
        if (obs || typeof MutationObserver !== 'function') return;
        // חלון ההזמנה מצייר את עצמו מחדש בכל שינוי, ולכן מחזירים את הרשימה כשהיא נעלמת
        obs = new MutationObserver(function () {
            var ov = document.getElementById('largeOrderViewEditOverlay');
            if (ov && !ov.querySelector('#klilOrderPaint')) injectOrderPanel();
        });
        obs.observe(document.body, { childList: true, subtree: true });
    }
    function renderAll() { renderTab(); injectOrderPanelForce(); renderDlg(); }
    function injectOrderPanelForce() {
        var ov = document.getElementById('largeOrderViewEditOverlay');
        var old = ov && ov.querySelector('#klilOrderPaint');
        if (old) old.remove();
        injectOrderPanel();
    }

    // ---------- חלונות שליחה וקליטה ----------
    function renderDlg() {
        var el = document.getElementById('klilPaintDlg');
        if (!st.dlg) { if (el) el.remove(); return; }
        injectCss();
        if (!el) {
            el = document.createElement('div');
            el.id = 'klilPaintDlg';
            el.onclick = function (e) { if (e.target === el && !st.busy) { st.dlg = null; renderDlg(); } };
            document.body.appendChild(el);
        }
        el.innerHTML = '<div class="box klil-paint">' + (st.dlg.kind === 'send' ? sendHtml() : recvHtml()) + '</div>';
    }
    function sendHtml() {
        var d = st.dlg, o = findOrder(d.orderNo), b = st.busy ? ' disabled' : '';
        var h = '<h3>🎨 שליחה למצבעה</h3><div class="p-bar">' +
            '<label>הזמנה <input list="klilPaintOrders" value="' + esc(d.orderNo) + '" onchange="KlilPaint.dlgSet(\'orderNo\',this.value)" style="width:120px"></label>' +
            '<datalist id="klilPaintOrders">' + orders().filter(canPaint).slice(-80).reverse().map(function (x) {
                return '<option value="' + esc(x.orderNumber) + '">' + esc(orderCustomer(x)) + '</option>';
            }).join('') + '</datalist>' +
            '<label>מצבעה <select onchange="KlilPaint.dlgSet(\'shop\',this.value)">' + st.shops.map(function (s) {
                return '<option value="' + esc(s.code) + '"' + (s.code === d.shop ? ' selected' : '') + '>' + esc(s.name) + ' (' + esc(s.code) + ')</option>';
            }).join('') + '</select></label></div>';
        if (!o) return h + '<div class="warn">' + (d.orderNo ? 'ההזמנה ' + esc(d.orderNo) + ' לא נמצאה במאגר.' : 'צריך לבחור הזמנה.') + '</div>' +
            '<div class="p-bar"><button class="p-btn" onclick="KlilPaint.close()">סגור</button></div>';
        if (orderClosed(o)) return h + '<div class="warn">ההזמנה ' + esc(o.orderNumber) + ' כבר סופקה. אי אפשר לשלוח אותה למצבעה.</div>' +
            '<div class="p-bar"><button class="p-btn" onclick="KlilPaint.close()">סגור</button></div>';
        var sent = sentPerLine(o.orderNumber), left = leftPerLine(o), tu = 0, tw = 0;
        if (!canPaint(o)) return h + '<div class="warn">כל השורות בהזמנה ' + esc(o.orderNumber) + ' כבר נשלחו למצבעה. אין מה לשלוח שוב.</div>' +
            '<div class="p-bar"><button class="p-btn" onclick="KlilPaint.close()">סגור</button></div>';
        h += '<div class="muted" style="margin-bottom:6px">לקוח: <b>' + esc(orderCustomer(o)) + '</b> · אפשר לשלוח רק חלק מהשורות או מהכמות</div>';
        h += '<div class="wrap"><table><thead><tr><th>פרופיל</th><th>צבע</th><th>אורך</th><th>בהזמנה</th><th>כבר נשלח</th><th>לשלוח עכשיו</th><th>משקל</th></tr></thead><tbody>';
        (o.items || []).forEach(function (it, i) {
            var q = num(d.qty[i]), w = num(it.qty) ? num(it.weight) * q / num(it.qty) : 0;
            tu += q; tw += w;
            h += '<tr><td><b>' + esc(it.cat || it.itemId || '') + '</b><div class="muted">' + esc(it.desc || '') + '</div></td>' +
                '<td><b>' + esc(it.color || o.defaultColor || '') + '</b></td><td>' + fmt(it.length || 6, 1) + ' מ׳</td><td>' + fmt(it.qty, 0) + '</td>' +
                '<td>' + fmt(sent[i] || 0, 0) + '</td>' +
                '<td>' + (num(left[i]) > 0 ? '<input type="number" min="0" max="' + num(left[i]) + '" step="1" value="' + esc(q) + '" style="width:80px" onchange="KlilPaint.dlgQty(' + i + ',this.value)">' : '✓ נשלח') + '</td>' +
                '<td>' + fmt(w, 1) + ' ק״ג</td></tr>';
        });
        h += '</tbody></table></div>';
        var over = (o.items || []).some(function (it, i) { return num(d.qty[i]) + num(sent[i]) > num(it.qty); });
        if (over) h += '<div class="warn">בחלק מהשורות מנסים לשלוח יותר ממה שנשאר. זה לא יישמר.</div>';
        h += '<div style="margin:10px 0"><label class="muted">הערה למצבעה</label><textarea rows="2" style="width:100%;box-sizing:border-box" onchange="KlilPaint.dlgSet(\'notes\',this.value)">' + esc(d.notes) + '</textarea></div>';
        h += '<div class="p-bar"><b>' + fmt(tu, 0) + ' מוטות · ' + fmt(r3(tw), 1) + ' ק״ג</b>' +
            '<button class="p-btn go" onclick="KlilPaint.doSend(false)"' + b + '>💾 שמור תעודה</button>' +
            '<button class="p-btn" onclick="KlilPaint.doSend(true)"' + b + '>🖨️ שמור והדפס</button>' +
            '<button class="p-btn" onclick="KlilPaint.close()"' + b + '>ביטול</button>' + (st.busy ? '<span class="muted">שומר…</span>' : '') + '</div>' +
            '<div class="muted">המלאי לא יורד: המוטות עוברים מ"גולמי" ל"במצבעה" עד שיחזרו.</div>';
        return h;
    }
    function recvHtml() {
        var d = st.dlg, x = byNumber(d.no), b = st.busy ? ' disabled' : '';
        if (!x) return '<div class="warn">התעודה לא נמצאה</div><button class="p-btn" onclick="KlilPaint.close()">סגור</button>';
        var h = '<h3>📥 קליטה מהמצבעה: ' + esc(x.dispatch_number) + '</h3><div class="muted" style="margin-bottom:8px">' + esc(x.shop_name || '') +
            ' · הזמנה ' + esc(x.order_number || '') + ' · ' + esc(x.customer_name || '') + '</div>';
        h += '<div class="wrap"><table><thead><tr><th>פרופיל</th><th>צבע</th><th>נשלח</th><th>כבר התקבל</th><th>מתקבל עכשיו</th><th>משקל מחושב</th><th>משקל בפועל</th></tr></thead><tbody>';
        var split = splitTotal(d), calcTot = 0;
        (x.items || []).forEach(function (it, i) {
            var left = Math.max(0, num(it.qty) - num(it.received));
            h += '<tr><td><b>' + esc(it.cat || it.itemId || '') + '</b><div class="muted">' + esc(it.desc || '') + ' · ' + fmt(it.length || 6, 1) + ' מ׳</div></td>' +
                '<td><b>' + esc(it.color || '') + '</b></td><td>' + fmt(it.qty, 0) + '</td><td>' + fmt(it.received, 0) + '</td>' +
                '<td>' + (left > 0 ? '<input type="number" min="0" max="' + left + '" step="1" value="' + esc(d.qty[i]) + '" style="width:80px" onchange="KlilPaint.dlgQty(' + i + ',this.value)">' : '✓') + '</td>' +
                '<td>' + fmt(calcKg(x, d, i), 1) + ' ק״ג</td>' +
                '<td>' + (split[i] > 0 ? '<b>' + fmt(split[i], 1) + ' ק״ג</b>' : '<span class="muted">–</span>') + '</td></tr>';
            calcTot += calcKg(x, d, i);
        });
        h += '</tbody></table></div>';
        var tot = num(d.total), gap = tot > 0 ? tot - calcTot : 0;
        h += '<div class="p-bar" style="margin-top:10px"><label><b>משקל בפועל כולל</b> <input type="number" min="0" step="0.1" value="' + esc(tot > 0 ? d.total : '') + '" placeholder="' + fmt(calcTot, 1) + '" style="width:100px" onchange="KlilPaint.dlgSet(\'total\',this.value)"> ק״ג</label>' +
            '<span class="muted">מחושב: ' + fmt(calcTot, 1) + ' ק״ג' + (tot > 0 ? ' · פער: ' + (gap > 0 ? '+' : '') + fmt(gap, 1) + ' ק״ג (' + (calcTot > 0 ? (gap > 0 ? '+' : '') + fmt(gap / calcTot * 100, 1) : '0') + '%)' : '') + '</span></div>';
        var ovr = overInfo(calcTot, tot);
        if (ovr) h += '<div class="warn" data-k="paint-over">חריגה במשקל: ' + esc(overText(ovr)) + '</div>';
        h += '<div class="p-bar" style="margin-top:10px">' +
            '<button class="p-btn go" onclick="KlilPaint.doReceive(false)"' + b + '>✅ קלוט את מה שמילאתי</button>' +
            '<button class="p-btn" onclick="KlilPaint.close()"' + b + '>ביטול</button>' + (st.busy ? '<span class="muted">שומר…</span>' : '') + '</div>' +
            '<div class="muted">המוטות שנקלטים עוברים במלאי ל"צבוע". המשקל הכולל מתחלק בין השורות לפי המשקל המחושב. בלי משקל כולל נרשם המשקל המחושב.</div>';
        return h;
    }

    window.KlilPaint = {
        canPaint: function (no) { var o = findOrder(no); return !!o && canPaint(o); },
        __init: true,
        refresh: refresh,
        // 23.12 עדכון חי: לא באמצע עריכה. כשחלון פתוח מחכים שייסגר
        _liveRefresh: function () { if (st.dlg || st.busy || st.loading) return false; refresh(); return true; },
        view: function (v) { st.view = v; renderTab(); },
        search: function (v) {
            st.q = v; renderTab();
            var i = document.querySelector('#mgrTabPaint .p-bar input[type=text]');
            if (i) { i.focus(); i.setSelectionRange(v.length, v.length); }
        },
        send: openSend,
        doSend: doSend,
        receive: openReceive,
        doReceive: doReceive,
        cancel: cancel,
        print: printNote,
        close: function () { if (!st.busy) { st.dlg = null; renderDlg(); } },
        dlgSet: function (k, v) {
            if (!st.dlg) return;
            if (k === 'orderNo') { openSend(v); return; }
            st.dlg[k] = v; renderDlg();
        },
        dlgQty: function (i, v) { if (st.dlg) { st.dlg.qty[i] = Math.max(0, Math.floor(num(v))); renderDlg(); } },
        dlgKg: function (i, v) { if (st.dlg) { st.dlg.kg[i] = num(v); renderDlg(); } },
        forOrder: function (no) { return rowsFor(no); },
        _overInfo: overInfo,
        _state: st
    };

    function boot() { wrapSwitch(); ensureTab(); wrapOrderView(); watchOrderView(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
    window.addEventListener('load', function () { setTimeout(boot, 0); });
})(window, document);
