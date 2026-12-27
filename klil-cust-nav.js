// =========================================================================
// klil-cust-nav.js — 27.12 (יורם: "כמובן שזה יעבוד בדיוק אותו דבר"): אותו כלל ניווט של מרכז הניהול, בצד הלקוח.
// כלל אחד, במקום אחד בקוד, לכל המסכים והחלונות של הלקוח:
//   1. לחיצה בתפריט (ראשי, הצעות מחיר, הזמנות, מחירון, צ'אט, מסמכים) פותחת את המסך המלא שלו, וזה צעד חדש.
//   2. X, "סגור", "ביטול" או לחיצה בחוץ סוגרים רק את החלון, והלקוח נשאר בדיוק איפה שהיה. סגירה לא נוגעת בהיסטוריה.
//   3. "חזור" של הדפדפן או של הטלפון: צעד אחד אחורה, לפי הסדר. קודם החלון העליון (כמו ה-X שלו), אחר כך המסך הקודם.
//      במסך הראשון "חזור" לא יוצא מהמערכת ולא מחזיר לכניסה.
//   4. רענון (F5) נשאר באותו מסך. במסך ההזמנה: הסל חוזר מההזמנה הפתוחה שנשמרה בשרת (klil-order-draft.js).
// פועל רק כשלקוח מחובר (או מנהל ב"כנס למשתמש") ומרכז הניהול סגור. הסל לא מתרוקן אף פעם בגלל "חזור", X או רענון.
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilCustNav) return;

    var SID = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var PLACE_KEY = 'klil_custnav_place_v1';
    var seq = 0, curN = 0, busy = 0, wasOn = false, onSince = 0, unloading = false, savedTried = false;
    var S = [];                 // { t: 'scr', sig, n, scroll } או { t: 'win', w, el, n }
    var unknown = {}, events = [];
    var menuSeq = 0, menuSeen = 0;

    function note(s) { events.push(Date.now() % 100000 + ' ' + s); if (events.length > 60) events.shift(); }
    function byId(id) { return document.getElementById(id); }
    function vis(el) {
        if (!el || !el.isConnected) return false;
        if (el.style && el.style.display === 'none') return false;
        try { var cs = window.getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden'; } catch (e) { return true; }
    }
    function cust() { try { return (typeof currentLoggedCustomer !== 'undefined') ? currentLoggedCustomer : null; } catch (e) { return null; } }
    function P() { return window.KlilCustPortal || null; }
    function portalOn() { var p = byId('klilCustPortal'); return !!(p && p.classList.contains('kcp-on')); }
    function orderOn() { return vis(byId('main-app')); }
    function on() {
        var c = cust();
        if (!c || c.isAdmin) return false;
        if (document.body.classList.contains('admin-mode') && !c._impersonatedTab) return false;
        try { if (window.KlilNav && window.KlilNav.owns()) return false; } catch (e) {}
        return portalOn() || orderOn();
    }

    // ---------- החלונות של הלקוח ----------
    function call(name) { return function () { var f = window[name]; if (typeof f === 'function') f(); }; }
    function clickSel(sel) { return function (el) { var b = el.querySelector(sel); if (b) b.click(); }; }
    function pickerClose(el) {
        // בחירת תחום: "חזרה" לשלב הקודם בחלון, ובשלב הראשון "ביטול"
        var b = el.querySelector('button[data-v="back"],button[data-v="tiles"]') || el.querySelector('button[data-v="x"]');
        if (b) { b.click(); return; }
        closeByButton(el);
    }
    var WINDOWS = [
        { id: 'klilDelConfirm', name: 'אישור מחיקה', close: clickSel('.kd-no') },
        { id: 'klilRejectBox', name: 'סיבת דחיית הצעה' },
        { id: 'klilCamOverlay', name: 'מצלמה בצ׳אט' },
        { id: 'klilDraftAsk', name: 'הזמנות פתוחות (המשך / הזמנה חדשה)', close: clickSel('.kda-no') },
        { id: 'klilReviewOverlay', name: 'עריכה והסרת שורות בהזמנה', close: clickSel('.krv-x') },
        { id: 'excelModalOverlay', name: 'צפייה בהזמנה / טופס ההזמנה', close: call('closeExcelModal') },
        { id: 'largeOrderViewEditOverlay', name: 'צפייה ועריכת הזמנה', close: call('closeLargeOrderViewEditModal') },
        { id: 'klilCustQuoteView', name: 'צפייה בהצעת מחיר', close: function () { var p = P(); if (p && p.closeQuote) p.closeQuote(); } },
        { id: 'customerChatModalOverlay', name: 'צ׳אט מול מנהל ההזמנות', close: call('closeCustomerChatModal') },
        { id: 'myPriceListModalOverlay', name: 'המחירון שלי (פרגולות)' },
        { id: 'myOrdersModalOverlay', name: 'ההזמנות שלי (חלון ישן)', close: call('closeMyOrdersModal') },
        { id: 'customerPriorityQrModalOverlay', name: 'קוד כרטיס לקוח', close: call('closeCustomerPriorityQrModal') },
        { id: 'singleProfileQrModalOverlay', name: 'קוד פרופיל', close: call('closeSingleProfileQrModal') },
        { id: 'priorityQrModalOverlay', name: 'קוד הזמנה', close: call('closePriorityQrModal') },
        { sel: '.kdiv-ov', name: 'בחירת תחום / המחירון שלי (סיסטמות)', close: pickerClose },
        { sel: '.kan-ov', name: 'הודעה מהמנהל' },
        { id: 'klilSyncDiffOverlay', name: 'ההזמנות במסך עודכנו לפי השרת', close: function (el) { var b = Array.prototype.filter.call(el.querySelectorAll('button'), function (x) { return /הבנתי|סגור/.test(x.textContent || ''); })[0]; if (b) b.click(); else closeByButton(el); } },
        { mobileCart: true, name: 'הסל (בטלפון)', close: call('closeMobileCartDrawer') }
    ];
    // מסכים וחלונות של מרכז הניהול: לא שלנו
    var NOT_WINDOWS = ['profileManagerOverlay', 'klilCustPortal', 'welcome-screen', 'main-app', 'klilDraftBar', 'klilSyncDebug', 'adminImpersonationBanner',
        'activeOrderStatusBanner', 'footerBarRestorePill', 'footerTotalPricePill', 'globalColorCategoryPill', 'stickyGlobalColorWrap', 'toastContainer',
        'klilLoginArt', 'klilAgentBtn', 'adminLoginModalOverlay', 'mobileCartBackdrop', 'cart-section', 'mobileCartCloseBar', 'klilQCombo'];

    var X_RX = /^(?:✕|×|✖️?|❌|X|x)$/;
    function closeByButton(el) {
        var bs = el.querySelectorAll('button, [role=button]'), soft = null;
        for (var i = 0; i < bs.length; i++) {
            var b = bs[i];
            if (b.disabled || !vis(b)) continue;
            var t = (b.textContent || '').replace(/\s+/g, ' ').trim();
            if (X_RX.test(t) || /^(?:✕|×|✖️?)\s*(?:סגור|סגירה)$/.test(t) || b.getAttribute('aria-label') === 'סגור' || b.title === 'סגור') { b.click(); return; }
            var bare = t.replace(/^[^\u0590-\u05FFA-Za-z]+/, '').trim();
            if (!soft && /^(?:סגור|סגירה|ביטול|חזור|חזרה)$/.test(bare)) soft = b;
        }
        if (soft) { soft.click(); return; }
        try { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); } catch (e) {}
    }
    function winEls(w) {
        if (w.mobileCart) { var c = byId('cart-section'); return c && c.classList.contains('open') ? [c] : []; }
        if (w.id) { var el = byId(w.id); return el ? [el] : []; }
        return Array.prototype.slice.call(document.querySelectorAll(w.sel));
    }
    function winOpen(p) {
        if (p.w.mobileCart) { var c = byId('cart-section'); return !!(c && c.classList.contains('open')); }
        var el = p.w.id ? byId(p.w.id) : p.el;
        return vis(el);
    }
    function closeWin(p) {
        note('close ' + (p.w.id || p.w.sel || 'cart'));
        var el = p.w.mobileCart ? byId('cart-section') : (p.w.id ? byId(p.w.id) : p.el);
        if (p.w.close) { try { p.w.close(el); } catch (e) { note('close failed ' + e.message); } return; }
        if (el) closeByButton(el);
    }

    // ---------- המסך שמוצג ----------
    function searchText() { var s = byId('searchInput'); return s ? String(s.value || '').trim() : ''; }
    function scr() {
        if (portalOn()) {
            var ps = P() && P().state ? P().state() : {};
            var sec = ps.section || 'home';
            return { v: 'portal', sec: sec, tab: sec === 'orders' ? (ps.ordersTab || 'open') : '', s: '' };
        }
        if (orderOn()) return { v: 'order', sec: '', tab: '', s: searchText() ? 's' : '' };
        return { v: '', sec: '', tab: '', s: '' };
    }
    function same(a, b) { return !!(a && b && a.v === b.v && a.sec === b.sec && a.tab === b.tab && a.s === b.s); }
    function sigText(s) { return s ? [s.v, s.sec, s.tab, s.s].join('/') : ''; }
    function topScr() { for (var i = S.length - 1; i >= 0; i--) if (S[i].t === 'scr') return { p: S[i], i: i }; return null; }

    // ---------- היסטוריה ----------
    function pushEntry() { seq += 1; curN = seq; try { window.history.pushState({ kc: { s: SID, n: seq } }, ''); } catch (e) {} return seq; }
    function push(p) { p.n = pushEntry(); S.push(p); note('push ' + (p.t === 'scr' ? sigText(p.sig) : (p.w.id || p.w.sel || 'cart')) + ' #' + p.n); }

    // ---------- רענון ----------
    function userKey() { var c = cust(); return c ? String(c.username || c.id || '') : ''; }
    function savePlace() {
        if (!wasOn) return;
        var t = topScr(), sig = t ? t.p.sig : scr();
        if (!sig || !sig.v) return;
        var p = { u: userKey(), v: sig.v, sec: sig.sec, tab: sig.tab };
        if (sig.v === 'order') {
            try { p.edit = (typeof activeEditingOrderNumber !== 'undefined' && activeEditingOrderNumber) ? String(activeEditingOrderNumber) : ''; } catch (e) {}
            try { var d = window.KlilOrderDraft && window.KlilOrderDraft._st; p.draft = d && d.curId != null ? String(d.curId) : ''; } catch (e) {}
            try { var n = (typeof orderCart !== 'undefined' && Array.isArray(orderCart)) ? orderCart.length : 0; p.lines = n; } catch (e) {}
        }
        try { window.sessionStorage.setItem(PLACE_KEY, JSON.stringify(p)); } catch (e) {}
    }
    function readPlace() { try { return JSON.parse(window.sessionStorage.getItem(PLACE_KEY) || 'null'); } catch (e) { return null; } }
    function clearPlace() { try { window.sessionStorage.removeItem(PLACE_KEY); } catch (e) {} }
    window.addEventListener('pagehide', function () { savePlace(); unloading = true; });
    window.addEventListener('beforeunload', function () { savePlace(); unloading = true; });

    // ---------- תפריט ----------
    // לחיצה על כפתור בתפריט של הלקוח: תמיד צעד חדש, ומסך ההזמנות נפתח ברשימת ההזמנות הפתוחות
    document.addEventListener('click', function (ev) {
        var t = ev.target && ev.target.closest && ev.target.closest('#klilCustPortal [data-kcp-sec]');
        if (!t || !on()) return;
        menuSeq++;
        var p = P();
        if (p && p.setOrdersTab && t.getAttribute('data-kcp-sec') === 'orders') p.setOrdersTab('open');
    }, true);

    // ---------- מעקב ----------
    function scan() {
        if (busy) return;
        var now = on();
        if (!now) {
            if (wasOn) {
                wasOn = false; S = []; note('off');
                // יציאה מהחשבון: הכניסה הבאה מתחילה במסך הראשי. רענון וטעינה לא מוחקים
                if (!unloading && !cust() && Date.now() - onSince > 4000) clearPlace();
            }
            return;
        }
        if (!wasOn) {
            wasOn = true; onSince = Date.now();
            S = [{ t: 'scr', sig: scr(), n: 0 }];
            curN = 0;
            pushEntry();   // צעד בסיס: "חזור" ראשון נשאר במערכת
            note('on ' + sigText(S[0].sig));
            restoreSaved();
            return;
        }
        var cur = scr(), top = topScr();
        var byMenu = menuSeq !== menuSeen; menuSeen = menuSeq;
        if (cur.v && top && !same(cur, top.p.sig)) {
            var below = null;
            for (var j = top.i - 1; j >= 0; j--) if (S[j].t === 'scr') { below = S[j]; break; }
            if (!byMenu && below && top.i === S.length - 1 && top.i > 0 && same(cur, below.sig)) {
                // חזרה בתוך המסך (למשל "חזרה למסך הראשי", ניקוי החיפוש): צעד אחורה, לא צעד חדש
                S.splice(top.i, 1); note('in-page back to ' + sigText(cur));
            } else {
                top.p.scroll = window.scrollY;
                push({ t: 'scr', sig: cur });
            }
            savePlace();
        }
        // חלונות שנסגרו בדרך שלהם: יורדים מהרשימה, בלי לגעת בהיסטוריה
        for (var i = S.length - 1; i > 0; i--) {
            var p = S[i];
            if (p.t !== 'win') continue;
            if (p.w.id) { var el2 = byId(p.w.id); if (vis(el2)) { p.el = el2; continue; } }
            else if (winOpen(p)) continue;
            S.splice(i, 1); note('closed ' + (p.w.id || p.w.sel || 'cart'));
        }
        // חלונות שנפתחו
        WINDOWS.forEach(function (w) {
            winEls(w).forEach(function (el) {
                if (!w.mobileCart && !vis(el)) return;
                for (var k = 1; k < S.length; k++) if (S[k].t === 'win' && (S[k].el === el || ((w.id || w.mobileCart) && S[k].w === w))) return;
                push({ t: 'win', w: w, el: el });
            });
        });
    }

    // ---------- "חזור": צעד אחד ----------
    function showOrderScreen() {
        var p = P();
        if (portalOn() && p && p.hide) p.hide();
        var ma = byId('main-app'), ws = byId('welcome-screen');
        if (ma && !vis(ma)) {
            if (ws) ws.style.display = 'none';
            ma.style.display = 'block';
            try { if (typeof updateActiveOrderBanner === 'function') updateActiveOrderBanner(); } catch (e) {}
            try { if (typeof renderCart === 'function') renderCart(); } catch (e) {}
            try { if (typeof renderInlineOrdersPanel === 'function') renderInlineOrdersPanel(); } catch (e) {}
        }
    }
    function restore(t) {
        var cur = scr(), p = P();
        if (t.v === 'portal') {
            // מסך ההזמנה -> המסך הראשי: הסל נשאר (נשמר גם בשרת כהזמנה פתוחה)
            if (cur.v === 'order' && typeof window.goBackToWelcomeScreen === 'function') window.goBackToWelcomeScreen();
            if (p && p.show && !portalOn()) p.show();
            if (p && p.state && p.go && p.state().section !== t.sec) p.go(t.sec, true);
            if (p && p.setOrdersTab && t.sec === 'orders' && t.tab) p.setOrdersTab(t.tab);
            return;
        }
        if (t.v === 'order') {
            showOrderScreen();
            if (!t.s && searchText()) {
                var si = byId('searchInput');
                if (si) { si.value = ''; try { if (typeof window.filterItems === 'function') window.filterItems(); } catch (e) {} }
            }
        }
    }
    function rearm(p) { p.n = pushEntry(); note('rearm #' + p.n); }
    function stepBack(count, fromBrowser) {
        busy++;
        try {
            while (count-- > 0 && S.length > 1) {
                var p = S[S.length - 1];
                if (p.t === 'win') {
                    if (winOpen(p)) closeWin(p);
                    if (winOpen(p)) { note('window stayed open: ' + (p.w.id || p.w.sel || 'cart')); if (fromBrowser) rearm(p); return false; }
                    S.pop();
                    var tt = topScr(); if (tt) tt.p.sig = scr();
                    continue;
                }
                S.pop();
                var t = topScr();
                if (!t) break;
                restore(t.p.sig);
                t.p.sig = scr();
                if (t.p.scroll != null) { var y = t.p.scroll; setTimeout(function () { window.scrollTo(0, y); }, 0); }
                note('back to ' + sigText(t.p.sig));
            }
            return true;
        } finally { busy--; savePlace(); }
    }
    window.addEventListener('popstate', function (e) {
        if (!wasOn || !on()) return;
        // הלקוח מחובר: רק כאן מטפלים ב"חזור" (המאזינים הישנים בודקים KlilCustNav.owns ויוצאים)
        e.stopImmediatePropagation();
        scan();
        var st = e.state && e.state.kc, ours = !!(st && st.s === SID), k = ours ? st.n : 0;
        if (ours && k > curN) { curN = k; note('forward #' + k); return; }
        curN = k;
        var n = 0;
        for (var i = 1; i < S.length; i++) if (S[i].n > k) n++;
        if (S.length <= 1) {
            // המסך הראשון: "חזור" לא יוצא מהמערכת
            pushEntry(); note('root: stay');
            return;
        }
        note('browser back to #' + k + ' undo ' + Math.max(n, 1));
        stepBack(Math.max(n, 1), true);
        if (S.length <= 1 && k === 0) pushEntry();
    }, true);

    // ---------- רענון: אותו מסך ----------
    function restoreSaved() {
        if (savedTried) return;
        savedTried = true;
        var s = readPlace();
        if (!s || !s.v || s.u !== userKey()) return;
        var tries = 0;
        (function attempt() {
            if (!on()) { if (++tries < 40) setTimeout(attempt, 200); return; }
            var p = P();
            if (s.v === 'portal') {
                if (!p || !p.go) { if (++tries < 40) setTimeout(attempt, 200); return; }
                busy++;
                try { restore({ v: 'portal', sec: s.sec || 'home', tab: s.tab || '', s: '' }); } catch (e) {} finally { busy--; }
                finishRestore();
                return;
            }
            if (s.v === 'order') {
                // הזמנה קיימת בעריכה: נטענת מחדש. סל חדש: חוזר מההזמנה הפתוחה ששמורה בשרת. סל ריק: מסך ההזמנה של התחום שנבחר
                var D = window.KlilOrderDraft;
                if (s.edit && typeof window.loadOrderForEditing === 'function') {
                    if (p && p.hide) p.hide();
                    try { window.loadOrderForEditing(s.edit, false); } catch (e) {}
                    finishRestore();
                    return;
                }
                if (s.draft && !D && ++tries < 50) { setTimeout(attempt, 200); return; }
                if (s.draft && D) {
                    // החלון "הזמנות פתוחות" לא קופץ: הסל חוזר ישר מההזמנה הפתוחה שהייתה בסל
                    try { if (D._st) D._st.prompted = true; } catch (e) {}
                    if (!(D._st && D._st.loaded) && ++tries < 50) { setTimeout(attempt, 200); return; }
                    var found = false;
                    try { ['pergola', 'windows', 'curtain'].forEach(function (d) { (D._st.drafts[d] || []).forEach(function (x) { if (String(x.id) === String(s.draft)) found = true; }); }); } catch (e) {}
                    if (found) {
                        var ask = byId('klilDraftAsk'); if (ask) ask.remove();
                        if (p && p.hide) p.hide();
                        try { D.resume(s.draft); } catch (e) {}
                        finishRestore(); return;
                    }
                }
                if (typeof window.startOrder === 'function') { try { window.startOrder(); } catch (e) {} }
                finishRestore();
            }
        })();
    }
    function finishRestore() {
        setTimeout(function () {
            var here = scr();
            if (!here.v) return;
            var home = { v: 'portal', sec: 'home', tab: '', s: '' };
            var path = [{ t: 'scr', sig: home, n: 0 }];
            path.push({ t: 'scr', sig: here, n: 0 });
            S = path.filter(function (q, i) { return i === 0 || !same(q.sig, path[i - 1].sig); });
            menuSeen = menuSeq;
            note('refresh back to ' + sigText(here));
        }, 900);
    }

    // ---------- חלון שלא ברשימה: נרשם לבדיקה ----------
    function known(el) {
        if (el.id && NOT_WINDOWS.indexOf(el.id) >= 0) return true;
        for (var i = 0; i < WINDOWS.length; i++) {
            var w = WINDOWS[i];
            if (w.mobileCart) continue;
            if (w.id ? el.id === w.id : (el.matches && el.matches(w.sel))) return true;
        }
        return false;
    }
    function scanUnknown() {
        if (!on()) return;
        var els = document.querySelectorAll('body > *, [id$="Overlay"], [id$="Modal"], [id$="Dlg"], [id$="Box"]');
        for (var i = 0; i < els.length; i++) {
            var el = els[i];
            if (/^(SCRIPT|STYLE|LINK|TEMPLATE|NOSCRIPT)$/.test(el.tagName) || known(el) || !vis(el)) continue;
            if (el.closest('#profileManagerOverlay') || el.closest('#main-app') || el.closest('#klilCustPortal')) continue;
            var cs; try { cs = window.getComputedStyle(el); } catch (e) { continue; }
            if (cs.position !== 'fixed') continue;
            var r = el.getBoundingClientRect();
            if (r.width < window.innerWidth * 0.5 || r.height < window.innerHeight * 0.5) continue;
            var label = el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + String(el.className).trim().split(/\s+/).join('.');
            if (!unknown[label]) { unknown[label] = 1; note('UNKNOWN WINDOW ' + label); try { console.warn('klil-cust-nav: window not in the list: ' + label); } catch (e) {} }
        }
    }

    // ---------- הפעלה ----------
    var queued = false;
    function soon() {
        if (queued) return; queued = true;
        (window.requestAnimationFrame || setTimeout)(function () { queued = false; try { scan(); } catch (e) { note('scan error ' + e.message); } });
    }
    function boot() {
        try { new MutationObserver(soon).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] }); } catch (e) {}
        setInterval(function () { try { scan(); } catch (e) {} }, 300);
        setInterval(function () { try { scanUnknown(); } catch (e) {} }, 1000);
        document.addEventListener('click', function () { setTimeout(function () { try { scan(); } catch (e) {} }, 0); }, true);
        document.addEventListener('input', function (e) { if (e.target && e.target.id === 'searchInput') setTimeout(function () { try { scan(); } catch (x) {} }, 0); }, true);
        scan();
    }
    function back() { scan(); stepBack(1, false); scan(); }

    window.KlilCustNav = {
        owns: function () { return wasOn && on(); },
        back: back, scan: scan, windows: WINDOWS, notWindows: NOT_WINDOWS,
        _state: function () {
            return { steps: S.map(function (p) { return p.t === 'scr' ? 'screen:' + sigText(p.sig) + '#' + p.n : 'window:' + (p.w.id || p.w.sel || 'cart') + '#' + p.n; }),
                curN: curN, seq: seq, unknown: Object.keys(unknown), events: events.slice(-25), sig: sigText(scr()) };
        }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(window, document);
