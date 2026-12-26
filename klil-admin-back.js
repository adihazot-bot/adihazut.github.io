// 26.12 (יורם: "אם אני הולך אחורה, אז הוא אמור להוציא אותי לפרופילים"): "חזור" של הדפדפן בתוך מרכז הניהול.
// חלון פתוח נסגר קודם (חלונות הרכש ו"בדיקת מלאי" מטופלים ב-klil-purchase.js). אחר כך "חזור" מחזיר למסך הקודם בתוך מרכז הניהול,
// ורק מהמסך הראשון יוצאים ממרכז הניהול, כמו היום. צד הלקוח לא משתנה: כל זה פועל רק כשמרכז הניהול פתוח.
(function () {
    'use strict';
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
                    if (!wasOpen) { stack = [tab]; push(tab); }
                    else if (stack[stack.length - 1] !== tab) {
                        // חזרה למסך שהיה רגע לפני (למשל "ביטול וחזרה" מכרטיס הפרופיל) נחשבת צעד אחורה, לא צעד חדש
                        if (stack.length > 1 && stack[stack.length - 2] === tab) { stack.pop(); window.__klilIgnorePops++; try { window.history.back(); } catch (e) { window.__klilIgnorePops--; } }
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
        var w = function () { if (!ov()) { stack = []; scrolls = {}; formSnap = null; } return cur.apply(this, arguments); };
        Object.keys(cur).forEach(function (k) { try { w[k] = cur[k]; } catch (e) {} });
        w.__klilBack = true;
        window.openProfileManager = w;
    }
    function wrapClose() {
        var cur = window.closeProfileManager;
        if (typeof cur !== 'function' || cur.__klilBack) return;
        var w = function () {
            var n = stack.length; stack = []; formSnap = null;
            var r = cur.apply(this, arguments);
            // סגירה בכפתור: מורידים מההיסטוריה את הצעדים של מרכז הניהול, כדי שלא יהיו לחיצות "חזור" מתות אחר כך
            if (n > 0) { window.__klilIgnorePops++; try { window.history.go(-n); } catch (e) { window.__klilIgnorePops--; } }
            return r;
        };
        Object.keys(cur).forEach(function (k) { try { w[k] = cur[k]; } catch (e) {} });
        w.__klilBack = true;
        window.closeProfileManager = w;
    }

    window.addEventListener('popstate', function (e) {
        if (window.__klilIgnorePops > 0) { window.__klilIgnorePops--; e.stopImmediatePropagation(); return; }
        if (!ov() || !stack.length) { stack = []; return; }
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
        // המסך הראשון: יוצאים ממרכז הניהול כמו היום (המאזין הכללי סוגר אותו)
        if (formDirty() && !window.confirm('יש שינויים בכרטיס הפרופיל שלא נשמרו. לצאת בלי לשמור?')) { e.stopImmediatePropagation(); push('form'); return; }
        stack = []; formSnap = null;
    }, true);

    var tries = 0, t = setInterval(function () {
        wrapSwitch(); wrapClose(); wrapOpen();
        // עוטפים אחרים יכולים להתווסף אחרי הטעינה, אז בודקים שוב כמה שניות
        if (++tries > 40) clearInterval(t);
    }, 250);
    window.KlilAdminBack = { _stack: function () { return stack.slice(); } };
})();
