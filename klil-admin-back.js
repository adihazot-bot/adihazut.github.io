// 26.12 (יורם: "אם אני הולך אחורה, אז הוא אמור להוציא אותי לפרופילים"): "חזור" של הדפדפן בתוך מרכז הניהול.
// חלון פתוח נסגר קודם (חלונות הרכש ו"בדיקת מלאי" מטופלים ב-klil-purchase.js). אחר כך "חזור" מחזיר למסך הקודם בתוך מרכז הניהול,
// ורק מהמסך הראשון יוצאים ממרכז הניהול, כמו היום. צד הלקוח לא משתנה: כל זה פועל רק כשמרכז הניהול פתוח.
(function () {
    'use strict';
    var MAIN_TAB = 'customers', ENTRY_TO_MAIN = true;
    var basePushed = true, autoOpening = false;
    var stack = [], restoring = false, formSnap = null, scrolls = {};
    function body() { return document.querySelector('#profileManagerOverlay > .mgr-modal > .mgr-modal-body'); }
    function signedIn() { try { return typeof isAdminAuthenticated === 'undefined' || !!isAdminAuthenticated; } catch (e) { return true; } }
    window.__klilIgnorePops = window.__klilIgnorePops || 0;
    function ov() { var o = document.getElementById('profileManagerOverlay'); return !!(o && o.style.display && o.style.display !== 'none'); }
    function push(tag) { try { window.history.pushState({ klilAdmin: tag, ts: Date.now() }, ''); } catch (e) {} }
    function snapForm() {
        var f = document.getElementById('mgrTabForm'); if (!f) return '';
        return Array.prototype.map.call(f.querySelectorAll('input,select,textarea'), function (el) {
            return el.type === 'file' ? (el.files && el.files.length ? 'f' : '') : (el.type === 'checkbox' || el.type === 'radio') ? (el.checked ? '1' : '0') : el.value;
        }).join('\u0001');
    }
    function formDirty() { return stack[stack.length - 1] === 'form' && formSnap != null && snapForm() !== formSnap; }
    function afterSwitch(tab) { if (tab === 'form') setTimeout(function () { formSnap = snapForm(); }, 0); else formSnap = null; }

    function wrapSwitch() {
        var cur = window.switchMgrTab;
        if (typeof cur !== 'function' || cur.__klilBack) return;
        var w = function (tab) {
            var wasOpen = stack.length > 0 && ov();
            try { var b0 = body(); if (wasOpen && b0) scrolls[stack[stack.length - 1]] = b0.scrollTop; } catch (e) {}
            var r = cur.apply(this, arguments);
            try {
                if (!restoring && ov()) {
                    if (!wasOpen) { stack = [tab]; basePushed = !autoOpening; if (basePushed) push(tab); }
                    else if (stack[stack.length - 1] !== tab) {
                        // חזרה למסך שהיה רגע לפני (למשל "ביטול וחזרה" מכרטיס הפרופיל) נחשבת צעד אחורה, לא צעד חדש
                        if (stack.length > 1 && stack[stack.length - 2] === tab) { stack.pop(); }
                        else { stack.push(tab); push(tab); }
                    }
                }
                afterSwitch(tab);
            } catch (e) {}
            return r;
        };
        Object.keys(cur).forEach(function (k) { try { w[k] = cur[k]; } catch (e) {} });
        w.__klilBack = true;
        window.switchMgrTab = w;
    }
    function wrapOpen() {
        var cur = window.openProfileManager;
        if (typeof cur !== 'function' || cur.__klilBack) return;
        // כל פתיחה של מרכז הניהול מתחילה רשימת צעדים חדשה (גם אם הקודמת נסגרה בלי הכפתור, למשל ביציאה מהחשבון)
        var w = function (tab) {
            if (!ov()) { stack = []; scrolls = {}; formSnap = null; }
            // 26.12 (יורם): הכניסה למרכז הניהול נוחתת על המסך הראשי, "לקוחות". רענון הדף עדיין חוזר למסך האחרון (klil-admin-nav.js)
            if (ENTRY_TO_MAIN && tab === 'orders') return cur.call(this, MAIN_TAB);
            return cur.apply(this, arguments);
        };
        Object.keys(cur).forEach(function (k) { try { w[k] = cur[k]; } catch (e) {} });
        w.__klilBack = true;
        window.openProfileManager = w;
    }
    function wrapClose() {
        var cur = window.closeProfileManager;
        if (typeof cur !== 'function' || cur.__klilBack) return;
        var w = function () {
            var n = stack.length - (basePushed ? 0 : 1); stack = []; formSnap = null;
            var r = cur.apply(this, arguments);
            // סגירה בכפתור: מורידים מההיסטוריה את הצעדים של מרכז הניהול, כדי שלא יהיו לחיצות "חזור" מתות אחר כך
            return r;
        };
        Object.keys(cur).forEach(function (k) { try { w[k] = cur[k]; } catch (e) {} });
        w.__klilBack = true;
        window.closeProfileManager = w;
    }

    window.addEventListener('popstate', function (e) {
        if (window.__klilIgnorePops > 0) { window.__klilIgnorePops--; e.stopImmediatePropagation(); return; }
        if (!ov()) { stack = []; return; }
        // 27.12 (יורם: "עובר לאיזה חלון ישן ואז קופץ חזרה ללקוחות"): מנהל מחובר עם מרכז הניהול פתוח, בלי רשימת מסכים:
        // לא נותנים ל"חזור" להגיע למאזין הכללי, שסוגר את מרכז הניהול ומראה לרגע את מסך הפתיחה. מביאים למסך הראשי
        if (!stack.length) {
            if (signedIn() && skipWelcome()) { e.stopImmediatePropagation(); goMain(); }
            return;
        }
        // אחרי יציאה מהחשבון "חזור" לא פותח שוב מסך של מנהל
        if (!signedIn()) { stack = []; formSnap = null; return; }
        if (stack.length > 1) {
            e.stopImmediatePropagation();
            if (formDirty() && !window.confirm('יש שינויים בכרטיס הפרופיל שלא נשמרו. לצאת בלי לשמור?')) { push('form'); return; }
            stack.pop();
            restoring = true;
            var to = stack[stack.length - 1];
            try { window.switchMgrTab(to); } finally { restoring = false; }
            // חוזרים לאותו מקום ברשימה
            if (scrolls[to] != null) { var y = scrolls[to]; setTimeout(function () { var b = body(); if (b) b.scrollTop = y; }, 0); }
            return;
        }
        // מנהל מחובר: "חזור" של הדפדפן במסך הראשון לא יוצא ממרכז הניהול ולא מהאתר. ממסך אחר הוא מביא למסך הראשי
        if (skipWelcome()) {
            e.stopImmediatePropagation();
            if (curTab() !== MAIN_TAB) {
                if (formDirty() && !window.confirm('יש שינויים בכרטיס הפרופיל שלא נשמרו. לצאת בלי לשמור?')) return;
                goMain();
            }
            return;
        }
        // המסך הראשון: יוצאים ממרכז הניהול כמו היום (המאזין הכללי סוגר אותו)
        if (formDirty() && !window.confirm('יש שינויים בכרטיס הפרופיל שלא נשמרו. לצאת בלי לשמור?')) { e.stopImmediatePropagation(); push('form'); return; }
        stack = []; formSnap = null;
    }, true);

    var tries = 0, t = setInterval(function () {
        wrapSwitch(); wrapClose(); wrapOpen();
        // עוטפים אחרים יכולים להתווסף אחרי הטעינה, אז בודקים שוב כמה שניות
        if (++tries > 40) clearInterval(t);
    }, 250);
    // 26.12 (יורם: "למה שלא יהיה חזור לאחור?" / "לא רוצה את הכפתור חזור למסך הראשי, אלא במקום"):
    // הכפתור למטה "חזור אחורה" עושה מה ש"חזור" של הדפדפן עושה. כשאין לאן לחזור הוא מביא למסך הראשי של הניהול,
    // ובמסך הראשי עצמו הוא לא מוצג. המסך הראשי, לפי יורם: מרכז הניהול כש"לקוחות" מסומן.
    var HEADER_TO_MAIN = true; // הכפתור "🔙 מסך ראשי" בכותרת מביא למסך הראשי של הניהול, ולא יוצא ממרכז הניהול
    function curTab() { return stack[stack.length - 1] || ''; }
    function winOpen() { return !!(document.getElementById('klilPurDlg') || document.getElementById('klilProfStat')); }
    function goBack() {
        // 26.12 (יורם: "הוא מוציא אותי החוצה לגמרי מהאתר"): הכפתור לא נוגע בהיסטוריה של הדפדפן בכלל.
        // הוא הולך רק לפי רשימת המסכים של אסקור, וכשאין לאן לחזור הוא מביא למסך הראשי
        var P = window.KlilPurchase;
        if (document.getElementById('klilProfStat')) { try { P.profileStatusClose(); } catch (e) {} paintBtn(); return; }
        if (document.getElementById('klilPurDlg')) { try { P.close(); } catch (e) {} paintBtn(); return; }
        if (stack.length > 1) {
            if (formDirty() && !window.confirm('יש שינויים בכרטיס הפרופיל שלא נשמרו. לצאת בלי לשמור?')) return;
            stack.pop();
            var to = stack[stack.length - 1];
            restoring = true;
            try { window.switchMgrTab(to); } finally { restoring = false; }
            afterSwitch(to);
            if (scrolls[to] != null) { var y = scrolls[to]; setTimeout(function () { var bd = body(); if (bd) bd.scrollTop = y; }, 0); }
            paintBtn();
            return;
        }
        if (curTab() !== MAIN_TAB) {
            if (formDirty() && !window.confirm('יש שינויים בכרטיס הפרופיל שלא נשמרו. לצאת בלי לשמור?')) return;
            goMain();
        }
    }
    function goMain() {
        // המסך הראשי, בלי לגעת בהיסטוריה של הדפדפן
        var P = window.KlilPurchase;
        try { if (document.getElementById('klilProfStat')) P.profileStatusClose(); } catch (e) {}
        try { if (document.getElementById('klilPurDlg')) P.close(); } catch (e) {}
        restoring = true;
        try { window.switchMgrTab(MAIN_TAB); } finally { restoring = false; }
        stack = [MAIN_TAB]; afterSwitch(MAIN_TAB); paintBtn();
    }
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
        b.style.display = (!winOpen() && stack.length <= 1 && curTab() === MAIN_TAB) ? 'none' : '';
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
    function autoOpen() {
        if (!skipWelcome() || ov() || autoOpening) return;
        if (!shown('welcome-screen') || shown('main-app')) return;
        if (Date.now() - loadedAt < 1500) return; // נותנים לאתר לטעון את המנהל המחובר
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
            stack = []; formSnap = null;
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
    window.KlilAdminBack = { back: goBack, main: goMain, _stack: function () { return stack.slice(); } };
})();
