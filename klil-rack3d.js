// =========================================================================
// klil-rack3d.js — תמונה של קנטיליבר עם הסחורה שרשומה עליו (יורם 29.12.2026)
//   "אני רוצה לשים תמונה של קנטילייבר אמיתי. וכל אחד שאני עומד עליו... מראה לי איך החומר נראה על הקנטילייבר"
//   * קנטיליבר אחד, 3 עמודים כחולים וזרועות כתומות. המדף הראשון הוא הרגליים של העמוד, בלי זרוע.
//   * התמונה נבנית מהמלאי: גובה כל מדף, מידות החבילות והכמות באים מהרישום. שום מספר מהמחסן לא כתוב כאן.
//   * כמו צילום: האור, הצל וההשתקפות מחושבים קרן אחר קרן, ברקע, בלי לעצור את המסך. הכול מצויר כאן, בלי תמונה של מישהו אחר.
// =========================================================================
(function (root) {
    'use strict';
    // ---------- החישוב. רץ ברקע (Worker), ולכן הפונקציה הזאת עומדת בפני עצמה ----------
    function core() {
        var INF = 1e9, FLOOR = 0, BLUE = 1, ORANGE = 2, BOLT = 3, WOOD = 4, GOODS = 5, TAG = 6, STRAP = 7;
        function rnd(seed) { var s = seed >>> 0; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
        function hash(x, y) { var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); }
        function noise(x, y) { var i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; }
        var lin = function (h) { var f = function (i) { var c = parseInt(h.substr(i, 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return [f(1), f(3), f(5)]; };

        // d: { depth, levels: [{ h, use, goods: [{ qty, per, rows, cols, lie, stand, w, h, len, shape, wall, color, kind }] }] }, במטרים, מלמטה למעלה
        function build(d) {
            var P = [], G = [], ids = [], D = d.depth, r = rnd(11), len = 6, FOOT = 0.28, Y = [], y = FOOT, i, k, n;
            d.levels.forEach(function (l) { Y.push(y); y += l.h; l.goods.forEach(function (g) { len = Math.max(len, g.len); }); });
            var top = Y[Y.length - 1], total = top + Math.max(0.5, d.levels[d.levels.length - 1].h * 0.92), mid = -len / 2, gap = Math.min(2.2, len * 0.34), xs = [mid + gap, mid, mid - gap], B = 0.17, H = 0.27;
            function box(x, y, z, w, h, t, m, o) { o = o || {}; P.push({ t: 0, a: [x - w / 2, y - h / 2, z - t / 2], b: [x + w / 2, y + h / 2, z + t / 2], m: m, g: o.g === undefined ? -1 : o.g, s: o.s || 1 }); return P[P.length - 1]; }
            xs.forEach(function (x) {
                P.push({ t: 0, a: [x - B / 2, 0, -H], b: [x + B / 2, total, 0], m: BLUE, g: -2, s: 1 });
                var bl = D + 0.36, bz = D / 2 - 0.12; box(x, FOOT - 0.01, bz, 0.22, 0.02, bl, BLUE); box(x, 0.01, bz, 0.22, 0.02, bl, BLUE); box(x, FOOT / 2, bz, 0.12, FOOT - 0.04, bl - 0.02, BLUE); [-1, 1].forEach(function (s) { box(x, FOOT / 2, bz + s * bl / 2, 0.22, FOOT, 0.014, BLUE); });
                [-1, 1].forEach(function (s) { [0.09, 0.19].forEach(function (q) { [-0.06, -0.21].forEach(function (z) { box(x + s * 0.066, q, z, 0.02, 0.03, 0.03, BOLT); }); }); });
                // הזרועות מתחילות מהמדף השני
                Y.slice(1).forEach(function (v) {
                    P.push({ t: 1, a: [x - 0.05, v - 0.15, -0.01], b: [x + 0.05, v, D + 0.02], m: ORANGE, g: -1, s: 1, h0: 0.15, h1: 0.05 }); box(x, v + 0.022, D + 0.012, 0.1, 0.05, 0.016, ORANGE);
                    [-1, 1].forEach(function (s) { P.push({ t: 2, a: [x + s * (B / 2 + 0.006) - 0.006, v - 0.2, -0.105], b: [x + s * (B / 2 + 0.006) + 0.006, v + 0.11, 0.075], m: ORANGE, g: -1, s: 1 }); [[0.055, -0.03], [-0.15, -0.055]].forEach(function (b) { box(x + s * (B / 2 + 0.02), v + b[0], b[1], 0.018, 0.03, 0.03, BOLT); }); });
                });
            });
            for (n = 0; n < 2; n++) for (k = 0; k * 2.3 + 0.55 < top; k++) {
                var yb = 0.55 + k * 2.3; box((xs[n] + xs[n + 1]) / 2, yb, -H / 2, gap - B, 0.06, 0.04, BLUE);
                if (yb + 2.3 < total) [1, -1].forEach(function (s) { var p = [xs[n] - B / 2, yb + (s > 0 ? 0 : 2.3), -H / 2 + s * 0.02], q = [xs[n + 1] + B / 2, yb + (s > 0 ? 2.3 : 0), -H / 2 + s * 0.02]; for (var e = 0; e < 6; e++) { var u = function (f) { return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2]]; }; P.push({ t: 3, p: u(e / 6), q: u((e + 1) / 6), rad: 0.017, m: BLUE, g: -1, s: 1 }); } });
            }
            // ---------- הסחורה: כל חבילה בגודל שלה, בטורים מהעמוד החוצה ובקומות ----------
            d.levels.forEach(function (lv, li) {
                var z = 0.03, room = D - 0.04, list = lv.goods.map(function (g) { var n = Math.ceil(g.qty / g.per - 1e-9), u = Math.max(1, Math.floor(lv.use / g.h + 1e-9)); return { g: g, n: n, c: Math.max(1, Math.ceil(n / u)) }; });
                var sum = function () { return list.reduce(function (s, q) { return s + q.c * q.g.w; }, 0); }, more = true, sq = 1;
                while (more) { more = false; list.slice().sort(function (p, q) { return q.n / q.c * q.g.h - p.n / p.c * p.g.h; }).some(function (q) { if (q.c < q.n && sum() + q.g.w <= room) { q.c++; return (more = true); } return false; }); }
                if (sum() > room) sq = room / sum();
                list.forEach(function (q) {
                    ids.push([li, q.g.pid]); var g = q.g, layers = Math.ceil(q.n / q.c), sy = Math.min(1, lv.use / (layers * g.h)), pad = Math.max(0.006, g.h - g.rows * g.stand) * sy, x0 = (g.len - len) / 2, left = g.qty, gi = G.length, c = g.kind === 'raw' ? [0.56, 0.575, 0.60] : lin(g.color);
                    G.push({ lie: g.lie * sq, stand: g.stand * sy, wall: Math.max(0.0018, g.wall), shape: ['box', 'round', 'L', 'U', 'beam'].indexOf(g.shape), kind: g.kind, c: c, len: g.len });
                    for (var b = 0; b < q.n; b++) {
                        var cx = b % q.c, cy = Math.floor(b / q.c), here = Math.min(g.per, left); left -= here; var rows = Math.ceil(here / g.cols), cols = Math.min(here, g.cols), ox = x0 + (r() - 0.5) * 0.07, by = Y[li] + cy * g.h * sy + pad, bz = z + cx * g.w * sq + 0.004;
                        P.push({ t: 0, a: [ox - g.len, by, bz], b: [ox, by + rows * g.stand * sy, bz + cols * g.lie * sq], m: GOODS, g: gi, s: 0.9 + r() * 0.17 });
                        if (cx === q.c - 1 && r() < 0.5) P.push({ t: 0, a: [ox - 0.34 - r() * 0.2, by + 0.004, bz + cols * g.lie * sq], b: [ox - 0.22, by + Math.min(0.07, rows * g.stand * sy - 0.004), bz + cols * g.lie * sq + 0.002], m: TAG, g: -1, s: 1 });
                    }
                    for (cy = 0; cy < layers; cy++) { var w = Math.min(q.c, q.n - cy * q.c) * g.w * sq; xs.forEach(function (x) { if (Math.abs(x - mid) < g.len / 2) box(x + 0.02, Y[li] + cy * g.h * sy + pad / 2, z + w / 2, 0.07, pad * 0.98, w + 0.014, WOOD); }); }
                    z += q.c * g.w * sq + 0.006;
                });
            });
            return { P: P, G: G, ids: ids, Y: Y, top: top, total: total, len: len, D: D, xs: xs };
        }
        function bounds(p) { if (p.t === 3) { var e = p.rad; return [Math.min(p.p[0], p.q[0]) - e, Math.min(p.p[1], p.q[1]) - e, Math.min(p.p[2], p.q[2]) - e, Math.max(p.p[0], p.q[0]) + e, Math.max(p.p[1], p.q[1]) + e, Math.max(p.p[2], p.q[2]) + e]; } return p.a.concat(p.b); }
        function tree(S) {
            var P = S.P, bb = P.map(bounds), ids = P.map(function (_, i) { return i; }), N = [], ord = [];
            (function go(l) {
                var me = N.length, b = [INF, INF, INF, -INF, -INF, -INF]; N.push(null); l.forEach(function (i) { for (var k = 0; k < 3; k++) { b[k] = Math.min(b[k], bb[i][k]); b[k + 3] = Math.max(b[k + 3], bb[i][k + 3]); } });
                if (l.length <= 3) { N[me] = { b: b, s: ord.length, n: l.length, e: 0 }; l.forEach(function (i) { ord.push(i); }); N[me].e = N.length; return; }
                // חלוקה לפי שטח הפנים: מהיר בהרבה כשיש אלפי מוטות
                var best = INF, cut = null; for (var ax = 0; ax < 3; ax++) { var s = l.slice().sort(function (p, q) { return bb[p][ax] + bb[p][ax + 3] - bb[q][ax] - bb[q][ax + 3]; }), R = [], c = [INF, INF, INF, -INF, -INF, -INF], ar = function (c) { var x = c[3] - c[0], y = c[4] - c[1], z = c[5] - c[2]; return x * y + y * z + z * x; }, ad = function (c, i) { for (var k = 0; k < 3; k++) { c[k] = Math.min(c[k], bb[i][k]); c[k + 3] = Math.max(c[k + 3], bb[i][k + 3]); } };
                    for (var i = s.length - 1; i > 0; i--) { ad(c, s[i]); R[i] = ar(c); } c = [INF, INF, INF, -INF, -INF, -INF]; for (i = 1; i < s.length; i++) { ad(c, s[i - 1]); var v = ar(c) * i + R[i] * (s.length - i); if (v < best) { best = v; cut = [s, i]; } } }
                N[me] = { b: b, s: 0, n: 0, e: 0 }; go(cut[0].slice(0, cut[1])); go(cut[0].slice(cut[1])); N[me].e = N.length;
            })(ids);
            var nb = new Float64Array(N.length * 6), ni = new Int32Array(N.length * 3); N.forEach(function (n, i) { for (var k = 0; k < 6; k++) nb[i * 6 + k] = n.b[k]; ni[i * 3] = n.s; ni[i * 3 + 1] = n.n; ni[i * 3 + 2] = n.e; });
            var pt = new Uint8Array(ord.length), pm = new Uint8Array(ord.length), pg = new Int32Array(ord.length), ps = new Float64Array(ord.length), pd = new Float64Array(ord.length * 8);
            ord.forEach(function (o, i) { var p = P[o]; pt[i] = p.t; pm[i] = p.m; pg[i] = p.g; ps[i] = p.s; (p.t === 3 ? p.p.concat(p.q, [p.rad, 0]) : p.a.concat(p.b, [p.h0 || 0, p.h1 || 0])).forEach(function (v, k) { pd[i * 8 + k] = v; }); });
            S.nb = nb; S.ni = ni; S.nn = N.length; S.pt = pt; S.pm = pm; S.pg = pg; S.ps = ps; S.pd = pd; return S;
        }

        // תוצאת הקרן האחרונה
        var hT, hI, hNx, hNy, hNz;
        function hit(S, ox, oy, oz, dx, dy, dz, max, any) {
            var ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12), nb = S.nb, ni = S.ni, pd = S.pd, n = 0, best = max, id = -1, nx = 0, ny = 0, nz = 0, i, t0, t1, a, b, tn, tf, ax;
            while (n < S.nn) {
                var o = n * 6; a = (nb[o] - ox) * ix; b = (nb[o + 3] - ox) * ix; if (a < b) { tn = a; tf = b; } else { tn = b; tf = a; } a = (nb[o + 1] - oy) * iy; b = (nb[o + 4] - oy) * iy; if (a > b) { t0 = a; a = b; b = t0; } if (a > tn) tn = a; if (b < tf) tf = b; a = (nb[o + 2] - oz) * iz; b = (nb[o + 5] - oz) * iz; if (a > b) { t0 = a; a = b; b = t0; } if (a > tn) tn = a; if (b < tf) tf = b;
                if (tf < 0 || tn > tf || tn > best) { n = ni[n * 3 + 2]; continue; }
                var s = ni[n * 3], c = ni[n * 3 + 1];
                for (i = s; i < s + c; i++) {
                    var q = i * 8, ty = S.pt[i];
                    if (ty === 3) {
                        // מוט עגול דק
                        var bx = pd[q + 3] - pd[q], by = pd[q + 4] - pd[q + 1], bz = pd[q + 5] - pd[q + 2], cx = ox - pd[q], cy = oy - pd[q + 1], cz = oz - pd[q + 2], bb = bx * bx + by * by + bz * bz, bd = bx * dx + by * dy + bz * dz, bo = bx * cx + by * cy + bz * cz, ra = pd[q + 6], A = bb - bd * bd, Bq = bb * (cx * dx + cy * dy + cz * dz) - bo * bd, C = bb * (cx * cx + cy * cy + cz * cz) - bo * bo - ra * ra * bb, h = Bq * Bq - A * C; if (h < 0) continue;
                        var t = (-Bq - Math.sqrt(h)) / A, yy = bo + t * bd; if (t > 1e-5 && t < best && yy > 0 && yy < bb) { best = t; id = i; if (any) return true; nx = (cx + t * dx - bx * yy / bb) / ra; ny = (cy + t * dy - by * yy / bb) / ra; nz = (cz + t * dz - bz * yy / bb) / ra; } continue;
                    }
                    a = (pd[q] - ox) * ix; b = (pd[q + 3] - ox) * ix; ax = 0; if (a < b) { tn = a; tf = b; } else { tn = b; tf = a; } a = (pd[q + 1] - oy) * iy; b = (pd[q + 4] - oy) * iy; if (a > b) { t0 = a; a = b; b = t0; } if (a > tn) { tn = a; ax = 1; } if (b < tf) tf = b; a = (pd[q + 2] - oz) * iz; b = (pd[q + 5] - oz) * iz; if (a > b) { t0 = a; a = b; b = t0; } if (a > tn) { tn = a; ax = 2; } if (b < tf) tf = b;
                    if (tn > tf || tf < 1e-5 || tn >= best) continue;
                    if (ty === 1) {
                        // זרוע מתחדדת: תיבה שחתוכה מלמטה באלכסון
                        var L = pd[q + 5] - pd[q + 2], sl = (pd[q + 6] - pd[q + 7]) / L, py = pd[q + 4] - pd[q + 6] - pd[q + 2] * sl, dn = sl * dz - dy, dd = py + sl * oz - oy; // y >= py + sl*z
                        if (Math.abs(dn) < 1e-9) { if (dd > 0) continue; } else { t1 = -dd / dn; if (dn > 0) { if (t1 < tf) tf = t1; } else if (t1 > tn) { tn = t1; ax = 3; } } if (tn > tf || tn >= best) continue;
                    }
                    if (tn < 1e-5) continue;
                    if (ty === 2) { var u = (oy + dy * tn - pd[q + 1]) / (pd[q + 4] - pd[q + 1]), v = (oz + dz * tn - pd[q + 2]) / (pd[q + 5] - pd[q + 2]), hw = u > 0.72 ? Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.72) / 0.28, 2))) * 0.36 : 0.36 + 0.14 * Math.pow((0.72 - u) / 0.72, 2); if (Math.abs(v - 0.5) > hw) continue; }
                    best = tn; id = i; if (any) return true;
                    if (ax === 0) { nx = dx > 0 ? -1 : 1; ny = nz = 0; } else if (ax === 1) { ny = dy > 0 ? -1 : 1; nx = nz = 0; } else if (ax === 2) { nz = dz > 0 ? -1 : 1; nx = ny = 0; } else { var m = Math.sqrt(1 + sl * sl); nx = 0; ny = -1 / m; nz = sl / m; }
                }
                n++;
            }
            if (id < 0) return false; hT = best; hI = id; hNx = nx; hNy = ny; hNz = nz; return true;
        }

        // האולם: אור רך מלמעלה, פסי תאורה, ואופק בהיר
        var eR, eG, eB;
        function env(x, y, z, soft) { var k = y > 0 ? Math.pow(y, 0.55) : 0; eR = 0.86 - 0.30 * k; eG = 0.89 - 0.22 * k; eB = 0.93 - 0.10 * k; if (soft) { if (y > 0) { eR += 0.42 * y; eG += 0.42 * y; eB += 0.41 * y; } } else if (y > 0.12) { var u = x / y * 1.3 + 40.2, v = Math.abs(z / y); u -= Math.floor(u); if (u < 0.24 && v < 5) { eR += 1.7; eG += 1.7; eB += 1.65; } } if (y < 0) { eR = 0.44; eG = 0.45; eB = 0.46; } }
        function back(y) { var k = Math.min(1, Math.max(0, y) * 2.1); k = k * k * (3 - 2 * k); eR = 0.80 - 0.42 * k; eG = 0.835 - 0.31 * k; eB = 0.87 - 0.17 * k; }
        var KX = 0.50, KY = 0.66, KZ = 0.56, km = Math.sqrt(KX * KX + KY * KY + KZ * KZ); KX /= km; KY /= km; KZ /= km;

        var cR, cG, cB, spec, rough, glow, metal; // מה שהמשטח מחזיר
        function surface(S, x, y, z, nx, ny, nz, dx, dy, dz) {
            var i = hI, m = S.pm[i], g = S.pg[i], s = S.ps[i], q = i * 8, pd = S.pd, f; spec = 0.04; rough = 0.22; glow = 0; metal = false;
            if (m === BLUE || m === ORANGE) {
                f = 0.93 + 0.14 * noise(x * 9 + z * 5, y * 7); if (m === BLUE) { cR = 0.012 * f; cG = 0.090 * f; cB = 0.36 * f; } else { cR = 0.83 * f; cG = 0.105 * f; cB = 0.012 * f; } rough = 0.16;
                if (g === -2 && Math.abs(nx) > 0.5) { var hy = y / 0.1; hy = (hy - Math.floor(hy) - 0.5) * 0.1; var hz = Math.abs(z + (pd[q + 5] - pd[q + 2]) / 2) - 0.098; if (hz * hz + hy * hy < 0.00019) { cR = cG = 0.004; cB = 0.012; spec = 0; } }
            } else if (m === BOLT) { cR = cG = 0.7; cB = 0.72; metal = true; rough = 0.3; }
            else if (m === WOOD) { f = 0.75 + 0.4 * noise(x * 60, z * 6); cR = 0.50 * f; cG = 0.31 * f; cB = 0.15 * f; spec = 0; }
            else if (m === TAG) { f = hash(Math.floor(x * 420), 3) > 0.52 && y - pd[q + 1] < 0.045 ? 0.05 : 0.82; cR = cG = f; cB = f * 0.97; spec = 0.02; }
            else {
                var G = S.G[g], lie = G.lie, st = G.stand, fx = pd[q + 3] - x; cR = G.c[0] * s; cG = G.c[1] * s; cB = G.c[2] * s; metal = G.kind !== 'paint'; rough = G.kind === 'raw' ? 0.30 : 0.24;
                if (Math.abs(nx) > 0.5) {
                    // הקצה של החבילה: רואים את החתך של כל מוט ואת החלל שבתוכו
                    var u = (z - pd[q + 2]) / lie, v = (y - pd[q + 1]) / st, iu = Math.floor(u), a, b, w = G.wall, inside; u = (u - iu) * lie; v = (v - Math.floor(v)) * st; a = Math.min(u, lie - u); b = Math.min(v, st - v);
                    if (G.shape === 1) { var rr = Math.sqrt(Math.pow((u - lie / 2) / lie, 2) + Math.pow((v - st / 2) / st, 2)) * 2; inside = rr < 1 - 2 * w / lie ? 1 : rr > 1 ? 2 : 0; }
                    else if (G.shape === 2) inside = u < w * 1.4 || v < w * 1.4 ? 0 : 2; else if (G.shape === 3) inside = a < w * 1.3 || v < w * 1.3 ? 0 : 2;
                    else if (G.shape === 4) inside = u < lie * 0.1 && b < st * 0.16 ? 2 : a < w || b < w || Math.abs(u - lie * 0.1) < w || Math.abs(u - lie * 0.42) < w * 0.7 ? 0 : 1; else inside = a < w || b < w ? 0 : 1;
                    if (inside) { // קרן שנכנסת לצינור: כמה עמוק היא פוגעת בדופן, וכמה אור מגיע לשם
                        var tz = dz > 0 ? (lie - u) / dz : -u / (dz || -1e-9), ty = dy > 0 ? (st - v) / dy : -v / (dy || -1e-9), dep = Math.min(tz, ty) * Math.abs(dx), k = 0.62 / (1 + Math.pow(dep / (0.55 * Math.min(lie, st)), 1.5)) + 0.03; if (inside === 2) k *= 0.7; cR *= k; cG *= k; cB *= k; glow = 1; spec = 0; metal = false; return; }
                    rough = 0.42; if (G.kind === 'paint') { cR = cG = cB = 0.62; metal = true; }
                } else {
                    // לאורך: פס דק בין מוט למוט, ורצועה שחורה שמחזיקה את החבילה
                    var e = Math.abs(ny) > 0.5 ? (z - pd[q + 2]) / lie : (y - pd[q + 1]) / st, ed = e - Math.round(e), sz = Math.abs(ny) > 0.5 ? lie : st; ed = Math.abs(ed) * sz;
                    if (fx > 0.42 && fx < 0.442 || Math.abs(fx - G.len / 2) < 0.011 || G.len - fx > 0.42 && G.len - fx < 0.442) { cR = cG = cB = 0.015; metal = false; spec = 0.05; return; }
                    if (ed < 0.0022 && e > 0.05) { cR *= 0.25; cG *= 0.25; cB *= 0.25; } else { f = 0.94 + 0.1 * noise(x * 1.2 + Math.floor(e) * 7.3, Math.floor(e) * 3.1 + i); cR *= f; cG *= f; cB *= f; }
                    if (G.shape === 1) { var an = (e - Math.floor(e) - 0.5) * 1.7; if (Math.abs(nz) > 0.5) { hNy = Math.sin(an); hNz = nz * Math.cos(an); } else { hNz = Math.sin(an); hNy = ny * Math.cos(an); } }
                }
            }
        }

        var oR, oG, oB;
        function trace(S, ox, oy, oz, dx, dy, dz, R) {
            var tR = 1, tG = 1, tB = 1, soft = false; oR = oG = oB = 0;
            for (var b = 0; b < 4; b++) {
                var got = hit(S, ox, oy, oz, dx, dy, dz, INF, false), tf = dy < -1e-6 ? -oy / dy : INF, x, y, z, nx, ny, nz, fog = 0;
                if ((!got || hT > tf) && tf < 400) {
                    x = ox + dx * tf; y = 0; z = oz + dz * tf; nx = nz = 0; ny = 1; got = true; metal = false; glow = 0;
                    var f = 0.80 + 0.26 * noise(x * 1.1, z * 1.1) * 0.6 + 0.16 * noise(x * 6 + 9, z * 6) + 0.05 * noise(x * 40, z * 40), jx = x / 4 + 0.13, jz = z / 4 + 0.37; jx = Math.abs(jx - Math.round(jx)) * 4; jz = Math.abs(jz - Math.round(jz)) * 4; if (jx < 0.006 || jz < 0.006) f *= 0.72;
                    cR = 0.27 * f; cG = 0.275 * f; cB = 0.285 * f; spec = 0.05; rough = 0.045 + 0.07 * noise(x * 2.3, z * 2.3); if (b === 0) { var dc = Math.sqrt((x + 4) * (x + 4) + z * z); fog = 1 - Math.exp(-Math.pow(dc / 17, 2.4)); }
                } else if (got) { x = ox + dx * hT; y = oy + dy * hT; z = oz + dz * hT; surface(S, x, y, z, hNx, hNy, hNz, dx, dy, dz); nx = hNx; ny = hNy; nz = hNz; }
                if (!got) { if (b === 0) back(dy); else env(dx, dy, dz, soft); if (b > 1) { eR = Math.min(eR, 2); eG = Math.min(eG, 2); eB = Math.min(eB, 2); } oR += tR * eR; oG += tG * eG; oB += tB * eB; return; }
                if (fog > 0) { back(0); oR += eR * fog; oG += eG * fog; oB += eB * fog; if (fog > 0.985) return; tR = tG = tB = 1 - fog; }
                if (glow) { oR += tR * cR; oG += tG * cG; oB += tB * cB; return; }
                var nd = -(nx * dx + ny * dy + nz * dz), fr = metal ? 1 : spec ? spec + (1 - spec) * Math.pow(1 - Math.min(1, Math.max(0, nd)), 5) * 0.75 : 0; ox = x + nx * 1e-4; oy = y + ny * 1e-4; oz = z + nz * 1e-4;
                var pm = metal ? 0.62 : fr <= 0 ? 0 : b ? 0.12 : Math.max(0.3, fr), mir = R() < pm, u1 = R(), u2 = R() * 6.2831853, rs, px, py, pz;
                if (mir) {
                    // השתקפות, קצת מפוזרת
                    rs = rough * Math.sqrt(u1 / (1.001 - u1)) * 0.5; if (rs > 1.2) rs = 1.2; dx += 2 * nd * nx; dy += 2 * nd * ny; dz += 2 * nd * nz; px = Math.cos(u2) * rs; py = Math.sin(u2) * rs; pz = Math.cos(u2 * 1.7) * rs; if (metal && Math.abs(nx) < 0.5) px *= 0.3; dx += px; dy += py; dz += pz; rs = dx * nx + dy * ny + dz * nz; if (rs < 0.01) { dx += nx * (0.02 - rs); dy += ny * (0.02 - rs); dz += nz * (0.02 - rs); } rs = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz); dx *= rs; dy *= rs; dz *= rs;
                    if (metal) { tR *= cR; tG *= cG; tB *= cB; } else { rs = fr / pm; tR *= rs; tG *= rs; tB *= rs; } continue;
                }
                rs = metal ? 1 : (1 - fr) / (1 - pm); tR *= cR * rs; tG *= cG * rs; tB *= cB * rs;
                // אור ישיר, עם צל רך
                rs = 0.10 * Math.sqrt(R()); px = R() * 6.2831853; var lx = KX + Math.cos(px) * rs, ly = KY + Math.sin(px) * rs * 0.7, lz = KZ - Math.sin(px) * rs * 0.7, ln = 1 / Math.sqrt(lx * lx + ly * ly + lz * lz); lx *= ln; ly *= ln; lz *= ln; var nl = nx * lx + ny * ly + nz * lz;
                if (nl > 0 && !hit(S, ox, oy, oz, lx, ly, lz, INF, true)) { oR += tR * nl * 1.62; oG += tG * nl * 1.55; oB += tB * nl * 1.44; }
                if (b > 1) { oR += tR * 0.25; oG += tG * 0.25; oB += tB * 0.27; return; }
                rs = Math.sqrt(u1); px = Math.cos(u2) * rs; py = Math.sin(u2) * rs; pz = Math.sqrt(1 - u1); var ax = Math.abs(nx) > 0.6 ? 0 : 1, ay = 1 - ax, tx = ay * nz, tyy = -ax * nz, tz = ax * ny - ay * nx; ln = 1 / Math.sqrt(tx * tx + tyy * tyy + tz * tz); tx *= ln; tyy *= ln; tz *= ln; var wx = ny * tz - nz * tyy, wy = nz * tx - nx * tz, wz = nx * tyy - ny * tx; dx = tx * px + wx * py + nx * pz; dy = tyy * px + wy * py + ny * pz; dz = tz * px + wz * py + nz * pz; soft = true;
            }
        }

        // מצלמה מול העיניים: הקווים האנכיים נשארים ישרים, והמסגרת נצמדת לקנטיליבר. side = כמה מהרוחב נשאר לכיתוב, מימין
        function frame(B, w, h, side) {
            var az = 57 * Math.PI / 180, dist = Math.max(8.5, B.total * 1.12), tx = -B.len * 0.28, e = [tx + Math.sin(az) * dist, B.total * 0.44, B.D / 2 + Math.cos(az) * dist], F = [-Math.sin(az), 0, -Math.cos(az)], X = [Math.cos(az), 0, -Math.sin(az)], l = INF, r = -INF, t = -INF, b = INF;
            var P = function (x, y, z) { var a = x - e[0], c = z - e[2], dp = a * F[0] + c * F[2]; return [(a * X[0] + c * X[2]) / dp, (y - e[1]) / dp]; };
            [0.04, -B.len - 0.04].forEach(function (x) { [0, B.total + 0.62].forEach(function (y) { [-0.27, B.D + 0.06].forEach(function (z) { if (x < -1 && y > 1 && z > 0.5) return; var p = P(x, y, z); l = Math.min(l, p[0]); r = Math.max(r, p[0]); b = Math.min(b, p[1]); t = Math.max(t, p[1]); }); }); });
            var m = (t - b) * 0.03; t += m; b -= m * 1.5; l -= m; r += m * 0.6; r = l + (r - l) / (1 - side); var asp = w / h, q; if ((r - l) / (t - b) < asp) { q = (t - b) * asp - (r - l); l -= q * 0.55; r += q * 0.45; } else { q = (r - l) / asp - (t - b); t += q * 0.62; b -= q * 0.38; }
            return { e: e, F: F, X: X, l: l, r: r, t: t, b: b, at: function (x, y, z) { var p = P(x, y, z); return [(p[0] - l) / (r - l) * w, (t - p[1]) / (t - b) * h]; } };
        }
        // חשיפה אחת לשורות של העובד הזה
        function pass(S, F, w, h, acc, n, from, step) {
            for (var y = from, j = 0; y < h; y += step, j++) for (var x = 0; x < w; x++) {
                var s = (Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663) ^ Math.imul(n + 1, 83492791)) >>> 0, R = function () { s = (s + 0x6D2B79F5) >>> 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
                var u = F.l + (x + (R() + R()) * 0.75 - 0.25) / w * (F.r - F.l), v = F.t - (y + (R() + R()) * 0.75 - 0.25) / h * (F.t - F.b), dx = F.F[0] + F.X[0] * u, dz = F.F[2] + F.X[2] * u, k = 1 / Math.sqrt(dx * dx + v * v + dz * dz); trace(S, F.e[0], F.e[1], F.e[2], dx * k, v * k, dz * k, R);
                k = (j * w + x) * 3; acc[k] += Math.min(oR, 5); acc[k + 1] += Math.min(oG, 5); acc[k + 2] += Math.min(oB, 5);
            }
        }
        // על איזו סחורה כל נקודה בתמונה: כדי לסמן פרופיל בלי לחשב הכול מחדש
        function who(S, F, w, h, from, step) { var out = new Uint8Array(w * Math.ceil((h - from) / step)), i = 0; for (var y = from; y < h; y += step) for (var x = 0; x < w; x++, i++) { var u = F.l + (x + 0.5) / w * (F.r - F.l), v = F.t - (y + 0.5) / h * (F.t - F.b), dx = F.F[0] + F.X[0] * u, dz = F.F[2] + F.X[2] * u, k = 1 / Math.sqrt(dx * dx + v * v + dz * dz); if (hit(S, F.e[0], F.e[1], F.e[2], dx * k, v * k, dz * k, INF, false) && S.pm[hI] === GOODS) out[i] = S.pg[hI] + 1; } return out; }
        function tone(acc, n, out) { for (var i = 0, o = 0; i < acc.length; i += 3, o += 4) { for (var k = 0; k < 3; k++) { var x = acc[i + k] / n * 0.92; x = x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14); x = x < 0 ? 0 : x > 1 ? 1 : x; out[o + k] = Math.pow(x, 0.4545) * 255 + 0.5; } out[o + 3] = 255; } }
        return { build: build, tree: tree, frame: frame, pass: pass, tone: tone, who: who };
    }
    function worker(core) {
        var C = core(), job = 0;
        self.onmessage = function (e) {
            var m = e.data, id = job = m.id; if (!m.d) return; var S = C.tree(C.build(m.d)), F = C.frame(S, m.w, m.h, m.side), rows = Math.ceil((m.h - m.from) / m.step), acc = new Float64Array(m.w * rows * 3), n = 0, next = 1, t0 = Date.now(), ch = new MessageChannel();
            ch.port1.onmessage = function () {
                if (id !== job) return; C.pass(S, F, m.w, m.h, acc, n++, m.from, m.step); var end = n >= m.n || (n >= 14 && Date.now() - t0 > m.max);
                if (n >= next || end) { next = n < 4 ? n + 1 : Math.ceil(n * 1.6); var out = new Uint8ClampedArray(m.w * rows * 4); C.tone(acc, n, out); self.postMessage({ id: id, from: m.from, n: n, end: end, out: out, who: n === 1 ? C.who(S, F, m.w, m.h, m.from, m.step) : null }, [out.buffer]); }
                if (!end) ch.port2.postMessage(0);
            }; ch.port2.postMessage(0);
        };
    }
    if (typeof module !== 'undefined' && module.exports) { module.exports = core; return; }
    if (root.KlilRack) return;

    var pool = null, broken = false, job = 0, cache = [], cur = null, last = null, C = core();
    function supported() { return !broken && !!(root.Worker && root.Blob && root.URL); }
    function start() {
        if (pool) return; var url = URL.createObjectURL(new Blob(['(' + worker + ')(' + core + ')'], { type: 'text/javascript' })), n = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1)); pool = [];
        for (var i = 0; i < n; i++) { var w = new Worker(url); w.onmessage = got; w.onerror = function () { broken = true; if (cur) { var c = cur; cur = null; c.done(false); } }; pool.push(w); }
    }
    function got(e) {
        var m = e.data, c = cur; if (!c || m.id !== c.id) return; var w = c.w, y, j; c.parts[m.from] = m;
        for (y = m.from, j = 0; y < c.h; y += pool.length, j++) { c.im.data.set(m.out.subarray(j * w * 4, (j + 1) * w * 4), y * w * 4); if (m.who) c.who.set(m.who.subarray(j * w, (j + 1) * w), y * w); }
        if (Object.keys(c.parts).length < pool.length) return; if (m.end) c.ends++; paint(c);
        if (c.ends === pool.length) { cur = null; cache.push(c); if (cache.length > 16) cache.shift(); last = { ms: Math.round(performance.now() - c.t0), n: m.n, cores: pool.length }; c.done(true); }
    }
    function stop() { job++; if (cur) { var c = cur; cur = null; if (pool) pool.forEach(function (w) { w.postMessage({ id: job }); }); c.done(false); } }
    // התמונה על המסך: הסימון של המדף או הפרופיל, ושלטים עם האות והמספרים
    function paint(c) {
        var cv = c.cv, o = c.o, g = cv.getContext('2d'), w = c.w, h = c.h, im = c.im, k = o.mark, i, n = w * h; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        if (k) {
            var on = [false].concat(c.B.ids.map(function (q) { return q[0] === k.level && (k.pid === undefined || String(q[1]) === String(k.pid)); })), A = c.im.data, W = c.who; im = new ImageData(w, h); var D = im.data;
            for (i = 0; i < n; i++) { var p = i * 4, a = on[W[i]], x = i % w; D[p + 3] = 255; if (a) { D[p] = A[p]; D[p + 1] = A[p + 1]; D[p + 2] = A[p + 2]; continue; }
                // קו כחול סביב הסחורה המסומנת, וכל השאר נחלש
                if (x > 1 && x < w - 2 && i > 2 * w && i < n - 2 * w && (on[W[i - 1]] || on[W[i + 1]] || on[W[i - w]] || on[W[i + w]] || on[W[i - 2]] || on[W[i + 2]] || on[W[i - 2 * w]] || on[W[i + 2 * w]])) { D[p] = 0; D[p + 1] = 32; D[p + 2] = 96; } else { D[p] = A[p] * 0.42 + 134; D[p + 1] = A[p + 1] * 0.42 + 137; D[p + 2] = A[p + 2] * 0.42 + 141; } }
        }
        g.putImageData(im, 0, 0);
        var B = c.B, X = B.xs[0], sign = function (t, x0, y0, z0, ww, hh, blue) {
            // השלט מצויר בזווית של הקנטיליבר
            var a = c.F.at(x0, y0 + hh, z0), b = c.F.at(x0 + ww, y0 + hh, z0), q = c.F.at(x0, y0, z0), L = hh === ww ? 100 : 100 * ww / hh; g.save(); g.setTransform((b[0] - a[0]) / L, (b[1] - a[1]) / L, (q[0] - a[0]) / 100, (q[1] - a[1]) / 100, a[0], a[1]);
            g.fillStyle = 'rgba(0,20,60,.28)'; g.fillRect(3, 5, L, 100); g.fillStyle = blue ? '#002060' : '#fff'; g.fillRect(0, 0, L, 100); g.strokeStyle = '#002060'; g.lineWidth = 6; g.strokeRect(3, 3, L - 6, 94); g.fillStyle = blue ? '#fff' : '#002060'; g.font = '700 ' + (String(t).length > 3 ? 46 : 74) + 'px Heebo, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, L / 2, 54, L - 12); g.restore();
        };
        (o.nums || []).forEach(function (t, i) { var v = B.Y[i]; if (v !== undefined) sign(t, X - 0.15, v - 0.27 + (i ? -0.06 : 0), B.D + 0.09, 0.3, 0.26, k && k.level === i); });
        if (o.letter) { var ww = Math.max(0.75, 0.36 * String(o.letter).length); sign(o.letter, X - ww / 2, B.total + 0.03, 0, ww, 0.62, true); }
        if (o.place) o.place(c.at);
    }
    // cv = הקנבס, d = הקנטיליבר, o = { key, side, letter, nums, mark: { level, pid }, place(levels) }. מחזיר הבטחה: true כשהתמונה מוכנה
    function show(cv, d, o) {
        if (!supported()) return Promise.resolve(false); var cw = cv.clientWidth, ch = cv.clientHeight; if (!(cw > 60 && ch > 60)) return Promise.resolve(false);
        var dpr = Math.min(root.devicePixelRatio || 1, 1.5), w = Math.round(cw * dpr), h = Math.round(ch * dpr), key = [o.key, w, h].join('|');
        if (cur && cur.key === key && cur.cv === cv) { cur.o = o; if (Object.keys(cur.parts).length === pool.length) paint(cur); return cur.p; }
        stop(); try { start(); } catch (e) { broken = true; return Promise.resolve(false); }
        var was = cache.filter(function (c) { return c.key === key; })[0]; if (was) { was.cv = cv; was.o = o; paint(was); return Promise.resolve(true); }
        var B = C.build(d), F = C.frame(B, w, h, o.side || 0), at = d.levels.map(function (l, i) { var p = F.at(0.04, B.Y[i], B.D), q = F.at(0.04, B.Y[i] + l.h, B.D); return { x: p[0] / dpr, y: p[1] / dpr, top: q[1] / dpr }; }), id = ++job, done;
        var pr = new Promise(function (f) { done = f; }); B.P = null; cur = { id: id, cv: cv, o: o, w: w, h: h, at: at, B: B, F: F, key: key, im: new ImageData(w, h), who: new Uint8Array(w * h), parts: {}, ends: 0, done: done, p: pr, t0: performance.now() };
        pool.forEach(function (p, i) { p.postMessage({ id: id, d: d, w: w, h: h, side: o.side || 0, from: i, step: pool.length, n: o.passes || 72, max: o.max || 6000 }); }); return pr;
    }
    root.KlilRack = { show: show, supported: supported, stop: stop, _last: function () { return last; } };
})(typeof window !== 'undefined' ? window : this);
