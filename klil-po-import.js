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
    var ROLES = [['code', 'מק״ט'], ['qty', 'כמות'], ['length', 'אורך'], ['color', 'צבע'], ['price', 'מחיר']];
    var HINTS = {
        code: /(מק["״']?ט|קוד|code|item|article|part|model|sku|profile|פרופיל)/i,
        qty: /(כמות|qty|quantity|pcs|pieces|יח|מוטות|bars?)/i,
        length: /(אורך|length|len|\bm\b|מטר)/i,
        color: /(צבע|גוון|colou?r|finish|ral)/i,
        price: /(מחיר|price|unit ?price|usd|\$|₪)/i
    };
    // 21.12 (דוגמת וואצ'אנג): קודם מילה חזקה, ורק אחר כך החלשה. "משקל למטר" הוא לא אורך, "סכום" הוא לא מחיר
    var STRONG = {
        code: /(קוד ספק|מק["״']?ט ספק|supplier code|customer no|^מק["״']?ט$|^code$|^item$)/i,
        qty: /(כמות|qty|quantity|pcs|pieces)/i,
        length: /(אורך|length)/i,
        color: /(צבע|גוון|colou?r)/i,
        price: /(מחיר|price)/i
    };
    var NOT = { length: /(משקל|weight)/i, price: /(סכום|amount|total|סה["״]?כ)/i, code: /(שורה|^#$|line)/i };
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
            out.push({ row: i, raw: String(code).trim(), itemId: hit ? hit.c.id : '', how: hit ? hit.how : '',
                qty: isFinite(qty) && qty > 0 ? Math.round(qty) : '', length: isFinite(len) && len > 0 ? len : 6,
                color: m.color != null ? String(r[m.color] || '').trim() : '', price: m.price != null && isFinite(num(r[m.price])) ? num(r[m.price]) : '', on: !!hit });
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

    async function start() {
        var ctx = window.KlilPurchase && window.KlilPurchase.importCtx && window.KlilPurchase.importCtx();
        if (!ctx) return;
        if (ctx.locked) { toast('כבר נקלטה סחורה מההזמנה הזו, אי אפשר להוסיף לה שורות.', 'error'); return; }
        if (!ctx.supplierId) { toast('צריך לבחור ספק לפני הייבוא, כדי להתאים את המק״טים שלו.', 'error'); return; }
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
                var ix = buildIndex(ctx.supplierId), maps = savedMaps();
                st = { fileName: f.name, rows: rows, ocr: ocr, ix: ix, sup: ctx.supplierId, ptype: (maps[ctx.supplierId] && maps[ctx.supplierId].ptype) || 'unit' };
                st.map = guessMap(rows, ix, maps[ctx.supplierId]);
                if (!(maps[ctx.supplierId] && maps[ctx.supplierId].ptype) && st.map.ptypeGuess) st.ptype = st.map.ptypeGuess;
                st.lines = buildLines();
                busy(null); render();
            } catch (e) { busy(null); toast('הייבוא נכשל: ' + (e && e.message ? e.message : e), 'error'); }
        };
        inp.click();
    }

    function fromRows(rows, fileName, ocr) { // לבדיקות: טבלה מוכנה במקום קובץ
        var ctx = window.KlilPurchase.importCtx(); if (!ctx || !ctx.supplierId) return false;
        css(); var ix = buildIndex(ctx.supplierId), maps = savedMaps();
        st = { fileName: fileName || 'test', rows: rows, ocr: !!ocr, ix: ix, sup: ctx.supplierId, ptype: (maps[ctx.supplierId] && maps[ctx.supplierId].ptype) || 'unit' };
        st.map = guessMap(rows, ix, maps[ctx.supplierId]); if (!(maps[ctx.supplierId] && maps[ctx.supplierId].ptype) && st.map.ptypeGuess) st.ptype = st.map.ptypeGuess; st.lines = buildLines(); render(); return true;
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
            render();
        },
        apply: function () {
            if (!st) return;
            var pick = st.lines.filter(function (l) { return l.on && l.itemId && l.qty > 0; })
                .map(function (l) { return { itemId: l.itemId, qty: l.qty, length: l.length, color: l.color, price: l.price, ptype: st.ptype }; });
            var res = window.KlilPurchase.importApply(pick);
            if (!res) { toast('חלון הזמנת הרכש נסגר או ננעל. השורות לא נוספו.', 'error'); return; }
            var maps = savedMaps(); maps[st.sup] = Object.assign({}, st.map, { ptype: st.ptype }); try { localStorage.setItem(MAP_KEY, JSON.stringify(maps)); } catch (e) {}
            var skipped = st.lines.length - pick.length;
            st = null; render();
            toast('נוספו ' + res.added + ' שורות' + (res.merged ? ', ו-' + res.merged + ' שורות קיימות קיבלו כמות' : '') + (skipped ? '. ' + skipped + ' שורות לא נכנסו' : '') + '. בודקים ושומרים את הזמנת הרכש כרגיל.', 'success');
        },
        close: function () { st = null; render(); }
    };

    // כפתור בחלון הזמנת הרכש
    function addButton() {
        var dlg = document.getElementById('klilPurDlg'); if (!dlg) return;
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
