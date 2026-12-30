/* 26.12 (יורם): בכל מסך שבו שומרים שינוי, כפתור השמירה כחול כשיש שינוי, ולבן ונעול כשאין מה לשמור.
   קוד אחד לכל המסכים. כפתורי פעולה חד-פעמיים (שליחה, קליטה, אישור, שמור והדפס) לא נכללים כאן. */
(function () {
    'use strict';
    // הכפתורים שהכלל חל עליהם, לפי הפעולה שהם מפעילים. כפתור טופס הלקוח מטופל בקוד שלו (custSaveBtnPaint)
    var SELECTORS = [
        'button[onclick^="saveProfileFromForm("]',
        'button[onclick^="saveBasePriceTemplateFromModal("]',
        'button[onclick^="saveCustomerPricesFromModal("]',
        'button[onclick^="saveLargeOrderViewEditModal("]',
        'button[onclick^="saveSidebarInlineOrderEdit("]',
        'button[onclick^="saveAdminUserFromManager("]'
    ];
    var SEL = SELECTORS.join(',');
    var ROOT_SEL = '.mgr-form-card, .mgr-modal, [role=dialog], .mgr-modal-overlay, form, #mgrTabForm';
    var state = new WeakMap(); // root -> { base, key, touched }

    function injectCss() {
        if (document.getElementById('klilSaveRuleCss')) return;
        var st = document.createElement('style'); st.id = 'klilSaveRuleCss';
        // לפי מזהה ומחלקה, כדי לגבור על העיצוב הכללי שצובע כל כפתור בלבן
        st.textContent =
            'button.klil-sr-on,#profileManagerOverlay .mgr-modal-body button.klil-sr-on,.klil-classic-dlg button.klil-sr-on{background:#002060!important;background-image:none!important;color:#fff!important;border:1px solid #001540!important;cursor:pointer!important;opacity:1!important}' +
            'button.klil-sr-off,#profileManagerOverlay .mgr-modal-body button.klil-sr-off,.klil-classic-dlg button.klil-sr-off{background:#fff!important;background-image:none!important;color:#94a3b8!important;border:1.5px dashed #cbd5e1!important;cursor:not-allowed!important;opacity:1!important}';
        (document.head || document.documentElement).appendChild(st);
    }
    function rootOf(btn) { return btn.closest(ROOT_SEL) || btn.parentElement; }
    function fields(root) { return root.querySelectorAll('input, select, textarea'); }
    function snap(root) {
        var out = [];
        fields(root).forEach(function (el) {
            if (el.type === 'file' || el.type === 'button' || el.type === 'submit') return;
            var v = (el.type === 'checkbox' || el.type === 'radio') ? (el.checked ? '1' : '0') : String(el.value).trim();
            if (/^-?\d+(\.\d+)?$/.test(v)) v = String(Number(v)); // 0.1 ו-0.10 זהים
            out.push((el.id || el.name || '') + '=' + v);
        });
        return out.join('\u0001');
    }
    // רשומה אחרת בטופס (מזהה נסתר או הכפתור עצמו) = התחלה חדשה
    function keyOf(root) {
        var k = [];
        root.querySelectorAll('input[type=hidden], input[readonly], input:disabled').forEach(function (el) { k.push(el.id + '=' + el.value); });
        var h = root.querySelector('h2, h3, h4, .mgr-form-title, [id$="FormHeader"], [id$="FormTitle"]');
        if (h) k.push(h.textContent.replace(/\s+/g, ' ').trim());
        root.querySelectorAll(SEL).forEach(function (b) { k.push(b.getAttribute('onclick') || ''); });
        return k.join('|');
    }
    function buttonsIn(root) { return Array.prototype.slice.call(root.querySelectorAll(SEL)); }
    function paint(root) {
        var s = state.get(root);
        var on = !s || s.touched || (s.base !== null && snap(root) !== s.base);
        buttonsIn(root).forEach(function (b) {
            b.disabled = !on;
            b.classList.toggle('klil-sr-on', on);
            b.classList.toggle('klil-sr-off', !on);
            b.title = on ? 'יש שינוי שלא נשמר' : 'אין שינוי לשמור';
        });
    }
    // נקודת הבסיס: הערכים לפני שהמשתמש נוגע בטופס (מילוי של הקוד קורה לפני זה)
    function arm(root) {
        state.set(root, { base: snap(root), key: keyOf(root), touched: false });
        paint(root);
    }
    function ensure(root) {
        var s = state.get(root);
        if (!s || s.key !== keyOf(root)) arm(root);
    }
    // הצעת מחיר והזמנת רכש מחשבות "יש שינוי" בעצמן. כאן רק פותחים את הכפתור מיד כשמקלידים, לפני שהשדה נעזב
    function openOwnTracked(t) {
        ['klilQSaveBtn', 'klilPoSaveBtn'].forEach(function (id) {
            var b = document.getElementById(id);
            if (!b || !b.classList.contains('klil-sr-off')) return;
            var host = b.closest('#mgrTabQuotes, .u-dlg, [role=dialog], .mgr-modal-overlay, .po-save-bar') ;
            var area = b.closest('#mgrTabQuotes') || (b.closest('.po-save-bar') ? b.closest('.po-save-bar').parentElement : host);
            if (area && area.contains(t)) { b.disabled = false; b.classList.remove('klil-sr-off'); b.classList.add('klil-sr-on'); b.title = 'יש שינוי שלא נשמר'; }
        });
    }
    function onUserEdit(e) {
        var t = e.target; if (!t || !t.closest) return;
        if (e.type === 'input' && t.matches && t.matches('input, textarea, select')) openOwnTracked(t);
        var root = t.closest(ROOT_SEL); if (!root || !root.querySelector(SEL)) return;
        var s = state.get(root); if (!s) return;
        if (t.type === 'file') s.touched = true; // תמונה חדשה היא שינוי, גם אם אין לה ערך להשוואה
        paint(root);
    }
    function onFocus(e) {
        var t = e.target; if (!t || !t.closest) return;
        var root = t.closest(ROOT_SEL); if (!root || !root.querySelector(SEL)) return;
        ensure(root);
    }
    // לחיצה על כפתור אחר בטופס (בחירת צבע, הוספת שורה, צירוף מחירון) יכולה לשנות בלי שדה: אז הכפתור נפתח
    function onClick(e) {
        var t = e.target; if (!t || !t.closest) return;
        var b = t.closest('button, [role=button]'); if (!b) return;
        var root = b.closest(ROOT_SEL); if (!root || !root.querySelector(SEL)) return;
        if (b.matches(SEL)) {
            // אחרי שמירה: נקודת בסיס חדשה כשהשמירה הסתיימה
            setTimeout(function () { if (document.contains(root)) arm(root); }, 1200);
            return;
        }
        ensure(root);
        var s = state.get(root); if (s) { s.touched = true; paint(root); }
    }
    function scan(node) {
        if (!node || node.nodeType !== 1) return;
        var list = node.matches && node.matches(SEL) ? [node] : Array.prototype.slice.call(node.querySelectorAll ? node.querySelectorAll(SEL) : []);
        list.forEach(function (b) {
            var root = rootOf(b); if (!root) return;
            // הכפתור נוצר עכשיו (חלון שנפתח): נקודת בסיס אחרי שהקוד סיים למלא את השדות
            // 30.12: גם מיד, לפני שהחלון מצויר, כדי שהכפתור לא יחליף צבע וגודל אחרי שהחלון כבר נראה
            arm(root);
            setTimeout(function () { if (document.contains(root)) arm(root); }, 0);
        });
    }
    function start() {
        injectCss();
        document.addEventListener('input', onUserEdit, true);
        document.addEventListener('change', onUserEdit, true);
        document.addEventListener('focusin', onFocus, true);
        document.addEventListener('click', onClick, true);
        scan(document.body);
        try {
            new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(scan); }); })
                .observe(document.body, { childList: true, subtree: true });
        } catch (e) {}
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    window.KlilSaveRule = { arm: function (btn) { var r = btn && rootOf(btn); if (r) arm(r); }, selectors: SELECTORS };
})();
