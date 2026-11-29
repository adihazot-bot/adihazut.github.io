// =========================================================================
// klil-storage.js — מנוע שמירה וסנכרון מרוכז ונפרד מהמערכת (קליל גולן)
// מרכז את כל שמירת הנתונים במקום אחד מחוץ לקוד הממשק (index.html):
//   1. לקוחות וסיסמאות (customers)
//   2. משתמשי מנהל והרשאות (adminUsers)
//   3. הזמנות ורצף מספרי הזמנה (orders + orderSeq)
//   4. עריכות, הוספות ומחיקות פרופילים (profileEdits)
//   5. פרופילים מועדפים ללקוח (favorites)
//   6. יומן מעקב פעולות מנהלים (auditLog)
// =========================================================================
(function(window) {
    'use strict';

    if (window.KlilStorage && window.KlilStorage.__initialized) return;

    const STATE_CLOUD_TOPIC = 'klil_golan_master_state_sync_v2_8a3f9d12c4';
    const SUPABASE_STATE_TABLE = 'klil_app_state';
    const DEVICE_ID = 'dev_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36);

    const KEYS = {
        CUSTOMERS: 'klil_golan_customers_v4',
        ADMIN_USERS: 'klil_golan_admin_users_v3',
        ORDERS: 'klil_golan_orders_v5',
        ORDER_SEQ: 'klil_golan_order_seq_v5',
        PROFILE_EDITS: 'klil_golan_profile_edits_v3',
        FAVORITES: 'klil_golan_favorites_by_user_v1',
        AUDIT_LOG: 'klil_golan_admin_audit_log_v2',
        COLOR_SKUS: 'klil_golan_color_skus_v1'
    };

    let _stateEventSource = null;
    let _lastStatePollMs = 0;
    let _reconnectTimer = null;
    let _reconnectDelayMs = 3000;
    const _incomingStateChunks = {};
    const _seenPacketIds = new Set();

    function hasValidSupabaseClient() {
        const client = window.supabaseClient || null;
        if (!client) return null;
        try {
            const key = String(window.SUPABASE_ANON_KEY || client.supabaseKey || '');
            if (!key || key.includes('placeholder')) return null;
            return client;
        } catch (e) {
            return null;
        }
    }

    function safeJsonParse(str, fallback) {
        try {
            if (!str) return fallback;
            const parsed = JSON.parse(str);
            return (parsed !== null && parsed !== undefined) ? parsed : fallback;
        } catch (e) {
            return fallback;
        }
    }

    function readLocalKey(key, fallback) {
        try {
            if (typeof window.safeGetStorage === 'function') {
                return safeJsonParse(window.safeGetStorage(key), fallback);
            }
            return safeJsonParse(window.localStorage.getItem(key), fallback);
        } catch (e) {
            return fallback;
        }
    }

    function writeLocalKey(key, value) {
        const str = (typeof value === 'string') ? value : JSON.stringify(value);
        try {
            if (typeof window.safeSetStorage === 'function') {
                window.safeSetStorage(key, str, false);
            } else {
                window.localStorage.setItem(key, str);
            }
        } catch (e) {}
    }

    // מיזוג בטוח ללא איבוד מידע של מערכי לקוחות, מנהלים, הזמנות ולוג
    function mergeArraysByKey(existingArr, incomingArr, keyFn, preferIncomingFn) {
        const map = new Map();
        (Array.isArray(existingArr) ? existingArr : []).forEach(item => {
            if (!item) return;
            const k = keyFn(item);
            if (k) map.set(k, item);
        });
        (Array.isArray(incomingArr) ? incomingArr : []).forEach(item => {
            if (!item) return;
            const k = keyFn(item);
            if (!k) return;
            if (!map.has(k)) {
                map.set(k, item);
            } else {
                const cur = map.get(k);
                if (typeof preferIncomingFn === 'function' ? preferIncomingFn(cur, item) : true) {
                    map.set(k, { ...cur, ...item });
                }
            }
        });
        return Array.from(map.values());
    }

    function applyIncomingStateBundle(bundle, sourceLabel) {
        if (!bundle || typeof bundle !== 'object') return false;
        let changed = false;

        // 1. משתמשי מנהל (adminUsers)
        if (Array.isArray(bundle.adminUsers) && bundle.adminUsers.length > 0) {
            const cur = readLocalKey(KEYS.ADMIN_USERS, []);
            const merged = mergeArraysByKey(
                cur,
                bundle.adminUsers,
                a => String(a.username || '').trim().toLowerCase(),
                (curItem, incItem) => {
                    const tCur = Number(curItem._updatedAtMs) || 0;
                    const tInc = Number(incItem._updatedAtMs) || 0;
                    return tInc >= tCur;
                }
            );
            const oldJson = JSON.stringify(cur);
            const newJson = JSON.stringify(merged);
            if (oldJson !== newJson) {
                writeLocalKey(KEYS.ADMIN_USERS, newJson);
                changed = true;
            }
        }

        // 2. לקוחות וסיסמאות (customers) — עם הגנה מלאה על מחירונים קיימים
        if (Array.isArray(bundle.customers) && bundle.customers.length > 0) {
            const cur = readLocalKey(KEYS.CUSTOMERS, []);
            const mergePricesSafe = (p1, p2) => {
                const out = (p1 && typeof p1 === 'object') ? { ...p1 } : {};
                if (p2 && typeof p2 === 'object') {
                    Object.keys(p2).forEach(k => {
                        const v = p2[k];
                        if (v !== null && v !== undefined && v !== '' && !isNaN(Number(v))) {
                            out[k] = Number(v);
                        }
                    });
                }
                return out;
            };
            const merged = mergeArraysByKey(
                cur,
                bundle.customers,
                c => String(c.username || '').trim().toLowerCase(),
                (curItem, incItem) => {
                    const tCur = Number(curItem._updatedAtMs) || 0;
                    const tInc = Number(incItem._updatedAtMs) || 0;
                    return tInc >= tCur;
                }
            ).map(c => {
                const prev = (Array.isArray(cur) ? cur : []).find(x => x && String(x.username || '').trim().toLowerCase() === String(c.username || '').trim().toLowerCase());
                const inc = bundle.customers.find(x => x && String(x.username || '').trim().toLowerCase() === String(c.username || '').trim().toLowerCase());
                const tPrevPrice = Number((prev && (prev._pricesUpdatedAtMs || prev._updatedAtMs)) || 0);
                const tIncPrice = Number((inc && (inc._pricesUpdatedAtMs || inc._updatedAtMs)) || 0);
                const mergedPrices = (tPrevPrice > tIncPrice)
                    ? mergePricesSafe(inc && inc.prices, prev && prev.prices)
                    : mergePricesSafe(prev && prev.prices, inc && inc.prices);
                return {
                    ...c,
                    accountKey: c.accountKey || (prev && prev.accountKey) || (inc && inc.accountKey) || '',
                    sortCode: c.sortCode || (prev && prev.sortCode) || (inc && inc.sortCode) || '',
                    priceListRow: c.priceListRow || (prev && prev.priceListRow) || (inc && inc.priceListRow) || null,
                    _pricesUpdatedAtMs: Math.max(tPrevPrice, tIncPrice),
                    prices: mergedPrices
                };
            });
            const oldJson = JSON.stringify(cur);
            const newJson = JSON.stringify(merged);
            if (oldJson !== newJson) {
                writeLocalKey(KEYS.CUSTOMERS, newJson);
                changed = true;
            }
        }

        // 3. הזמנות (orders) + מונה רץ (orderSeq)
        if (Array.isArray(bundle.orders) && bundle.orders.length > 0) {
            const cur = readLocalKey(KEYS.ORDERS, []);
            const merged = mergeArraysByKey(
                cur,
                bundle.orders,
                o => String(o.orderNumber || o.id || '').trim().toUpperCase(),
                (curItem, incItem) => {
                    const revCur = Number(curItem.revision) || 1;
                    const revInc = Number(incItem.revision) || 1;
                    const tCur = Number(curItem._updatedAtMs) || 0;
                    const tInc = Number(incItem._updatedAtMs) || 0;
                    return (revInc > revCur) || (tInc >= tCur);
                }
            ).sort((a, b) => (Number(b.orderSeq) || 0) - (Number(a.orderSeq) || 0));
            const oldJson = JSON.stringify(cur);
            const newJson = JSON.stringify(merged);
            if (oldJson !== newJson) {
                writeLocalKey(KEYS.ORDERS, newJson);
                changed = true;
            }
        }
        if (bundle.orderSeq) {
            const curSeq = parseInt(readLocalKey(KEYS.ORDER_SEQ, '1004'), 10) || 1004;
            const incSeq = parseInt(bundle.orderSeq, 10) || 1004;
            if (incSeq > curSeq) {
                writeLocalKey(KEYS.ORDER_SEQ, String(incSeq));
                changed = true;
            }
        }

        // 4. עריכות והוספות פרופילים (profileEdits)
        if (bundle.profileEdits && typeof bundle.profileEdits === 'object') {
            const cur = readLocalKey(KEYS.PROFILE_EDITS, { edits: {}, deleted: [] });
            const mergedEdits = { ...(cur.edits || {}), ...(bundle.profileEdits.edits || {}) };
            const mergedDeleted = Array.from(new Set([...(cur.deleted || []), ...(bundle.profileEdits.deleted || [])]));
            const mergedObj = { edits: mergedEdits, deleted: mergedDeleted };
            if (JSON.stringify(cur) !== JSON.stringify(mergedObj)) {
                writeLocalKey(KEYS.PROFILE_EDITS, JSON.stringify(mergedObj));
                changed = true;
            }
        }

        // 5. מועדפים (favorites)
        if (bundle.favorites && typeof bundle.favorites === 'object') {
            const cur = readLocalKey(KEYS.FAVORITES, {});
            const merged = { ...cur, ...bundle.favorites };
            if (JSON.stringify(cur) !== JSON.stringify(merged)) {
                writeLocalKey(KEYS.FAVORITES, JSON.stringify(merged));
                changed = true;
            }
        }

        // 6. יומן פעולות (auditLog)
        if (Array.isArray(bundle.auditLog) && bundle.auditLog.length > 0) {
            const cur = readLocalKey(KEYS.AUDIT_LOG, []);
            const merged = mergeArraysByKey(
                cur,
                bundle.auditLog,
                l => String(l.id || l.timestamp || ''),
                () => false
            ).slice(0, 500);
            if (JSON.stringify(cur) !== JSON.stringify(merged)) {
                writeLocalKey(KEYS.AUDIT_LOG, JSON.stringify(merged));
                changed = true;
            }
        }

        // 7. מק"טי צבעים מותאמים (colorSkus)
        if (Array.isArray(bundle.colorSkus) && bundle.colorSkus.length > 0) {
            const cur = readLocalKey(KEYS.COLOR_SKUS, null);
            if (JSON.stringify(cur) !== JSON.stringify(bundle.colorSkus)) {
                writeLocalKey(KEYS.COLOR_SKUS, JSON.stringify(bundle.colorSkus));
                changed = true;
            }
        }

        if (changed && typeof window.__onKlilStorageCloudSynced === 'function') {
            try { window.__onKlilStorageCloudSynced(sourceLabel || 'cloud'); } catch (e) {}
        }
        return changed;
    }

    function applyCloudStatePacket(pkt) {
        if (!pkt || typeof pkt !== 'object') return false;

        if (pkt.op === 'chunk' && pkt.groupId) {
            const g = _incomingStateChunks[pkt.groupId] || { total: pkt.total, parts: {} };
            g.parts[pkt.idx] = pkt.data;
            _incomingStateChunks[pkt.groupId] = g;
            if (Object.keys(g.parts).length === g.total) {
                let joined = '';
                for (let i = 0; i < g.total; i++) joined += (g.parts[i] || '');
                delete _incomingStateChunks[pkt.groupId];
                try {
                    const fullPkt = JSON.parse(joined);
                    return applyCloudStatePacket(fullPkt);
                } catch (e) {
                    return false;
                }
            }
            return false;
        }

        if (pkt.pktId) {
            if (_seenPacketIds.has(pkt.pktId)) return false;
            _seenPacketIds.add(pkt.pktId);
            if (_seenPacketIds.size > 500) {
                const first = _seenPacketIds.values().next().value;
                _seenPacketIds.delete(first);
            }
        }

        if (pkt.deviceId && pkt.deviceId === DEVICE_ID) {
            return false;
        }

        if (pkt.op === 'state_patch' && pkt.data) {
            return applyIncomingStateBundle(pkt.data, 'cloud_live');
        }
        return false;
    }

    async function publishStatePacketToCloud(dataBundle) {
        const pkt = {
            op: 'state_patch',
            pktId: 'sp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
            deviceId: DEVICE_ID,
            ts: Date.now(),
            data: dataBundle
        };
        _seenPacketIds.add(pkt.pktId);

        // 1. שמירה ל-Supabase (אם מוגדר מפתח תקין)
        const client = hasValidSupabaseClient();
        if (client) {
            try {
                const stateKeys = Object.keys(dataBundle);
                for (let i = 0; i < stateKeys.length; i++) {
                    const k = stateKeys[i];
                    await client.from(SUPABASE_STATE_TABLE).upsert({
                        state_key: k,
                        state_value: dataBundle[k],
                        updated_at: new Date().toISOString()
                    }, { onConflict: 'state_key' });
                }
            } catch (e) {}
        }

        // 2. שידור ענן חי בין מכשירים (ntfy.sh) עם פיצול אוטומטי לחבילות
        try {
            const rawJson = JSON.stringify(pkt);
            if (rawJson.length <= 3200) {
                await fetch('https://ntfy.sh/' + STATE_CLOUD_TOPIC, {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
                    body: rawJson
                });
            } else {
                const chunkSize = 2800;
                const total = Math.ceil(rawJson.length / chunkSize);
                const groupId = 'st_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
                for (let i = 0; i < total; i++) {
                    await fetch('https://ntfy.sh/' + STATE_CLOUD_TOPIC, {
                        method: 'POST',
                        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
                        body: JSON.stringify({
                            op: 'chunk',
                            groupId: groupId,
                            idx: i,
                            total: total,
                            data: rawJson.slice(i * chunkSize, (i + 1) * chunkSize)
                        })
                    });
                }
            }
        } catch (e) {}
    }

    async function pullAllFromCloud(forceNow) {
        const now = Date.now();
        if (!forceNow && (now - _lastStatePollMs < 4000)) return false;
        _lastStatePollMs = now;
        let anyChanged = false;

        // 1. משיכה מ-Supabase אם מוגדר מפתח תקין
        const client = hasValidSupabaseClient();
        if (client) {
            try {
                const { data: rows, error } = await client.from(SUPABASE_STATE_TABLE).select('*');
                if (!error && Array.isArray(rows) && rows.length > 0) {
                    const bundle = {};
                    rows.forEach(r => {
                        if (r && r.state_key) bundle[r.state_key] = r.state_value;
                    });
                    if (applyIncomingStateBundle(bundle, 'supabase_state')) {
                        anyChanged = true;
                    }
                }
            } catch (e) {}
        }

        // 2. משיכה מערוץ הסנכרון החי (עובד תמיד בין מחשבים וטלפונים!)
        try {
            const res = await fetch('https://ntfy.sh/' + STATE_CLOUD_TOPIC + '/json?poll=1&since=72h', {
                method: 'GET',
                cache: 'no-store'
            });
            if (res.ok) {
                const txt = await res.text();
                if (txt) {
                    const lines = txt.trim().split(String.fromCharCode(10));
                    for (let i = 0; i < lines.length; i++) {
                        try {
                            const ev = JSON.parse(lines[i]);
                            if (ev && ev.event === 'message' && ev.message) {
                                const pkt = JSON.parse(ev.message);
                                if (applyCloudStatePacket(pkt)) anyChanged = true;
                            }
                        } catch (errLine) {}
                    }
                }
            }
        } catch (e) {}

        return anyChanged;
    }

    function scheduleReconnect() {
        if (_reconnectTimer) return;
        _reconnectTimer = setTimeout(() => {
            _reconnectTimer = null;
            startRealtimeStream(true);
        }, _reconnectDelayMs);
        _reconnectDelayMs = Math.min(30000, _reconnectDelayMs * 2);
    }

    function startRealtimeStream(forceRestart) {
        if (typeof window.EventSource !== 'function') return;
        if (_stateEventSource && !forceRestart) {
            if (_stateEventSource.readyState === 0 || _stateEventSource.readyState === 1) return;
        }
        if (_stateEventSource) {
            try { _stateEventSource.close(); } catch (e) {}
            _stateEventSource = null;
        }
        try {
            const es = new window.EventSource('https://ntfy.sh/' + STATE_CLOUD_TOPIC + '/sse?since=12h');
            es.onopen = function() {
                _reconnectDelayMs = 3000;
            };
            es.onmessage = function(ev) {
                try {
                    const parsedEv = JSON.parse(ev.data);
                    if (parsedEv && parsedEv.event === 'message' && parsedEv.message) {
                        const pkt = JSON.parse(parsedEv.message);
                        applyCloudStatePacket(pkt);
                    }
                } catch (e) {}
            };
            es.onerror = function() {
                try { es.close(); } catch (e) {}
                _stateEventSource = null;
                scheduleReconnect();
            };
            _stateEventSource = es;
        } catch (e) {
            scheduleReconnect();
        }
    }

    function pushEntity(entityName, value, extraFields) {
        const bundle = {};
        bundle[entityName] = value;
        if (extraFields && typeof extraFields === 'object') {
            Object.keys(extraFields).forEach(k => { bundle[k] = extraFields[k]; });
        }
        return publishStatePacketToCloud(bundle);
    }

    function pushFullSnapshot() {
        const bundle = {
            adminUsers: readLocalKey(KEYS.ADMIN_USERS, []),
            customers: readLocalKey(KEYS.CUSTOMERS, []),
            orders: readLocalKey(KEYS.ORDERS, []),
            orderSeq: readLocalKey(KEYS.ORDER_SEQ, '1004'),
            profileEdits: readLocalKey(KEYS.PROFILE_EDITS, { edits: {}, deleted: [] }),
            favorites: readLocalKey(KEYS.FAVORITES, {}),
            auditLog: readLocalKey(KEYS.AUDIT_LOG, []),
            colorSkus: readLocalKey(KEYS.COLOR_SKUS, null)
        };
        return publishStatePacketToCloud(bundle);
    }

    setInterval(function() { if (!document.hidden) pullAllFromCloud(false); }, 4000);

    window.KlilStorage = {
        __initialized: true,
        KEYS: KEYS,
        DEVICE_ID: DEVICE_ID,
        pushEntity: pushEntity,
        pushFullSnapshot: pushFullSnapshot,
        pullAllFromCloud: pullAllFromCloud,
        startRealtimeStream: startRealtimeStream,
        hasValidSupabaseClient: hasValidSupabaseClient
    };

    document.addEventListener('visibilitychange', function() {
        if (!document.hidden) {
            startRealtimeStream(false);
            pullAllFromCloud(false);
        }
    });
    window.addEventListener('online', function() {
        startRealtimeStream(true);
        pullAllFromCloud(true);
    });

    setTimeout(() => { startRealtimeStream(false); }, 900);
    setTimeout(() => {
        const ae = document.activeElement;
        if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) {
            setTimeout(() => { pullAllFromCloud(true); }, 1200);
        } else {
            pullAllFromCloud(true);
        }
    }, 1200);
})(window);
