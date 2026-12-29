// =========================================================================
// klil-rack3d.js — תמונה של קנטיליבר עם הסחורה שרשומה עליו (יורם 29.12.2026)
//   "אני רוצה לשים תמונה של קנטילייבר אמיתי. וכל אחד שאני עומד עליו... מראה לי איך החומר נראה על הקנטילייבר"
//   * התמונה נבנית מהמלאי: עמודים, זרועות, וחבילות של מוטות במידות ובכמות שרשומות. שום מספר לא כתוב כאן.
//   * קנטיליבר אחד, 3 עמודים כחולים וזרועות כתומות, מול העיניים ובזווית שרואים את הזרועות. הכול מצויר כאן, בלי תמונה של מישהו אחר.
//   * כמו צילום: האור, הצל, החדות והעומק מחושבים מעשרות חשיפות שמתחברות לתמונה אחת.
//   * המנוע (three.js, רישיון MIT) נטען רק כשפותחים את המסך. בלי כרטיס מסך מתאים, המסך עובד כרגיל בלי התמונה.
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilRack) return;
    var LIB = './vendor/three-0.169.0.module.min.js', T = null, loading = null, R = null, job = 0, cache = [], broken = false;

    function supported() {
        if (broken) return false;
        try { return !!(window.WebGL2RenderingContext); } catch (e) { return false; }
    }
    function load() { return loading || (loading = import(new URL(LIB, document.baseURI).href).then(function (m) { T = m; })); }

    // ---------- מספרים קבועים-למראה: אותה תמונה בכל פעם ----------
    function rnd(seed) { var s = seed >>> 0; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    function halton(i, b) { var f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }

    // ---------- טקסטורות ----------
    function tex(w, h, draw, rx, ry, srgb) {
        var c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
        var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; return t;
    }
    function noise(g, w, h, base, amp, n, sx, sy, r) { g.fillStyle = 'rgb(' + base + ',' + base + ',' + base + ')'; g.fillRect(0, 0, w, h); for (var i = 0; i < n; i++) { var v = Math.round(base + (r() - 0.5) * 2 * amp); g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (0.15 + r() * 0.35) + ')'; g.fillRect(r() * w, r() * h, sx * (0.3 + r()), sy * (0.3 + r())); } }

    function setup() {
        var c = document.createElement('canvas'), gl = new T.WebGLRenderer({ canvas: c, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
        gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.shadowMap.autoUpdate = true; gl.setClearColor(0xe3e8ec, 1);
        if (!gl.extensions.has('EXT_color_buffer_float') && !gl.extensions.has('EXT_color_buffer_half_float')) throw new Error('float');
        var r = rnd(7), M = {};
        var streak = tex(512, 128, function (g, w, h) { noise(g, w, h, 150, 60, 2600, 260, 1.2, r); }, 0.6, 3), worn = tex(256, 256, function (g, w, h) { noise(g, w, h, 150, 45, 1500, 7, 9, r); }, 2, 2);
        M.alu = new T.MeshStandardMaterial({ color: 0xdfe2e5, metalness: 1, roughness: 0.62, roughnessMap: streak, bumpMap: streak, bumpScale: 0.25 });
        M.paint = new T.MeshStandardMaterial({ color: 0xffffff, metalness: 0, roughness: 0.48 });
        M.metalPaint = new T.MeshStandardMaterial({ color: 0xffffff, metalness: 0.55, roughness: 0.5 });
        M.wood = new T.MeshStandardMaterial({ color: 0xb98d5a, roughness: 0.9, map: tex(256, 64, function (g, w, h) { noise(g, w, h, 215, 40, 500, 160, 2, r); }, 1, 1, true) });
        M.frame = new T.MeshStandardMaterial({ color: 0x0d4fa3, metalness: 0.05, roughness: 0.5, roughnessMap: worn });
        M.arm = new T.MeshStandardMaterial({ color: 0xf4581a, metalness: 0.05, roughness: 0.48, roughnessMap: worn });
        // עמוד מחורר: שתי שורות חורים לאורך הפנים
        M.post = new T.MeshStandardMaterial({ color: 0x0d4fa3, metalness: 0.05, roughness: 0.5, map: tex(128, 64, function (g, w, h) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); [20, 108].forEach(function (x) { g.fillStyle = 'rgba(255,255,255,1)'; g.beginPath(); g.ellipse(x, h / 2 + 2, 8.5, 9, 0, 0, 7); g.fill(); g.fillStyle = '#0a0d12'; g.beginPath(); g.ellipse(x, h / 2, 7.5, 8, 0, 0, 7); g.fill(); }); }, 1, 1, true) });
        M.bolt = new T.MeshStandardMaterial({ color: 0xc4c8cc, metalness: 1, roughness: 0.45 });
        M.strap = new T.MeshStandardMaterial({ color: 0x15171a, roughness: 0.42 });
        M.floor = new T.MeshStandardMaterial({ color: 0xa9adb0, roughness: 0.55, metalness: 0, transparent: true, opacity: 0.86, map: tex(1024, 1024, function (g, w, h) {
            noise(g, w, h, 205, 26, 9000, 26, 26, r); for (var i = 0; i < 26; i++) { g.strokeStyle = 'rgba(60,60,60,' + (0.03 + r() * 0.06) + ')'; g.lineWidth = 1 + r() * 7; g.beginPath(); var x = r() * w, y = r() * h; g.moveTo(x, y); g.quadraticCurveTo(x + (r() - 0.5) * 500, y + (r() - 0.5) * 300, x + (r() - 0.5) * 900, y + (r() - 0.5) * 500); g.stroke(); }
            g.strokeStyle = 'rgba(50,50,50,.5)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); }, 6, 6, true), roughnessMap: worn });
        M.wall = new T.MeshStandardMaterial({ color: 0xdfe4e8, roughness: 0.8, metalness: 0 });
        M.label = new T.MeshStandardMaterial({ roughness: 0.6, map: tex(128, 88, function (g, w, h) { g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#15171a'; for (var x = 12; x < 112;) { var k = 1 + Math.floor(r() * 4); g.fillRect(x, 30, k, 40); x += k + 1 + Math.floor(r() * 4); } g.fillRect(12, 10, 62, 8); g.fillRect(12, 76, 44, 4); }, 1, 1, true) });
        // מה שהמתכת משקפת: אולם גבוה עם פסי תאורה וחלון
        var es = new T.Scene(), room = new T.Mesh(new T.BoxGeometry(30, 12, 30), new T.MeshBasicMaterial({ color: 0x9aa4ad, side: T.BackSide })); es.add(room);
        var glow = function (x, y, z, a, b, k) { var m = new T.Mesh(new T.BoxGeometry(a, 0.1, b), new T.MeshBasicMaterial()); m.material.color.setScalar(k); m.position.set(x, y, z); es.add(m); };
        [-9, -3, 3, 9].forEach(function (x) { glow(x, 5.6, 0, 1.1, 24, 14); }); var win = new T.Mesh(new T.PlaneGeometry(22, 5), new T.MeshBasicMaterial({ side: T.DoubleSide })); win.material.color.setRGB(5, 5.6, 6.4); win.position.set(4, 2, 14.5); es.add(win); glow(0, -5.9, 0, 30, 30, 0.28);
        var pm = new T.PMREMGenerator(gl), env = pm.fromScene(es, 0.02).texture;
        // חיבור החשיפות ועיבוד סופי כמו במצלמה
        var type = gl.extensions.has('EXT_color_buffer_float') ? T.FloatType : T.HalfFloatType, rt = function () { return new T.WebGLRenderTarget(4, 4, { type: type, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false }); };
        var one = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter }), a = rt(), b = rt();
        var vs = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
        var mix = new T.ShaderMaterial({ uniforms: { a: { value: null }, b: { value: null }, k: { value: 1 } }, vertexShader: vs, fragmentShader: 'varying vec2 v;uniform sampler2D a,b;uniform float k;void main(){gl_FragColor=mix(texture2D(a,v),min(texture2D(b,v),vec4(30.)),k);}', depthTest: false, depthWrite: false, toneMapped: false });
        var fin = new T.ShaderMaterial({ uniforms: { a: { value: null }, e: { value: 1 }, s: { value: new T.Vector2() } }, vertexShader: vs, depthTest: false, depthWrite: false, toneMapped: false,
            fragmentShader: 'varying vec2 v;uniform sampler2D a;uniform float e;uniform vec2 s;vec3 T(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}' +
                'void main(){vec3 c=texture2D(a,v).rgb*e;vec2 d=v-.5;c*=1.-dot(d,d)*.75;c=T(c);c=pow(c,vec3(1./2.2));c+=(h(v*s)-.5)*.018;gl_FragColor=vec4(c,1.);}' });
        var qs = new T.Scene(), qm = new T.Mesh(new T.PlaneGeometry(2, 2), mix), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); qm.frustumCulled = false; qs.add(qm);
        c.addEventListener('webglcontextlost', function () { broken = true; });
        return { gl: gl, c: c, M: M, env: env, one: one, a: a, b: b, mix: mix, fin: fin, qs: qs, qm: qm, qc: qc };
    }

    // ---------- צורות: חתך לאורך X. z = לרוחב המדף, y = לגובה ----------
    function outline(shape, a, b, t) {
        var o = [], h = null, i, n = 20;
        if (shape === 'round') { h = []; for (i = 0; i < n; i++) { var q = i / n * Math.PI * 2; o.push([a / 2 + Math.cos(q) * a / 2, b / 2 + Math.sin(q) * b / 2]); h.push([a / 2 + Math.cos(q) * (a / 2 - t), b / 2 + Math.sin(q) * (b / 2 - t)]); } }
        else if (shape === 'L') o = [[0, 0], [a, 0], [a, t], [t, t], [t, b], [0, b]];
        else if (shape === 'U') o = [[0, 0], [a, 0], [a, b], [a - t, b], [a - t, t], [t, t], [t, b], [0, b]];
        else if (shape === 'beam') { var k = Math.min(b * 0.28, 0.016), l = Math.min(a * 0.12, 0.014); o = [[0, 0], [l, 0], [l, k], [a, k], [a, b - k], [l, b - k], [l, b], [0, b]]; h = [[l + t, k + t], [a - t, k + t], [a - t, b - k - t], [l + t, b - k - t]]; }
        else { o = [[0, 0], [a, 0], [a, b], [0, b]]; h = [[t, t], [a - t, t], [a - t, b - t], [t, b - t]]; }
        return { o: o, h: h };
    }
    function barGeo(shape, a, b, t, L) {
        var q = outline(shape, a, b, t), P = [], N = [], U = [], I = [];
        function wall(loop, x0, x1, out) {
            for (var i = 0, u = 0; i < loop.length; i++) {
                var p = loop[i], r = loop[(i + 1) % loop.length], dz = r[0] - p[0], dy = r[1] - p[1], l = Math.hypot(dz, dy) || 1, nz = dy / l * out, ny = -dz / l * out, s = P.length / 3;
                P.push(x0, p[1], p[0], x0, r[1], r[0], x1, r[1], r[0], x1, p[1], p[0]); for (var k = 0; k < 4; k++) N.push(0, ny, nz); U.push(x0, u, x0, u + l * 8, x1, u + l * 8, x1, u); u += l * 8;
                if (out > 0) I.push(s, s + 1, s + 2, s, s + 2, s + 3); else I.push(s, s + 2, s + 1, s, s + 3, s + 2);
            }
        }
        wall(q.o, 0, -L, 1); if (q.h) wall(q.h, 0, -Math.min(L, 0.7), -1);
        var v = function (l) { return l.map(function (p) { return new T.Vector2(p[0], p[1]); }); }, C = v(q.o), H = q.h ? [v(q.h).reverse()] : [], F = T.ShapeUtils.triangulateShape(C, H), all = C.concat(H[0] || []);
        [[0, 1], [-L, -1]].forEach(function (e) { var s = P.length / 3; all.forEach(function (p) { P.push(e[0], p.y, p.x); N.push(e[1], 0, 0); U.push(p.x * 8, p.y * 8); }); F.forEach(function (f) { if (e[1] > 0) I.push(s + f[0], s + f[2], s + f[1]); else I.push(s + f[0], s + f[1], s + f[2]); }); });
        var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
    }

    // ---------- הסצנה ----------
    // d: { depth, levels: [{ h, use, goods: [{ qty, per, rows, cols, lie, stand, w, h, len, shape, wall, color, kind }] }] }, הכול במטרים, מהמדף התחתון לעליון
    function build(d) {
        var M = R.M, S = new T.Scene(), r = rnd(11), dummy = new T.Object3D(), D = d.depth, bag = [], len = 6; S.environment = R.env; S.environmentIntensity = 0.5; S.fog = new T.Fog(0xe3e8ec, 16, 44); var A = new T.Group(); S.add(A);
        d.levels.forEach(function (l) { l.goods.forEach(function (g) { len = Math.max(len, g.len); }); });
        function inst(geo, mat, list, cast) {
            if (!list.length) return null; var m = new T.InstancedMesh(geo, mat, list.length); bag.push(geo);
            list.forEach(function (p, i) { dummy.position.set(p[0], p[1], p[2]); dummy.scale.set(p[3] === undefined ? 1 : p[3], p[4] === undefined ? 1 : p[4], p[5] === undefined ? 1 : p[5]); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (p[6]) m.setColorAt(i, p[6]); });
            m.castShadow = cast === undefined; m.receiveShadow = true; m.frustumCulled = false; (cast === 'out' ? S : A).add(m); return m;
        }
        // יורם 29.12: המדף הראשון הוא הרגליים של העמוד, בלי זרוע. מעליו זרועות, במרווח שרשום לכל מדף
        var FOOT = 0.27, Y = [], y = FOOT; d.levels.forEach(function (l) { Y.push(y); y += l.h; }); var top = y - 0.12, nc = 3, gap = 2, mid = -len / 2, xs = [mid + gap, mid, mid - gap], i;
        // עמוד מחורר, בסיס פרופיל, זרוע מתחדדת שעולה מעט, ולוח חיבור מעוגל עם בורג
        var B = 0.17, H = 0.26, total = top + 0.3, post = new T.BoxGeometry(B, total, H), pu = post.attributes.uv; for (i = 0; i < pu.count; i++) pu.setY(i, pu.getY(i) * Math.round(total / 0.1)); post.translate(0, total / 2, -H / 2);
        var arm = new T.Shape(), a0 = 0.15, a1 = 0.055; [[-0.02, 0], [D, 0], [D, 0.05], [D + 0.012, 0.05], [D + 0.012, -a1], [-0.02, -a0]].forEach(function (p, k) { arm[k ? 'lineTo' : 'moveTo'](p[0], p[1]); });
        var ag = new T.ExtrudeGeometry(arm, { depth: 0.075, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1 }); ag.rotateY(-Math.PI / 2); ag.translate(0.0375, 0, 0); var ear = new T.Shape(); ear.moveTo(-0.075, -0.2); ear.lineTo(0.055, -0.2); ear.quadraticCurveTo(0.07, -0.02, 0.03, 0.07); ear.quadraticCurveTo(0, 0.115, -0.045, 0.07); ear.quadraticCurveTo(-0.085, 0, -0.075, -0.2); var eg = new T.ExtrudeGeometry(ear, { depth: 0.012, bevelEnabled: false, curveSegments: 8 }); eg.rotateY(-Math.PI / 2); eg.translate(0.006, 0, 0);
        var box = new T.BoxGeometry(1, 1, 1), bolt = new T.CylinderGeometry(0.017, 0.017, 0.02, 6); bolt.rotateZ(Math.PI / 2);
        var ears = [], bolts = [], arms = [], brace = [], base = [], n, k;
        xs.forEach(function (x) {
            Y.slice(1).forEach(function (v) { arms.push([x, v, 0]); [-1, 1].forEach(function (s) { ears.push([x + s * (B / 2 + 0.007), v, 0]); [[0.055, -0.03], [-0.16, -0.04]].forEach(function (b) { bolts.push([x + s * (B / 2 + 0.018), v + b[0], b[1]]); }); }); });
            var bz = D / 2 - 0.12, bl = D + 0.34; [FOOT - 0.012, 0.012].forEach(function (q) { base.push([x, q, bz, 0.24, 0.024, bl]); }); [-0.06, 0.06].forEach(function (q) { base.push([x + q, FOOT / 2, bz, 0.014, FOOT - 0.04, bl]); }); [-1, 1].forEach(function (q) { base.push([x, FOOT / 2, bz + q * bl / 2, 0.24, FOOT, 0.014]); });
            [0.09, 0.19].forEach(function (q) { [-1, 1].forEach(function (s) { [-0.05, -0.2].forEach(function (z) { bolts.push([x + s * 0.076, q, z]); }); }); });
        });
        inst(post, M.post, xs.map(function (x) { return [x, 0, 0]; })); inst(ag, M.arm, arms); inst(eg, M.arm, ears); inst(bolt, M.bolt, bolts); inst(box, M.frame, base);
        for (n = 0; n < 2; n++) for (k = 0; k * 2.4 + 0.5 < top; k++) brace.push([(xs[n] + xs[n + 1]) / 2, 0.5 + k * 2.4, -H / 2, gap - B, 0.055, 0.035]);
        inst(box, M.frame, brace); var rod = new T.CylinderGeometry(0.014, 0.014, 1, 8); bag.push(rod);
        for (n = 0; n < 2; n++) for (k = 0; k * 2.4 + 2.4 < top; k++) [1, -1].forEach(function (s) { var m = new T.Mesh(rod, M.frame); m.scale.y = Math.hypot(gap - B, 2.4); m.position.set((xs[n] + xs[n + 1]) / 2, 0.5 + k * 2.4 + 1.2, -H / 2 + s * 0.02); m.rotation.z = s * Math.atan2(gap - B, 2.4); m.castShadow = m.receiveShadow = true; A.add(m); });
        // ---------- הסחורה ----------
        var straps = [], wood = [], tags = [];
        d.levels.forEach(function (lv, li) {
            var floor0 = Y[li] + 0.002, z = 0.03, room = D - 0.04, G = lv.goods.map(function (g) { var n = Math.ceil(g.qty / g.per - 1e-9), u = Math.max(1, Math.floor(lv.use / g.h + 1e-9)); return { g: g, n: n, u: u, c: Math.max(1, Math.ceil(n / u)) }; });
            var sum = function () { return G.reduce(function (s, q) { return s + q.c * q.g.w; }, 0); }, more = true, sq = 1;
            while (more) { more = false; G.slice().sort(function (p, q) { return q.n / q.c * q.g.h - p.n / p.c * p.g.h; }).some(function (q) { if (q.c < q.n && sum() + q.g.w <= room) { q.c++; return (more = true); } return false; }); }
            if (sum() > room) sq = room / sum();
            G.forEach(function (q) {
                var g = q.g, layers = Math.ceil(q.n / q.c), sy = Math.min(1, lv.use / (layers * g.h)), geo = barGeo(g.shape, g.lie, g.stand, Math.min(g.wall, g.lie * 0.3, g.stand * 0.3), g.len), bars = [], left = g.qty, x0 = (g.len - len) / 2, pad = Math.max(0.004, g.h - g.rows * g.stand), tint = g.kind === 'raw' ? null : new T.Color(g.color).convertSRGBToLinear ? new T.Color(g.color) : null;
                for (var b = 0; b < q.n; b++) {
                    var cx = b % q.c, cy = Math.floor(b / q.c), ox = x0 + (r() - 0.5) * 0.05, by = floor0 + (cy * g.h + pad * 0.8) * sy, bz = z + cx * g.w * sq, hit = 0;
                    for (var k = 0; k < g.per && left > 0; k++, left--, hit++) { var c = (tint ? tint.clone() : new T.Color(1, 1, 1)).multiplyScalar(0.9 + r() * 0.14); bars.push([ox + (r() - 0.5) * 0.008, by + Math.floor(k / g.cols) * g.stand * sy, bz + (k % g.cols) * g.lie * sq + 0.004, 1, sy, sq, c]); }
                    var rows = Math.ceil(hit / g.cols), bw = Math.min(hit, g.cols) * g.lie * sq, bh = rows * g.stand * sy; if (g.per > 1) [0.45, g.len / 2, g.len - 0.45].forEach(function (x) { straps.push([ox - x, by + bh / 2, bz + 0.004 + bw / 2, 0.016, bh + 0.003, bw + 0.003]); });
                    if (cx === q.c - 1 || b === q.n - 1) { if (r() < 0.55) tags.push([ox - 0.16 - r() * 0.12, by + bh / 2, bz + 0.004 + bw + 0.0022]); }
                }
                for (cy = 0; cy < layers; cy++) { var w = Math.min(q.c, q.n - cy * q.c) * g.w * sq; xs.forEach(function (x, n) { if (Math.abs(x - mid) > g.len / 2) return; wood.push([x + 0.05, floor0 + (cy * g.h + pad * 0.4) * sy, z + w / 2, 0.06, pad * 0.78 * sy, w + 0.012]); }); }
                inst(geo, g.kind === 'raw' ? M.alu : g.kind === 'metal' ? M.metalPaint : M.paint, bars); z += q.c * g.w * sq + 0.004;
            });
        });
        inst(box, M.strap, straps); inst(box, M.wood, wood); var pl = new T.PlaneGeometry(0.1, 0.068); inst(pl, M.label, tags, false);
        // ---------- אולם בהיר: רצפת בטון מוחלקת שמשקפת קצת, וקיר ----------
        var fl = new T.Mesh(new T.PlaneGeometry(70, 70), M.floor); fl.rotation.x = -Math.PI / 2; fl.position.set(-8, 0, 0); fl.receiveShadow = true; S.add(fl); bag.push(fl.geometry);
        var ribs = []; for (i = 0; i < 110; i++) ribs.push([-34 + i * 0.5, 8.6, -7.94, 0.06, 13, 0.06]); inst(box, M.wall, ribs.concat([[-8, 8, -8, 70, 16, 0.1], [-8, 1.05, -7.92, 70, 2.1, 0.1, new T.Color(0xb4babf)]]), 'out');
        var mir = A.clone(); mir.scale.y = -1; mir.traverse(function (o) { o.castShadow = o.receiveShadow = false; }); S.add(mir);
        var sun = new T.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.006; S.add(sun, sun.target); sun.target.position.set(-len / 2, top / 2, D / 2);
        var rad = Math.hypot(len, top) / 2 + 1.2, sc = sun.shadow.camera; sc.left = sc.bottom = -rad; sc.right = sc.top = rad; sc.near = 1; sc.far = 60;
        return { S: S, sun: sun, mir: mir, Y: Y, top: top, len: len, D: D, xs: xs, free: function () { bag.forEach(function (g) { g.dispose(); }); [post, ag, eg, box, bolt, pl].forEach(function (g) { g.dispose(); }); S.traverse(function (o) { if (o.isInstancedMesh) o.dispose(); }); sun.shadow.dispose && sun.shadow.dispose(); sun.dispose(); } };
    }

    // מצלמה מול העיניים: הקו האנכי נשאר ישר, והמסגרת נצמדת לקנטיליבר. side = כמה מהרוחב נשאר לכיתוב, מימין
    function frame(B, w, h, side) {
        var az = 57 * Math.PI / 180, dist = Math.max(9, B.top * 1.25), tx = -B.len * 0.22, eye = new T.Vector3(tx + Math.sin(az) * dist, B.top * 0.46, B.D / 2 + Math.cos(az) * dist), cam = new T.PerspectiveCamera(30, 1, 0.3, 90); cam.position.copy(eye); cam.lookAt(tx, eye.y, B.D / 2); cam.updateMatrixWorld(true); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
        var l = 1e9, r = -1e9, t = -1e9, b = 1e9, v = new T.Vector3(), P = function (x, y, z) { v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); return [v.x / -v.z, v.y / -v.z]; };
        [0.03, -B.len].forEach(function (x) { [0, B.top + 0.35].forEach(function (y) { [-0.24, B.D + 0.05].forEach(function (z) { var p = P(x, y, z); l = Math.min(l, p[0]); r = Math.max(r, p[0]); b = Math.min(b, p[1]); t = Math.max(t, p[1]); }); }); });
        var m = (t - b) * 0.035; t += m; b -= m * 1.3; l -= m * 0.7; r += m * 0.5; r = l + (r - l) / (1 - side); var asp = w / h, ww = r - l, hh = t - b;
        if (ww / hh < asp) { var e = hh * asp - ww; l -= e * 0.6; r += e * 0.4; } else { e = ww / asp - hh; t += e * 0.55; b -= e * 0.45; }
        return { cam: cam, eye: eye, l: l, r: r, t: t, b: b, f: dist * 0.93, P: P, y: function (x, y, z) { var p = P(x, y, z); return [(p[0] - l) / (r - l) * w, (t - p[1]) / (t - b) * h]; } };
    }
    function expose(B, F, w, h, i, N) {
        // חשיפה אחת: אור מכיוון אחד, והזזה זעירה של העדשה. הממוצע שלהן נותן צל רך, עומק וקצוות חלקים
        var u = halton(i + 1, 2), v = halton(i + 1, 3), k = halton(i + 1, 5), q = halton(i + 1, 7), n = 0.1, cam = F.cam, key = i % 3 === 0, s = B.sun, dir;
        if (key) { dir = new T.Vector3(0.62 + (u - 0.5) * 0.35, 0.72 + (v - 0.5) * 0.3, 0.78 + (k - 0.5) * 0.35); s.color.setRGB(1, 0.955, 0.88); s.intensity = 3.5; }
        else { var ph = u * Math.PI * 2, cy = Math.sqrt(1 - v * 0.96), sr = Math.sqrt(1 - cy * cy); dir = new T.Vector3(Math.cos(ph) * sr + 0.22, cy, Math.sin(ph) * sr + 0.3); s.color.setRGB(0.86, 0.94, 1); s.intensity = 2.3; }
        dir.normalize(); s.position.copy(s.target.position).addScaledVector(dir, 28);
        var ra = 0.035 * Math.sqrt(k), ph2 = q * Math.PI * 2, ax = Math.cos(ph2) * ra, ay = Math.sin(ph2) * ra; cam.position.copy(F.eye).add(new T.Vector3(ax, ay, 0).applyQuaternion(cam.quaternion)); cam.updateMatrixWorld(true);
        var jx = (halton(i + 1, 11) - 0.5) * (F.r - F.l) / w - ax / F.f, jy = (halton(i + 1, 13) - 0.5) * (F.t - F.b) / h - ay / F.f;
        cam.projectionMatrix.makePerspective((F.l + jx) * n, (F.r + jx) * n, (F.t + jy) * n, (F.b + jy) * n, n, 90, R.gl.coordinateSystem); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
        B.mir.rotation.set((u - 0.5) * 0.02, 0, (v - 0.5) * 0.02); var gl = R.gl; gl.setRenderTarget(R.one); gl.render(B.S, cam);
        R.mix.uniforms.a.value = R.a.texture; R.mix.uniforms.b.value = R.one.texture; R.mix.uniforms.k.value = 1 / (i + 1); R.qm.material = R.mix; gl.setRenderTarget(R.b); gl.render(R.qs, R.qc); var t = R.a; R.a = R.b; R.b = t;
    }
    function develop(cv, w, h) { var gl = R.gl; R.fin.uniforms.a.value = R.a.texture; R.fin.uniforms.e.value = 1.05; R.fin.uniforms.s.value.set(w, h); R.qm.material = R.fin; gl.setRenderTarget(null); gl.render(R.qs, R.qc); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } cv.getContext('2d').drawImage(R.c, 0, 0); }

    // cv = הקנבס, d = הקנטיליבר, o = { key, side, place(levels) }. מחזיר הבטחה: true כשהתמונה מוכנה
    async function show(cv, d, o) {
        var id = ++job; if (!supported()) return false;
        var cw = cv.clientWidth, ch = cv.clientHeight; if (!(cw > 60 && ch > 60)) return false;
        try { await load(); if (id !== job) return false; if (!R) R = setup(); } catch (e) { broken = true; try { console.warn('klil-rack3d', e); } catch (x) {} return false; }
        var dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(cw * dpr), h = Math.round(ch * dpr), key = [o.key, w, h].join('|'), hit = cache.filter(function (c) { return c.key === key; })[0];
        var B = null;
        try {
            if (hit) { cv.width = w; cv.height = h; cv.getContext('2d').drawImage(hit.im, 0, 0); if (o.place) o.place(hit.at); return true; }
            B = build(d); var F = frame(B, w, h, o.side || 0), at = d.levels.map(function (l, i) { var p = F.y(0.03, B.Y[i], B.D), q = F.y(0.03, B.Y[i] + l.h, B.D); return { x: p[0] / dpr, y: p[1] / dpr, top: q[1] / dpr }; });
            [R.one, R.a, R.b].forEach(function (t) { t.setSize(w, h); }); R.gl.setPixelRatio(1); R.gl.setSize(w, h, false);
            var N = o.passes || 120, i = 0, first = true, t0 = performance.now(), slow = false;
            while (i < N) {
                var a = performance.now(); for (var k = 0, m = first ? 6 : slow ? 1 : 3; k < m && i < N; k++) expose(B, F, w, h, i++, N);
                develop(cv, w, h); if (first) { if (o.place) o.place(at); first = false; }
                await new Promise(function (f) { window.requestAnimationFrame(f); }); if (id !== job) return false;
                slow = performance.now() - a > 60; if (performance.now() - t0 > (o.max || 9000) && i > 40) break;
            }
            var im = document.createElement('canvas'); im.width = w; im.height = h; im.getContext('2d').drawImage(cv, 0, 0); cache.push({ key: key, im: im, at: at }); if (cache.length > 12) cache.shift(); show.last = { ms: Math.round(performance.now() - t0), n: i };
            return true;
        } catch (e) { broken = true; try { console.warn('klil-rack3d', e); } catch (x) {} return false; }
        finally { if (B) B.free(); }
    }
    window.KlilRack = { show: show, supported: supported, stop: function () { job++; }, load: load, _last: function () { return show.last; } };
})(window, document);
