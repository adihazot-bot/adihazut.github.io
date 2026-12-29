// =========================================================================
// klil-inventory.js — מודול מלאי (קליל גולן, שלב 2 ב-CRM)
//  * לשונית "📦 מלאי" בממשק הניהול.
//  * כל שינוי במלאי = תנועה שנשמרת בשרת (טבלת stock_movements) ולא נמחקת.
//    טעות מתקנים ב"ביטול" שרושם תנועה הפוכה.
//  * מצבי מלאי: גולמי (raw), במצבעה (painter, לפי צבע), צבוע במחסן (painted, לפי צבע).
//  * יחידת ספירה: מוטות, כל אורך נספר בנפרד (6 מ', 7 מ' וכו'). משקל מוט = משקל 6 מ' × אורך / 6.
//  * האורכים שמוכרים לכל פרופיל נקבעים בכרטיס הפרופיל (KlilColors.lengthsFor).
//  * דורש את supabase-inventory.sql בשרת וכניסת מנהל (טוקן מ-klil-auth.js).
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilInventory && window.KlilInventory.__init) return;

    var TOKEN_ADMIN = 'klil_auth_admin_token_v1';
    var CACHE_KEY = 'klil_inventory_cache_v2';
    var STATE_LABEL = { raw: 'גולמי', painter: 'במצבעה', painted: 'צבוע' };
    var TYPE_LABEL = {
        receipt: '📥 קבלת סחורה', to_painter: '🎨 נשלח לצבע', from_painter: '✅ חזר מצבע',
        issue: '📤 ניפוק', adjust: '🔢 ספירה / תיקון', cancel: '↩️ ביטול'
    };
    var RAW_COLOR_WORDS = ['גולמי', 'מילפיניש', 'מיל פיניש', 'mill', 'ללא צבע', 'בלי צבע', 'a00'];

    var st = {
        movements: [],
        settings: {},
        lengths: {},
        loaded: false,
        loading: false,
        error: '',
        filter: { q: '', all: false, onlyLow: false },
        mins: {}, minsOk: false, minEdits: {}, minBusy: false, minEdit: false, div: '',
        shelf: {}, open: {}, ret: null, mark: '', // מדפים לפי שורה, שורות שנפתחו, ולאן חוזרים מ"מלאי לפי מיקום"
        view: 'stock' // stock | log
    };

    // ---------- עזרים ----------
    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function toast(msg, type) { try { if (typeof showToast === 'function') showToast(msg, type || 'info'); } catch (e) {} }
    function token() {
        try { var v = window.sessionStorage.getItem(TOKEN_ADMIN); if (v) return v; } catch (e) {}
        try { var w = window.localStorage.getItem(TOKEN_ADMIN); if (w) return w; } catch (e) {}
        return '';
    }
    function client() { return window.supabaseClient || null; }
    function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
    function r2(v) { return Math.round(num(v) * 100) / 100; }
    function fmt(v) {
        var n = r2(v);
        return n.toLocaleString('he-IL', { maximumFractionDigits: 2 });
    }
    function normColor(c) { return String(c == null ? '' : c).trim().replace(/\s+/g, ' '); }
    function isRawColor(c) {
        var t = normColor(c).toLowerCase();
        if (!t) return false;
        return RAW_COLOR_WORDS.some(function (w) { return t.indexOf(w) !== -1; });
    }
    function lenOf(v) { var n = r2(v); return n > 0 ? n : 6; }
    function fmtLen(l) { return fmt(lenOf(l)) + ' מ׳'; }
    function bucketKey(pid, len, state, color) { return String(pid) + '|' + lenOf(len) + '|' + state + '|' + (state === 'raw' ? '' : normColor(color)); }
    // אורכים של פרופיל: מה שהוגדר + כל אורך שיש/היה לו מלאי
    // 28.12 (יורם: "מלאי לפי מיקום לוקח לו זמן להיפתח"): האורכים של כל הפרופילים נאספים במעבר אחד על היתרות,
    // במקום לעבור על כל היתרות פעם לכל פרופיל
    function lengthsFromBal(bal) {
        var m = {};
        if (bal) Object.keys(bal).forEach(function (k) {
            if (!r2(bal[k])) return;
            var parts = k.split('|');
            (m[parts[0]] || (m[parts[0]] = {}))[lenOf(parts[1])] = 1;
        });
        return m;
    }
    function profileLengthsFast(pid, balLens) {
        var set = {};
        (st.lengths[pid] || [6]).forEach(function (l) { set[lenOf(l)] = 1; });
        var b = balLens[String(pid)];
        if (b) Object.keys(b).forEach(function (L) { set[L] = 1; });
        return Object.keys(set).map(Number).sort(function (a, b) { return a - b; });
    }
    function profileLengths(pid, bal) {
        var set = {};
        (st.lengths[pid] || [6]).forEach(function (l) { set[lenOf(l)] = 1; });
        if (bal) Object.keys(bal).forEach(function (k) {
            var parts = k.split('|');
            if (parts[0] === String(pid) && r2(bal[k])) set[lenOf(parts[1])] = 1;
        });
        return Object.keys(set).map(Number).sort(function (a, b) { return a - b; });
    }

    // ---------- פרופילים מהקטלוג ----------
    function getProfiles() {
        var rows = document.querySelectorAll('.item-row');
        var out = [];
        for (var i = 0; i < rows.length; i++) {
            var d = rows[i].dataset || {};
            if (!d.id) continue;
            var sku = '';
            try { sku = typeof window.getProfileBarcodeCode === 'function' ? window.getProfileBarcodeCode(d.id, d.cat || '') : (d.cat || ''); } catch (e) { sku = d.cat || ''; }
            out.push({ id: String(d.id), desc: d.desc || '', sku: sku, weight6: parseFloat(d.weight) || 0 });
        }
        return out;
    }
    function profileMap() {
        var m = {};
        getProfiles().forEach(function (p) { m[p.id] = p; });
        return m;
    }
    function findProfile(input) {
        var t = String(input || '').trim();
        if (!t) return null;
        var list = getProfiles();
        var idPart = t.split(' - ')[0].replace(/^#/, '').trim();
        for (var i = 0; i < list.length; i++) if (list[i].id === idPart) return list[i];
        var low = t.toLowerCase();
        for (var j = 0; j < list.length; j++) {
            if (String(list[j].sku).toLowerCase() === low) return list[j];
        }
        return null;
    }
    function getOrders() {
        try { return (typeof ordersRepository !== 'undefined' && Array.isArray(ordersRepository)) ? ordersRepository : []; } catch (e) { return []; }
    }

    // ---------- חישוב יתרות ----------
    function balances() {
        var b = {};
        st.movements.forEach(function (m) {
            var q = num(m.qty);
            var L = lenOf(m.lengthM);
            if (m.fromState) { var k1 = bucketKey(m.profileId, L, m.fromState, m.fromColor); b[k1] = (b[k1] || 0) - q; }
            if (m.toState) { var k2 = bucketKey(m.profileId, L, m.toState, m.toColor); b[k2] = (b[k2] || 0) + q; }
        });
        return b;
    }
    function bucketQty(bal, pid, len, state, color) { return r2(bal[bucketKey(pid, len, state, color)] || 0); }
    function summary() {
        var bal = balances();
        var per = {};
        Object.keys(bal).forEach(function (k) {
            var parts = k.split('|');
            var pid = parts[0], len = lenOf(parts[1]), state = parts[2], color = parts.slice(3).join('|');
            var q = r2(bal[k]);
            if (!q) return;
            var pp = per[pid] || (per[pid] = {});
            var p = pp[len] || (pp[len] = { raw: 0, painter: {}, painted: {} });
            if (state === 'raw') p.raw = r2(p.raw + q);
            else p[state][color] = r2((p[state][color] || 0) + q);
        });
        return { bal: bal, per: per };
    }
    function sumObj(o) { return r2(Object.keys(o || {}).reduce(function (s, k) { return s + num(o[k]); }, 0)); }
    function knownColors() {
        var set = {};
        st.movements.forEach(function (m) {
            if (m.fromColor) set[normColor(m.fromColor)] = 1;
            if (m.toColor) set[normColor(m.toColor)] = 1;
        });
        getOrders().forEach(function (o) {
            (o.items || []).forEach(function (it) { var c = normColor(it.color); if (c && !isRawColor(c)) set[c] = 1; });
        });
        ['לבן', 'שחור', 'RAL 9006', 'RAL 7016', 'אפור'].forEach(function (c) { set[c] = 1; });
        return Object.keys(set).filter(Boolean).sort();
    }
    function issuedOrderRefs() {
        var s = {};
        st.movements.forEach(function (m) { if (m.mtype === 'issue' && m.ref && !m.canceledBy) s[m.ref] = 1; });
        return s;
    }

    // ---------- שרת ----------
    async function rpc(name, args) {
        var c = client();
        if (!c || typeof c.rpc !== 'function') return { ok: false, reason: 'no-client' };
        try {
            var res = await c.rpc(name, args);
            if (res.error) {
                var msg = String(res.error.message || res.error.code || res.error);
                if (/could not find the function|pgrst202/i.test(msg)) return { ok: false, reason: 'no-sql' };
                return { ok: false, reason: msg };
            }
            return res.data || { ok: false, reason: 'empty' };
        } catch (e) {
            return { ok: false, reason: String(e && e.message || e) };
        }
    }
    function reasonText(r) {
        if (!r) return 'שגיאה לא ידועה';
        if (r === 'auth') return 'החיבור כמנהל פג. צא והיכנס שוב לממשק הניהול.';
        if (r === 'no-client') return 'אין חיבור לשרת. בדוק את האינטרנט ונסה שוב.';
        if (r === 'no-sql') return 'מודול המלאי עוד לא הותקן בשרת (supabase-inventory.sql + supabase-inventory-lengths.sql).';
        if (r === 'already_issued') return 'ההזמנה הזאת כבר נופקה מהמלאי. כדי לנפק שוב, בטל קודם את הניפוק ביומן התנועות.';
        if (r === 'already_canceled') return 'התנועה הזאת כבר בוטלה.';
        return r;
    }
    function saveCache() {
        try { window.localStorage.setItem(CACHE_KEY, JSON.stringify({ movements: st.movements, settings: st.settings, lengths: st.lengths })); } catch (e) {}
    }
    function loadCache() {
        try {
            var raw = window.localStorage.getItem(CACHE_KEY);
            if (!raw) return;
            var c = JSON.parse(raw);
            if (c && Array.isArray(c.movements)) { st.movements = c.movements; st.settings = c.settings || {}; st.lengths = c.lengths || {}; }
        } catch (e) {}
    }
    async function refresh(showErr) {
        if (st.loading) return;
        if (!token()) { st.error = reasonText('auth'); render(); return; }
        st.loading = true;
        renderStatus();
        var r = await rpc('klil_stock_list', { p_token: token(), p_after_id: 0 });
        st.loading = false;
        if (r && r.ok) {
            st.movements = Array.isArray(r.movements) ? r.movements : [];
            st.settings = r.settings || {};
            st.lengths = r.lengths || {};
            st.loaded = true;
            st.error = '';
            saveCache();
            await Promise.all([loadMins(), loadShelves()]);
        } else {
            st.error = reasonText(r && r.reason);
            if (showErr) toast('⚠️ ' + st.error, 'error');
        }
        render();
    }
    async function addMovements(list) {
        var r = await rpc('klil_stock_add', { p_token: token(), p: list });
        if (r && r.ok) {
            (r.movements || []).forEach(function (m) { st.movements.push(m); });
            saveCache();
            render();
            return true;
        }
        toast('⚠️ ' + reasonText(r && r.reason), 'error');
        return false;
    }
    async function cancelMovement(id) {
        var m = st.movements.find(function (x) { return Number(x.id) === Number(id); });
        if (!m) return;
        // ניפוק של הזמנה מבוטל כולו (כל השורות), כדי שאפשר יהיה לנפק אותה מחדש
        var group = [m];
        if (m.mtype === 'issue' && m.ref) {
            group = st.movements.filter(function (x) { return x.mtype === 'issue' && x.ref === m.ref && !x.canceledBy; });
        }
        var what = group.length > 1
            ? 'ביטול הניפוק של הזמנה ' + m.ref + ' (' + group.length + ' שורות).'
            : 'ביטול תנועה #' + id + ' (' + (TYPE_LABEL[m.mtype] || m.mtype) + ', ' + fmt(m.qty) + ' מוטות ' + fmtLen(m.lengthM) + ' של ' + (m.profileDesc || m.profileId) + ').';
        var note = window.prompt(what + '\nתירשם תנועה הפוכה והתנועה המקורית תסומן כמבוטלת.\n\nסיבת הביטול:', '');
        if (note === null) return;
        var done = 0, lastErr = '';
        for (var i = 0; i < group.length; i++) {
            var r = await rpc('klil_stock_cancel', { p_token: token(), p_id: Number(group[i].id), p_note: note || '' });
            if (r && r.ok) {
                if (r.movement) { st.movements.push(r.movement); group[i].canceledBy = r.movement.id; }
                done++;
            } else {
                lastErr = reasonText(r && r.reason);
            }
        }
        saveCache();
        render();
        if (done === group.length) toast('בוטל, והמלאי עודכן.', 'success');
        else toast('⚠️ בוטלו ' + done + ' מתוך ' + group.length + '. ' + lastErr, 'error');
    }
    // ---------- עיצוב ----------
    function injectCss() {
        if (document.getElementById('klilInvCss')) return;
        var s = document.createElement('style');
        s.id = 'klilInvCss';
        s.textContent = [
            '#mgrTabInventory{direction:rtl;flex:1 1 0%;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px;box-sizing:border-box;}',
            '#mgrTabInventory .inv-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:12px;}',
            '#mgrTabInventory .inv-kpi{background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;}',
            '#mgrTabInventory .inv-kpi b{display:block;font-size:1.35rem;color:#002060;}',
            '#mgrTabInventory .inv-kpi span{font-size:0.82rem;color:#475569;}',
            '#mgrTabInventory .inv-kpi.warn b{color:#dc2626;}',
            '#mgrTabInventory .inv-actions{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;}',
            '#mgrTabInventory .inv-btn{border:none;border-radius:8px;padding:9px 12px;font-weight:bold;font-size:0.88rem;cursor:pointer;color:#fff;background:#002060;}',
            '#mgrTabInventory .inv-btn.green{background:#15803d;}#mgrTabInventory .inv-btn.purple{background:#7c3aed;}',
            '#mgrTabInventory .inv-btn.teal{background:#0f766e;}#mgrTabInventory .inv-btn.orange{background:#c2410c;}',
            '#mgrTabInventory .inv-btn.gray{background:#e2e8f0;color:#0f172a;}',
            '#mgrTabInventory .inv-btn.active{outline:3px solid #f59e0b;}',
            '#mgrTabInventory .inv-filters{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:10px;}',
            '#mgrTabInventory .inv-filters input[type=text]{flex:1;min-width:200px;padding:9px 10px;border:1px solid #94a3b8;border-radius:8px;font-size:0.95rem;}',
            '#mgrTabInventory .inv-filters label{font-size:0.88rem;color:#334155;display:flex;align-items:center;gap:4px;cursor:pointer;}',
            '#mgrTabInventory .inv-status{font-size:0.85rem;margin-bottom:8px;color:#475569;}',
            '#mgrTabInventory .inv-status.err{color:#b91c1c;font-weight:bold;background:#fee2e2;border-radius:8px;padding:8px 10px;}',
            '#mgrTabInventory .inv-table-wrap{overflow-x:auto;background:#fff;border:1px solid #cbd5e1;border-radius:10px;}',
            '#mgrTabInventory table{width:100%;border-collapse:collapse;font-size:0.88rem;}',
            '#mgrTabInventory th{background:#002060;color:#fff;padding:8px 6px;text-align:right;white-space:nowrap;position:sticky;top:0;}',
            '#mgrTabInventory td{padding:7px 6px;border-bottom:1px solid #e2e8f0;vertical-align:top;}',
            '#mgrTabInventory tr.low td{background:#fef2f2;}',
            '#mgrTabInventory tr.canceled td{color:#94a3b8;text-decoration:line-through;}',
            '#mgrTabInventory .chip{display:inline-block;background:#eef2ff;border:1px solid #c7d2fe;border-radius:12px;padding:1px 8px;margin:1px;font-size:0.8rem;white-space:nowrap;}',
            '#mgrTabInventory .chip.p{background:#f5f3ff;border-color:#ddd6fe;}',
            '#mgrTabInventory .neg{color:#dc2626;font-weight:bold;}',
            '#mgrTabInventory .min-in{width:64px;padding:4px;border:1px solid #94a3b8;border-radius:6px;}',
            '#mgrTabInventory .badge-low{background:#dc2626;color:#fff;border-radius:10px;padding:1px 8px;font-size:0.78rem;white-space:nowrap;}',
            '#mgrTabInventory .len{display:inline-block;background:#fef3c7;border:1px solid #fcd34d;color:#78350f;border-radius:10px;padding:1px 8px;font-weight:bold;font-size:0.8rem;white-space:nowrap;}',
            '#mgrTabInventory .len-btn{border:1px solid #cbd5e1;background:#f8fafc;border-radius:6px;font-size:0.75rem;padding:2px 6px;cursor:pointer;margin-top:3px;}',
            '#mgrTabInventory tr.grp-first td{border-top:2px solid #cbd5e1;}',
            '#mgrTabInventory .badge-ok{background:#dcfce7;color:#166534;border-radius:10px;padding:1px 8px;font-size:0.78rem;}',
            '#klilInvDialog{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:100000;display:flex;align-items:center;justify-content:center;padding:10px;direction:rtl;}',
            '#klilInvDialog .dlg{background:#fff;border-radius:12px;max-width:760px;width:100%;max-height:92vh;display:flex;flex-direction:column;box-shadow:0 10px 40px rgba(0,0,0,.3);}',
            '#klilInvDialog .dlg-h{padding:12px 16px;background:#002060;color:#fff;border-radius:12px 12px 0 0;display:flex;justify-content:space-between;align-items:center;font-weight:bold;}',
            '#klilInvDialog .dlg-h button{background:none;border:none;color:#fff;font-size:1.2rem;cursor:pointer;}',
            '#klilInvDialog .dlg-b{padding:14px 16px;overflow-y:auto;}',
            '#klilInvDialog .dlg-f{padding:10px 16px;border-top:1px solid #e2e8f0;display:flex;gap:8px;justify-content:flex-start;flex-wrap:wrap;}',
            '#klilInvDialog .help{font-size:0.85rem;color:#475569;background:#f1f5f9;border-radius:8px;padding:8px 10px;margin-bottom:10px;}',
            '#klilInvDialog .ln{display:grid;grid-template-columns:2.2fr 0.9fr 0.9fr 1.3fr 1fr auto;gap:6px;align-items:end;margin-bottom:8px;padding-bottom:8px;border-bottom:1px dashed #e2e8f0;}',
            '#klilInvDialog .ln label{font-size:0.76rem;color:#475569;display:block;}',
            '#klilInvDialog input,#klilInvDialog select{width:100%;box-sizing:border-box;padding:7px 8px;border:1px solid #94a3b8;border-radius:7px;font-size:0.92rem;}',
            '#klilInvDialog .hint{font-size:0.75rem;color:#64748b;min-height:1em;}',
            '#klilInvDialog .row2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px;}',
            '#klilInvDialog .x{background:#fee2e2;color:#b91c1c;border:none;border-radius:7px;padding:7px 9px;cursor:pointer;}',
            '#klilInvDialog .b{border:none;border-radius:8px;padding:9px 14px;font-weight:bold;cursor:pointer;}',
            '#klilInvDialog .b.ok{background:#15803d;color:#fff;}#klilInvDialog .b.no{background:#e2e8f0;}#klilInvDialog .b.add{background:#eef2ff;color:#1e3a8a;}',
            '#mgrTabInventory.stk h3{margin:0 0 6px;color:#002060}#mgrTabInventory.stk .sum{color:#475569;font-size:0.88rem;margin:0 0 8px}#mgrTabInventory.stk .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px}',
            '#mgrTabInventory.stk .bar.find{position:sticky;top:0;z-index:6;background:var(--kn-bg,#f4f7fb);padding:6px 0;margin-bottom:4px}#mgrTabInventory.stk .bar.find input[type=text]{flex:0 1 340px;min-width:0;padding:6px 8px;font-size:0.9rem;font-family:inherit;box-sizing:border-box}',
            '#mgrTabInventory.stk button{border-radius:8px;padding:7px 12px;font-size:0.88rem;font-weight:400;cursor:pointer;font-family:inherit}#mgrTabInventory.stk button.primary,#mgrTabInventory.stk button.klil-sr-on{font-weight:bold}#mgrTabInventory.stk button.sm{padding:4px 9px;font-size:0.8rem}',
            '#mgrTabInventory.stk label.ck{display:inline-flex;align-items:center;gap:4px;cursor:pointer;font-size:0.88rem;color:#334155}',
            '#mgrTabInventory.stk .ist{overflow:visible;border:0;border-radius:0;background:none}#mgrTabInventory.stk .ist table{table-layout:fixed;max-width:none;font-size:0.86rem;line-height:1.3;background:#fff;color:#1f2d3d}',
            '#mgrTabInventory.stk .ist th{padding:6px;white-space:normal;vertical-align:bottom}#mgrTabInventory.stk .ist td{padding:3px 6px;border-bottom:1px solid #eef2f7;vertical-align:middle;overflow-wrap:anywhere;background:#fff}#mgrTabInventory.stk .ist tr.first td{border-top:1px solid #cbd5e1}',
            '#mgrTabInventory.stk .d{color:#64748b;font-size:0.8rem}#mgrTabInventory.stk a.pl{color:#174a8b;cursor:pointer;text-decoration:underline}#mgrTabInventory.stk .nb{white-space:nowrap}#mgrTabInventory.stk .ist tr.mark td{background:#dfe9f6}#mgrTabInventory.stk .mn{width:62px;box-sizing:border-box;padding:2px 6px;font-size:0.86rem;font-family:inherit}',
            '@media (max-width:1000px){#mgrTabInventory.stk .ist table{width:auto!important}#mgrTabInventory.stk .ist table,#mgrTabInventory.stk .ist tbody,#mgrTabInventory.stk .ist tr,#mgrTabInventory.stk .ist td{display:block}#mgrTabInventory.stk .ist thead,#mgrTabInventory.stk .ist colgroup{display:none}#mgrTabInventory.stk .ist tr{background:#fff;border:1px solid #cbd5e1;border-radius:10px;margin:0 0 6px;padding:5px 10px}#mgrTabInventory.stk .ist td,#mgrTabInventory.stk .ist tr.first td{border:0;padding:2px 0}#mgrTabInventory.stk .ist td[data-l]{display:inline-block;margin-inline-end:14px}#mgrTabInventory.stk .ist td[data-l]:not(:empty)::before{content:attr(data-l) ": ";color:#64748b;font-size:0.8rem}#mgrTabInventory.stk .ist td[data-l]:empty{display:none}}@media (max-width:760px){#mgrTabInventory.stk button{min-height:40px}}',
            '@media (max-width:640px){#klilInvDialog .ln{grid-template-columns:1fr 1fr;}#klilInvDialog .ln .pcol{grid-column:1 / -1;}}'
        ].join('\n');
        document.head.appendChild(s);
    }

    // ---------- הזרקת הלשונית לממשק הניהול ----------
    function ensureUi() {
        var bar = document.querySelector('#profileManagerOverlay .mgr-tabs');
        var body = document.querySelector('#profileManagerOverlay .mgr-modal-body');
        if (!bar || !body) return false;
        injectCss();
        if (!document.getElementById('mgrTabInventoryBtn')) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.id = 'mgrTabInventoryBtn';
            btn.className = 'mgr-tab-btn';
            btn.innerHTML = '📦 מלאי <span id="invLowTabBadge" style="display:none;background:#dc2626;color:#fff;padding:1px 8px;border-radius:12px;font-size:0.78rem;margin-right:4px;">0</span>';
            btn.onclick = function () { window.switchMgrTab('inventory'); };
            var after = document.getElementById('mgrTabOrdersBtn');
            if (after && after.parentNode === bar) bar.insertBefore(btn, after.nextSibling);
            else bar.appendChild(btn);
        }
        if (!document.getElementById('mgrTabInventory')) {
            var div = document.createElement('div');
            div.id = 'mgrTabInventory';
            div.style.display = 'none';
            body.appendChild(div);
        }
        return true;
    }

    function showInventoryTab() {
        if (!ensureUi()) return;
        var body = document.querySelector('#profileManagerOverlay .mgr-modal-body');
        Array.prototype.forEach.call(body.children, function (ch) { if (ch.id !== 'mgrTabInventory') ch.style.display = 'none'; });
        document.querySelectorAll('#profileManagerOverlay .mgr-tab-btn').forEach(function (b) { b.classList.remove('active'); });
        document.querySelectorAll('.active-header-tab').forEach(function (b) { b.classList.remove('active-header-tab'); });
        document.body.classList.remove('admin-chat-tab-open');
        document.getElementById('mgrTabInventoryBtn').classList.add('active');
        document.getElementById('mgrTabInventory').style.display = 'block';
        if (!st.loaded && !st.movements.length) loadCache();
        render();
        refresh(true);
        // שמור ובדרך באים מהרכש. הטעינה שלו מציירת את המסך הזה שוב כשהיא נגמרת
        var KP = window.KlilPurchase;
        try { if (KP && KP._agentLoad) KP._agentLoad().then(function () { if (!KP._state.availLoaded) return KP.loadAvail(); }).then(function () { if (st.view !== 'log') render(); }); } catch (e) {}
    }

    function wrapSwitch() {
        var orig = window.switchMgrTab;
        if (typeof orig !== 'function' || orig.__klilInv) return;
        var wrapped = function (tab) {
            if (tab === 'inventory') { showInventoryTab(); return; }
            var inv = document.getElementById('mgrTabInventory');
            if (inv) inv.style.display = 'none';
            var b = document.getElementById('mgrTabInventoryBtn');
            if (b) b.classList.remove('active');
            var res = orig.apply(this, arguments);
            ensureUi();
            return res;
        };
        wrapped.__klilInv = true;
        window.switchMgrTab = wrapped;
    }

    // ---------- תצוגה ----------
    function renderStatus() {
        var el = document.getElementById('invStatusLine');
        if (!el) return;
        if (st.error) { el.className = 'inv-status err'; el.textContent = '⚠️ ' + st.error; return; }
        el.className = 'inv-status';
        el.textContent = st.loading ? '⏳ טוען נתוני מלאי מהשרת...' : (st.loaded ? '✔️ מעודכן מהשרת · ' + st.movements.length + ' תנועות ביומן' : '');
    }

    // ---------- מצב מלאי ----------
    // 29.12 (יורם): שורה לכל צבע, כדי שהפנוי לא יהיה סכום של צבעים שונים. הכול לבן ובטקסט רגיל, שורות צמודות,
    // המק״ט והתיאור יחד, ואורך וצבע בלי עיגולים. מה שבדרך מופיע ליד הפנוי ולא נספר בו. טיוטה של הזמנת רכש לא נספרת
    function minKey(pid, len, color) { return String(pid) + '|' + lenOf(len) + '|' + normColor(color); }
    function catInfo() {
        var m = {}, rows = document.querySelectorAll('.item-row');
        for (var i = 0; i < rows.length; i++) { var d = rows[i].dataset || {}; if (d.id) m[d.id] = d; }
        return m;
    }
    function incoming() {
        var KP = window.KlilPurchase;
        try { return KP && typeof KP._incoming === 'function' ? KP._incoming() : []; } catch (e) { return []; }
    }
    function stockRows() {
        var sm = summary(), info = catInfo(), by = {}, out = [];
        getProfiles().forEach(function (p) { if (!by[p.id]) by[p.id] = { p: p, r: {} }; });
        function row(pid, len, color) {
            pid = String(pid); len = lenOf(len); color = normColor(color);
            var g = by[pid] || (by[pid] = { p: { id: pid, desc: 'פרופיל שלא נמצא בקטלוג', sku: '', weight6: 0 }, r: {} }), k = len + '|' + color;
            return g.r[k] || (g.r[k] = { pid: pid, len: len, color: color, on: 0, res: 0, paint: 0, way: 0, wayStock: 0 });
        }
        Object.keys(sm.per).forEach(function (pid) {
            Object.keys(sm.per[pid]).forEach(function (L) {
                var s = sm.per[pid][L];
                if (s.raw) row(pid, L, '').on += s.raw;
                Object.keys(s.painted).forEach(function (c) { if (s.painted[c]) row(pid, L, c).on += s.painted[c]; });
                Object.keys(s.painter).forEach(function (c) { if (s.painter[c]) row(pid, L, c).paint += s.painter[c]; });
            });
        });
        var KP = window.KlilPurchase;
        ((KP && KP._state && KP._state.avail) || []).forEach(function (a) {
            if (a.state !== 'painter' && num(a.reserved)) row(a.profile_id, a.length_m, a.state === 'raw' ? '' : a.color).res += num(a.reserved);
        });
        incoming().forEach(function (x) { var r = row(x.pid, x.len, x.color); r.way += x.qty; if (!x.order) r.wayStock += x.qty; });
        Object.keys(st.mins).forEach(function (k) { var a = k.split('|'); if (num(st.mins[k])) row(a[0], a[1], a.slice(2).join('|')); });
        Object.keys(by).forEach(function (pid) {
            var g = by[pid], d = info[pid] || {}, rows = Object.keys(g.r).map(function (k) { return g.r[k]; });
            g.div = d.division || 'pergola'; g.off = d.inactive === 'true' || d.inactive === '1';
            g.has = rows.length > 0;
            if (!rows.length) rows = [{ pid: pid, len: 6, color: '', on: 0, res: 0, paint: 0, way: 0, wayStock: 0 }];
            rows.forEach(function (r) {
                r.on = r2(r.on); r.free = r2(r.on - r.res); r.kg = r2(r.on * (g.p.weight6 || 0) * r.len / 6);
                r.min = num(st.mins[minKey(pid, r.len, r.color)]);
                r.miss = missing(r);
            });
            g.rows = rows.sort(function (a, b) { return a.len - b.len || (a.color ? 1 : 0) - (b.color ? 1 : 0) || nat(colorText(a.color), colorText(b.color)); });
            out.push(g);
        });
        return out;
    }
    // כמה להזמין: מינימום, פחות מה שפנוי, פחות מה שבדרך למלאי. מה שבדרך ללקוח מסוים לא נספר, כי הוא כבר שלו
    function missing(r) { return r.min > 0 ? Math.max(0, r2(r.min - r.free - r.wayStock)) : 0; }
    function nat(a, b) { return String(a).localeCompare(String(b), 'he', { numeric: true, sensitivity: 'base' }); }
    function n0(v) { return v ? '<bdi dir="ltr">' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '</bdi>' : '<span class="d">0</span>'; }
    // הצבע במילים קודם, וקוד הספק אחריו, קטן
    function colorCell(c) {
        if (!c) return 'גולמי';
        var name = ''; try { name = window.KlilColors.ofCode(c); } catch (e) {}
        return name ? esc(name) + ' <span class="d" dir="ltr">' + esc(c) + '</span>' : esc(c);
    }
    function rowText(g, r) { return (g.p.sku + ' ' + g.p.desc + ' ' + (r.color ? 'צבוע ' + colorText(r.color) : 'גולמי מיל פיניש מילפיניש ללא ציפוי')).toLowerCase(); }
    function divName(d) { if (d === 'pergola') return 'פרגולות'; if (d === 'windows') return 'סיסטמות'; try { return window.KlilDivisions.label(d) || d; } catch (e) { return d; } }

    // על אילו מדפים הסחורה עומדת (יורם 29.12: "כן"). לחיצה פותחת את המדף ב"מלאי לפי מיקום", ומשם "חזור" מחזיר לאותה שורה
    async function loadShelves() {
        var r = await rpc('klil_wh_get', { p_token: token() }); if (!r || !r.ok) return;
        var by = {}, m = {}; (r.places || []).forEach(function (p) { by[p.id] = p; });
        (r.placed || []).forEach(function (x) {
            if (!num(x.qty)) return;
            var path = [], p = by[x.placeId]; while (p && path.length < 9) { path.unshift(p.name); p = by[p.parentId]; }
            var k = minKey(x.profileId, x.lengthM, x.state === 'raw' ? '' : x.color), a = m[k] || (m[k] = []), old = a.filter(function (o) { return o.id === x.placeId; })[0];
            if (old) old.q += num(x.qty); else a.push({ id: x.placeId, t: path.length > 1 ? path.slice(1).join('-') : path[0] || '', w: path.join(', '), q: num(x.qty) });
        });
        Object.keys(m).forEach(function (k) { m[k].sort(function (a, b) { return nat(a.w, b.w); }); });
        st.shelf = m; st.shelfOk = true;
    }
    function shelfCell(r, k) {
        if (!st.shelfOk) return '';
        var a = st.shelf[k] || [], left = r2(r.on - a.reduce(function (t, o) { return t + o.q; }, 0)); if (!a.length) return r.on > 0 ? '<span class="d">בלי מדף</span>' : '';
        var all = st.open[k], show = all || a.length < 4 ? a : a.slice(0, 2), one = a.length === 1;
        return show.map(function (o) { return '<a role="button" tabindex="0" class="pl nb" title="' + esc(o.w) + ', ' + fmt(o.q) + ' מוטות" onclick="KlilInventory._shelf(' + Number(o.id) + ',\'' + jsq(k) + '\')"><bdi dir="ltr">' + esc(o.t) + '</bdi></a>' + (all && !one ? ' <span class="d">' + fmt(o.q) + '</span>' : ''); }).join(', ') +
            (show.length < a.length ? ' <a role="button" tabindex="0" class="pl nb" onclick="KlilInventory._open(\'' + jsq(k) + '\')">ועוד ' + (a.length - show.length) + '</a>' : '') +
            (left > 0 ? ' <span class="d">(' + fmt(left) + ' בלי מדף)</span>' : '');
    }
    function jsq(s) { return esc(String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")); }
    function toShelf(id, k) {
        var root = document.getElementById('mgrTabInventory'), a = k.split('|'), c = a.slice(2).join('|'), W = window.KlilWarehouse;
        if (!W || typeof W.openAt !== 'function') return;
        var r = { q: st.filter.q, all: st.filter.all, onlyLow: st.filter.onlyLow, div: st.div, drawn: st.__drawn, top: root ? root.scrollTop : 0, key: k };
        W.openAt(id, { profileId: a[0], state: c ? 'painted' : 'raw', color: c, back: { label: 'חזור למצב מלאי', restore: function () { back(r); } } });
    }
    function back(r) {
        st.filter.q = r.q; st.filter.all = r.all; st.filter.onlyLow = r.onlyLow; st.div = r.div; st.__drawn = r.drawn; st.mark = r.key; render();
        var root = document.getElementById('mgrTabInventory'); if (root) root.scrollTop = r.top;
    }

    var COLS = [['פרופיל', 262], ['אורך', 54], ['צבע', 205], ['במחסן', 62], ['שמור', 56], ['פנוי', 62], ['במצבעה', 68], ['בדרך', 60], ['מדף', 150], ['ק״ג', 66]];
    var MIN_COLS = [['מינימום', 76], ['חסר להזמנה', 82]];
    // במחשב נייד עמודות המספרים נשארות ברוחב שלהן, והפרופיל, הצבע והמדף מתחלקים במה שנשאר (232 = התפריט, 40 = שוליים ופס גלילה)
    function colW(c, C) {
        var W = { 'פרופיל': 1, 'צבע': 1, 'מדף': 1 }, fix = 0, flex = 0; if (!W[c[0]]) return c[1] + 'px';
        C.forEach(function (x) { if (W[x[0]]) flex += x[1]; else fix += x[1]; });
        return 'min(' + c[1] + 'px,calc((100vw - ' + (232 + 40 + fix) + 'px) * ' + (c[1] / flex).toFixed(3) + '))';
    }
    // המינימום מופיע רק אחרי שקבעו אחד לפחות, או בזמן שקובעים. בלי זה הטבלה נשארת נקייה
    function minCols() { return st.minsOk && (st.minEdit || Object.keys(st.mins).some(function (k) { return num(st.mins[k]) > 0; })); }
    function cols() { return minCols() ? COLS.concat(MIN_COLS) : COLS; }
    function groupHtml(g) {
        var h = '';
        g.shown.forEach(function (r, i) {
            var k = minKey(r.pid, r.len, r.color), link = function (v, t) { return v ? '<a role="button" tabindex="0" class="pl" title="' + t + '" onclick="KlilPurchase.profileStatus(\'' + esc(r.pid) + '\')">' + n0(v) + '</a>' : n0(0); };
            h += '<tr class="' + (i ? '' : 'first') + (k === st.mark ? ' mark' : '') + '"><td>' + (i ? '<span class="d">' + esc(g.p.sku || g.p.desc) + ' ' + (g.p.sku ? esc(g.p.desc) : '') + '</span>' : '<b>' + esc(g.p.sku || g.p.desc) + '</b> ' + (g.p.sku ? esc(g.p.desc) : '') + (g.off ? ' <span class="d">לא פעיל</span>' : '')) + '</td>' +
                '<td data-l="אורך">' + fmtLen(r.len) + '</td><td data-l="צבע">' + colorCell(r.color) + '</td>' +
                '<td data-l="במחסן">' + n0(r.on) + '</td><td data-l="שמור">' + link(r.res, 'לאיזו הזמנה זה שמור') + '</td><td data-l="פנוי">' + n0(r.free) + '</td>' +
                '<td data-l="במצבעה">' + n0(r.paint) + '</td><td data-l="בדרך">' + link(r.way, 'באיזו הזמנת רכש ומתי זה מגיע') + '</td>' +
                '<td data-l="מדף">' + shelfCell(r, k) + '</td><td data-l="ק״ג">' + (g.p.weight6 ? n0(Math.round(r.kg)) : '<span class="d">אין משקל</span>') + '</td>' +
                (minCols() ? '<td data-l="מינימום">' + (!st.minEdit ? (r.min ? n0(r.min) : '') : '<input type="text" inputmode="numeric" class="mn" data-k="' + esc(k) + '" aria-label="מינימום" value="' + esc(k in st.minEdits ? st.minEdits[k] : r.min || '') + '" oninput="KlilInventory._min(this)">') + '</td>' +
                    '<td data-l="חסר להזמנה" data-miss="' + esc(k) + '">' + (r.min ? n0(r.miss) : '') + '</td>' : '') + '</tr>';
        });
        return h;
    }
    function stockHtml() {
        var f = st.filter, all = stockRows(), q = f.q.toLowerCase().trim(), words = q.split(/\s+/).filter(Boolean), t = { on: 0, res: 0, free: 0, paint: 0, way: 0, kg: 0 }, divs = {};
        all = all.filter(function (g) { return f.all || g.has; });
        all.forEach(function (g) { divs[g.div] = 1; });
        // פרגולות וסיסטמות לא מתערבבות: רשימה אחת בכל פעם, כמו ב"מלאי לפי מיקום"
        var dk = Object.keys(divs).sort(function (a, b) { return (a === 'pergola' ? 0 : 1) - (b === 'pergola' ? 0 : 1) || nat(a, b); });
        if (dk.indexOf(st.div) < 0) st.div = dk[0] || '';
        var mine = all.filter(function (g) { return g.div === st.div; });
        mine.forEach(function (g) { g.rows.forEach(function (r) { t.on += r.on; t.res += r.res; t.free += r.free; t.paint += r.paint; t.way += r.way; t.kg += r.kg; }); });
        // חיפוש לפי צבע מחזיר רק את השורות בצבע הזה
        var shown = mine.filter(function (g) {
            g.shown = g.rows.filter(function (r) { if (f.onlyLow && !r.miss) return false; if (!q) return true; var x = rowText(g, r); return x.indexOf(q) >= 0 || words.every(function (w) { return x.indexOf(w) >= 0; }); });
            return g.shown.length;
        }).sort(function (a, b) { return (a.p.sku ? 0 : 1) - (b.p.sku ? 0 : 1) || nat(a.p.sku || a.p.desc, b.p.sku || b.p.desc); });
        var h = '<h3>מצב מלאי</h3>';
        if (dk.length > 1) h += '<div class="bar">' + dk.map(function (d) { return '<button type="button" class="' + (st.div === d ? 'primary' : '') + '" onclick="KlilInventory._div(\'' + esc(d) + '\')">' + esc(divName(d)) + '</button>'; }).join('') + '</div>';
        h += '<div class="sum">' + fmt(t.on) + ' מוטות במחסן, מהם ' + fmt(t.res) + ' שמורים להזמנות ו-' + fmt(t.free) + ' פנויים. במצבעה ' + fmt(t.paint) + ', בדרך ' + fmt(t.way) + '. ' + fmt(Math.round(t.kg / 100) / 10) + ' טון במחסן.</div>';
        if (st.error) h += '<div class="sum">' + esc(st.error) + '</div>'; else if (st.loading && !st.loaded && !st.movements.length) h += '<div class="sum">טוען…</div>';
        h += '<div class="bar find klil-stk-own"><input type="text" id="invSearch" placeholder="מק״ט, תיאור או צבע" value="' + esc(f.q) + '" oninput="KlilInventory.setFilter(\'q\',this.value)">' +
            (f.q ? '<button type="button" class="sm" onclick="KlilInventory.setFilter(\'q\',\'\')">נקה</button>' : '') +
            '<label class="ck"><input type="checkbox"' + (f.all ? ' checked' : '') + ' onchange="KlilInventory.setFilter(\'all\',this.checked)">גם פרופילים בלי מלאי</label>' +
            (minCols() ? '<label class="ck"><input type="checkbox"' + (f.onlyLow ? ' checked' : '') + ' onchange="KlilInventory.setFilter(\'onlyLow\',this.checked)">רק מה שחסר</label>' : '') +
            (!st.minsOk ? '' : st.minEdit ? '<button type="button" id="invMinSave" onclick="KlilInventory._minSave()">שמור מינימום</button><button type="button" onclick="KlilInventory._minEdit(false)">סגור בלי לשמור</button>' : '<button type="button" id="invMinEdit" onclick="KlilInventory._minEdit(true)">קבע מינימום</button>') +
            '<button type="button" onclick="KlilInventory.refresh(true)">רענן</button></div>';
        st.__list = { shown: shown, rowHtml: groupHtml, drawn: 0, cols: cols().length };
        if (!shown.length) return h + '<div class="sum">' + (st.movements.length ? 'לא נמצאו פרופילים.' : 'עוד אין תנועות מלאי.') + '</div>';
        var C = cols(), n = Math.min(shown.length, Math.max(INV_CHUNK, st.__drawn || 0));
        h += '<div class="inv-table-wrap ist"><table class="t" style="width:min(100%,' + C.reduce(function (a, c) { return a + c[1]; }, 0) + 'px)"><colgroup>' + C.map(function (c) { return '<col style="width:' + colW(c, C) + '">'; }).join('') + '</colgroup><thead><tr>' + C.map(function (c) { return '<th>' + c[0] + '</th>'; }).join('') + '</tr></thead><tbody>';
        for (var i = 0; i < n; i++) h += groupHtml(shown[i]);
        st.__list.drawn = n;
        return h + '</tbody></table></div>';
    }
    // מינימום: מקלידים בכמה שורות ושומרים פעם אחת. הכפתור כחול רק כשיש שינוי
    function minPaint() {
        var b = document.getElementById('invMinSave'); if (!b) return;
        var on = !st.minBusy && Object.keys(st.minEdits).length > 0;
        b.disabled = !on; b.classList.toggle('klil-sr-on', on); b.classList.toggle('klil-sr-off', !on);
        b.title = on ? 'יש שינוי שלא נשמר' : 'אין שינוי לשמור';
    }
    function minEdit(on) { st.minEdit = on; st.minEdits = {}; if (!minCols()) st.filter.onlyLow = false; render(); }
    function minInput(el) {
        var v = el.value.replace(/[^0-9]/g, ''), k = el.getAttribute('data-k'); if (v !== el.value) el.value = v;
        if (num(v) === num(st.mins[k])) delete st.minEdits[k]; else st.minEdits[k] = v;
        minPaint();
    }
    async function minSave() {
        var ks = Object.keys(st.minEdits); if (!ks.length || st.minBusy) return;
        st.minBusy = true; minPaint();
        var r = await rpc('klil_stock_mins_save', { p_token: token(), p: ks.map(function (k) { var a = k.split('|'); return { profileId: a[0], lengthM: num(a[1]), color: a.slice(2).join('|'), qty: num(st.minEdits[k]), was: num(st.mins[k]) }; }) });
        st.minBusy = false;
        if (r && r.ok) { setMins(r.mins); st.minEdits = {}; st.minEdit = false; if (!minCols()) st.filter.onlyLow = false; render(); toast('המינימום נשמר.', 'success'); }
        else { toast(r && r.reason === 'changed' ? 'מישהו שינה את המינימום בינתיים. לחצו רענן ונסו שוב.' : reasonText(r && r.reason), 'error'); minPaint(); }
    }
    function setMins(a) { st.mins = {}; (a || []).forEach(function (m) { st.mins[minKey(m.profileId, m.lengthM, m.color)] = num(m.qty); }); }
    // מינימום לכל צבע: מוכן, ולא מופיע במסך עד שיורם יאשר אותו (29.12: "נחליט עליו בנפרד")
    var MINS_ON = false;
    async function loadMins() {
        if (!MINS_ON) return;
        var r = await rpc('klil_stock_mins_get', { p_token: token() });
        st.minsOk = !!(r && r.ok); if (st.minsOk) setMins(r.mins);
    }
    function drawStock(root) {
        var a = document.activeElement, had = a && root.contains(a) ? (a.id === 'invSearch' ? '#invSearch' : a.classList.contains('mn') ? '.mn[data-k="' + a.getAttribute('data-k').replace(/"/g, '\\"') + '"]' : '') : '', at = had ? a.selectionStart : 0;
        root.classList.add('stk'); root.innerHTML = stockHtml(); st.__drawn = st.__list.drawn; moreRow(); minPaint();
        if (had) { var el = root.querySelector(had); if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(at, at); } catch (e) {} } }
    }

    function render() {
        var root = document.getElementById('mgrTabInventory');
        if (!root) return;
        if (st.view !== 'log') { drawStock(root); return; }
        root.classList.remove('stk');
        var sm = summary();
        var profs = getProfiles(), pm = {};
        profs.forEach(function (p) { pm[p.id] = p; });
        var balLens = lengthsFromBal(sm.bal);
        var pids = {};
        profs.forEach(function (p) { pids[p.id] = 1; });
        Object.keys(sm.per).forEach(function (k) { pids[k] = 1; });
        Object.keys(st.settings).forEach(function (k) { pids[k] = 1; });

        var rows = [];
        var lowCount = 0, totAvail = 0, totPainter = 0, totKg = 0, withStock = 0;
        Object.keys(pids).forEach(function (pid) {
            var p = pm[pid] || { id: pid, desc: '(פרופיל שנמחק מהקטלוג)', sku: '', weight6: 0 };
            var byLen = sm.per[pid] || {};
            var lens = profileLengthsFast(pid, balLens);
            var lines = lens.map(function (L) {
                var s = byLen[L] || { raw: 0, painter: {}, painted: {} };
                var painted = sumObj(s.painted), painter = sumObj(s.painter);
                var avail = r2(s.raw + painted);
                var kg = r2(avail * (p.weight6 || 0) * L / 6);
                return { len: L, s: s, painted: painted, painter: painter, avail: avail, kg: kg };
            });
            var avail = r2(lines.reduce(function (t, x) { return t + x.avail; }, 0));
            var painter = r2(lines.reduce(function (t, x) { return t + x.painter; }, 0));
            var kg = r2(lines.reduce(function (t, x) { return t + x.kg; }, 0));
            var min = num(st.settings[pid]);
            var low = min > 0 && avail < min;
            if (low) lowCount++;
            if (avail || painter) withStock++;
            totAvail += avail; totPainter += painter; totKg += kg;
            rows.push({ p: p, lines: lines, painter: painter, avail: avail, min: min, low: low });
        });

        var badge = document.getElementById('invLowTabBadge');
        if (badge) { badge.textContent = lowCount; badge.style.display = lowCount ? 'inline-block' : 'none'; }

        var KP = window.KlilPurchase, hasRes = !!(KP && typeof KP.reservedFor === 'function');
        var html = '';
        html += '<div class="inv-kpis">' +
            '<div class="inv-kpi"><b>' + fmt(totAvail) + '</b><span>מוטות זמינים במחסן (כל האורכים)</span></div>' +
            '<div class="inv-kpi"><b>' + fmt(r2(totKg / 1000)) + '</b><span>טון במחסן (משוער)</span></div>' +
            '<div class="inv-kpi"><b>' + fmt(totPainter) + '</b><span>מוטות במצבעה</span></div>' +
            '<div class="inv-kpi"><b>' + withStock + '</b><span>פרופילים עם מלאי</span></div>' +
            '<div class="inv-kpi' + (lowCount ? ' warn' : '') + '"><b>' + lowCount + '</b><span>מתחת למינימום</span></div>' +
            '</div>';
        html += '<div class="inv-actions">' +
            (hasRes ? '<button type="button" class="inv-btn green" onclick="window.switchMgrTab(\'purchase\')" title="סחורה נכנסת רק דרך קליטה של הזמנת רכש">🛒 רכש וקליטה</button>' : '<button type="button" class="inv-btn green" onclick="KlilInventory.open(\'receipt\')">📥 קבלת סחורה</button>') +
            '<button type="button" class="inv-btn purple" onclick="KlilInventory.open(\'to_painter\')" title="שליחה וקליטה מהמצבעה נעשות רק דרך תעודה, כדי שהמלאי לא ייספר פעמיים">🎨 מצבעות (תעודות)</button>' +
            '<button type="button" class="inv-btn orange" onclick="KlilInventory.openIssue()">' + (hasRes ? '🚚 יציאה ללקוח' : '📤 ניפוק לפי הזמנה') + '</button>' +
            '<button type="button" class="inv-btn" onclick="KlilInventory.open(\'adjust\')">🔢 ספירה / תיקון</button>' +
            '<button type="button" class="inv-btn gray' + (st.view === 'stock' ? ' active' : '') + '" onclick="KlilInventory.setView(\'stock\')">📋 מצב מלאי</button>' +
            '<button type="button" class="inv-btn gray' + (st.view === 'log' ? ' active' : '') + '" onclick="KlilInventory.setView(\'log\')">📜 יומן תנועות</button>' +
            '<button type="button" class="inv-btn gray" onclick="KlilInventory.refresh(true)">🔄 רענן</button>' +
            '</div>';
        html += '<div id="invStatusLine" class="inv-status"></div>';

        html += renderLog(pm);
        var hadFocus = document.activeElement && document.activeElement.id === 'invSearch';
        var caret = hadFocus ? document.activeElement.selectionStart : null;
        root.innerHTML = html;
        st.__drawn = 0;
        if (hadFocus) {
            var si = document.getElementById('invSearch');
            if (si) { si.focus(); try { si.setSelectionRange(caret, caret); } catch (e) {} }
        }
        renderStatus();
    }

    var INV_CHUNK = 80;
    function moreRow() {
        var L = st.__list, root = document.getElementById('mgrTabInventory');
        if (!L || !root) return;
        var tb = root.querySelector('.inv-table-wrap tbody');
        if (!tb) return;
        var old = document.getElementById('invMoreRow'); if (old) old.remove();
        if (L.drawn >= L.shown.length) return;
        var tr = document.createElement('tr');
        tr.id = 'invMoreRow';
        tr.innerHTML = '<td colspan="' + L.cols + '" style="text-align:center;padding:12px;color:#334155;font-weight:bold;">מוצגים ' + L.drawn + ' מתוך ' + L.shown.length + ' פרופילים. גוללים למטה לעוד. <button type="button" class="inv-btn gray" style="margin-inline-start:8px;">הצג עוד</button></td>';
        tr.querySelector('button').onclick = function () { drawMore(INV_CHUNK); };
        tb.appendChild(tr);
        if ('IntersectionObserver' in window) {
            var io = new IntersectionObserver(function (es) {
                if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); if (tr.isConnected) drawMore(INV_CHUNK); }
            }, { rootMargin: '800px 0px' });
            io.observe(tr);
        }
    }
    function drawMore(n) {
        var L = st.__list, root = document.getElementById('mgrTabInventory');
        if (!L || !root) return;
        var tb = root.querySelector('.inv-table-wrap tbody');
        if (!tb) return;
        var old = document.getElementById('invMoreRow'); if (old) old.remove();
        var end = Math.min(L.shown.length, L.drawn + n), h = '';
        for (var i = L.drawn; i < end; i++) h += L.rowHtml(L.shown[i]);
        tb.insertAdjacentHTML('beforeend', h);
        L.drawn = end; st.__drawn = end;
        moreRow();
    }

    // ליד קוד צבע של ספק מופיע גם הצבע עצמו (29.12)
    function colorText(c) { try { return window.KlilColors.withColor(c); } catch (e) { return c; } }
    window.addEventListener('klil-color-codes', function () { var r = document.getElementById('mgrTabInventory'); if (r && r.style.display !== 'none' && r.offsetParent && !(document.activeElement && r.contains(document.activeElement))) render(); });
    function bucketText(state, color) {
        if (!state) return '–';
        return STATE_LABEL[state] + (state !== 'raw' && color ? ' · ' + colorText(color) : '');
    }
    function renderLog(pm) {
        var list = st.movements.slice().sort(function (a, b) { return Number(b.id) - Number(a.id); });
        var q = st.filter.q.toLowerCase().trim();
        var html = '<div class="inv-filters"><input type="text" id="invSearch" placeholder="🔍 חפש ביומן: פרופיל, הזמנה, תעודה, הערה..." value="' + esc(st.filter.q) + '" oninput="KlilInventory.setFilter(\'q\', this.value)"></div>';
        html += '<div class="inv-table-wrap kfit"><table><thead><tr>' +
            '<th>#</th><th>תאריך</th><th>סוג</th><th>פרופיל</th><th>אורך</th><th>כמות</th><th>מ-</th><th>אל</th><th>ק״ג</th><th>אסמכתא</th><th>הערה</th><th>מנהל</th><th></th>' +
            '</tr></thead><tbody>';
        var n = 0;
        list.forEach(function (m) {
            var desc = m.profileDesc || (pm[m.profileId] && pm[m.profileId].desc) || '';
            if (q && (m.profileId + ' ' + desc + ' ' + m.ref + ' ' + m.note + ' ' + colorText(m.toColor || '') + ' ' + colorText(m.fromColor || '')).toLowerCase().indexOf(q) === -1) return;
            n++;
            var d = '';
            try { d = new Date(m.createdAt).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { d = m.createdAt; }
            var canCancel = m.mtype !== 'cancel' && !m.canceledBy;
            html += '<tr class="' + (m.canceledBy ? 'canceled' : '') + '">' +
                '<td>' + esc(m.id) + '</td><td style="white-space:nowrap;">' + esc(d) + '</td>' +
                '<td style="white-space:nowrap;">' + esc(TYPE_LABEL[m.mtype] || m.mtype) + (m.cancelsId ? ' של #' + esc(m.cancelsId) : '') + '</td>' +
                '<td>#' + esc(m.profileId) + ' ' + esc(desc) + '</td>' +
                '<td style="white-space:nowrap;">' + fmtLen(m.lengthM) + '</td>' +
                '<td><b>' + fmt(m.qty) + '</b></td>' +
                '<td>' + esc(bucketText(m.fromState, m.fromColor)) + '</td>' +
                '<td>' + esc(bucketText(m.toState, m.toColor)) + '</td>' +
                '<td>' + (m.weightKg != null && m.weightKg !== '' ? fmt(m.weightKg) : '') + '</td>' +
                '<td>' + esc(m.ref) + '</td><td>' + esc(m.note) + '</td><td>' + esc(m.adminName || m.adminUsername) + '</td>' +
                '<td>' + (canCancel ? '<button type="button" class="inv-btn gray" style="padding:4px 8px;font-size:0.78rem;" onclick="KlilInventory.cancel(' + Number(m.id) + ')">↩️ בטל</button>' : '') + '</td>' +
                '</tr>';
        });
        if (!n) html += '<tr><td colspan="13" style="text-align:center;padding:18px;color:#64748b;">אין תנועות.</td></tr>';
        html += '</tbody></table></div>';
        return html;
    }

    // ---------- חלון הזנת תנועה ----------
    var DLG = {
        receipt: {
            title: '📥 קבלת סחורה למלאי',
            help: 'סחורה שהגיעה מהספק. בחר אם היא גולמית (מילפיניש) או כבר צבועה, ובאיזה צבע.',
            fields: ['profile', 'qty', 'target', 'color'], refLabel: 'מספר תעודת משלוח / חשבונית ספק'
        },
        to_painter: {
            title: '🎨 שליחת פרופילים לצבע',
            help: 'מוריד מהמלאי הגולמי ומעביר ל"במצבעה" עם הצבע שהוזמן.',
            fields: ['profile', 'qty', 'color'], refLabel: 'מספר תעודה לצבעי / הזמנת לקוח'
        },
        from_painter: {
            title: '✅ קבלה חזרה מהצבעי',
            help: 'מעביר מ"במצבעה" למלאי הצבוע. רשום את המשקל שנשקל בפועל (בדרך כלל כ-3% יותר מהגולמי).',
            fields: ['profile', 'qty', 'color', 'weight'], refLabel: 'מספר תעודה מהצבעי'
        },
        adjust: {
            title: '🔢 ספירת מלאי / תיקון',
            help: 'הזן כמה יחידות ספרת בפועל. המערכת תרשום תנועת תיקון לפי ההפרש מהיתרה הנוכחית. מתאים גם להזנת המלאי הקיים בפעם הראשונה.',
            fields: ['profile', 'counted', 'bucket', 'color'], refLabel: 'אסמכתא (למשל: ספירה שנתית)'
        }
    };

    function closeDialog() { var d = document.getElementById('klilInvDialog'); if (d) d.remove(); }

    function profileDatalist() {
        if (document.getElementById('klilInvProfilesDl')) document.getElementById('klilInvProfilesDl').remove();
        var dl = document.createElement('datalist');
        dl.id = 'klilInvProfilesDl';
        dl.innerHTML = getProfiles().map(function (p) {
            return '<option value="' + esc(p.id + ' - ' + p.desc) + '">' + esc(p.sku) + '</option>';
        }).join('');
        document.body.appendChild(dl);
        if (document.getElementById('klilInvColorsDl')) document.getElementById('klilInvColorsDl').remove();
        var dc = document.createElement('datalist');
        dc.id = 'klilInvColorsDl';
        dc.innerHTML = knownColors().map(function (c) { return '<option value="' + esc(c) + '">'; }).join('');
        document.body.appendChild(dc);
    }

    function lineHtml(type) {
        var cfg = DLG[type];
        var f = cfg.fields;
        var h = '<div class="ln" data-type="' + type + '">';
        h += '<div class="pcol"><label>פרופיל (מספר או שם)</label><input class="f-prof" list="klilInvProfilesDl" placeholder="התחל להקליד..." oninput="KlilInventory._hint(this)"><div class="hint f-hint"></div></div>';
        h += '<div><label>אורך (מ׳)</label><select class="f-len" onchange="KlilInventory._hint(this)"><option value="6">6</option></select></div>';
        if (f.indexOf('counted') !== -1) h += '<div><label>מוטות שנספרו</label><input class="f-qty" type="number" min="0" step="any" oninput="KlilInventory._hint(this)"></div>';
        else h += '<div><label>כמות (מוטות)</label><input class="f-qty" type="number" min="0" step="any" oninput="KlilInventory._hint(this)"></div>';
        if (f.indexOf('target') !== -1) {
            h += '<div><label>סוג</label><select class="f-state" onchange="KlilInventory._hint(this)"><option value="raw">גולמי / מילפיניש</option><option value="painted">צבוע</option></select></div>';
        } else if (f.indexOf('bucket') !== -1) {
            h += '<div><label>איפה</label><select class="f-state" onchange="KlilInventory._hint(this)"><option value="raw">גולמי במחסן</option><option value="painted">צבוע במחסן</option><option value="painter">במצבעה</option></select></div>';
        } else {
            h += '<div></div>';
        }
        h += '<div><label>צבע</label><input class="f-color" list="klilInvColorsDl" placeholder="' + (f.indexOf('target') !== -1 || f.indexOf('bucket') !== -1 ? 'רק לצבוע' : 'למשל: שחור') + '" oninput="KlilInventory._hint(this)"></div>';
        h += '<div><button type="button" class="x" title="הסר שורה" onclick="this.closest(\'.ln\').remove()">✕</button></div>';
        if (f.indexOf('weight') !== -1) {
            h += '<div class="pcol" style="grid-column:1 / -1;"><div class="row2"><div><label>משקל שנשקל בפועל (ק״ג)</label><input class="f-weight" type="number" min="0" step="any"></div><div class="hint f-whint" style="align-self:end;"></div></div></div>';
        }
        h += '</div>';
        return h;
    }

    function open(type) {
        // שליחה לצבע וחזרה מצבע עוברות רק דרך תעודת מצבעה (לשונית מצבעות), כדי שהמלאי לא ייספר פעמיים
        if (type === 'to_painter' || type === 'from_painter') {
            if (typeof window.switchMgrTab === 'function' && window.KlilPaint) { window.switchMgrTab('paint'); return; }
            try { if (typeof showToast === 'function') showToast('שליחה למצבעה וקליטה ממנה נעשות דרך לשונית "מצבעות".', 'info'); } catch (e) {}
            return;
        }
        var cfg = DLG[type];
        if (!cfg) return;
        if (!token()) { toast('⚠️ ' + reasonText('auth'), 'error'); return; }
        closeDialog();
        profileDatalist();
        var d = document.createElement('div');
        d.id = 'klilInvDialog';
        d.innerHTML = '<div class="dlg"><div class="dlg-h"><span>' + cfg.title + '</span><button type="button" onclick="KlilInventory._close()">✕</button></div>' +
            '<div class="dlg-b"><div class="help">' + cfg.help + '</div><div id="invLines">' + lineHtml(type) + '</div>' +
            '<button type="button" class="b add" onclick="KlilInventory._addLine(\'' + type + '\')">➕ שורה נוספת</button>' +
            '<div class="row2" style="margin-top:12px;"><div><label style="font-size:0.8rem;color:#475569;">' + esc(cfg.refLabel) + '</label><input id="invRef"></div>' +
            '<div><label style="font-size:0.8rem;color:#475569;">' + (type === 'adjust' ? 'הערה (חובה): למה יש הפרש' : 'הערה') + '</label><input id="invNote"' + (type === 'adjust' ? ' placeholder="למשל: ספירה שנתית, נמצא פגום"' : '') + '></div></div></div>' +
            '<div class="dlg-f"><button type="button" class="b ok" id="invSaveBtn" onclick="KlilInventory._submit(\'' + type + '\')">💾 שמור במלאי</button><button type="button" class="b no" onclick="KlilInventory._close()">ביטול</button></div></div>';
        d.addEventListener('click', function (e) { if (e.target === d) closeDialog(); });
        document.body.appendChild(d);
        var first = d.querySelector('.f-prof'); if (first) first.focus();
    }

    function lineState(ln, type) {
        if (type === 'receipt' || type === 'adjust') return (ln.querySelector('.f-state') || {}).value || 'raw';
        return null;
    }
    function hint(el) {
        var ln = el.closest('.ln');
        if (!ln) return;
        var type = ln.getAttribute('data-type');
        var p = findProfile(ln.querySelector('.f-prof').value);
        var qty = num(ln.querySelector('.f-qty').value);
        var color = normColor(ln.querySelector('.f-color').value);
        var hEl = ln.querySelector('.f-hint');
        if (!p) { hEl.textContent = ln.querySelector('.f-prof').value ? '❓ לא נמצא פרופיל כזה' : ''; return; }
        var bal = balances();
        var lsel = ln.querySelector('.f-len');
        if (lsel && lsel.getAttribute('data-pid') !== p.id) {
            var lens = profileLengths(p.id, bal);
            var keep = lenOf(lsel.value);
            lsel.innerHTML = lens.map(function (L) { return '<option value="' + L + '">' + fmt(L) + '</option>'; }).join('');
            lsel.value = String(lens.indexOf(keep) !== -1 ? keep : lens[0]);
            lsel.setAttribute('data-pid', p.id);
        }
        var len = lenOf(lsel ? lsel.value : 6);
        var w1 = p.weight6 ? r2(p.weight6 * len / 6) : 0;
        var t = (p.sku ? p.sku + ' · ' : '') + (w1 ? fmt(w1) + ' ק״ג למוט ' + fmtLen(len) : '');
        if (type === 'to_painter') t += ' · גולמי במחסן: ' + fmt(bucketQty(bal, p.id, len, 'raw', ''));
        if (type === 'from_painter') t += ' · במצבעה' + (color ? ' (' + color + ')' : '') + ': ' + fmt(color ? bucketQty(bal, p.id, len, 'painter', color) : 0);
        if (type === 'adjust') {
            var s = lineState(ln, type);
            if (s === 'raw' || color) {
                var cur = bucketQty(bal, p.id, len, s, color);
                t += ' · יתרה במערכת: ' + fmt(cur);
                if (ln.querySelector('.f-qty').value !== '') {
                    var diff = r2(qty - cur);
                    t += ' · הפרש: ' + (diff > 0 ? '+' : '') + fmt(diff);
                }
            }
        }
        hEl.textContent = t;
        var wh = ln.querySelector('.f-whint');
        if (wh) wh.textContent = (w1 && qty) ? 'משקל גולמי צפוי: ' + fmt(w1 * qty) + ' ק״ג (עם צבע כ-' + fmt(w1 * qty * 1.03) + ')' : '';
    }

    async function submit(type) {
        var lines = document.querySelectorAll('#invLines .ln');
        var ref = (document.getElementById('invRef') || {}).value || '';
        var note = (document.getElementById('invNote') || {}).value || '';
        var bal = balances();
        var out = [], errs = [], warns = [];
        if (type === 'adjust' && note.trim().length < 3) errs.push('בספירה / תיקון חובה לכתוב הערה שמסבירה את ההפרש (לפחות 3 תווים)');
        Array.prototype.forEach.call(lines, function (ln, i) {
            var n = i + 1;
            var profIn = ln.querySelector('.f-prof').value;
            var qtyRaw = ln.querySelector('.f-qty').value;
            if (!profIn && qtyRaw === '') return;
            var p = findProfile(profIn);
            if (!p) { errs.push('שורה ' + n + ': בחר פרופיל מהרשימה'); return; }
            var qty = num(qtyRaw);
            var color = normColor(ln.querySelector('.f-color').value);
            var len = lenOf((ln.querySelector('.f-len') || {}).value);
            var base = { profileId: p.id, profileDesc: p.desc, lengthM: len, ref: ref, note: note };
            if (type === 'adjust') {
                if (qtyRaw === '' || qty < 0) { errs.push('שורה ' + n + ': הזן כמות שנספרה (0 ומעלה)'); return; }
                var s = lineState(ln, type);
                if (s !== 'raw' && !color) { errs.push('שורה ' + n + ': ציין צבע'); return; }
                var cur = bucketQty(bal, p.id, len, s, color);
                var diff = r2(qty - cur);
                if (!diff) { warns.push('שורה ' + n + ': אין הפרש, לא נרשם כלום'); return; }
                out.push(Object.assign(base, { mtype: 'adjust', qty: Math.abs(diff),
                    fromState: diff < 0 ? s : '', fromColor: diff < 0 && s !== 'raw' ? color : '',
                    toState: diff > 0 ? s : '', toColor: diff > 0 && s !== 'raw' ? color : '',
                    note: (note ? note + ' · ' : '') + 'נספר ' + fmt(qty) + ' (היה ' + fmt(cur) + ')' }));
                return;
            }
            if (!(qty > 0)) { errs.push('שורה ' + n + ': הזן כמות גדולה מ-0'); return; }
            if (type === 'receipt') {
                var tgt = lineState(ln, type);
                if (tgt === 'painted' && !color) { errs.push('שורה ' + n + ': לסחורה צבועה צריך לציין צבע'); return; }
                out.push(Object.assign(base, { mtype: 'receipt', qty: qty, toState: tgt, toColor: tgt === 'painted' ? color : '' }));
            } else if (type === 'to_painter') {
                if (!color) { errs.push('שורה ' + n + ': ציין לאיזה צבע'); return; }
                var have = bucketQty(bal, p.id, len, 'raw', '');
                if (qty > have) warns.push('שורה ' + n + ': במלאי הגולמי רשומים רק ' + fmt(have) + ' מוטות ' + fmtLen(len));
                out.push(Object.assign(base, { mtype: 'to_painter', qty: qty, fromState: 'raw', toState: 'painter', toColor: color }));
            } else if (type === 'from_painter') {
                if (!color) { errs.push('שורה ' + n + ': ציין צבע'); return; }
                var atP = bucketQty(bal, p.id, len, 'painter', color);
                if (qty > atP) warns.push('שורה ' + n + ': במצבעה רשומים רק ' + fmt(atP) + ' מוטות ' + fmtLen(len) + ' בצבע ' + color);
                var w = ln.querySelector('.f-weight') ? ln.querySelector('.f-weight').value : '';
                out.push(Object.assign(base, { mtype: 'from_painter', qty: qty, fromState: 'painter', fromColor: color, toState: 'painted', toColor: color, weightKg: w === '' ? '' : num(w) }));
            }
        });
        if (errs.length) { window.alert(errs.join('\n')); return; }
        if (!out.length) { window.alert(warns.length ? warns.join('\n') : 'לא הוזנו שורות.'); return; }
        if (warns.length && !window.confirm(warns.join('\n') + '\n\nלשמור בכל זאת?')) return;
        var btn = document.getElementById('invSaveBtn');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ שומר...'; }
        var ok = await addMovements(out);
        if (ok) { closeDialog(); toast('✔️ נשמרו ' + out.length + ' תנועות מלאי.', 'success'); }
        else if (btn) { btn.disabled = false; btn.textContent = '💾 שמור במלאי'; }
    }

    // ---------- יציאה ללקוח (דרך מסך הרכש: מכבד שמירות, מאפשר חלקי, לא מנפק פעמיים) ----------
    function openShipPicker() {
        var orders = getOrders().filter(function (o) { return o && o.orderNumber && Array.isArray(o.items) && o.items.length && !o.deletedAt && String(o.status || '') !== 'סופק'; })
            .sort(function (a, b) { return (b.orderSeq || 0) - (a.orderSeq || 0); });
        if (!orders.length) { toast('אין הזמנות פתוחות ליציאה. כל ההזמנות סופקו.', 'info'); return; }
        var opts = orders.map(function (o) { return '<option value="' + esc(o.orderNumber) + '">' + esc(o.orderNumber) + ' · ' + esc(o.businessName || '') + ' · ' + esc(o.status || '') + '</option>'; }).join('');
        var d = document.createElement('div');
        d.id = 'klilInvDialog';
        d.innerHTML = '<div class="dlg"><div class="dlg-h"><span>🚚 יציאה ללקוח</span><button type="button" onclick="KlilInventory._close()">✕</button></div>' +
            '<div class="dlg-b"><div class="help">בחר הזמנה. בחלון הבא מסמנים כמה יוצא מכל שורה (אפשר חלקי). המלאי יורד והשמירות של ההזמנה מנוצלות קודם.</div>' +
            '<select id="invShipOrder"><option value="">בחר הזמנה...</option>' + opts + '</select></div>' +
            '<div class="dlg-f"><button type="button" class="b ok" onclick="KlilInventory._goShip()">המשך</button><button type="button" class="b no" onclick="KlilInventory._close()">ביטול</button></div></div>';
        d.addEventListener('click', function (e) { if (e.target === d) closeDialog(); });
        document.body.appendChild(d);
    }

    // ---------- ניפוק לפי הזמנה (ישן, רק כשאין מסך רכש) ----------
    function openIssue() {
        if (!token()) { toast('⚠️ ' + reasonText('auth'), 'error'); return; }
        closeDialog();
        if (window.KlilPurchase && typeof window.KlilPurchase.ship === 'function') { openShipPicker(); return; }
        var issued = issuedOrderRefs();
        var orders = getOrders().filter(function (o) { return o && o.orderNumber && Array.isArray(o.items) && o.items.length; })
            .sort(function (a, b) { return (b.orderSeq || 0) - (a.orderSeq || 0); });
        var opts = orders.map(function (o) {
            var done = issued[o.orderNumber];
            return '<option value="' + esc(o.orderNumber) + '"' + (done ? ' disabled' : '') + '>' + esc(o.orderNumber) + ' · ' + esc(o.businessName || '') +
                (o.clientLabel ? ' · ' + esc(o.clientLabel) : '') + ' · ' + esc(o.status || '') + (done ? ' (נופקה)' : '') + '</option>';
        }).join('');
        var d = document.createElement('div');
        d.id = 'klilInvDialog';
        d.innerHTML = '<div class="dlg"><div class="dlg-h"><span>📤 ניפוק מהמלאי לפי הזמנה</span><button type="button" onclick="KlilInventory._close()">✕</button></div>' +
            '<div class="dlg-b"><div class="help">בחר הזמנה. כל שורה בהזמנה יורדת מהמלאי הצבוע בצבע שלה (או מהגולמי, אם הצבע הוא מילפיניש). אם האורך שבהזמנה קיים במלאי, יורדים מוטות באותו אורך. אחרת היחידות מחושבות כחלק ממוט של אורך אחר (למשל 6 מ׳). אפשר לשנות אורך וכמות לפני השמירה. כל הזמנה מנופקת פעם אחת בלבד.</div>' +
            '<label style="font-size:0.85rem;color:#475569;">הזמנה</label><select id="invIssueOrder" onchange="KlilInventory._issuePreview()"><option value="">בחר הזמנה...</option>' + opts + '</select>' +
            '<div id="invIssueLines" style="margin-top:12px;"></div>' +
            '<div style="margin-top:10px;"><label style="font-size:0.8rem;color:#475569;">הערה</label><input id="invNote"></div></div>' +
            '<div class="dlg-f"><button type="button" class="b ok" id="invSaveBtn" onclick="KlilInventory._submitIssue()">📤 נפק מהמלאי</button><button type="button" class="b no" onclick="KlilInventory._close()">ביטול</button></div></div>';
        d.addEventListener('click', function (e) { if (e.target === d) closeDialog(); });
        document.body.appendChild(d);
    }
    function issuePreview() {
        var num_ = document.getElementById('invIssueOrder').value;
        var box = document.getElementById('invIssueLines');
        var o = getOrders().find(function (x) { return x.orderNumber === num_; });
        if (!o) { box.innerHTML = ''; return; }
        var bal = balances();
        var pm = profileMap();
        var h = '<div class="inv-table-wrap" style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:0.86rem;"><thead><tr style="background:#002060;color:#fff;">' +
            '<th style="padding:6px;">פרופיל</th><th style="padding:6px;">בהזמנה</th><th style="padding:6px;">מאיזה אורך</th><th style="padding:6px;">מאיפה</th><th style="padding:6px;">צבע</th><th style="padding:6px;">יורד (יח׳)</th><th style="padding:6px;">במלאי</th></tr></thead><tbody>';
        (o.items || []).forEach(function (it, i) {
            var pid = String(it.itemId != null ? it.itemId : (it.profileId != null ? it.profileId : ''));
            var p = pm[pid];
            var color = normColor(it.color);
            var state = isRawColor(color) ? 'raw' : 'painted';
            var len = num(it.length) || 6;
            var lens = profileLengths(pid, bal);
            var src = lens.indexOf(lenOf(len)) !== -1 ? lenOf(len) : (lens.indexOf(6) !== -1 ? 6 : lens[lens.length - 1]);
            var units = r2(num(it.qty) * len / src);
            var have = bucketQty(bal, pid, src, state, state === 'raw' ? '' : color);
            h += '<tr class="iss" data-len="' + len + '" data-oqty="' + num(it.qty) + '" data-pid="' + esc(pid) + '" data-desc="' + esc(it.desc || (p && p.desc) || '') + '" style="border-bottom:1px solid #e2e8f0;">' +
                '<td style="padding:6px;">' + (p ? '' : '⚠️ ') + '#' + esc(pid) + ' ' + esc(it.desc || (p && p.desc) || '') + '</td>' +
                '<td style="padding:6px;white-space:nowrap;">' + fmt(it.qty) + ' × ' + fmt(len) + ' מ׳</td>' +
                '<td style="padding:6px;"><select class="i-len" onchange="KlilInventory._issueLen(this)">' +
                    lens.map(function (L) { return '<option value="' + L + '"' + (L === src ? ' selected' : '') + '>' + fmt(L) + ' מ׳</option>'; }).join('') + '</select></td>' +
                '<td style="padding:6px;"><select class="i-state"><option value="painted"' + (state === 'painted' ? ' selected' : '') + '>צבוע</option><option value="raw"' + (state === 'raw' ? ' selected' : '') + '>גולמי</option></select></td>' +
                '<td style="padding:6px;"><input class="i-color" value="' + esc(state === 'raw' ? '' : color) + '" style="min-width:80px;"></td>' +
                '<td style="padding:6px;"><input class="i-qty" type="number" min="0" step="any" value="' + units + '" style="width:80px;"></td>' +
                '<td class="i-have" style="padding:6px;' + (have < units ? 'color:#dc2626;font-weight:bold;' : '') + '">' + fmt(have) + '</td></tr>';
        });
        h += '</tbody></table></div>';
        box.innerHTML = h;
    }
    async function submitIssue() {
        var num_ = (document.getElementById('invIssueOrder') || {}).value;
        if (!num_) { window.alert('בחר הזמנה.'); return; }
        var note = (document.getElementById('invNote') || {}).value || '';
        var bal = balances();
        var out = [], warns = [], errs = [];
        document.querySelectorAll('#invIssueLines tr.iss').forEach(function (tr, i) {
            var pid = tr.getAttribute('data-pid');
            var q = num(tr.querySelector('.i-qty').value);
            if (!(q > 0)) return;
            var s = tr.querySelector('.i-state').value;
            var c = s === 'raw' ? '' : normColor(tr.querySelector('.i-color').value);
            if (!pid) { errs.push('שורה ' + (i + 1) + ': אין מספר פרופיל'); return; }
            if (s === 'painted' && !c) { errs.push('שורה ' + (i + 1) + ': ציין צבע'); return; }
            var L = lenOf(tr.querySelector('.i-len').value);
            var have = bucketQty(bal, pid, L, s, c);
            if (q > have) warns.push('#' + pid + ' (' + fmtLen(L) + '): במלאי ' + fmt(have) + ', יורד ' + fmt(q));
            out.push({ mtype: 'issue', profileId: pid, lengthM: L, profileDesc: tr.getAttribute('data-desc') || '', qty: q, fromState: s, fromColor: c, ref: num_, note: note });
        });
        if (errs.length) { window.alert(errs.join('\n')); return; }
        if (!out.length) { window.alert('אין שורות לניפוק.'); return; }
        if (warns.length && !window.confirm('אין מספיק מלאי רשום:\n' + warns.join('\n') + '\n\nהמלאי יירד למינוס. לנפק בכל זאת?')) return;
        var btn = document.getElementById('invSaveBtn');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ מנפק...'; }
        var ok = await addMovements(out);
        if (ok) { closeDialog(); toast('✔️ הזמנה ' + num_ + ' נופקה מהמלאי.', 'success'); }
        else if (btn) { btn.disabled = false; btn.textContent = '📤 נפק מהמלאי'; }
    }

    document.addEventListener('keydown', function (e) { var t = e.target; if ((e.key === 'Enter' || e.key === ' ') && t && t.matches && t.matches('#mgrTabInventory a[role=button]')) { e.preventDefault(); t.click(); } });

    // ---------- חשיפה ----------
    window.KlilInventory = {
        __init: true,
        open: open,
        openIssue: openIssue,
        refresh: refresh,
        cancel: cancelMovement,
        _min: minInput, _minSave: minSave, _minEdit: minEdit, _shelf: toShelf, _open: function (k) { st.open[k] = 1; render(); }, _div: function (d) { st.div = d; st.__drawn = 0; render(); },
        _issueLen: function (sel) {
            var tr = sel.closest('tr');
            var src = lenOf(sel.value), ol = num(tr.getAttribute('data-len')) || 6, oq = num(tr.getAttribute('data-oqty'));
            var u = r2(oq * ol / src);
            tr.querySelector('.i-qty').value = u;
            var s = tr.querySelector('.i-state').value, c = s === 'raw' ? '' : normColor(tr.querySelector('.i-color').value);
            var have = bucketQty(balances(), tr.getAttribute('data-pid'), src, s, c);
            var td = tr.querySelector('.i-have'); td.textContent = fmt(have);
            td.style.color = have < u ? '#dc2626' : ''; td.style.fontWeight = have < u ? 'bold' : '';
        },
        setView: function (v) { st.view = v; st.filter.q = ''; st.filter.all = st.filter.onlyLow = false; st.open = {}; st.mark = ''; st.__drawn = 0; render(); },
        setFilter: function (k, v) { st.filter[k] = v; st.__drawn = 0; st.mark = ''; render(); },
        _drawMore: function (n) { drawMore(n || INV_CHUNK); },
        balances: balances,
        summary: summary,
        _close: closeDialog,
        _hint: hint,
        _submit: submit,
        _addLine: function (type) { document.getElementById('invLines').insertAdjacentHTML('beforeend', lineHtml(type)); },
        _issuePreview: issuePreview,
        _goShip: function () { var v = (document.getElementById('invShipOrder') || {}).value; if (!v) { toast('בחר הזמנה', 'error'); return; } closeDialog(); window.KlilPurchase.ship(v); },
        render: render,
        _submitIssue: submitIssue,
        _state: st
    };

    function boot() {
        wrapSwitch();
        ensureUi();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
    // ממשק הניהול נבנה לפעמים מאוחר: מוודאים שוב
    window.addEventListener('load', function () { wrapSwitch(); ensureUi(); });
})(window, document);
