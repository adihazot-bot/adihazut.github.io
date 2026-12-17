/* klil-order-draft.js — הזמנה שלא נשלחה (יורם 17.12.2026).
   הסל של הלקוח נשמר בשרת בכל שינוי (טבלה klil_order_drafts, לקוח רואה רק את שלו).
   אחרי רענון או ממכשיר אחר: חלון "יש לך הזמנה שלא נשלחה", ופס קבוע עם "המשך לערוך" ו"מחק" (מחיקה עם אישור שני).
   הטיוטה לא נשלחת לבד אף פעם; אחרי שליחה מוצלחת היא נמחקת.
   להחזרה: למחוק את תגית הסקריפט ב-index.html. */
(function () {
    'use strict';
    if (window.KlilOrderDraft) return;

    var st = {
        token: '',        // הטוקן שלפיו נטענה הטיוטה
        loaded: false,    // נקרא מהשרת לטוקן הזה
        draft: null,      // { division, items, notes, updated_at } או null
        owned: false,     // הסל הנוכחי הוא הטיוטה (מותר לשמור)
        lastSent: '',     // מה נשמר לאחרונה (JSON)
        saving: false,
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
    function notesVal() { var n = document.getElementById('orderGeneralNotes'); return n ? String(n.value || '') : ''; }
    function divLabel(d) {
        try { if (window.KlilDivisions && d) return window.KlilDivisions.label(d) || ''; } catch (e) {}
        return '';
    }
    function curDivision() {
        try { var cd = window.KlilDivisions && window.KlilDivisions.cartDiv(); return cd ? cd.division : ''; } catch (e) { return ''; }
    }
    function draftName(d) {
        d = d || st.draft;
        if (!d) return 'הזמנה שלא נשלחה';
        var n = (d.items || []).length;
        var lbl = divLabel(d.division);
        return 'הזמנה שלא נשלחה – ' + n + (n === 1 ? ' שורה' : ' שורות') + (lbl ? ' · ' + lbl : '');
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

    // ---------- טעינה מהשרת ----------
    function load() {
        var t = token();
        if (!t || isAdminCtx()) { st.token = t; st.loaded = false; st.draft = null; st.owned = false; renderBar(); return; }
        st.token = t; st.loaded = false;
        rpc('klil_draft_get', { p_token: t }).then(function (r) {
            if (t !== token()) return;
            if (!r || r.ok === false) { st.loaded = false; renderBar(); return; }
            st.loaded = true;
            st.draft = (r.draft && Array.isArray(r.draft.items) && r.draft.items.length) ? r.draft : null;
            if (!st.draft) {
                st.owned = true;
                st.lastSent = '';
            } else if (cart().length === 0 && !editingNo()) {
                st.owned = false;
                if (!st.prompted) { st.prompted = true; ask('load'); }
            } else {
                // יש כבר סל פעיל בדף הזה: לא דורסים אותו ולא שומרים עליו עד שהלקוח יחליט
                st.owned = false;
            }
            renderBar();
        });
    }

    // ---------- שמירה אוטומטית ----------
    function snapshot() { return JSON.stringify({ i: packItems(cart()), n: notesVal() }); }
    function tick() {
        var t = token();
        if (t !== st.token) { load(); return; }
        if (!t || isAdminCtx() || !st.loaded || !st.owned || editingNo() || st.saving) { renderBar(); return; }
        var items = cart();
        if (!items.length) return;               // סל ריק לא מוחק כלום (יציאה, ניקוי וכו')
        var snap = snapshot();
        if (snap === st.lastSent) return;
        st.saving = true;
        var payload = packItems(items);
        rpc('klil_draft_put', { p_token: t, p_division: curDivision() || null, p_items: payload, p_notes: notesVal() }).then(function (r) {
            st.saving = false;
            if (r && r.ok) {
                st.lastSent = snap;
                st.draft = { division: curDivision(), items: payload, notes: notesVal(), updated_at: new Date().toISOString() };
            }
        });
    }
    function removeDraft() {
        var t = token();
        st.draft = null; st.lastSent = ''; st.owned = true;
        renderBar();
        if (!t) return Promise.resolve(null);
        return rpc('klil_draft_delete', { p_token: t });
    }

    // ---------- המשך בטיוטה ----------
    function resume() {
        var d = st.draft;
        if (!d) return;
        setCart(unpackItems(d.items));
        st.owned = true;
        renderBar();
        try { if (typeof window.startOrder === 'function') window.startOrder(); } catch (e) {}
        var n = document.getElementById('orderGeneralNotes');
        if (n) n.value = d.notes || '';
        cart().forEach(function (it) { if (!it.imgSrc && it.itemId) it.imgSrc = catalogImg(it.itemId); });
        st.lastSent = snapshot();
        try { if (typeof renderCart === 'function') renderCart(); } catch (e) {}
        try { if (typeof resetOrderButtons === 'function') resetOrderButtons(); } catch (e) {}
        try { if (window.KlilDivisions && typeof window.KlilDivisions.apply === 'function') window.KlilDivisions.apply(); } catch (e) {}
        try { if (typeof switchSidebarTab === 'function') switchSidebarTab('cart'); } catch (e) {}
        try { if (typeof showToast === 'function') showToast('ההזמנה שלא נשלחה חזרה לסל.', 'success'); } catch (e) {}
    }

    // ---------- אישור מחיקה שני ----------
    function confirmDelete(onYes) {
        var old = document.getElementById('klilDelConfirm');
        if (old) old.remove();
        var w = document.createElement('div');
        w.id = 'klilDelConfirm';
        w.innerHTML = '<div class="kd-box" role="dialog" aria-modal="true"><h3>לאשר מחיקה?</h3>' +
            '<div>הפריט שיימחק:</div><div class="kd-item"></div>' +
            '<div class="kd-row"><button type="button" class="kd-yes">כן, למחוק</button><button type="button" class="kd-no">ביטול</button></div></div>';
        w.querySelector('.kd-item').textContent = draftName();
        w.querySelector('.kd-no').onclick = function () { w.remove(); };
        w.addEventListener('click', function (e) { if (e.target === w) w.remove(); });
        w.querySelector('.kd-yes').onclick = function () { w.remove(); onYes(); };
        document.body.appendChild(w);
        try { w.querySelector('.kd-no').focus(); } catch (e) {}
    }

    // ---------- חלון "יש לך הזמנה שלא נשלחה" ----------
    // mode 'load': המשך לערוך / מחק / לא עכשיו.  mode 'start': המשך לערוך / התחל חדשה / ביטול.
    function ask(mode, onNew) {
        if (!st.draft) { if (onNew) onNew(); return; }
        var old = document.getElementById('klilDraftAsk');
        if (old) old.remove();
        var d = st.draft;
        var when = '';
        try { if (d.updated_at) when = new Date(d.updated_at).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) {}
        var w = document.createElement('div');
        w.id = 'klilDraftAsk';
        w.innerHTML = '<div class="kda-box" role="dialog" aria-modal="true">' +
            '<h3>📝 יש לך הזמנה שלא נשלחה</h3>' +
            '<div class="kda-meta">' + esc(draftName(d)) + (when ? ' · נשמרה ' + esc(when) : '') + '</div>' +
            '<div class="kda-q">' + (mode === 'start' ? 'להמשיך בה או להתחיל הזמנה חדשה?' : 'לחזור אליה ולהמשיך לערוך?') + '</div>' +
            '<div class="kda-row">' +
            '<button type="button" class="kda-go">✏️ המשך לערוך</button>' +
            (mode === 'start' ? '<button type="button" class="kda-new">🆕 התחל חדשה</button>' : '<button type="button" class="kda-del">🗑️ מחק</button>') +
            '<button type="button" class="kda-no">' + (mode === 'start' ? 'ביטול' : 'לא עכשיו') + '</button>' +
            '</div><div class="kda-note">' + (mode === 'start' ? 'התחלה חדשה מוחקת את ההזמנה שלא נשלחה, אחרי אישור.' : 'ההזמנה נשמרת עד שתשלח אותה או תמחק אותה.') + '</div></div>';
        function close() { w.remove(); }
        w.querySelector('.kda-no').onclick = close;
        w.addEventListener('click', function (e) { if (e.target === w) close(); });
        w.querySelector('.kda-go').onclick = function () { close(); resume(); };
        var del = w.querySelector('.kda-del');
        if (del) del.onclick = function () { close(); confirmDelete(function () { removeDraft(); }); };
        var nw = w.querySelector('.kda-new');
        if (nw) nw.onclick = function () { close(); confirmDelete(function () { removeDraft(); if (onNew) onNew(); }); };
        document.body.appendChild(w);
        try { w.querySelector('.kda-go').focus(); } catch (e) {}
    }

    // ---------- פס קבוע ----------
    function renderBar() {
        var show = !!(st.loaded && st.draft && !st.owned && token() && !isAdminCtx());
        var bar = document.getElementById('klilDraftBar');
        if (!show) { if (bar) bar.remove(); document.body && document.body.classList.remove('klil-has-draft'); return; }
        var txt = esc(draftName());
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'klilDraftBar';
            bar.setAttribute('role', 'status');
            bar.innerHTML = '<span class="kdb-t"></span><button type="button" class="kdb-go">✏️ המשך לערוך</button><button type="button" class="kdb-del">🗑️ מחק</button>';
            bar.querySelector('.kdb-go').onclick = function () { resume(); };
            bar.querySelector('.kdb-del').onclick = function () {
                var b = this;
                if (b.__klilDelOk) { removeDraft(); return; }   // כבר אושר בחלון האישור הכללי
                confirmDelete(function () { removeDraft(); });
            };
            document.body.appendChild(bar);
        }
        var t = bar.querySelector('.kdb-t');
        var want = '📝 יש לך ' + txt;
        if (t.innerHTML !== want) t.innerHTML = want;
        document.body.classList.add('klil-has-draft');
    }

    // ---------- עטיפות ----------
    function wrap() {
        // הזמנה חדשה: אם יש טיוטה שלא נטענה, שואלים קודם
        var sb = window.startBrandNewOrder;
        if (typeof sb === 'function' && sb.__kdiv && !sb.__kdraft) {
            var w1 = function () {
                var self = this, args = arguments;
                if (st.loaded && st.draft && !st.owned && !isAdminCtx() && token()) {
                    ask('start', function () { sb.apply(self, args); });
                    return;
                }
                return sb.apply(self, args);
            };
            w1.__kdiv = true; w1.__kdraft = true; window.startBrandNewOrder = w1;
        }
        // "+ הזמנה חדשה" באזור הלקוח ו"עבור להזמנה" קוראים ל-startOrder: סל ריק + טיוטה שלא נטענה → שואלים קודם
        var so = window.startOrder;
        if (typeof so === 'function' && so.__kdiv && !so.__kdraft) {
            var w0 = function () {
                var self = this, args = arguments;
                if (st.loaded && st.draft && !st.owned && !isAdminCtx() && token() && !editingNo() && cart().length === 0) {
                    ask('start', function () { so.apply(self, args); });
                    return;
                }
                return so.apply(self, args);
            };
            w0.__kdiv = true; w0.__kdraft = true; window.startOrder = w0;
        }
        // "הזמן שוב" / "הוסף להזמנה" ממלאים את הסל: אם יש טיוטה שלא נטענה, שואלים קודם
        var lo = window.loadOrderForEditing;
        if (typeof lo === 'function' && lo.__kdiv && !lo.__kdraft) {
            var w2 = function () {
                var self = this, args = arguments;
                if (st.loaded && st.draft && !st.owned && !isAdminCtx() && token()) {
                    ask('start', function () { lo.apply(self, args); });
                    return;
                }
                return lo.apply(self, args);
            };
            w2.__kdiv = true; w2.__kdraft = true; window.loadOrderForEditing = w2;
        }
        // הסרת השורה האחרונה מהסל מוחקת את הטיוטה (הסל ריק)
        var rf = window.removeFromCart;
        if (typeof rf === 'function' && !rf.__kdraft) {
            var w3 = function () {
                var r = rf.apply(this, arguments);
                if (st.owned && !editingNo() && cart().length === 0 && st.draft) removeDraft();
                return r;
            };
            w3.__kdraft = true; window.removeFromCart = w3;
        }
        // שליחה מוצלחת לספק מוחקת את הטיוטה
        var po = window.placeOrder;
        if (typeof po === 'function' && !po.__kdraft) {
            var w4 = function () {
                var wasNew = !editingNo();
                var hadItems = cart().length > 0;
                var before = window.__klilJustSentOrder;
                var res = po.apply(this, arguments);
                Promise.resolve(res).then(function () {
                    if (wasNew && hadItems && st.owned && cart().length === 0 && window.__klilJustSentOrder && window.__klilJustSentOrder !== before) removeDraft();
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
        '#klilDraftAsk .kda-q{margin-bottom:12px}' +
        '#klilDraftAsk .kda-row{display:flex;gap:8px;flex-wrap:wrap}' +
        '#klilDraftAsk button{border:none;border-radius:8px;padding:9px 14px;font-weight:700;cursor:pointer;font-family:inherit}' +
        '#klilDraftAsk .kda-go{background:#002060;color:#fff}' +
        '#klilDraftAsk .kda-new,#klilDraftAsk .kda-del{background:#fff;color:#c0392b;border:1px solid #e6b0aa}' +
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

    window.KlilOrderDraft = { _st: st, load: load, resume: resume, remove: removeDraft, ask: ask };
})();
