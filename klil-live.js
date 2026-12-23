/*
 * klil-live.js - עדכון חי במסך הניהול, בלי F5 (23.12, יורם: "בוודאי").
 * ----------------------------------------------------------------------
 * - כל כמה שניות, כשמסך הניהול פתוח והחלון גלוי, שואלים את השרת חתימה קטנה לכל רשימה
 *   (הזמנות, הצעות, תגובות לקוח, הזמנות רכש, תעודות צבע).
 * - רק רשימה שהחתימה שלה השתנתה נטענת מחדש, דרך פונקציית הטעינה של המסך עצמו.
 * - מסך שפתוחה בו עריכה (חלון הזמנת רכש, תעודת צבע, הצעה שלא נשמרה) לא נטען מחדש באמצע.
 *   הטעינה מחכה עד שהחלון נסגר, כדי לא למחוק מה שמקלידים.
 * - קריאה בלבד. לא משנה שום נתון.
 */
(function (window, document) {
    'use strict';
    if (window.KlilLive) return;
    var EVERY_MS = 6000;
    var last = null, busy = false, waiting = {};

    function token() { try { return window.sessionStorage.getItem('klil_auth_admin_token_v1') || window.localStorage.getItem('klil_auth_admin_token_v1') || ''; } catch (e) { return ''; } }
    function client() { return window.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null); }
    function adminOpen() {
        var o = document.getElementById('profileManagerOverlay');
        return !!(o && token() && window.getComputedStyle(o).display !== 'none');
    }
    // כל רשימה: איך טוענים אותה מחדש, ומתי לחכות
    var RELOAD = {
        orders: function () { var S = window.KlilSync; if (S && S.pullOrders) { S.pullOrders(); return true; } return false; },
        quotes: function () { var Q = window.KlilQuotes; if (Q && Q._liveRefresh) return Q._liveRefresh(); return false; },
        resp: function () { var Q = window.KlilQuotes; if (Q && Q._liveRefresh) return Q._liveRefresh(); return false; },
        pos: function () { var P = window.KlilPurchase; if (P && P._liveRefresh) return P._liveRefresh(); return false; },
        paint: function () { var G = window.KlilPaint; if (G && G._liveRefresh) return G._liveRefresh(); return false; }
    };
    async function tick() {
        if (busy || document.hidden || !adminOpen()) return;
        var c = client(); if (!c) return;
        busy = true;
        try {
            var r = (await c.rpc('klil_live_stamp', { p_token: token() })).data;
            if (!r || !r.ok) return;
            if (!last) { last = r; return; }
            Object.keys(RELOAD).forEach(function (k) {
                if (r[k] !== last[k] || waiting[k]) {
                    var done = false;
                    try { done = RELOAD[k]() !== false; } catch (e) { done = false; }
                    waiting[k] = !done;   // מסך עסוק: ננסה שוב בסבב הבא
                }
            });
            last = r;
        } catch (e) {
        } finally { busy = false; }
    }
    setInterval(tick, EVERY_MS);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(tick, 300); });
    window.KlilLive = { tick: tick, _state: function () { return { last: last, waiting: waiting }; } };
})(window, document);
