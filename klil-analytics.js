// =========================================================================
// klil-analytics.js — ניתוח מכירות (קליל גולן, שלב 5 ב-CRM)
//  * לשונית "📊 ניתוח מכירות" בממשק הניהול.
//  * בוחרים תקופה ורואים: פרופילים מהנמכר ביותר, צבעים, לקוחות, אורכים,
//    השוואה לתקופה הקודמת, וכמה זמן יספיק המלאי בקצב המכירה.
//  * הכול מחושב מההזמנות שכבר נטענו מהשרת (ordersRepository) ומהמלאי (KlilInventory).
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilAnalytics && window.KlilAnalytics.__init) return;

    var RAW_WORDS = ['גולמי', 'מילפיניש', 'מיל פיניש', 'mill', 'ללא צבע', 'בלי צבע', 'a00'];
    var DAY = 86400000;
    var st = { preset: 'month', from: '', to: '', metric: 'kg', section: 'profiles', q: '' };

    // ---------- עזרים ----------
    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
    function r1(v) { return Math.round(num(v) * 10) / 10; }
    function fmt(v, d) { return num(v).toLocaleString('he-IL', { maximumFractionDigits: d == null ? 1 : d }); }
    function fmtKg(kg) { return Math.abs(kg) >= 1000 ? fmt(kg / 1000, 2) + ' טון' : fmt(kg, 0) + ' ק״ג'; }
    function pct(a, b) { return b ? Math.round(a / b * 1000) / 10 : 0; }
    // צבע אחיד לניתוח: "שחור" = RAL 9005 ו"לבן" = RAL 9016, אלא אם נכתב קוד אחר.
    // גימור (מט / מבריק / טקסטורה) נספר בנפרד, כי זה צבע אחר אצל הצבעי.
    var NAMED_RAL = [[/(^|[\s(\-\/,])שחור($|[\s)\-\/,])/, '9005'], [/(^|[\s(\-\/,])לבן($|[\s)\-\/,])/, '9016']];
    function finishOf(t) {
        if (/(^|[\s(\-\/,])(מט|מאט|matt?e?)($|[\s)\-\/,])/i.test(t)) return 'מט';
        if (/(^|[\s(\-\/,])(מבריק|gloss)($|[\s)\-\/,])/i.test(t)) return 'מבריק';
        if (/טקסטור|מחוספס/.test(t)) return 'טקסטורה';
        return '';
    }
    function normColor(c) {
        var t = String(c == null ? '' : c).trim().replace(/\s+/g, ' ');
        if (!t) return 'ללא צבע';
        var low = t.toLowerCase();
        if (RAW_WORDS.some(function (w) { return low.indexOf(w) !== -1; })) return 'גולמי (מילפיניש)';
        var code = (t.match(/(?:^|\D)(\d{4})(?:\D|$)/) || [])[1] || '';
        if (!code && !/שבור/.test(t)) {
            for (var i = 0; i < NAMED_RAL.length; i++) if (NAMED_RAL[i][0].test(t)) { code = NAMED_RAL[i][1]; break; }
        }
        // 30.12 (יורם): אותו נוסח כמו ברשימת הצבעים, מספר ואז שם, בלי RAL. מחושב בכל פתיחה, לא נשמר
        var KC = window.KlilColors;
        if (code) { var f = finishOf(t), nm = KC && KC.label ? KC.label(code) : code; return nm + (f ? ' ' + f : ''); }
        return KC && KC.label ? KC.label(t) : t.replace(/^ral\s*/i, '');
    }
    // תקופת המעקב הראשונה שנקבעה: חצי שנה מיום ראשון 13.12.2026
    var TRACK_FROM = '2026-12-13', TRACK_TO = '2027-06-12';
    function isoDay(d) {
        var z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
        return z.toISOString().slice(0, 10);
    }
    function parseDate(v) {
        if (!v) return null;
        if (v instanceof Date) return v;
        var s = String(v).trim();
        var t = Date.parse(s);
        if (!isNaN(t) && /^\d{4}-/.test(s)) return new Date(t);
        var m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})(?:[,\s]+(\d{1,2}):(\d{2}))?/);
        if (m) {
            var y = num(m[3]); if (y < 100) y += 2000;
            return new Date(y, num(m[2]) - 1, num(m[1]), num(m[4]), num(m[5]));
        }
        return isNaN(t) ? null : new Date(t);
    }
    function getOrders() {
        try { return (typeof ordersRepository !== 'undefined' && Array.isArray(ordersRepository)) ? ordersRepository : []; } catch (e) { return []; }
    }

    // ---------- הזמנות מהשרת לתקופה (בלי מגבלת 2000 ההזמנות שנטענות למכשיר) ----------
    var srv = { key: '', from: null, to: null, orders: null, loading: '', failed: '' };
    function adminToken() {
        var k = 'klil_auth_admin_token_v1';
        try { var v = window.sessionStorage.getItem(k); if (v) return v; } catch (e) {}
        try { var w = window.localStorage.getItem(k); if (w) return w; } catch (e) {}
        return '';
    }
    function mapSrvOrder(r) {
        try { if (window.KlilSync && typeof window.KlilSync._rowToOrder === 'function') return window.KlilSync._rowToOrder(r, null); } catch (e) {}
        return { orderNumber: r.order_number, customerUsername: r.customer_username, businessName: r.business_name,
            defaultColor: r.default_color || 'לבן', items: Array.isArray(r.items) ? r.items : [], createdAt: r.created_at, status: r.status };
    }
    function loadServer(from, to) {
        var key = from.getTime() + '_' + to.getTime();
        if (srv.key === key && srv.orders) return;
        if (srv.loading === key || srv.failed === key) return;
        var c = window.supabaseClient, tok = adminToken();
        if (!c || typeof c.rpc !== 'function' || !tok) return;
        srv.loading = key;
        c.rpc('klil_sales_orders', { p_token: tok, p_from: from.toISOString(), p_to: to.toISOString() }).then(function (res) {
            if (srv.loading !== key) return;
            srv.loading = '';
            var d = res && res.data;
            if (res.error || !d || !d.ok) { srv.failed = key; return; }
            srv.key = key; srv.from = from; srv.to = to;
            srv.orders = (d.rows || []).map(mapSrvOrder);
            render();
        }, function () { if (srv.loading === key) { srv.loading = ''; srv.failed = key; } });
    }
    function ordersFor(from, to) {
        if (srv.orders && srv.from <= from && srv.to >= to) return srv.orders;
        return getOrders();
    }
    function sourceNote() {
        if (srv.orders) return 'הנתונים נספרו בשרת מכל ההזמנות בתקופה.';
        if (srv.loading) return 'טוען את כל ההזמנות מהשרת...';
        return 'מוצגות ההזמנות שנטענו למכשיר (עד 2000 האחרונות).';
    }
    function profileMap() {
        var m = {};
        document.querySelectorAll('.item-row').forEach(function (r) {
            var d = r.dataset || {};
            if (d.id) m[String(d.id)] = { id: String(d.id), desc: d.desc || '', sku: d.cat || '', weight6: parseFloat(d.weight) || 0 };
        });
        return m;
    }

    // ---------- תקופה ----------
    function range() {
        var now = new Date();
        var end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        var start;
        switch (st.preset) {
            case 'week': start = new Date(end.getTime() - 7 * DAY); break;
            case 'month': start = new Date(now.getFullYear(), now.getMonth(), 1); break;
            case '30': start = new Date(end.getTime() - 30 * DAY); break;
            case '90': start = new Date(end.getTime() - 90 * DAY); break;
            case 'year': start = new Date(now.getFullYear(), 0, 1); break;
            case 'all': start = new Date(2000, 0, 1); break;
            case 'track':
                start = new Date(TRACK_FROM + 'T00:00:00');
                var tEnd = new Date(new Date(TRACK_TO + 'T00:00:00').getTime() + DAY);
                if (tEnd < end) end = tEnd;
                if (end <= start) end = new Date(start.getTime() + DAY);
                break;
            case 'custom':
                start = st.from ? new Date(st.from + 'T00:00:00') : new Date(2000, 0, 1);
                end = st.to ? new Date(new Date(st.to + 'T00:00:00').getTime() + DAY) : end;
                break;
            default: start = new Date(now.getFullYear(), now.getMonth(), 1);
        }
        if (st.preset === 'all') {
            var first = null;
            getOrders().forEach(function (o) { var d = parseDate(o.createdAt); if (d && (!first || d < first)) first = d; });
            if (first) start = new Date(first.getFullYear(), first.getMonth(), first.getDate());
        }
        var len = Math.max(DAY, end - start);
        return { start: start, end: end, days: Math.max(1, Math.round(len / DAY)), prevStart: new Date(start.getTime() - len), prevEnd: start };
    }

    // ---------- חישוב ----------
    function lineOf(o, it, pm) {
        var pid = String(it.itemId != null ? it.itemId : (it.profileId != null ? it.profileId : ''));
        var p = pm[pid];
        var qty = num(it.qty), len = num(it.length) || 6;
        var kg = num(it.weight);
        if (!kg && p && p.weight6) kg = p.weight6 * len / 6 * qty;
        return {
            pid: pid, desc: it.desc || (p && p.desc) || ('#' + (window.klilProfileNo ? window.klilProfileNo(pid) : pid)), sku: it.cat || (p && p.sku) || '',
            qty: qty, len: len, meters: qty * len, kg: kg,
            color: normColor(it.color || o.defaultColor),
            cust: o.businessName || o.customerUsername || 'לא ידוע', custUser: o.customerUsername || ''
        };
    }
    function collect(from, to) {
        var pm = profileMap();
        var res = { orders: [], lines: [] };
        ordersFor(from, to).forEach(function (o) {
            if (!o || !Array.isArray(o.items) || !o.items.length) return;
            var d = parseDate(o.createdAt);
            if (!d || d < from || d >= to) return;
            res.orders.push({ o: o, d: d });
            o.items.forEach(function (it) { var l = lineOf(o, it, pm); l.date = d; l.order = o.orderNumber; res.lines.push(l); });
        });
        return res;
    }
    function groupBy(lines, keyFn, labelFn) {
        var g = {};
        lines.forEach(function (l) {
            var k = keyFn(l);
            var x = g[k] || (g[k] = { key: k, label: labelFn ? labelFn(l) : k, kg: 0, meters: 0, qty: 0, orders: {}, custs: {}, sub: {} });
            x.kg += l.kg; x.meters += l.meters; x.qty += l.qty;
            x.orders[l.order] = 1; x.custs[l.cust] = 1;
            x.last = !x.last || l.date > x.last ? l.date : x.last;
            x.lines = (x.lines || 0) + 1;
            x._l = x._l || []; x._l.push(l);
        });
        return Object.keys(g).map(function (k) {
            var x = g[k];
            x.nOrders = Object.keys(x.orders).length;
            x.nCusts = Object.keys(x.custs).length;
            return x;
        });
    }
    function val(x) { return st.metric === 'kg' ? x.kg : x.meters; }
    function topSub(x, keyFn, n) {
        var s = {};
        (x._l || []).forEach(function (l) { var k = keyFn(l); s[k] = (s[k] || 0) + (st.metric === 'kg' ? l.kg : l.meters); });
        return Object.keys(s).sort(function (a, b) { return s[b] - s[a]; }).slice(0, n || 3).map(function (k) { return { k: k, v: s[k] }; });
    }
    function stockAvail() {
        // יתרה זמינה (גולמי + צבוע) לכל פרופיל, בק״ג לפי אורך
        var out = {};
        try {
            if (!window.KlilInventory || typeof window.KlilInventory.summary !== 'function') return null;
            var per = window.KlilInventory.summary().per || {};
            var pm = profileMap();
            Object.keys(per).forEach(function (pid) {
                var w6 = (pm[pid] && pm[pid].weight6) || 0, kg = 0, bars = 0;
                Object.keys(per[pid]).forEach(function (L) {
                    var s = per[pid][L];
                    var painted = Object.keys(s.painted || {}).reduce(function (t, c) { return t + num(s.painted[c]); }, 0);
                    var b = num(s.raw) + painted;
                    bars += b; kg += b * w6 * num(L) / 6;
                });
                out[pid] = { kg: kg, bars: bars };
            });
            return out;
        } catch (e) { return null; }
    }

    // ---------- תצוגה ----------
    function injectCss() {
        if (document.getElementById('klilAnaCss')) return;
        var s = document.createElement('style');
        s.id = 'klilAnaCss';
        s.textContent = [
            '#mgrTabAnalytics{direction:rtl;flex:1 1 0%;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px;box-sizing:border-box;}',
            '#mgrTabAnalytics .a-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px;}',
            '#mgrTabAnalytics .a-btn{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:7px 11px;font-size:0.86rem;cursor:pointer;color:#0f172a;}',
            '#mgrTabAnalytics .a-btn.on{background:#002060;color:#fff;border-color:#002060;font-weight:bold;}',
            '#mgrTabAnalytics .a-btn.dark{background:#0f766e;color:#fff;border-color:#0f766e;}',
            '#mgrTabAnalytics input[type=date],#mgrTabAnalytics input[type=text]{padding:6px 8px;border:1px solid #94a3b8;border-radius:7px;font-size:0.88rem;}',
            '#mgrTabAnalytics .a-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:10px 0 14px;}',
            '#mgrTabAnalytics .a-kpi{background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;}',
            '#mgrTabAnalytics .a-kpi b{display:block;font-size:1.3rem;color:#002060;}',
            '#mgrTabAnalytics .a-kpi span{font-size:0.8rem;color:#475569;}',
            '#mgrTabAnalytics .a-kpi i{font-style:normal;font-size:0.78rem;margin-right:4px;}',
            '#mgrTabAnalytics .up{color:#15803d;font-weight:bold;}#mgrTabAnalytics .down{color:#dc2626;font-weight:bold;}#mgrTabAnalytics .flat{color:#64748b;}',
            '#mgrTabAnalytics .a-card{background:#fff;border:1px solid #cbd5e1;border-radius:10px;margin-bottom:12px;overflow:hidden;}',
            '#mgrTabAnalytics .a-card h3{margin:0;padding:10px 12px;background:#f1f5f9;font-size:1rem;color:#002060;border-bottom:1px solid #e2e8f0;}',
            '#mgrTabAnalytics .a-card .a-note{font-size:0.8rem;color:#475569;padding:6px 12px 0;}',
            '#mgrTabAnalytics table{width:100%;border-collapse:collapse;font-size:0.86rem;}',
            '#mgrTabAnalytics th{background:#002060;color:#fff;padding:7px 6px;text-align:right;white-space:nowrap;}',
            '#mgrTabAnalytics td{padding:6px;border-bottom:1px solid #eef2f7;vertical-align:middle;}',
            '#mgrTabAnalytics .hb{position:relative;height:16px;background:#eef2ff;border-radius:8px;min-width:90px;}',
            '#mgrTabAnalytics .hb>div{position:absolute;inset:0 0 0 auto;background:#3b5bdb;border-radius:8px;}',
            '#mgrTabAnalytics .hb.c>div{background:#7c3aed;}#mgrTabAnalytics .hb.u>div{background:#0f766e;}',
            '#mgrTabAnalytics .chip{display:inline-block;background:#f5f3ff;border:1px solid #ddd6fe;border-radius:12px;padding:1px 7px;margin:1px;font-size:0.76rem;white-space:nowrap;}',
            '#mgrTabAnalytics .warn{background:#fef2f2;}#mgrTabAnalytics .badge{border-radius:10px;padding:1px 8px;font-size:0.78rem;white-space:nowrap;}',
            '#mgrTabAnalytics .b-red{background:#dc2626;color:#fff;}#mgrTabAnalytics .b-amb{background:#f59e0b;color:#fff;}#mgrTabAnalytics .b-ok{background:#dcfce7;color:#166534;}',
            '#mgrTabAnalytics .empty{padding:18px;text-align:center;color:#64748b;}',
            '#mgrTabAnalytics .tbl-wrap{overflow-x:auto;}'
        ].join('\n');
        document.head.appendChild(s);
    }
    function ensureUi() {
        var bar = document.querySelector('#profileManagerOverlay .mgr-tabs');
        var body = document.querySelector('#profileManagerOverlay .mgr-modal-body');
        if (!bar || !body) return false;
        injectCss();
        if (!document.getElementById('mgrTabAnalyticsBtn')) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.id = 'mgrTabAnalyticsBtn';
            btn.className = 'mgr-tab-btn';
            btn.textContent = '📊 ניתוח מכירות';
            btn.onclick = function () { window.switchMgrTab('analytics'); };
            var after = document.getElementById('mgrTabInventoryBtn') || document.getElementById('mgrTabOrdersBtn');
            if (after && after.parentNode === bar) bar.insertBefore(btn, after.nextSibling);
            else bar.appendChild(btn);
        }
        if (!document.getElementById('mgrTabAnalytics')) {
            var div = document.createElement('div');
            div.id = 'mgrTabAnalytics';
            div.style.display = 'none';
            body.appendChild(div);
        }
        return true;
    }
    function showTab() {
        if (!ensureUi()) return;
        var body = document.querySelector('#profileManagerOverlay .mgr-modal-body');
        Array.prototype.forEach.call(body.children, function (ch) { if (ch.id !== 'mgrTabAnalytics') ch.style.display = 'none'; });
        document.querySelectorAll('#profileManagerOverlay .mgr-tab-btn').forEach(function (b) { b.classList.remove('active'); });
        document.querySelectorAll('.active-header-tab').forEach(function (b) { b.classList.remove('active-header-tab'); });
        document.body.classList.remove('admin-chat-tab-open');
        document.getElementById('mgrTabAnalyticsBtn').classList.add('active');
        document.getElementById('mgrTabAnalytics').style.display = 'block';
        render();
        // המלאי נחוץ לחישוב "כמה זמן יספיק": מרעננים ברקע אם עוד לא נטען
        try {
            var inv = window.KlilInventory;
            if (inv && inv._state && !inv._state.loaded && typeof inv.refresh === 'function') inv.refresh(false).then(render);
        } catch (e) {}
    }
    function wrapSwitch() {
        var orig = window.switchMgrTab;
        if (typeof orig !== 'function' || orig.__klilAna) return;
        var wrapped = function (tab) {
            if (tab === 'analytics') { showTab(); return; }
            var el = document.getElementById('mgrTabAnalytics');
            if (el) el.style.display = 'none';
            var b = document.getElementById('mgrTabAnalyticsBtn');
            if (b) b.classList.remove('active');
            var res = orig.apply(this, arguments);
            ensureUi();
            return res;
        };
        wrapped.__klilAna = true;
        window.switchMgrTab = wrapped;
    }

    function trend(cur, prev) {
        if (!prev && !cur) return '<span class="flat">–</span>';
        if (!prev) return '<span class="up">חדש</span>';
        var p = Math.round((cur - prev) / prev * 100);
        if (Math.abs(p) < 5) return '<span class="flat">≈ ' + (p > 0 ? '+' : '') + p + '%</span>';
        return p > 0 ? '<span class="up">▲ ' + p + '%</span>' : '<span class="down">▼ ' + Math.abs(p) + '%</span>';
    }
    function hbar(v, max, cls) {
        var w = max > 0 ? Math.max(2, Math.round(v / max * 100)) : 0;
        return '<div class="hb ' + (cls || '') + '"><div style="width:' + w + '%"></div></div>';
    }
    function mLabel() { return st.metric === 'kg' ? 'משקל' : 'מטרים'; }
    function vText(v) { return st.metric === 'kg' ? fmtKg(v) : fmt(v, 0) + ' מ׳'; }
    function dShort(d) { try { return d.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: '2-digit' }); } catch (e) { return ''; } }

    function render() {
        var root = document.getElementById('mgrTabAnalytics');
        if (!root) return;
        var R = range();
        loadServer(R.prevStart, R.end);
        var cur = collect(R.start, R.end), prev = collect(R.prevStart, R.prevEnd);
        var totKg = cur.lines.reduce(function (t, l) { return t + l.kg; }, 0);
        var totM = cur.lines.reduce(function (t, l) { return t + l.meters; }, 0);
        var pKg = prev.lines.reduce(function (t, l) { return t + l.kg; }, 0);
        var custs = {}; cur.lines.forEach(function (l) { custs[l.cust] = 1; });
        var pCusts = {}; prev.lines.forEach(function (l) { pCusts[l.cust] = 1; });
        var tot = st.metric === 'kg' ? totKg : totM;

        var presets = [['week', 'שבוע'], ['month', 'החודש'], ['30', '30 יום'], ['90', '3 חודשים'], ['year', 'השנה'], ['all', 'הכול'], ['track', 'תקופת מעקב 13.12.26–12.6.27'], ['custom', 'טווח...']];
        var h = '<div class="a-bar">' + presets.map(function (p) {
            return '<button type="button" class="a-btn' + (st.preset === p[0] ? ' on' : '') + '" onclick="KlilAnalytics.set(\'preset\',\'' + p[0] + '\')">' + p[1] + '</button>';
        }).join('');
        if (st.preset === 'custom') {
            h += '<label style="font-size:0.85rem;">מ- <input type="date" value="' + esc(st.from) + '" onchange="KlilAnalytics.set(\'from\', this.value)"></label>' +
                '<label style="font-size:0.85rem;">עד <input type="date" value="' + esc(st.to) + '" onchange="KlilAnalytics.set(\'to\', this.value)"></label>';
        }
        h += '</div>';
        h += '<div class="a-bar"><span style="font-size:0.85rem;color:#475569;">' + dShort(R.start) + ' – ' + dShort(new Date(R.end - DAY)) + ' · ' + R.days + ' ימים · מדד:</span>' +
            '<button type="button" class="a-btn' + (st.metric === 'kg' ? ' on' : '') + '" onclick="KlilAnalytics.set(\'metric\',\'kg\')">משקל</button>' +
            '<button type="button" class="a-btn' + (st.metric === 'm' ? ' on' : '') + '" onclick="KlilAnalytics.set(\'metric\',\'m\')">מטרים</button>' +
            '<button type="button" class="a-btn dark" onclick="KlilAnalytics.exportCsv()">⬇️ ייצוא לאקסל</button></div>';

        h += '<div class="a-kpis">' +
            '<div class="a-kpi"><b>' + fmtKg(totKg) + '</b><span>נמכר בתקופה</span> <i>' + trend(totKg, pKg) + '</i></div>' +
            '<div class="a-kpi"><b>' + fmt(totM, 0) + '</b><span>מטרים</span></div>' +
            '<div class="a-kpi"><b>' + cur.orders.length + '</b><span>הזמנות</span> <i>' + trend(cur.orders.length, prev.orders.length) + '</i></div>' +
            '<div class="a-kpi"><b>' + Object.keys(custs).length + '</b><span>לקוחות שהזמינו</span> <i>' + trend(Object.keys(custs).length, Object.keys(pCusts).length) + '</i></div>' +
            '<div class="a-kpi"><b>' + (cur.orders.length ? fmtKg(totKg / cur.orders.length) : '–') + '</b><span>ממוצע להזמנה</span></div>' +
            '</div>';
        h += '<div class="a-note" style="font-size:0.78rem;color:#64748b;margin:-6px 0 10px;">▲▼ השוואה לתקופה הקודמת באותו אורך. ' + esc(sourceNote()) + '</div>';

        var secs = [['profiles', '🏆 פרופילים'], ['colors', '🎨 צבעים'], ['customers', '👥 לקוחות'], ['lengths', '📏 אורכים'], ['stock', '📦 המלצות מלאי'], ['times', '⏱ זמני אספקה']];
        h += '<div class="a-bar">' + secs.map(function (s) {
            return '<button type="button" class="a-btn' + (st.section === s[0] ? ' on' : '') + '" onclick="KlilAnalytics.set(\'section\',\'' + s[0] + '\')">' + s[1] + '</button>';
        }).join('') + '</div>';

        if (st.section === 'times') h += secTimes(R);
        else if (!cur.lines.length && st.section !== 'stock') {
            h += '<div class="a-card"><div class="empty">אין הזמנות בתקופה הזאת. נסה "הכול" או טווח אחר.</div></div>';
        } else if (st.section === 'profiles') h += secProfiles(cur, prev, tot);
        else if (st.section === 'colors') h += secColors(cur, prev, tot);
        else if (st.section === 'customers') h += secCustomers(cur, prev, tot);
        else if (st.section === 'lengths') h += secLengths(cur, tot);
        else h += secStock(R);
        root.innerHTML = h;
    }

    function prevMap(prev, keyFn) {
        var m = {};
        groupBy(prev.lines, keyFn).forEach(function (x) { m[x.key] = val(x); });
        return m;
    }
    function secProfiles(cur, prev, tot) {
        var rows = groupBy(cur.lines, function (l) { return l.pid; }, function (l) { return l.desc; }).sort(function (a, b) { return val(b) - val(a); });
        var pm = prevMap(prev, function (l) { return l.pid; });
        var max = rows.length ? val(rows[0]) : 0;
        var h = '<div class="a-card"><h3>🏆 הפרופילים הנמכרים, מהגדול לקטן (' + rows.length + ')</h3><div class="tbl-wrap"><table><thead><tr>' +
            '<th>#</th><th>פרופיל</th><th>' + mLabel() + '</th><th style="width:28%;"></th><th>חלק</th><th>מוטות</th><th>הזמנות</th><th>לקוחות</th><th>צבעים מובילים</th><th>מגמה</th></tr></thead><tbody>';
        rows.forEach(function (x, i) {
            var cols = topSub(x, function (l) { return l.color; }, 3).map(function (c) { return '<span class="chip">' + esc(c.k) + '</span>'; }).join('');
            h += '<tr><td>' + (i + 1) + '</td><td><b>' + esc(x.label) + '</b><div style="font-size:0.74rem;color:#64748b;">#' + esc(window.klilProfileNo ? window.klilProfileNo(x.key) : x.key) + '</div></td>' +
                '<td style="white-space:nowrap;"><b>' + vText(val(x)) + '</b></td><td>' + hbar(val(x), max) + '</td>' +
                '<td>' + pct(val(x), tot) + '%</td><td>' + fmt(x.qty, 0) + '</td><td>' + x.nOrders + '</td><td>' + x.nCusts + '</td><td>' + cols + '</td><td>' + trend(val(x), pm[x.key] || 0) + '</td></tr>';
        });
        return h + '</tbody></table></div></div>';
    }
    function secColors(cur, prev, tot) {
        var rows = groupBy(cur.lines, function (l) { return l.color; }).sort(function (a, b) { return val(b) - val(a); });
        var pm = prevMap(prev, function (l) { return l.color; });
        var max = rows.length ? val(rows[0]) : 0;
        var h = '<div class="a-card"><h3>🎨 איזה צבע צובעים הכי הרבה</h3><div class="a-note">לפי שורות ההזמנה (הצבע של כל שורה, או צבע ברירת המחדל של ההזמנה). מזה רואים איזה צבעים כדאי להחזיק צבועים במלאי.</div><div class="tbl-wrap"><table><thead><tr>' +
            '<th>#</th><th>צבע</th><th>' + mLabel() + '</th><th style="width:28%;"></th><th>חלק</th><th>הזמנות</th><th>לקוחות</th><th>הפרופילים המובילים בצבע</th><th>מגמה</th></tr></thead><tbody>';
        rows.forEach(function (x, i) {
            var tops = topSub(x, function (l) { return l.desc; }, 3).map(function (c) { return '<span class="chip">' + esc(c.k) + ' · ' + vText(c.v) + '</span>'; }).join('');
            h += '<tr><td>' + (i + 1) + '</td><td><b>' + esc(x.key) + '</b></td><td style="white-space:nowrap;"><b>' + vText(val(x)) + '</b></td><td>' + hbar(val(x), max, 'c') + '</td>' +
                '<td>' + pct(val(x), tot) + '%</td><td>' + x.nOrders + '</td><td>' + x.nCusts + '</td><td>' + tops + '</td><td>' + trend(val(x), pm[x.key] || 0) + '</td></tr>';
        });
        return h + '</tbody></table></div></div>';
    }
    function secCustomers(cur, prev, tot) {
        var rows = groupBy(cur.lines, function (l) { return l.cust; }).sort(function (a, b) { return val(b) - val(a); });
        var pm = prevMap(prev, function (l) { return l.cust; });
        var max = rows.length ? val(rows[0]) : 0;
        var h = '<div class="a-card"><h3>👥 לקוחות לפי היקף קנייה</h3><div class="tbl-wrap"><table><thead><tr>' +
            '<th>#</th><th>לקוח</th><th>' + mLabel() + '</th><th style="width:24%;"></th><th>חלק</th><th>הזמנות</th><th>הזמנה אחרונה</th><th>מה הוא קונה</th><th>צבע עיקרי</th><th>מגמה</th></tr></thead><tbody>';
        rows.forEach(function (x, i) {
            var tops = topSub(x, function (l) { return l.desc; }, 3).map(function (c) { return '<span class="chip">' + esc(c.k) + '</span>'; }).join('');
            var col = topSub(x, function (l) { return l.color; }, 1)[0];
            h += '<tr><td>' + (i + 1) + '</td><td><b>' + esc(x.key) + '</b></td><td style="white-space:nowrap;"><b>' + vText(val(x)) + '</b></td><td>' + hbar(val(x), max, 'u') + '</td>' +
                '<td>' + pct(val(x), tot) + '%</td><td>' + x.nOrders + '</td><td>' + dShort(x.last) + '</td><td>' + tops + '</td><td>' + (col ? esc(col.k) : '') + '</td><td>' + trend(val(x), pm[x.key] || 0) + '</td></tr>';
        });
        h += '</tbody></table></div></div>';
        // לקוחות שהפסיקו להזמין: הזמינו בתקופה הקודמת ולא בנוכחית
        var gone = Object.keys(pm).filter(function (k) { return !rows.some(function (r) { return r.key === k; }); });
        if (gone.length) {
            h += '<div class="a-card"><h3>📞 לקוחות שהזמינו בתקופה הקודמת ולא הזמינו עכשיו</h3><div class="a-note">כדאי להרים טלפון לפני שהם עוברים למתחרה.</div><div class="tbl-wrap"><table><thead><tr><th>לקוח</th><th>קנה בתקופה הקודמת</th></tr></thead><tbody>' +
                gone.sort(function (a, b) { return pm[b] - pm[a]; }).map(function (k) { return '<tr class="warn"><td><b>' + esc(k) + '</b></td><td>' + vText(pm[k]) + '</td></tr>'; }).join('') +
                '</tbody></table></div></div>';
        }
        return h;
    }
    function secLengths(cur, tot) {
        var rows = groupBy(cur.lines, function (l) { return String(r1(l.len)); }).sort(function (a, b) { return val(b) - val(a); });
        var max = rows.length ? val(rows[0]) : 0;
        var h = '<div class="a-card"><h3>📏 מכירות לפי אורך</h3><div class="tbl-wrap"><table><thead><tr><th>אורך</th><th>' + mLabel() + '</th><th style="width:35%;"></th><th>חלק</th><th>יחידות</th><th>פרופילים מובילים</th></tr></thead><tbody>';
        rows.forEach(function (x) {
            var tops = topSub(x, function (l) { return l.desc; }, 4).map(function (c) { return '<span class="chip">' + esc(c.k) + '</span>'; }).join('');
            h += '<tr><td><b>' + fmt(num(x.key), 2) + ' מ׳</b></td><td style="white-space:nowrap;"><b>' + vText(val(x)) + '</b></td><td>' + hbar(val(x), max) + '</td><td>' + pct(val(x), tot) + '%</td><td>' + fmt(x.qty, 0) + '</td><td>' + tops + '</td></tr>';
        });
        return h + '</tbody></table></div></div>';
    }
    function secStock(R) {
        var stock = stockAvail();
        var h = '<div class="a-card"><h3>📦 לכמה זמן יספיק המלאי בקצב המכירה</h3>' +
            '<div class="a-note">קצב המכירה מחושב לפי התקופה שבחרת (' + R.days + ' ימים). אדום = פחות מחודש, כתום = פחות מחודשיים. פרופילים שלא נמכרו בתקופה לא מופיעים.</div>';
        if (!stock) return h + '<div class="empty">נתוני המלאי עוד לא נטענו. פתח פעם אחת את לשונית "📦 מלאי" וחזור לכאן.</div></div>';
        var cur = collect(R.start, R.end);
        var rows = groupBy(cur.lines, function (l) { return l.pid; }, function (l) { return l.desc; }).map(function (x) {
            var s = stock[x.key] || { kg: 0, bars: 0 };
            var perDay = x.kg / R.days;
            var days = perDay > 0 ? s.kg / perDay : Infinity;
            return { x: x, s: s, perDay: perDay, days: days, need60: Math.max(0, perDay * 60 - s.kg) };
        }).sort(function (a, b) { return a.days - b.days; });
        if (!rows.length) return h + '<div class="empty">אין מכירות בתקופה הזאת, אז אין קצב לחשב לפיו.</div></div>';
        h += '<div class="tbl-wrap"><table><thead><tr><th>פרופיל</th><th>נמכר בתקופה</th><th>קצב לחודש</th><th>במלאי (זמין)</th><th>יספיק ל-</th><th>להשלמה ל-60 יום</th></tr></thead><tbody>';
        rows.forEach(function (r) {
            var b = r.days < 30 ? '<span class="badge b-red">' + Math.max(0, Math.round(r.days)) + ' ימים</span>'
                : r.days < 60 ? '<span class="badge b-amb">' + Math.round(r.days) + ' ימים</span>'
                : '<span class="badge b-ok">' + (isFinite(r.days) ? (r.days > 730 ? 'מעל שנתיים' : Math.round(r.days) + ' ימים') : '–') + '</span>';
            h += '<tr class="' + (r.days < 30 ? 'warn' : '') + '"><td><b>' + esc(r.x.label) + '</b> <span style="color:#64748b;font-size:0.76rem;">#' + esc(window.klilProfileNo ? window.klilProfileNo(r.x.key) : r.x.key) + '</span></td>' +
                '<td>' + fmtKg(r.x.kg) + '</td><td>' + fmtKg(r.perDay * 30) + '</td><td>' + fmtKg(r.s.kg) + ' <span style="color:#64748b;font-size:0.76rem;">(' + fmt(r.s.bars, 0) + ' מוטות)</span></td>' +
                '<td>' + b + '</td><td>' + (r.need60 > 0 ? '<b>' + fmtKg(r.need60) + '</b>' : '–') + '</td></tr>';
        });
        return h + '</tbody></table></div></div>';
    }

    // ---------- זמני אספקה ----------
    var STAGES = ['לא טופל', 'בטיפול', 'נשלח לצבע', 'מוכן לאספקה', 'סופק'];
    function stageOf(s) {
        try { if (typeof normalizeStatusToFiveStages === 'function') return normalizeStatusToFiveStages(s); } catch (e) {}
        return String(s || '');
    }
    function timeline(o) {
        // הפעם הראשונה שההזמנה הגיעה לכל שלב
        var t = {};
        var created = parseDate(o.createdAt);
        if (created) t['לא טופל'] = created;
        (Array.isArray(o.statusHistory) ? o.statusHistory : []).forEach(function (h) {
            var st_ = stageOf(h && h.s), d = parseDate(h && h.at);
            if (!d || !st_) return;
            if (!t[st_] || d < t[st_]) t[st_] = d;
        });
        if (!t['סופק'] && stageOf(o.status) === 'סופק' && o.deliveredDateIso) {
            var dd = parseDate(o.deliveredDateIso);
            if (dd) t['סופק'] = dd;
        }
        return t;
    }
    function daysBetween(a, b) { return (a && b) ? Math.max(0, (b - a) / DAY) : null; }
    function avg(arr) { return arr.length ? arr.reduce(function (x, y) { return x + y; }, 0) / arr.length : null; }
    function median(arr) {
        if (!arr.length) return null;
        var a = arr.slice().sort(function (x, y) { return x - y; }), m = Math.floor(a.length / 2);
        return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
    }
    function dTxt(d) {
        if (d == null) return '–';
        if (d < 1) { var h = Math.round(d * 24); return h <= 0 ? 'פחות משעה' : h + ' שעות'; }
        return fmt(d, 1) + ' ימים';
    }
    function nextAfter(t, stage) {
        var i = STAGES.indexOf(stage), best = null;
        for (var j = i + 1; j < STAGES.length; j++) if (t[STAGES[j]] && (!best || t[STAGES[j]] < best)) best = t[STAGES[j]];
        return best;
    }
    function secTimes(R) {
        var now = new Date();
        var inPeriod = [], open = [];
        getOrders().forEach(function (o) {
            if (!o || !o.orderNumber) return;
            var c = parseDate(o.createdAt);
            if (!c) return;
            var t = timeline(o), cur = stageOf(o.status);
            var row = { o: o, c: c, t: t, cur: cur,
                toStart: daysBetween(c, nextAfter(t, 'לא טופל')),
                atPainter: t['נשלח לצבע'] ? daysBetween(t['נשלח לצבע'], nextAfter(t, 'נשלח לצבע')) : null,
                total: daysBetween(c, t['סופק']) };
            if (cur !== 'סופק') {
                var since = null;
                STAGES.forEach(function (s_) { if (t[s_] && (!since || t[s_] > since) && STAGES.indexOf(s_) <= STAGES.indexOf(cur)) since = t[s_]; });
                row.age = daysBetween(c, now);
                row.inStage = daysBetween(since || c, now);
                open.push(row);
            }
            if (c >= R.start && c < R.end) inPeriod.push(row);
        });
        var tot = inPeriod.filter(function (r) { return r.total != null; }).map(function (r) { return r.total; });
        var start = inPeriod.filter(function (r) { return r.toStart != null; }).map(function (r) { return r.toStart; });
        var paint = inPeriod.filter(function (r) { return r.atPainter != null; }).map(function (r) { return r.atPainter; });
        var h = '<div class="a-kpis">' +
            '<div class="a-kpi"><b>' + dTxt(avg(tot)) + '</b><span>ממוצע מהזמנה עד אספקה (' + tot.length + ' הזמנות שסופקו)</span></div>' +
            '<div class="a-kpi"><b>' + dTxt(median(tot)) + '</b><span>חציון מהזמנה עד אספקה</span></div>' +
            '<div class="a-kpi"><b>' + dTxt(avg(start)) + '</b><span>ממוצע עד שמתחילים לטפל</span></div>' +
            '<div class="a-kpi"><b>' + dTxt(avg(paint)) + '</b><span>ממוצע במצבעה (' + paint.length + ')</span></div>' +
            '<div class="a-kpi' + (open.length ? '' : '') + '"><b>' + open.length + '</b><span>הזמנות פתוחות עכשיו</span></div>' +
            '</div>' +
            '<div class="a-note" style="font-size:0.78rem;color:#64748b;margin:-6px 0 10px;">הזמנים נמדדים מרגע שינוי הסטטוס בממשק. המדידה התחילה ב-11.12.26, אז בהזמנות ישנות יותר חלק מהזמנים חסרים.</div>';

        open.sort(function (a, b) { return b.age - a.age; });
        h += '<div class="a-card"><h3>🕒 הזמנות פתוחות, מהוותיקה לחדשה</h3><div class="a-note">אדום = פתוחה יותר מ-7 ימים, כתום = יותר מ-3 ימים.</div>';
        if (!open.length) h += '<div class="empty">אין הזמנות פתוחות. 👏</div>';
        else {
            h += '<div class="tbl-wrap"><table><thead><tr><th>הזמנה</th><th>לקוח</th><th>נפתחה</th><th>פתוחה כבר</th><th>שלב נוכחי</th><th>בשלב הזה כבר</th></tr></thead><tbody>';
            open.forEach(function (r) {
                var b = r.age > 7 ? 'b-red' : r.age > 3 ? 'b-amb' : 'b-ok';
                h += '<tr class="' + (r.age > 7 ? 'warn' : '') + '"><td><b>' + esc(r.o.orderNumber) + '</b></td><td>' + esc(r.o.businessName || r.o.customerUsername || '') + '</td>' +
                    '<td>' + dShort(r.c) + '</td><td><span class="badge ' + b + '">' + dTxt(r.age) + '</span></td><td>' + esc(r.cur) + '</td><td>' + dTxt(r.inStage) + '</td></tr>';
            });
            h += '</tbody></table></div>';
        }
        h += '</div>';

        var done = inPeriod.filter(function (r) { return r.total != null; }).sort(function (a, b) { return b.total - a.total; });
        h += '<div class="a-card"><h3>✅ הזמנות שסופקו בתקופה, מהאיטית למהירה</h3>';
        if (!done.length) h += '<div class="empty">אין עדיין הזמנות שסופקו בתקופה הזאת.</div>';
        else {
            h += '<div class="tbl-wrap"><table><thead><tr><th>הזמנה</th><th>לקוח</th><th>נפתחה</th><th>עד שהתחילו לטפל</th><th>במצבעה</th><th>סה״כ עד אספקה</th></tr></thead><tbody>';
            done.forEach(function (r) {
                h += '<tr><td><b>' + esc(r.o.orderNumber) + '</b></td><td>' + esc(r.o.businessName || '') + '</td><td>' + dShort(r.c) + '</td>' +
                    '<td>' + dTxt(r.toStart) + '</td><td>' + dTxt(r.atPainter) + '</td><td><b>' + dTxt(r.total) + '</b></td></tr>';
            });
            h += '</tbody></table></div>';
        }
        return h + '</div>';
    }

    // ---------- ייצוא ----------
    function exportCsv() {
        var R = range();
        var cur = collect(R.start, R.end);
        var head = ['תאריך', 'הזמנה', 'לקוח', 'מספר פרופיל', 'פרופיל', 'מק״ט', 'צבע', 'אורך (מ׳)', 'יחידות', 'מטרים', 'ק״ג'];
        var rows = cur.lines.map(function (l) {
            return [isoDay(l.date), l.order, l.cust, (window.klilProfileNo ? window.klilProfileNo(l.pid) : l.pid), l.desc, l.sku, l.color, l.len, l.qty, r1(l.meters), r1(l.kg)];
        });
        var csv = '﻿' + [head].concat(rows).map(function (r) {
            return r.map(function (c) { var s = String(c == null ? '' : c); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',');
        }).join('\n');
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        a.download = 'ניתוח-מכירות-' + isoDay(R.start) + '-עד-' + isoDay(new Date(R.end - DAY)) + '.csv';
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }

    // ---------- חשיפה (גם לסוכן ה-AI) ----------
    function report(opts) {
        // דוח טקסטואלי לשימוש חיצוני: KlilAnalytics.report({from:'2026-12-01', to:'2026-12-31'})
        var o = opts || {};
        var from = o.from ? new Date(o.from + 'T00:00:00') : new Date(2000, 0, 1);
        var to = o.to ? new Date(new Date(o.to + 'T00:00:00').getTime() + DAY) : new Date(Date.now() + DAY);
        var cur = collect(from, to);
        var save = st.metric; st.metric = 'kg';
        var g = function (fn) { return groupBy(cur.lines, fn).sort(function (a, b) { return b.kg - a.kg; }).map(function (x) { return { name: x.key, label: x.label, kg: r1(x.kg), meters: r1(x.meters), units: x.qty, orders: x.nOrders }; }); };
        var out = { orders: cur.orders.length, kg: r1(cur.lines.reduce(function (t, l) { return t + l.kg; }, 0)),
            profiles: g(function (l) { return l.pid; }), colors: g(function (l) { return l.color; }), customers: g(function (l) { return l.cust; }) };
        st.metric = save;
        return out;
    }
    window.KlilAnalytics = {
        __init: true,
        set: function (k, v) { st[k] = v; render(); },
        render: render,
        exportCsv: exportCsv,
        report: report,
        _state: st
    };

    function boot() { wrapSwitch(); ensureUi(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
    window.addEventListener('load', function () { wrapSwitch(); ensureUi(); });
})(window, document);
