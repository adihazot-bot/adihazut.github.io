/*
 * klil-auth.js — כניסה, הרשמה וניהול לקוחות/מנהלים מול השרת (Supabase RPC).
 * ----------------------------------------------------------------------
 * - הסיסמאות לא נשמרות בקוד האתר ולא בדפדפן. הן יושבות בטבלאות נעולות בשרת.
 * - כניסה/הרשמה/איפוס סיסמה: דרך פונקציות שרת (klil_*), בלי גישה ישירה לטבלה.
 * - מנהל מחובר מקבל אסימון (token) ורואה את כל הלקוחות והסיסמאות שלהם מהשרת.
 * - לקוח מחובר מקבל אסימון ורואה רק את הרשומה שלו.
 * הקובץ נטען אחרי klil-app-core.js ומחליף את הפונקציות הרלוונטיות שם.
 */
(function () {
    'use strict';
    if (window.KlilAuth) return;

    var TOKEN_ADMIN = 'klil_auth_admin_token_v1';
    var TOKEN_CUST = 'klil_auth_cust_token_v1';
    var LEGACY_STASH = 'klil_auth_legacy_customers_v1';
    var POLL_MS = 15000;

    var customersSnap = {};   // username(lower) -> signature, כפי שהשרת מכיר
    var adminsSnap = {};
    var dirty = false;        // יש שינוי מקומי שעוד לא נשלח
    var snapReady = false;    // נמשך מצב השרת לפחות פעם אחת (לפני כן לא שולחים שינויים כדי לא לדרוס נתונים עדכניים)
    var pushing = false;
    var pushQueue = Promise.resolve();
    var pollTimer = null;
    var refreshing = false;
    var lastError = '';

    // ---------- עזרים ----------
    function lc(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
    function client() {
        return window.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    }
    function toast(msg, type) { try { if (typeof showToast === 'function') showToast(msg, type || 'info'); } catch (e) {} }
    function esc(s) { try { return escapeXml(s); } catch (e) { return String(s == null ? '' : s); } }

    function getTok(key) {
        try { var v = window.sessionStorage.getItem(key); if (v) return v; } catch (e) {}
        try { var w = window.localStorage.getItem(key); if (w) return w; } catch (e) {}
        return '';
    }
    function setTok(key, val, remember) {
        try { window.sessionStorage.setItem(key, val); } catch (e) {}
        try { if (remember) window.localStorage.setItem(key, val); else window.localStorage.removeItem(key); } catch (e) {}
    }
    function delTok(key) {
        try { window.sessionStorage.removeItem(key); } catch (e) {}
        try { window.localStorage.removeItem(key); } catch (e) {}
    }
    function adminToken() { return getTok(TOKEN_ADMIN); }
    function custToken() { return getTok(TOKEN_CUST); }

    async function rpc(name, args) {
        var c = client();
        if (!c || typeof c.rpc !== 'function') { lastError = 'no-client'; return { error: 'no-client' }; }
        try {
            var r = await c.rpc(name, args || {});
            if (r && r.error) { lastError = name + ': ' + (r.error.message || r.error.code || 'error'); return { error: lastError }; }
            return { data: r ? r.data : null };
        } catch (e) {
            lastError = name + ': ' + String(e && e.message || e);
            return { error: lastError };
        }
    }

    function stable(v) {
        if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
        if (v && typeof v === 'object') {
            return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
        }
        return JSON.stringify(v === undefined ? null : v);
    }

    function stripPw(o) {
        if (!o || typeof o !== 'object') return o;
        var c = Object.assign({}, o);
        delete c.password;
        return c;
    }

    // ---------- רשומות לקוח ----------
    function defaultFor(c) {
        try {
            if (typeof DEFAULT_IMPORTED_CUSTOMERS === 'undefined') return null;
            var u = lc(c.username), b = lc(c.businessName), a = String(c.accountKey || '').trim();
            return DEFAULT_IMPORTED_CUSTOMERS.find(function (d) {
                return (a && String(d.accountKey || '').trim() === a) ||
                    (u && lc(d.username) === u) ||
                    (b && lc(d.businessName) === b);
            }) || null;
        } catch (e) { return null; }
    }

    function hydrateCustomer(srv) {
        var c = Object.assign({}, srv || {});
        var d = defaultFor(c);
        if (d) {
            ['accountKey', 'sortCode', 'priceListRow', 'missingFields'].forEach(function (k) {
                if ((c[k] === undefined || c[k] === '') && d[k] !== undefined) c[k] = d[k];
            });
            ['companyId', 'phone', 'deliveryLocation', 'contactName'].forEach(function (k) {
                if (!c[k] && d[k]) c[k] = d[k];
            });
        }
        var srvPrices = (c.prices && typeof c.prices === 'object') ? c.prices : {};
        try {
            c.prices = mergePricesPreserveNonEmpty(d ? d.prices : {}, srvPrices);
        } catch (e) { c.prices = srvPrices; }
        c.contactName = c.contactName || c.businessName || '';
        c.companyId = c.companyId || '';
        c.email = c.email || '';
        c.approved = c.approved !== false;
        c.active = c.active !== false;
        delete c.password;
        if (srv && typeof srv.password === 'string' && srv.password) c.password = srv.password;
        return c;
    }

    function toWire(c) {
        var o = Object.assign({}, c);
        delete o._updatedAtMs;
        delete o._impersonatedTab;
        delete o.isAdmin;
        if (!o.password) delete o.password;
        return o;
    }
    function custSig(c) { return stable(toWire(c)); }

    // ---------- מצב: האם זה מכשיר של מנהל ----------
    function isAdminDevice() { return !!adminToken(); }

    function readCache(key) {
        try {
            var raw = safeGetStorage(key);
            if (!raw) return [];
            var p = JSON.parse(raw);
            return Array.isArray(p) ? p : [];
        } catch (e) { return []; }
    }
    function writeCache(key, list) {
        try { safeSetStorage(key, JSON.stringify((list || []).map(stripPw))); } catch (e) {}
    }

    function stashLegacyIfNeeded() {
        // גרסאות קודמות שמרו סיסמאות בדפדפן. מעבירים עותק זמני כדי שמנהל יוכל להעלות לשרת לקוחות שחסרים שם, ומוחקים את המטמון.
        try {
            var raw = safeGetStorage(STORAGE_KEY_CUSTOMERS);
            if (!raw) return;
            var parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) return;
            var withPw = parsed.filter(function (c) { return c && c.password; });
            if (withPw.length === 0) return;
            try { window.localStorage.setItem(LEGACY_STASH, JSON.stringify(withPw)); } catch (e) {}
            safeSetStorage(STORAGE_KEY_CUSTOMERS, JSON.stringify(parsed.map(stripPw)));
        } catch (e) {}
    }
    function dropLegacyStash() { try { window.localStorage.removeItem(LEGACY_STASH); } catch (e) {} }

    function sessionCustomerRecord() {
        try {
            var raw = safeGetStorage(STORAGE_KEY_CURRENT_CUST_SESSION, true) || safeGetStorage(STORAGE_KEY_CURRENT_CUST_REMEMBER);
            if (!raw) return null;
            var p = JSON.parse(raw);
            if (p && p.username && !p.isAdmin) return p;
        } catch (e) {}
        return null;
    }

    // ---------- טעינה ושמירה מקומית ----------
    function authLoadCustomers() {
        stashLegacyIfNeeded();
        if (isAdminDevice()) {
            // אחרי משיכה מהשרת הזיכרון הוא המקור (כולל סיסמאות). המטמון המקומי משמש רק להפעלה קרה.
            if (snapReady && Array.isArray(customersList) && customersList.length) return;
            customersList = readCache(STORAGE_KEY_CUSTOMERS).map(hydrateCustomer);
        } else {
            var me = sessionCustomerRecord();
            customersList = (me && custToken()) ? [hydrateCustomer(me)] : [];
        }
        try { if (typeof syncPricesFromFirebaseControl === 'function') syncPricesFromFirebaseControl(); } catch (e) {}
    }

    function authSaveCustomers(skipCloudPush) {
        var nowMs = Date.now();
        customersList = customersList.map(function (c) { return Object.assign({}, c, { _updatedAtMs: c._updatedAtMs || nowMs }); });
        if (isAdminDevice()) {
            writeCache(STORAGE_KEY_CUSTOMERS, customersList);
            if (!skipCloudPush) { dirty = true; schedulePush(); }
        }
        try { updatePendingCustomersBadges(); } catch (e) {}
    }

    function authLoadAdmins() {
        if (isAdminDevice()) {
            if (snapReady && Array.isArray(adminUsersList) && adminUsersList.length) return;
            adminUsersList = readCache(STORAGE_KEY_ADMIN_USERS);
            try { syncCurrentLoggedAdminUserRef(); } catch (e) {}
        } else {
            adminUsersList = [];
        }
    }

    function authSaveAdmins(skipCloudPush) {
        var nowMs = Date.now();
        adminUsersList = adminUsersList.map(function (a) { return Object.assign({}, a, { _updatedAtMs: a._updatedAtMs || nowMs }); });
        if (isAdminDevice()) {
            writeCache(STORAGE_KEY_ADMIN_USERS, adminUsersList);
            if (!skipCloudPush) { dirty = true; schedulePush(); }
        }
        try { syncCurrentLoggedAdminUserRef(); } catch (e) {}
        try { updatePendingAdminsBadges(); } catch (e) {}
    }

    // ---------- שליחת שינויים לשרת (רק הרשומות ששונו) ----------
    var pushTimer = null;
    function schedulePush() {
        if (pushTimer) clearTimeout(pushTimer);
        pushTimer = setTimeout(function () { pushTimer = null; flushPush(); }, 400);
    }

    function flushPush() {
        pushQueue = pushQueue.then(doPush).catch(function () {});
        return pushQueue;
    }

    async function doPush() {
        var tok = adminToken();
        if (!tok) { dirty = false; return; }
        if (!snapReady) return;
        pushing = true;
        try {
            // לקוחות
            var changed = [], nowKeys = {};
            customersList.forEach(function (c) {
                var k = lc(c.username);
                if (!k) return;
                nowKeys[k] = true;
                var sig = custSig(c);
                if (customersSnap[k] !== sig) changed.push({ rec: c, sig: sig, key: k });
            });
            if (changed.length) {
                var r = await rpc('klil_admin_save_customers', { p_token: tok, p: changed.map(function (x) { return toWire(x.rec); }) });
                if (r.error || !r.data || r.data.ok !== true) {
                    handlePushFailure('לקוחות', r);
                } else {
                    changed.forEach(function (x) { customersSnap[x.key] = x.sig; });
                }
            }
            var removed = Object.keys(customersSnap).filter(function (k) { return !nowKeys[k]; });
            if (removed.length) {
                var rd = await rpc('klil_admin_delete_customers', { p_token: tok, p_usernames: removed });
                if (!rd.error && rd.data && rd.data.ok === true) {
                    removed.forEach(function (k) { delete customersSnap[k]; });
                } else {
                    handlePushFailure('מחיקת לקוחות', rd);
                }
            }
            // מנהלים (רק מנהל ראשי רשאי)
            if (isMasterNow()) {
                var aChanged = [], aKeys = {};
                adminUsersList.forEach(function (a) {
                    var k = lc(a.username);
                    if (!k) return;
                    aKeys[k] = true;
                    var sig = stable(toWire(a));
                    if (adminsSnap[k] !== sig) aChanged.push({ rec: a, sig: sig, key: k });
                });
                if (aChanged.length) {
                    var ra = await rpc('klil_admin_save_admins', { p_token: tok, p: aChanged.map(function (x) { return toWire(x.rec); }) });
                    if (ra.error || !ra.data || ra.data.ok !== true) handlePushFailure('מנהלים', ra);
                    else aChanged.forEach(function (x) { adminsSnap[x.key] = x.sig; });
                }
                var aRemoved = Object.keys(adminsSnap).filter(function (k) { return !aKeys[k]; });
                if (aRemoved.length) {
                    var rda = await rpc('klil_admin_delete_admins', { p_token: tok, p_usernames: aRemoved });
                    if (!rda.error && rda.data && rda.data.ok === true) aRemoved.forEach(function (k) { delete adminsSnap[k]; });
                    else handlePushFailure('מחיקת מנהלים', rda);
                }
            }
        } finally {
            pushing = false;
            // אם נשארו שינויים שלא נשלחו, נשאר "מלוכלך" וננסה שוב בסבב הבא
            dirty = hasPendingLocalChanges();
        }
    }

    function isMasterNow() {
        try { return !!(isAdminAuthenticated && currentLoggedAdminUser && currentLoggedAdminUser.isMaster); } catch (e) { return false; }
    }

    function hasPendingLocalChanges() {
        try {
            for (var i = 0; i < customersList.length; i++) {
                var k = lc(customersList[i].username);
                if (k && customersSnap[k] !== custSig(customersList[i])) return true;
            }
            if (isMasterNow()) {
                for (var j = 0; j < adminUsersList.length; j++) {
                    var ak = lc(adminUsersList[j].username);
                    if (ak && adminsSnap[ak] !== stable(toWire(adminUsersList[j]))) return true;
                }
            }
        } catch (e) {}
        return false;
    }

    function handlePushFailure(what, r) {
        var reason = r && r.data && r.data.reason;
        if (reason === 'auth') {
            toast('ההתחברות כמנהל פגה. התחבר מחדש.', 'error');
            forceLocalLogout();
        } else if (reason === 'forbidden') {
            toast('אין לך הרשאה לבצע את הפעולה (' + what + ').', 'error');
            dirty = false;
            refreshAdminData(true);
        } else {
            toast('⚠️ השינוי (' + what + ') נשמר מקומית ולא נשלח לשרת. ננסה שוב אוטומטית.', 'warning');
        }
    }

    // ---------- משיכת נתוני מנהל מהשרת ----------
    async function importLegacyIfAny(tok) {
        var raw = null;
        try { raw = window.localStorage.getItem(LEGACY_STASH); } catch (e) {}
        if (!raw) return;
        try {
            var list = JSON.parse(raw);
            if (Array.isArray(list) && list.length) {
                var r = await rpc('klil_admin_import_customers', { p_token: tok, p: list.map(toWire) });
                if (r.error) return; // ננסה בכניסה הבאה
            }
        } catch (e) { return; }
        dropLegacyStash();
    }

    async function refreshAdminData(force) {
        var tok = adminToken();
        if (!tok || refreshing) return false;
        if (!force && snapReady && (dirty || pushing)) return false;
        refreshing = true;
        try {
            // שתי הרשימות נטענות במקביל, לא אחת אחרי השנייה
            var both = await Promise.all([
                rpc('klil_admin_list_customers', { p_token: tok }),
                rpc('klil_admin_list_admins', { p_token: tok })
            ]);
            var rc = both[0], ra = both[1];
            if (rc.data && rc.data.ok === false && rc.data.reason === 'auth') { forceLocalLogout(); return false; }
            if (snapReady && (dirty || pushing)) return false; // בזמן המשיכה נעשה שינוי מקומי: לא דורסים אותו
            var changed = false;
            if (rc.data && rc.data.ok && Array.isArray(rc.data.customers)) {
                var list = rc.data.customers.map(hydrateCustomer);
                var oldSig = stable(customersList.map(toWire));
                customersSnap = {};
                list.forEach(function (c) { var k = lc(c.username); if (k) customersSnap[k] = custSig(c); });
                customersList = list;
                writeCache(STORAGE_KEY_CUSTOMERS, customersList);
                if (stable(customersList.map(toWire)) !== oldSig) changed = true;
                snapReady = true;
            }
            if (ra.data && ra.data.ok && Array.isArray(ra.data.admins)) {
                var olda = stable(adminUsersList.map(toWire));
                adminsSnap = {};
                ra.data.admins.forEach(function (a) { var k = lc(a.username); if (k) adminsSnap[k] = stable(toWire(a)); });
                adminUsersList = ra.data.admins.slice();
                writeCache(STORAGE_KEY_ADMIN_USERS, adminUsersList);
                try { syncCurrentLoggedAdminUserRef(); } catch (e) {}
                if (stable(adminUsersList.map(toWire)) !== olda) changed = true;
            }
            if (snapReady) dirty = hasPendingLocalChanges();
            if (changed) rerenderAdminViews();
            return true;
        } finally {
            refreshing = false;
        }
    }

    function rerenderAdminViews() {
        try { updatePendingCustomersBadges(); } catch (e) {}
        try { updatePendingAdminsBadges(); } catch (e) {}
        try {
            var ov = document.getElementById('profileManagerOverlay');
            if (ov && ov.style.display === 'flex') {
                // לא מרעננים טופס שמנהל באמצע עריכה בו
                var editing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && ov.contains(document.activeElement);
                if (!editing) {
                    if (typeof renderAdminCustomersList === 'function') renderAdminCustomersList();
                    if (typeof renderAdminUsersList === 'function') renderAdminUsersList();
                }
            }
        } catch (e) {}
    }

    function startPolling() {
        if (pollTimer) return;
        pollTimer = setInterval(function () {
            if (!adminToken()) { stopPolling(); return; }
            if (document.hidden) return;
            if (dirty) flushPush(); else refreshAdminData(false);
        }, POLL_MS);
    }
    function stopPolling() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }
    document.addEventListener('visibilitychange', function () {
        if (!document.hidden && adminToken()) { if (dirty) flushPush(); else refreshAdminData(false); }
    });

    // ---------- כניסה ויציאה ----------
    function forceLocalLogout() {
        stopPolling();
        delTok(TOKEN_ADMIN);
        delTok(TOKEN_CUST);
        try { if (typeof handleCustomerLogout === 'function') handleCustomerLogout(); } catch (e) {}
    }

    function applyAdminSession(adminObj, token, remember) {
        setTok(TOKEN_ADMIN, token, remember);
        delTok(TOKEN_CUST);
        dropLegacyStash2();
        isAdminAuthenticated = true;
        currentLoggedAdminUser = Object.assign({}, adminObj, { isMaster: !!adminObj.isMaster });
        document.body.classList.add('admin-mode');
        try {
            safeSetStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, JSON.stringify(sanitizeSessionUser(currentLoggedAdminUser)), true);
            if (remember) safeSetStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, JSON.stringify(sanitizeSessionUser(currentLoggedAdminUser)), false);
        } catch (e) {}
    }
    function dropLegacyStash2() { /* נמחק רק אחרי העלאה מוצלחת (importLegacyIfAny) */ }

    async function afterAdminLogin(token) {
        await importLegacyIfAny(token);
        await refreshAdminData(true);
        startPolling();
    }

    function adminBlockedMessage(r) {
        var d = r && r.data;
        if (!d) return 'לא ניתן להתחבר לשרת כרגע. בדוק את החיבור לאינטרנט ונסה שוב.';
        switch (d.reason) {
            case 'locked': return 'יותר מדי ניסיונות כניסה שגויים. נסה שוב בעוד כ-15 דקות.';
            case 'blocked': return 'יוזר מנהל זה חסום לכניסה.';
            case 'pending': return 'יוזר המנהל שלך ממתין לאישור מנהל ראשי.';
            default: return 'פרטי הכניסה או הסיסמה שגויים.';
        }
    }

    async function tryAdminLogin(u, p) {
        var r = await rpc('klil_admin_login', { p_username: u, p_password: p });
        return r;
    }
    async function tryCustomerLogin(u, p) {
        return await rpc('klil_customer_login', { p_ident: u, p_password: p });
    }

    function showPendingCustomerBanner(matched) {
        try {
            showCustAuthBannerMessage(
                '<div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">' +
                '<div style="flex:1;">⏳ <b>חשבון הלקוח "' + esc(matched.businessName) + '" (איש קשר: ' + esc(matched.contactName || '-') + ') ממתין לאישור הספק.</b><br>' +
                'ברגע שהספק יאשר את חשבונך תוכל להיכנס.</div>' +
                '</div>', false);
        } catch (e) {
            try { showCustAuthBannerMessage('⏳ <b>חשבון הלקוח ממתין לאישור הספק.</b>', false); } catch (e2) {}
        }
    }

    // הכניסה המאוחדת במסך הפתיחה (מנהל או לקוח)
    async function handleCustomerLoginRpc() {
        var uVal = (document.getElementById('custLoginUsername') && document.getElementById('custLoginUsername').value || '').trim();
        var pVal = (document.getElementById('custLoginPassword') && document.getElementById('custLoginPassword').value || '').trim();
        var rememberMe = !!(document.getElementById('custRememberMeCheckbox') && document.getElementById('custRememberMeCheckbox').checked);
        if (!uVal || !pVal) { toast('נא להזין שם משתמש/טלפון/אימייל וסיסמה.', 'error'); return; }

        var phoneLike = /^[\d\-\s+]+$/.test(uVal);
        var order = phoneLike ? ['cust', 'admin'] : ['admin', 'cust'];
        var lastRes = null;
        for (var i = 0; i < order.length; i++) {
            var kind = order[i];
            var res = kind === 'admin' ? await tryAdminLogin(uVal, pVal) : await tryCustomerLogin(uVal, pVal);
            lastRes = res;
            if (res.error) { toast(adminBlockedMessage(res), 'error'); return; }
            var d = res.data || {};
            if (d.ok === true) {
                if (kind === 'admin') return await completeAdminLogin(d, rememberMe, false);
                return await completeCustomerLogin(d, rememberMe);
            }
            if (d.reason === 'locked') { toast(adminBlockedMessage(res), 'error'); return; }
            if (kind === 'customer' && d.reason === 'inactive') { toast('החשבון לא פעיל כרגע. לחידוש החשבון, פנה לקליל גולן.', 'error'); return; }
            if (kind === 'admin' && (d.reason === 'pending' || d.reason === 'blocked')) { toast(adminBlockedMessage(res), d.reason === 'pending' ? 'info' : 'error'); return; }
        }
        toast('פרטי הכניסה או הסיסמה שגויים. אם שכחת סיסמה לחץ על "🔑 שכחתי סיסמה / סיסמה חדשה".', 'error');
    }

    async function completeAdminLogin(d, rememberMe, fromAdminModal) {
        var admin = d.admin || {};
        applyAdminSession(admin, d.token, rememberMe || !fromAdminModal);
        if (!fromAdminModal) {
            var cc = {
                username: admin.username,
                businessName: 'מנהל: ' + (admin.fullName || admin.username) + ' - קליל גולן',
                deliveryLocation: '',
                isAdmin: true
            };
            currentLoggedCustomer = cc;
            try {
                safeSetStorage(STORAGE_KEY_CURRENT_CUST_SESSION, JSON.stringify(sanitizeSessionUser(cc)), true);
                if (rememberMe) safeSetStorage(STORAGE_KEY_CURRENT_CUST_REMEMBER, JSON.stringify(sanitizeSessionUser(cc)));
            } catch (e) {}
            try { var btnManage = document.getElementById('btnHeaderManage'); if (btnManage) btnManage.innerHTML = '🏭 ממשק ספק (' + (admin.fullName || '') + ')'; } catch (e) {}
        }
        // 27.12 (יורם: "כשאני מתחבר הוא לוקח לו זמן, הוא תקוע, ואז הוא נפתח"): קודם נפתח מרכז הניהול, ורשימות הלקוחות והמנהלים
        // נטענות מאחוריו. לפני כן המסך חיכה לכל רשימת הלקוחות מהשרת (כ-450KB מאז הטעינה של 27.12) לפני שנפתח
        window.__klilCustLoading = true;
        var loaded = afterAdminLogin(d.token).then(function () {
            // מכאן המנהל ראשי/לא ראשי נקבע לפי הרשומה העדכנית מהשרת
            try { syncCurrentLoggedAdminUserRef(); } catch (e) {}
        }).catch(function () {}).then(function () {
            window.__klilCustLoading = false;
            try { rerenderAdminViews(); } catch (e) {}
        });
        try { recordAdminAuditLog('🔓 כניסת מנהל למערכת', admin.fullName || admin.username, 'התחברות לממשק המנהל (' + (admin.roleTitle || 'מנהל') + ')', 'admin_user'); } catch (e) {}
        if (fromAdminModal) {
            try { document.getElementById('adminLoginModalOverlay').style.display = 'none'; } catch (e) {}
            try { document.getElementById('profileManagerOverlay').style.display = 'flex'; } catch (e) {}
            try { updatePendingCustomersBadges(); updatePendingAdminsBadges(); renderGlobalAdminAuditLogDock(); } catch (e) {}
            // 26.12 (יורם: "כשאני מתחבר בפעם הראשונה הוא ישר לוקח אותי להזמנות"): אחרי כניסה מגיעים למסך הראשי, "לקוחות"
            try { switchMgrTab('customers'); } catch (e) {}
            toast('התחברת בהצלחה לממשק ניהול ספק (' + (admin.fullName || '') + ')!', 'success');
        } else {
            try { if (typeof window.ensureCatalogAndAdminUIReady === 'function') window.ensureCatalogAndAdminUIReady(); } catch (e) {}
            try { refreshCustomerAuthUI(); } catch (e) {}
            try { updateActiveOrderBanner(); } catch (e) {}
            // אם מרכז הניהול כבר נפתח בינתיים (klil-admin-back.js), לא מקפיצים אותו שוב למסך הראשי
            try { var pmo = document.getElementById('profileManagerOverlay'); if (!pmo || !pmo.style.display || pmo.style.display === 'none') openProfileManager('orders'); } catch (e) {}
            toast('התחברת בהצלחה כמנהל: ' + (admin.fullName || admin.username) + '!', 'success');
        }
        return loaded;
    }

    async function completeCustomerLogin(d, rememberMe) {
        var matched = hydrateCustomer(d.customer || {});
        if (matched.approved === false) {
            customersList = [matched];
            showPendingCustomerBanner(matched);
            toast('חשבונך ממתין לאישור הספק (קליל גולן).', 'info');
            return;
        }
        if (matched.active === false || !d.token) {
            toast('חשבון לקוח זה אינו פעיל. אנא פנה להנהלת קליל גולן.', 'error');
            return;
        }
        isAdminAuthenticated = false;
        currentLoggedAdminUser = null;
        document.body.classList.remove('admin-mode');
        delTok(TOKEN_ADMIN);
        stopPolling();
        try {
            safeRemoveStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, true);
            safeRemoveStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, false);
        } catch (e) {}
        setTok(TOKEN_CUST, d.token, rememberMe);
        dropLegacyStash();
        adminUsersList = [];
        customersList = [matched];
        currentLoggedCustomer = matched;
        try {
            safeSetStorage(STORAGE_KEY_CURRENT_CUST_SESSION, JSON.stringify(sanitizeSessionUser(matched)), true);
            if (rememberMe) safeSetStorage(STORAGE_KEY_CURRENT_CUST_REMEMBER, JSON.stringify(sanitizeSessionUser(matched)));
            else safeRemoveStorage(STORAGE_KEY_CURRENT_CUST_REMEMBER);
        } catch (e) {}
        var bNameInput = document.getElementById('businessName');
        var dLocInput = document.getElementById('deliveryLocation');
        if (bNameInput) bNameInput.value = matched.businessName || '';
        if (dLocInput) dLocInput.value = matched.deliveryLocation || '';
        try { refreshCustomerAuthUI(); } catch (e) {}
        try { updateActiveOrderBanner(); } catch (e) {}
        toast('ברוך הבא, ' + matched.businessName + '! הפרטים מולאו אוטומטית.', 'success');
    }

    async function submitAdminLoginRpc() {
        try { if (typeof window.ensureCatalogAndAdminUIReady === 'function') window.ensureCatalogAndAdminUIReady(); } catch (e) {}
        var u = (document.getElementById('adminUserInput') && document.getElementById('adminUserInput').value || '').trim();
        var p = (document.getElementById('adminPassInput') && document.getElementById('adminPassInput').value || '').trim();
        if (!u || !p) { toast('נא להזין שם משתמש וסיסמת מנהל.', 'error'); return; }
        var res = await tryAdminLogin(u, p);
        var d = res.data || {};
        if (res.error || d.ok !== true) {
            if (d.reason === 'pending') {
                var banner = document.getElementById('adminAuthBannerMsg');
                if (banner) {
                    banner.style.display = 'block';
                    banner.style.background = '#fef3c7';
                    banner.style.border = '1.5px solid #f59e0b';
                    banner.style.color = '#92400e';
                    banner.innerHTML = '⏳ יוזר המנהל <b>"' + esc(d.fullName || u) + '"</b> ממתין לאישור מנהל ראשי לפני שיוכל להיכנס לממשק הניהול.';
                }
            }
            toast(res.error ? adminBlockedMessage(res) : adminBlockedMessage(res), d.reason === 'pending' ? 'info' : 'error');
            return;
        }
        await completeAdminLogin(d, false, true);
    }

    // ---------- הרשמה ואיפוס סיסמה ללקוחות ----------
    async function handleCustomerSelfRegistrationRpc() {
        function val(id) { var el = document.getElementById(id); return el ? (el.value || '').trim() : ''; }
        var bName = val('regBusinessName'), cName = val('regContactName'), compId = val('regCompanyId');
        var phone = normalizePhoneNoHyphen(val('regPhone')), email = val('regEmail'), addr = val('regAddress'), pass = val('regPassword');
        if (!bName || !cName || !compId || !phone || !email || !addr || !pass) {
            toast('נא למלא את כל שדות החובה בהרשמה (שם העסק, שם הלקוח / איש קשר, ח.פ/ע.מ/ת.ז, טלפון, אימייל, כתובת וסיסמה).', 'error');
            return;
        }
        if (!isValidCustomerPassword(pass)) {
            toast('הסיסמה חייבת להכיל לפחות 6 תווים, לפחות אות אחת באנגלית (a-z / A-Z) ולפחות ספרה אחת (0-9).', 'error');
            return;
        }
        var payload = {
            username: phone, password: pass, businessName: bName, contactName: cName, companyId: compId,
            phone: phone, email: email, deliveryLocation: addr, id: Date.now(),
            registeredAt: new Date().toLocaleDateString('he-IL'), notes: 'נרשם עצמאית באתר - ממתין לאישור ספק'
        };
        var res = await rpc('klil_customer_register', { p: payload });
        if (res.error || !res.data) { toast('לא ניתן להשלים את ההרשמה כרגע (אין חיבור לשרת). נסה שוב.', 'error'); return; }
        var d = res.data;
        if (d.ok !== true) {
            if (d.reason === 'pending') {
                showCustAuthBannerMessage('⏳ החשבון עבור <b>' + esc(d.businessName || bName) + '</b> כבר רשום במערכת וממתין לאישור הספק.', false);
                switchCustomerAuthMode('login');
            } else if (d.reason === 'exists') {
                toast('לקוח עם מספר טלפון או אימייל זה כבר רשום במערכת! ניתן להתחבר או לבנות סיסמה חדשה.', 'error');
            } else if (d.reason === 'rate') {
                toast('יותר מדי בקשות הרשמה בזמן קצר. נסה שוב מאוחר יותר.', 'error');
            } else {
                toast('ההרשמה נכשלה. בדוק את הפרטים ונסה שוב.', 'error');
            }
            return;
        }
        var newCust = hydrateCustomer(d.customer || payload);
        customersList = [newCust];
        ['regBusinessName', 'regContactName', 'regCompanyId', 'regPhone', 'regEmail', 'regAddress', 'regPassword'].forEach(function (id) {
            var el = document.getElementById(id); if (el) el.value = '';
        });
        switchCustomerAuthMode('login');
        var qr = '';
        
        showCustAuthBannerMessage(
            '<div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">' +
            '<div style="flex:1;">✅ <b>בקשת ההרשמה של "' + esc(bName) + '" (איש קשר: ' + esc(cName) + ') נקלטה בהצלחה!</b><br>' +
            'הבקשה ממתינה לאישור הספק. מיד לאחר האישור תוכל להיכנס למערכת.</div>' +
            (qr ? '<img src="' + qr + '" style="width:74px; height:74px; border:1.5px solid #0f766e; border-radius:6px; padding:2px; background:#fff;">' : '') +
            '</div>', false);
        toast('✅ בקשת ההרשמה נשלחה וממתינה לאישור הספק!', 'success');
    }

    async function handleCustomerPasswordResetRpc() {
        function val(id) { var el = document.getElementById(id); return el ? (el.value || '').trim() : ''; }
        var ident = val('resetIdentifier'), compId = val('resetCompanyId'), newPass = val('resetNewPassword');
        if (!ident || !compId || !newPass) { toast('נא להזין טלפון/אימייל, מספר ח.פ/ע.מ/ת.ז וסיסמה חדשה.', 'error'); return; }
        if (!isValidCustomerPassword(newPass)) {
            toast('הסיסמה החדשה חייבת להכיל לפחות 6 תווים, לפחות אות אחת באנגלית (a-z / A-Z) ולפחות ספרה אחת (0-9).', 'error');
            return;
        }
        var res = await rpc('klil_customer_reset_password', { p_ident: ident, p_company_id: compId, p_new_password: newPass });
        if (res.error || !res.data) { toast('לא ניתן לעדכן סיסמה כרגע (אין חיבור לשרת). נסה שוב.', 'error'); return; }
        var d = res.data;
        if (d.ok !== true) {
            if (d.reason === 'locked') toast('יותר מדי ניסיונות. נסה שוב בעוד כ-15 דקות.', 'error');
            else toast('לא נמצא לקוח התואם לפרטי הטלפון/אימייל ומספר הח.פ/ע.מ/ת.ז שהוזנו. ניתן גם לפנות לספק לבירור הסיסמה הרשומה.', 'error');
            return;
        }
        ['resetIdentifier', 'resetCompanyId', 'resetNewPassword'].forEach(function (id) { var el = document.getElementById(id); if (el) el.value = ''; });
        switchCustomerAuthMode('login');
        var c = d.customer || {};
        var u = document.getElementById('custLoginUsername'), p = document.getElementById('custLoginPassword');
        if (u) u.value = c.phone || c.username || ident;
        if (p) p.value = newPass;
        showCustAuthBannerMessage('✅ <b>הסיסמה החדשה של "' + esc(c.businessName || '') + '" עודכנה בהצלחה!</b><br>כעת תוכל ללחוץ על "התחבר למערכת" כדי להיכנס.', true);
        toast('✅ הסיסמה החדשה עודכנה ונשמרה במערכת!', 'success');
    }

    async function handleAdminUserSelfRegistrationRpc() {
        function val(id) { var el = document.getElementById(id); return el ? (el.value || '').trim() : ''; }
        var fullName = val('regAdminFullName'), uName = val('regAdminUsername'), role = val('regAdminRole') || 'מנהל מעקב הזמנות';
        var phone = val('regAdminPhone'), pass = val('regAdminPassword');
        if (!fullName || !uName || !pass) { toast('נא למלא שם מלא, שם משתמש/אימייל וסיסמה לבניית יוזר מנהל.', 'error'); return; }
        if (!isValidCustomerPassword(pass)) { toast('סיסמת המנהל חייבת להכיל לפחות 6 תווים, לפחות אות אחת באנגלית ולפחות ספרה אחת.', 'error'); return; }
        var res = await rpc('klil_admin_register', {
            p: { id: Date.now(), username: uName, password: pass, fullName: fullName, roleTitle: role, phone: phone, createdAt: new Date().toLocaleDateString('he-IL') }
        });
        if (res.error || !res.data) { toast('לא ניתן לשלוח את הבקשה כרגע (אין חיבור לשרת). נסה שוב.', 'error'); return; }
        var d = res.data;
        if (d.ok !== true) {
            if (d.reason === 'exists') toast('שם משתמש או אימייל מנהל זה כבר קיים במערכת.', 'error');
            else if (d.reason === 'rate') toast('יש כבר יותר מדי בקשות ממתינות. פנה למנהל הראשי.', 'error');
            else toast('הבקשה נכשלה. בדוק את הפרטים ונסה שוב.', 'error');
            return;
        }
        ['regAdminFullName', 'regAdminUsername', 'regAdminRole', 'regAdminPhone', 'regAdminPassword'].forEach(function (id) { var el = document.getElementById(id); if (el) el.value = ''; });
        try { switchAdminAuthModalMode('login'); } catch (e) {}
        var banner = document.getElementById('adminAuthBannerMsg');
        if (banner) {
            banner.style.display = 'block';
            banner.style.background = '#fef3c7';
            banner.style.border = '1.5px solid #f59e0b';
            banner.style.color = '#92400e';
            banner.innerHTML = '⏳ <b>בקשת בניית יוזר המנהל עבור "' + esc(fullName) + '" נקלטה!</b><br>היוזר ממתין כעת לאישור המנהל הראשי.';
        }
        toast('✅ בקשת יוזר מנהל נשלחה וממתינה לאישור המנהל הראשי!', 'success');
    }

    // ---------- שחזור התחברות בטעינת הדף ----------
    function authRestoreSession() {
        try {
            var tokA = adminToken();
            var tokC = custToken();
            var imp = new URLSearchParams(window.location.search).get('impersonate');
            if (imp && tokA) {
                var impCust = customersList.find(function (c) {
                    return String(c.id) === String(imp) || lc(c.username) === lc(imp);
                });
                if (impCust) {
                    isAdminAuthenticated = false;
                    currentLoggedAdminUser = null;
                    document.body.classList.remove('admin-mode');
                    currentLoggedCustomer = Object.assign({}, impCust, { isAdmin: false, _impersonatedTab: true });
                    activePricingCustomerIdOverride = impCust.id;
                    _isImpersonatingInSeparateTab = true;
                    return;
                }
            }
            var rawAdmin = safeGetStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, true) || safeGetStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, false);
            if (tokA && rawAdmin) {
                var pa = JSON.parse(rawAdmin);
                if (pa && pa.username) {
                    var m = adminUsersList.find(function (a) { return lc(a.username) === lc(pa.username); }) || pa;
                    if (m.active !== false && m.approved !== false) {
                        isAdminAuthenticated = true;
                        currentLoggedAdminUser = m;
                        document.body.classList.add('admin-mode');
                    }
                }
            }
            var rawSession = safeGetStorage(STORAGE_KEY_CURRENT_CUST_SESSION, true);
            var rawRemember = safeGetStorage(STORAGE_KEY_CURRENT_CUST_REMEMBER);
            var raw = rawSession || rawRemember;
            // 20.12 (יורם, F5 במנהל מנתק): כניסה מחלון "ממשק ספק" לא שמרה את רשומת המנהל, אז אחרי F5 הופיעה תיבת הכניסה.
            // מנהל עם אסימון תקף מקבל את הרשומה מחדש (השרת עדיין בודק את האסימון מיד אחרי זה)
            if (tokA && isAdminAuthenticated && currentLoggedAdminUser) {
                var pr = null; try { pr = raw ? JSON.parse(raw) : null; } catch (e2) { pr = null; }
                if (!pr || !pr.isAdmin) {
                    var ad = currentLoggedAdminUser;
                    var cc = { username: ad.username, businessName: 'מנהל: ' + (ad.fullName || ad.username) + ' - קליל גולן', deliveryLocation: '', isAdmin: true };
                    try { safeSetStorage(STORAGE_KEY_CURRENT_CUST_SESSION, JSON.stringify(sanitizeSessionUser(cc)), true); } catch (e3) {}
                    raw = JSON.stringify(cc);
                }
            }
            if (raw) {
                var parsed = JSON.parse(raw);
                if (parsed && parsed.username) {
                    if (parsed.isAdmin) {
                        if (tokA && isAdminAuthenticated) currentLoggedCustomer = parsed;
                    } else if (tokC) {
                        var found = customersList.find(function (c) { return lc(c.username) === lc(parsed.username); }) || hydrateCustomer(parsed);
                        if (found.active !== false && found.approved !== false) {
                            currentLoggedCustomer = found;
                            isAdminAuthenticated = false;
                            currentLoggedAdminUser = null;
                            document.body.classList.remove('admin-mode');
                        }
                    }
                }
            }
        } catch (e) {}
        validateSessionsSoon();
    }

    var validateTimer = null;
    function validateSessionsSoon() {
        if (validateTimer) return;
        validateTimer = setTimeout(function () { validateTimer = null; validateSessions(); }, 50);
    }

    // 20.12 (יורם): F5 משאיר במקום: חלון הניהול והלשונית שלו, או מסך ההזמנה. נשמר רק בלשונית הזו של הדפדפן
    var PLACE_KEY = 'klil_last_place_v1', lastMgrTab = '', placeDone = false;
    function setPlace(v) { try { if (v) window.sessionStorage.setItem(PLACE_KEY, v); else window.sessionStorage.removeItem(PLACE_KEY); } catch (e) {} }
    function getPlace() { try { return window.sessionStorage.getItem(PLACE_KEY) || ''; } catch (e) { return ''; } }
    function shown(id) { var el = document.getElementById(id); if (!el) return false; try { return window.getComputedStyle(el).display !== 'none'; } catch (e) { return el.style.display !== 'none'; } }
    function rememberPlace() {
        if (!adminToken() && !custToken()) { setPlace(''); return; }
        if (isAdminAuthenticated && shown('profileManagerOverlay')) setPlace('mgr:' + (lastMgrTab || 'orders'));
        else if (shown('main-app')) setPlace('order');
        else setPlace('');
    }
    window.addEventListener('pagehide', rememberPlace);
    window.addEventListener('beforeunload', rememberPlace);
    function watchMgrTab() {
        var f = window.switchMgrTab;
        if (typeof f !== 'function' || f.__klilPlace) return;
        var w = function (tab) { lastMgrTab = String(tab || ''); return f.apply(this, arguments); };
        Object.keys(f).forEach(function (k) { w[k] = f[k]; });
        w.__klilPlace = true;
        window.switchMgrTab = w;
    }
    window.addEventListener('load', function () { setTimeout(watchMgrTab, 0); });
    function restorePlaceSoon() {
        if (placeDone) return; placeDone = true;
        var p = getPlace(); setPlace('');
        if (!p) return;
        setTimeout(function () {
            try {
                // 27.12: המסך של מרכז הניהול אחרי רענון מוחזר ב-klil-nav.js (כולל המסך הפנימי), לא כאן
                if (p.indexOf('mgr:') === 0 && window.KlilNav) {
                    // כלום: klil-nav.js
                } else if (p.indexOf('mgr:') === 0 && isAdminAuthenticated && typeof window.openProfileManager === 'function') {
                    var t = p.slice(4) || 'orders'; if (t === 'form') t = 'list';
                    window.openProfileManager(t);
                    if (t !== 'orders' && typeof window.switchMgrTab === 'function') window.switchMgrTab(t);
                } else if (p === 'order' && window.KlilCustNav && !isAdminAuthenticated) {
                    // 27.12: לקוח במסך ההזמנה: klil-cust-nav.js מחזיר את המסך ואת הסל
                } else if (p === 'order' && (currentLoggedCustomer || isAdminAuthenticated) && typeof window.startOrder === 'function') {
                    window.startOrder();
                }
            } catch (e) {}
        }, 300);
    }

    async function validateSessions() {
        var tokA = adminToken();
        var tokC = custToken();
        if (tokA) {
            var r = await rpc('klil_admin_whoami', { p_token: tokA });
            if (r.data && r.data.ok === true) {
                var a = r.data.admin || {};
                if (!isAdminAuthenticated) {
                    isAdminAuthenticated = true;
                    document.body.classList.add('admin-mode');
                }
                currentLoggedAdminUser = Object.assign({}, currentLoggedAdminUser || {}, a, { isMaster: !!a.isMaster });
                afterAdminLogin(tokA);
                restorePlaceSoon();
            } else if (r.data && r.data.ok === false) {
                toast('ההתחברות כמנהל פגה. התחבר מחדש.', 'info');
                forceLocalLogout();
            }
            // שגיאת רשת: נשארים מחוברים עם הנתונים השמורים
        } else if (tokC) {
            var rc = await rpc('klil_customer_me', { p_token: tokC });
            if (rc.data && rc.data.ok === true) {
                var me = hydrateCustomer(rc.data.customer || {});
                customersList = [me];
                if (currentLoggedCustomer && !currentLoggedCustomer.isAdmin) {
                    currentLoggedCustomer = me;
                    try {
                        safeSetStorage(STORAGE_KEY_CURRENT_CUST_SESSION, JSON.stringify(sanitizeSessionUser(me)), true);
                        if (safeGetStorage(STORAGE_KEY_CURRENT_CUST_REMEMBER)) safeSetStorage(STORAGE_KEY_CURRENT_CUST_REMEMBER, JSON.stringify(sanitizeSessionUser(me)));
                    } catch (e) {}
                    try { syncPricesFromFirebaseControl(true); } catch (e) {}
                }
                restorePlaceSoon();
            } else if (rc.data && rc.data.ok === false) {
                toast(rc.data.reason === 'blocked' ? 'חשבונך אינו פעיל או ממתין לאישור. פנה להנהלת קליל גולן.' : 'ההתחברות פגה. התחבר מחדש.', 'info');
                forceLocalLogout();
            }
        } else if (currentLoggedCustomer && !currentLoggedCustomer.impersonated && !currentLoggedCustomer._impersonatedTab) {
            // מצב ישן (לפני השדרוג): התחברות שמורה בלי אסימון. דורשים כניסה מחדש.
            forceLocalLogout();
        }
    }

    // ---------- יציאה ----------
    function wrapLogout() {
        var orig = window.handleCustomerLogout;
        if (typeof orig !== 'function' || orig.__klilAuthWrapped) return;
        var wrapped = function () {
            var tokA = adminToken(), tokC = custToken();
            stopPolling();
            if (tokA) rpc('klil_admin_logout', { p_token: tokA });
            if (tokC) rpc('klil_customer_logout', { p_token: tokC });
            delTok(TOKEN_ADMIN);
            delTok(TOKEN_CUST);
            customersSnap = {}; adminsSnap = {}; dirty = false; snapReady = false;
            try { customersList = []; adminUsersList = []; } catch (e) {}
            try { safeRemoveStorage(STORAGE_KEY_CUSTOMERS); safeRemoveStorage(STORAGE_KEY_ADMIN_USERS); } catch (e) {}
            return orig.apply(this, arguments);
        };
        wrapped.__klilAuthWrapped = true;
        window.handleCustomerLogout = wrapped;
    }

    // ---------- סנכרון לקוחות והזמנות (מחליף את הגרסה הישנה שפנתה ישירות לטבלה) ----------
    async function syncCustomersAndOrdersRpc() {
        try {
            if (adminToken()) await refreshAdminData(true);
        } catch (e) {}
        try {
            if (window.KlilSync && typeof window.KlilSync.pullOrders === 'function') await window.KlilSync.pullOrders(true);
        } catch (e) {}
    }

    // ---------- התקנה ----------
    window.loadCustomersData = authLoadCustomers;
    window.saveCustomersData = authSaveCustomers;
    window.loadAdminUsersData = authLoadAdmins;
    window.saveAdminUsersData = authSaveAdmins;
    window.restoreCustomerSession = authRestoreSession;
    window.handleCustomerLogin = handleCustomerLoginRpc;
    window.submitAdminLogin = submitAdminLoginRpc;
    window.handleCustomerSelfRegistration = handleCustomerSelfRegistrationRpc;
    window.handleCustomerPasswordReset = handleCustomerPasswordResetRpc;
    window.handleAdminUserSelfRegistration = handleAdminUserSelfRegistrationRpc;
    window.syncCustomersAndOrdersWithSupabase = syncCustomersAndOrdersRpc;
    wrapLogout();

    window.KlilAuth = {
        refresh: function () { return refreshAdminData(true); },
        flush: flushPush,
        // 30.12: האם השרת כבר אישר לקוח עם שם המשתמש הזה (לפתיחת לקוח דרך הסוכן)
        onServer: function (u) { return Object.prototype.hasOwnProperty.call(customersSnap, lc(u)); },
        hasAdminToken: function () { return !!adminToken(); },
        // 26.12: האם רשימת הלקוחות כבר נטענה מהשרת בכניסה הזו (כדי לא להציג 0 לפני שנטענה)
        listReady: function () { return !!snapReady; },
        hasCustomerToken: function () { return !!custToken(); },
        lastError: function () { return lastError; },
        // 26.12 (יורם): פעיל / לא פעיל רק דרך השרת, עם סיבה. מחיקה רק ללקוח לא פעיל בלי היסטוריה
        setCustomerActive: async function (username, active, reason) {
            var tok = adminToken(); if (!tok) return { ok: false, reason: 'auth' };
            var r = await rpc('klil_admin_set_customer_active', { p_token: tok, p_username: username, p_active: !!active, p_reason: reason || '' });
            if (r.error || !r.data) return { ok: false, reason: 'error' };
            return r.data;
        },
        // 27.12 (יורם): הקפאת לקוח שחייב כסף, ושחרור הזמנה אחת שלו. רק דרך השרת, עם סיבה בשני הכיוונים
        setCustomerFrozen: async function (username, frozen, reason) {
            var tok = adminToken(); if (!tok) return { ok: false, reason: 'auth' };
            var r = await rpc('klil_admin_set_customer_frozen', { p_token: tok, p_username: username, p_frozen: !!frozen, p_reason: reason || '' });
            if (r.error || !r.data) return { ok: false, reason: 'error' };
            return r.data;
        },
        releaseFrozenOrder: async function (orderNumber, reason) {
            var tok = adminToken(); if (!tok) return { ok: false, reason: 'auth' };
            var r = await rpc('klil_admin_release_frozen_order', { p_token: tok, p_order: orderNumber, p_reason: reason || '' });
            if (r.error || !r.data) return { ok: false, reason: 'error' };
            return r.data;
        },
        frozenReleases: async function () {
            var tok = adminToken(); if (!tok) return { ok: false, reason: 'auth' };
            var r = await rpc('klil_admin_frozen_releases', { p_token: tok });
            if (r.error || !r.data) return { ok: false, reason: 'error' };
            return r.data;
        },
        // 30.12 (יורם): "נבדק" בהתראת השבועיים - מתחיל להזמנה עוד שבועיים. רק דרך השרת
        orderChecks: async function () {
            var tok = adminToken(); if (!tok) return { ok: false, reason: 'auth' };
            var r = await rpc('klil_order_checks_get', { p_token: tok });
            if (r.error || !r.data) return { ok: false, reason: 'error' };
            return r.data;
        },
        markOrderChecked: async function (orderNumber) {
            var tok = adminToken(); if (!tok) return { ok: false, reason: 'auth' };
            var r = await rpc('klil_order_check_mark', { p_token: tok, p_order: orderNumber });
            if (r.error || !r.data) return { ok: false, reason: 'error' };
            return r.data;
        },
        deleteCustomerNow: async function (username) {
            var tok = adminToken(); if (!tok) return { ok: false, reason: 'auth' };
            var r = await rpc('klil_admin_delete_customers', { p_token: tok, p_usernames: [username] });
            if (r.error || !r.data) return { ok: false, reason: 'error' };
            if (r.data.ok === true && Number(r.data.deleted) > 0) delete customersSnap[String(username || '').trim().toLowerCase()];
            return r.data;
        },
        _internals: { hydrateCustomer: hydrateCustomer, toWire: toWire, custSig: custSig }
    };

    // אם הדף כבר אותחל (הקובץ נטען מאוחר), מבצעים טעינה מחדש עם הלוגיקה החדשה
    try { authLoadAdmins(); authLoadCustomers(); } catch (e) {}
})();
