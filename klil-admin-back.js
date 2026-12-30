// 26.12 (יורם: "אם אני הולך אחורה, אז הוא אמור להוציא אותי לפרופילים"): "חזור" בתוך מרכז הניהול.
// 27.12 (יורם: "אני מרגיש שאני מסתובב סביב הזנב"): "חזור", סגירת חלונות ורענון עברו לכלל אחד ב-klil-nav.js.
// כאן נשארו: הכניסה למרכז הניהול נוחתת על "לקוחות", הכפתורים "חזור אחורה" ו"מסך ראשי", כפתורי הכותרת,
// ומנהל מחובר לא רואה את מסך הפתיחה הישן. צד הלקוח לא משתנה.
(function () {
    'use strict';
    var MAIN_TAB = 'customers', ENTRY_TO_MAIN = true;
    var autoOpening = false;
    function ov() { var o = document.getElementById('profileManagerOverlay'); return !!(o && o.style.display && o.style.display !== 'none'); }
    function N() { return window.KlilNav || null; }
    function wrapOpen() {
        var cur = window.openProfileManager;
        if (typeof cur !== 'function' || cur.__klilBack) return;
        var w = function (tab) {
            // 26.12 (יורם): הכניסה למרכז הניהול נוחתת על המסך הראשי, "לקוחות". רענון חוזר למסך שהיית בו (klil-nav.js)
            if (ENTRY_TO_MAIN && tab === 'orders') return cur.call(this, MAIN_TAB);
            return cur.apply(this, arguments);
        };
        Object.keys(cur).forEach(function (k) { try { w[k] = cur[k]; } catch (e) {} });
        w.__klilBack = true;
        window.openProfileManager = w;
    }
    var tries = 0, t = setInterval(function () {
        wrapOpen();
        if (++tries > 40) clearInterval(t);
    }, 250);
    // 26.12 (יורם: "למה שלא יהיה חזור לאחור?" / "לא רוצה את הכפתור חזור למסך הראשי, אלא במקום"):
    // הכפתור למטה "חזור אחורה" עושה מה ש"חזור" של הדפדפן עושה, בלי לגעת בהיסטוריה של הדפדפן. במסך הראשי הוא לא מוצג.
    // המסך הראשי, לפי יורם: מרכז הניהול כש"לקוחות" מסומן.
    var HEADER_TO_MAIN = true; // הכפתור "🔙 מסך ראשי" בכותרת מביא למסך הראשי של הניהול, ולא יוצא ממרכז הניהול
    function goBack() { var n = N(); if (n) n.back(); paintBtn(); }
    function goMain() { var n = N(); if (n) n.main(); paintBtn(); }
    function footerBtn() {
        var f = document.querySelector('#profileManagerOverlay .mgr-modal-footer'); if (!f) return null;
        return f.querySelector('#klilAdminBackBtn') || f.querySelector('button[onclick="closeProfileManager()"]');
    }
    function paintBtn() {
        var b = footerBtn(); if (!b) return;
        if (b.id !== 'klilAdminBackBtn') {
            b.id = 'klilAdminBackBtn'; b.removeAttribute('onclick');
            b.onclick = function (e) { e.preventDefault(); goBack(); };
            b.innerHTML = '🔙 חזור אחורה'; b.title = 'מסך אחד אחורה, כמו "חזור" של הדפדפן';
        }
        var n = N();
        b.style.display = (n && n.atMain() && !n.windowOpen()) ? 'none' : '';
    }
    function fixHeader() {
        if (!HEADER_TO_MAIN) return;
        var o = document.getElementById('profileManagerOverlay'); if (!o) return;
        Array.prototype.forEach.call(o.querySelectorAll('button[onclick="closeProfileManager()"]'), function (b) {
            if (b.id === 'klilAdminBackBtn' || !/מסך ראשי/.test(b.textContent) || /חזור למסך הראשי/.test(b.textContent)) return;
            b.removeAttribute('onclick'); b.onclick = function (e) { e.preventDefault(); goMain(); };
        });
    }
    // 26.12 (יורם: "למה אני צריך את החלון הזה?"): מנהל מחובר לא רואה את מסך הפתיחה. אחרי כניסה, ואחרי רענון כשהוא מחובר,
    // הוא מגיע ישר למסך הראשי של הניהול. מי שלא מחובר, ולקוחות, רואים את מסך הפתיחה כמו היום.
    var SKIP_WELCOME = true;
    function realAdmin() { return document.body.classList.contains('admin-mode'); }
    function skipWelcome() { return SKIP_WELCOME && realAdmin(); }
    function shown(id) { var el = document.getElementById(id); return !!(el && el.style.display !== 'none' && getComputedStyle(el).display !== 'none'); }
    var loadedAt = Date.now();
    // כל הסקריפטים של הדף רצו (DOMContentLoaded): אפשר לפתוח את מרכז הניהול בלי לחכות לתמונות
    var domReady = document.readyState !== 'loading';
    if (!domReady) document.addEventListener('DOMContentLoaded', function () { domReady = true; setTimeout(function () { try { syncBoot(); autoOpen(); } catch (e) {} }, 0); });
    function autoOpen() {
        if (!skipWelcome() || ov() || autoOpening) return;
        if (!shown('welcome-screen') || shown('main-app')) return;
        // 30.12 (יורם: אחרי F5 "זה טען קצת"): במקום המתנה קבועה של 1.5 שניות, נפתח ברגע שהדף סיים להיטען והמנהל זוהה
        if (!domReady) return;
        if (typeof window.openProfileManager !== 'function') return;
        autoOpening = true;
        try { window.openProfileManager('orders'); } catch (e) {} finally { autoOpening = false; }
    }
    function addHeaderButtons() {
        if (!SKIP_WELCOME) return;
        var h = document.querySelector('#profileManagerOverlay .mgr-modal-header'); if (!h || document.getElementById('klilAdminLogoutBtn')) return;
        var st = 'background:rgba(255,255,255,0.10);color:#fff;border:1px solid rgba(255,255,255,0.35);padding:6px 12px;border-radius:8px;font-weight:bold;cursor:pointer;white-space:nowrap';
        var cat = document.createElement('button'); cat.type = 'button'; cat.id = 'klilAdminCatalogBtn'; cat.style.cssText = st;
        cat.textContent = '📘 הפקת קטלוג פרופילים (PDF)';
        cat.onclick = function () { if (typeof window.openCatalogModal === 'function') window.openCatalogModal(); };
        var out = document.createElement('button'); out.type = 'button'; out.id = 'klilAdminLogoutBtn'; out.style.cssText = st.replace('rgba(255,255,255,0.10)', '#c0392b');
        out.textContent = '🚪 התנתק / החלף משתמש';
        out.onclick = function () {
            try { if (typeof window.closeProfileManager === 'function') window.closeProfileManager(); } catch (e) {}
            try { if (typeof window.handleCustomerLogout === 'function') window.handleCustomerLogout(); } catch (e) {}
        };
        var row = h.querySelector('div[style*="flex-wrap"]') || h; row.appendChild(cat); row.appendChild(out);
    }
    function bootDone() { document.documentElement.classList.remove('klil-admin-boot'); }
    // 27.12 (יורם: "פתחתי דף נסתר... הוא קודם כל מראה לי את החלון הישן ואז את החדש"): מנהל מחובר לא רואה את מסך הפתיחה הישן
    // אף פעם, לא בטעינה, לא מיד אחרי כניסה עם שם משתמש וסיסמה, ולא אם מרכז הניהול נסגר לרגע. עד שמרכז הניהול עולה המסך נשאר ריק,
    // ומרכז הניהול נפתח מיד. אם הוא לא נפתח תוך 6 שניות, מסך הפתיחה חוזר, כדי שלא יישאר מסך ריק. לקוחות ומי שלא מחובר: בלי שינוי
    var waitTimer = null, gaveUp = false;
    // 27.12: מנהל שנשמר בדפדפן ועוד נטען לאט: לא חושפים את מסך הפתיחה אחרי 3 שניות (הסקריפט שבראש הדף מחליט אחרי 6)
    function savedAdmin() { try { var k = 'klil_auth_admin_token_v1'; return !!(window.sessionStorage.getItem(k) || window.localStorage.getItem(k)); } catch (e) { return false; } }
    function syncBoot() {
        var want = skipWelcome() && !ov() && !shown('main-app');
        if (!want) {
            if (waitTimer) { clearTimeout(waitTimer); waitTimer = null; }
            gaveUp = false;
            // נחשף רק כשמרכז הניהול פתוח. בזמן טעינה (עוד לא סומן כמנהל) מחליט הסקריפט שבראש הדף
            if (ov()) bootDone();
            return;
        }
        if (gaveUp) return;
        document.documentElement.classList.add('klil-admin-boot');
        // טעינה איטית: מחכים עד 20 שניות עם שורת "טוען". רק אם מרכז הניהול לא עלה עד אז, מסך הפתיחה חוזר
        if (!waitTimer) waitTimer = setTimeout(function () { waitTimer = null; if (!ov()) { gaveUp = true; bootDone(); } }, 20000);
        setTimeout(autoOpen, 0);
    }
    try {
        new MutationObserver(syncBoot).observe(document.body, { attributes: true, attributeFilter: ['class'] });
        var pmo = document.getElementById('profileManagerOverlay');
        if (pmo) new MutationObserver(syncBoot).observe(pmo, { attributes: true, attributeFilter: ['style'] });
    } catch (e) {}
    setInterval(function () {
        if (ov()) { bootDone(); paintBtn(); fixHeader(); addHeaderButtons(); }
        else { syncBoot(); autoOpen(); if (!skipWelcome() && !savedAdmin() && Date.now() - loadedAt > 3000) bootDone(); }
    }, 200);
    window.KlilAdminBack = { back: goBack, main: goMain };
})();
