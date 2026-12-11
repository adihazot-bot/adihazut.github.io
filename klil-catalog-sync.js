// =========================================================================
// klil-catalog-sync.js — סנכרון קטלוג הפרופילים מול השרת (קליל גולן)
//  * השרת (טבלת catalog_profiles ב-Supabase) הוא מקור האמת לפרופילים.
//  * כל שמירה/מחיקה של פרופיל בממשק הניהול נשלחת לשרת. אם אין חיבור, נשמרת בתור ונשלחת אחר כך.
//  * כל מכשיר (מנהל או לקוח) מושך שינויים מהשרת בכניסה וכל 20 שניות.
//  * בכניסת מנהל ראשונה: הקטלוג המקורי (כולל תמונות) מועתק לשרת כגיבוי, ושינויים
//    שנשמרו בעבר רק במכשיר מוצעים להעלאה לשרת.
//  * קובץ הקטלוג באתר (klil-catalog-data.js) נשאר כבסיס וגיבוי.
// נטען אחרי klil-app-core.js ומשתמש בפונקציות הגלובליות שלו.
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilCatalogSync && window.KlilCatalogSync.__init) return;

    var TOKEN_ADMIN = 'klil_auth_admin_token_v1';
    var LOCAL_KEY = 'klil_golan_profile_edits_v3';
    var SINCE_KEY = 'klil_catalog_since_v1';
    var PENDING_KEY = 'klil_catalog_pending_v1';
    var MIGRATED_KEY = 'klil_catalog_migrated_v1';
    var SNAPSHOT_KEY = 'klil_catalog_premigration_v1';
    var POLL_MS = 20000;

    var st = { pulling: false, applyingFromServer: false, seeded: false, lastError: '', lastPullOk: null, firstPullDone: false };

    // ---------- עזרים ----------
    function lsGet(k, fb) { try { var r = window.localStorage.getItem(k); return r ? JSON.parse(r) : fb; } catch (e) { return fb; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
    function token() {
        try { var v = window.sessionStorage.getItem(TOKEN_ADMIN); if (v) return v; } catch (e) {}
        try { var w = window.localStorage.getItem(TOKEN_ADMIN); if (w) return w; } catch (e) {}
        return '';
    }
    function client() { return window.supabaseClient || null; }
    function toast(msg, type) { try { if (typeof showToast === 'function') showToast(msg, type || 'info'); } catch (e) {} }
    function canManage() {
        try { return typeof currentAdminCanManageProfiles === 'function' && currentAdminCanManageProfiles() && !!token(); } catch (e) { return false; }
    }
    function readLocalMap() {
        try {
            if (typeof getSavedProfileEditsMap === 'function') {
                var m = getSavedProfileEditsMap();
                return { edits: (m && m.edits) || {}, deleted: Array.isArray(m && m.deleted) ? m.deleted.map(String) : [] };
            }
        } catch (e) {}
        var raw = lsGet(LOCAL_KEY, null);
        return { edits: (raw && raw.edits) || {}, deleted: Array.isArray(raw && raw.deleted) ? raw.deleted.map(String) : [] };
    }
    // שדות שמשנים את הפרופיל בפועל (להשוואה)
    function sig(d) {
        if (!d) return '';
        return JSON.stringify([String(d.id || ''), d.desc || '', d.cat || '', String(d.weight || ''), d.catName || '',
            d.customImgUrl || '', d.customImgData ? String(d.customImgData).length + ':' + String(d.customImgData).slice(-40) : '', !!d.useOrigImg]);
    }
    async function rpc(name, args) {
        var c = client();
        if (!c || typeof c.rpc !== 'function') return { ok: false, reason: 'no-client' };
        try {
            var res = await c.rpc(name, args || {});
            if (res.error) {
                var msg = String(res.error.message || res.error.code || res.error);
                if (/could not find the function|pgrst202/i.test(msg)) return { ok: false, reason: 'no-sql' };
                return { ok: false, reason: msg, network: /fetch|network|failed/i.test(msg) };
            }
            return res.data || { ok: false, reason: 'empty' };
        } catch (e) {
            return { ok: false, reason: String(e && e.message || e), network: true };
        }
    }

    // ---------- כתיבה מקומית ----------
    var origSave = null;
    function writeLocal(map) {
        st.applyingFromServer = true;
        try {
            if (origSave) origSave(map, true);
            else lsSet(LOCAL_KEY, map);
        } finally { st.applyingFromServer = false; }
    }
    function refreshUi() {
        try { if (typeof applySavedProfileEdits === 'function') applySavedProfileEdits(); } catch (e) {}
        try { if (typeof renderMgrProfileList === 'function') renderMgrProfileList(); } catch (e) {}
        try { if (typeof refreshFavoriteStarsUI === 'function') refreshFavoriteStarsUI(); } catch (e) {}
    }

    // ---------- תור שליחה ----------
    function pending() { return lsGet(PENDING_KEY, {}); }
    function setPending(p) { lsSet(PENDING_KEY, p); }
    async function flushPending() {
        var p = pending();
        var ids = Object.keys(p);
        if (!ids.length || !token()) return true;
        var rows = ids.map(function (id) { return p[id]; });
        var r = await rpc('klil_catalog_save', { p_token: token(), p: rows });
        if (r && r.ok) {
            var cur = pending();
            ids.forEach(function (id) { if (cur[id] && JSON.stringify(cur[id]) === JSON.stringify(p[id])) delete cur[id]; });
            setPending(cur);
            return true;
        }
        st.lastError = r && r.reason;
        if (r && (r.reason === 'auth' || r.reason === 'forbidden')) {
            toast(r.reason === 'forbidden'
                ? '🔒 אין לך הרשאה לשנות פרופילים. השינוי לא נשמר בשרת.'
                : '⚠️ החיבור כמנהל פג. צא והיכנס שוב כדי שהשינוי בפרופיל יישמר בשרת.', 'error');
        } else if (r && r.reason === 'no-sql') {
            toast('⚠️ סנכרון הפרופילים עוד לא הותקן בשרת. השינוי נשמר רק במכשיר הזה.', 'warning');
        } else {
            toast('⚠️ אין חיבור לשרת. השינוי בפרופיל נשמר במכשיר ויישלח אוטומטית כשהחיבור יחזור.', 'warning');
        }
        return false;
    }
    function queueRows(rows) {
        var p = pending();
        rows.forEach(function (r) { p[String(r.id)] = r; });
        setPending(p);
    }

    // ---------- יירוט שמירת פרופילים ----------
    function diffMaps(prev, next) {
        var rows = [];
        var pe = prev.edits || {}, ne = next.edits || {};
        var pd = new Set((prev.deleted || []).map(String)), nd = new Set((next.deleted || []).map(String));
        Object.keys(ne).forEach(function (id) {
            if (nd.has(String(id))) return;
            if (sig(ne[id]) !== sig(pe[id]) || pd.has(String(id))) rows.push({ id: String(id), data: ne[id], deleted: false });
        });
        nd.forEach(function (id) { if (!pd.has(id)) rows.push({ id: id, deleted: true }); });
        // עריכה שהוסרה בלי מחיקה = שינוי מספר פרופיל: המספר הישן לא קיים יותר
        Object.keys(pe).forEach(function (id) {
            if (!(id in ne) && !nd.has(String(id)) && !rows.some(function (r) { return r.id === String(id); })) {
                rows.push({ id: String(id), deleted: true });
            }
        });
        return rows;
    }
    function wrapSave() {
        if (typeof window.saveProfileEditsMap !== 'function' || window.saveProfileEditsMap.__klilCat) return;
        origSave = window.saveProfileEditsMap;
        var wrapped = function (mapObj, skipCloudPush) {
            var prev = readLocalMap();
            origSave(mapObj, true); // שמירה מקומית בלבד (הדחיפה הישנה לא עובדת)
            if (st.applyingFromServer || skipCloudPush) return;
            var rows = diffMaps(prev, mapObj || {});
            if (!rows.length) return;
            queueRows(rows);
            flushPending();
        };
        wrapped.__klilCat = true;
        window.saveProfileEditsMap = wrapped;
    }

    // ---------- העתקה ראשונית של הקטלוג לשרת (גיבוי כולל תמונות) ----------
    async function readPristineCatalog() {
        var src = '';
        try {
            var res = await fetch('klil-catalog-data.js', { cache: 'force-cache' });
            src = await res.text();
        } catch (e) { return []; }
        var m = src.match(/window\.__KLIL_CATALOG_HTML__\s*=\s*("[\s\S]*?");\s*$/m);
        if (!m) return [];
        var html = '';
        try { html = JSON.parse(m[1]); } catch (e) { return []; }
        var doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
        var out = [];
        doc.querySelectorAll('.category-section').forEach(function (sec) {
            var t = sec.querySelector('.category-title');
            var catName = t ? t.textContent.trim() : '';
            sec.querySelectorAll('.item-row').forEach(function (row) {
                var d = row.dataset || {};
                if (!d.id) return;
                var img = row.querySelector('.item-img') || row.querySelector('img');
                out.push({
                    id: String(d.id),
                    data: { id: String(d.id), desc: d.desc || '', cat: d.cat || '', weight: d.weight || '', catSecId: sec.id || '', catName: catName,
                        useOrigImg: false, customImgUrl: '', customImgData: '' },
                    img: img ? (img.getAttribute('src') || '') : ''
                });
            });
        });
        return out;
    }
    async function seedIfNeeded() {
        if (st.seeded || !canManage()) return;
        var status = await rpc('klil_catalog_backup_status', {});
        if (!status || !status.ok) return;
        var have = new Set((status.ids || []).map(String));
        var noImg = new Set((status.noImg || []).map(String));
        var pristine = await readPristineCatalog();
        if (!pristine.length) return;
        var todo = pristine.filter(function (r) { return !have.has(r.id) || noImg.has(r.id); });
        if (!todo.length) { st.seeded = true; return; }
        var inserted = 0;
        for (var i = 0; i < todo.length; i += 25) {
            var r = await rpc('klil_catalog_seed', { p_token: token(), p: todo.slice(i, i + 25) });
            if (!r || !r.ok) { st.lastError = r && r.reason; return; }
            inserted += r.inserted || 0;
        }
        st.seeded = true;
        if (inserted) toast('☁️ קטלוג הפרופילים (' + inserted + ' פרופילים ותמונות) הועתק לשרת.', 'success');
    }

    // ---------- העלאת שינויים ישנים שנשמרו רק במכשיר ----------
    function takeSnapshot() {
        // צילום של השינויים שבמכשיר לפני שהשרת דורס אותם, כדי להציע אותם למנהל
        if (lsGet(MIGRATED_KEY, false) || lsGet(SNAPSHOT_KEY, null)) return;
        var local = readLocalMap();
        if (Object.keys(local.edits).length || local.deleted.length) lsSet(SNAPSHOT_KEY, local);
        else lsSet(MIGRATED_KEY, true);
    }
    async function offerLocalMigration(serverMap) {
        if (lsGet(MIGRATED_KEY, false)) return;
        var snap = lsGet(SNAPSHOT_KEY, null);
        if (!snap) { lsSet(MIGRATED_KEY, true); return; }
        var local = { edits: snap.edits || {}, deleted: (snap.deleted || []).map(String) };
        var rows = [], lines = [];
        Object.keys(local.edits).forEach(function (id) {
            var d = local.edits[id];
            if (!d || local.deleted.indexOf(String(id)) !== -1) return;
            var s = serverMap.edits[id];
            if (sig(d) !== sig(s)) {
                rows.push({ id: String(id), data: d, deleted: false });
                lines.push('• #' + id + ' ' + (d.desc || '') + (s && String(s.weight) !== String(d.weight) ? ' (משקל ' + (s.weight || '-') + ' ← ' + (d.weight || '-') + ')' : ''));
            }
        });
        local.deleted.forEach(function (id) {
            if (serverMap.deleted.indexOf(String(id)) === -1) { rows.push({ id: String(id), deleted: true }); lines.push('• מחיקת פרופיל #' + id); }
        });
        if (!rows.length) { lsSet(MIGRATED_KEY, true); try { window.localStorage.removeItem(SNAPSHOT_KEY); } catch (e) {} return; }
        if (!canManage()) return; // רק מנהל יכול להחליט. במכשיר לקוח השרת קובע.
        var msg = 'נמצאו ' + rows.length + ' שינויים בפרופילים שנשמרו בעבר רק במכשיר הזה ולא הגיעו לשרת:\n\n' +
            lines.slice(0, 15).join('\n') + (lines.length > 15 ? '\n...ועוד ' + (lines.length - 15) : '') +
            '\n\nלהעלות אותם לשרת, כך שיופיעו בכל המכשירים?\n(ביטול = המכשיר יציג את מה שבשרת)';
        if (window.confirm(msg)) {
            queueRows(rows);
            var ok = await flushPending();
            if (ok) toast('✔️ השינויים הועלו לשרת ויופיעו בכל המכשירים.', 'success');
        }
        lsSet(MIGRATED_KEY, true);
        try { window.localStorage.removeItem(SNAPSHOT_KEY); } catch (e) {}
    }

    // ---------- משיכה מהשרת ----------
    function serverRowsToMap(rows) {
        var map = { edits: {}, deleted: [] };
        rows.forEach(function (r) {
            var id = String(r.id);
            if (r.deleted) { map.deleted.push(id); delete map.edits[id]; }
            else if (r.data && typeof r.data === 'object') { map.edits[id] = r.data; map.deleted = map.deleted.filter(function (x) { return x !== id; }); }
        });
        return map;
    }
    function overlayPending(map) {
        var p = pending();
        Object.keys(p).forEach(function (id) {
            var r = p[id];
            if (r.deleted) { delete map.edits[id]; if (map.deleted.indexOf(id) === -1) map.deleted.push(id); }
            else { map.edits[id] = r.data; map.deleted = map.deleted.filter(function (x) { return x !== id; }); }
        });
        return map;
    }
    async function pull(full) {
        if (st.pulling) return;
        st.pulling = true;
        try {
            await flushPending();
            var since = full ? null : lsGet(SINCE_KEY, null);
            var r = await rpc('klil_catalog_list', { p_since: since });
            if (r && r.ok && since && !st.serverNonEmpty) { since = null; r = await rpc('klil_catalog_list', { p_since: null }); }
            if (!r || !r.ok) { st.lastPullOk = false; st.lastError = r && r.reason; return; }
            st.lastPullOk = true;
            var rows = Array.isArray(r.rows) ? r.rows : [];
            var map;
            if (!since) {
                // משיכה מלאה: השרת קובע. אם השרת עוד ריק, לא נוגעים במה שבמכשיר.
                if (!rows.length) { lsSet(SINCE_KEY, null); return; }
                st.serverNonEmpty = true;
                map = overlayPending(serverRowsToMap(rows));
            } else {
                if (!rows.length) { lsSet(SINCE_KEY, shiftBack(r.now)); return; }
                var inc = serverRowsToMap(rows);
                map = readLocalMap();
                rows.forEach(function (row) {
                    var id = String(row.id);
                    if (row.deleted) { delete map.edits[id]; if (map.deleted.indexOf(id) === -1) map.deleted.push(id); }
                    else { map.edits[id] = inc.edits[id]; map.deleted = map.deleted.filter(function (x) { return x !== id; }); }
                });
                map = overlayPending(map);
            }
            var before = JSON.stringify(readLocalMap());
            writeLocal(map);
            lsSet(SINCE_KEY, shiftBack(r.now));
            if (JSON.stringify(readLocalMap()) !== before) refreshUi();
        } finally {
            st.firstPullDone = true;
            st.pulling = false;
        }
    }
    function shiftBack(iso) {
        // חפיפה של 10 שניות כדי לא לפספס שינוי שנשמר בדיוק באותו רגע
        try { return new Date(new Date(iso).getTime() - 10000).toISOString(); } catch (e) { return null; }
    }

    async function cycle(full) {
        try {
            if (canManage()) await seedIfNeeded();
            await pull(full);
            if (canManage() && st.lastPullOk && st.serverNonEmpty && !lsGet(MIGRATED_KEY, false)) {
                await offerLocalMigration(readLocalMap());
                if (Object.keys(pending()).length) await pull(false);
            }
        } catch (e) { st.lastError = String(e && e.message || e); }
    }

    // ---------- תיקון מונה "רשימת פרופילים (0)" ----------
    function wrapCount() {
        if (typeof window.renderMgrProfileList !== 'function' || window.renderMgrProfileList.__klilCat) return;
        var orig = window.renderMgrProfileList;
        var w = function () {
            var res = orig.apply(this, arguments);
            var btn = document.getElementById('mgrTabListBtn');
            var n = document.querySelectorAll('.item-row').length;
            if (btn && n === 0) btn.textContent = '📋 רשימת פרופילים';
            return res;
        };
        w.__klilCat = true;
        window.renderMgrProfileList = w;
    }
    // המונה מתעדכן לבד ברגע שהקטלוג נטען או משתנה, בלי לחכות ללחיצה על הלשונית
    var countTimer = null;
    function updateCount() {
        var btn = document.getElementById('mgrTabListBtn');
        if (!btn) return;
        var n = document.querySelectorAll('.item-row').length;
        var txt = n ? '📋 רשימת פרופילים (' + n + ')' : '📋 רשימת פרופילים';
        if (btn.textContent !== txt) btn.textContent = txt;
    }
    function scheduleCount() {
        if (countTimer) return;
        countTimer = setTimeout(function () { countTimer = null; updateCount(); }, 300);
    }
    function watchCount() {
        updateCount();
        try {
            new MutationObserver(function (muts) {
                for (var i = 0; i < muts.length; i++) {
                    var m = muts[i];
                    if (m.target && m.target.id === 'mgrTabListBtn') continue;
                    if (m.addedNodes.length || m.removedNodes.length) { scheduleCount(); return; }
                }
            }).observe(document.body, { childList: true, subtree: true });
        } catch (e) {}
        window.addEventListener('load', updateCount);
    }

    // ---------- הפעלה ----------
    var lastToken = '';
    function boot() {
        wrapSave();
        wrapCount();
        watchCount();
        takeSnapshot();
        // משיכה מלאה בכל טעינת דף: השרת הוא מקור האמת
        lsSet(SINCE_KEY, null);
        lastToken = token();
        cycle(true);
        setInterval(function () {
            if (document.hidden) return;
            var t = token();
            if (t && t !== lastToken) { lastToken = t; cycle(true); return; } // מנהל נכנס עכשיו
            lastToken = t;
            cycle(false);
        }, POLL_MS);
        document.addEventListener('visibilitychange', function () { if (!document.hidden) cycle(false); });
        window.addEventListener('online', function () { cycle(false); });
    }

    window.KlilCatalogSync = {
        __init: true,
        pull: function () { return cycle(true); },
        flush: flushPending,
        pending: pending,
        status: function () { return { lastError: st.lastError, lastPullOk: st.lastPullOk, seeded: st.seeded, pending: Object.keys(pending()).length }; },
        _diff: diffMaps,
        _readPristine: readPristineCatalog
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})(window, document);
