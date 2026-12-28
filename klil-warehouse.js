// =========================================================================
// klil-warehouse.js — המחסן: "בניית מחסן", "מלאי לפי מיקום" ומחשבון חבילות (יורם 28.12.2026)
//  * כל חברה מגדירה את המקומות שלה: עץ חופשי (מחסן, קנטיליבר, מדף, גלריה, רצפה, חצר), בכל שם ובכל עומק.
//    שום מספר של מחסן מסוים לא כתוב כאן. העמודות, החיפוש וחישוב המקום נבנים מההגדרה.
//  * המקום של מוט נרשם ביומן נפרד בשרת (stock_place_moves). הכמות במלאי לא משתנה לעולם מכאן.
//    "ללא מיקום" = מה שיש במלאי פחות מה שרשום במקומות.
//  * לכל מקום קוד קבוע (M000001) למדבקה עתידית. הוא לא משתנה כשמשנים שם או מעבירים.
//  * דורש בשרת: sql/warehouse_places_2026-12-28.sql
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilWarehouse) return;

    var S = { view: 'stock', mode: 'profile', cur: null, shelf: null, q: '', pq: '', div: '', unplacedOnly: false, emptyOnly: false,
        places: [], placed: [], stock: [], bundles: {}, loaded: false, loading: false, error: '', dlg: null, calc: null, drawn: 0 };
    var X = null;            // אינדקס שנבנה מהנתונים
    var CHUNK = 80;
    var KINDS = ['מחסן', 'קנטיליבר', 'מדף', 'גלריה', 'רצפה', 'חצר'];   // הצעות להקלדה בלבד. אפשר לכתוב כל שם
    var SIDES = ['א', 'ב', 'ג', 'ד'];

    // ---------- עזרים ----------
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
    function r2(v) { return Math.round(num(v) * 100) / 100; }
    function fmt(v, d) { return num(v).toLocaleString('he-IL', { maximumFractionDigits: d == null ? 2 : d }); }
    function signed(v) { return '<bdi dir="ltr">' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '</bdi>'; }
    function toast(m, t) { try { if (typeof showToast === 'function') showToast(m, t || 'info'); } catch (e) {} }
    function token() {
        var K = 'klil_auth_admin_token_v1';
        try { var v = window.sessionStorage.getItem(K); if (v) return v; } catch (e) {}
        try { return window.localStorage.getItem(K) || ''; } catch (e) { return ''; }
    }
    function nat(a, b) { return String(a).localeCompare(String(b), 'he', { numeric: true, sensitivity: 'base' }); }
    var REASONS = {
        auth: 'החיבור כמנהל פג. צא והיכנס שוב לממשק הניהול.', 'no-client': 'אין חיבור לשרת. בדוק את האינטרנט ונסה שוב.',
        'no-sql': 'מסכי המחסן עוד לא הותקנו בשרת.', name_required: 'צריך לכתוב סוג ושם.', dup_name: 'כבר יש שם כזה באותו מקום. בחר שם אחר.',
        bad_number: 'אחד המספרים לא תקין. מידות ומשקל צריכים להיות גדולים מ-0.', not_found: 'המקום לא נמצא. אולי הוא נמחק בינתיים.',
        changed: 'מישהו אחר שינה את המקום הזה בינתיים. סגור, פתח שוב ונסה.', side_in_use: 'יש סחורה בצד השני של המדף. קודם מעבירים אותה.',
        parent_not_found: 'המקום שבחרת לא נמצא.', parent_has_stock: 'במקום הזה כבר יש סחורה, ולכן אי אפשר לפתוח בתוכו מקומות. קודם מעבירים את הסחורה.',
        inside_itself: 'אי אפשר לשים מקום בתוך עצמו.', too_many: 'יותר מדי מקומות בבת אחת (עד 5,000).', empty: 'צריך לכתוב כמה ליצור.',
        has_stock: 'יש כאן סחורה, ולכן אי אפשר למחוק. קודם מעבירים אותה.', pick_inner_place: 'צריך לבחור מקום פנימי יותר, למשל מדף.',
        pick_side: 'צריך לבחור צד במדף.', same_place: 'זה אותו מקום.', bad_input: 'חסרים פרטים.'
    };
    function reason(r) {
        if (r && r.reason === 'not_enough') return 'אין שם כמות כזאת. אפשר להעביר עד ' + fmt(Math.max(0, num(r.have))) + ' מוטות.';
        return REASONS[r && r.reason] || (r && r.reason) || 'שגיאה לא ידועה';
    }
    async function rpc(name, args) {
        var c = window.supabaseClient;
        if (!c || typeof c.rpc !== 'function') return { ok: false, reason: 'no-client' };
        try {
            var res = await c.rpc(name, Object.assign({ p_token: token() }, args || {}));
            if (res.error) {
                var m = String(res.error.message || res.error.code || res.error);
                return { ok: false, reason: /could not find the function|pgrst202/i.test(m) ? 'no-sql' : m };
            }
            return res.data || { ok: false, reason: 'empty' };
        } catch (e) { return { ok: false, reason: String(e && e.message || e) }; }
    }

    // ---------- פרופילים מהקטלוג ----------
    var P = null, pCount = -1;
    function profs() {
        var rows = document.querySelectorAll('.item-row');
        if (P && pCount === rows.length) return P;
        P = { list: [], by: {} }; pCount = rows.length;
        for (var i = 0; i < rows.length; i++) {
            var d = rows[i].dataset || {};
            if (!d.id || P.by[d.id]) continue;
            var sku = d.cat || '';
            try { if (typeof window.getProfileBarcodeCode === 'function') sku = window.getProfileBarcodeCode(d.id, sku) || sku; } catch (e) {}
            var p = { id: String(d.id), desc: d.desc || '', sku: sku, w6: parseFloat(d.weight) || 0, div: d.division || 'pergola' };
            P.list.push(p); P.by[p.id] = p;
        }
        return P;
    }
    function prof(id) { return profs().by[id] || { id: String(id), desc: (X && X.desc[id]) || '', sku: '', w6: 0, div: 'pergola' }; }
    function pName(p) { return p.sku || p.id; }
    function pText(p) { return pName(p) + ' - ' + p.desc; }
    function findProf(t) {
        t = String(t || '').trim().toLowerCase(); if (!t) return null;
        var head = t.split(' - ')[0].trim(), L = profs().list;
        for (var i = 0; i < L.length; i++) if (String(L[i].sku).toLowerCase() === head || pText(L[i]).toLowerCase() === t) return L[i];
        return profs().by[head] || null;
    }
    function barKg(p, len) { return p.w6 * num(len) / 6; }
    function stateText(st, color) { return st === 'raw' ? 'גולמי' : 'צבוע' + (color ? ' ' + color : ''); }
    function lenText(l) { return fmt(l) + ' מ׳'; }

    // ---------- אינדקס ----------
    function build() {
        var by = {}, kids = {}, leaves = [];
        S.places.forEach(function (p) { by[p.id] = p; });
        S.places.forEach(function (p) { var k = p.parentId && by[p.parentId] ? p.parentId : 0; (kids[k] || (kids[k] = [])).push(p); });
        Object.keys(kids).forEach(function (k) { kids[k].sort(function (a, b) { return a.sort - b.sort || nat(a.name, b.name); }); });
        var kinds = {}, order = 0;
        (function walk(id, path) {
            (kids[id] || []).forEach(function (p) {
                var q = path.concat(p), k = kinds[p.kind] || (kinds[p.kind] = { kind: p.kind, max: 0, min: 99, n: order++ });
                k.max = Math.max(k.max, path.length); k.min = Math.min(k.min, path.length);
                p.path = q; p.order = order++;
                p.shut = null; for (var i = 0; i < q.length; i++) if (q[i].noAdvice) { p.shut = q[i]; break; }
                if (kids[p.id]) walk(p.id, q); else leaves.push(p);
            });
        })(0, []);
        var at = {}, desc = {}, bucket = {};
        function bk(r) { var k = [r.profileId, num(r.lengthM), r.state, r.color || ''].join('|'); return bucket[k] || (bucket[k] = { key: k, pid: String(r.profileId), len: num(r.lengthM), state: r.state, color: r.color || '', total: 0, placed: 0, rows: [] }); }
        S.stock.forEach(function (r) { bk(r).total += num(r.qty); if (r.desc) desc[r.profileId] = r.desc; });
        S.placed.forEach(function (r) {
            var b = bk(r), row = { b: b, place: r.placeId, side: r.side, qty: num(r.qty) };
            b.placed += row.qty; b.rows.push(row); (at[r.placeId] || (at[r.placeId] = [])).push(row);
        });
        X = { by: by, kids: kids, leaves: leaves, at: at, desc: desc, bucket: bucket,
            cols: Object.keys(kinds).map(function (k) { return kinds[k]; }).sort(function (a, b) { return a.max - b.max || a.min - b.min || a.n - b.n; }).map(function (k) { return k.kind; }) };
    }
    function kidsOf(id) { return X.kids[id || 0] || []; }
    function under(p) { var out = []; (function w(q) { var k = kidsOf(q.id); if (!k.length) out.push(q); else k.forEach(w); })(p); return out; }
    function label(p) { return p.name.indexOf(p.kind) === 0 ? p.name : p.kind + ' ' + p.name; }
    function pathText(p) { return p.path.map(label).join(' · '); }
    function sideText(p, side) { return p && p.barsInLength > 1 ? 'צד ' + (SIDES[side - 1] || side) : ''; }
    function stockIn(p) { var rows = []; under(p).forEach(function (l) { rows = rows.concat(X.at[l.id] || []); }); return rows; }
    function kgOf(rows) { return rows.reduce(function (s, r) { return s + r.qty * barKg(prof(r.b.pid), r.b.len); }, 0); }
    function qtyOf(rows) { return rows.reduce(function (s, r) { return s + r.qty; }, 0); }
    function usableH(p) { return p.heightCm ? num(p.heightCm) - num(p.liftCm) : 0; }

    // כמה תפוס במקום: משקל, ומקום לפי חבילות
    function load(p, extra) {
        var rows = (X.at[p.id] || []).concat(extra || []);
        var o = { rows: rows, qty: qtyOf(rows), kg: kgOf(rows), noBundle: [], noKg: [], sides: null };
        var area = num(p.depthCm) * usableH(p), n = p.barsInLength || 1, used = [];
        for (var i = 0; i < n; i++) used.push(0);
        rows.forEach(function (r) {
            var pr = prof(r.b.pid), b = S.bundles[r.b.pid];
            if (!pr.w6 && o.noKg.indexOf(pName(pr)) < 0) o.noKg.push(pName(pr));
            if (!b) { if (o.noBundle.indexOf(r.b.pid) < 0) o.noBundle.push(r.b.pid); return; }
            used[(r.side || 1) - 1] += Math.ceil(r.qty / b.bars) * b.w * b.h;
        });
        if (area > 0 && !o.noBundle.length) o.sides = used.map(function (u) { return Math.round((1 - u / area) * 100); });
        return o;
    }
    function weightText(p, o) {
        if (!o.rows.length) return p.maxKg ? 'עד ' + fmt(p.maxKg, 0) + ' ק״ג' : '';
        var t = fmt(o.kg, 0) + (p.maxKg ? ' מתוך ' + fmt(p.maxKg, 0) + ' ק״ג' : ' ק״ג');
        if (p.maxKg) t += o.kg > p.maxKg ? ', מעל המותר ב-' + fmt(o.kg - p.maxKg, 0) : ', נשארו ' + fmt(p.maxKg - o.kg, 0);
        return t;
    }
    function spaceText(p, o) {
        if (!o.rows.length) return 'ריק';
        if (!(num(p.depthCm) > 0 && usableH(p) > 0)) return 'חסרות מידות';
        if (!o.sides) return 'חסר גודל חבילה';
        var one = function (v) { return v < 0 ? 'מלא מדי' : v === 0 ? 'מלא' : 'נשארו כ-' + v + '%'; };
        return o.sides.length === 1 ? one(o.sides[0]) : o.sides.map(function (v, i) { return 'צד ' + SIDES[i] + ': ' + one(v); }).join(', ');
    }

    // ---------- שרת ----------
    async function refresh() {
        if (S.loading) { S.again = true; return; }
        if (!token()) { S.error = REASONS.auth; render(); return; }
        S.loading = true; if (!S.loaded) render();
        var r = await rpc('klil_wh_get');
        S.loading = false;
        if (r && r.ok) { S.places = r.places || []; S.placed = r.placed || []; S.stock = r.stock || []; S.bundles = r.bundles || {}; S.loaded = true; S.error = ''; build(); }
        else S.error = reason(r);
        if (S.again) { S.again = false; return refresh(); }
        render();
    }

    // ---------- עיצוב ----------
    function css() {
        if (document.getElementById('klilWhCss')) return;
        var s = document.createElement('style'); s.id = 'klilWhCss';
        s.textContent = [
            '.kwh{direction:rtl;text-align:right;color:#1f2d3d;font-size:0.92rem}',
            '#mgrTabWarehouse{flex:1 1 0%;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px;box-sizing:border-box}',
            '.kwh h3{margin:0 0 4px;color:#0b2a5b;font-size:1.15rem}.kwh .sub{color:#475569;margin:0 0 10px}',
            '.kwh .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 10px}',
            '.kwh button{padding:8px 14px;font-weight:700;font-size:0.9rem;cursor:pointer;font-family:inherit;border-radius:6px}',
            '.kwh button.sm{padding:5px 10px;font-size:0.84rem}',
            '.kwh .seg{display:inline-flex;gap:6px;flex-wrap:wrap}',
            '.kwh .crumb{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:0 0 8px;font-weight:700}.kwh .crumb a{color:#174a8b;cursor:pointer;text-decoration:underline}',
            '.kwh input,.kwh select{box-sizing:border-box;padding:8px 9px;font-size:0.95rem;font-family:inherit;border:1px solid #c3cfdc;border-radius:6px;background:#fff;color:#1f2d3d;max-width:100%}',
            '.kwh .bar input[type=text]{flex:1 1 220px;min-width:0}.kwh label.ck{display:inline-flex;align-items:center;gap:6px;cursor:pointer}.kwh label.ck input{width:auto}',
            '.kwh table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #d6dee8}',
            '.kwh th{background:#eef3f9;color:#0b2a5b;padding:8px;text-align:right;white-space:nowrap}.kwh td{padding:7px 8px;border-top:1px solid #e2e8f0;vertical-align:middle}',
            '.kwh tr.first td{border-top:2px solid #c3cfdc}.kwh td.act{white-space:nowrap;text-align:left}.kwh td.act button+button{margin-inline-start:6px}',
            '.kwh .d{color:#5b6b7e;font-size:0.84rem}.kwh .box{background:#fff;border:1px solid #d6dee8;border-radius:8px;padding:12px;margin:0 0 12px}',
            '.kwh .err{background:#fff;border:1px solid #b9cde4;border-radius:8px;padding:10px 12px;margin:0 0 10px;font-weight:700}',
            '.kwh .big{font-size:1.25rem;font-weight:700;color:#0b2a5b;margin:0 0 6px}',
            '.kwh .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:0 0 10px}.kwh .grid label,.kwh .f{display:block;font-size:0.84rem;color:#475569}',
            '.kwh .grid input,.kwh .grid select,.kwh .f input,.kwh .f select{display:block;width:100%;margin-top:3px}.kwh .wide{grid-column:1/-1}',
            '#klilWhDlg{position:fixed;inset:0;background:rgba(15,23,42,.5);z-index:100000;display:flex;align-items:flex-start;justify-content:center;padding:20px 10px;overflow:auto}',
            '#klilWhDlg .dlg{background:#fff;border-radius:10px;max-width:620px;width:100%;padding:16px 18px;position:relative;box-shadow:0 10px 40px rgba(0,0,0,.25)}',
            '#klilWhDlg .x{position:absolute;top:10px;left:12px;padding:4px 10px}#klilWhDlg h3{padding-left:44px}#klilWhDlg h4{margin:12px 0 6px;color:#0b2a5b;font-size:0.95rem}',
            '#klilWhDlg .foot{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}#klilWhDlg .msg{margin-top:8px;font-weight:700}',
            '@media(max-width:760px){.kwh table.t,.kwh table.t tbody,.kwh table.t tr,.kwh table.t td{display:block;width:auto}.kwh table.t{border:0;background:none}.kwh table.t thead{display:none}',
            '.kwh table.t tr{background:#fff;border:1px solid #d6dee8;border-radius:8px;margin:0 0 8px;padding:6px 10px}.kwh table.t td,.kwh table.t tr.first td{border:0;padding:3px 0}',
            '.kwh table.t td[data-l]:not(:empty)::before{content:attr(data-l) ": ";color:#5b6b7e;font-size:0.84rem}.kwh table.t td[data-l]{display:inline-block;margin-inline-end:16px}.kwh table.t td.e{display:none}.kwh table.t td.act{text-align:right;padding:6px 0 4px;white-space:normal}',
            '.kwh button{min-height:40px}#mgrTabWarehouse{padding:8px}#klilWhDlg{padding:8px 6px}#klilWhDlg .dlg{padding:12px}}'
        ].join('\n');
        document.head.appendChild(s);
    }

    // ---------- מסך ----------
    function root() { return document.getElementById('mgrTabWarehouse'); }
    function render() {
        var el = root(); if (!el) return;
        var act = document.activeElement, fid = act && el.contains(act) ? act.id : '', a = 0;
        if (fid) { try { a = act.selectionStart; } catch (e) {} }
        var h = '';
        if (S.error) h += '<div class="err">' + esc(S.error) + ' <button type="button" class="sm" onclick="KlilWarehouse.refresh()">נסה שוב</button></div>';
        if (!S.loaded) h += S.error ? '' : '<div class="sub">טוען את המחסן...</div>';
        else {
            if (S.cur && !X.by[S.cur]) S.cur = null;
            if (S.shelf && !X.by[S.shelf]) S.shelf = null;
            h += S.view === 'build' ? buildHtml() : stockHtml();
        }
        el.innerHTML = h;
        if (S.loaded) more();
        if (fid) { var f = document.getElementById(fid); if (f) { f.focus(); try { f.setSelectionRange(a, a); } catch (e) {} } }
        if (S.view === 'stock' && S.mode === 'calc' && S.loaded) calcPaint();
    }

    // ---------- בניית מחסן ----------
    function crumb(p) {
        var h = '<div class="crumb"><a role="button" tabindex="0" onclick="KlilWarehouse.open(0)">כל המקומות</a>';
        (p ? p.path : []).forEach(function (q, i, all) { h += '<span>‹</span>' + (i === all.length - 1 ? '<span>' + esc(label(q)) + '</span>' : '<a role="button" tabindex="0" onclick="KlilWarehouse.open(' + q.id + ')">' + esc(label(q)) + '</a>'); });
        return h + '</div>';
    }
    function countKinds(list) {
        var c = {}, o = []; list.forEach(function (p) { if (!c[p.kind]) { c[p.kind] = 0; o.push(p.kind); } c[p.kind]++; });
        return o.map(function (k) { return k + ': ' + fmt(c[k]); }).join(', ');
    }
    function allUnder(p) { var out = []; (function w(id) { kidsOf(id).forEach(function (k) { out.push(k); w(k.id); }); })(p ? p.id : 0); return out; }
    function buildHtml() {
        var p = S.cur ? X.by[S.cur] : null, list = kidsOf(S.cur), all = allUnder(p), leaves = all.filter(function (q) { return !kidsOf(q.id).length; });
        var cap = leaves.reduce(function (s, l) { return s + num(l.maxKg); }, 0);
        var h = '<h3>בניית מחסן</h3>' + crumb(p);
        if (all.length) h += '<div class="sub">' + esc(countKinds(all)) + (cap ? '. ביחד עד ' + fmt(cap / 1000, 1) + ' טון' : '') + '.</div>';
        var hasStock = p && !list.length && (X.at[p.id] || []).length;
        if (hasStock) h += '<div class="sub">כאן שמים סחורה ישירות. יש כאן ' + fmt(qtyOf(X.at[p.id])) + ' מוטות.</div>';
        h += '<div class="bar">';
        if (!hasStock) h += '<button type="button" class="' + (all.length ? '' : 'primary') + '" onclick="KlilWarehouse.edit(0)">' + (p ? 'הוסף מקום כאן' : 'הוסף מחסן') + '</button><button type="button" onclick="KlilWarehouse.quick()">יצירה מהירה</button>';
        if (p) h += '<button type="button" onclick="KlilWarehouse.edit(' + p.id + ')">ערוך את ' + esc(label(p)) + '</button>';
        if (p && leaves.length) h += '<button type="button" onclick="KlilWarehouse.sizes()">מידות לכל ' + fmt(leaves.length) + ' המקומות שכאן</button>';
        h += '</div>';
        if (!list.length) return h + (all.length || hasStock ? '' : '<div class="box">' + (p ? 'אין כאן מקומות פנימיים. אפשר לשים כאן סחורה ישירות, או להוסיף קנטיליברים, מדפים וכל מקום אחר.' : 'עוד לא הוגדר מחסן. מתחילים ב"הוסף מחסן", ואחר כך "יצירה מהירה" פותחת את כל הקנטיליברים והמדפים בבת אחת.') + '</div>');
        // עמודת מידה מופיעה רק כשיש בה משהו: לקנטיליבר אין מידות משלו, הן של המדפים
        var cols = [['אורך', 'lengthCm', 'ס״מ'], ['עומק', 'depthCm', 'ס״מ'], ['גובה', 'heightCm', 'ס״מ'], ['משקל מרבי', 'maxKg', 'ק״ג']].filter(function (c) { return list.some(function (q) { return q[c[1]]; }); });
        h += '<table class="t"><thead><tr><th>מקום</th>' + cols.map(function (c) { return '<th>' + c[0] + ' (' + c[2] + ')</th>'; }).join('') + '<th>מה יש בו</th><th></th></tr></thead><tbody>';
        list.forEach(function (q) {
            var inside = allUnder(q), rows = stockIn(q), t = [];
            if (inside.length) t.push(countKinds(inside));
            t.push(rows.length ? fmt(qtyOf(rows)) + ' מוטות' : 'ריק');
            var what = label(q) + (inside.length ? ', יחד עם ' + fmt(inside.length) + ' המקומות שבתוכו' : '');
            h += '<tr><td><b>' + esc(label(q)) + '</b>' + (q.noAdvice ? '<div class="d">לא מוצע כמקום ריק' + (q.note ? ': ' + esc(q.note) : '') + '</div>' : '') + '</td>' +
                cols.map(function (c) { return cell(c[0], q[c[1]]); }).join('') + '<td data-l="יש בו">' + esc(t.join('. ')) + '</td>' +
                '<td class="act">' + (rows.length && !inside.length ? '' : '<button type="button" class="sm" onclick="KlilWarehouse.open(' + q.id + ')">פתח</button>') + '<button type="button" class="sm" onclick="KlilWarehouse.edit(' + q.id + ')">ערוך</button>' +
                (rows.length ? '' : '<button type="button" class="sm" data-name="' + esc(what) + '" onclick="KlilWarehouse.del(' + q.id + ')">מחק</button>') + '</td></tr>';
        });
        return h + '</tbody></table>';
    }
    function cell(l, v) { return '<td data-l="' + l + '"' + (v ? '' : ' class="e"') + '>' + (v ? fmt(v) : '') + '</td>'; }

    // ---------- מלאי לפי מיקום ----------
    function buckets() {
        return Object.keys(X.bucket).map(function (k) { return X.bucket[k]; }).filter(function (b) { b.total = r2(b.total); b.placed = r2(b.placed); b.un = r2(b.total - b.placed); return b.total || b.placed; });
    }
    var MODES = [['profile', 'לפי פרופיל'], ['place', 'לפי מדף'], ['calc', 'מחשבון חבילות']];
    function stockHtml() {
        var h = '<h3>מלאי לפי מיקום</h3>';
        if (S.shelf) return h + shelfHtml(X.by[S.shelf]);
        h += '<div class="bar seg">' + MODES.map(function (m) { return '<button type="button" class="' + (S.mode === m[0] ? 'primary' : '') + '" aria-pressed="' + (S.mode === m[0]) + '" onclick="KlilWarehouse.mode(\'' + m[0] + '\')">' + m[1] + '</button>'; }).join('') + '</div>';
        if (!X.leaves.length && S.mode !== 'profile') return h + '<div class="box">עוד לא הוגדר מחסן, ולכן אין מדפים להציג. <button type="button" class="primary" onclick="KlilAdminNav.go(\'wh-build\')">לבניית המחסן</button></div>';
        return h + (S.mode === 'calc' ? calcHtml() : S.mode === 'place' ? placesHtml() : profilesHtml());
    }
    function profilesHtml() {
        var bs = buckets(), tot = 0, un = 0, neg = 0, by = {}, divs = {};
        bs.forEach(function (b) { var p = prof(b.pid); (by[b.pid] || (by[b.pid] = { p: p, b: [] })).b.push(b); divs[p.div] = 1; });
        // פרגולות וסיסטמות לא מתערבבות: רשימה אחת בכל פעם
        var dk = Object.keys(divs).sort(function (a, b) { return (a === 'pergola' ? 0 : 1) - (b === 'pergola' ? 0 : 1) || nat(a, b); });
        if (dk.indexOf(S.div) < 0) S.div = dk[0] || '';
        var q = S.pq.trim().toLowerCase();
        var list = Object.keys(by).map(function (k) { return by[k]; }).filter(function (g) { return g.p.div === S.div; });
        list.forEach(function (g) { g.b.forEach(function (b) { tot += Math.max(0, b.total); un += Math.max(0, b.un); if (b.total < 0) neg++; }); });
        list = list.filter(function (g) {
            if (S.unplacedOnly && !g.b.some(function (b) { return b.un; })) return false;
            if (!q) return true;
            if ((pName(g.p) + ' ' + g.p.desc + ' ' + g.p.id).toLowerCase().indexOf(q) >= 0) return true;
            return g.b.some(function (b) { return b.color.toLowerCase().indexOf(q) >= 0; });
        }).sort(function (a, b) { return nat(pName(a.p), pName(b.p)); });
        var h = '';
        if (dk.length > 1) h += '<div class="bar seg">' + dk.map(function (d) { return '<button type="button" class="sm ' + (S.div === d ? 'primary' : '') + '" onclick="KlilWarehouse.set(\'div\',\'' + esc(d) + '\')">' + esc(divName(d)) + '</button>'; }).join('') + '</div>';
        h += '<div class="sub">' + fmt(tot) + ' מוטות במחסן, מהם ' + fmt(un) + ' ללא מיקום.' + (neg ? ' יתרה שלילית: ' + fmt(neg) + '.' : '') + (X.leaves.length ? '' : ' עוד לא הוגדר מחסן. <a role="button" tabindex="0" style="color:#174a8b;text-decoration:underline;cursor:pointer" onclick="KlilAdminNav.go(\'wh-build\')">לבניית המחסן</a>') + '</div>';
        h += '<div class="bar"><input type="text" id="whPq" placeholder="חיפוש לפי מק״ט, תיאור או צבע" value="' + esc(S.pq) + '" oninput="KlilWarehouse.set(\'pq\',this.value)">' +
            '<label class="ck"><input type="checkbox" id="whUn" ' + (S.unplacedOnly ? 'checked' : '') + ' onchange="KlilWarehouse.set(\'unplacedOnly\',this.checked)">רק מה שללא מיקום</label></div>';
        if (!list.length) return h + '<div class="box">לא נמצאו פרופילים.</div>';
        var cols = X.cols;
        h += '<table class="t"><thead><tr><th>פרופיל</th><th>אורך</th><th>מצב</th>' + cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '<th>צד</th><th>מוטות</th><th></th></tr></thead><tbody id="whBody"></tbody></table>';
        S.list = { items: list, cols: cols.length + 6, row: function (g) {
            var out = '', first = true;
            g.b.sort(function (a, b) { return a.len - b.len || nat(a.state, b.state) * -1 || nat(a.color, b.color); }).forEach(function (b) {
                var rows = b.rows.slice().sort(function (r, s) { return X.by[r.place].order - X.by[s.place].order || r.side - s.side; }).map(function (r) { return { r: r, pl: X.by[r.place] }; });
                if (b.un) rows.push({ un: true });
                rows.forEach(function (o, i) {
                    var act = '', mid;
                    out += '<tr class="' + (first ? 'first' : '') + '"><td' + (first ? '' : ' class="d"') + '>' + (first ? '<b>' + esc(pName(g.p)) + '</b> ' : esc(pName(g.p)) + ' ') + '<span class="d">' + esc(g.p.desc) + '</span></td>' +
                        '<td data-l="אורך">' + lenText(b.len) + '</td><td data-l="מצב">' + esc(stateText(b.state, b.color)) + '</td>';
                    if (o.un) {
                        var t = b.un > 0 ? 'ללא מיקום' : b.placed > 0 ? 'במקומות רשומים ' + fmt(-b.un) + ' יותר ממה שיש במלאי. צריך להוריד אותם מהמדף שממנו יצאו' : 'יתרה שלילית במלאי. צריך ספירה';
                        mid = '<td colspan="' + (cols.length + 1) + '">' + t + '</td>';
                        if (b.un > 0 && X.leaves.length) act = '<button type="button" class="sm" onclick="KlilWarehouse.move(\'' + jsq(b.key) + '\',0,0)">שים במקום</button>';
                        out += mid + '<td data-l="מוטות"><b>' + signed(b.un) + '</b></td>';
                    } else {
                        out += placeCells(o.pl) + '<td data-l="צד"' + (o.pl.barsInLength > 1 ? '' : ' class="e"') + '>' + (o.pl.barsInLength > 1 ? SIDES[o.r.side - 1] : '') + '</td><td data-l="מוטות"><b>' + fmt(o.r.qty) + '</b></td>';
                        act = '<button type="button" class="sm" onclick="KlilWarehouse.move(\'' + jsq(b.key) + '\',' + o.pl.id + ',' + o.r.side + ')">העבר</button><button type="button" class="sm" onclick="KlilWarehouse.shelf(' + o.pl.id + ')">לכל המדף</button>';
                    }
                    if (first && window.KlilPurchase && window.KlilPurchase.profileStatus) act += '<button type="button" class="sm" onclick="KlilPurchase.profileStatus(\'' + jsq(g.p.id) + '\')">בדיקת מלאי</button>';
                    out += '<td class="act">' + act + '</td></tr>';
                    first = false;
                });
            });
            return out;
        } };
        return h;
    }
    function divName(d) { if (d === 'pergola') return 'פרגולות'; if (d === 'windows') return 'סיסטמות'; try { return window.KlilDivisions.label(d) || d; } catch (e) { return d; } }
    function jsq(s) { return esc(String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")); }
    function placeCells(p) {
        return X.cols.map(function (c) {
            var t = p.path.filter(function (q) { return q.kind === c; }).map(function (q) { return q.name; }).join(' / ');
            return '<td data-l="' + esc(c) + '"' + (t ? '' : ' class="e"') + '>' + esc(t) + '</td>';
        }).join('');
    }
    function placesHtml() {
        // "קנטיליבר 3 מדף 12": כל מילה שהיא סוג של מקום פותחת חלק, והמספר שאחריה שייך רק לה
        var q = S.q.trim().toLowerCase(), parts = [], shut = {}, shutN = 0, kinds = X.cols.map(function (c) { return c.toLowerCase(); });
        q.split(/[\s,·]+/).filter(Boolean).forEach(function (w) { if (kinds.indexOf(w) >= 0 || !parts.length || !parts[parts.length - 1].kind) parts.push(kinds.indexOf(w) >= 0 ? { kind: w, name: '' } : { kind: '', name: w }); else { var l = parts[parts.length - 1]; l.name = (l.name + ' ' + w).trim(); } });
        var list = X.leaves.filter(function (p) {
            var rows = X.at[p.id] || [];
            if (S.emptyOnly) {
                if (rows.length) return false;
                if (p.shut) { shutN++; shut[p.shut.id] = p.shut; return false; }
            }
            if (!q) return true;
            if (p.code.toLowerCase() === q) return true;
            if (parts.every(function (s) { return p.path.some(function (x) { return (!s.kind || x.kind.toLowerCase() === s.kind) && (!s.name || x.name.toLowerCase() === s.name); }); })) return true;
            return rows.some(function (r) { var pr = prof(r.b.pid); return (pName(pr) + ' ' + pr.desc).toLowerCase().indexOf(q) >= 0; });
        });
        var full = X.leaves.filter(function (p) { return (X.at[p.id] || []).length; }).length;
        var h = '<div class="sub">' + fmt(X.leaves.length) + ' מקומות אחסון, ' + fmt(full) + ' עם סחורה, ' + fmt(X.leaves.length - full) + ' ריקים.</div>' +
            '<div class="bar"><input type="text" id="whQ" placeholder="חיפוש: קנטיליבר 3 מדף 12, או מק״ט" value="' + esc(S.q) + '" oninput="KlilWarehouse.set(\'q\',this.value)">' +
            '<label class="ck"><input type="checkbox" id="whEm" ' + (S.emptyOnly ? 'checked' : '') + ' onchange="KlilWarehouse.set(\'emptyOnly\',this.checked)">רק ריקים</label></div>';
        if (shutN) h += '<div class="sub">' + fmt(shutN) + ' מקומות ריקים לא מוצעים: ' + esc(Object.keys(shut).map(function (k) { return label(shut[k]) + (shut[k].note ? ' (' + shut[k].note + ')' : ''); }).join(', ')) + '.</div>';
        if (!list.length) return h + '<div class="box">לא נמצאו מקומות.</div>';
        h += '<table class="t"><thead><tr>' + X.cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '<th>מה יש</th><th>משקל</th><th>מקום</th><th></th></tr></thead><tbody id="whBody"></tbody></table>';
        S.list = { items: list, cols: X.cols.length + 4, row: function (p) {
            var o = load(p), ids = {}; o.rows.forEach(function (r) { ids[r.b.pid] = 1; });
            var names = Object.keys(ids).map(function (k) { return pName(prof(k)); });
            var what = !names.length ? 'ריק' : fmt(o.qty) + ' מוטות: ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ' ועוד ' + (names.length - 3) : '');
            return '<tr>' + placeCells(p) + '<td data-l="יש">' + esc(what) + '</td><td data-l="משקל">' + esc(weightText(p, o)) + '</td><td data-l="מקום"' + (o.rows.length ? '' : ' class="e"') + '>' + esc(o.rows.length ? spaceText(p, o) : '') + '</td>' +
                '<td class="act"><button type="button" class="sm" onclick="KlilWarehouse.shelf(' + p.id + ')">פתח</button></td></tr>';
        } };
        return h;
    }
    function shelfHtml(p) {
        var o = load(p), h = '<div class="big">' + esc(pathText(p)) + '</div><div class="box"><div><b>משקל:</b> ' + esc(weightText(p, o)) + '</div><div><b>מקום:</b> ' + esc(spaceText(p, o)) + '</div>';
        if (o.noKg.length) h += '<div class="d">אין משקל בקטלוג: ' + esc(o.noKg.join(', ')) + '. המשקל האמיתי גבוה יותר.</div>';
        if (o.noBundle.length && num(p.depthCm) > 0) h += '<div class="d">כדי לדעת כמה מקום נשאר צריך גודל חבילה: ' + o.noBundle.map(function (id) { return '<button type="button" class="sm" onclick="KlilWarehouse.calcFor(\'' + jsq(id) + '\')">' + esc(pName(prof(id))) + '</button>'; }).join(' ') + '</div>';
        if (p.shut) h += '<div class="d">לא מוצע כמקום ריק: ' + esc(p.shut.note || label(p.shut)) + '</div>';
        h += '</div><div class="bar"><button type="button" class="primary" onclick="KlilWarehouse.put()">שים כאן סחורה</button></div>';
        if (!o.rows.length) return h + '<div class="box">המקום ריק.</div>';
        h += '<table class="t"><thead><tr><th>פרופיל</th><th>אורך</th><th>מצב</th><th>צד</th><th>מוטות</th><th>משקל (ק״ג)</th><th></th></tr></thead><tbody>';
        o.rows.slice().sort(function (a, b) { return a.side - b.side || nat(pName(prof(a.b.pid)), pName(prof(b.b.pid))); }).forEach(function (r) {
            var pr = prof(r.b.pid);
            h += '<tr><td><b>' + esc(pName(pr)) + '</b> <span class="d">' + esc(pr.desc) + '</span></td><td data-l="אורך">' + lenText(r.b.len) + '</td><td data-l="מצב">' + esc(stateText(r.b.state, r.b.color)) + '</td>' +
                '<td data-l="צד"' + (p.barsInLength > 1 ? '' : ' class="e"') + '>' + (p.barsInLength > 1 ? SIDES[r.side - 1] : '') + '</td><td data-l="מוטות"><b>' + fmt(r.qty) + '</b></td><td data-l="משקל">' + (pr.w6 ? fmt(r.qty * barKg(pr, r.b.len), 0) : 'אין משקל') + '</td>' +
                '<td class="act"><button type="button" class="sm" onclick="KlilWarehouse.move(\'' + jsq(r.b.key) + '\',' + p.id + ',' + r.side + ')">העבר</button></td></tr>';
        });
        return h + '</tbody></table>';
    }

    // ציור בחלקים, כמו במסך המלאי: 80 ראשונים, והשאר בגלילה
    function more() {
        var L = S.list, tb = document.getElementById('whBody');
        if (!L || !tb) { S.list = null; return; }
        if (!L.n) { L.n = 0; add(Math.max(CHUNK, Math.min(S.drawn || 0, L.items.length))); }
        function add(k) {
            var old = document.getElementById('whMore'); if (old) old.remove();
            var end = Math.min(L.items.length, L.n + k), h = '';
            for (var i = L.n; i < end; i++) h += L.row(L.items[i]);
            tb.insertAdjacentHTML('beforeend', h); L.n = end; S.drawn = end;
            if (end >= L.items.length) return;
            tb.insertAdjacentHTML('beforeend', '<tr id="whMore"><td colspan="' + L.cols + '" style="text-align:center">מוצגים ' + fmt(end) + ' מתוך ' + fmt(L.items.length) + '. <button type="button" class="sm">הצג עוד</button></td></tr>');
            var tr = document.getElementById('whMore');
            tr.querySelector('button').onclick = function () { add(CHUNK); };
            if ('IntersectionObserver' in window) {
                var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); if (tr.isConnected) add(CHUNK); } }, { rootMargin: '600px 0px' });
                io.observe(tr);
            }
        }
    }

    // ---------- מחשבון חבילות ----------
    function shelfTypes() {
        var m = {}, o = [];
        X.leaves.forEach(function (p) {
            if (!(num(p.depthCm) > 0 && usableH(p) > 0) && !p.maxKg) return;
            var k = [p.lengthCm, p.depthCm, p.heightCm, p.liftCm, p.maxKg, p.barsInLength].join('|');
            if (!m[k]) { m[k] = { k: k, p: p, n: 0 }; o.push(m[k]); } m[k].n++;
        });
        return o.sort(function (a, b) { return b.n - a.n; });
    }
    // כמה חבילות נכנסות: לפי מקום, לפי משקל, והקטן מביניהם
    function fit(p, len, b, kgBar) {
        var o = { deep: 0, high: 0, rows: p.barsInLength || 1, space: null, weight: null, best: null, first: '' };
        if (num(p.depthCm) > 0 && usableH(p) > 0) {
            if (p.lengthCm) o.rows = Math.min(o.rows, Math.floor(num(p.lengthCm) / (len * 100) + 1e-9));
            o.deep = Math.floor(num(p.depthCm) / b.w + 1e-9); o.high = Math.floor(usableH(p) / b.h + 1e-9);
            o.space = o.deep * o.high * o.rows;
        }
        if (p.maxKg && kgBar > 0) { o.bundleKg = kgBar * b.bars; o.weight = Math.floor(num(p.maxKg) / o.bundleKg + 1e-9); }
        if (o.space != null && o.weight != null) { o.best = Math.min(o.space, o.weight); o.first = o.space < o.weight ? 'המקום' : o.weight < o.space ? 'המשקל' : 'שניהם יחד'; }
        else o.best = o.space != null ? o.space : o.weight;
        return o;
    }
    function calcHtml() {
        var c = S.calc || (S.calc = { t: '', len: 6, w: '', h: '', bars: '', type: '' }), types = shelfTypes();
        if (!types.length) return '<div class="box">כדי לחשב צריך מידות או משקל מרבי של מדף. <button type="button" class="primary" onclick="KlilAdminNav.go(\'wh-build\')">לבניית המחסן</button></div>';
        if (!types.some(function (t) { return t.k === c.type; })) c.type = types[0].k;
        return '<div class="box"><div class="grid">' +
            '<label class="wide">פרופיל<input id="whCt" list="whProfs" autocomplete="off" placeholder="מק״ט או תיאור" value="' + esc(c.t) + '" oninput="KlilWarehouse.calc(\'t\',this.value)"></label>' +
            '<label>אורך מוט (מטר)<input id="whCl" type="number" inputmode="decimal" min="0" step="any" value="' + esc(c.len) + '" oninput="KlilWarehouse.calc(\'len\',this.value)"></label>' +
            '<label>רוחב חבילה (ס״מ)<input id="whCw" type="number" inputmode="decimal" min="0" step="any" value="' + esc(c.w) + '" oninput="KlilWarehouse.calc(\'w\',this.value)"></label>' +
            '<label>גובה חבילה (ס״מ)<input id="whCh" type="number" inputmode="decimal" min="0" step="any" value="' + esc(c.h) + '" oninput="KlilWarehouse.calc(\'h\',this.value)"></label>' +
            '<label>מוטות בחבילה<input id="whCb" type="number" inputmode="numeric" min="1" step="1" value="' + esc(c.bars) + '" oninput="KlilWarehouse.calc(\'bars\',this.value)"></label>' +
            '<label class="wide">איזה מדף<select id="whCs" onchange="KlilWarehouse.calc(\'type\',this.value)">' + types.map(function (t) {
                var p = t.p, d = []; if (p.lengthCm) d.push('אורך ' + fmt(p.lengthCm)); if (p.depthCm) d.push('עומק ' + fmt(p.depthCm)); if (p.heightCm) d.push('גובה ' + fmt(p.heightCm) + (p.liftCm ? ' (מהם ' + fmt(p.liftCm) + ' להרמה)' : ''));
                return '<option value="' + esc(t.k) + '"' + (t.k === c.type ? ' selected' : '') + '>' + esc(p.kind + ': ' + d.join(', ') + (p.maxKg ? ', עד ' + fmt(p.maxKg, 0) + ' ק״ג' : '') + ' (' + fmt(t.n) + ' כאלה)') + '</option>';
            }).join('') + '</select></label></div>' +
            '<button type="button" id="whCsave" onclick="KlilWarehouse.calcSave()">שמור גודל חבילה לפרופיל</button></div><div id="whCout"></div>' + dataList();
    }
    function dataList() { return '<datalist id="whProfs">' + profs().list.map(function (p) { return '<option value="' + esc(pText(p)) + '">'; }).join('') + '</datalist>'; }
    function calcVals() { var c = S.calc; return { p: findProf(c.t), len: num(c.len), b: { w: num(c.w), h: num(c.h), bars: Math.floor(num(c.bars)) } }; }
    function calcPaint() {
        var out = document.getElementById('whCout'), btn = document.getElementById('whCsave'); if (!out) return;
        var v = calcVals(), b = v.b, ok = b.w > 0 && b.h > 0 && b.bars > 0, old = v.p && S.bundles[v.p.id];
        var dirty = !!(v.p && ok && !(old && old.w === b.w && old.h === b.h && old.bars === b.bars));
        saveBtn(btn, dirty);
        if (!v.p) { out.innerHTML = '<div class="box">' + (S.calc.t ? 'לא נמצא פרופיל כזה.' : 'בחר פרופיל, וכתוב את גודל החבילה.') + '</div>'; return; }
        if (!ok || !(v.len > 0)) { out.innerHTML = '<div class="box">חסר גודל חבילה: רוחב, גובה ומספר מוטות.</div>'; return; }
        var t = shelfTypes().filter(function (x) { return x.k === S.calc.type; })[0], p = t.p, kg = barKg(v.p, v.len), o = fit(p, v.len, b, kg), h = '<div class="box">';
        h += '<div class="big">' + (o.best > 0 ? 'נכנסות ' + fmt(o.best) + ' חבילות במדף, שהן ' + fmt(o.best * b.bars) + ' מוטות.' : 'חבילה כזאת לא נכנסת במדף.') + '</div>';
        if (o.first && o.best > 0) h += '<div><b>מה נגמר קודם:</b> ' + o.first + '</div>';
        h += '<div><b>לפי מקום:</b> ' + (o.space == null ? 'חסרות מידות למדף' : fmt(o.space) + ' חבילות: ' + o.deep + ' לעומק, ' + o.high + ' לגובה, ' + o.rows + ' לאורך') + '</div>';
        h += '<div><b>לפי משקל:</b> ' + (o.weight == null ? (kg > 0 ? 'לא הוגדר משקל מרבי למדף' : 'אין משקל בקטלוג לפרופיל הזה') : fmt(o.weight) + ' חבילות. חבילה שוקלת ' + fmt(o.bundleKg, 1) + ' ק״ג') + '</div>';
        if (p.lengthCm && o.rows > 0 && o.rows < (p.barsInLength || 1)) h += '<div class="d">מוט של ' + fmt(v.len) + ' מטר נכנס כאן ' + (o.rows === 1 ? 'פעם אחת' : o.rows + ' פעמים') + ' לאורך. נשארים ' + fmt(num(p.lengthCm) / 100 - o.rows * v.len) + ' מטר למוט קצר יותר.</div>';
        out.innerHTML = h + '</div>';
    }
    function saveBtn(b, on) {
        if (!b) return;
        b.disabled = !on; b.classList.toggle('klil-sr-on', on); b.classList.toggle('klil-sr-off', !on);
        b.title = on ? 'יש שינוי שלא נשמר' : 'אין שינוי לשמור';
    }

    // ---------- חלונות ----------
    function dlgEl() { return document.getElementById('klilWhDlg'); }
    function openDlg(d, html) {
        shut(); S.dlg = d;
        var el = document.createElement('div'); el.id = 'klilWhDlg'; el.className = 'kwh klil-classic-dlg'; el.setAttribute('role', 'dialog');
        document.body.appendChild(el); el.innerHTML = '<div class="dlg"></div>'; fill(html); d.snap = snap();
        el.addEventListener('input', dirtyPaint); el.addEventListener('change', dirtyPaint); dirtyPaint();
        var f = el.querySelector('input:not([type=checkbox])'); if (f && window.innerWidth > 760) f.focus();
    }
    function fill(html) { dlgEl().firstChild.innerHTML = '<button type="button" class="x" title="סגור" aria-label="סגור" onclick="KlilWarehouse.close()">✕</button>' + html; }
    function snap() { var el = dlgEl(); return el ? Array.prototype.map.call(el.querySelectorAll('input,select'), function (i) { return i.type === 'checkbox' ? i.checked : i.value.trim(); }).join('\u0001') : ''; }
    function dirty() { return !!(S.dlg && S.dlg.snap !== snap()); }
    function dirtyPaint() { var b = document.getElementById('whSave'); if (b && !(S.dlg && S.dlg.busy)) saveBtn(b, S.dlg && S.dlg.always ? !S.dlg.block : dirty()); if (S.dlg && S.dlg.live) S.dlg.live(); }
    function shut() { var el = dlgEl(); if (el) el.remove(); S.dlg = null; }
    function close() { if (S.dlg && !S.dlg.always && dirty() && !window.confirm('יש שינוי שלא נשמר. לסגור בלי לשמור?')) return; shut(); }
    function val(id) { var e = document.getElementById(id); return e ? (e.type === 'checkbox' ? e.checked : e.value.trim()) : ''; }
    function msg(t) { var e = document.getElementById('whMsg'); if (e) e.textContent = t || ''; }
    async function send(name, args, done) {
        var b = document.getElementById('whSave'); if (S.dlg) S.dlg.busy = true; if (b) b.disabled = true; msg('שומר...');
        var r = await rpc(name, args); if (S.dlg) S.dlg.busy = false;
        if (!r || !r.ok) { msg(reason(r)); if (b) b.disabled = false; return false; }
        shut(); toast(done(r), 'success'); await refresh(); return true;
    }
    function f(id, lab, v, opt) { return '<label>' + lab + '<input id="' + id + '" ' + (opt || 'type="number" inputmode="decimal" min="0" step="any"') + ' value="' + esc(v == null ? '' : v) + '"></label>'; }
    function kindList() { var k = KINDS.slice(); S.places.forEach(function (p) { if (k.indexOf(p.kind) < 0) k.push(p.kind); }); return '<datalist id="whKinds">' + k.map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist>'; }
    function barsSel(v) { return '<label>מוטות אחד אחרי השני לאורך<select id="whBars">' + (v === null ? '<option value="" selected>לא אחיד</option>' : '') + [1, 2, 3, 4].map(function (n) { return '<option' + (v !== null && n === (v || 1) ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></label>'; }
    function foot(t) { return '<div class="msg" id="whMsg" role="status"></div><div class="foot"><button type="button" id="whSave" class="klil-sr-off" onclick="KlilWarehouse.save()">' + t + '</button><button type="button" onclick="KlilWarehouse.close()">ביטול</button></div>'; }

    function edit(id) {
        var p = id ? X.by[id] : null, par = p ? p.parentId : S.cur, isNew = !p, leaf = isNew || !kidsOf(id).length;
        var bad = {}; if (p) allUnder(p).concat(p).forEach(function (q) { bad[q.id] = 1; });
        // רק מקומות שיש בתוכם מקומות (או ריקים מסחורה) יכולים להכיל עוד מקומות
        var opts = '<option value="">לא בתוך מקום אחר</option>' + S.places.filter(function (q) { return !bad[q.id] && (kidsOf(q.id).length || q.id === par || !q.parentId); }).sort(function (a, b) { return a.order - b.order; })
            .map(function (q) { return '<option value="' + q.id + '"' + (q.id === par ? ' selected' : '') + '>' + esc(pathText(q)) + '</option>'; }).join('');
        var kind = p ? p.kind : (S.cur ? (kidsOf(S.cur)[0] || {}).kind || '' : 'מחסן'), v = p || {};
        openDlg({ kind: 'edit', p: p }, '<h3>' + (p ? 'עריכת ' + esc(label(p)) : 'מקום חדש') + '</h3><div class="grid">' +
            f('whKind', 'סוג', kind, 'type="text" list="whKinds" maxlength="40" autocomplete="off"') + f('whName', 'שם או מספר', v.name, 'type="text" maxlength="60" autocomplete="off"') +
            '<label class="wide">נמצא בתוך<select id="whParent">' + opts + '</select></label></div>' +
            '<div class="grid">' + f('whL', 'אורך (ס״מ)', v.lengthCm) + f('whD', 'עומק (ס״מ)', v.depthCm) + f('whH', 'גובה (ס״מ)', v.heightCm) + f('whKg', 'משקל מרבי (ק״ג)', v.maxKg) + '</div>' +
            (leaf ? '<h4>אם שמים כאן סחורה ישירות</h4><div class="grid">' + f('whLift', 'כמה מהגובה נשאר פנוי להרמה (ס״מ)', v.liftCm) + barsSel(v.barsInLength) + '</div>' : '') +
            '<div class="f"><label class="ck"><input type="checkbox" id="whNo"' + (v.noAdvice ? ' checked' : '') + '>לא להציע כאן מקומות ריקים</label></div><div class="f" style="margin-top:8px">הערה, למשל: העומס עוד לא נבדק<input type="text" id="whNote" maxlength="200" value="' + esc(v.note || '') + '"></div>' +
            (p ? '<div class="d" style="margin-top:8px">קוד קבוע למדבקה: <bdi>' + esc(p.code) + '</bdi>. הוא לא משתנה גם אם משנים שם או מעבירים.</div>' : '') + kindList() + foot('שמור'));
    }
    function quick() {
        var p = S.cur ? X.by[S.cur] : null;
        openDlg({ kind: 'quick', live: quickLive }, '<h3>יצירה מהירה' + (p ? ' בתוך ' + esc(label(p)) : '') + '</h3><div class="grid">' +
            f('whK1', 'סוג', p ? 'קנטיליבר' : 'מחסן', 'type="text" list="whKinds" maxlength="40" autocomplete="off"') + f('whN1', 'כמה', '', 'type="number" inputmode="numeric" min="1" step="1"') + f('whF1', 'השם הראשון', '1', 'type="text" maxlength="50" autocomplete="off"') + '</div>' +
            '<h4>בתוך כל אחד (לא חובה)</h4><div class="grid">' + f('whK2', 'סוג', 'מדף', 'type="text" list="whKinds" maxlength="40" autocomplete="off"') + f('whN2', 'כמה', '', 'type="number" inputmode="numeric" min="0" step="1"') + f('whF2', 'השם הראשון', '1', 'type="text" maxlength="50" autocomplete="off"') + '</div>' +
            '<h4>מידות של כל מקום אחסון</h4><div class="grid">' + f('whL', 'אורך (ס״מ)') + f('whD', 'עומק (ס״מ)') + f('whH', 'גובה (ס״מ)') + f('whLift', 'כמה מהגובה נשאר פנוי להרמה (ס״מ)', '20') + f('whKg', 'משקל מרבי (ק״ג)') + barsSel(1) + '</div>' +
            '<div class="d" id="whPrev"></div>' + kindList() + foot('צור'));
    }
    // השם הראשון קובע את הסימון: 1, 01, A, א או A1, ומשם ממשיכים
    function names(first, n) {
        first = String(first || '').trim(); var out = [], m = first.match(/^(.*?)(\d+)$/), i;
        var HE = 'אבגדהוזחטיכלמנסעפצקרשת', EN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', set = first.length === 1 ? (HE.indexOf(first) >= 0 ? HE : EN.indexOf(first.toUpperCase()) >= 0 ? EN : '') : '';
        if (!first) return [];
        for (i = 0; i < n; i++) {
            if (m) { var s = String(Number(m[2]) + i); while (s.length < m[2].length) s = '0' + s; out.push(m[1] + s); }
            else if (set) { var k = set.indexOf(set === EN ? first.toUpperCase() : first) + i, t = ''; do { t = set[k % set.length] + t; k = Math.floor(k / set.length) - 1; } while (k >= 0); out.push(t); }
            else out.push(n === 1 ? first : first + ' ' + (i + 1));
        }
        return out;
    }
    function quickVals() {
        var n1 = Math.floor(num(val('whN1'))), n2 = Math.floor(num(val('whN2'))), lv = [];
        if (n1 > 0 && n1 <= 5000) lv.push({ kind: val('whK1'), names: names(val('whF1'), n1) });
        if (n1 > 0 && n2 > 0 && n1 * n2 <= 5000) lv.push({ kind: val('whK2'), names: names(val('whF2'), n2) });
        return { n1: n1, n2: n2, lv: lv };
    }
    function quickLive() {
        var v = quickVals(), e = document.getElementById('whPrev'); if (!e) return;
        if (v.n1 < 1) { e.textContent = 'כתוב כמה ליצור.'; saveBtn(document.getElementById('whSave'), false); return; }
        if (v.n1 + v.n1 * Math.max(0, v.n2) > 5000) { e.textContent = REASONS.too_many; saveBtn(document.getElementById('whSave'), false); return; }
        var a = v.lv[0], b = v.lv[1], T = function (l, last) { return l.kind + ' ' + l.names[last ? l.names.length - 1 : 0]; };
        e.textContent = 'ייווצרו ' + a.kind + ': ' + fmt(v.n1) + (b ? ', ' + b.kind + ': ' + fmt(v.n1 * v.n2) : '') + '. מ-' + T(a) + (b ? ', ' + T(b) : '') + ' עד ' + T(a, 1) + (b ? ', ' + T(b, 1) : '') + '.';
    }
    function sizes() {
        var p = X.by[S.cur], L = under(p), same = function (k) { var v = L[0][k]; return L.every(function (q) { return q[k] === v; }) ? v : null; };
        openDlg({ kind: 'sizes', p: p, n: L.length }, '<h3>מידות לכל ' + fmt(L.length) + ' מקומות האחסון ב' + esc(label(p)) + '</h3><div class="sub">רק שדה שתשנה יעודכן בכולם. שדה ריק: המידות היום לא אחידות.</div><div class="grid">' +
            f('whL', 'אורך (ס״מ)', same('lengthCm')) + f('whD', 'עומק (ס״מ)', same('depthCm')) + f('whH', 'גובה (ס״מ)', same('heightCm')) + f('whLift', 'כמה מהגובה נשאר פנוי להרמה (ס״מ)', same('liftCm')) + f('whKg', 'משקל מרבי (ק״ג)', same('maxKg')) + barsSel(same('barsInLength')) + '</div>' + foot('עדכן את כולם'));
        var d = S.dlg; d.was = {}; [['whL', 'lengthCm'], ['whD', 'depthCm'], ['whH', 'heightCm'], ['whLift', 'liftCm'], ['whKg', 'maxKg'], ['whBars', 'barsInLength']].forEach(function (k) { d.was[k[1]] = { id: k[0], v: val(k[0]) }; });
    }

    // העברה: בוחרים כמות, ומקום אחרי מקום עד המדף
    function move(key, from, side) {
        var b = X.bucket[key]; if (!b) return;
        var have = from ? qtyOf(b.rows.filter(function (r) { return r.place === from && r.side === side; })) : r2(b.total - b.placed);
        openMove({ kind: 'move', b: b, from: from, side: side, have: have, to: null, toSide: 0 });
    }
    function put() { openMove({ kind: 'move', put: true, b: null, from: 0, side: 0, have: 0, to: S.shelf, toSide: 0, find: '' }); }
    function openMove(d) { d.always = true; d.qty = d.have || ''; openDlg(d, ''); drawMove(); }
    function drawMove() {
        var d = S.dlg, b = d.b, h = '<h3>' + (d.put ? 'שים סחורה ב' + esc(pathText(X.by[d.to])) : d.from ? 'העברה ממקום למקום' : 'שים במקום') + '</h3>';
        if (d.put) {
            var q = d.find.trim().toLowerCase(), L = buckets().filter(function (x) { var p = prof(x.pid); return x.un > 0 && (!q || (pName(p) + ' ' + p.desc + ' ' + x.color).toLowerCase().indexOf(q) >= 0); })
                .sort(function (x, y) { return nat(pName(prof(x.pid)), pName(prof(y.pid))) || x.len - y.len; });
            h += '<div class="grid"><label class="wide">חיפוש<input type="text" id="whFind" autocomplete="off" placeholder="מק״ט, תיאור או צבע" value="' + esc(d.find) + '" oninput="KlilWarehouse.mv(\'find\',this.value)"></label>' +
                '<label class="wide">מה שמים, מתוך מה שללא מיקום<select id="whWhat" onchange="KlilWarehouse.mv(\'what\',this.value)"><option value="">בחר פרופיל</option>' + L.slice(0, 200).map(function (x) {
                    var p = prof(x.pid); return '<option value="' + esc(x.key) + '"' + (b === x ? ' selected' : '') + '>' + esc(pName(p) + ' ' + p.desc + ', ' + lenText(x.len) + ', ' + stateText(x.state, x.color) + ', ' + fmt(x.un) + ' מוטות') + '</option>';
                }).join('') + '</select></label></div>' + (L.length > 200 ? '<div class="d">מוצגים 200 ראשונים. החיפוש מצמצם.</div>' : !L.length ? '<div class="d">לא נמצאה סחורה ללא מיקום.</div>' : '');
        } else {
            var p0 = prof(b.pid);
            h += '<div class="box"><b>' + esc(pName(p0)) + '</b> ' + esc(p0.desc) + ', ' + lenText(b.len) + ', ' + esc(stateText(b.state, b.color)) + '<div class="d">' + (d.from ? 'נמצא ב' + esc(pathText(X.by[d.from])) + (sideText(X.by[d.from], d.side) ? ', ' + sideText(X.by[d.from], d.side) : '') + ': ' : 'ללא מיקום: ') + fmt(d.have) + ' מוטות</div></div>';
        }
        h += '<div class="grid"><label>כמה מוטות<input type="number" inputmode="numeric" min="0" step="any" id="whQty" value="' + esc(d.qty) + '" oninput="KlilWarehouse.mv(\'qty\',this.value)"></label></div>';
        if (!d.put) {
            var path = d.off ? [] : d.pick ? X.by[d.pick].path : [], lvl = 0, id = 0;
            h += '<h4>לאן</h4><div class="grid">';
            while (true) {
                var ks = kidsOf(id); if (!ks.length) break;
                var cur = path[lvl];
                h += '<label>' + esc(ks.every(function (k) { return k.kind === ks[0].kind; }) ? ks[0].kind : lvl ? 'מקום' : 'איפה') + '<select id="whLv' + lvl + '" onchange="KlilWarehouse.mv(\'pick\',this.value,' + id + ')"><option value="">בחר</option>' +
                    ks.map(function (k) { return '<option value="' + k.id + '"' + (cur === k ? ' selected' : '') + '>' + esc(label(k)) + '</option>'; }).join('') + (!lvl && d.from ? '<option value="off"' + (d.off ? ' selected' : '') + '>להוריד מהמקום (ללא מיקום)</option>' : '') + '</select></label>';
                if (!cur) break; id = cur.id; lvl++;
            }
            h += '</div>'; d.to = d.pick && !kidsOf(d.pick).length ? d.pick : null;
        }
        var t = d.to && X.by[d.to];
        if (t && t.barsInLength > 1) {
            h += '<h4>באיזה צד של המדף</h4><div class="bar seg">';
            for (var s = 1; s <= t.barsInLength; s++) h += '<button type="button" class="' + (d.toSide === s ? 'primary' : '') + '" aria-pressed="' + (d.toSide === s) + '" onclick="KlilWarehouse.mv(\'side\',' + s + ')">צד ' + SIDES[s - 1] + '</button>';
            h += '</div>';
        }
        h += '<div id="whInfo"></div>' + foot(d.put || !d.from ? 'שמור במקום' : 'העבר');
        var act = document.activeElement, fid = act && dlgEl().contains(act) ? act.id : '', c = 0; try { c = act.selectionStart; } catch (e) {}
        fill(h);
        if (fid) { var e2 = document.getElementById(fid); if (e2) { e2.focus(); try { e2.setSelectionRange(c, c); } catch (e) {} } }
        moveInfo();
    }
    // מה יהיה במדף אחרי ההעברה. אזהרות בלבד: רושמים מה שקורה באמת
    function moveInfo() {
        var d = S.dlg, e = document.getElementById('whInfo'); if (!e || !d) return;
        var t = d.to && X.by[d.to], q = num(d.qty), n = t ? (t.barsInLength > 1 ? d.toSide : 1) : 0, w = [], h = '';
        if (d.b && t && q > 0) {
            var x = [{ b: d.b, place: t.id, side: n || 1, qty: q }]; if (d.from === t.id) x.push({ b: d.b, place: t.id, side: d.side, qty: -q });
            var o = load(t, x); h = '<div class="box"><b>אחרי זה יהיו שם:</b> ' + esc(weightText(t, o)) + '. ' + esc(o.sides ? spaceText(t, o) : 'אין גודל חבילה, לכן המקום לא מחושב') + '.</div>';
            if (t.maxKg && o.kg > t.maxKg) w.push('זה מעל המשקל המרבי של המדף.');
            t.path.slice(0, -1).forEach(function (a) { if (!a.maxKg) return; var k = kgOf(stockIn(a)) + (d.from && X.by[d.from].path.indexOf(a) >= 0 ? 0 : q * barKg(prof(d.b.pid), d.b.len)); if (k > a.maxKg) w.push('זה מעל המשקל המרבי של ' + label(a) + '.'); });
            if (o.sides && n && o.sides[n - 1] < 0) w.push('לפי גודל החבילות אין שם מספיק מקום.');
            if (t.lengthCm) {
                var ls = {}; o.rows.forEach(function (r) { ls[r.side] = Math.max(ls[r.side] || 0, r.qty > 0 ? r.b.len : 0); });
                var sum = Object.keys(ls).reduce(function (s, k) { return s + ls[k]; }, 0) * 100;
                if (sum > num(t.lengthCm)) w.push('המוטות ארוכים מהמדף: ' + fmt(sum / 100) + ' מטר על ' + fmt(num(t.lengthCm) / 100) + '.');
            }
            if (t.shut) w.push(label(t.shut) + ': ' + (t.shut.note || 'סומן שלא להציע שם מקום') + '.');
        }
        e.innerHTML = h + (w.length ? '<div class="box"><b>שים לב:</b> ' + esc(w.join(' ')) + '</div>' : '');
        d.block = !(d.b && q > 0 && q <= d.have && (d.off || (t && n)));
        saveBtn(document.getElementById('whSave'), !d.block);
        msg(d.b && q > d.have ? 'יש שם רק ' + fmt(d.have) + ' מוטות.' : '');
    }
    function mv(k, v, base) {
        var d = S.dlg; if (!d) return;
        if (k === 'qty') { d.qty = v; moveInfo(); return; }
        if (k === 'find') { d.find = v; if (d.b) { d.b = null; d.have = 0; d.qty = ''; } }
        else if (k === 'what') { d.b = X.bucket[v] || null; d.have = d.b ? r2(d.b.total - d.b.placed) : 0; d.qty = d.have || ''; }
        else if (k === 'side') d.toSide = Number(v);
        else if (k === 'pick') {
            d.off = v === 'off'; d.toSide = 0; d.pick = d.off ? null : v ? Number(v) : base || null;
            // רמה שיש בה רק אפשרות אחת נבחרת לבד
            while (v && d.pick && kidsOf(d.pick).length === 1) d.pick = kidsOf(d.pick)[0].id;
        }
        drawMove();
    }

    function save() {
        var d = S.dlg; if (!d || d.busy) return;
        if (d.kind === 'edit') {
            var a = { kind: val('whKind'), name: val('whName'), parentId: val('whParent'), lengthCm: val('whL'), depthCm: val('whD'), heightCm: val('whH'), maxKg: val('whKg'), noAdvice: val('whNo'), note: val('whNote'),
                liftCm: document.getElementById('whLift') ? val('whLift') : d.p.liftCm, barsInLength: document.getElementById('whBars') ? val('whBars') : d.p.barsInLength };
            if (d.p) { a.id = d.p.id; a.updatedAt = d.p.updatedAt; }
            if (num(a.liftCm) && num(a.heightCm) && num(a.liftCm) >= num(a.heightCm)) return msg('הגובה להרמה צריך להיות קטן מהגובה.');
            return send('klil_wh_place_save', { p: a }, function (r) { return (d.p ? 'נשמר: ' : 'נוסף: ') + r.place.kind + ' ' + r.place.name; });
        }
        if (d.kind === 'quick') {
            var v = quickVals(), leaf = { lengthCm: val('whL'), depthCm: val('whD'), heightCm: val('whH'), liftCm: val('whLift'), maxKg: val('whKg'), barsInLength: val('whBars') };
            if (!v.lv.length) return msg('כתוב כמה ליצור.');
            if (num(leaf.liftCm) && num(leaf.heightCm) && num(leaf.liftCm) >= num(leaf.heightCm)) return msg('הגובה להרמה צריך להיות קטן מהגובה.');
            return send('klil_wh_build', { p: { parentId: S.cur, levels: v.lv, leaf: leaf } }, function (r) { return 'נוצרו ' + fmt(r.made) + ' מקומות.'; });
        }
        if (d.kind === 'sizes') {
            var p = {}; Object.keys(d.was).forEach(function (k) { var now = val(d.was[k].id); if (now !== d.was[k].v) p[k] = now; });
            return send('klil_wh_leaves_save', { p_id: d.p.id, p: p }, function (r) { return 'עודכנו ' + fmt(r.changed) + ' מקומות.'; });
        }
        if (d.kind === 'move' && !d.block) {
            var b = d.b, m = { profileId: b.pid, lengthM: b.len, state: b.state, color: b.color, qty: num(d.qty) };
            if (d.from) { m.fromPlace = d.from; m.fromSide = d.side; }
            if (!d.off) { m.toPlace = d.to; m.toSide = d.toSide || null; }
            var where = d.off ? 'ללא מיקום' : pathText(X.by[d.to]);
            return send('klil_wh_move', { p: m }, function () { return fmt(m.qty) + ' מוטות של ' + pName(prof(b.pid)) + ' רשומים עכשיו ב' + where + '.'; });
        }
    }
    // האישור השני עם שם הפריט נשאל ב-klil-admin-nav.js (כל כפתור "מחק")
    async function del(id) {
        var p = X.by[id]; if (!p) return;
        var r = await rpc('klil_wh_place_delete', { p_id: id });
        if (r && r.ok) toast('נמחק: ' + label(p), 'success'); else toast(reason(r), 'error');
        refresh();
    }
    async function calcSave() {
        var v = calcVals(); if (!v.p) return;
        saveBtn(document.getElementById('whCsave'), false);
        var r = await rpc('klil_wh_bundle_save', { p_profile: v.p.id, p: v.b });
        if (r && r.ok) { S.bundles[v.p.id] = { w: v.b.w, h: v.b.h, bars: v.b.bars }; toast('גודל החבילה של ' + pName(v.p) + ' נשמר.', 'success'); } else toast(reason(r), 'error');
        calcPaint();
    }
    function calc(k, v) {
        var c = S.calc, was = k === 't' ? findProf(c.t) : null; c[k] = v;
        if (k === 't') { // לפרופיל שיש לו גודל חבילה שמור: הוא נטען לבד
            var p = findProf(v), b = p && S.bundles[p.id];
            if (p && (!was || was.id !== p.id)) { c.w = b ? b.w : ''; c.h = b ? b.h : ''; c.bars = b ? b.bars : ''; [['whCw', c.w], ['whCh', c.h], ['whCb', c.bars]].forEach(function (x) { var e = document.getElementById(x[0]); if (e) e.value = x[1]; }); }
        }
        calcPaint();
    }

    // ---------- ניווט: כל מסך פנימי הוא צעד אחד ב"חזור" (klil-nav.js) ----------
    function top() { var el = root(); if (el) el.scrollTop = 0; }
    function go(fn) { fn(); S.drawn = 0; render(); top(); }
    function navGet() { return S.view === 'build' ? (S.cur ? 'b' + S.cur : '') : S.shelf ? 's' + S.shelf + ':' + S.mode : S.mode === 'profile' ? '' : S.mode; }
    function navSet(v) {
        v = String(v || '');
        go(function () {
            if (S.view === 'build') { S.cur = /^b\d+$/.test(v) ? Number(v.slice(1)) : null; return; }
            var m = v.match(/^s(\d+):(\w+)$/); S.shelf = m ? Number(m[1]) : null; S.mode = m ? m[2] : v || 'profile';
        });
    }
    function menu(v) { S.view = v; S.cur = null; S.shelf = null; S.mode = 'profile'; S.q = S.pq = ''; S.unplacedOnly = S.emptyOnly = false; S.drawn = 0; render(); top(); }

    // ---------- הלשונית ----------
    function ensure() {
        var bar = document.querySelector('#profileManagerOverlay .mgr-tabs'), body = document.querySelector('#profileManagerOverlay .mgr-modal-body');
        if (!bar || !body) return false;
        css();
        if (!document.getElementById('mgrTabWarehouseBtn')) {
            var b = document.createElement('button'); b.type = 'button'; b.id = 'mgrTabWarehouseBtn'; b.className = 'mgr-tab-btn'; b.textContent = 'מחסן';
            b.onclick = function () { window.switchMgrTab('warehouse'); }; bar.appendChild(b);
        }
        if (!root()) { var d = document.createElement('div'); d.id = 'mgrTabWarehouse'; d.className = 'kwh'; d.style.display = 'none'; body.appendChild(d); }
        return true;
    }
    function show() {
        if (!ensure()) return;
        Array.prototype.forEach.call(document.querySelector('#profileManagerOverlay .mgr-modal-body').children, function (c) { if (c.id !== 'mgrTabWarehouse') c.style.display = 'none'; });
        document.querySelectorAll('#profileManagerOverlay .mgr-tab-btn').forEach(function (b) { b.classList.remove('active'); });
        document.querySelectorAll('.active-header-tab').forEach(function (b) { b.classList.remove('active-header-tab'); });
        document.body.classList.remove('admin-chat-tab-open');
        document.getElementById('mgrTabWarehouseBtn').classList.add('active');
        root().style.display = 'block';
        render(); refresh();
    }
    function wrap() {
        var orig = window.switchMgrTab;
        if (typeof orig !== 'function' || orig.__klilWh) return;
        var w = function (tab) {
            if (tab === 'warehouse') { show(); return; }
            var el = root(); if (el) el.style.display = 'none';
            var b = document.getElementById('mgrTabWarehouseBtn'); if (b) b.classList.remove('active');
            var r = orig.apply(this, arguments); ensure(); return r;
        };
        Object.keys(orig).forEach(function (k) { if (!(k in w)) w[k] = orig[k]; });
        w.__klilWh = true; window.switchMgrTab = w;
    }

    window.KlilWarehouse = {
        menu: menu, refresh: refresh, open: function (id) { go(function () { S.cur = id || null; }); }, mode: function (m) { go(function () { S.mode = m; S.shelf = null; }); },
        shelf: function (id) { go(function () { S.shelf = id; }); }, set: function (k, v) { S[k] = v; S.drawn = 0; render(); },
        edit: edit, quick: quick, sizes: sizes, del: del, move: move, put: put, mv: mv, save: save, close: close,
        calc: calc, calcSave: calcSave, calcFor: function (id) { var b = S.bundles[id] || {}; go(function () { S.shelf = null; S.mode = 'calc'; S.calc = Object.assign(S.calc || { len: 6, type: '' }, { t: pText(prof(id)), w: b.w || '', h: b.h || '', bars: b.bars || '' }); }); },
        navGet: navGet, navSet: navSet, _state: S, _fit: fit, _names: names, _index: function () { return X; }
    };
    function boot() { wrap(); ensure(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
    window.addEventListener('load', boot);
})(window, document);
