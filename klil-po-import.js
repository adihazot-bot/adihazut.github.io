/* klil-po-import.js — 21.12.2026 (יורם): ייבוא הזמנת רכש מקובץ של ספק, בתוך אסקור, בלי שירות בתשלום.
   אקסל / CSV (SheetJS), PDF עם טקסט (pdf.js), תמונה או PDF סרוק (tesseract.js, עברית ואנגלית). הכול רץ בדפדפן.
   תמיד מסך בדיקה לפני שהשורות נכנסות להזמנה. מיפוי העמודות נשמר לכל ספק לפעם הבאה.
   להסרה: למחוק את תגית הסקריפט ב-index.html. */
(function () {
    'use strict';
    var LIBS = {
        xlsx: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
        pdf: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.min.js',
        pdfWorker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.worker.min.js',
        ocr: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'
    };
    var MAP_KEY = 'klil_po_import_map_v1';
    var ROLES = [['code', 'מק״ט'], ['qty', 'כמות'], ['length', 'אורך'], ['color', 'צבע'], ['price', 'מחיר'], ['weight', 'משקל']];
    var HINTS = {
        code: /(מק["״']?ט|קוד|code|item|article|part|model|sku|profile|פרופיל)/i,
        qty: /(כמות|qty|quantity|pcs|pieces|יח|מוטות|bars?)/i,
        length: /(אורך|length|len|\bm\b|מטר)/i,
        color: /(צבע|גוון|colou?r|finish|ral)/i,
        price: /(מחיר|price|unit ?price|usd|\$|₪)/i,
        weight: /(משקל|weight|n\.?w|g\.?w|kgs?\b)/i
    };
    // 21.12 (דוגמת וואצ'אנג): קודם מילה חזקה, ורק אחר כך החלשה. "משקל למטר" הוא לא אורך, "סכום" הוא לא מחיר
    var STRONG = {
        code: /(קוד ספק|מק["״']?ט ספק|supplier code|customer no|^מק["״']?ט$|^code$|^item$)/i,
        qty: /(כמות|qty|quantity|pcs|pieces)/i,
        length: /(אורך|length)/i,
        color: /(צבע|גוון|colou?r)/i,
        price: /(מחיר|price)/i,
        weight: /(משקל|weight|n\.?w\.?|net)/i
    };
    var NOT = { length: /(משקל|weight)/i, price: /(סכום|amount|total|סה["״]?כ)/i, code: /(שורה|^#$|line)/i, weight: /(למטר|למ["׳']|per ?m\b|\/ ?m\b|kg\/m|מחיר|price)/i };
    var TOTAL_ROW = /^(סה["״]?כ|total|sum)/i;
    var st = null;

    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/[,₪$\s]/g, '')); return isFinite(n) ? n : NaN; }
    function norm(v) { return String(v == null ? '' : v).replace(/\s+/g, '').toUpperCase(); }
    function toast(m, t) { try { (window.showToast || alert)(m, t || 'info'); } catch (e) {} }
    function loadScript(src) {
        return new Promise(function (ok, bad) {
            if (document.querySelector('script[data-klil-lib="' + src + '"]')) { var t = setInterval(function () { if (ready(src)) { clearInterval(t); ok(); } }, 100); setTimeout(function () { clearInterval(t); ready(src) ? ok() : bad(new Error('load')); }, 30000); return; }
            var s = document.createElement('script'); s.src = src; s.async = true; s.setAttribute('data-klil-lib', src);
            s.onload = function () { ok(); }; s.onerror = function () { bad(new Error('לא הצלחתי לטעון את הכלי לקריאת הקובץ (אין חיבור?)')); };
            document.head.appendChild(s);
        });
    }
    function ready(src) { return src === LIBS.xlsx ? !!window.XLSX : src === LIBS.pdf ? !!window.pdfjsLib : src === LIBS.ocr ? !!window.Tesseract : true; }

    // ---------- קריאת הקובץ לטבלה (מערך שורות של תאים) ----------
    async function readExcel(file) {
        await loadScript(LIBS.xlsx);
        var buf = await file.arrayBuffer();
        var wb = window.XLSX.read(buf, { type: 'array' });
        var ws = wb.Sheets[wb.SheetNames[0]];
        return window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
    }
    function linesToRows(lines) {
        return lines.map(function (l) { return String(l).split(/\t|\s{2,}|\s*\|\s*/).map(function (c) { return c.trim(); }).filter(function (c) { return c !== ''; }); })
            .filter(function (r) { return r.length > 0; });
    }
    async function ocrCanvasOrFile(src, progress) {
        await loadScript(LIBS.ocr);
        var res = await window.Tesseract.recognize(src, 'heb+eng', { logger: function (m) { if (m && m.status === 'recognizing text' && progress) progress(Math.round((m.progress || 0) * 100)); } });
        return linesToRows(String(res && res.data && res.data.text || '').split(/\r?\n/));
    }
    async function readPdf(file, progress) {
        await loadScript(LIBS.pdf);
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = LIBS.pdfWorker;
        var pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
        var rows = [], textChars = 0, pages = Math.min(pdf.numPages, 20);
        for (var p = 1; p <= pages; p++) {
            var page = await pdf.getPage(p), tc = await page.getTextContent();
            var items = tc.items.filter(function (i) { return String(i.str || '').trim(); });
            textChars += items.reduce(function (a, i) { return a + String(i.str).trim().length; }, 0);
            // שורה לפי גובה, תא לפי רווח אופקי
            var byY = {};
            items.forEach(function (i) { var y = Math.round(i.transform[5] / 3) * 3; (byY[y] = byY[y] || []).push(i); });
            Object.keys(byY).map(Number).sort(function (a, b) { return b - a; }).forEach(function (y) {
                var its = byY[y].sort(function (a, b) { return a.transform[4] - b.transform[4]; });
                var cells = [], cur = '', lastEnd = null;
                its.forEach(function (i) {
                    var x = i.transform[4];
                    if (lastEnd != null && x - lastEnd > 8) { cells.push(cur.trim()); cur = ''; }
                    cur += (cur && lastEnd != null && x - lastEnd > 1.5 ? ' ' : '') + i.str;
                    lastEnd = x + (i.width || 0);
                });
                if (cur.trim()) cells.push(cur.trim());
                if (cells.length) rows.push(cells);
            });
        }
        if (textChars >= 20 * pages) return { rows: rows, ocr: false };
        // PDF סרוק: מציירים כל עמוד ומפעילים זיהוי טקסט
        var all = [];
        for (var q = 1; q <= Math.min(pdf.numPages, 5); q++) {
            var pg = await pdf.getPage(q), vp = pg.getViewport({ scale: 2.2 });
            var cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
            await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
            all = all.concat(await ocrCanvasOrFile(cv, progress));
        }
        return { rows: all, ocr: true };
    }

    // ---------- התאמה לקטלוג ----------
    function buildIndex(supId) {
        var cat = window.KlilPurchase.importCatalog(), byCat = {}, byId = {};
        cat.forEach(function (c) { if (c.inactive) return; byId[String(c.id)] = c; if (c.cat) byCat[norm(c.cat)] = byCat[norm(c.cat)] || c; });
        var bySup = {};
        window.KlilPurchase.importSku().forEach(function (r) {
            if (supId != null && Number(r.supplier_id) !== Number(supId)) return;
            var c = byCat[norm(r.our_code)]; if (c && r.supplier_code) bySup[norm(r.supplier_code)] = c;
        });
        return { cat: cat, byCat: byCat, byId: byId, bySup: bySup };
    }
    function matchCode(ix, raw) {
        var k = norm(raw); if (!k) return null;
        if (ix.bySup[k]) return { c: ix.bySup[k], how: 'מק״ט ספק' };
        if (ix.byCat[k]) return { c: ix.byCat[k], how: 'מק״ט קליל' };
        return null;
    }
    function guessMap(rows, ix, saved) {
        if (saved && saved.code != null) return saved;
        var width = rows.reduce(function (a, r) { return Math.max(a, r.length); }, 0), m = { header: -1 };
        // שורת כותרת: הראשונה מבין 15 שיש בה מילה של מק"ט וגם של כמות
        for (var h = 0; h < Math.min(rows.length, 15); h++) {
            var t = rows[h].join(' ');
            if (HINTS.code.test(t) && HINTS.qty.test(t)) { m.header = h; break; }
        }
        if (m.header >= 0) ROLES.forEach(function (r) {
            var role = r[0], hdr = rows[m.header];
            var free = function (i) { return !Object.keys(m).some(function (k) { return m[k] === i && k !== 'header'; }); };
            var okCell = function (c) { return !(NOT[role] && NOT[role].test(c)); };
            var i = hdr.findIndex(function (c, j) { return free(j) && okCell(c) && STRONG[role].test(String(c).trim()); });
            if (i < 0) i = hdr.findIndex(function (c, j) { return free(j) && okCell(c) && HINTS[role].test(c); });
            if (i >= 0) m[role] = i;
        });
        if (m.header >= 0 && m.price != null && /(ק["״]?ג|kg)/i.test(rows[m.header][m.price])) m.ptypeGuess = 'kg';
        if (m.code == null) { // לפי התוכן: העמודה עם הכי הרבה התאמות לקטלוג
            var best = -1, bestN = 0;
            for (var c = 0; c < width; c++) {
                var n = rows.slice(0, 200).filter(function (r) { return matchCode(ix, r[c]); }).length;
                if (n > bestN) { bestN = n; best = c; }
            }
            if (best >= 0) m.code = best;
        }
        if (m.qty == null) { // עמודה של מספרים שלמים קטנים
            for (var q = 0; q < width; q++) {
                if (q === m.code) continue;
                var vals = rows.slice(m.header + 1, m.header + 60).map(function (r) { return num(r[q]); }).filter(function (v) { return isFinite(v); });
                if (vals.length >= 2 && vals.every(function (v) { return v > 0 && v < 100000 && Math.round(v) === v; })) { m.qty = q; break; }
            }
        }
        return m;
    }
    function buildLines() {
        var m = st.map, out = [];
        st.rows.forEach(function (r, i) {
            if (i <= m.header) return;
            var code = m.code != null ? r[m.code] : '';
            if (!String(code || '').trim()) return;
            if (TOTAL_ROW.test(String(code).trim()) || r.some(function (c) { return TOTAL_ROW.test(String(c).trim()); }) && !matchCode(st.ix, code)) return; // שורת סיכום
            var hit = matchCode(st.ix, code);
            var qty = m.qty != null ? num(r[m.qty]) : NaN, len = m.length != null ? num(r[m.length]) : NaN;
            if (isFinite(len) && len > 100) len = len / 1000; // מ"מ למטר
            var kg = m.weight != null ? num(r[m.weight]) : NaN;
            out.push({ row: i, raw: String(code).trim(), itemId: hit ? hit.c.id : '', how: hit ? hit.how : '', kg: isFinite(kg) && kg > 0 ? kg : '',
                qty: isFinite(qty) && qty > 0 ? Math.round(qty) : '', length: isFinite(len) && len > 0 ? len : 6,
                color: m.color != null ? String(r[m.color] || '').trim() : '', price: m.price != null && isFinite(num(r[m.price])) ? num(r[m.price]) : '', on: !!hit || st.mode === 'recv' });
        });
        return out.slice(0, 500);
    }

    // ---------- מסך בדיקה ----------
    function catOptions(sel) {
        return '<option value="">לא נמצא, לבחור…</option>' + st.ix.cat.filter(function (c) { return !c.inactive; }).map(function (c) {
            return '<option value="' + esc(c.id) + '"' + (String(c.id) === String(sel) ? ' selected' : '') + '>' + esc((window.klilProfileNo ? window.klilProfileNo(c.id) : c.id) + ' · ' + c.cat + ' · ' + c.desc) + '</option>';
        }).join('');
    }
    function render() {
        var el = document.getElementById('klilPoImp');
        if (!st) { if (el) el.remove(); return; }
        if (!el) { el = document.createElement('div'); el.id = 'klilPoImp'; document.body.appendChild(el); }
        if (st.mode === 'recv') return renderRecv(el);
        var width = st.rows.reduce(function (a, r) { return Math.max(a, r.length); }, 0);
        var colOpt = function (role) {
            var h = '<option value="">—</option>';
            for (var c = 0; c < width; c++) {
                var sample = (st.rows[st.map.header >= 0 ? st.map.header : 0] || [])[c] || '';
                h += '<option value="' + c + '"' + (st.map[role] === c ? ' selected' : '') + '>עמודה ' + (c + 1) + (sample ? ' (' + esc(String(sample).slice(0, 18)) + ')' : '') + '</option>';
            }
            return h;
        };
        var ok = st.lines.filter(function (l) { return l.on && l.itemId && l.qty > 0; }).length;
        var h = '<div class="box"><h3>📥 ייבוא הזמנה מקובץ · ' + esc(st.fileName) + '</h3>';
        if (st.ocr) h += '<div class="warn">הקובץ סרוק, הטקסט זוהה מתמונה. כדאי לעבור על כל שורה: זיהוי כזה טועה לפעמים במספרים.</div>';
        h += '<div class="maps">' + ROLES.map(function (r) { return '<label>' + r[1] + ' <select onchange="KlilPoImport.map(\'' + r[0] + '\',this.value)">' + colOpt(r[0]) + '</select></label>'; }).join('') +
            '<label>שורת כותרת <input type="number" min="0" value="' + (st.map.header + 1) + '" style="width:60px" onchange="KlilPoImport.map(\'header\',this.value)"></label>' +
            '<label>המחיר הוא <select onchange="KlilPoImport.ptype(this.value)"><option value="unit"' + (st.ptype !== 'kg' ? ' selected' : '') + '>למוט</option><option value="kg"' + (st.ptype === 'kg' ? ' selected' : '') + '>לק״ג</option></select></label></div>';
        h += '<div class="muted">' + st.lines.length + ' שורות בקובץ · ' + ok + ' מוכנות להוספה · שורה אדומה = לא נמצא פרופיל, כתומה = חסרה כמות</div>';
        h += '<div class="tbl"><table><thead><tr><th>✓</th><th>מהקובץ</th><th>פרופיל באסקור</th><th>כמות</th><th>אורך</th><th>צבע</th><th>מחיר</th></tr></thead><tbody>';
        st.lines.forEach(function (l, i) {
            var cls = !l.itemId ? 'bad' : !(l.qty > 0) ? 'mid' : '';
            h += '<tr class="' + cls + '"><td><input type="checkbox"' + (l.on ? ' checked' : '') + ' onchange="KlilPoImport.line(' + i + ',\'on\',this.checked)"></td>' +
                '<td>' + esc(l.raw) + (l.how ? '<div class="muted">' + esc(l.how) + '</div>' : '') + '</td>' +
                '<td><select onchange="KlilPoImport.line(' + i + ',\'itemId\',this.value)">' + catOptions(l.itemId) + '</select></td>' +
                '<td><input type="number" min="0" style="width:70px" value="' + esc(l.qty) + '" onchange="KlilPoImport.line(' + i + ',\'qty\',this.value)"></td>' +
                '<td><input type="number" min="0.5" step="0.5" style="width:60px" value="' + esc(l.length) + '" onchange="KlilPoImport.line(' + i + ',\'length\',this.value)"></td>' +
                '<td><input type="text" style="width:80px" value="' + esc(l.color) + '" onchange="KlilPoImport.line(' + i + ',\'color\',this.value)"></td>' +
                '<td><input type="number" min="0" step="0.01" style="width:70px" value="' + esc(l.price) + '" onchange="KlilPoImport.line(' + i + ',\'price\',this.value)"></td></tr>';
        });
        h += '</tbody></table></div><div class="bar"><button class="go" onclick="KlilPoImport.apply()"' + (ok ? '' : ' disabled') + '>✅ הוסף ' + ok + ' שורות להזמנת הרכש</button><button onclick="KlilPoImport.close()">ביטול</button></div></div>';
        var box = el.querySelector('.tbl'), y = box ? box.scrollTop : 0;
        el.innerHTML = h;
        var nb = el.querySelector('.tbl'); if (nb) nb.scrollTop = y;
    }
    function css() {
        if (document.getElementById('klilPoImpCss')) return;
        var s = document.createElement('style'); s.id = 'klilPoImpCss';
        s.textContent = '#klilPoImp{position:fixed;inset:0;z-index:1000010;background:rgba(15,23,42,.6);display:flex;align-items:flex-start;justify-content:center;padding:4vh 14px;direction:rtl;font-family:inherit}' +
            '#klilPoImp .box{background:#f8fafc;border-radius:12px;max-width:1100px;width:100%;max-height:90vh;display:flex;flex-direction:column;padding:16px;box-shadow:0 20px 50px rgba(0,0,0,.3)}' +
            '#klilPoImp h3{margin:0 0 8px;color:#002060}#klilPoImp .maps{display:flex;flex-wrap:wrap;gap:10px;margin:6px 0;font-size:.85rem}' +
            '#klilPoImp .tbl{overflow:auto;flex:1;border:1px solid #cbd5e1;border-radius:8px;background:#fff;margin-top:6px}#klilPoImp table{width:100%;border-collapse:collapse;font-size:.85rem}' +
            '#klilPoImp th{background:#002060;color:#fff;padding:6px;position:sticky;top:0}#klilPoImp td{border-bottom:1px solid #e2e8f0;padding:4px 6px}' +
            '#klilPoImp .sum{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0;font-weight:bold;font-size:.88rem}#klilPoImp .sum span{padding:4px 10px;border-radius:999px;background:#e2e8f0}#klilPoImp .sum .ok{background:#dcfce7;color:#166534}#klilPoImp .sum .ov{background:#dbeafe;color:#1e3a8a}#klilPoImp .sum .sh{background:#ffedd5;color:#9a3412}#klilPoImp .sum .bad{background:#fee2e2;color:#991b1b}' +
            '#klilPoImp .okline{background:#dcfce7;border:1px solid #86efac;border-radius:8px;padding:6px 10px;margin:4px 0;font-size:.85rem;color:#166534;font-weight:bold}' +
            '#klilPoImp .mis{color:#b91c1c;font-weight:bold}#klilPoImp tr.misr td:first-child{box-shadow:inset -4px 0 0 #dc2626}#klilPoImp th .sub{font-weight:normal;font-size:.72rem;opacity:.85}' +
            '#klilPoImp td.kgbad{color:#b91c1c;font-weight:bold}#klilPoImp td.kgok{color:#166534}#klilPoImp tr.tot td{background:#e2e8f0}' +
            '#klilPoImp tr.okr td{background:#f0fdf4}#klilPoImp tr.ovr td{background:#eff6ff}#klilPoImp tr.shr td{background:#fff7ed}#klilPoImp h4{margin:10px 6px 4px;color:#002060}' +
            '#klilPoImp tr.bad td{background:#fee2e2}#klilPoImp tr.mid td{background:#ffedd5}#klilPoImp select{max-width:330px}' +
            '#klilPoImp .muted{color:#64748b;font-size:.78rem}#klilPoImp .warn{background:#fef3c7;border:1px solid #f59e0b;border-radius:8px;padding:6px 10px;margin:4px 0;font-size:.85rem}' +
            '#klilPoImp .bar{display:flex;gap:8px;margin-top:10px}#klilPoImp button{padding:8px 14px;border-radius:8px;border:1px solid #94a3b8;background:#fff;cursor:pointer;font-weight:bold}' +
            '#klilPoImp button.go{background:#16a34a;color:#fff;border-color:#16a34a}#klilPoImp button[disabled]{opacity:.5;cursor:default}' +
            '#klilPoImpBusy{position:fixed;inset:0;z-index:1000011;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;color:#fff;font-size:1.1rem;font-weight:bold;direction:rtl}';
        document.head.appendChild(s);
    }
    function busy(text) {
        var b = document.getElementById('klilPoImpBusy');
        if (text == null) { if (b) b.remove(); return; }
        if (!b) { b = document.createElement('div'); b.id = 'klilPoImpBusy'; document.body.appendChild(b); }
        b.textContent = text;
    }
    function savedMaps() { try { return JSON.parse(localStorage.getItem(MAP_KEY) || '{}') || {}; } catch (e) { return {}; } }

    async function start(mode) {
        var recv = mode === 'recv';
        var ctx = window.KlilPurchase && (recv ? window.KlilPurchase.recvCtx && window.KlilPurchase.recvCtx() : window.KlilPurchase.importCtx && window.KlilPurchase.importCtx());
        if (!ctx) return;
        if (!recv && ctx.locked) { toast('כבר נקלטה סחורה מההזמנה הזו, אי אפשר להוסיף לה שורות.', 'error'); return; }
        if (!recv && !ctx.supplierId) { toast('צריך לבחור ספק לפני הייבוא, כדי להתאים את המק״טים שלו.', 'error'); return; }
        var inp = document.createElement('input'); inp.type = 'file';
        inp.accept = '.xlsx,.xls,.csv,.pdf,image/*';
        inp.onchange = async function () {
            var f = inp.files && inp.files[0]; if (!f) return;
            css(); busy('קורא את הקובץ…');
            try {
                var rows, ocr = false, name = f.name.toLowerCase();
                if (/\.(xlsx|xls|csv)$/.test(name)) rows = await readExcel(f);
                else if (/\.pdf$/.test(name) || f.type === 'application/pdf') { var r = await readPdf(f, function (p) { busy('מזהה טקסט מהקובץ הסרוק… ' + p + '%'); }); rows = r.rows; ocr = r.ocr; }
                else if (/^image\//.test(f.type)) { ocr = true; rows = await ocrCanvasOrFile(f, function (p) { busy('מזהה טקסט מהתמונה… ' + p + '%'); }); }
                else throw new Error('סוג קובץ לא נתמך. אפשר אקסל, PDF או תמונה.');
                rows = (rows || []).map(function (r) { return (r || []).map(function (c) { return String(c == null ? '' : c).trim(); }); }).filter(function (r) { return r.some(function (c) { return c; }); });
                if (!rows.length) throw new Error('לא נמצא טקסט בקובץ.');
                begin(rows, f.name, ocr, ctx, recv);
                busy(null); render();
            } catch (e) { busy(null); toast('הייבוא נכשל: ' + (e && e.message ? e.message : e), 'error'); }
        };
        inp.click();
    }

    function begin(rows, fileName, ocr, ctx, recv) {
        var ix = buildIndex(ctx.supplierId), maps = savedMaps(), key = (recv ? 'r' : '') + ctx.supplierId;
        st = { mode: recv ? 'recv' : 'po', ctx: recv ? ctx : null, mapKey: key, fileName: fileName || 'test', rows: rows, ocr: !!ocr, ix: ix, sup: ctx.supplierId, ptype: (maps[key] && maps[key].ptype) || 'unit' };
        st.map = guessMap(rows, ix, maps[key]);
        if (!(maps[key] && maps[key].ptype) && st.map.ptypeGuess) st.ptype = st.map.ptypeGuess;
        st.lines = buildLines();
    }
    function fromRows(rows, fileName, ocr, mode) { // לבדיקות: טבלה מוכנה במקום קובץ
        var recv = mode === 'recv';
        var ctx = recv ? window.KlilPurchase.recvCtx() : window.KlilPurchase.importCtx(); if (!ctx || (!recv && !ctx.supplierId)) return false;
        css(); begin(rows, fileName, ocr, ctx, recv); render(); return true;
    }

    // ---------- קליטה מקובץ הספק: השוואה לשורות הזמנת הרכש ----------
    function recvCompare() {
        var items = st.ctx.items, hasLen = st.map.length != null;
        var res = items.map(function (it) { return { it: it, qty: 0, kg: 0, kgAll: true, n: 0, lens: {}, cols: {}, codes: {}, prices: {} }; });
        var extra = [], unknown = [], ambig = [];
        st.lines.forEach(function (l, li) {
            if (!l.on) return;
            if (!l.itemId) { unknown.push(li); return; }
            var cands;
            if (l.target != null && l.target !== '') cands = items.filter(function (it) { return it.i === Number(l.target); });
            else {
                cands = items.filter(function (it) { return it.itemId === String(l.itemId) && (!hasLen || Math.abs(it.length - num(l.length)) < 0.05); });
                // אורך שונה מההזמנה: משייכים לשורה של אותו פרופיל אם יש רק אחת, ומסמנים את ההפרש באורך
                if (!cands.length && hasLen) { var same = items.filter(function (it) { return it.itemId === String(l.itemId); }); if (same.length === 1) cands = same; }
                if (cands.length > 1 && l.color) { var nc = norm(l.color), c2 = cands.filter(function (it) { return norm(it.color) && nc.indexOf(norm(it.color)) >= 0; }); if (c2.length === 1) cands = c2; }
            }
            if (!cands.length) { extra.push(li); return; }
            if (cands.length > 1) { ambig.push(li); return; }
            var r = res[cands[0].i], q = l.qty > 0 ? l.qty : 0;
            r.qty += q; r.n++; if (l.kg > 0) r.kg += l.kg; else if (q > 0) r.kgAll = false;
            if (hasLen) r.lens[fmtN(l.length, 3)] = 1;
            if (st.map.color != null) r.cols[String(l.color || '').trim() || '—'] = 1;
            r.codes[String(l.raw).trim()] = 1;
            if (st.map.price != null && l.price !== '' && isFinite(num(l.price))) r.prices[num(l.price)] = 1;
        });
        return { res: res, extra: extra, unknown: unknown, ambig: ambig };
    }
    function fmtN(v, d) { return Number(v || 0).toLocaleString('he-IL', { maximumFractionDigits: d == null ? 0 : d }); }
    function renderRecv(el) {
        var c = recvCompare(), width = st.rows.reduce(function (a, r) { return Math.max(a, r.length); }, 0);
        var colOpt = function (role) {
            var h = '<option value="">—</option>';
            for (var k = 0; k < width; k++) {
                var sample = (st.rows[st.map.header >= 0 ? st.map.header : 0] || [])[k] || '';
                h += '<option value="' + k + '"' + (st.map[role] === k ? ' selected' : '') + '>עמודה ' + (k + 1) + (sample ? ' (' + esc(String(sample).slice(0, 18)) + ')' : '') + '</option>';
            }
            return h;
        };
        var nOk = 0, nOver = 0, nShort = 0, nDoneOver = 0;
        c.res.forEach(function (r) {
            var left = r.it.left;
            if (r.qty === left) { if (left > 0 || r.qty > 0) nOk++; }
            else if (r.qty > left) { nOver++; if (!(left > 0)) nDoneOver++; }
            else nShort++;
        });
        var h = '<div class="box"><h3>📄 השוואה לקובץ הספק · ' + esc(st.ctx.poNumber) + ' · ' + esc(st.fileName) + '</h3>';
        if (st.ocr) h += '<div class="warn">הקובץ סרוק, הטקסט זוהה מתמונה. כדאי לבדוק כל מספר: זיהוי כזה טועה לפעמים.</div>';
        h += '<div class="maps">' + ROLES.map(function (r) { return '<label>' + r[1] + ' <select onchange="KlilPoImport.map(\'' + r[0] + '\',this.value)">' + colOpt(r[0]) + '</select></label>'; }).join('') +
            '<label>שורת כותרת <input type="number" min="0" value="' + (st.map.header + 1) + '" style="width:60px" onchange="KlilPoImport.map(\'header\',this.value)"></label>' +
            '<label>המחיר בקובץ הוא <select onchange="KlilPoImport.ptype(this.value)"><option value="unit"' + (st.ptype !== 'kg' ? ' selected' : '') + '>למוט</option><option value="kg"' + (st.ptype === 'kg' ? ' selected' : '') + '>לק״ג</option></select></label></div>';
        // 21.12 (יורם): מספר ההזמנה שכתוב בקובץ מול הזמנת הרכש
        var poNums = {}; st.rows.slice(0, 400).forEach(function (r) { r.forEach(function (cell) { String(cell || '').replace(/\bP\.?O\.?\s*(?:no\.?|#|:)?\s*[-:]?\s*([A-Z]*\d[\w-]{2,})/gi, function (m0, n) { poNums[String(n).toUpperCase()] = 1; return m0; }); }); });
        var poList = Object.keys(poNums), mine = norm(st.ctx.poNumber).replace(/^PO-?/, '');
        var poMatch = poList.some(function (n) { return n.replace(/^PO-?/, '').replace(/^-/, '') === mine; });
        h += !poList.length ? '<div class="warn">מספר הזמנה: לא נמצא בקובץ. כדאי לוודא שהקובץ שייך ל־' + esc(st.ctx.poNumber) + '.</div>'
            : poMatch ? '<div class="okline">✓ מספר ההזמנה בקובץ תואם ל־' + esc(st.ctx.poNumber) + '</div>'
            : '<div class="warn">מספר הזמנה: בקובץ כתוב ' + esc(poList.slice(0, 3).join(', ')) + ', וזו ' + esc(st.ctx.poNumber) + '. כדאי לוודא שזה הקובץ הנכון (ייתכן שזה המספר של הספק).</div>';
        h += '<div class="sum"><span class="ok">✓ תואם: ' + nOk + '</span><span class="ov">▲ עודף: ' + nOver + '</span><span class="sh">▼ חוסר: ' + nShort + '</span>' +
            '<span class="ex">לא בהזמנה: ' + c.extra.length + '</span><span class="bad">לא זוהה: ' + c.unknown.length + '</span>' + (c.ambig.length ? '<span class="bad">צריך לבחור שורה: ' + c.ambig.length + '</span>' : '') + '</div>';
        // 21.12 (יורם): השוואת משקלים. המשקל המחושב הוא לכמות שבקובץ, כדי שהפרש הכמות לא ייראה כהפרש משקל
        var hasKg = st.map.weight != null, hasLen = st.map.length != null, tCalc = 0, tFile = 0, kgRows = 0;
        var pct = function (a, b) { return b > 0 ? (a - b) / b * 100 : 0; };
        var kgCell = function (file, calc, full) {
            if (!hasKg) return '<td class="muted">—</td><td class="muted">—</td>';
            if (!(file > 0)) return '<td>' + (calc > 0 ? fmtN(calc, 1) : '—') + '</td><td class="muted">אין משקל בקובץ</td>';
            var d = file - calc, p = pct(file, calc), big = Math.abs(p) >= 3;
            return '<td>' + (calc > 0 ? fmtN(calc, 1) : '—') + '</td><td class="' + (big ? 'kgbad' : 'kgok') + '">' + (calc > 0 ? (d > 0 ? '+' : '') + fmtN(d, 1) + ' ק״ג (' + (p > 0 ? '+' : '') + fmtN(p, 1) + '%)' : '—') + (full ? '' : '<div class="muted">חלק מהשורות בלי משקל</div>') + '</td>';
        };
        // משקל מוט לפי האורך שבקובץ, אם הוא שונה מההזמנה
        var barKg = function (r) { var L = Object.keys(r.lens); var f = L.length === 1 && num(L[0]) > 0 ? num(L[0]) / r.it.length : 1; return num(r.it.kgPerBar) * f; };
        var priceCell = function (r) {
            var it = r.it, pp = it.price, kgPer = barKg(r);
            var poTxt = pp ? fmtN(pp.v, 3) + (pp.kg ? ' לק״ג' : ' למוט') : 'אין מחיר';
            if (!r.n) return esc(poTxt) + '<div class="muted">—</div>';
            if (st.map.price == null) return esc(poTxt) + '<div class="muted">לא בקובץ</div>';
            var fp = Object.keys(r.prices).map(Number);
            if (!fp.length) return esc(poTxt) + '<div class="muted">לא בקובץ</div>';
            if (!pp) return 'אין מחיר בהזמנה<div>' + esc(fp.map(function (v) { return fmtN(v, 3); }).join(', ')) + (st.ptype === 'kg' ? ' לק״ג' : ' למוט') + '</div>';
            // אותה יחידה: אם הקובץ לק"ג וההזמנה למוט (או להפך), ממירים לפי משקל המוט
            var conv = function (v) { var fk = st.ptype === 'kg'; if (fk === !!pp.kg) return v; if (!(kgPer > 0)) return NaN; return pp.kg ? v / kgPer : v * kgPer; };
            var vals = fp.map(conv);
            if (vals.some(function (v) { return !isFinite(v); })) return esc(poTxt) + '<div class="muted">אין משקל לפרופיל, אי אפשר להשוות</div>';
            var same = vals.every(function (v) { return Math.abs(v - pp.v) < 0.0005 + pp.v * 0.001; });
            if (same) return '<span class="kgok">✓</span> ' + esc(poTxt);
            var v0 = vals[0], p = pp.v > 0 ? (v0 - pp.v) / pp.v * 100 : 0;
            return '<span class="mis">' + esc(poTxt) + ' ≠ ' + esc(vals.map(function (v) { return fmtN(v, 3); }).join(', ')) + '</span><div class="muted">' + (p > 0 ? '+' : '') + fmtN(p, 1) + '%</div>';
        };
        if (!hasKg) h += '<div class="warn">בקובץ לא נמצאה עמודת משקל, לכן אין השוואת משקלים. אם יש עמודה כזו, אפשר לבחור אותה למעלה ב"משקל".</div>';
        h += '<div class="tbl"><table><thead><tr><th>פרופיל</th><th>מק״ט ספק<div class="sub">הזמנה / קובץ</div></th><th>אורך<div class="sub">הזמנה / קובץ</div></th><th>צבע<div class="sub">הזמנה / קובץ</div></th><th>הוזמן</th><th>כבר נקלט</th><th>נותר</th><th>בקובץ</th><th>הפרש</th><th>משקל בקובץ</th><th>משקל מחושב</th><th>הפרש משקל</th><th>מחיר (' + esc(st.ctx.currency) + ')<div class="sub">הזמנה / קובץ</div></th></tr></thead><tbody>';
        c.res.forEach(function (r) {
            var it = r.it, diff = r.qty - it.left, cls = diff === 0 ? 'okr' : diff > 0 ? 'ovr' : 'shr';
            var calcKg = Math.round(barKg(r) * r.qty * 100) / 100;
            if (hasKg && r.kg > 0 && calcKg > 0) { tFile += r.kg; tCalc += calcKg; kgRows++; }
            var txt = diff === 0 ? '✓ תואם' : diff > 0 ? '▲ עודף ' + fmtN(diff) : (r.qty ? '▼ חוסר ' + fmtN(-diff) : '▼ לא בקובץ');
            if (diff > 0 && !(it.left > 0)) txt += '<div class="muted">השורה כבר נקלטה במלואה, העודף לא ייכנס לקליטה</div>';
            // 21.12 (יורם): יחידות, מידות, מק״טים, צבע ומשקל, הזמנה מול קובץ
            var inFile = r.n > 0, pair = function (po, vals, mapped, same) {
                if (!inFile) return esc(po) + '<div class="muted">—</div>';
                if (!mapped) return esc(po) + '<div class="muted">לא בקובץ</div>';
                return same ? '<span class="kgok">✓</span> ' + esc(po) : '<span class="mis">' + esc(po) + ' ≠ ' + esc(vals.join(', ')) + '</span>';
            };
            var lens = Object.keys(r.lens), cols = Object.keys(r.cols), codes = Object.keys(r.codes);
            var lenSame = lens.length === 1 && Math.abs(num(lens[0]) - it.length) < 0.05;
            var colSame = cols.length === 1 && norm(cols[0] === '—' ? '' : cols[0]) === norm(it.color);
            var codeSame = codes.every(function (k) { return (it.supCode && norm(k) === norm(it.supCode)) || norm(k) === norm(it.cat); });
            if (inFile && ((hasLen && !lenSame) || (st.map.color != null && !colSame) || !codeSame || /class="mis"/.test(priceCell(r)))) cls += ' misr';
            h += '<tr class="' + cls + '"><td><b>' + esc(it.cat) + '</b><div class="muted">' + esc(it.desc) + '</div></td>' +
                '<td>' + pair(it.supCode || it.cat, codes, true, codeSame) + '</td>' +
                '<td>' + pair(fmtN(it.length, 2) + ' מ׳', lens.map(function (x) { return x + ' מ׳'; }), hasLen, lenSame) + '</td>' +
                '<td>' + pair(it.color || 'גולמי', cols, st.map.color != null, colSame) + '</td>' +
                '<td>' + fmtN(it.ordered) + '</td><td>' + fmtN(it.got) + '</td><td>' + fmtN(it.left) + '</td><td><b>' + fmtN(r.qty) + '</b></td><td>' + txt + '</td><td>' + (r.kg > 0 ? fmtN(r.kg, 1) + ' ק״ג' : '—') + '</td>' +
                kgCell(r.kg, calcKg, r.kgAll) + '<td>' + priceCell(r) + '</td></tr>';
        });
        var tOrd = 0, tGot = 0, tLeft = 0, tQty = 0;
        c.res.forEach(function (r) { tOrd += r.it.ordered; tGot += r.it.got; tLeft += r.it.left; tQty += r.qty; });
        var tq = tQty - tLeft, tdK = tFile - tCalc, tp = pct(tFile, tCalc), kgOn = hasKg && kgRows;
        h += '<tr class="tot"><td colspan="4"><b>סה״כ</b></td><td><b>' + fmtN(tOrd) + '</b></td><td><b>' + fmtN(tGot) + '</b></td><td><b>' + fmtN(tLeft) + '</b></td><td><b>' + fmtN(tQty) + '</b></td>' +
            '<td class="' + (tq === 0 ? 'kgok' : 'kgbad') + '"><b>' + (tq === 0 ? '✓' : (tq > 0 ? '+' : '') + fmtN(tq)) + '</b></td>' +
            (kgOn ? '<td><b>' + fmtN(tFile, 1) + ' ק״ג</b></td><td><b>' + fmtN(tCalc, 1) + ' ק״ג</b></td><td class="' + (Math.abs(tp) >= 3 ? 'kgbad' : 'kgok') + '"><b>' + (tdK > 0 ? '+' : '') + fmtN(tdK, 1) + ' ק״ג (' + (tp > 0 ? '+' : '') + fmtN(tp, 1) + '%)</b></td>' : '<td></td><td></td><td></td>') + '<td></td></tr>';
        h += '</tbody></table>';
        if (hasKg) h += '<div class="muted" style="margin:4px 6px">המשקל המחושב הוא לפי הכמות שבקובץ ומשקל הפרופיל בקטלוג. הפרש של 3% ומעלה מסומן באדום.</div>';
        var row = function (li, extraCell) {
            var l = st.lines[li];
            return '<tr><td>' + esc(l.raw) + '</td><td>' + extraCell + '</td><td>' + fmtN(l.qty) + '</td><td>' + fmtN(l.length, 2) + ' מ׳</td><td>' + esc(l.color || '') + '</td><td>' + (l.kg > 0 ? fmtN(l.kg, 1) : '—') + '</td>' +
                '<td><input type="checkbox" checked title="להשאיר בהשוואה" onchange="KlilPoImport.line(' + li + ',\'on\',this.checked)"></td></tr>';
        };
        var head2 = '<thead><tr><th>מהקובץ</th><th>פרופיל</th><th>כמות</th><th>אורך</th><th>צבע</th><th>משקל</th><th>בהשוואה</th></tr></thead>';
        if (c.ambig.length) {
            h += '<h4>שורות שמתאימות ליותר משורה אחת בהזמנה: צריך לבחור</h4><table>' + head2 + '<tbody>' + c.ambig.map(function (li) {
                var l = st.lines[li], opts = st.ctx.items.filter(function (it) { return it.itemId === String(l.itemId); });
                return row(li, '<select onchange="KlilPoImport.line(' + li + ',\'target\',this.value)"><option value="">לבחור שורה…</option>' + opts.map(function (it) { return '<option value="' + it.i + '">' + esc(it.cat + ' · ' + fmtN(it.length, 2) + ' מ׳ · ' + (it.color || 'גולמי')) + '</option>'; }).join('') + '</select>');
            }).join('') + '</tbody></table>';
        }
        if (c.extra.length) h += '<h4>בקובץ ולא בהזמנת הרכש</h4><table>' + head2 + '<tbody>' + c.extra.map(function (li) { var l = st.lines[li], cc = st.ix.byId[String(l.itemId)]; return row(li, esc(cc ? cc.cat + ' · ' + cc.desc : l.itemId)); }).join('') + '</tbody></table>';
        if (c.unknown.length) h += '<h4>מק״טים שלא זוהו</h4><table>' + head2 + '<tbody>' + c.unknown.map(function (li) { return row(li, '<select onchange="KlilPoImport.line(' + li + ',\'itemId\',this.value)">' + catOptions('') + '</select>'); }).join('') + '</tbody></table>';
        h += '</div><div class="muted" style="margin-top:6px">"מלא את הקליטה" מכניס לחלון הקליטה את הכמויות מהקובץ, ואת המשקל כשיש. עודף וחוסר נקבעים שם כרגיל, ושום דבר לא נשמר עד שלוחצים "קלוט".</div>' +
            '<div class="bar"><button class="go" onclick="KlilPoImport.recvFill()">✅ מלא את הקליטה לפי הקובץ</button><button onclick="KlilPoImport.close()">סגור</button></div></div>';
        var box = el.querySelector('.tbl'), y = box ? box.scrollTop : 0;
        el.innerHTML = h;
        var nb = el.querySelector('.tbl'); if (nb) nb.scrollTop = y;
    }
    window.KlilPoImport = {
        start: start, _fromRows: fromRows,
        map: function (role, v) {
            if (!st) return;
            if (role === 'header') st.map.header = Math.max(0, parseInt(v, 10) || 0) - 1;
            else st.map[role] = v === '' ? null : Number(v);
            st.lines = buildLines(); render();
        },
        ptype: function (v) { if (st) { st.ptype = v === 'kg' ? 'kg' : 'unit'; render(); } },
        line: function (i, k, v) {
            var l = st && st.lines[i]; if (!l) return;
            if (k === 'on') l.on = !!v;
            else if (k === 'itemId') { l.itemId = v; l.how = v ? 'נבחר ידנית' : ''; if (v) l.on = true; }
            else if (k === 'qty') { var q = num(v); l.qty = q > 0 ? Math.round(q) : ''; }
            else if (k === 'length') { var L = num(v); l.length = L > 0 ? L : 6; }
            else if (k === 'price') { var p = num(v); l.price = isFinite(p) && p >= 0 ? p : ''; }
            else if (k === 'color') l.color = String(v || '');
            else if (k === 'target') l.target = v === '' ? null : Number(v);
            render();
        },
        recvFill: function () {
            if (!st || st.mode !== 'recv') return;
            var c = recvCompare(), by = {};
            c.res.forEach(function (r) { by[r.it.i] = { qty: r.qty, kg: r.kgAll && r.kg > 0 ? r.kg : 0 }; });
            // מספר קונטיינר מהקובץ: 4 אותיות ו-7 ספרות (תקן מכולות), רק אם יש אחד בלבד
            var conts = {}; st.rows.slice(0, 400).forEach(function (r) { r.forEach(function (cell) { String(cell || '').toUpperCase().replace(/\b([A-Z]{4})\s?(\d{6})\s?(\d)\b/g, function (m0, a1, a2, a3) { conts[a1 + a2 + a3] = 1; return m0; }); }); });
            var cl = Object.keys(conts);
            if (!window.KlilPurchase.recvApply(by, null, cl.length === 1 ? cl[0] : '')) { toast('חלון הקליטה נסגר. הכמויות לא נכנסו.', 'error'); return; }
            var maps = savedMaps(); maps[st.mapKey] = Object.assign({}, st.map); try { localStorage.setItem(MAP_KEY, JSON.stringify(maps)); } catch (e) {}
            var left = c.extra.length + c.unknown.length + c.ambig.length;
            st = null; render();
            toast('הכמויות מהקובץ נכנסו לקליטה' + (left ? '. ' + left + ' שורות מהקובץ לא נכנסו (לא בהזמנה, לא זוהו או לא נבחרה שורה)' : '') + '. בודקים ולוחצים "קלוט".', 'success');
        },
        apply: function () {
            if (!st) return;
            var pick = st.lines.filter(function (l) { return l.on && l.itemId && l.qty > 0; })
                .map(function (l) { return { itemId: l.itemId, qty: l.qty, length: l.length, color: l.color, price: l.price, ptype: st.ptype }; });
            var res = window.KlilPurchase.importApply(pick);
            if (!res) { toast('חלון הזמנת הרכש נסגר או ננעל. השורות לא נוספו.', 'error'); return; }
            var maps = savedMaps(); maps[st.mapKey || st.sup] = Object.assign({}, st.map, { ptype: st.ptype }); try { localStorage.setItem(MAP_KEY, JSON.stringify(maps)); } catch (e) {}
            var skipped = st.lines.length - pick.length;
            st = null; render();
            toast('נוספו ' + res.added + ' שורות' + (res.merged ? ', ו-' + res.merged + ' שורות קיימות קיבלו כמות' : '') + (skipped ? '. ' + skipped + ' שורות לא נכנסו' : '') + '. בודקים ושומרים את הזמנת הרכש כרגיל.', 'success');
        },
        close: function () { st = null; render(); }
    };

    // כפתור בחלון הזמנת הרכש
    function addButton() {
        var dlg = document.getElementById('klilPurDlg'); if (!dlg) return;
        var rctx = window.KlilPurchase && window.KlilPurchase.recvCtx && window.KlilPurchase.recvCtx();
        if (rctx) {
            var rh = dlg.querySelector('.box > h3');
            if (!rh || dlg.querySelector('#klilRecvFileBtn')) return;
            var rb = document.createElement('button'); rb.id = 'klilRecvFileBtn'; rb.type = 'button'; rb.className = 'u-btn go'; rb.style.background = '#16a34a'; rb.style.color = '#fff'; rb.style.borderColor = '#16a34a'; rb.style.marginInlineStart = '10px';
            rb.textContent = '📄 קליטה מקובץ הספק (אקסל, PDF, תמונה)';
            rb.onclick = function () { start('recv'); };
            rh.appendChild(rb); return;
        }
        var ctx = window.KlilPurchase && window.KlilPurchase.importCtx && window.KlilPurchase.importCtx();
        var h3 = dlg.querySelector('.box > h3');
        if (!ctx || ctx.locked || !h3 || dlg.querySelector('#klilPoImpBtn')) return;
        var b = document.createElement('button'); b.id = 'klilPoImpBtn'; b.type = 'button'; b.className = 'u-btn go'; b.style.background = '#16a34a'; b.style.color = '#fff'; b.style.borderColor = '#16a34a';
        b.textContent = '📥 ייבוא הזמנה מקובץ (אקסל, PDF, תמונה)'; b.style.marginInlineStart = '10px';
        b.onclick = function () { start(); };
        h3.appendChild(b);
    }
    new MutationObserver(function () { try { addButton(); } catch (e) {} }).observe(document.documentElement, { childList: true, subtree: true });
})();
