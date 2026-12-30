// =========================================================================
// klil-nav.js — 27.12 (יורם: "אני מרגיש שאני מסתובב סביב הזנב... חוזרים עליהם עוד פעם ועוד פעם"):
// כלל ניווט אחד לכל מרכז הניהול, במקום אחד בקוד. כל מסך וכל חלון עוברים דרכו:
//   1. לחיצה בתפריט פותחת את הרשימה המלאה של המסך, מההתחלה (klil-admin-nav.js, go).
//   2. X, "סגור", Esc או לחיצה בחוץ (איפה שקיימים היום) סוגרים רק את החלון, ונשארים בדיוק איפה שהיית מתחתיו.
//      סגירה לא נוגעת בהיסטוריה של הדפדפן אף פעם.
//   3. "חזור" של הדפדפן או "חזור אחורה" למטה: צעד אחד אחורה, לפי הסדר. קודם החלון העליון (כאילו נלחץ ה-X שלו,
//      עם האזהרה שיש לו היום), אחר כך המסך הקודם. "חזור" לא סוגר את מרכז הניהול.
//   4. רענון (F5) נשאר באותו מסך.
// פועל רק כשמרכז הניהול פתוח ומנהל מחובר. צד הלקוח לא משתנה: המאזינים הישנים ממשיכים לטפל בו.
// רשימת המסכים: לא נשמרת בהיסטוריה של הדפדפן אלא כאן. כל צעד חדש רושם צעד אחד בהיסטוריה, כדי ש"חזור" יגיע אלינו.
// צעד שנשאר בהיסטוריה אחרי סגירה ב-X לא גורם ללחיצה מתה: כל לחיצה על "חזור" עושה צעד אחד שרואים.
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilNav) return;

    var SID = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var PLACE_KEY = 'klil_nav_place_v1';
    var seq = 0, curN = 0, busy = 0, wasOn = false, onSince = 0, unloading = false, savedTried = false;
    var S = [];          // הצעדים: { t: 'scr', sig, n, scroll } או { t: 'win', w, el, n }
    var unknown = {};    // חלונות שנפתחו ואינם ברשימה (הבדיקה נכשלת עליהם)
    var events = [];     // יומן קצר לבדיקה
    var curTab = '';
    var formSnap = null;
    var menuSeq = 0, menuSeen = 0;   // לחיצה בתפריט היא תמיד צעד חדש (גם אם המסך שלה הוא המסך שלפני)

    function note(s) { events.push(Date.now() % 100000 + ' ' + s); if (events.length > 60) events.shift(); }
    function ov() { return document.getElementById('profileManagerOverlay'); }
    function vis(el) {
        if (!el || !el.isConnected) return false;
        if (el.style && el.style.display === 'none') return false;
        try { var cs = window.getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden'; } catch (e) { return true; }
    }
    function adminOn() {
        var o = ov();
        return !!(o && o.style.display && o.style.display !== 'none' && document.body.classList.contains('admin-mode'));
    }
    function body() { return document.querySelector('#profileManagerOverlay > .mgr-modal > .mgr-modal-body'); }

    // ---------- רשימת החלונות של מרכז הניהול ----------
    // close: מה ש"חזור" עושה לחלון. בלי close: נלחץ ה-X של החלון עצמו (או "סגור"/"ביטול"), בדיוק כמו לחיצה שלך.
    function P() { return window.KlilPurchase || {}; }
    function call(name) { return function () { var f = window[name]; if (typeof f === 'function') f(); }; }
    var TYPED_PUR = ['po', 'recv', 'pi', 'send', 'supplier', 'gaps'];
    function purClose() {
        // כמו "חזור" עד היום: חלון רכש שאפשר להקליד בו שואל קודם
        var st = P()._state || {}, k = st.dlg && st.dlg.kind;
        if (TYPED_PUR.indexOf(k) >= 0 && !window.confirm('לסגור את החלון? מה שלא נשמר לא יישמר.')) return;
        if (typeof P().close === 'function') P().close();
    }
    var WINDOWS = [
        { id: 'excelModalOverlay', name: 'צפייה בהזמנה / טופס הזמנה', close: call('closeExcelModal') },
        { id: 'supplierOrderEditorOverlay', name: 'עריכת הזמנה (ממשק ספק)', close: call('closeSupplierOrderEditor') },
        { id: 'largeOrderViewEditOverlay', name: 'צפייה ועריכת הזמנה', close: call('closeLargeOrderViewEditModal') },
        { id: 'klilPurDlg', name: 'חלון רכש (הזמנת רכש, ספק, קליטה, PI, שליחה, חוסרים)', close: purClose },
        { id: 'klilPurBld', name: 'הוסף פרופילים להזמנת הרכש', close: function () { if (typeof P().bldClose === 'function') P().bldClose(); } },
        { id: 'klilPoImp', name: 'ייבוא הזמנה מקובץ' },
        { id: 'klilPoImpBusy', name: 'קורא קובץ (המתנה)', busy: true },
        { id: 'klilProfStat', name: 'בדיקת מלאי', close: function () { if (typeof P().profileStatusClose === 'function') P().profileStatusClose(); } },
        { id: 'klilWhDlg', name: 'חלון מחסן (מקום, יצירה מהירה, מידות, העברה)', close: function () { if (window.KlilWarehouse) window.KlilWarehouse.close(); } },
        { id: 'klilWhNote', name: 'הודעה: חומר גולמי בחצר', close: function () { if (window.KlilWarehouse) window.KlilWarehouse.noteShut(); } },
        { id: 'klilImgZoom', name: 'הגדלת תמונה', close: function (el) { el.click(); } },
        { id: 'klilInvDialog', name: 'חלון מלאי (ספירה, קבלה, יציאה ללקוח, ניפוק)' },
        { id: 'klilPaintDlg', name: 'חלון מצבעה (שליחה, קליטה)' },
        { id: 'customerPriceEditorModal', name: 'עריכת מחירון ללקוח' },
        { id: 'basePriceTemplateModalOverlay', name: 'מחירון בסיס' },
        { id: 'bulkPriceDoubleConfirmModal', name: 'אישור עדכון מחירים באחוזים' },
        { id: 'confirmDeleteCustomerModalOverlay', name: 'אישור מחיקת לקוח' },
        { id: 'confirmDeleteOrderModalOverlay', name: 'אישור מחיקת הזמנה' },
        { id: 'klilDelConfirm', name: 'אישור מחיקה (שני)' },
        { id: 'catalogModalOverlay', name: 'הפקת קטלוג פרופילים' },
        { id: 'myPriceListModalOverlay', name: 'צפייה במחירון לקוח' },
        { id: 'klilBackupVaultModalOverlay', name: 'גיבוי נתונים' },
        { id: 'klilCustActiveDlg', name: 'הפיכת לקוח ללא פעיל', close: call('closeCustActiveDlg') },
        { id: 'klilSyncDiffOverlay', name: 'הבדלים בסנכרון' },
        { id: 'klilAgentBox', name: 'עוזר AI' },
        { id: 'klilCfPop', name: 'סינון עמודה', close: function () { escape(); } },
        { sel: '.kdiv-ov', name: 'חלונות סיסטמות, פרופילים עם חוסרים, הודעות בבאנר' },
        { sel: '.kan-ov', name: 'הודעות בקישור' },
        { sel: '.kvs-ov', name: 'ביקורי סוכנים: כל הביקורים, לקוח אחד, סוכנים וקבוצות', close: function (el) { if (window.KlilVisits) window.KlilVisits.shut(el.id); } }
    ];
    // של צד הלקוח: לא נפתחים בתוך מרכז הניהול (המאזינים הישנים מטפלים בהם)
    var CUSTOMER_SIDE = ['myOrdersModalOverlay', 'customerChatModalOverlay', 'klilReviewOverlay', 'klilDraftAsk', 'klilCamOverlay',
        'klilRejectBox', 'klilCustQuoteView', 'klilCustPortal', 'adminLoginModalOverlay', 'priorityQrModalOverlay',
        'customerPriorityQrModalOverlay', 'singleProfileQrModalOverlay', 'mobileCartBackdrop'];
    // אלמנטים קבועים על המסך שאינם חלונות
    var NOT_WINDOWS = ['profileManagerOverlay', 'klilDraftBar', 'klilSyncDebug', 'globalAdminAuditLogDock', 'adminImpersonationBanner',
        'activeOrderStatusBanner', 'footerBarRestorePill', 'footerTotalPricePill', 'globalColorCategoryPill', 'stickyGlobalColorWrap',
        'klilQCombo', 'toastContainer', 'welcome-screen', 'main-app', 'klilLoginArt', 'klilAgentBtn'];

    function escape() {
        try { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true })); } catch (e) {}
    }
    function winEls(w) {
        if (w.id) { var el = document.getElementById(w.id); return el ? [el] : []; }
        return Array.prototype.slice.call(document.querySelectorAll(w.sel));
    }
    function winOf(el) {
        for (var i = 0; i < WINDOWS.length; i++) {
            var w = WINDOWS[i];
            if (w.id ? el.id === w.id : el.matches && el.matches(w.sel)) return w;
        }
        return null;
    }
    var X_RX = /^(?:✕|×|✖️?|❌|X|x)$/;
    function closeButton(el) {
        var bs = el.querySelectorAll('button, [role=button]'), soft = null;
        for (var i = 0; i < bs.length; i++) {
            var b = bs[i];
            if (b.disabled || !vis(b)) continue;
            var t = (b.textContent || '').replace(/\s+/g, ' ').trim();
            if (X_RX.test(t) || /^(?:✕|×|✖️?)\s*סגור$/.test(t) || b.getAttribute('aria-label') === 'סגור' || b.title === 'סגור') return b;
            var bare = t.replace(/^[^\u0590-\u05FFA-Za-z]+/, '').trim();
            if (!soft && /^(?:סגור|סגירה|ביטול|חזור)$/.test(bare)) soft = b;
        }
        return soft;
    }
    function closeWin(p, el) {
        note('close ' + (p.w.id || p.w.sel));
        if (p.w.busy) return;
        if (p.w.close) { try { p.w.close(el); } catch (e) { note('close failed ' + e.message); } return; }
        var b = closeButton(el);
        if (b) { b.click(); return; }
        // בלי כפתור: כמו לחיצה ברקע של החלון
        try { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); } catch (e) {}
    }

    // ---------- המסך שמוצג ----------
    // מסכים שהכפתור שלהם בתפריט פותח חלון: המסך עצמו הוא הרשימה שמתחתיו
    var NORM = { ship: 'stock', 'po-new': 'po-open', 'banner-msgs': 'customers', announce: 'customers', count: 'stock', 'paint-new': 'paint-open', 'prof-missing': 'profiles' };
    function navKey() { var s = window.KlilAdminNav && window.KlilAdminNav._state; var k = (s && s.current) || ''; return NORM[k] || k; }
    function scr() {
        var tab = curTab || '';
        var drill = (tab === 'orders' && window.klilOrdersDrill) ? String(window.klilOrdersDrill.get() || '') : '';
        // 28.12: המחסן: כל מקום שנפתח וכל תצוגה הם צעד אחד
        if (tab === 'warehouse' && window.KlilWarehouse) drill = window.KlilWarehouse.navGet();
        var q = '';
        try { if (tab === 'quotes' && window.KlilQuotes && window.KlilQuotes._navSub) q = window.KlilQuotes._navSub() || ''; } catch (e) {}
        return { key: navKey(), tab: tab, drill: drill, q: q };
    }
    function same(a, b) { return !!(a && b && a.key === b.key && a.tab === b.tab && a.drill === b.drill && a.q === b.q); }
    function sigText(s) { return s ? [s.key, s.tab, s.drill ? 'drill' : '', s.q].filter(Boolean).join('/') : ''; }
    function topScr() { for (var i = S.length - 1; i >= 0; i--) if (S[i].t === 'scr') return { p: S[i], i: i }; return null; }

    // כרטיס פרופיל: האזהרה הקיימת על שינויים שלא נשמרו
    function snapForm() {
        var f = document.getElementById('mgrTabForm'); if (!f) return '';
        return Array.prototype.map.call(f.querySelectorAll('input,select,textarea'), function (el) {
            return el.type === 'file' ? (el.files && el.files.length ? 'f' : '') : (el.type === 'checkbox' || el.type === 'radio') ? (el.checked ? '1' : '0') : el.value;
        }).join('\u0001');
    }
    function formDirty() { return formSnap != null && snapForm() !== formSnap; }
    var FORM_ASK = 'יש שינויים בכרטיס הפרופיל שלא נשמרו. לצאת בלי לשמור?';

    // ---------- היסטוריה ----------
    function pushEntry() {
        seq += 1; curN = seq;
        try { window.history.pushState({ kn: { s: SID, n: seq } }, ''); } catch (e) {}
        return seq;
    }
    function push(p) { p.n = pushEntry(); S.push(p); note('push ' + (p.t === 'scr' ? sigText(p.sig) : (p.w.id || p.w.sel)) + ' #' + p.n); }

    // ---------- רענון ----------
    function savePlace(sig) {
        if (!sig || !sig.tab) return;
        var s = { key: sig.key, tab: sig.tab === 'form' ? 'list' : sig.tab, drill: sig.tab === 'orders' || sig.tab === 'warehouse' ? sig.drill : '' };
        if (sig.tab === 'form') s.key = 'profiles';
        try { window.sessionStorage.setItem(PLACE_KEY, JSON.stringify(s)); } catch (e) {}
    }
    function readPlace() { try { return JSON.parse(window.sessionStorage.getItem(PLACE_KEY) || 'null'); } catch (e) { return null; } }
    function clearPlace() { try { window.sessionStorage.removeItem(PLACE_KEY); } catch (e) {} }
    window.addEventListener('pagehide', function () { unloading = true; });
    window.addEventListener('beforeunload', function () { unloading = true; });

    // ---------- מעקב ----------
    function wrapSwitch() {
        var f = window.switchMgrTab;
        if (typeof f !== 'function' || f.__klilNavTab) return;
        var w = function (tab) { curTab = String(tab || ''); return f.apply(this, arguments); };
        Object.keys(f).forEach(function (k) { try { w[k] = f[k]; } catch (e) {} });
        w.__klilNavTab = true;
        window.switchMgrTab = w;
    }
    function wrapGo() {
        var A = window.KlilAdminNav;
        if (!A || typeof A.go !== 'function' || A.go.__klilNavGo) return;
        var g = A.go;
        var w = function () { if (!busy) menuSeq++; return g.apply(this, arguments); };
        w.__klilNavGo = true;
        A.go = w;
    }
    function guessTab() {
        // לפני שנלחץ משהו: הלשונית שמוצגת עכשיו
        var ids = { customers: 'mgrTabCustomers', quotes: 'mgrTabQuotes', orders: 'mgrTabOrders', prices: 'mgrTabPrices', analytics: 'mgrTabAnalytics',
            purchase: 'mgrTabPurchase', warehouse: 'mgrTabWarehouse', inventory: 'mgrTabInventory', paint: 'mgrTabPaint', list: 'mgrTabList', form: 'mgrTabForm', chat: 'mgrTabChat', admins: 'mgrTabAdmins' };
        for (var t in ids) { var el = document.getElementById(ids[t]); if (el && el.style.display && el.style.display !== 'none') return t; }
        return '';
    }

    function scan() {
        if (busy) return;
        var on = adminOn();
        if (!on) {
            if (wasOn) {
                wasOn = false; S = []; formSnap = null; note('admin closed');
                // יציאה מהחשבון: הכניסה הבאה מתחילה במסך הראשי. רענון וטעינה לא מוחקים
                if (!unloading && Date.now() - onSince > 4000) clearPlace();
            }
            return;
        }
        wrapSwitch(); wrapGo();
        if (!curTab) curTab = guessTab();
        if (!wasOn) {
            wasOn = true; onSince = Date.now();
            S = [{ t: 'scr', sig: scr(), n: 0 }];
            curN = 0;
            note('admin open ' + sigText(S[0].sig));
            restoreSaved();
            return;
        }
        // המסך
        var cur = scr(), top = topScr();
        var byMenu = menuSeq !== menuSeen; menuSeen = menuSeq;
        if (top && !same(cur, top.p.sig)) {
            var below = null;
            for (var j = top.i - 1; j >= 0; j--) if (S[j].t === 'scr') { below = S[j]; break; }
            if (!byMenu && below && top.i === S.length - 1 && top.i > 0 && same(cur, below.sig)) {
                // חזרה בתוך המסך (למשל "חזרה לרשימה", "ביטול וחזרה"): צעד אחורה, לא צעד חדש
                S.splice(top.i, 1); note('in-page back to ' + sigText(cur));
            } else {
                var b = body(); if (b) top.p.scroll = b.scrollTop;
                push({ t: 'scr', sig: cur });
                if (cur.tab === 'form') setTimeout(function () { formSnap = snapForm(); }, 0); else formSnap = null;
            }
            savePlace(cur);
        }
        // חלונות שנסגרו בדרך שלהם (X, סגור, לחיצה בחוץ, שמירה): יורדים מהרשימה, בלי לגעת בהיסטוריה
        for (var i = S.length - 1; i > 0; i--) {
            var p = S[i];
            if (p.t !== 'win') continue;
            if (p.w.id) { var el2 = document.getElementById(p.w.id); if (vis(el2)) { p.el = el2; continue; } }
            else if (vis(p.el)) continue;
            S.splice(i, 1); note('closed ' + (p.w.id || p.w.sel));
        }
        // חלונות שנפתחו
        WINDOWS.forEach(function (w) {
            winEls(w).forEach(function (el) {
                if (!vis(el)) return;
                for (var k = 1; k < S.length; k++) if (S[k].t === 'win' && (S[k].el === el || (w.id && S[k].w === w))) return;
                push({ t: 'win', w: w, el: el });
            });
        });
    }

    // ---------- "חזור": צעד אחד ----------
    function quotesLeave(q) {
        var Q = window.KlilQuotes; if (!Q) return;
        try { if (q === 'len') Q.lenClose(); else if (q === 'gp') Q.gpClose(); else Q.back(); } catch (e) {}
    }
    function restore(t) {
        var cur = scr();
        if (cur.tab === 'quotes' && cur.q && cur.q !== t.q) quotesLeave(cur.q);
        if (t.tab === 'form') { if (curTab !== 'form' && typeof window.switchMgrTab === 'function') window.switchMgrTab('form'); return; }
        if (t.key !== cur.key || t.tab !== curTab) {
            if (t.key && window.KlilAdminNav && typeof window.KlilAdminNav.go === 'function') window.KlilAdminNav.go(t.key);
            else if (t.tab && typeof window.switchMgrTab === 'function') window.switchMgrTab(t.tab);
        }
        if (t.tab === 'orders' && window.klilOrdersDrill && String(window.klilOrdersDrill.get() || '') !== String(t.drill || '')) window.klilOrdersDrill.set(t.drill || '');
        if (t.tab === 'warehouse' && window.KlilWarehouse && window.KlilWarehouse.navGet() !== String(t.drill || '')) window.KlilWarehouse.navSet(t.drill || '');
    }
    function restoreScroll(p) {
        if (p.scroll == null) return;
        var y = p.scroll;
        setTimeout(function () { var b = body(); if (b) b.scrollTop = y; }, 0);
    }
    function rearm(p) { p.n = pushEntry(); note('rearm #' + p.n); }
    // fromBrowser: הדפדפן כבר ירד צעד בהיסטוריה; אם הצעד בוטל (אישור שנדחה) רושמים אותו שוב
    function stepBack(count, fromBrowser) {
        busy++;
        try {
            while (count-- > 0 && S.length > 1) {
                var p = S[S.length - 1];
                if (p.t === 'win') {
                    var el = p.w.id ? document.getElementById(p.w.id) : p.el;
                    if (vis(el)) closeWin(p, el);
                    el = p.w.id ? document.getElementById(p.w.id) : p.el;
                    if (vis(el)) { note('window stayed open: ' + (p.w.id || p.w.sel)); if (fromBrowser) rearm(p); return false; }
                    S.pop();
                    // סגירה לא מחליפה מסך: מה שמוצג מתחת הוא המקום
                    var tt = topScr(); if (tt) tt.p.sig = scr();
                    continue;
                }
                if (p.sig.tab === 'form' && formDirty() && !window.confirm(FORM_ASK)) { if (fromBrowser) rearm(p); return false; }
                S.pop();
                var t = topScr(); if (!t) break;
                restore(t.p.sig);
                if (t.p.again) { try { t.p.again(); } catch (e) { note('return failed ' + e.message); } }
                t.p.sig = scr();
                restoreScroll(t.p);
                savePlace(t.p.sig);
                formSnap = null;
                if (t.p.sig.tab === 'form') formSnap = snapForm();
                note('back to ' + sigText(t.p.sig));
            }
            return true;
        } finally { busy--; }
    }

    window.addEventListener('popstate', function (e) {
        if (!adminOn() || !S.length) return;
        // מרכז הניהול פתוח: רק כאן מטפלים ב"חזור" (המאזינים הישנים בודקים KlilNav.owns ויוצאים)
        e.stopImmediatePropagation();
        scan();
        var st = e.state && e.state.kn, ours = !!(st && st.s === SID), k = ours ? st.n : 0;
        if (ours && k > curN) { curN = k; note('forward #' + k); return; }
        curN = k;
        var n = 0;
        for (var i = 1; i < S.length; i++) if (S[i].n > k) n++;
        note('browser back to #' + k + ' undo ' + Math.max(n, 1));
        stepBack(Math.max(n, 1), true);
    }, true);

    // ---------- רענון: אותו מסך ----------
    function restoreSaved() {
        if (savedTried) return; savedTried = true;
        var s = readPlace();
        if (!s || !s.tab) return;
        var tries = 0;
        (function attempt() {
            if (!adminOn()) return;
            if (!(window.KlilAdminNav && window.KlilAdminNav._state && typeof window.switchMgrTab === 'function') && ++tries < 40) { setTimeout(attempt, 150); return; }
            busy++;
            try { restore({ key: s.key, tab: s.tab, drill: s.drill || '', q: '' }); } catch (e) {} finally { busy--; }
            // "חזור" אחרי רענון ממשיך צעד אחד בכל פעם: המסך הפנימי, הרשימה שלו, והמסך הראשי
            var here = scr(), path = [{ t: 'scr', sig: { key: 'customers', tab: 'customers', drill: '', q: '' }, n: 0 }];
            if (here.drill) path.push({ t: 'scr', sig: { key: here.key, tab: here.tab, drill: '', q: '' }, n: 0 });
            path.push({ t: 'scr', sig: here, n: 0 });
            S = path.filter(function (p, i) { return i === 0 || !same(p.sig, path[i - 1].sig); });
            menuSeen = menuSeq;
            note('refresh back to ' + sigText(here));
        })();
    }

    // ---------- כפתורים ----------
    function back() { scan(); stepBack(1, false); scan(); }
    // 29.12: מסך שרוצה לחזור בדיוק למצב שלו (חיפוש, סינון, גלילה) רושם כאן מה לעשות כשחוזרים אליו, ב"חזור" של הדפדפן ובכל כפתור חזור
    function onReturn(fn) { scan(); var t = topScr(); if (t) t.p.again = fn; }
    function main() {
        scan();
        // "מסך ראשי": סוגר חלונות פתוחים ומביא ל"לקוחות", כמו לחיצה בתפריט
        busy++;
        try {
            for (var i = S.length - 1; i > 0; i--) if (S[i].t === 'win') { var el = S[i].w.id ? document.getElementById(S[i].w.id) : S[i].el; if (vis(el)) closeWin(S[i], el); }
        } finally { busy--; }
        scan();
        if (window.KlilAdminNav && typeof window.KlilAdminNav.go === 'function') window.KlilAdminNav.go('customers');
        else if (typeof window.switchMgrTab === 'function') window.switchMgrTab('customers');
        scan();
    }
    function atMain() {
        var t = topScr();
        return S.length <= 1 && !!t && t.p.sig.tab === 'customers';
    }
    function windowOpen() { for (var i = 1; i < S.length; i++) if (S[i].t === 'win') return true; return false; }

    // ---------- חלון שלא ברשימה: נרשם לבדיקה ----------
    function known(el) {
        if (!el.id && !el.className) return false;
        if (winOf(el)) return true;
        if (el.id && (CUSTOMER_SIDE.indexOf(el.id) >= 0 || NOT_WINDOWS.indexOf(el.id) >= 0)) return true;
        return false;
    }
    function scanUnknown() {
        if (!adminOn()) return;
        var els = document.querySelectorAll('body > *, .mgr-modal-overlay, [id$="Overlay"], [id$="Modal"], [id$="Dlg"], [id$="Dialog"]');
        for (var i = 0; i < els.length; i++) {
            var el = els[i];
            if (/^(SCRIPT|STYLE|LINK|TEMPLATE|NOSCRIPT)$/.test(el.tagName) || known(el) || !vis(el)) continue;
            var cs; try { cs = window.getComputedStyle(el); } catch (e) { continue; }
            if (cs.position !== 'fixed') continue;
            var r = el.getBoundingClientRect();
            if (r.width < window.innerWidth * 0.5 || r.height < window.innerHeight * 0.5) continue;
            var label = el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + String(el.className).trim().split(/\s+/).join('.');
            if (!unknown[label]) { unknown[label] = 1; note('UNKNOWN WINDOW ' + label); try { console.warn('klil-nav: window not in the list: ' + label); } catch (e) {} }
        }
    }

    // ---------- הפעלה ----------
    var queued = false;
    function soon() { if (queued) return; queued = true; (window.requestAnimationFrame || setTimeout)(function () { queued = false; try { scan(); } catch (e) { note('scan error ' + e.message); } }); }
    function boot() {
        try { new MutationObserver(soon).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] }); } catch (e) {}
        setInterval(function () { try { scan(); } catch (e) {} }, 300);
        setInterval(function () { try { scanUnknown(); } catch (e) {} }, 1000);
        // לחיצות: הצעד נרשם עוד בתוך הלחיצה
        document.addEventListener('click', function () { setTimeout(function () { try { scan(); } catch (e) {} }, 0); }, true);
        scan();
    }
    window.KlilNav = {
        owns: function () { return adminOn(); },
        back: back,
        onReturn: onReturn,
        main: main,
        atMain: atMain,
        windowOpen: windowOpen,
        scan: scan,
        windows: WINDOWS,
        customerSide: CUSTOMER_SIDE,
        notWindows: NOT_WINDOWS,
        _state: function () {
            return { steps: S.map(function (p) { return p.t === 'scr' ? 'screen:' + sigText(p.sig) + '#' + p.n : 'window:' + (p.w.id || p.w.sel) + '#' + p.n; }),
                curN: curN, seq: seq, unknown: Object.keys(unknown), events: events.slice(-25), tab: curTab, sig: scr() };
        }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(window, document);
