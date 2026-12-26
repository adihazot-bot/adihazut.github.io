// =========================================================================
// klil-sync.js — סנכרון הזמנות וצ'אט מול Supabase (קליל גולן)
//  * הזמנות: משיכה לפי חתימה קלה, דחיפה עם בדיקת שגיאות אמיתית, תור ניסיון חוזר,
//    "הצלה" של הזמנות שנשארו רק במכשיר, מחיקות מהענן, ריל-טיים + גיבוי בפולינג.
//  * צ'אט: ריל-טיים + משיכת דלתא מהירה, עריכות/מחיקות/קריאה, תור שליחה.
//  * פאנל אבחון: index.html?syncdebug=1  (או KlilSync.debug() בקונסולה)
// נטען אחרי klil-app-core.js ומשתמש בפונקציות ובמשתנים הגלובליים שלו.
// =========================================================================
(function (window) {
    'use strict';
    if (window.KlilSync && window.KlilSync.__init) return;

    const PENDING_ORDERS_KEY = 'klil_pending_order_pushes_v1';
    const PENDING_CHAT_KEY = 'klil_pending_chat_pushes_v1';
    const ORDER_META_KEY = 'klil_order_sync_meta_v1';
    const ORDER_FIN_COLS = ['subtotal_before_vat', 'vat_amount', 'total_with_vat'];
    const CHAT_OPTIONAL_COLS = ['edited_at_ms', 'updated_at'];
    const DEMO_CHAT_IDS = new Set([5001, 5002]);

    const state = {
        rt: 'לא פעיל',
        lastOrderPull: null,
        lastOrderPullOk: null,
        lastChatPull: null,
        lastChatPullOk: null,
        cloudOrders: null,
        cloudChat: null,
        errors: [],
        noOrderFinCols: false,
        noChatOptionalCols: false,
        chatHasUpdatedAt: true
    };

    // ---------- כלים כלליים ----------
    function getClient() { return window.supabaseClient || null; }
    function logErr(ctx, err) {
        const msg = (err && (err.message || err.details || err.code)) ? (err.message || err.details || err.code) : String(err);
        state.errors.unshift(new Date().toLocaleTimeString('he-IL') + ' | ' + ctx + ' | ' + msg);
        if (state.errors.length > 25) state.errors.pop();
        try { console.warn('[KlilSync]', ctx, err); } catch (e) {}
    }
    function lsGet(key, fb) {
        try { const r = window.localStorage.getItem(key); return r ? JSON.parse(r) : fb; } catch (e) { return fb; }
    }
    function lsSet(key, val) {
        try { window.localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
    }
    function toast(msg, type) { try { if (typeof showToast === 'function') showToast(msg, type || 'info'); } catch (e) {} }
    function isTyping() {
        const ae = document.activeElement;
        return !!(ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA'));
    }
    function isMissingColumn(err) {
        if (!err) return false;
        const t = String((err.code || '') + ' ' + (err.message || '') + ' ' + (err.details || '')).toLowerCase();
        return t.includes('pgrst204') || t.includes('42703') || t.includes('column') && (t.includes('does not exist') || t.includes('schema cache'));
    }
    function getOrders() { return (typeof ordersRepository !== 'undefined' && Array.isArray(ordersRepository)) ? ordersRepository : []; }
    function setOrders(arr) { try { ordersRepository = arr; } catch (e) {} }

    // ---------- קריאות שרת מאובטחות (טוקן מנהל או לקוח) ----------
    function readTok(k) {
        try { const v = window.sessionStorage.getItem(k); if (v) return v; } catch (e) {}
        try { const w = window.localStorage.getItem(k); if (w) return w; } catch (e) {}
        return '';
    }
    function authToken() {
        const scope = getScope();
        if (scope && scope.all) return readTok('klil_auth_admin_token_v1');
        if (scope) return readTok('klil_auth_cust_token_v1');
        return '';
    }
    // טוקן לכתיבה: מנהל מחובר כותב תמיד עם כניסת המנהל שלו
    function writeToken() {
        try {
            if (typeof isAdminAuthenticated !== 'undefined' && isAdminAuthenticated) {
                const t = readTok('klil_auth_admin_token_v1');
                if (t) return t;
            }
        } catch (e) {}
        // 26.12 (KG-1025): "כנס למשתמש" - המנהל עובד בשם הלקוח בלי כניסת לקוח משלו, אז השמירה בשרת הולכת עם כניסת המנהל.
        // בלי זה ההזמנה לא נשלחה מיד, קפצה הודעת שגיאה אדומה, ונשמרה רק בניסיון החוזר כשחזר למנהל.
        try {
            if (typeof currentLoggedCustomer !== 'undefined' && currentLoggedCustomer && currentLoggedCustomer._impersonatedTab) {
                const ta = readTok('klil_auth_admin_token_v1');
                if (ta) return ta;
            }
        } catch (e) {}
        return authToken();
    }
    function reasonText(err) {
        const code = (err && err.code) || '';
        if (code === 'auth') return 'הכניסה פגה, צריך להתחבר מחדש';
        if (code === 'forbidden') return 'אין הרשאה לשינוי הזה';
        if (code === 'locked') return 'ההזמנה נעולה לשינוי';
        const m = (err && (err.message || err.details)) || String(err || '');
        if (/not logged in/.test(m)) return 'לא נמצאה כניסה פעילה, צריך להתחבר מחדש';
        if (/Failed to fetch|NetworkError|network/i.test(m)) return 'אין חיבור לשרת';
        return m.replace(/^server:/, 'השרת סירב: ') || 'שגיאת שרת';
    }
    // מחזיר את ההזמנות מהשרת ומחליף את העותק במסך (אחרי שינוי שנכשל)
    async function refreshOrdersFromServer(numbers) {
        const tok = writeToken();
        if (!tok || !numbers || !numbers.length) return false;
        const { data: rows, error } = await srv('klil_orders_get', { p_token: tok, p_numbers: numbers });
        if (error) return false;
        if (typeof loadOrdersRepositoryData === 'function') loadOrdersRepositoryData();
        let local = getOrders().slice();
        const meta = getMeta();
        (rows || []).forEach(so => {
            const idx = local.findIndex(o => o.orderNumber === so.order_number);
            if (so.deleted_at) { if (idx !== -1) local.splice(idx, 1); delete meta[so.order_number]; return; }
            const mapped = rowToOrder(so, idx === -1 ? null : local[idx]);
            if (idx === -1) local.push(mapped); else local[idx] = mapped;
            meta[so.order_number] = sigOf(so);
            unqueueOrder(so.order_number);
        });
        setMeta(meta);
        local.sort((a, b) => (Number(b.orderSeq) || 0) - (Number(a.orderSeq) || 0));
        setOrders(local);
        if (typeof saveOrdersRepositoryData === 'function') saveOrdersRepositoryData(true);
        rerenderOrders();
        return (rows || []).length > 0;
    }
    // מחזיר { data, error } כמו supabase-js. data = rows / row מהשרת
    async function srv(name, args) {
        const c = getClient();
        if (!c || typeof c.rpc !== 'function') return { data: null, error: new Error('no client') };
        const res = await c.rpc(name, args);
        if (res.error) return { data: null, error: res.error };
        const d = res.data || {};
        if (!d.ok) return { data: null, error: { message: 'server:' + (d.reason || 'error'), code: d.reason } };
        return { data: d.rows !== undefined ? d.rows : (d.row ? [d.row] : []), error: null };
    }

    // ---------- היקף הנתונים של המשתמש הנוכחי ----------
    function getScope() {
        try {
            const admin = (typeof isAdminAuthenticated !== 'undefined' && isAdminAuthenticated &&
                typeof currentLoggedAdminUser !== 'undefined' && currentLoggedAdminUser &&
                (!currentLoggedCustomer || currentLoggedCustomer.isAdmin));
            if (admin) return { all: true };
            if (typeof currentLoggedCustomer !== 'undefined' && currentLoggedCustomer && !currentLoggedCustomer.isAdmin && currentLoggedCustomer.username) {
                return { all: false, user: String(currentLoggedCustomer.username), biz: String(currentLoggedCustomer.businessName || '') };
            }
        } catch (e) {}
        return null;
    }
    function orderInScope(o, scope) {
        if (!scope) return false;
        if (scope.all) return true;
        return (o.customerUsername && String(o.customerUsername).toLowerCase() === scope.user.toLowerCase()) ||
            (scope.biz && o.businessName && o.businessName === scope.biz);
    }
    function pgQuote(v) { return '"' + String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'; }
    function applyScopeFilter(q, scope) {
        if (scope.all) return q;
        const parts = ['customer_username.eq.' + pgQuote(scope.user)];
        if (scope.biz) parts.push('business_name.eq.' + pgQuote(scope.biz));
        return q.or(parts.join(','));
    }

    // ---------- תור הזמנות ממתינות לדחיפה ----------
    function pendingOrders() { return new Set(lsGet(PENDING_ORDERS_KEY, [])); }
    function savePending(set) { lsSet(PENDING_ORDERS_KEY, Array.from(set)); }
    function queueOrder(num) { if (!num) return; const s = pendingOrders(); s.add(String(num)); savePending(s); }
    function unqueueOrder(num) { const s = pendingOrders(); if (s.delete(String(num))) savePending(s); }
    function getMeta() { return lsGet(ORDER_META_KEY, {}); }
    function setMeta(m) { lsSet(ORDER_META_KEY, m); }
    function sigOf(r) {
        return [r.revision, r.status, r.updated_at, r.deleted_at || '', r.delivered_date || ''].join('|');
    }

    // ---------- מיפוי הזמנה <-> שורה ----------
    function orderToRow(o, withFin) {
        const row = {
            order_number: o.orderNumber,
            order_seq: o.orderSeq,
            customer_username: o.customerUsername,
            business_name: o.businessName,
            delivery_location: o.deliveryLocation || '',
            client_label: o.clientLabel || '',
            default_color: o.defaultColor || 'לבן',
            order_notes: o.orderNotes || '',
            supplier_notes: o.supplierNotes || '',
            delivered_date: o.deliveredDateIso || o.deliveredDate || '',
            items: Array.isArray(o.items) ? o.items : [],
            total_units: o.totalUnits || 0,
            total_weight: o.totalWeight || 0,
            status: o.status || 'לא טופל',
            revision: o.revision || 1,
            updated_at: new Date().toISOString()
        };
        if (withFin) {
            row.subtotal_before_vat = o.subtotalBeforeVat != null ? o.subtotalBeforeVat : null;
            row.vat_amount = o.vatAmount != null ? o.vatAmount : null;
            row.total_with_vat = o.totalWithVat != null ? o.totalWithVat : null;
        }
        return row;
    }
    function rowToOrder(so, prev) {
        const dIso = so.delivered_date || '';
        const fmt = (typeof formatIsoDateToDisplay === 'function') ? formatIsoDateToDisplay(dIso) : dIso;
        const out = {
            id: so.id,
            orderNumber: so.order_number,
            orderSeq: so.order_seq || parseInt(String(so.order_number).replace(/\D/g, ''), 10) || 1001,
            customerUsername: so.customer_username,
            businessName: so.business_name,
            deliveryLocation: so.delivery_location || '',
            clientLabel: so.client_label || '',
            defaultColor: so.default_color || 'לבן',
            orderNotes: so.order_notes || '',
            supplierNotes: so.supplier_notes || '',
            deliveredDateIso: dIso,
            deliveredDate: fmt,
            items: Array.isArray(so.items) ? so.items : [],
            totalUnits: Number(so.total_units) || 0,
            totalWeight: Number(so.total_weight) || 0,
            status: (typeof normalizeStatusToFiveStages === 'function') ? normalizeStatusToFiveStages(so.status) : so.status,
            revision: Number(so.revision) || 1,
            createdAt: so.created_at || new Date().toLocaleString('he-IL'),
            // מי הקים את ההזמנה: נרשם רק בשרת (יורם 16.12), מוצג במערכת בלבד ולא בהדפסה
            createdBy: so.created_by || '',
            createdByName: so.created_by_name || '',
            updatedAt: so.updated_at || new Date().toLocaleString('he-IL'),
            // מעברי סטטוס עם שעה (נכתב רק בשרת) — למעקב זמני אספקה
            statusHistory: Array.isArray(so.status_history) ? so.status_history : ((prev && prev.statusHistory) || [])
        };
        // שדות כספיים: מהענן אם קיימים, אחרת משמרים מקומי (עמודות אופציונליות בטבלה)
        const pick = (cloudVal, localVal) => (cloudVal !== undefined && cloudVal !== null) ? Number(cloudVal) : localVal;
        out.subtotalBeforeVat = pick(so.subtotal_before_vat, prev && prev.subtotalBeforeVat);
        out.vatAmount = pick(so.vat_amount, prev && prev.vatAmount);
        out.totalWithVat = pick(so.total_with_vat, prev && prev.totalWithVat);
        if (out.subtotalBeforeVat === undefined) { delete out.subtotalBeforeVat; delete out.vatAmount; delete out.totalWithVat; }
        return out;
    }
    function isDemoOrder(o) {
        return o && typeof o.id === 'number' && o.id >= 1001 && o.id <= 1004 && /^KG-100[1-4]$/.test(String(o.orderNumber || ''));
    }

    // ---------- דחיפת הזמנה ----------
    async function upsertOrderRow(c, o) {
        const tok = writeToken();
        if (!tok) return { data: null, error: new Error('not logged in') };
        const res = await srv('klil_orders_upsert', { p_token: tok, p: orderToRow(o, true) });
        if (!res.error) ping('orders');
        return res;
    }
    async function pushOrder(order) {
        if (!order || !order.orderNumber) return { error: new Error('no order') };
        const c = getClient();
        if (!c) { queueOrder(order.orderNumber); logErr('pushOrder', 'אין חיבור ל-Supabase (הספרייה לא נטענה)'); return { error: null, queued: true }; }
        try {
            const res = await upsertOrderRow(c, order);
            if (res.error) throw res.error;
            unqueueOrder(order.orderNumber);
            const row = Array.isArray(res.data) ? res.data[0] : null;
            if (row) { const m = getMeta(); m[order.orderNumber] = sigOf(row); setMeta(m); }
            return { error: null };
        } catch (e) {
            logErr('pushOrder ' + order.orderNumber, e);
            const back = await refreshOrdersFromServer([order.orderNumber]).catch(() => false);
            if (back) {
                toast('❌ השינוי בהזמנה #' + order.orderNumber + ' לא נשמר בשרת (' + reasonText(e) + '). המסך חזר למה ששמור בשרת.', 'error');
                return { error: e };
            }
            // הזמנה חדשה שעוד לא קיימת בשרת: נשארת במסך, מסומנת לשליחה חוזרת, עם הודעה ברורה
            queueOrder(order.orderNumber);
            toast('❌ ההזמנה #' + order.orderNumber + ' עוד לא נשמרה בשרת (' + reasonText(e) + '). אנסה לשלוח שוב, אל תסגור את הדף.', 'error');
            return { error: e, queued: true };
        }
    }
    async function updateOrderFields(orderNumber, fields) {
        const c = getClient();
        const local = getOrders().find(o => o.orderNumber === orderNumber);
        if (!c) { queueOrder(orderNumber); return { error: null, queued: true }; }
        try {
            const tok = writeToken();
            if (!tok) throw new Error('not logged in');
            const f = Object.assign({}, fields); delete f.updated_at; // השרת קובע את זמן העדכון
            const res = await srv('klil_orders_update', { p_token: tok, p_order_number: orderNumber, p: f });
            if (res.error) throw res.error;
            ping('orders');
            if (!res.data || res.data.length === 0) {
                // ההזמנה לא קיימת בענן (נשארה רק במכשיר) - דוחפים אותה במלואה
                if (local) return await pushOrder(local);
                return { error: null };
            }
            const m = getMeta(); m[orderNumber] = sigOf(res.data[0]); setMeta(m);
            return { error: null };
        } catch (e) {
            logErr('updateOrderFields ' + orderNumber, e);
            await refreshOrdersFromServer([orderNumber]).catch(() => false);
            toast('❌ השינוי בהזמנה #' + orderNumber + ' לא נשמר בשרת (' + reasonText(e) + '). המסך חזר למה ששמור בשרת.', 'error');
            return { error: e };
        }
    }
    // מחיקת הזמנה: נשלחת ישר לשרת עם כניסת המנהל, ומחזירה הצלחה רק אחרי שהשרת אישר
    async function deleteOrderOnServer(orderNumber) {
        const c = getClient();
        if (!c || typeof c.rpc !== 'function') return { ok: false, reason: 'אין חיבור לשרת' };
        const tok = readTok('klil_auth_admin_token_v1');
        if (!tok) return { ok: false, reason: 'לא נמצאה כניסת מנהל פעילה, צריך להתחבר מחדש כמנהל' };
        try {
            const res = await srv('klil_orders_update', { p_token: tok, p_order_number: orderNumber, p: { deleted_at: new Date().toISOString() } });
            if (res.error) {
                const code = res.error.code || '';
                const why = code === 'auth' ? 'הכניסה כמנהל פגה. צריך להתחבר מחדש' : code === 'forbidden' ? 'אין הרשאה למחוק את ההזמנה הזו' : (res.error.message || 'שגיאת שרת');
                return { ok: false, reason: why };
            }
            const row = res.data && res.data[0];
            if (!row) return { ok: false, reason: 'ההזמנה לא נמצאה בשרת' };
            if (!row.deleted_at) return { ok: false, reason: 'השרת לא אישר את המחיקה' };
            const m = getMeta(); m[orderNumber] = sigOf(row); setMeta(m);
            unqueueOrder(orderNumber);
            ping('orders');
            return { ok: true };
        } catch (e) {
            logErr('deleteOrderOnServer ' + orderNumber, e);
            return { ok: false, reason: (e && e.message) ? e.message : 'שגיאת תקשורת' };
        }
    }
    let _flushingOrders = false;
    async function flushPendingOrders() {
        if (_flushingOrders || !getClient()) return;
        const pend = Array.from(pendingOrders());
        if (!pend.length) return;
        _flushingOrders = true;
        try {
            for (const num of pend) {
                const o = getOrders().find(x => x.orderNumber === num);
                if (!o) { unqueueOrder(num); continue; }
                const r = await pushOrder(o);
                if (r && r.queued) break; // עדיין אין חיבור - ננסה שוב בסבב הבא
            }
        } finally { _flushingOrders = false; }
    }

    // ---------- משיכת הזמנות ----------
    let _pullingOrders = false;
    let _renderRetry = null;
    function rerenderOrders() {
        if (isTyping()) {
            if (!_renderRetry) _renderRetry = setTimeout(() => { _renderRetry = null; rerenderOrders(); }, 1500);
            return;
        }
        ['updateCustomerOrdersCountBadge', 'renderInlineOrdersPanel', 'renderMyOrdersList', 'renderAdminOrdersRepository']
            .forEach(fn => { try { if (typeof window[fn] === 'function') window[fn](); } catch (e) {} });
    }
    // בטעינה הראשונה של הדף: כל ההזמנות נמשכות מהשרת במלואן ומחליפות את העותק בדפדפן.
    // הבדלים בין העותק בדפדפן לשרת נשמרים בגיבוי ומוצגים פעם אחת, בלי לשנות שום דבר בשרת.
    let _fullLoadDone = false;
    const DIFF_FIELDS = [['businessName', 'לקוח'], ['customerUsername', 'שם משתמש'], ['status', 'סטטוס'], ['deliveryLocation', 'כתובת'],
        ['clientLabel', 'פרויקט'], ['defaultColor', 'צבע'], ['orderNotes', 'הערות'], ['supplierNotes', 'הערות ספק']];
    function orderDiffs(lo, so) {
        const out = [];
        DIFF_FIELDS.forEach(([k, label]) => {
            const a = String(lo[k] == null ? '' : lo[k]).trim(), b = String(so[k] == null ? '' : so[k]).trim();
            if (a !== b) out.push(label + ': בדפדפן "' + (a || '-') + '", בשרת "' + (b || '-') + '"');
        });
        const li = Array.isArray(lo.items) ? lo.items.length : 0, si = Array.isArray(so.items) ? so.items.length : 0;
        if (li !== si) out.push('שורות: בדפדפן ' + li + ', בשרת ' + si);
        const lw = Math.round(Number(lo.totalWeight) || 0), sw = Math.round(Number(so.totalWeight) || 0);
        if (lw !== sw) out.push('משקל: בדפדפן ' + lw + ' ק"ג, בשרת ' + sw + ' ק"ג');
        if (JSON.stringify(lo.items || []) !== JSON.stringify(so.items || []) && li === si) out.push('תוכן השורות שונה');
        return out;
    }
    function showDiffReport(report) {
        try {
            lsSet('klil_orders_sync_report_v1', { at: new Date().toISOString(), report });
            const esc = t => String(t).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
            let ov = document.getElementById('klilSyncDiffOverlay');
            if (!ov) { ov = document.createElement('div'); ov.id = 'klilSyncDiffOverlay'; document.body.appendChild(ov); }
            ov.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl;';
            ov.innerHTML = '<div style="background:#fff;border:2px solid #002060;border-radius:12px;max-width:640px;width:100%;max-height:85vh;display:flex;flex-direction:column;overflow:hidden;font-family:inherit;">' +
                '<div style="background:#002060;color:#fff;padding:12px 16px;font-weight:bold;">ההזמנות במסך עודכנו לפי השרת</div>' +
                '<div style="padding:12px 16px;overflow:auto;font-size:.9rem;color:#1e293b;line-height:1.6;">' +
                '<div style="margin-bottom:8px;">אלה ההבדלים שנמצאו בין העותק שהיה שמור בדפדפן לבין השרת. מעכשיו המסך מציג את מה שבשרת. העותק הישן נשמר בגיבוי בדפדפן, ושום דבר לא נמחק.</div>' +
                report.map(x => '<div style="border-top:1px solid #e2e8f0;padding:6px 0;"><b>#' + esc(x.no) + '</b> ' + x.lines.map(esc).join('<br>') + '</div>').join('') +
                '</div><div style="padding:10px 16px;background:#f1f5f9;text-align:left;"><button type="button" style="background:#002060;color:#fff;border:none;padding:8px 18px;border-radius:8px;font-weight:bold;cursor:pointer;" onclick="document.getElementById(\'klilSyncDiffOverlay\').remove()">הבנתי</button></div></div>';
        } catch (e) {}
    }
    async function fullLoadFromServer(tok, serverMap) {
        if (typeof loadOrdersRepositoryData === 'function') loadOrdersRepositoryData();
        const local = getOrders().slice();
        const localMap = new Map(local.map(o => [o.orderNumber, o]));
        const live = [];
        serverMap.forEach((r, num) => { if (!r.deleted_at) live.push(num); });
        const fresh = [];
        for (let i = 0; i < live.length; i += 100) {
            const { data: rows, error } = await srv('klil_orders_get', { p_token: tok, p_numbers: live.slice(i, i + 100) });
            if (error) throw error;
            (rows || []).forEach(so => { if (!so.deleted_at) fresh.push(so); });
        }
        const meta = {};
        const report = [];
        const next = fresh.map(so => {
            const mapped = rowToOrder(so, localMap.get(so.order_number));
            const lo = localMap.get(so.order_number);
            if (lo) { const d = orderDiffs(lo, mapped); if (d.length) report.push({ no: so.order_number, lines: d }); }
            meta[so.order_number] = sigOf(so);
            return mapped;
        });
        const pend = pendingOrders();
        const keep = [];
        local.forEach(o => {
            const r = serverMap.get(o.orderNumber);
            if (r && r.deleted_at) { report.push({ no: o.orderNumber, lines: ['בדפדפן הופיעה, בשרת היא מחוקה'] }); return; }
            if (r) return;
            if (isDemoOrder(o)) return;
            if (!orderInScope(o, getScope())) { keep.push(o); return; } // לא שייכת למשתמש הזה - לא נוגעים
            if (pend.has(o.orderNumber)) { // הזמנה חדשה שנכשלה בשליחה: נשארת ונשלחת שוב
                keep.push(o);
                report.push({ no: o.orderNumber, lines: ['הזמנה חדשה שעוד לא נשמרה בשרת. אני מנסה לשמור אותה שוב'] });
                return;
            }
            report.push({ no: o.orderNumber, lines: ['הופיעה רק בדפדפן ולא קיימת בשרת. הורדתי אותה מהמסך ושמרתי אותה בגיבוי, לא נשלח כלום לשרת'] });
        });
        pend.forEach(num => { if (serverMap.has(num)) unqueueOrder(num); });
        const all = next.concat(keep);
        if (report.length) { try { lsSet('klil_orders_local_backup_v1', { at: new Date().toISOString(), orders: local }); } catch (e) {} }
        all.sort((a, b) => (Number(b.orderSeq) || 0) - (Number(a.orderSeq) || 0));
        setMeta(meta);
        setOrders(all);
        if (typeof saveOrdersRepositoryData === 'function') saveOrdersRepositoryData(true);
        rerenderOrders();
        if (report.length) showDiffReport(report);
        if (pendingOrders().size) flushPendingOrders();
        _fullLoadDone = true;
    }
    async function pullOrders() {
        const c = getClient();
        const scope = getScope();
        if (!c || !scope || _pullingOrders) return false;
        _pullingOrders = true;
        state.lastOrderPull = new Date();
        let changed = false;
        try {
            // שלב 1: רשימת חתימות קלה (בלי items)
            const tok = authToken();
            if (!tok) return false;
            const { data: sigs, error } = await srv('klil_orders_sigs', { p_token: tok });
            if (error) throw error;
            state.lastOrderPullOk = new Date();
            const serverMap = new Map();
            (sigs || []).forEach(r => serverMap.set(r.order_number, r));
            state.cloudOrders = (sigs || []).filter(r => !r.deleted_at).length;
            if (!_fullLoadDone) { await fullLoadFromServer(tok, serverMap); return true; }
            const meta = getMeta();
            // הזמנה שקיימת בשרת: השרת קובע. סימון "ממתין" נשאר רק להזמנה שעוד לא הגיעה לשרת
            pendingOrders().forEach(num => { if (serverMap.has(num)) unqueueOrder(num); });
            const pend = pendingOrders();

            if (typeof loadOrdersRepositoryData === 'function') loadOrdersRepositoryData();
            let local = getOrders().slice();
            const localMap = new Map(local.map(o => [o.orderNumber, o]));

            // מחיקות ושינויים מהענן
            const needFetch = [];
            serverMap.forEach((r, num) => {
                const lo = localMap.get(num);
                if (r.deleted_at) {
                    if (lo && !pend.has(num)) { local = local.filter(o => o.orderNumber !== num); changed = true; }
                    delete meta[num];
                    return;
                }
                if (!lo) { needFetch.push(num); return; }
                if (meta[num] !== sigOf(r)) needFetch.push(num);
            });

            if (needFetch.length) {
                for (let i = 0; i < needFetch.length; i += 100) {
                    const slice = needFetch.slice(i, i + 100);
                    const { data: rows, error: e2 } = await srv('klil_orders_get', { p_token: tok, p_numbers: slice });
                    if (e2) throw e2;
                    (rows || []).forEach(so => {
                        const prev = localMap.get(so.order_number);
                        const mapped = rowToOrder(so, prev);
                        const idx = local.findIndex(o => o.orderNumber === so.order_number);
                        if (idx === -1) local.push(mapped); else local[idx] = mapped;
                        meta[so.order_number] = sigOf(so);
                        changed = true;
                    });
                }
            }

            // הזמנות שקיימות רק במכשיר: דמו מוסרות; אמיתיות נדחפות לענן ("הצלה")
            const rescue = [];
            local = local.filter(o => {
                if (serverMap.has(o.orderNumber)) return true;
                if (isDemoOrder(o)) { changed = true; return false; }
                if (!orderInScope(o, scope)) return true; // לא שייך למשתמש הנוכחי - לא נוגעים
                if (pend.has(o.orderNumber)) rescue.push(o.orderNumber); // רק הזמנה חדשה שנכשלה בשליחה נשלחת שוב
                return true;
            });
            rescue.forEach(queueOrder);

            setMeta(meta);
            if (changed) {
                local.sort((a, b) => (Number(b.orderSeq) || 0) - (Number(a.orderSeq) || 0));
                setOrders(local);
                if (typeof saveOrdersRepositoryData === 'function') saveOrdersRepositoryData(true);
                rerenderOrders();
            }
            if (rescue.length || pend.size) flushPendingOrders();
        } catch (e) {
            logErr('pullOrders', e);
        } finally {
            _pullingOrders = false;
        }
        return changed;
    }

    // ---------- צ'אט ----------
    function chatRowToMsg(sm) {
        const idNum = Number(sm.id);
        const canon = resolveCanonicalCustomerThread(sm.thread_username || sm.business_name);
        const isText = !sm.message_type || sm.message_type === 'text';
        const msg = {
            id: idNum,
            sentAtMs: idNum > 1700000000000 ? idNum : Date.now(),
            threadUsername: canon.username,
            businessName: sm.business_name || canon.businessName,
            senderRole: sm.sender_role || 'customer',
            senderName: sm.sender_name || canon.businessName,
            messageType: 'text',
            textContent: sm.text_content || (isText ? '' : '📎 קובץ מצורף (נשלח ממכשיר אחר)'),
            orderNumber: sm.order_number || '',
            quoteNumber: /^QT-\d+$/.test(String(sm.order_number || '')) ? String(sm.order_number) : '',
            replyToId: sm.reply_to_id || null,
            replyToPreview: sm.reply_to_preview || '',
            readByAdmin: !!sm.read_by_admin,
            readByCustomer: !!sm.read_by_customer,
            timestamp: sm.timestamp_display || ''
        };
        if (sm.edited_at_ms) { msg.edited = true; msg.editedAtMs = Number(sm.edited_at_ms); }
        if (sm.deleted_at) { msg.deleted = true; msg.deletedAtMs = Date.parse(sm.deleted_at) || Date.now(); }
        return msg;
    }
    function applyChatRows(rows) {
        if (!Array.isArray(rows) || !rows.length) return false;
        try { loadChatMessagesData(false); } catch (e) {}
        const byId = new Map();
        chatMessagesList.forEach(m => byId.set(Number(m.id), m));
        let changed = false;
        rows.forEach(sm => {
            if (!sm || sm.message_type === 'voice') return;
            const idNum = Number(sm.id);
            if (!idNum) return;
            const cur = byId.get(idNum);
            if (!cur) {
                const m = chatRowToMsg(sm);
                chatMessagesList.push(m);
                byId.set(idNum, m);
                changed = true;
                return;
            }
            if (sm.deleted_at && !cur.deleted) { cur.deleted = true; cur.deletedAtMs = Date.parse(sm.deleted_at) || Date.now(); changed = true; }
            const em = Number(sm.edited_at_ms) || 0;
            if (em > (Number(cur.editedAtMs) || 0) && !cur.deleted) {
                cur.textContent = sm.text_content || '';
                cur.edited = true; cur.editedAtMs = em; changed = true;
            }
            if (sm.read_by_admin && !cur.readByAdmin) { cur.readByAdmin = true; changed = true; }
            if (sm.read_by_customer && !cur.readByCustomer) { cur.readByCustomer = true; changed = true; }
        });
        if (changed) {
            chatMessagesList.sort((a, b) => Number(a.id) - Number(b.id));
            try { saveChatMessagesData(false, true); } catch (e) {}
            try { if (typeof isChatEditingInProgress === 'function' && !isChatEditingInProgress()) refreshOpenChatViews(); } catch (e) {}
        }
        return changed;
    }
    function setChatStatus(st) {
        try { _chatCloudStatus = st; if (typeof updateCloudConnectionIndicators === 'function') updateCloudConnectionIndicators(); } catch (e) {}
    }

    let _chatCursor = '';      // updated_at אחרון שנראה (שעון שרת)
    let _chatMaxId = 0;
    let _pullingChat = false;
    let _chatFullLoaded = false;
    let _lastChatFullReconcile = 0;

    function trackChatRows(rows) {
        (rows || []).forEach(r => {
            const id = Number(r.id) || 0;
            if (id > _chatMaxId) _chatMaxId = id;
            if (r.updated_at && r.updated_at > _chatCursor) _chatCursor = r.updated_at;
        });
    }
    function cursorWithMargin() {
        const ms = Date.parse(_chatCursor);
        return isNaN(ms) ? _chatCursor : new Date(ms - 3000).toISOString();
    }
    async function pullChat(forceFull) {
        const c = getClient();
        const chatTok = authToken();
        if (!c || !chatTok || _pullingChat) return false;
        _pullingChat = true;
        state.lastChatPull = new Date();
        let changed = false;
        try {
            if (!_chatFullLoaded || forceFull) {
                const { data, error } = await srv('klil_chat_list', { p_token: chatTok, p_after: null, p_after_id: 0, p_limit: 400 });
                if (error) throw error;
                const rows = (data || []).slice();
                state.cloudChat = rows.filter(r => !r.deleted_at).length;
                trackChatRows(rows);
                changed = applyChatRows(rows);
                _chatFullLoaded = true;
                _lastChatFullReconcile = Date.now();
                rescueLocalChat(rows);
            } else if (state.chatHasUpdatedAt && _chatCursor) {
                // דלתא לפי שעון שרת: הודעות חדשות + עריכות/מחיקות/קריאה
                const { data, error } = await srv('klil_chat_list', { p_token: chatTok, p_after: cursorWithMargin(), p_after_id: 0, p_limit: 300 });;
                if (error) {
                    if (isMissingColumn(error)) { state.chatHasUpdatedAt = false; }
                    throw error;
                }
                trackChatRows(data);
                changed = applyChatRows(data);
            } else {
                // בלי עמודת updated_at: הודעות חדשות לפי id + סנכרון מלא כל 15 שניות לעריכות/מחיקות
                const { data, error } = await srv('klil_chat_list', { p_token: chatTok, p_after: null, p_after_id: _chatMaxId, p_limit: 300 });
                if (error) throw error;
                trackChatRows(data);
                changed = applyChatRows(data);
                if (Date.now() - _lastChatFullReconcile > 15000) {
                    _lastChatFullReconcile = Date.now();
                    const r2 = await srv('klil_chat_list', { p_token: chatTok, p_after: null, p_after_id: 0, p_limit: 150 });
                    if (!r2.error) changed = applyChatRows((r2.data || []).slice()) || changed;
                }
            }
            state.lastChatPullOk = new Date();
            if (!_rtSubscribed) setChatStatus('connected');
        } catch (e) {
            logErr('pullChat', e);
        } finally { _pullingChat = false; }
        return changed;
    }
    // הודעות שנשארו רק במכשיר (למשל נשלחו כשהספרייה לא נטענה) - נדחפות לענן
    function rescueLocalChat(serverRows) {
        try {
            const have = new Set((serverRows || []).map(r => Number(r.id)));
            const minServer = serverRows && serverRows.length ? Number(serverRows[0].id) : 0;
            (chatMessagesList || []).forEach(m => {
                const id = Number(m.id);
                if (!id || have.has(id) || DEMO_CHAT_IDS.has(id) || m.messageType === 'voice') return;
                if (minServer && id < minServer) return; // ישן יותר מהחלון שנמשך - לא בטוח אם קיים
                pushChat(m);
            });
        } catch (e) {}
    }

    function chatMsgToRow(msg, withOptional) {
        const row = {
            id: Number(msg.id),
            thread_username: msg.threadUsername,
            business_name: msg.businessName || '',
            sender_role: msg.senderRole,
            sender_name: msg.senderName || '',
            message_type: msg.messageType || 'text',
            text_content: msg.textContent || '',
            order_number: msg.orderNumber || '',
            reply_to_id: msg.replyToId || null,
            reply_to_preview: msg.replyToPreview || '',
            read_by_admin: !!msg.readByAdmin,
            read_by_customer: !!msg.readByCustomer,
            timestamp_display: msg.timestamp || ''
        };
        if (msg.deleted) row.deleted_at = new Date(msg.deletedAtMs || Date.now()).toISOString();
        if (withOptional) row.edited_at_ms = msg.editedAtMs ? Number(msg.editedAtMs) : null;
        return row;
    }
    let _chatPending = lsGet(PENDING_CHAT_KEY, []);
    function saveChatPending() { lsSet(PENDING_CHAT_KEY, _chatPending.slice(-100)); }
    async function pushChat(msg) {
        if (!msg || !msg.id) return;
        const c = getClient();
        const id = Number(msg.id);
        const enqueue = () => { if (!_chatPending.includes(id)) { _chatPending.push(id); saveChatPending(); } };
        if (!c) { enqueue(); return; }
        try {
            const tok = authToken();
            if (!tok) { enqueue(); return; }
            const res = await srv('klil_chat_upsert', { p_token: tok, p: chatMsgToRow(msg, true) });
            if (res.error) throw res.error;
            ping('chat');
            const k = _chatPending.indexOf(id);
            if (k >= 0) { _chatPending.splice(k, 1); saveChatPending(); }
        } catch (e) {
            logErr('pushChat ' + id, e);
            enqueue();
        }
    }
    let _flushingChat = false;
    async function flushPendingChat() {
        if (_flushingChat || !getClient() || !_chatPending.length) return;
        _flushingChat = true;
        try {
            for (const id of _chatPending.slice()) {
                const m = (chatMessagesList || []).find(x => Number(x.id) === id);
                if (!m) { const k = _chatPending.indexOf(id); if (k >= 0) _chatPending.splice(k, 1); saveChatPending(); continue; }
                await pushChat(m);
            }
        } finally { _flushingChat = false; }
    }
    async function pushRead(threadUser, readerRole) {
        const c = getClient();
        if (!c || !threadUser) return;
        try {
            const tok = authToken();
            if (!tok) return;
            const { error } = await srv('klil_chat_mark_read', { p_token: tok, p_thread: threadUser });
            if (error) throw error;
            ping('chat');
        } catch (e) { logErr('pushRead', e); }
    }

    // ---------- ריל-טיים ----------
    let _rtSubscribed = false;
    let _pingChannel = null;
    function ping(kind) {
        try { if (_pingChannel) _pingChannel.send({ type: 'broadcast', event: 'ping', payload: { kind: kind } }); } catch (e) {}
    }
    let _orderPullTimer = null;
    function schedulePullOrders() {
        if (_orderPullTimer) return;
        _orderPullTimer = setTimeout(() => { _orderPullTimer = null; pullOrders(); }, 250);
    }
    function startRealtime() {
        const c = getClient();
        if (!c || c.__klilRt || typeof c.channel !== 'function') return;
        c.__klilRt = true;
        try {
            // ערוץ "צלצול" בלבד: לא עובר בו שום מידע, רק סימן שמשהו השתנה. הנתונים נמשכים מהשרת עם כניסה.
            const ch = c.channel('klil-ping', { config: { broadcast: { self: false } } })
                .on('broadcast', { event: 'ping' }, (msg) => {
                    const kind = msg && msg.payload && msg.payload.kind;
                    if (kind === 'orders') schedulePullOrders(); else pullChat();
                })
                .subscribe((status) => {
                    state.rt = status;
                    _pingChannel = (status === 'SUBSCRIBED') ? ch : null;
                    _rtSubscribed = (status === 'SUBSCRIBED');
                    if (_rtSubscribed) { setChatStatus('connected'); pullChat(); schedulePullOrders(); }
                    else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') setChatStatus('connecting');
                });
        } catch (e) { logErr('startRealtime', e); }
    }

    // ---------- לולאת רקע ----------
    let _tick = 0;
    function loop() {
        if (document.hidden) return;
        _tick++;
        const rtOk = _rtSubscribed;
        // צ'אט: כל 3 שניות בלי ריל-טיים, כל 9 שניות כגיבוי איתו
        if (_tick % (rtOk ? 6 : 2) === 0) pullChat();
        // הזמנות: כל 3 שניות בלי ריל-טיים, כל 12 שניות כגיבוי איתו
        if (_tick % (rtOk ? 8 : 2) === 0) pullOrders();
        if (_tick % 5 === 0) { flushPendingOrders(); flushPendingChat(); }
    }
    function kickAll() { pullOrders(); pullChat(); flushPendingOrders(); flushPendingChat(); }

    // ---------- עטיפות לפונקציות הליבה ----------
    function installOverrides() {
        window.pushSingleChatMessageToSupabase = function (msg) { return pushChat(msg); };
        window.syncChatMessagesWithSupabase = function () { return pullChat(true); };
        try {
            const origDel = window.deleteChatMessage;
            if (typeof origDel === 'function') {
                window.deleteChatMessage = async function (role, id) {
                    const r = await origDel.apply(this, arguments);
                    try {
                        const m = (chatMessagesList || []).find(x => Number(x.id) === Number(id));
                        if (r && m) pushChat(m);
                    } catch (e) {}
                    return r;
                };
            }
        } catch (e) {}
        ['markThreadReadByCustomer', 'markThreadReadByAdmin'].forEach(name => {
            const orig = window[name];
            if (typeof orig !== 'function') return;
            const role = name.endsWith('Admin') ? 'admin' : 'customer';
            window[name] = function (threadUser) {
                const r = orig.apply(this, arguments);
                pushRead(threadUser, role);
                return r;
            };
        });
    }

    // ---------- פאנל אבחון ----------
    function debugSnapshot() {
        const scope = getScope();
        const all = getOrders();
        const mine = scope ? all.filter(o => orderInScope(o, scope)) : [];
        const pend = Array.from(pendingOrders());
        const meta = getMeta();
        const localOnly = mine.filter(o => !(o.orderNumber in meta)).map(o => o.orderNumber);
        return {
            client: !!getClient(),
            lib: typeof window.supabase !== 'undefined',
            realtime: state.rt,
            who: !scope ? 'לא מחובר' : (scope.all ? 'מנהל' : 'לקוח: ' + scope.user),
            localOrders: mine.length,
            cloudOrders: state.cloudOrders,
            pendingOrders: pend,
            localOnly,
            localChat: (chatMessagesList || []).length,
            cloudChat: state.cloudChat,
            pendingChat: _chatPending.length,
            lastOrderPull: state.lastOrderPull && state.lastOrderPull.toLocaleTimeString('he-IL'),
            lastOrderPullOk: state.lastOrderPullOk && state.lastOrderPullOk.toLocaleTimeString('he-IL'),
            lastChatPullOk: state.lastChatPullOk && state.lastChatPullOk.toLocaleTimeString('he-IL'),
            migrationFinCols: !state.noOrderFinCols,
            migrationChatCols: !state.noChatOptionalCols && state.chatHasUpdatedAt,
            errors: state.errors.slice(0, 8)
        };
    }
    function debug() {
        let box = document.getElementById('klilSyncDebug');
        if (!box) {
            box = document.createElement('div');
            box.id = 'klilSyncDebug';
            box.style.cssText = 'position:fixed;bottom:10px;left:10px;z-index:2147483000;max-width:min(94vw,430px);max-height:80vh;overflow:auto;background:#0f172a;color:#e2e8f0;font:12px/1.5 Segoe UI,Tahoma,sans-serif;padding:10px 12px;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.4);direction:rtl;text-align:right';
            document.body.appendChild(box);
        }
        const render = () => {
            const d = debugSnapshot();
            const row = (k, v, bad) => '<div style="display:flex;justify-content:space-between;gap:10px"><span>' + k + '</span><b style="color:' + (bad ? '#fca5a5' : '#86efac') + '">' + v + '</b></div>';
            box.innerHTML =
                '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b>🔧 בדיקת סנכרון</b><button id="ksdClose" style="background:#334155;color:#fff;border:0;border-radius:6px;padding:2px 8px;cursor:pointer">✕</button></div>' +
                row('ספריית Supabase נטענה', d.lib ? 'כן' : 'לא', !d.lib) +
                row('חיבור לענן', d.client ? 'כן' : 'לא', !d.client) +
                row('ריל-טיים', d.realtime, d.realtime !== 'SUBSCRIBED') +
                row('מחובר כ', d.who, d.who === 'לא מחובר') +
                row('הזמנות במכשיר', d.localOrders, false) +
                row('הזמנות בענן', d.cloudOrders == null ? 'טרם נמשך' : d.cloudOrders, d.cloudOrders == null) +
                row('ממתינות לשליחה', d.pendingOrders.length, d.pendingOrders.length > 0) +
                row('הזמנות שלא אומתו בענן', d.localOnly.length, d.localOnly.length > 0) +
                row('הודעות צ׳אט במכשיר / בענן', d.localChat + ' / ' + (d.cloudChat == null ? '?' : d.cloudChat), false) +
                row('צ׳אט ממתין לשליחה', d.pendingChat, d.pendingChat > 0) +
                row('משיכת הזמנות אחרונה (תקינה)', d.lastOrderPullOk || '—', !d.lastOrderPullOk) +
                row('משיכת צ׳אט אחרונה (תקינה)', d.lastChatPullOk || '—', !d.lastChatPullOk) +
                row('מיגרציית SQL הורצה', (d.migrationFinCols && d.migrationChatCols) ? 'כן' : 'לא', !(d.migrationFinCols && d.migrationChatCols)) +
                (d.errors.length ? '<div style="margin-top:6px;color:#fca5a5"><b>שגיאות אחרונות:</b><br>' + d.errors.map(e => String(e).replace(/</g, '&lt;')).join('<br>') + '</div>' : '') +
                '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap"><button id="ksdSync" style="flex:1;background:#2563eb;color:#fff;border:0;border-radius:6px;padding:6px;cursor:pointer">סנכרן עכשיו</button><button id="ksdPush" style="flex:1;background:#16a34a;color:#fff;border:0;border-radius:6px;padding:6px;cursor:pointer">דחוף הזמנות מהמכשיר לענן</button></div>';
            box.querySelector('#ksdClose').onclick = () => { clearInterval(box.__t); box.remove(); };
            box.querySelector('#ksdSync').onclick = async () => { await pullOrders(); await pullChat(true); render(); };
            box.querySelector('#ksdPush').onclick = async () => {
                getOrders().filter(o => !isDemoOrder(o) && orderInScope(o, getScope())).forEach(o => queueOrder(o.orderNumber));
                await flushPendingOrders(); await pullOrders(); render();
            };
        };
        render();
        clearInterval(box.__t);
        box.__t = setInterval(render, 3000);
    }

    // ---------- הפעלה ----------
    window.KlilSync = {
        __init: true,
        pushOrder, updateOrderFields, deleteOrderOnServer, pullOrders, pullChat, pushChat, pushRead,
        flushPendingOrders, flushPendingChat, debug, debugSnapshot,
        _applyChatRows: applyChatRows, _rowToOrder: rowToOrder, _orderToRow: orderToRow
    };

    function boot() {
        installOverrides();
        startRealtime();
        kickAll();
        setInterval(loop, 1500);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) { startRealtime(); kickAll(); } });
        window.addEventListener('focus', kickAll);
        window.addEventListener('online', () => { const c = getClient(); if (c) c.__klilRt = false; startRealtime(); kickAll(); });
        if (/[?&]syncdebug=1/.test(window.location.search)) debug();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 600));
    else setTimeout(boot, 600);
})(window);
