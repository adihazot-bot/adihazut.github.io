/* klil-order-review.js — "צפה בהזמנה" (יורם 17.12.2026).
   הכפתור בסל ובסרגל התחתון פותח חלון עם ההזמנה: עריכת כמות, אורך וצבע, הסרת שורה,
   "המשך להזמין" (חוזר לבחירה, הכול נשמר) ו"שלח לספק" (אותה שליחה בדיוק כמו קודם).
   להחזרה: למחוק את תגית הסקריפט ב-index.html. */
(function () {
    'use strict';

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function cart() { return (typeof orderCart !== 'undefined' && Array.isArray(orderCart)) ? orderCart : []; }
    function defColor() {
        var g = document.getElementById('global-color');
        return (g && g.value && g.value.trim()) || 'לבן';
    }
    function pricingCust() {
        try { return typeof getPricingCustomerForActiveOrder === 'function' ? getPricingCustomerForActiveOrder(null) : null; } catch (e) { return null; }
    }
    function money(n) { return typeof formatIlsMoney === 'function' ? formatIlsMoney(n) : (Number(n || 0).toFixed(2) + ' ₪'); }
    function editingNo() { return (typeof activeEditingOrderNumber !== 'undefined' && activeEditingOrderNumber) ? activeEditingOrderNumber : null; }

    function viewLabel() {
        var n = editingNo();
        return n ? '👁️ צפה בעדכון הזמנה #' + esc(n) : '👁️ צפה בהזמנה';
    }
    function relabel() {
        ['btnPlaceOrder', 'btnSidebarSubmitOrder'].forEach(function (id) {
            var b = document.getElementById(id);
            if (!b) return;
            var want = viewLabel();
            if (b.innerHTML !== want) b.innerHTML = want;
            var fn = typeof window.openOrderFormView === 'function' ? 'openOrderFormView()' : 'openOrderReview()';
            if (b.getAttribute('onclick') !== fn) b.setAttribute('onclick', fn);
        });
    }

    var css = '' +
        '#klilReviewOverlay{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:30000;display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box}' +
        '#klilReviewOverlay .krv-box{background:#fff;border-radius:14px;width:100%;max-width:980px;max-height:94vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,.3);direction:rtl}' +
        '#klilReviewOverlay .krv-head{background:#002060;color:#fff;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;gap:8px}' +
        '#klilReviewOverlay .krv-head b{font-size:1.08rem}' +
        '#klilReviewOverlay .krv-brand{display:flex;align-items:flex-end;direction:rtl;background:#fff;border-radius:6px;padding:3px 6px}#klilReviewOverlay .krv-brand img{height:30px;width:auto;display:block}' +
        '#klilReviewOverlay .krv-gw{color:#EC8F56;font-family:"Arial Black",Heebo,Tahoma,sans-serif;font-weight:900;font-size:10px;line-height:.8;margin:0 0 3px -6px;position:relative}' +
        '#klilReviewOverlay .krv-x{background:transparent;border:none;color:#fff;font-size:1.3rem;cursor:pointer}' +
        '#klilReviewOverlay .krv-body{overflow-y:auto;padding:10px 14px;background:#f8fafc;flex:1}' +
        '#klilReviewOverlay .krv-line{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin-bottom:8px;display:grid;grid-template-columns:56px 1fr auto;gap:10px;align-items:center}' +
        '#klilReviewOverlay .krv-line img{width:56px;height:56px;object-fit:contain;border:1px solid #e2e8f0;border-radius:6px;background:#fff}' +
        '#klilReviewOverlay .krv-noimg{width:56px;height:56px;border:1px dashed #cbd5e1;border-radius:6px}' +
        '#klilReviewOverlay .krv-title{font-weight:bold;color:#002060;font-size:.95rem}' +
        '#klilReviewOverlay .krv-meta{font-size:.78rem;color:#475569;margin-top:2px}' +
        '#klilReviewOverlay .krv-fields{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}' +
        '#klilReviewOverlay .krv-fields label{display:flex;flex-direction:column;font-size:.74rem;color:#334155;font-weight:bold;gap:2px}' +
        '#klilReviewOverlay .krv-fields input{width:84px;padding:5px 6px;border:1.5px solid #cbd5e1;border-radius:6px;font-size:.9rem}' +
        '#klilReviewOverlay .krv-fields input.krv-col{width:120px}' +
        '#klilReviewOverlay .krv-side{display:flex;flex-direction:column;align-items:flex-end;gap:6px}' +
        '#klilReviewOverlay .krv-sub{font-weight:bold;color:#002060;white-space:nowrap}' +
        '#klilReviewOverlay .krv-rm{background:#fee2e2;color:#b91c1c;border:1px solid #fecaca;border-radius:6px;padding:4px 10px;font-weight:bold;cursor:pointer;font-size:.8rem}' +
        '#klilReviewOverlay .krv-notes{width:100%;box-sizing:border-box;min-height:54px;border:1.5px solid #cbd5e1;border-radius:8px;padding:6px 8px;font-family:inherit;font-size:.88rem}' +
        '#klilReviewOverlay .krv-sum{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:8px 12px;margin-top:8px;font-size:.9rem}' +
        '#klilReviewOverlay .krv-sum div{display:flex;justify-content:space-between;padding:2px 0}' +
        '#klilReviewOverlay .krv-sum .krv-grand{font-weight:bold;color:#002060;border-top:1px solid #e2e8f0;margin-top:4px;padding-top:6px;font-size:1rem}' +
        '#klilReviewOverlay .krv-foot{display:flex;gap:10px;padding:10px 14px;background:#fff;border-top:1px solid #e2e8f0;flex-wrap:wrap}' +
        '#klilReviewOverlay .krv-foot button{flex:1;min-width:150px;border:none;border-radius:9px;padding:11px;font-weight:bold;font-size:.98rem;cursor:pointer}' +
        '#klilReviewOverlay .krv-back{background:#e2e8f0;color:#0f172a}' +
        '#klilReviewOverlay .krv-send{background:#002060;color:#fff}' +
        '@media (max-width:600px){#klilReviewOverlay{padding:0}#klilReviewOverlay .krv-box{max-height:100vh;height:100%;border-radius:0}' +
        '#klilReviewOverlay .krv-line{grid-template-columns:46px 1fr}#klilReviewOverlay .krv-line img,#klilReviewOverlay .krv-noimg{width:46px;height:46px}' +
        '#klilReviewOverlay .krv-side{grid-column:1 / -1;flex-direction:row;justify-content:space-between;align-items:center}' +
        '#klilReviewOverlay .krv-fields input{width:70px}#klilReviewOverlay .krv-fields input.krv-col{width:100px}}';
    var st = document.createElement('style');
    st.id = 'klilOrderReviewStyle';
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);

    function lineSubHtml(item) {
        var pc = pricingCust();
        if (!pc || typeof calculateOrderItemPricing !== 'function') return '';
        var p = calculateOrderItemPricing(item, pc, defColor());
        return p.lineSubtotal > 0 ? money(p.lineSubtotal) : 'ללא מחיר';
    }
    function weightTxt(item) { return Number(item.weight) > 0 ? Number(item.weight).toFixed(2) + ' ק״ג' : 'לפי יחידה'; }

    function sumHtml() {
        var items = cart(), tw = 0, tq = 0;
        items.forEach(function (it) { tw += Number(it.weight) || 0; tq += Number(it.qty) || 0; });
        var h = '<div><span>שורות:</span><b>' + items.length + '</b></div><div><span>מוטות:</span><b>' + tq + '</b></div><div><span>משקל:</span><b>' + tw.toFixed(2) + ' ק״ג</b></div>';
        var pc = pricingCust();
        if (pc && typeof calculateOrderFinancialTotals === 'function') {
            var t = calculateOrderFinancialTotals(items, pc, defColor());
            h += '<div><span>סה״כ לפני מע״מ:</span><b>' + money(t.subtotal) + '</b></div>' +
                '<div><span>מע״מ ' + t.vatRatePct + '%:</span><b>' + money(t.vatAmount) + '</b></div>' +
                '<div class="krv-grand"><span>סה״כ כולל מע״מ:</span><span>' + money(t.totalWithVat) + '</span></div>';
        }
        return h;
    }

    function render() {
        var ov = document.getElementById('klilReviewOverlay');
        if (!ov) return;
        var items = cart();
        var body = ov.querySelector('.krv-body');
        var lines = items.map(function (it, i) {
            var code = '';
            try { code = typeof getProfileBarcodeCode === 'function' ? getProfileBarcodeCode(it.itemId, it.cat) : (it.cat || ''); } catch (e) { code = it.cat || ''; }
            var img = it.imgSrc ? '<img src="' + esc(it.imgSrc) + '" alt="">' : '<div class="krv-noimg"></div>';
            return '<div class="krv-line" data-i="' + i + '">' + img +
                '<div><div class="krv-title">' + (i + 1) + '. ' + esc(it.desc) + '</div>' +
                '<div class="krv-meta">מק״ט: <b>' + esc(code) + '</b> | <span class="krv-w">' + weightTxt(it) + '</span>' + (it.note ? ' | הערה: ' + esc(it.note) : '') + '</div>' +
                '<div class="krv-fields">' +
                '<label>📦 יחידות<input type="number" min="1" step="1" data-f="qty" value="' + esc(Number(it.qty) || 1) + '"></label>' +
                '<label>📏 אורך (מ׳)<input type="number" min="0.5" step="0.5" data-f="length" value="' + esc(Number(it.length) || 6) + '"></label>' +
                '<label>🎨 צבע<input type="text" class="krv-col" data-f="color" value="' + esc(it.color || defColor()) + '"></label>' +
                '</div></div>' +
                '<div class="krv-side"><span class="krv-sub">' + lineSubHtml(it) + '</span><button type="button" class="krv-rm" data-rm="' + i + '" data-name="' + esc((code ? code + ' – ' : '') + (it.desc || '')) + '">🗑️ הסר שורה</button></div>' +
                '</div>';
        }).join('');
        var notesEl = document.getElementById('orderGeneralNotes');
        body.innerHTML = (lines || '<div style="text-align:center;padding:20px;color:#64748b">הסל ריק.</div>') +
            '<div style="margin-top:6px"><div style="font-weight:bold;font-size:.84rem;color:#334155;margin-bottom:3px">📝 הערות להזמנה</div>' +
            '<textarea class="krv-notes">' + esc(notesEl ? notesEl.value : '') + '</textarea></div>' +
            '<div class="krv-sum">' + sumHtml() + '</div>';
        var sendBtn = ov.querySelector('.krv-send');
        if (sendBtn) {
            sendBtn.textContent = editingNo() ? '📤 שלח עדכון הזמנה לספק' : '📤 שלח לספק';
            sendBtn.disabled = items.length === 0;
            sendBtn.style.opacity = items.length ? '1' : '.5';
        }
    }

    function refreshLine(i) {
        var ov = document.getElementById('klilReviewOverlay');
        var it = cart()[i];
        if (!ov || !it) return;
        var row = ov.querySelector('.krv-line[data-i="' + i + '"]');
        if (row) {
            var w = row.querySelector('.krv-w'); if (w) w.textContent = weightTxt(it);
            var s = row.querySelector('.krv-sub'); if (s) s.innerHTML = lineSubHtml(it);
        }
        var sum = ov.querySelector('.krv-sum'); if (sum) sum.innerHTML = sumHtml();
    }

    function syncSidebar() {
        try { if (typeof renderCart === 'function') renderCart(); } catch (e) {}
        relabel();
    }

    function close() {
        var ov = document.getElementById('klilReviewOverlay');
        if (ov) ov.remove();
        document.body.style.overflow = '';
        syncSidebar();
        if (window.__krvBackToForm) {
            window.__krvBackToForm = false;
            if (cart().length && typeof window.openOrderFormView === 'function') window.openOrderFormView();
        }
    }

    window.openOrderReview = function () {
        if (!cart().length) {
            if (typeof showToast === 'function') showToast('ההזמנה ריקה. אנא הוסף פריטים לסל קודם.', 'error');
            return;
        }
        var old = document.getElementById('klilReviewOverlay');
        if (old) old.remove();
        var ov = document.createElement('div');
        ov.id = 'klilReviewOverlay';
        ov.innerHTML = '<div class="krv-box" role="dialog" aria-label="צפייה בהזמנה">' +
            '<div class="krv-head"><span class="krv-brand"><img src="klil-logo-header.png" alt="קליל גולן"><span class="krv-gw">גולן</span></span><b>' + (editingNo() ? '👁️ צפייה בעדכון הזמנה #' + esc(editingNo()) : '👁️ צפייה בהזמנה') + '</b>' +
            '<button type="button" class="krv-x" title="סגור">✕</button></div>' +
            '<div class="krv-body"></div>' +
            '<div class="krv-foot"><button type="button" class="krv-back">' + (window.__krvBackToForm ? '✅ חזרה לטופס ההזמנה' : '↩️ המשך להזמין') + '</button>' +
            '<button type="button" class="krv-send">📤 שלח לספק</button></div></div>';
        document.body.appendChild(ov);
        document.body.style.overflow = 'hidden';

        ov.addEventListener('click', function (e) {
            if (e.target === ov || e.target.closest('.krv-x') || e.target.closest('.krv-back')) { close(); return; }
            var rm = e.target.closest('[data-rm]');
            if (rm) {
                var i = Number(rm.getAttribute('data-rm'));
                var it = cart()[i];
                if (!it) return;
                // the site's own second confirm (klil-admin-nav) already asked and names the item; ask here only if it did not run
                if (!rm.__klilDelOk && !confirm('להסיר מההזמנה את "' + (it.desc || '') + '"?')) return;
                if (typeof removeFromCart === 'function') removeFromCart(i); else cart().splice(i, 1);
                if (!cart().length) { close(); return; }
                render();
                return;
            }
            if (e.target.closest('.krv-send')) {
                if (!cart().length) return;
                var ovEl = document.getElementById('klilReviewOverlay');
                if (ovEl) ovEl.remove();
                window.__krvBackToForm = false;
                document.body.style.overflow = '';
                syncSidebar();
                if (typeof window.placeOrder === 'function') window.placeOrder();
            }
        });
        ov.addEventListener('input', function (e) {
            var t = e.target;
            if (t.classList && t.classList.contains('krv-notes')) {
                var n = document.getElementById('orderGeneralNotes');
                if (n) n.value = t.value;
                return;
            }
            var f = t.getAttribute && t.getAttribute('data-f');
            if (!f) return;
            var row = t.closest('.krv-line');
            var i = row ? Number(row.getAttribute('data-i')) : -1;
            if (i < 0 || typeof updateCartItemFieldInline !== 'function') return;
            updateCartItemFieldInline(i, f, t.value, null);
            refreshLine(i);
        });
        render();
    };

    // כפתורי השליחה בסל ובסרגל התחתון הופכים ל"צפה בהזמנה". הקוד הישן כותב עליהם שוב אחרי כל שינוי בסל,
    // לכן התווית מתעדכנת אחרי כל ציור של הסל
    function wrap(name) {
        var orig = window[name];
        if (typeof orig !== 'function' || orig.__krv) return;
        var w = function () { var r = orig.apply(this, arguments); try { relabel(); } catch (e) {} return r; };
        w.__krv = true;
        window[name] = w;
    }
    function init() {
        ['renderCart', 'configureInternalOrderSubmissionButtons', 'resetOrderButtons', 'updateActiveOrderBanner'].forEach(wrap);
        relabel();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
    setTimeout(init, 1500);
})();

