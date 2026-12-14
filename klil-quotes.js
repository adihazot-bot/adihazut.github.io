// =========================================================================
// klil-quotes.js — הצעות מחיר (קליל גולן)
//  * לשונית "📝 הצעות מחיר" בממשק הניהול (מנהל בלבד).
//  * לכל הצעה מספר משלה (QT-####). נשמרת בשרת בטבלת quotes, דרך פונקציות שבודקות טוקן מנהל.
//  * "אשר והפוך להזמנה" יוצר הזמנה KG חדשה בשרת, מקשר בין שתיהן ונועל את ההצעה.
//  * המחיר בהצעה ננעל בהזמנה, גם אם מחירון הלקוח ישתנה אחר כך.
//  * בהמשך (כשתהיה חברת חשבוניות): תעודת משלוח וחשבונית ייווצרו מתוך ההזמנה.
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilQuotes && window.KlilQuotes.__init) return;

    var TOKEN_ADMIN = 'klil_auth_admin_token_v1';
    var VAT = 0.18;
    var WEIGHT_NOTE = 'המשקל בהצעה תיאורטי. החיוב לפי משקל בפועל בעת האספקה.';
    var STATUS = {
        'פתוחה': { cls: 'q-open', label: 'פתוחה' },
        'נשלחה': { cls: 'q-sent', label: 'נשלחה ללקוח' },
        'אושרה': { cls: 'q-ok', label: 'אושרה, הפכה להזמנה' },
        'נדחתה': { cls: 'q-no', label: 'נדחתה' },
        'בוטלה': { cls: 'q-no', label: 'בוטלה' }
    };
    var st = { rows: [], loaded: false, loading: false, error: '', filter: 'active', q: '', edit: null, busy: false };

    // ---------- עזרים ----------
    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
    function r2(v) { return Math.round(num(v) * 100) / 100; }
    function r3(v) { return Math.round(num(v) * 1000) / 1000; }
    function money(v) { return num(v).toLocaleString('he-IL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₪'; }
    function fmt(v, d) { return num(v).toLocaleString('he-IL', { maximumFractionDigits: d == null ? 2 : d }); }
    function dShort(v) { try { return new Date(v).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' }); } catch (e) { return ''; } }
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
        var m = { auth: 'צריך להתחבר שוב כמנהל', locked: 'ההצעה כבר הפכה להזמנה ולא ניתן לשנות אותה', not_found: 'ההצעה לא נמצאה', bad_input: 'חסרים נתונים' };
        return m[r && r.reason] || ((r && (r.detail || r.reason)) || 'שגיאה');
    }

    // ---------- קטלוג ולקוחות ----------
    // פרופיל שסומן "לא פעיל" לא מוצע בבחירה להצעה חדשה, אבל שורות קיימות עדיין מוצאות אותו
    function getProfiles(withInactive) {
        var rows = document.querySelectorAll('.item-row');
        var out = [];
        for (var i = 0; i < rows.length; i++) {
            var d = rows[i].dataset || {};
            if (!d.id) continue;
            if (!withInactive && d.inactive === '1') continue;
            var img = rows[i].querySelector('img');
            out.push({ id: String(d.id), desc: d.desc || '', cat: d.cat || '', weight6: parseFloat(d.weight) || 0, img: img ? img.getAttribute('src') : '' });
        }
        return out;
    }
    function profileById(id) {
        var list = getProfiles(true);
        for (var i = 0; i < list.length; i++) if (list[i].id === String(id)) return list[i];
        return null;
    }
    function findProfile(text) {
        var t = String(text || '').trim();
        if (!t) return null;
        var idPart = t.split(' - ')[0].replace(/^#/, '').trim();
        var p = profileById(idPart);
        if (p) return p;
        var low = t.toLowerCase(), list = getProfiles();
        for (var i = 0; i < list.length; i++) if (list[i].cat.toLowerCase() === low) return list[i];
        return null;
    }
    function customers() {
        try { return (typeof customersList !== 'undefined' && Array.isArray(customersList)) ? customersList.filter(function (c) { return !c.deleted && !c.deletedAt; }) : []; } catch (e) { return []; }
    }
    function findCustomer(q) {
        var user = String(q && q.customer_username || '').trim().toLowerCase();
        var biz = String(q && q.business_name || '').trim().toLowerCase();
        var list = customers();
        for (var i = 0; i < list.length; i++) {
            var c = list[i];
            if ((user && String(c.username || '').trim().toLowerCase() === user) || (biz && String(c.businessName || '').trim().toLowerCase() === biz)) return c;
        }
        return null;
    }
    // רשימת צבעים סגורה (14.12.2026). צבע ישן שלא ברשימה נשאר ומסומן "לא ברשימה"
    function colorSelect(value, emptyLabel, onchange, dis) {
        var KC = window.KlilColors, list = KC ? KC.list() : [];
        var v = String(value || '').trim(), hit = KC && v ? KC.find(v) : null;
        var sel = hit ? hit.name : v;
        var o = '<option value=""' + (v ? '' : ' selected') + '>' + esc(emptyLabel) + '</option>';
        if (v && !hit) o += '<option value="' + esc(v) + '" selected>' + esc(v) + ' (לא ברשימה)</option>';
        o += list.map(function (c) {
            return '<option value="' + esc(c.name) + '"' + (c.name === sel ? ' selected' : '') + '>' + esc(c.name) + ' · ' + esc(KC.groupLabel(c.group)) + '</option>';
        }).join('');
        return '<select style="max-width:190px" onchange="' + onchange + '"' + dis + '>' + o + '</select>';
    }
    function knownColors() {
        var dl = document.getElementById('klilColorList');
        var out = [];
        if (dl) Array.prototype.forEach.call(dl.options, function (o) { if (o.value) out.push(o.value); });
        if (!out.length) out = ['RAL 9016 לבן', 'RAL 9005 שחור', 'RAL 9006', 'RAL 7016', 'עץ', 'גולמי (מילפיניש)'];
        return out;
    }

    // ---------- תמחור שורה (אותו מנוע של ההזמנות) ----------
    function linePrice(it, cust, defColor, keepCode) {
        var manual = num(it.customUnitPrice);
        var probe = { itemId: it.itemId, cat: it.cat, desc: it.desc, color: it.color, length: it.length, qty: it.qty, weight: it.weight };
        if (keepCode) { probe.priceCode = it.priceCode; probe.unitType = it.unitType; probe.unitPrice = it.unitPrice; }
        if (manual > 0) probe.customUnitPrice = manual;
        try {
            if (typeof window.calculateOrderItemPricing === 'function') return window.calculateOrderItemPricing(probe, cust, defColor || 'לבן');
        } catch (e) {}
        var p = manual || num(it.unitPrice) || num(it.price);
        return { unitPrice: p, unitType: 'kg', unitLabel: '₪/ק״ג', lineSubtotal: r2(p * num(it.weight)), codeKey: '', displayCode: '' };
    }
    function recalc(q) {
        var cust = findCustomer(q), units = 0, kg = 0, sub = 0;
        var keep = !!(q.order_number || q.status === 'אושרה');
        (q.items || []).forEach(function (it) {
            var p = profileById(it.itemId);
            var w6 = p ? p.weight6 : (num(it.qty) && num(it.length) ? num(it.weight) / (num(it.qty) * num(it.length) / 6) : 0);
            it.weight = r3(w6 * num(it.qty) * (num(it.length) || 6) / 6);
            var pr = linePrice(it, cust, q.default_color, keep);
            it.unitPrice = pr.unitPrice; it.unitType = pr.unitType; it.priceCode = pr.codeKey || it.priceCode || '';
            it._line = pr.lineSubtotal; it._unitLabel = pr.unitLabel; it._code = pr.displayCode || '';
            units += num(it.qty); kg += it.weight; sub += pr.lineSubtotal;
        });
        q.total_units = units; q.total_weight = r3(kg);
        q.subtotal_before_vat = r2(sub); q.vat_amount = r2(sub * VAT); q.total_with_vat = r2(q.subtotal_before_vat + q.vat_amount);
        q._custFound = !!cust;
        return q;
    }
    function cleanForSave(q) {
        return {
            quote_number: q.quote_number || '',
            customer_username: q.customer_username || '', business_name: q.business_name || '',
            delivery_location: q.delivery_location || '', default_color: q.default_color || '',
            notes: q.notes || '', valid_until: q.valid_until || '',
            items: (q.items || []).filter(function (it) { return it.itemId && num(it.qty) > 0; }).map(function (it) {
                var o = { itemId: String(it.itemId), cat: it.cat || '', desc: it.desc || '', color: it.color || '', length: num(it.length) || 6,
                    qty: num(it.qty), weight: r3(it.weight), priceCode: it.priceCode || '', unitType: it.unitType || 'kg',
                    unitPrice: r2(it.unitPrice), note: it.note || '' };
                if (num(it.customUnitPrice) > 0) o.customUnitPrice = r2(it.customUnitPrice);
                return o;
            }),
            total_units: q.total_units, total_weight: q.total_weight,
            subtotal_before_vat: q.subtotal_before_vat, vat_amount: q.vat_amount, total_with_vat: q.total_with_vat
        };
    }
    function fromRow(row) {
        var q = JSON.parse(JSON.stringify(row || {}));
        q.items = (q.items || []).map(function (it) {
            if (!(num(it.unitPrice) > 0) && num(it.price) > 0) { it.unitPrice = num(it.price); it.customUnitPrice = num(it.price); }
            delete it.price;
            return it;
        });
        return q;
    }

    // ---------- טעינה ושמירה ----------
    async function refresh() {
        if (st.loading) return;
        st.loading = true; st.error = ''; render();
        var r = await rpc('klil_quotes_list', { p_token: token() });
        st.loading = false;
        if (r.ok) { st.rows = r.rows || []; st.loaded = true; } else st.error = reasonText(r);
        render();
    }
    async function save(silent) {
        if (!st.edit || st.busy) return null;
        var q = recalc(st.edit);
        if (!q.business_name) { toast('בחר לקוח להצעה', 'warning'); return null; }
        var body = cleanForSave(q);
        if (!body.items.length) { toast('הוסף לפחות שורה אחת עם כמות', 'warning'); return null; }
        st.busy = true; render();
        var r = await rpc('klil_quotes_save', { p_token: token(), p: body });
        st.busy = false;
        if (!r.ok) { toast('ההצעה לא נשמרה: ' + reasonText(r), 'error'); render(); return null; }
        st.edit = fromRow(r.row);
        upsertRow(r.row);
        if (!silent) toast('הצעה ' + r.row.quote_number + ' נשמרה', 'success');
        render();
        return r.row;
    }
    function upsertRow(row) {
        var i = st.rows.findIndex(function (x) { return x.quote_number === row.quote_number; });
        if (row.deleted_at) { if (i >= 0) st.rows.splice(i, 1); return; }
        if (i >= 0) st.rows[i] = row; else st.rows.unshift(row);
    }
    async function setStatus(status) {
        if (!st.edit || !st.edit.quote_number) return;
        if (status === 'מחק' && !confirm('למחוק את הצעה ' + st.edit.quote_number + '?')) return;
        st.busy = true; render();
        var r = await rpc('klil_quotes_set_status', { p_token: token(), p_quote: st.edit.quote_number, p_status: status });
        st.busy = false;
        if (!r.ok) { toast(reasonText(r), 'error'); render(); return; }
        upsertRow(r.row);
        st.edit = status === 'מחק' ? null : fromRow(r.row);
        render();
    }
    async function convert() {
        if (!st.edit) return;
        var q = recalc(st.edit);
        var msg = 'להפוך את ההצעה להזמנה?\n\n' + (q.business_name || '') + '\n' + fmt(q.total_weight, 1) + ' ק״ג, ' + money(q.total_with_vat) +
            ' כולל מע״מ\n\nתיפתח הזמנה חדשה בסטטוס "לא טופל", וההצעה תינעל לשינויים.';
        if (!confirm(msg)) return;
        var saved = await save(true); // שומרים קודם כל שינוי אחרון
        if (!saved) return;
        st.busy = true; render();
        var r = await rpc('klil_quotes_convert', { p_token: token(), p_quote: saved.quote_number });
        st.busy = false;
        if (!r.ok) { toast('לא הפכה להזמנה: ' + reasonText(r), 'error'); render(); return; }
        toast('נפתחה הזמנה ' + r.order_number + ' מהצעה ' + saved.quote_number, 'success');
        await refresh();
        var row = st.rows.find(function (x) { return x.quote_number === saved.quote_number; });
        st.edit = row ? fromRow(row) : null;
        render();
        try { if (window.KlilAuth && typeof window.KlilAuth.refresh === 'function') window.KlilAuth.refresh(); } catch (e) {}
    }

    // ---------- עריכה ----------
    function newQuote() {
        st.edit = { quote_number: '', status: 'פתוחה', customer_username: '', business_name: '', delivery_location: '', default_color: '', notes: '', valid_until: '', items: [] };
        addLine(); render();
    }
    function open(qn) {
        var row = st.rows.find(function (x) { return x.quote_number === qn; });
        if (row) { st.edit = fromRow(row); render(); }
    }
    function locked() { return !!(st.edit && (st.edit.order_number || st.edit.status === 'אושרה')); }
    function addLine() {
        if (!st.edit || locked()) return;
        st.edit.items.push({ itemId: '', cat: '', desc: '', color: st.edit.default_color || '', length: 6, qty: '', weight: 0, note: '' });
        render();
    }
    function delLine(i) { if (!locked()) { st.edit.items.splice(i, 1); render(); } }
    function setField(k, v) {
        if (!st.edit || locked()) return;
        st.edit[k] = v;
        if (k === 'business_name') {
            var c = customers().find(function (x) { return String(x.businessName || '') === v; });
            if (c) { st.edit.customer_username = c.username || ''; if (!st.edit.delivery_location) st.edit.delivery_location = c.deliveryLocation || ''; }
            else st.edit.customer_username = '';
        }
        if (k === 'default_color') st.edit.items.forEach(function (it) { if (!it.color) it.color = v; });
        render();
    }
    function setLine(i, k, v) {
        if (!st.edit || locked()) return;
        var it = st.edit.items[i];
        if (!it) return;
        if (k === 'profile') {
            var p = findProfile(v);
            if (!p) { toast('הפרופיל לא נמצא בקטלוג', 'warning'); render(); return; }
            var prow = document.querySelector('.item-row[data-id="' + String(p.id).replace(/"/g, '') + '"]');
            if (prow && prow.dataset.inactive === '1' && String(it.itemId) !== String(p.id)) { toast('⏸️ פרופיל ' + p.id + ' סומן כלא פעיל. בחר את הפרופיל שנפתח במקומו.', 'warning'); render(); return; }
            it.itemId = p.id; it.cat = p.cat; it.desc = p.desc;
        } else if (k === 'customUnitPrice') {
            it.customUnitPrice = num(v) > 0 ? num(v) : '';
        } else it[k] = (k === 'qty' || k === 'length') ? num(v) : v;
        render();
    }

    // ---------- הדפסה / תמונה ללקוח ----------
    function printQuote() {
        if (!st.edit) return;
        var q = recalc(st.edit);
        var logo = (document.querySelector('img[src*="klil-logo-header"]') || {}).src || 'klil-logo-header.png';
        var rows = (q.items || []).filter(function (it) { return it.itemId; }).map(function (it) {
            var p = profileById(it.itemId) || {};
            return '<tr><td class="im">' + (p.img ? '<img src="' + esc(p.img) + '">' : '') + '</td>' +
                '<td><b>' + esc((it.cat + ' ' + it.desc).trim()) + '</b><div class="clr">צבע ' + esc(it.color || q.default_color || '') + '</div>' +
                '<div class="sm">אורך ' + fmt(it.length || 6) + ' מ׳' + (it.note ? ' · ' + esc(it.note) : '') + '</div></td>' +
                '<td>' + fmt(it.qty, 0) + ' מוטות<div class="sm">' + fmt(it.weight, 2) + ' ק״ג</div></td>' +
                '<td>' + fmt(it.unitPrice, 2) + '<div class="sm">' + esc(it._unitLabel || '₪/ק״ג') + '</div></td>' +
                '<td><b>' + money(it._line) + '</b></td></tr>';
        }).join('');
        var html = '<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="UTF-8"><title>הצעת מחיר ' + esc(q.quote_number || 'טיוטה') + '</title><style>' +
            'body{font-family:Segoe UI,Tahoma,Arial,sans-serif;color:#111b21;margin:0;padding:24px;max-width:820px;margin:auto}' +
            '.hd{background:#002349;color:#fff;padding:18px 24px;display:flex;justify-content:space-between;align-items:center;border-bottom:6px solid #f5a243}' +
            '.hd h1{margin:0;font-size:30px}.hd img{height:48px;background:#fff;border-radius:6px;padding:3px}' +
            'h2{color:#002349;margin:22px 0 4px;font-size:30px}.meta{color:#667781;font-size:14px}' +
            'table{width:100%;border-collapse:collapse;margin-top:16px}th{background:#f0f2f5;color:#667781;text-align:right;padding:8px}' +
            'td{padding:10px 8px;border-bottom:1px solid #e9edef;vertical-align:middle}.im img{width:110px;max-height:70px;object-fit:contain}' +
            '.clr{font-weight:bold;margin-top:3px}.sm{color:#667781;font-size:13px}.tot td{border:none;padding:4px 8px}' +
            '.grand td{font-size:22px;color:#002349;font-weight:bold;border-top:3px solid #f5a243}.note{color:#667781;font-size:13px;margin-top:18px}' +
            '@media print{.noprint{display:none}body{padding:0}}</style></head><body>' +
            '<div class="hd"><h1>קליל גולן</h1><img src="' + esc(logo) + '" onerror="this.remove()"></div>' +
            '<h2>הצעת מחיר' + (q.quote_number ? ' ' + esc(q.quote_number) : '') + '</h2>' +
            '<div class="meta">תאריך: ' + dShort(q.created_at || Date.now()) + (q.valid_until ? ' · בתוקף עד ' + dShort(q.valid_until) : '') + '</div>' +
            '<div style="margin-top:10px;font-size:18px">לכבוד: <b>' + esc(q.business_name) + '</b></div>' +
            (q.delivery_location ? '<div class="meta">כתובת אספקה: ' + esc(q.delivery_location) + '</div>' : '') +
            '<table><thead><tr><th></th><th>פריט</th><th>כמות</th><th>מחיר</th><th>סה״כ</th></tr></thead><tbody>' + rows + '</tbody></table>' +
            '<table class="tot"><tr><td>סה״כ לפני מע״מ</td><td style="text-align:left">' + money(q.subtotal_before_vat) + '</td></tr>' +
            '<tr><td>מע״מ 18%</td><td style="text-align:left">' + money(q.vat_amount) + '</td></tr>' +
            '<tr class="grand"><td>סה״כ לתשלום</td><td style="text-align:left">' + money(q.total_with_vat) + '</td></tr></table>' +
            (q.notes ? '<div class="note">' + esc(q.notes) + '</div>' : '') +
            '<div class="note">' + WEIGHT_NOTE + '</div>' +
            '<div class="noprint" style="margin-top:20px"><button onclick="window.print()" style="padding:10px 18px;font-size:16px">🖨️ הדפס / שמור PDF</button></div>' +
            '</body></html>';
        var w = window.open('', '_blank');
        if (!w) { toast('הדפדפן חסם חלון חדש. אפשר חלונות קופצים לאתר', 'warning'); return; }
        w.document.open(); w.document.write(html); w.document.close();
    }

    // ---------- תצוגה ----------
    function injectCss() {
        if (document.getElementById('klilQuotesCss')) return;
        var s = document.createElement('style');
        s.id = 'klilQuotesCss';
        s.textContent = [
            '#mgrTabQuotes{padding:4px 8px 24px;direction:rtl;flex:1 1 0%;min-height:0;overflow-y:auto;box-sizing:border-box}',
            '#mgrTabQuotes .q-act{position:sticky;top:0;z-index:6;background:#f1f5f9;padding:8px 0;border-bottom:1px solid #cbd5e1}',
            '#mgrTabQuotes .q-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}',
            '#mgrTabQuotes .q-btn{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:7px 12px;font-size:0.88rem;cursor:pointer;color:#0f172a}',
            '#mgrTabQuotes .q-btn.on,#mgrTabQuotes .q-btn.pri{background:#002060;color:#fff;border-color:#002060;font-weight:bold}',
            '#mgrTabQuotes .q-btn.go{background:#15803d;color:#fff;border-color:#15803d;font-weight:bold}',
            '#mgrTabQuotes .q-btn.del{color:#b91c1c;border-color:#fecaca}',
            '#mgrTabQuotes .q-btn[disabled]{opacity:.5;cursor:default}',
            '#mgrTabQuotes input,#mgrTabQuotes select,#mgrTabQuotes textarea{padding:6px 8px;border:1px solid #94a3b8;border-radius:7px;font-size:0.9rem;font-family:inherit}',
            '#mgrTabQuotes table{width:100%;border-collapse:collapse;font-size:0.87rem;background:#fff}',
            '#mgrTabQuotes th{background:#002060;color:#fff;padding:7px 6px;text-align:right;white-space:nowrap}',
            '#mgrTabQuotes td{padding:6px;border-bottom:1px solid #eef2f7;vertical-align:middle}',
            '#mgrTabQuotes tr.clk{cursor:pointer}#mgrTabQuotes tr.clk:hover{background:#f8fafc}',
            '#mgrTabQuotes .badge{border-radius:10px;padding:2px 9px;font-size:0.78rem;white-space:nowrap}',
            '#mgrTabQuotes .q-open{background:#e0e7ff;color:#1e3a8a}#mgrTabQuotes .q-sent{background:#fef3c7;color:#92400e}',
            '#mgrTabQuotes .q-ok{background:#dcfce7;color:#166534}#mgrTabQuotes .q-no{background:#f1f5f9;color:#64748b}',
            '#mgrTabQuotes .card{background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:12px;margin-bottom:12px}',
            '#mgrTabQuotes .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}',
            '#mgrTabQuotes label{display:block;font-size:0.8rem;color:#475569;margin-bottom:3px}',
            '#mgrTabQuotes .grid input,#mgrTabQuotes .grid select{width:100%;box-sizing:border-box}',
            '#mgrTabQuotes .tots{display:flex;gap:18px;flex-wrap:wrap;justify-content:flex-end;font-size:0.95rem;margin-top:10px}',
            '#mgrTabQuotes .tots b{color:#002060;font-size:1.15rem}',
            '#mgrTabQuotes .warn{background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;border-radius:8px;padding:7px 10px;font-size:0.85rem;margin:8px 0}',
            '#mgrTabQuotes .ok{background:#f0fdf4;border:1px solid #bbf7d0;color:#166534;border-radius:8px;padding:8px 10px;margin:8px 0}',
            '#mgrTabQuotes .empty{padding:18px;text-align:center;color:#64748b}',
            '#mgrTabQuotes .wrap{overflow-x:auto}'
        ].join('\n');
        document.head.appendChild(s);
    }
    function ensureUi() {
        var bar = document.querySelector('#profileManagerOverlay .mgr-tabs');
        var body = document.querySelector('#profileManagerOverlay .mgr-modal-body');
        if (!bar || !body) return false;
        injectCss();
        if (!document.getElementById('mgrTabQuotesBtn')) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.id = 'mgrTabQuotesBtn';
            btn.className = 'mgr-tab-btn';
            btn.textContent = '📝 הצעות מחיר';
            btn.onclick = function () { window.switchMgrTab('quotes'); };
            var after = document.getElementById('mgrTabOrdersBtn');
            if (after && after.parentNode === bar) bar.insertBefore(btn, after.nextSibling);
            else bar.appendChild(btn);
        }
        if (!document.getElementById('mgrTabQuotes')) {
            var div = document.createElement('div');
            div.id = 'mgrTabQuotes';
            div.style.display = 'none';
            body.appendChild(div);
        }
        return true;
    }
    function showTab() {
        if (!ensureUi()) return;
        var body = document.querySelector('#profileManagerOverlay .mgr-modal-body');
        Array.prototype.forEach.call(body.children, function (ch) { if (ch.id !== 'mgrTabQuotes') ch.style.display = 'none'; });
        document.querySelectorAll('#profileManagerOverlay .mgr-tab-btn').forEach(function (b) { b.classList.remove('active'); });
        document.querySelectorAll('.active-header-tab').forEach(function (b) { b.classList.remove('active-header-tab'); });
        document.body.classList.remove('admin-chat-tab-open');
        document.getElementById('mgrTabQuotesBtn').classList.add('active');
        document.getElementById('mgrTabQuotes').style.display = 'block';
        render();
        if (!st.loaded) refresh();
    }
    function wrapSwitch() {
        var orig = window.switchMgrTab;
        if (typeof orig !== 'function' || orig.__klilQuotes) return;
        var wrapped = function (tab) {
            if (tab === 'quotes') { showTab(); return; }
            var el = document.getElementById('mgrTabQuotes');
            if (el) el.style.display = 'none';
            var b = document.getElementById('mgrTabQuotesBtn');
            if (b) b.classList.remove('active');
            var res = orig.apply(this, arguments);
            ensureUi();
            return res;
        };
        wrapped.__klilQuotes = true;
        // שומרים על עטיפות קודמות (למשל ניתוח מכירות)
        Object.keys(orig).forEach(function (k) { if (!(k in wrapped)) wrapped[k] = orig[k]; });
        window.switchMgrTab = wrapped;
    }

    function badge(s) { var m = STATUS[s] || { cls: 'q-no', label: s || '' }; return '<span class="badge ' + m.cls + '">' + esc(m.label) + '</span>'; }

    function renderList() {
        if (st.gp) return renderGeneral();
        var h = '<div class="q-bar"><button class="q-btn pri" onclick="KlilQuotes.new()">➕ הצעה חדשה</button><button class="q-btn" onclick="KlilQuotes.gpOpen()">📏 מחירון כללי</button>' +
            ['active:פתוחות ונשלחו', 'approved:אושרו', 'closed:נדחו / בוטלו', 'all:הכול'].map(function (x) {
                var p = x.split(':'); return '<button class="q-btn' + (st.filter === p[0] ? ' on' : '') + '" onclick="KlilQuotes.filter(\'' + p[0] + '\')">' + p[1] + '</button>';
            }).join('') +
            '<input type="text" placeholder="🔍 מספר הצעה, לקוח או הזמנה" value="' + esc(st.q) + '" oninput="KlilQuotes.search(this.value)" style="min-width:220px">' +
            '<button class="q-btn" onclick="KlilQuotes.refresh()">🔄 רענן</button></div>';
        if (st.loading) return h + '<div class="empty">טוען הצעות…</div>';
        if (st.error) return h + '<div class="warn">' + esc(st.error) + '</div>';
        var q = st.q.trim().toLowerCase();
        var rows = st.rows.filter(function (r) {
            if (st.filter === 'active' && !(r.status === 'פתוחה' || r.status === 'נשלחה')) return false;
            if (st.filter === 'approved' && r.status !== 'אושרה') return false;
            if (st.filter === 'closed' && !(r.status === 'נדחתה' || r.status === 'בוטלה')) return false;
            if (q && [r.quote_number, r.business_name, r.order_number].join(' ').toLowerCase().indexOf(q) === -1) return false;
            return true;
        });
        // כמה הצעות נסגרו (מכל ההצעות שכבר הוכרעו)
        var decided = st.rows.filter(function (r) { return ['אושרה', 'נדחתה', 'בוטלה'].indexOf(r.status) !== -1; });
        var won = decided.filter(function (r) { return r.status === 'אושרה'; }).length;
        if (decided.length) h += '<div style="font-size:0.85rem;color:#475569;margin-bottom:8px">אחוז סגירה: <b>' + Math.round(won / decided.length * 100) + '%</b> (' + won + ' מתוך ' + decided.length + ' הצעות שהוכרעו)</div>';
        if (!rows.length) return h + '<div class="empty">אין הצעות להצגה</div>';
        h += '<div class="wrap"><table><thead><tr><th>הצעה</th><th>תאריך</th><th>לקוח</th><th>משקל</th><th>סה״כ כולל מע״מ</th><th>סטטוס</th><th>הזמנה</th></tr></thead><tbody>';
        rows.forEach(function (r) {
            h += '<tr class="clk" onclick="KlilQuotes.open(\'' + esc(r.quote_number) + '\')"><td><b>' + esc(r.quote_number) + '</b></td><td>' + dShort(r.created_at) + '</td>' +
                '<td>' + esc(r.business_name) + '</td><td>' + fmt(r.total_weight, 1) + ' ק״ג</td><td>' + money(r.total_with_vat) + '</td>' +
                '<td>' + badge(r.status) + '</td><td>' + (r.order_number ? '<b>' + esc(r.order_number) + '</b>' : '–') + '</td></tr>';
        });
        return h + '</tbody></table></div>';
    }

    function renderEdit() {
        var q = recalc(st.edit), lock = locked(), dis = lock || st.busy ? ' disabled' : '';
        var h = '<div class="q-bar"><button class="q-btn" onclick="KlilQuotes.back()">→ חזרה לרשימה</button>' +
            '<b style="font-size:1.1rem;color:#002060">' + (q.quote_number ? 'הצעת מחיר ' + esc(q.quote_number) : 'הצעת מחיר חדשה') + '</b> ' + (q.quote_number ? badge(q.status) : '') + '</div>';
        h += actionBar(q, lock);
        if (lock) h += '<div class="ok">✅ ההצעה אושרה והפכה להזמנה <b>' + esc(q.order_number || '') + '</b>. היא נעולה לשינויים. שינויים נעשים מעכשיו בהזמנה.</div>';
        if (!lock && q.business_name && !q._custFound) h += '<div class="warn">הלקוח לא נמצא ברשימת הלקוחות, אז אין מחירון אוטומטי. הזן מחיר ידני בכל שורה.</div>';

        var custOpts = customers().map(function (c) { return '<option value="' + esc(c.businessName || '') + '">' + esc(c.username || '') + '</option>'; }).join('');
        var profOpts = getProfiles().map(function (p) { return '<option value="' + esc(p.id + ' - ' + p.desc) + '">' + esc(p.cat) + '</option>'; }).join('');
        var colorOpts = knownColors().map(function (c) { return '<option value="' + esc(c) + '">'; }).join('');
        h += '<datalist id="klilQCust">' + custOpts + '</datalist><datalist id="klilQProf">' + profOpts + '</datalist><datalist id="klilQColor">' + colorOpts + '</datalist>';

        h += '<div class="card grid">' +
            '<div><label>לקוח</label><input list="klilQCust" value="' + esc(q.business_name) + '" onchange="KlilQuotes.set(\'business_name\',this.value)"' + dis + '></div>' +
            '<div><label>כתובת אספקה</label><input value="' + esc(q.delivery_location) + '" onchange="KlilQuotes.set(\'delivery_location\',this.value)"' + dis + '></div>' +
            '<div><label>צבע ברירת מחדל</label>' + colorSelect(q.default_color, 'בחר צבע', "KlilQuotes.set('default_color',this.value)", dis) + '</div>' +
            '<div><label>בתוקף עד</label><input type="date" value="' + esc(q.valid_until || '') + '" onchange="KlilQuotes.set(\'valid_until\',this.value)"' + dis + '></div>' +
            '</div>';

        h += '<div class="card wrap"><table><thead><tr><th>פרופיל</th><th>צבע</th><th>אורך</th><th>מוטות</th><th>משקל</th><th>מחיר</th><th>סה״כ</th><th></th></tr></thead><tbody>';
        q.items.forEach(function (it, i) {
            var pLabel = it.itemId ? (it.itemId + ' - ' + (it.desc || '')) : '';
            h += '<tr><td><input list="klilQProf" value="' + esc(pLabel) + '" placeholder="מספר או שם פרופיל" style="min-width:190px" onchange="KlilQuotes.line(' + i + ',\'profile\',this.value)"' + dis + '>' +
                (it.cat ? '<div style="font-size:0.75rem;color:#64748b">' + esc(it.cat) + '</div>' : '') + '</td>' +
                '<td>' + colorSelect(it.color, q.default_color ? 'כמו ברירת המחדל' : 'בחר צבע', "KlilQuotes.line(" + i + ",'color',this.value)", dis) + '</td>' +
                '<td><select onchange="KlilQuotes.line(' + i + ',\'length\',this.value)"' + dis + '>' + [5, 6, 7, 8].map(function (l) { return '<option value="' + l + '"' + (num(it.length || 6) === l ? ' selected' : '') + '>' + l + ' מ׳</option>'; }).join('') + '</select></td>' +
                '<td><input type="number" min="0" step="1" value="' + esc(it.qty) + '" style="width:80px" onchange="KlilQuotes.line(' + i + ',\'qty\',this.value)"' + dis + '></td>' +
                '<td>' + fmt(it.weight, 2) + ' ק״ג</td>' +
                '<td><input type="number" min="0" step="0.1" value="' + esc(num(it.customUnitPrice) > 0 ? it.customUnitPrice : '') + '" placeholder="' + esc(fmt(it.unitPrice, 2)) + '" title="ריק = לפי מחירון הלקוח" style="width:80px" onchange="KlilQuotes.line(' + i + ',\'customUnitPrice\',this.value)"' + dis + '>' +
                '<div style="font-size:0.72rem;color:#64748b">' + esc(it._unitLabel || '') + (it._code ? ' · ' + esc(it._code) : '') + (num(it.customUnitPrice) > 0 ? ' · ידני' : '') + (it.itemId && !(num(it.unitPrice) > 0) ? '<div style="color:#b91c1c;font-weight:bold">אין מחיר</div>' : '') + '</div></td>' +
                '<td><b>' + money(it._line) + '</b></td>' +
                '<td>' + (lock ? '' : '<button class="q-btn del" onclick="KlilQuotes.delLine(' + i + ')" title="מחק שורה">✕</button>') + '</td></tr>';
        });
        h += '</tbody></table>' + (lock ? '' : '<button class="q-btn" style="margin-top:8px" onclick="KlilQuotes.addLine()">➕ שורה</button>');
        h += '<div class="tots"><span>' + fmt(q.total_units, 0) + ' מוטות</span><span>' + fmt(q.total_weight, 1) + ' ק״ג</span>' +
            '<span>לפני מע״מ ' + money(q.subtotal_before_vat) + '</span><span>מע״מ ' + money(q.vat_amount) + '</span><span>סה״כ <b>' + money(q.total_with_vat) + '</b></span></div></div>';

        h += '<div class="card"><label>הערות ללקוח</label><textarea rows="2" style="width:100%;box-sizing:border-box" onchange="KlilQuotes.set(\'notes\',this.value)"' + dis + '>' + esc(q.notes || '') + '</textarea>' +
            '<div style="font-size:0.78rem;color:#64748b;margin-top:4px">' + WEIGHT_NOTE + '</div></div>';

        return h;
    }
    function actionBar(q, lock) {
        var b = st.busy ? ' disabled' : '';
        var a = '<div class="q-bar q-act">';
        if (!lock) {
            a += '<button class="q-btn pri" onclick="KlilQuotes.save()"' + b + '>💾 שמור הצעה</button>';
            a += '<button class="q-btn go" onclick="KlilQuotes.convert()"' + b + '>✅ אשר והפוך להזמנה</button>';
        }
        a += '<button class="q-btn" onclick="KlilQuotes.print()">🖨️ הדפסה / PDF ללקוח</button>';
        if (!lock && q.quote_number) {
            if (q.status !== 'נשלחה') a += '<button class="q-btn" onclick="KlilQuotes.status(\'נשלחה\')"' + b + '>📤 סמן שנשלחה</button>';
            if (q.status !== 'נדחתה') a += '<button class="q-btn" onclick="KlilQuotes.status(\'נדחתה\')"' + b + '>👎 הלקוח דחה</button>';
            if (q.status === 'נדחתה' || q.status === 'בוטלה') a += '<button class="q-btn" onclick="KlilQuotes.status(\'פתוחה\')"' + b + '>↩️ פתח מחדש</button>';
            a += '<button class="q-btn del" onclick="KlilQuotes.status(\'מחק\')"' + b + '>🗑️ מחק</button>';
        }
        if (st.busy) a += '<span style="color:#64748b">שומר…</span>';
        return a + '</div>';
    }


    // ---------- מחירון כללי: מחיר אחד למטר לכל הלקוחות ----------
    function renderGeneral() {
        var KC = window.KlilColors, rows = KC ? KC.general() : [];
        var h = '<div class="q-bar"><button class="q-btn" onclick="KlilQuotes.gpClose()">→ חזרה לרשימה</button><b style="font-size:1.1rem;color:#002060">📏 מחירון כללי</b></div>' +
            '<div class="card" style="font-size:0.85rem;color:#475569">מחיר אחד למטר לכל הלקוחות. בהצעה ובהזמנה: מחיר למטר × אורך × כמות. פרופיל שנמצא כאן לא נלקח מהמחירון של הלקוח.</div>';
        h += '<div class="card wrap"><table><thead><tr><th>פרופיל</th><th>מחיר למטר</th><th>הערה</th><th></th></tr></thead><tbody>';
        if (!rows.length) h += '<tr><td colspan="4" class="empty">אין עדיין פרופילים במחירון הכללי</td></tr>';
        rows.forEach(function (r) {
            var p = profileById(r.profile_id) || {};
            h += '<tr><td><b>' + esc(r.cat || p.cat || '') + '</b> ' + esc(p.desc || '') + '<div style="font-size:0.75rem;color:#64748b">' + esc(r.profile_id) + '</div></td>' +
                '<td><b>' + fmt(r.price_per_m, 2) + ' ₪</b></td><td>' + esc(r.note || '') + '</td>' +
                '<td><button class="q-btn del" onclick="KlilQuotes.gpDel(\'' + esc(r.profile_id) + '\')">מחק</button></td></tr>';
        });
        var profOpts = getProfiles().map(function (p) { return '<option value="' + esc(p.id + ' - ' + p.desc) + '">' + esc(p.cat) + '</option>'; }).join('');
        h += '</tbody></table></div><div class="card grid"><datalist id="klilGpProf">' + profOpts + '</datalist>' +
            '<div><label>פרופיל</label><input id="klilGpProfIn" list="klilGpProf" placeholder="מספר או שם פרופיל"></div>' +
            '<div><label>מחיר למטר (₪)</label><input id="klilGpPrice" type="number" min="0" step="0.1"></div>' +
            '<div><label>הערה</label><input id="klilGpNote"></div>' +
            '<div style="align-self:end"><button class="q-btn pri" onclick="KlilQuotes.gpSave()">שמור</button></div></div>';
        return h;
    }
    async function gpSave() {
        var p = findProfile((document.getElementById('klilGpProfIn') || {}).value);
        var price = num((document.getElementById('klilGpPrice') || {}).value);
        var note = ((document.getElementById('klilGpNote') || {}).value || '').trim();
        if (!p) { toast('בחר פרופיל מהרשימה', 'warning'); return; }
        if (!(price > 0)) { toast('הזן מחיר למטר', 'warning'); return; }
        var r = await window.KlilColors.saveGeneral(p.id, price, note);
        if (r && r.ok) toast('נשמר: ' + (p.cat || p.id) + ' ' + fmt(price, 2) + ' ₪ למטר', 'success'); else toast(reasonText(r), 'error');
        render();
    }
    async function gpDel(id) {
        var p = profileById(id) || {};
        var name = (p.cat ? p.cat + ' ' : '') + (p.desc || id);
        if (!window.confirm('למחוק את ' + name + ' מהמחירון הכללי? אחרי המחיקה המחיר שלו יילקח מהמחירון של כל לקוח.')) return;
        var r = await window.KlilColors.deleteGeneral(id);
        if (r && r.ok) toast('נמחק מהמחירון הכללי: ' + name, 'success'); else toast(reasonText(r), 'error');
        render();
    }
    window.addEventListener('klil-colors-changed', function () { render(); });

    function render() {
        var root = document.getElementById('mgrTabQuotes');
        if (!root || root.style.display === 'none') return;
        // החלון של הניהול נגלל בפנים: שומרים את מיקום הגלילה כדי שהמסך לא יקפוץ בכל שינוי
        var box = root;
        var y = box ? box.scrollTop : 0;
        root.innerHTML = st.edit ? renderEdit() : renderList();
        if (box) box.scrollTop = y;
    }

    window.KlilQuotes = {
        __init: true,
        refresh: refresh,
        new: newQuote,
        open: open,
        back: function () { st.edit = null; render(); },
        gpOpen: function () { st.gp = true; if (window.KlilColors) window.KlilColors.loadGeneral().then(render); render(); },
        gpClose: function () { st.gp = false; render(); },
        gpSave: gpSave,
        gpDel: gpDel,
        filter: function (f) { st.filter = f; render(); },
        search: function (v) { st.q = v; render(); var i = document.querySelector('#mgrTabQuotes .q-bar input[type=text]'); if (i) { i.focus(); i.setSelectionRange(v.length, v.length); } },
        set: setField,
        line: setLine,
        addLine: addLine,
        delLine: delLine,
        save: function () { return save(false); },
        status: setStatus,
        convert: convert,
        print: printQuote,
        _state: st
    };

    function boot() { wrapSwitch(); ensureUi(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
    window.addEventListener('load', function () { setTimeout(function () { wrapSwitch(); ensureUi(); }, 0); });
})(window, document);
