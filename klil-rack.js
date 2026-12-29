// =========================================================================
// klil-rack.js — תמונה של קנטיליבר מלפנים, עם הסחורה שרשומה עליו (יורם 29.12.2026)
//   "הקנטילייבר הוא צריך לעמוד מולי", "אי זוגי בצד ימין, וזוגי בצד שמאל", "אסור שזה יכביד על המערכת"
//   * נטען רק כשפותחים תמונה בפעם הראשונה. חלקי הקנטיליבר והאולם מוכנים מראש בתמונה אחת קטנה (klil-rack.webp),
//     והסחורה מצוירת עליהם לפי הרישום. בלי ספרייה, בלי חישוב ברקע ובלי אנימציה.
//   * גובה כל מדף, מידות החבילות והכמות באים מהרישום. שום מספר מהמחסן לא כתוב כאן.
//   * הצד הרחב של מלבן תמיד שוכב.
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilRack) return;
    // איפה כל חלק בתמונה המוכנה: x, y, רוחב, גובה בפיקסלים. המידות של החלקים במטרים
    var HALL = [0, 0, 420, 760], FOOT = [424, 0, 499, 103], ARM = [[655, 108, 227, 91], [424, 108, 227, 91]], COL = [424, 204, 86, 96];
    var W = 0.36, B = 0.2, FH = 0.28, EAR = 0.215, NW = 0.2, AH0 = 0.13, AH1 = 0.25, FZ = 1.04; // עמוד, עומק העמוד, גובה הרגליים, חלק האוזן בזרוע, מספר, הזרוע מעל המדף ומתחתיו, חצי רגל
    var img = null, wait = null;
    function load() {
        if (wait) return wait;
        return (wait = new Promise(function (ok) { var i = new Image(); i.onload = function () { img = i; ok(true); }; i.onerror = function () { wait = null; ok(false); }; i.src = 'klil-rack.webp?v=20261229_1'; }));
    }
    function rnd(s) { return function () { s = (s + 0x6D2B79F5) >>> 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    function rgb(c, k, a) { return 'rgba(' + c.map(function (v) { return Math.max(0, Math.min(255, Math.round(v * k))); }).join(',') + ',' + (a === undefined ? 1 : a) + ')'; }
    function hex(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }

    // d: { depth, shelves: [{ level, side, h, use, goods: [{ pid, qty, per, cols, rows, lie, stand, w, h, len, shape, color, kind }] }] }, במטרים.
    // level = הקומה מלמטה (0 = הרגליים), side = 0 מימין, 1 משמאל
    function plan(d) {
        var H = [], Y = [], y = FH, len = 6, min = 8, two = [false, false], i;
        d.shelves.forEach(function (l) { H[l.level] = Math.max(H[l.level] || 0, l.h); two[l.side] = true; l.goods.forEach(function (g) { len = Math.max(len, g.len); min = Math.min(min, g.len); }); });
        for (i = 0; i < H.length; i++) { Y.push(y); y += H[i] || 0.8; }
        var top = Y[Y.length - 1], gap = Math.min(2.55, (min - 0.6) / 2), S = { D: d.depth, Y: Y, H: H, two: two, len: len, total: top + Math.max(0.6, H[H.length - 1] * 0.95), xs: [-0.32, -0.32 - gap, -0.32 - 2 * gap] };
        S.shelves = d.shelves.map(function (lv, li) {
            // כמה טורים וקומות לכל פרופיל: מוסיפים טור למי שהכי גבוה, כל עוד יש מקום בעומק
            var room = S.D - 0.05, list = lv.goods.map(function (g) { var n = Math.ceil(g.qty / g.per - 1e-9), u = Math.max(1, Math.floor(lv.use / g.h + 1e-9)); return { g: g, n: n, c: Math.max(1, Math.ceil(n / u)) }; });
            function sum() { return list.reduce(function (s, q) { return s + q.c * q.g.w; }, 0); }
            function tall(q) { return Math.ceil(q.n / q.c) * q.g.h; }
            for (var more = true; more;) more = list.slice().sort(function (p, q) { return tall(q) - tall(p); }).some(function (q) { if (q.c < q.n && sum() + q.g.w <= room) { q.c++; return true; } return false; });
            // רשום יותר ממה שנכנס: הכול קטן באותה מידה, והצורה של המוט נשמרת
            var z = 0.035, r = rnd(li * 97 + 5), f = Math.min(1, room / Math.max(0.01, sum()), lv.use * 1.06 / Math.max.apply(null, list.map(tall).concat(0.01))), cols = [];
            list.forEach(function (q) {
                var g = q.g, left = g.qty, C = [];
                for (var b = 0; b < q.n; b++) { var c = b % q.c, here = Math.min(g.per, left); left -= here; (C[c] || (C[c] = { g: g, z: z + c * g.w * f, w: g.w * f, f: f, b: [] })).b.push({ n: here, x: -r() * 0.07, s: 0.93 + r() * 0.12 }); }
                cols = cols.concat(C); z += q.c * g.w * f + 0.008;
            });
            return { level: lv.level, side: lv.side, y: Y[lv.level], cols: cols };
        });
        return S;
    }

    function draw(cv, S, o) {
        var dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr), g = cv.getContext('2d'); if (!(w > 80 && h > 80)) return false;
        cv.width = w; cv.height = h; g.imageSmoothingQuality = 'high';
        // ---------- המבט: ישר מול העמוד. אנכי ואופקי נשארים ישרים, והעומק נסוג לנקודה אחת ----------
        var EX = Math.max(6.2, S.total * 1.35), EY = S.total * 0.54, EZ = 0.42, X0 = S.xs[0] + B / 2, zr = S.two[0] ? W / 2 + S.D + 0.32 : W / 2 + 0.2, zl = S.two[1] ? W / 2 + S.D + 0.32 : W / 2 + 0.2;
        var l = -(zl - EZ) / (EX - X0), r = (zr + EZ) / (EX - X0), t = (S.total + 0.12 - EY) / (EX - X0), b = -(EY + 0.16) / (EX - X0), K = Math.min(w / (r - l), h / (t - b)), ox = w / 2 - (l + r) / 2 * K, oy = h * 0.5 + (t + b) / 2 * K;
        function px(x, z) { return ox - (z - EZ) / (EX - x) * K; }
        function py(x, y) { return oy - (y - EY) / (EX - x) * K; }
        function quad(p, f) { g.beginPath(); p.forEach(function (q, i) { g[i ? 'lineTo' : 'moveTo'](px(q[0], q[2]), py(q[0], q[1])); }); g.closePath(); g.fillStyle = f; g.fill(); }
        function rect(x, z0, z1, y1, y0, f) { var a = px(x, z0), c = py(x, y1); g.fillStyle = f; g.fillRect(a, c, px(x, z1) - a, py(x, y0) - c); }
        function part(s, x, z0, z1, y1, y0) { var a = px(x, z0), c = py(x, y1); g.drawImage(img, s[0], s[1], s[2], s[3], a, c, px(x, z1) - a, py(x, y0) - c); }
        function along(y, x0, x1, c0, c1) { var G = g.createLinearGradient(0, py(x0, y), 0, py(x1, y)); G.addColorStop(0, c0); G.addColorStop(1, c1); return G; }
        // ---------- האולם. האופק בגובה העיניים ----------
        var hz = oy, u = Math.max(w / 420, hz / 408), sw = w / u, sx = 210 - sw / 2; g.drawImage(img, Math.max(0, sx), Math.max(0, 408 - hz / u), Math.min(420, sw), Math.min(408, hz / u), 0, 0, w, hz + 0.5); g.drawImage(img, Math.max(0, sx), 412, Math.min(420, sw), 346, 0, hz, w, h - hz);
        // צל על הרצפה, מהאור שמשמאל
        g.save(); g.filter = 'blur(' + Math.round(K / EX * 0.07) + 'px)'; S.xs.slice().reverse().forEach(function (x) { quad([[x + 0.2, 0, zl - 0.35], [x + 0.16, 0, -zr + 0.1], [x - 0.7, 0, -zr - 0.25], [x - 0.35, 0, zl - 0.45]], 'rgba(28,36,52,.42)'); }); g.restore();

        var foot = function (x) {
            var c = x + B / 2 + 0.03, m = 0.24, z = [zl - 0.27, m, -m, -(zr - 0.27)], cut = [[0, (FZ - m) / 2 / FZ], [(FZ - m) / 2 / FZ, (FZ + m) / 2 / FZ], [(FZ + m) / 2 / FZ, 1]];
            quad([[x + 0.13, FH, z[0]], [x + 0.13, FH, z[3]], [x - 0.13, FH, z[3]], [x - 0.13, FH, z[0]]], '#2f74cf');
            cut.forEach(function (q, i) { if (!S.two[1] && i === 0 || !S.two[0] && i === 2) return; part([FOOT[0] + q[0] * FOOT[2], FOOT[1], (q[1] - q[0]) * FOOT[2], FOOT[3]], c, z[i] + (i ? 0 : 0.01), z[i + 1], 0.43, 0); });
        }, column = function (x) {
            var c = x + B / 2, y = FH + 0.12;
            quad([[c, 0, W / 2], [c, S.total, W / 2], [x - B / 2, S.total, W / 2], [x - B / 2, 0, W / 2]], '#1a4fa3');
            for (; y < S.total; y += 0.4) { var e = Math.min(0.4, S.total - y); part([COL[0], COL[1] + COL[3] * (1 - e / 0.4), COL[2], COL[3] * e / 0.4], c, W / 2, -W / 2, y + e, y - 0.007); }
            if (S.total > EY) quad([[c + 0.01, S.total, W / 2 + 0.01], [c + 0.01, S.total, -W / 2 - 0.01], [x - B / 2, S.total, -W / 2], [x - B / 2, S.total, W / 2]], '#143f86'); rect(c + 0.01, W / 2 + 0.01, -W / 2 - 0.01, S.total + 0.012, S.total - 0.012, '#2f74cf');
        }, arm = function (x, s) {
            if (!s.level) return; var c = x + 0.055, sg = s.side ? 1 : -1, y = s.y, a = sg * W / 2, e = sg * (W / 2 + S.D + 0.02), A = ARM[s.side ? 1 : 0], k = EAR / 0.945, up = y > EY;
            quad(up ? [[c, y - 0.17, a], [c, y - 0.06, e], [c - 0.11, y - 0.06, e], [c - 0.11, y - 0.17, a]] : [[c, y, a], [c, y, e], [c - 0.11, y, e], [c - 0.11, y, a]], up ? '#a83f10' : '#ff7f35');
            var ear = sg * (W / 2 - 0.105), mid = ear + sg * EAR, end = sg * (W / 2 + S.D + 0.04);
            if (s.side) { part([A[0], A[1], A[2] * (1 - k), A[3]], c, end, mid, y + AH0, y - AH1); part([A[0] + A[2] * (1 - k), A[1], A[2] * k, A[3]], c, mid, ear, y + AH0, y - AH1); }
            else { part([A[0], A[1], A[2] * k, A[3]], c, ear, mid, y + AH0, y - AH1); part([A[0] + A[2] * k, A[1], A[2] * (1 - k), A[3]], c, mid, end, y + AH0, y - AH1); }
        };
        // ---------- סחורה ----------
        function zs(s, c) { var sg = s.side ? 1 : -1, a = sg * (W / 2 + c.z), e = sg * (W / 2 + c.z + c.w - 0.008 * c.f); return a > e ? [a, e] : [e, a]; } // שמאל, ימין
        function base(c) { return c.g.kind === 'raw' ? [198, 202, 207] : hex(c.g.color); }
        // הגוף של המוטות מאחור: למעלה או למטה, ודופן אחת
        function body(s, on) {
            s.cols.slice().sort(function (p, q) { var a = zs(s, p), e = zs(s, q); return Math.abs(e[0] + e[1] - 2 * EZ) - Math.abs(a[0] + a[1] - 2 * EZ); }).forEach(function (c) {
                if (on && !on(c)) return; var z = zs(s, c), L = c.g.len, C = base(c), y0 = s.y, y1 = s.y + c.b.length * c.g.h * c.f, n = c.g.cols, i, face = z[1] > EZ ? z[1] : z[0] < EZ ? z[0] : null, lit = face === z[0] ? 0.62 : 0.5;
                if (face !== null) c.b.forEach(function (q, k) { var a = y0 + k * c.g.h * c.f + 0.008, e = y0 + (k + 1) * c.g.h * c.f - 0.002; quad([[0, a, face], [0, e, face], [-L, e, face], [-L, a, face]], rgb(C, lit * q.s)); });
                var y = y1 < EY ? y1 : y0 > EY ? y0 : null; if (y === null) return; var up = y === y1, k0 = up ? 1.02 : 0.42, k1 = up ? 0.72 : 0.3, dz = (z[1] - z[0]) / n;
                for (i = 0; i < n; i++) { var v = 0.95 + 0.1 * ((i * 7 + Math.round(c.z * 1000)) % 5) / 4; quad([[0, y, z[0] + dz * i], [0, y, z[0] + dz * (i + 1)], [-L, y, z[0] + dz * (i + 1)], [-L, y, z[0] + dz * i]], along(y, 0, -L, rgb(C, k0 * v), rgb(C, k1 * v))); }
                g.lineWidth = Math.max(0.6, dpr * 0.6); for (i = 0; i <= n; i++) { g.strokeStyle = i % n ? 'rgba(30,36,46,.35)' : 'rgba(22,28,38,.75)'; g.beginPath(); g.moveTo(px(0, z[0] + dz * i), py(0, y)); g.lineTo(px(-L, z[0] + dz * i), py(-L, y)); g.stroke(); }
            });
        }
        // קצה של מוט: חתך בהיר, וחלל שמחשיך פנימה לכיוון שאליו הוא נסוג
        var cells = {};
        function cell(G, cw, ch, dx, dy) {
            var k = [G.shape, G.kind, G.color, Math.round(cw * 4), Math.round(ch * 4), dx, dy].join('|'); if (cells[k]) return cells[k];
            var q = 4, c = document.createElement('canvas'), m = c.getContext('2d'), a = Math.max(4, Math.round(cw * q)), e = Math.max(4, Math.round(ch * q)), t = Math.max(2.6, Math.min(a, e) * 0.07, 0.003 * K / EX * q), C = G.kind === 'raw' ? [205, 209, 214] : hex(G.color), dark = C[0] + C[1] + C[2] < 240; c.width = a; c.height = e;
            if (!dx && !dy) dx = dy = 0.25; var hole = function (path) { m.save(); m.beginPath(); path(); m.clip(); var ax = a / 2 + dx * a * 0.5, ay = e / 2 + dy * e * 0.5, bx = a / 2 - dx * a * 0.42, by = e / 2 - dy * e * 0.42, G2 = m.createLinearGradient(ax, ay, bx, by); G2.addColorStop(0, rgb(C, dark ? 0.95 : 0.66)); G2.addColorStop(0.42, rgb(C, dark ? 0.45 : 0.3)); G2.addColorStop(1, rgb(C, 0.12)); m.fillStyle = G2; m.fillRect(0, 0, a, e); m.restore(); };
            m.fillStyle = 'rgba(20,26,36,.9)';
            if (G.shape === 'round') { m.fillRect(0, 0, a, e); m.fillStyle = '#c3c8ce'; m.beginPath(); m.ellipse(a / 2, e / 2, a / 2 - 0.4, e / 2 - 0.4, 0, 0, 7); m.fill(); hole(function () { m.ellipse(a / 2, e / 2, a / 2 - t, e / 2 - t, 0, 0, 7); }); }
            else if (G.shape === 'L' || G.shape === 'U') { m.fillRect(0, 0, a, e); hole(function () { m.rect(0, 0, a, e); }); m.fillStyle = '#c3c8ce'; m.fillRect(0, e - t * 1.3, a, t * 1.3); m.fillRect(0, 0, t * 1.3, e); if (G.shape === 'U') m.fillRect(a - t * 1.3, 0, t * 1.3, e); }
            else { m.fillStyle = '#c6cbd1'; m.fillRect(0, 0, a, e); m.fillStyle = 'rgba(255,255,255,.5)'; m.fillRect(0, 0, a, t * 0.45); m.fillStyle = 'rgba(40,48,60,.55)'; m.fillRect(0, e - 1, a, 1); m.fillRect(a - 1, 0, 1, e); hole(function () { m.rect(t, t, a - 2 * t, e - 2 * t); }); }
            return (cells[k] = c);
        }
        function front(s, on) {
            s.cols.forEach(function (c) {
                if (on && !on(c)) return; var z = zs(s, c), G = c.g, st = G.stand * c.f, li = G.lie * c.f, H = G.h * c.f, pad = Math.max(0.006, H - G.rows * st), y0 = s.y;
                rect(-0.1, z[0], z[1], y0 + c.b.length * H - 0.004, y0, 'rgba(22,27,36,.92)'); // הרווחים בין החבילות
                c.b.forEach(function (q, k) {
                    var yb = y0 + k * H, sc = K / (EX - q.x), cw = li * sc, ch = st * sc, L = px(q.x, z[0]), T = py(q.x, yb + pad), left = q.n; rect(-0.09, z[0], z[1], yb + pad * 0.95, yb, '#8d6b45');
                    var mx = L + cw * G.cols / 2 - ox, my = T - ch * G.rows / 2 - oy, dx = Math.round(Math.max(-1, Math.min(1, mx / (K / EX) / 0.5)) * 2) / 2, dy = Math.round(Math.max(-1, Math.min(1, my / (K / EX) / 0.9)) * 2) / 2, im = cell(G, cw, ch, dx, dy);
                    g.fillStyle = 'rgba(14,18,26,.45)'; g.fillRect(L + cw * 0.04, T - ch * Math.ceil(q.n / G.cols), cw * Math.min(q.n, G.cols) + 1.2 * dpr, ch * Math.ceil(q.n / G.cols) + 1.2 * dpr);
                    for (var i = 0; i < G.rows && left > 0; i++) for (var j = 0; j < G.cols && left > 0; j++, left--) g.drawImage(im, L + j * cw, T - (i + 1) * ch, cw, ch);
                    if (q.s !== 1) { g.fillStyle = q.s > 1 ? 'rgba(255,255,255,' + (q.s - 1) * 1.6 + ')' : 'rgba(0,0,0,' + (1 - q.s) * 1.6 + ')'; g.fillRect(L, T - ch * Math.ceil(q.n / G.cols), cw * Math.min(q.n, G.cols), ch * Math.ceil(q.n / G.cols)); }
                });
            });
        }
        // ---------- הסדר: מהרחוק מגובה העיניים אל גובה העיניים, ומהרחוק אל הקרוב ----------
        var order = S.shelves.slice().sort(function (p, q) { return Math.abs(q.y - EY) - Math.abs(p.y - EY); }), back = [S.xs[2], S.xs[1]];
        back.forEach(function (x) { foot(x); column(x); }); foot(S.xs[0]);
        order.forEach(function (s) { back.forEach(function (x) { arm(x, s); }); body(s); });
        column(S.xs[0]); part([FOOT[0] + FOOT[2] * 0.384, FOOT[1], FOOT[2] * 0.232, FOOT[3]], S.xs[0] + B / 2 + 0.03, 0.24, -0.24, 0.43, 0);
        order.forEach(function (s) { arm(S.xs[0], s); }); order.forEach(function (s) { front(s); });
        // ---------- סימון: המדף והפרופיל בולטים, וכל השאר נחלש ----------
        var k = o.mark, ms = k && S.shelves[k.shelf];
        if (ms) {
            var on = function (c) { return k.pid === undefined || String(c.g.pid) === String(k.pid) && (k.c === undefined || c.g.c === k.c); }, off = function (c) { return !on(c); };
            // הסחורה המסומנת מצוירת בנפרד, יחד עם הזרועות שלה, ונחתכת לפי מה שעומד לפניה: היא נשארת מונחת על המדף ומאחורי העמוד
            var main = g, lay = document.createElement('canvas'); lay.width = w; lay.height = h; g = lay.getContext('2d'); g.imageSmoothingQuality = 'high';
            back.forEach(function (x) { arm(x, ms); }); body(ms); g.globalCompositeOperation = 'destination-out'; if (k.pid !== undefined) body(ms, off);
            order.slice(order.indexOf(ms) + 1).forEach(function (s) { body(s); }); column(S.xs[0]); g.globalCompositeOperation = 'source-over'; arm(S.xs[0], ms); front(ms, on);
            g = main; g.fillStyle = 'rgba(240,244,249,.62)'; g.fillRect(0, 0, w, h); if (!ms.level) { g.save(); g.beginPath(); var fx = px(X0, 0); g.rect(ms.side ? 0 : fx, 0, ms.side ? fx : w, h); g.clip(); foot(S.xs[0]); part([FOOT[0] + FOOT[2] * 0.384, FOOT[1], FOOT[2] * 0.232, FOOT[3]], S.xs[0] + B / 2 + 0.03, 0.24, -0.24, 0.43, 0); g.restore(); } g.drawImage(lay, 0, 0);
            // קו סביב הטורים המסומנים, במדרגות לפי הגובה של כל טור
            var run = ms.cols.filter(on).sort(function (p, q) { return zs(ms, q)[0] - zs(ms, p)[0]; }); if (run.length) { g.beginPath(); g.moveTo(px(0, zs(ms, run[0])[0]), py(0, ms.y)); run.forEach(function (c) { var z = zs(ms, c), y = py(0, ms.y + c.b.length * c.g.h * c.f); g.lineTo(px(0, z[0]), y); g.lineTo(px(0, z[1]), y); }); g.lineTo(px(0, zs(ms, run[run.length - 1])[1]), py(0, ms.y)); g.closePath(); g.strokeStyle = '#002060'; g.lineWidth = 2.5 * dpr; g.lineJoin = 'round'; g.stroke(); }
        }
        // ---------- האות מודבקת על העמוד, ומספר ליד כל מדף ----------
        function sign(t, x, y, a, e, dark, size) {
            if (t === undefined || t === null || t === '') return; g.save(); g.shadowColor = 'rgba(10,20,40,.45)'; g.shadowBlur = 5 * dpr; g.shadowOffsetX = 1.5 * dpr; g.shadowOffsetY = 2 * dpr; g.fillStyle = dark ? '#002060' : '#fbfcfd'; g.fillRect(x, y, a, e); g.restore(); g.strokeStyle = dark ? '#002060' : '#9fb0c6'; g.lineWidth = dpr; g.strokeRect(x, y, a, e);
            g.fillStyle = dark ? '#fff' : '#002060'; g.font = '700 ' + e * size * (String(t).length > 2 ? 0.6 : String(t).length > 1 ? 0.86 : 1) + 'px Heebo, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + a / 2, y + e * 0.54, a * 0.9);
        }
        var sc = K / (EX - X0), sz = Math.max(NW * sc, 20 * dpr); sign(o.letter, px(X0, 0.16), py(X0, S.total - 0.1), 0.32 * sc, 0.34 * sc, false, 0.84);
        S.shelves.forEach(function (s, i) { var n = (o.nums || [])[i], z = (s.side ? 1 : -1) * (W / 2 + S.D + 0.05), x = px(X0, z), y = py(X0, s.y - 0.05); sign(n, s.side ? x - sz : x, y - sz / 2, sz, sz, k && k.shelf === i, 0.72); });
        // איפה עומד כל מדף בתמונה, בפיקסלים של המסך: מי שמצביע על התמונה יודע על איזה מדף הוא
        cv._zones = S.shelves.map(function (s) {
            var a = (s.side ? 1 : -1) * W / 2, e = (s.side ? 1 : -1) * (W / 2 + S.D + 0.3), up = S.Y[s.level + 1], x = [px(X0, a), px(X0, e)].sort(function (p, q) { return p - q; });
            return { l: x[0] / dpr, r: x[1] / dpr, t: py(X0, up === undefined ? S.total + 0.1 : up - 0.1) / dpr, b: py(X0, s.level ? s.y - 0.1 : 0) / dpr };
        });
        return true;
    }
    // cv = הקנבס, d = הקנטיליבר, o = { letter, nums, mark: { shelf, pid } }. מחזיר הבטחה: true כשהתמונה מוכנה
    function show(cv, d, o) { var id = cv._rk = (cv._rk || 0) + 1; return load().then(function (ok) { if (!ok || cv._rk !== id) return false; var t = performance.now(), r = draw(cv, plan(d), o || {}); API.ms = Math.round((performance.now() - t) * 10) / 10; return r; }); }
    var API = window.KlilRack = { show: show, load: load, ms: 0 };
})(window, document);