/* הסל בצד (מחשב): הסל ממלא את הגובה עד הסרגל התחתון, באותו גובה של החלון שלידו (יורם 17.12, 18:13). גובה הסל נקבע כך שהתחתית שלו, עם "צפה בהזמנה", נשארת מעל הסרגל הכחול התחתון (יורם 17.12) */
(function () {
    'use strict';
    var st = document.createElement('style');
    st.textContent = '@media (min-width:769px){' +
        '#cart-section{max-height:var(--klil-cart-max,calc(100vh - 125px)) !important;height:var(--klil-cart-max,calc(100vh - 125px)) !important;padding-bottom:12px !important}' +
        '#cart-section #sidebarCartViewWrap,#cart-section #sidebarOrdersViewWrap{padding-bottom:0 !important}}' +
        /* חלון אחד וגלילה אחת בסל שבצד: בלי "ההזמנות שלי" (יש כפתור למעלה) ובלי גלילה פנימית (יורם 17.12, 18:15) */
        '#sidebarModeTabs,#sidebarOrdersViewWrap{display:none !important}#sidebarCartViewWrap{display:flex !important}' +
        '#cart-items{max-height:none !important;overflow:visible !important;flex:0 0 auto !important}' +
        '#cart-section{overflow-y:auto !important;overflow-x:hidden !important}' +
        '#excelModalOverlay.krv-form .order-header-with-side-qr{grid-template-columns:1fr !important}' +
        '#klilCartViewBar{position:sticky;bottom:0;z-index:3;background:#fff;padding:8px 0 4px;margin-top:6px;box-shadow:0 -6px 8px -6px rgba(15,23,42,.18)}';
    document.head.appendChild(st);
    var raf = 0;
    function fit() {
        raf = 0;
        var cart = document.getElementById('cart-section');
        if (!cart || window.innerWidth < 769) return;
        var foot = document.querySelector('.footer-bar');
        var fh = 0;
        if (foot) {
            var r = foot.getBoundingClientRect();
            if (r.height > 0 && getComputedStyle(foot).display !== 'none') fh = Math.max(0, window.innerHeight - r.top);
        }
        var top = Math.max(cart.getBoundingClientRect().top, 0);
        var max = Math.max(260, Math.floor(window.innerHeight - top - fh - 12));
        document.documentElement.style.setProperty('--klil-cart-max', max + 'px');
    }
    // הכפתור "צפה בהזמנה" עובר לתחתית הסל ונשאר דבוק לתחתית החלון של הסל, גם כשיש הרבה שורות
    function pinButton() {
        var b = document.getElementById('btnSidebarSubmitOrder');
        var wrap = document.getElementById('sidebarCartViewWrap');
        if (!b || !wrap) return;
        var bar = b.parentElement;
        if (!bar || bar.id === 'klilCartViewBar') return;
        bar.id = 'klilCartViewBar';
        wrap.appendChild(bar);
    }
    function later() { pinButton(); if (!raf) raf = requestAnimationFrame(fit); }
    window.addEventListener('scroll', later, { passive: true });
    window.addEventListener('resize', later);
    document.addEventListener('click', function () { setTimeout(later, 50); }, true);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', later); else later();
    setInterval(later, 2000);
})();

