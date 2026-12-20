/* klil-order-draft.js — הזמנה שלא נשלחה (יורם 17.12.2026).
   הסל של הלקוח נשמר בשרת בכל שינוי, עד 3 הזמנות פתוחות לכל תחום (טבלה klil_order_drafts3, לקוח רואה רק את שלו).
   החלפת תחום עם סל מלא: הסל נשמר בצד כהזמנה פתוחה של התחום שלו, והסל מתרוקן. בכניסה לתחום שיש בו הזמנות פתוחות:
   רשימה עם "המשך" / "מחק" לכל אחת ו"הזמנה חדשה", שלא מוחקת כלום (יורם 17.12). פרגולות וסיסטמות לא מתערבבות לעולם.
   הטיוטה לא נשלחת לבד אף פעם; אחרי שליחה מוצלחת היא נמחקת.
   להחזרה: למחוק את תגית הסקריפט ב-index.html. */
(function () {
    'use strict';
    if (window.KlilOrderDraft) return;
    var DIVS = ['pergola', 'windows', 'curtain']; // 20.12: קיר מסך, ללקוח שנפתח לו

    var MAX = 3;          // עד 3 הזמנות פתוחות לכל לקוח בכל תחום (יורם 17.12)
    var st = {
        token: '',        // הטוקן שלפיו נטענו הטיוטות
        loaded: false,    // נקרא מהשרת לטוקן הזה
        drafts: { pergola: [], windows: [], curtain: [] },   // בכל תחום: [{id, division, items, notes, updated_at}] מהחדשה לישנה
        curId: null,      // הטיוטה שהסל הנוכחי שמור בה (null = עוד לא נשמר)
        lastSent: '',     // מה נשמר לאחרונה (JSON כולל התחום)
        saving: false,
        limitDiv: '',     // התחום שבו הסל לא נשמר כי יש כבר 3
        limitSnap: '',
        prompted: false   // החלון האוטומטי הוצג כבר בטעינה הזו
    };

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function cart() { try { return (typeof orderCart !== 'undefined' && Array.isArray(orderCart)) ? orderCart : []; } catch (e) { return []; } }
    function setCart(arr) { try { orderCart = arr; } catch (e) {} }
    function token() {
        try { if (typeof klilCustToken === 'function') return klilCustToken() || ''; } catch (e) {}
        return '';
    }
    function isAdminCtx() {
        try { if (typeof isAdminAuthenticated !== 'undefined' && isAdminAuthenticated) return true; } catch (e) {}
        try { if (typeof currentLoggedCustomer !== 'undefined' && currentLoggedCustomer && (currentLoggedCustomer.isAdmin || currentLoggedCustomer._impersonatedTab)) return true; } catch (e) {}
        return false;
    }
    function editingNo() { try { return (typeof activeEditingOrderNumber !== 'undefined' && activeEditingOrderNumber) ? activeEditingOrderNumber : null; } catch (e) { return null; } }
    function rpc(name, args) {
        var sb = window.supabaseClient;
        if (!sb || typeof sb.rpc !== 'function') return Promise.resolve(null);
        return sb.rpc(name, args).then(function (r) { return r && r.data ? r.data : null; }, function () { return null; });
    }
    function toast(m, k) { try { if (typeof showToast === 'function') showToast(m, k || 'info'); } catch (e) {} }
    function notesVal() { var n = document.getElementById('orderGeneralNotes'); return n ? String(n.value || '') : ''; }
    function setNotes(v) { var n = document.getElementById('orderGeneralNotes'); if (n) n.value = v || ''; }
    function divLabel(d) {
        try { if (window.KlilDivisions && d) return window.KlilDivisions.label(d) || ''; } catch (e) {}
        return '';
    }
    function curDivision() {
        try { var cd = window.KlilDivisions && window.KlilDivisions.cartDiv(); return cd ? cd.division : ''; } catch (e) { return ''; }
    }
    function activeDivision() {
        try { return (window.KlilDivisions && typeof window.KlilDivisions.current === 'function') ? (window.KlilDivisions.current() || '') : ''; } catch (e) { return ''; }
    }
    function okDiv(d) { return DIVS.indexOf(d) !== -1; }
    function list(div) { return okDiv(div) ? (st.drafts[div] || []) : []; }
    function findDraft(id) {
        for (var i = 0; i < DIVS.length; i++) { var l = list(DIVS[i]); for (var j = 0; j < l.length; j++) if (String(l[j].id) === String(id)) return l[j]; }
        return null;
    }
    function sortDiv(div) { list(div).sort(function (a, b) { return String(b.updated_at || '') < String(a.updated_at || '') ? -1 : 1; }); }
    function putLocal(d) {
        if (!d || !okDiv(d.division)) return;
        var l = st.drafts[d.division] = list(d.division).filter(function (x) { return String(x.id) !== String(d.id); });
        l.push(d); sortDiv(d.division);
    }
    function dropLocal(id) { DIVS.forEach(function (d) { st.drafts[d] = list(d).filter(function (x) { return String(x.id) !== String(id); }); }); }
    function newestDiv() {
        var best = '', t = '';
        DIVS.forEach(function (d) { var x = list(d)[0]; if (x && String(x.updated_at || '') >= t) { t = String(x.updated_at || ''); best = d; } });
        return best;
    }
    function whenTxt(d) {
        try { if (d && d.updated_at) return new Date(d.updated_at).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) {}
        return '';
    }
    function linesTxt(d) { var n = (d && d.items || []).length; return n + (n === 1 ? ' שורה' : ' שורות'); }
    function draftName(d) {
        if (!d) return 'הזמנה שלא נשלחה';
        var lbl = divLabel(d.division), w = whenTxt(d);
        return 'הזמנה שלא נשלחה – ' + linesTxt(d) + (lbl ? ' · ' + lbl : '') + (w ? ' · נשמרה ' + w : '');
    }
    // תמונה מוטמעת גדולה לא נשמרת בשרת; בחזרה לוקחים אותה מהקטלוג
    function packItems(items) {
        return items.map(function (it) {
            var o = {};
            for (var k in it) if (Object.prototype.hasOwnProperty.call(it, k)) o[k] = it[k];
            if (typeof o.imgSrc === 'string' && o.imgSrc.indexOf('data:') === 0 && o.imgSrc.length > 2000) o.imgSrc = '';
            return o;
        });
    }
    function catalogImg(id) {
        try { var im = document.querySelector('.item-row[data-id="' + String(id).replace(/["\\]/g, '') + '"] img'); return im ? (im.getAttribute('src') || '') : ''; } catch (e) { return ''; }
    }
    function unpackItems(items) {
        return (Array.isArray(items) ? items : []).filter(function (it) { return it && typeof it === 'object'; }).map(function (it) {
            var o = {};
            for (var k in it) if (Object.prototype.hasOwnProperty.call(it, k)) o[k] = it[k];
            o.qty = Number(o.qty) || 0; o.length = Number(o.length) || 0; o.weight = Number(o.weight) || 0;
            if (!o.imgSrc && o.itemId) o.imgSrc = catalogImg(o.itemId);
            return o;
        });
    }
    function active() { return !!(token() && !isAdminCtx()); }
    function refreshCart() {
        try { if (typeof renderCart === 'function') renderCart(); } catch (e) {}
        try { if (typeof resetOrderButtons === 'function') resetOrderButtons(); } catch (e) {}
    }

    // ---------- טעינה מהשרת ----------
    function load() {
        var t = token();
        if (!t || isAdminCtx()) { st.token = t; st.loaded = false; st.drafts = { pergola: [], windows: [], curtain: [] }; st.curId = null; renderBar(); return; }
        st.token = t; st.loaded = false;
        rpc('klil_draft3_list', { p_token: t }).then(function (r) {
            if (t !== token()) return;
            if (!r || r.ok === false) { st.loaded = false; renderBar(); return; }
            st.loaded = true;
            st.drafts = { pergola: [], windows: [], curtain: [] };
            (Array.isArray(r.drafts) ? r.drafts : []).forEach(function (d) {
                if (d && d.id != null && okDiv(d.division) && Array.isArray(d.items) && d.items.length) st.drafts[d.division].push(d);
            });
            DIVS.forEach(sortDiv);
            if (st.curId != null && !findDraft(st.curId)) st.curId = null;
            st.lastSent = ''; st.limitDiv = ''; st.limitSnap = '';
            if (cart().length === 0 && !editingNo() && !st.prompted) {
                var a = activeDivision(), div = list(a).length ? a : newestDiv();
                if (div) { st.prompted = true; showList(div); }
            }
            renderBar();
        });
    }

    // ---------- שמירה ----------
    function snapshot(div) { return JSON.stringify({ d: div, i: packItems(cart()), n: notesVal() }); }
    // שומר את הסל הנוכחי בטיוטה שלו (או כחדשה). מחזיר Promise עם תשובת השרת.
    function saveNow() {
        var t = token(), div = curDivision(), items = cart();
        if (!t || !okDiv(div) || !items.length) return Promise.resolve(null);
        var snap = snapshot(div), payload = packItems(items), notes = notesVal(), id = st.curId;
        st.saving = true;
        return rpc('klil_draft3_put', { p_token: t, p_id: id, p_division: div, p_items: payload, p_notes: notes }).then(function (r) {
            st.saving = false;
            if (t !== token()) return null;
            if (r && r.ok && r.id != null) {
                if (id == null || String(st.curId) === String(id)) st.curId = r.id;
                st.lastSent = snap; st.limitDiv = ''; st.limitSnap = '';
                putLocal({ id: r.id, division: div, items: payload, notes: notes, updated_at: new Date().toISOString() });
            } else if (r && r.reason === 'not_found') {
                if (String(st.curId) === String(id)) st.curId = null;   // נמחקה במקום אחר: בפעם הבאה תישמר כחדשה
                dropLocal(id);
            } else if (r && r.reason === 'limit') {
                st.limitDiv = div; st.limitSnap = snap;
            }
            renderBar();
            return r;
        });
    }
    function tick() {
        var t = token();
        if (t !== st.token) { load(); return; }
        if (!t || isAdminCtx() || !st.loaded || editingNo() || st.saving) { renderBar(); return; }
        if (!cart().length) { st.curId = null; st.lastSent = ''; st.limitDiv = ''; renderBar(); return; }   // סל ריק לא מוחק כלום
        var div = curDivision();
        if (!okDiv(div)) return;
        var snap = snapshot(div);
        if (snap === st.lastSent) return;
        if (st.limitDiv === div && st.curId == null && list(div).length >= MAX) { renderBar(); return; }   // מחכה שימחק אחת
        saveNow();
    }
    function removeDraft(id) {
        var t = token(), d = findDraft(id);
        dropLocal(id);
        if (String(st.curId) === String(id)) { st.curId = null; st.lastSent = ''; }
        if (d && st.limitDiv === d.division) { st.limitDiv = ''; st.limitSnap = ''; }
        renderBar();
        if (!t || id == null) return Promise.resolve(null);
        return rpc('klil_draft3_delete', { p_token: t, p_id: id });
    }

    // ---------- החלפת תחום: הסל נשמר בצד ----------
    // מחזיר Promise(true) אם הסל נשמר בשרת והתרוקן; false אם לא (ואז ההודעה כבר הוצגה)
    function setAside() {
        if (!active() || !st.loaded) { toast('לא ניתן לשמור את הסל כרגע. נסה שוב בעוד רגע.', 'warning'); return Promise.resolve(false); }
        if (editingNo()) { toast('בזמן עריכת הזמנה שכבר נשלחה אי אפשר להחליף תחום.', 'warning'); return Promise.resolve(false); }
        var div = curDivision();
        if (!okDiv(div)) { toast('לא ניתן לזהות את התחום של הסל.', 'warning'); return Promise.resolve(false); }
        return saveNow().then(function (r) {
            if (!r || !r.ok) {
                if (r && r.reason === 'limit') { toast('יש כבר ' + MAX + ' הזמנות פתוחות ב' + divLabel(div) + '. כדי לשמור את זו בצד, מחק אחת מהן.', 'warning'); showList(div); }
                else toast('השמירה נכשלה, הסל לא התרוקן. נסה שוב.', 'error');
                return false;
            }
            setCart([]); setNotes('');
            st.curId = null; st.lastSent = '';
            refreshCart(); renderBar();
            toast('ההזמנה ב' + divLabel(div) + ' נשמרה בצד. תמצא אותה כשתחזור ל' + divLabel(div) + '.', 'success');
            return true;
        });
    }

    // ---------- המשך בטיוטה ----------
    function load1(d) {
        try { if (window.KlilDivisions && typeof window.KlilDivisions.activate === 'function') window.KlilDivisions.activate(d.division); } catch (e) {}
        setCart(unpackItems(d.items));
        st.curId = d.id;
        try { if (typeof window.startOrder === 'function') window.startOrder(); } catch (e) {}
        setNotes(d.notes || '');
        cart().forEach(function (it) { if (!it.imgSrc && it.itemId) it.imgSrc = catalogImg(it.itemId); });
        st.lastSent = snapshot(d.division);
        refreshCart();
        try { if (window.KlilDivisions && typeof window.KlilDivisions.apply === 'function') window.KlilDivisions.apply(); } catch (e) {}
        try { if (typeof switchSidebarTab === 'function') switchSidebarTab('cart'); } catch (e) {}
        renderBar();
        toast('ההזמנה שלא נשלחה חזרה לסל.', 'success');
    }
    function resume(id) {
        var d = findDraft(id);
        if (!d || editingNo()) return;
        if (String(st.curId) === String(id) && cart().length) return;
        if (!cart().length) { load1(d); return; }
        // יש סל אחר פתוח: שומרים אותו קודם בצד, ורק אז מחליפים (לעולם לא מערבבים)
        setAside().then(function (ok) { if (ok) { var d2 = findDraft(id); if (d2) load1(d2); } });
    }

    // ---------- אישור מחיקה שני ----------
    function confirmDelete(id, onYes) {
        var old = document.getElementById('klilDelConfirm');
        if (old) old.remove();
        var w = document.createElement('div');
        w.id = 'klilDelConfirm';
        w.innerHTML = '<div class="kd-box" role="dialog" aria-modal="true"><h3>לאשר מחיקה?</h3>' +
            '<div>הפריט שיימחק:</div><div class="kd-item"></div>' +
            '<div class="kd-row"><button type="button" class="kd-yes">כן, למחוק</button><button type="button" class="kd-no">ביטול</button></div></div>';
        w.querySelector('.kd-item').textContent = draftName(findDraft(id));
        w.querySelector('.kd-no').onclick = function () { w.remove(); };
        w.addEventListener('click', function (e) { if (e.target === w) w.remove(); });
        w.querySelector('.kd-yes').onclick = function () { w.remove(); onYes(); };
        document.body.appendChild(w);
        try { w.querySelector('.kd-no').focus(); } catch (e) {}
    }

    // ---------- רשימת ההזמנות הפתוחות בתחום ----------
    // כל שורה: מספר שורות + מתי נשמרה, "המשך" ו"מחק". למטה "הזמנה חדשה" (לא מוחקת כלום) ו"סגור".
    function showList(div) {
        if (!okDiv(div)) return;
        var old = document.getElementById('klilDraftAsk');
        if (old) old.remove();
        var l = list(div);
        if (!l.length) { renderBar(); return; }
        var w = document.createElement('div');
        w.id = 'klilDraftAsk';
        var curHere = cart().length > 0;
        var rows = l.map(function (d, i) {
            var mine = curHere && String(st.curId) === String(d.id);
            return '<div class="kda-item" data-id="' + esc(d.id) + '">' +
                '<div class="kda-txt"><b>הזמנה ' + (i + 1) + '</b> · ' + esc(linesTxt(d)) + (whenTxt(d) ? '<br><span class="kda-when">נשמרה ' + esc(whenTxt(d)) + '</span>' : '') +
                (mine ? '<br><span class="kda-when">זו שבסל עכשיו</span>' : '') + '</div>' +
                (mine ? '' : '<button type="button" class="kda-go">✏️ המשך</button>') +
                '<button type="button" class="kda-del">🗑️ מחק</button></div>';
        }).join('');
        var full = l.length >= MAX;
        w.innerHTML = '<div class="kda-box" role="dialog" aria-modal="true">' +
            '<h3>📝 הזמנות פתוחות' + (divLabel(div) ? ' ב' + esc(divLabel(div)) : '') + ' (' + l.length + ' מתוך ' + MAX + ')</h3>' +
            '<div class="kda-list">' + rows + '</div>' +
            '<div class="kda-row">' + (curHere ? '' : '<button type="button" class="kda-new">🆕 הזמנה חדשה</button>') +
            '<button type="button" class="kda-no">סגור</button></div>' +
            '<div class="kda-note">' + (full ? 'יש ' + MAX + ' הזמנות פתוחות, המקסימום. כדי להתחיל הזמנה חדשה, מחק אחת קודם.' : 'הזמנה חדשה לא מוחקת את הפתוחות. הן נשמרות עד שתשלח או תמחק אותן.') + '</div></div>';
        function close() { w.remove(); renderBar(); }
        w.querySelector('.kda-no').onclick = close;
        w.addEventListener('click', function (e) { if (e.target === w) close(); });
        Array.prototype.forEach.call(w.querySelectorAll('.kda-item'), function (row) {
            var id = row.getAttribute('data-id');
            var go = row.querySelector('.kda-go');
            if (go) go.onclick = function () { close(); resume(id); };
            var del = row.querySelector('.kda-del');
            // שם ההזמנה לאישור המחיקה הכללי של האתר, כך שיש אישור שני אחד בלבד, עם השם המלא
            del.setAttribute('data-name', draftName(findDraft(id)));
            del.onclick = function () {
                function doDel() { removeDraft(id); if (list(div).length) showList(div); else close(); }
                // האישור הכללי כבר שאל (ולחץ בשמנו): מוחקים. בלי האישור הכללי: שואלים כאן.
                if (del.__klilDelOk) doDel(); else confirmDelete(id, doDel);
            };
        });
        var nw = w.querySelector('.kda-new');
        if (nw) nw.onclick = function () {
            if (list(div).length >= MAX) { toast('יש כבר ' + MAX + ' הזמנות פתוחות ב' + divLabel(div) + '. מחק אחת כדי להתחיל חדשה.', 'warning'); return; }
            st.curId = null; close();
        };
        document.body.appendChild(w);
        try { (w.querySelector('.kda-go') || w.querySelector('.kda-no')).focus(); } catch (e) {}
    }
    // נשאר לתאימות: פותח את הרשימה של התחום
    function ask(mode, div) { showList(div); }

    // ---------- פס קבוע ----------
    // סל ריק: "יש לך N הזמנות פתוחות" בתחום שבו הלקוח נמצא (ואם אין, באחרון). סל מלא שלא נשמר כי יש כבר 3: אזהרה.
    function barDiv() {
        if (!st.loaded || !active() || editingNo()) return '';
        if (cart().length) { var cd = curDivision(); return (st.limitDiv === cd && st.curId == null) ? cd : ''; }
        var a = activeDivision();
        if (list(a).length) return a;
        return newestDiv();
    }
    function renderBar() {
        var div = barDiv();
        var bar = document.getElementById('klilDraftBar');
        if (!div) { if (bar) bar.remove(); document.body && document.body.classList.remove('klil-has-draft'); return; }
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'klilDraftBar';
            bar.setAttribute('role', 'status');
            bar.innerHTML = '<span class="kdb-t"></span><button type="button" class="kdb-go">📋 הצג הזמנות פתוחות</button>';
            bar.querySelector('.kdb-go').onclick = function () { showList(bar.getAttribute('data-div')); };
            document.body.appendChild(bar);
        }
        if (bar.getAttribute('data-div') !== div) bar.setAttribute('data-div', div);
        var n = list(div).length, want;
        if (cart().length) want = '⚠️ ההזמנה בסל לא נשמרת: יש כבר ' + MAX + ' הזמנות פתוחות ב' + esc(divLabel(div)) + '. מחק אחת כדי לשמור אותה.';
        else want = '📝 יש לך ' + (n === 1 ? 'הזמנה פתוחה אחת' : n + ' הזמנות פתוחות') + ' ב' + esc(divLabel(div));
        var t = bar.querySelector('.kdb-t');
        if (t.innerHTML !== want) t.innerHTML = want;
        document.body.classList.add('klil-has-draft');
    }

    // ---------- נבחר תחום (מ"החלף תחום" או מהזמנה חדשה) ----------
    function onPicked(div) {
        if (!active() || !st.loaded || editingNo() || cart().length) { renderBar(); return; }
        if (list(div).length) showList(div);
        renderBar();
    }
    window.addEventListener('klil:division-picked', function (e) {
        try { onPicked(e && e.detail ? e.detail.division : ''); } catch (x) {}
    });

    // ---------- עטיפות ----------
    function wrap() {
        // "הזמן שוב" / "הוסף להזמנה" ממלאים את הסל: הסל הקודם נשמר בטיוטה שלו, והסל החדש נשמר כהזמנה פתוחה חדשה
        var lo = window.loadOrderForEditing;
        if (typeof lo === 'function' && lo.__kdiv && !lo.__kdraft) {
            var w2 = function () {
                try { if (active() && st.loaded && !editingNo() && cart().length && snapshot(curDivision()) !== st.lastSent) saveNow(); } catch (e) {}
                var prevId = st.curId;
                var r = lo.apply(this, arguments);
                try { if (st.curId === prevId) { st.curId = null; st.lastSent = ''; } } catch (e) {}
                return r;
            };
            w2.__kdiv = true; w2.__kdraft = true; window.loadOrderForEditing = w2;
        }
        // הסרת השורה האחרונה מהסל מוחקת את הטיוטה של הסל הזה (הסל ריק)
        var rf = window.removeFromCart;
        if (typeof rf === 'function' && !rf.__kdraft) {
            var w3 = function () {
                var id = st.curId;
                var r = rf.apply(this, arguments);
                if (id != null && !editingNo() && cart().length === 0) removeDraft(id);
                return r;
            };
            w3.__kdraft = true; window.removeFromCart = w3;
        }
        // שליחה מוצלחת לספק מוחקת את הטיוטה של הסל הזה בלבד
        var po = window.placeOrder;
        if (typeof po === 'function' && !po.__kdraft) {
            var w4 = function () {
                var wasNew = !editingNo();
                var hadItems = cart().length > 0;
                var id = st.curId;
                var before = window.__klilJustSentOrder;
                var res = po.apply(this, arguments);
                Promise.resolve(res).then(function () {
                    if (wasNew && hadItems && id != null && cart().length === 0 && window.__klilJustSentOrder && window.__klilJustSentOrder !== before) removeDraft(id);
                }, function () {});
                return res;
            };
            w4.__kdraft = true; window.placeOrder = w4;
        }
    }

    var css = '' +
        '#klilDraftBar{position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:25000;direction:rtl;display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;' +
        'background:#fff7e6;border:2px solid #f39c12;border-radius:12px;padding:7px 12px;box-shadow:0 6px 18px rgba(0,0,0,.18);font-weight:700;color:#7a4b00;max-width:calc(100vw - 16px);box-sizing:border-box}' +
        '#klilDraftBar button{border:none;border-radius:8px;padding:6px 12px;font-weight:700;cursor:pointer;font-family:inherit;font-size:.9rem}' +
        '#klilDraftBar .kdb-go{background:#002060;color:#fff}' +
        '#klilDraftBar .kdb-del{background:#fff;color:#c0392b;border:1px solid #e6b0aa}' +
        '#klilDraftAsk{position:fixed;inset:0;background:rgba(11,42,91,.45);z-index:29000;display:flex;align-items:center;justify-content:center;padding:12px;direction:rtl}' +
        '#klilDraftAsk .kda-box{background:#fff;border-radius:14px;max-width:440px;width:100%;padding:20px 22px;box-shadow:0 14px 36px rgba(0,0,0,.25);color:#1f2d3d}' +
        '#klilDraftAsk h3{margin:0 0 6px;color:#0b2a5b;font-size:1.15rem}' +
        '#klilDraftAsk .kda-meta{background:#f4f6f9;border:1px solid #d6dee8;border-radius:8px;padding:8px 10px;font-weight:700;margin:6px 0 10px}' +
        '#klilDraftAsk .kda-list{display:flex;flex-direction:column;gap:8px;margin:10px 0 12px;max-height:50vh;overflow:auto}' +
        '#klilDraftAsk .kda-item{display:flex;align-items:center;gap:8px;background:#f4f6f9;border:1px solid #d6dee8;border-radius:8px;padding:8px 10px}' +
        '#klilDraftAsk .kda-txt{flex:1;min-width:0}' +
        '#klilDraftAsk .kda-when{font-size:.82rem;color:#667}' +
        '#klilDraftAsk .kda-row{display:flex;gap:8px;flex-wrap:wrap}' +
        '#klilDraftAsk button{border:none;border-radius:8px;padding:9px 14px;font-weight:700;cursor:pointer;font-family:inherit}' +
        '#klilDraftAsk .kda-go,#klilDraftAsk .kda-new{background:#002060;color:#fff}' +
        '#klilDraftAsk .kda-del{background:#fff;color:#c0392b;border:1px solid #e6b0aa}' +
        '#klilDraftAsk .kda-no{background:#eef1f5;color:#334}' +
        '#klilDraftAsk .kda-note{margin-top:10px;font-size:.82rem;color:#667}' +
        '#klilDelConfirm{position:fixed;inset:0;background:rgba(11,42,91,0.35);display:flex;align-items:center;justify-content:center;z-index:99999;direction:rtl}' +
        '#klilDelConfirm .kd-box{background:#fff;border-radius:10px;max-width:420px;width:92%;padding:20px 22px;box-shadow:0 10px 30px rgba(0,0,0,0.2);font-family:inherit;color:#1f2d3d}' +
        '#klilDelConfirm h3{margin:0 0 8px;color:#0b2a5b;font-size:1.08rem}' +
        '#klilDelConfirm .kd-item{background:#f4f6f9;border:1px solid #d6dee8;border-radius:6px;padding:8px 10px;margin:8px 0 14px;font-weight:700;word-break:break-word}' +
        '#klilDelConfirm .kd-row{display:flex;gap:8px}' +
        '#klilDelConfirm .kd-yes{background:#c0392b;color:#fff;border:none;border-radius:6px;padding:8px 14px;font-weight:700;cursor:pointer}' +
        '#klilDelConfirm .kd-no{background:#eef1f5;color:#334;border:none;border-radius:6px;padding:8px 14px;font-weight:700;cursor:pointer}' +
        '@media (max-width:600px){#klilDraftBar{top:auto;bottom:74px;font-size:.88rem}}';

    function boot() {
        if (!document.getElementById('klilDraftCss')) {
            var s = document.createElement('style'); s.id = 'klilDraftCss'; s.textContent = css; document.head.appendChild(s);
        }
        wrap();
        load();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 900); });
    else setTimeout(boot, 900);
    setInterval(function () { try { wrap(); tick(); } catch (e) {} }, 1200);

    window.KlilOrderDraft = { _st: st, load: load, resume: resume, remove: removeDraft, ask: ask, list: showList, setAside: setAside };
})();