/* "צפה בהזמנה" = טופס ההזמנה (יורם 17.12): כפתור אחד בסל שבצד פותח את טופס ההזמנה עם הלוגו,
   ובתחתיתו: עריכה והסרת שורות, המשך להזמין, הדפס / שמור כ-PDF, שלח לספק. למעלה: חזור לחלון הקודם.
   בסרגל הכחול התחתון: במחשב בלי כפתורי הזמנה (הם בסל שבצד), בטלפון נשאר רק "צפה בהזמנה".
   להחזרה: למחוק את הקטע הזה. */
(function () {
    'use strict';
    function cart() { return (typeof orderCart !== 'undefined' && Array.isArray(orderCart)) ? orderCart : []; }
    function editingNo() { return (typeof activeEditingOrderNumber !== 'undefined' && activeEditingOrderNumber) ? activeEditingOrderNumber : null; }
    var st = document.createElement('style');
    st.id = 'klilOrderFormViewStyle';
    st.textContent = '' +
        '#excelModalOverlay.krv-form .excel-modal-footer,#excelModalOverlay.krv-form #btnExcelHeaderBack{display:none!important}' +
        '#krvFormBack{background:#475569;color:#fff;border:none;padding:6px 14px;border-radius:6px;font-weight:bold;cursor:pointer;font-size:.9rem;white-space:nowrap}' +
        '#krvFormBar{display:flex;gap:8px;flex-wrap:wrap;padding:10px 14px;background:#fff;border-top:1px solid #e2e8f0;direction:rtl}' +
        '#krvFormBar button{flex:1;min-width:140px;border:none;border-radius:9px;padding:11px;font-weight:bold;font-size:.95rem;cursor:pointer}' +
        '#krvFormBar .kf-edit{background:#e0f2fe;color:#002060}#krvFormBar .kf-back{background:#e2e8f0;color:#0f172a}' +
        '#krvFormBar .kf-print{background:#fff;color:#002060;border:2px solid #002060}#krvFormBar .kf-send{background:#002060;color:#fff}' +
        '@media (max-width:600px){#krvFormBar button{min-width:calc(50% - 8px);flex:1 1 calc(50% - 8px);padding:10px 6px;font-size:.88rem}}' +
        '#krvHeadBrand{display:flex;align-items:flex-end;direction:rtl;margin-inline-start:10px}' +
        '#krvHeadBrand .gw{color:#EC8F56;font-family:\'Arial Black\',Heebo,Rubik,\'Segoe UI\',Tahoma,sans-serif;font-weight:900;line-height:.78;white-space:nowrap;font-size:10.2px;letter-spacing:-.15px;margin:0 0 3.25px -7.4px;padding:1.2px 1.8px;position:relative;z-index:1}' +
        '#krvHeadBrand .logo{height:34px;width:auto;display:block}' +
        '@media (max-width:520px){#krvHeadBrand .logo{height:28px}#krvHeadBrand .gw{font-size:8.4px;margin:0 0 2.7px -6.1px}}' +
        '#excelModalOverlay.krv-form .order-side-logo-box{display:none!important}' +
        '.footer-bar #btnShowExcel{display:none!important}' +
        '@media (min-width:769px){.footer-bar #btnPlaceOrder{display:none!important}}';
    (document.head || document.documentElement).appendChild(st);

    var opening = false;
    function cleanup() {
        var ov = document.getElementById('excelModalOverlay');
        if (ov) ov.classList.remove('krv-form');
        ['krvFormBack', 'krvFormBar'].forEach(function (id) { var e = document.getElementById(id); if (e) e.remove(); });
    }
    function closeForm() {
        if (typeof window.closeExcelModal === 'function') window.closeExcelModal(); else cleanup();
        cleanup();
    }
    function draftOrder() {
        var base = (typeof getActiveOrSelectedOrderObject === 'function') ? getActiveOrSelectedOrderObject(editingNo()) : {};
        var ord = Object.assign({}, base || {}, { items: cart() });
        var n = document.getElementById('orderGeneralNotes');
        if (n && n.value.trim()) ord.orderNotes = n.value.trim();
        return ord;
    }
    function decorate() {
        var ov = document.getElementById('excelModalOverlay');
        if (!ov) return;
        ov.classList.add('krv-form');
        ov.style.display = 'flex';
        var head = ov.querySelector('.excel-modal-header');
        if (head && !document.getElementById('krvFormBack')) {
            var b = document.createElement('button');
            b.type = 'button';
            b.id = 'krvFormBack';
            b.textContent = '🔙 חזור לחלון הקודם';
            head.insertBefore(b, head.firstChild);
        }
        /* לוגו קליל גולן בבאנר הכחול העליון של החלון, ולא בקובייה הלבנה (יורם 17.12, 18:08) */
        if (head && !document.getElementById('krvHeadBrand')) {
            var br = document.createElement('span');
            br.id = 'krvHeadBrand';
            br.title = 'קליל גולן';
            br.innerHTML = '<span class="gw">גולן</span><img class="logo" src="' + new URL('klil-logo-header.png', document.baseURI).href + '" alt="קליל גולן">';
            var cl = head.querySelector('.excel-modal-close');
            var holder = cl && cl.parentNode ? cl.parentNode : head;
            holder.insertBefore(br, cl && cl.parentNode === holder ? cl : null);
        }
        var box = ov.querySelector('.excel-modal');
        var bar = document.getElementById('krvFormBar');
        if (box && !bar) { bar = document.createElement('div'); bar.id = 'krvFormBar'; box.appendChild(bar); }
        if (bar) {
            var no = editingNo();
            bar.innerHTML = '<button type="button" class="kf-edit">✏️ עריכה והסרת שורות</button>' +
                '<button type="button" class="kf-back">↩️ המשך להזמין</button>' +
                '<button type="button" class="kf-print">🖨️ הדפס / שמור כ-PDF</button>' +
                '<button type="button" class="kf-send">📤 ' + (no ? 'שלח עדכון הזמנה לספק' : 'שלח לספק') + '</button>';
        }
    }

    window.openOrderFormView = function () {
        if (!cart().length) {
            if (typeof showToast === 'function') showToast('ההזמנה ריקה. אנא הוסף פריטים לסל קודם.', 'error');
            return;
        }
        if (typeof window.renderOrderFormWithQrIntoModal !== 'function') { if (window.openOrderReview) window.openOrderReview(); return; }
        opening = true;
        try { window.renderOrderFormWithQrIntoModal(draftOrder()); } finally { opening = false; }
        decorate();
    };

    function printForm() {
        if (typeof window.klilBuildOrderPrintHtml !== 'function') { if (typeof window.printOrderClean === 'function') window.printOrderClean(); return; }
        var ord = draftOrder(), no = editingNo();
        ord.__draftTitle = no ? 'עדכון הזמנה ' + no + ' (טרם נשלח)' : 'טופס הזמנה (טרם נשלחה)';
        if (!no) ord.orderNumber = '';
        var html;
        try { html = window.klilBuildOrderPrintHtml(ord); } catch (e) { console.error('form print', e); return; }
        var win = window.open('', '_blank', 'width=1000,height=800');
        if (!win) { alert('נא לאפשר חלונות קופצים (Pop-ups) בדפדפן.'); return; }
        win.document.open(); win.document.write(html); win.document.close(); win.focus();
        var done = false;
        function go() { if (done) return; done = true; win.print(); setTimeout(function () { try { win.close(); } catch (e) {} }, 300); }
        var imgs = win.document.images, left = imgs.length;
        if (!left) { setTimeout(go, 300); return; }
        Array.prototype.forEach.call(imgs, function (im) {
            if (im.complete) { if (--left === 0) setTimeout(go, 200); }
            else { im.onload = im.onerror = function () { if (--left === 0) setTimeout(go, 200); }; }
        });
        setTimeout(go, 3000);
    }

    document.addEventListener('click', function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        if (t.closest('#krvFormBack') || t.closest('#krvFormBar .kf-back')) { closeForm(); return; }
        if (t.closest('#krvFormBar .kf-print')) { printForm(); return; }
        if (t.closest('#krvFormBar .kf-edit')) {
            closeForm();
            window.__krvBackToForm = true;
            if (typeof window.openOrderReview === 'function') window.openOrderReview();
            return;
        }
        if (t.closest('#krvFormBar .kf-send')) {
            if (!cart().length) return;
            closeForm();
            if (typeof window.placeOrder === 'function') window.placeOrder();
        }
    });

    function hook() {
        var c = window.closeExcelModal;
        if (typeof c === 'function' && !c.__krvf) {
            var w = function () { var r = c.apply(this, arguments); cleanup(); return r; };
            w.__krvf = true;
            window.closeExcelModal = w;
        }
        // כל פתיחה אחרת של חלון הטופס (הזמנה שמורה, מנהל) חוזרת לכפתורים הרגילים
        var r = window.renderOrderFormWithQrIntoModal;
        if (typeof r === 'function' && !r.__krvf) {
            var w2 = function () { if (!opening) cleanup(); return r.apply(this, arguments); };
            w2.__krvf = true;
            window.renderOrderFormWithQrIntoModal = w2;
        }
    }
    hook();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook);
    setTimeout(hook, 1500);
})();
