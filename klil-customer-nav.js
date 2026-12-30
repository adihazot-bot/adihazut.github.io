/* חלון לקוח במבנה של מסך המנהל (15.12.2026)
   באנר עליון + תפריט ימני קבוע, באותם צבעים של המנהל.
   משתמש במסכים ובנתונים הקיימים בלבד. לא משנה נתונים. */
(function () {
    'use strict';
    if (window.__klilCustPortal) return;
    window.__klilCustPortal = true;
    // תצוגה מקדימה: פעיל רק בכתובת עם ?custnav=1 (נשמר ללשונית), עד אישור להפעיל לכולם
    var PREVIEW_ONLY = false;
    try {
        if (/[?&]custnav=1\b/.test(location.search)) sessionStorage.setItem('klil_custnav_preview', '1');
        if (/[?&]custnav=0\b/.test(location.search)) sessionStorage.removeItem('klil_custnav_preview');
        if (PREVIEW_ONLY && sessionStorage.getItem('klil_custnav_preview') !== '1') return;
    } catch (e) { if (PREVIEW_ONLY) return; }

    var SECTIONS = [
        { id: 'home', label: 'ראשי', icon: '🏠' },
        { id: 'quotes', label: 'הצעות מחיר', icon: '📝' },
        { id: 'orders', label: 'הזמנות', icon: '📦' },
        { id: 'prices', label: 'מחירון', icon: '💲' },
        { id: 'chat', label: 'צ׳אט מול מנהל ההזמנות', icon: '💬' },
        { id: 'docs', label: 'מסמכים', icon: '📄' }
    ];
    var state = { section: 'home', ordersTab: 'open', shown: false, sig: '', qt: {}, qtAt: 0, qtBusy: false };

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function cust() {
        try { return (typeof currentLoggedCustomer !== 'undefined') ? currentLoggedCustomer : null; } catch (e) { return null; }
    }
    function isCustomer() {
        var c = cust();
        if (!c || c.isAdmin) return false;
        if (document.body.classList.contains('admin-mode') && !c._impersonatedTab) return false;
        return true;
    }
    function welcomeVisible() {
        var w = document.getElementById('welcome-screen');
        return !!w && getComputedStyle(w).display !== 'none';
    }
    function myOrders() {
        try {
            if (typeof getOrdersForCurrentCustomer !== 'function') return [];
            return (getOrdersForCurrentCustomer() || []).filter(function (o) { return o && !o.deleted && !o.deletedAt && !o.deleted_at; });
        } catch (e) { return []; }
    }
    // 26.12 (יורם): "היסטוריה" = סופקו ובוטלו. "פתוחות" = כל השאר. מחוקות לא מוצגות
    function isClosedStatus(s) { s = String(s || '').trim(); return s === 'סופק' || /^(בוטל|מבוטל|בוטלה)/.test(s); }
    function isOpenOrder(o) { return !isClosedStatus(o.status); }
    function isUnhandled(o) {
        try { if (typeof isOrderLockedForCustomerEdit === 'function') return !isOrderLockedForCustomerEdit(o) && !isClosedStatus(o.status); } catch (e) {}
        return String(o.status || 'לא טופל').trim() === 'לא טופל';
    }
    function orderColors(o) {
        try { if (typeof getOrderColorsList === 'function') return getOrderColorsList(o).join(' '); } catch (e) {}
        return String(o.defaultColor || '');
    }
    function unreadCount() {
        try {
            if (typeof getUnreadCountForCustomer === 'function' && typeof getCustomerThreadKey === 'function') {
                return Number(getUnreadCountForCustomer(getCustomerThreadKey())) || 0;
            }
        } catch (e) {}
        return 0;
    }
    function myQuoteNumbers() {
        try {
            if (typeof chatMessagesList === 'undefined' || typeof getCustomerThreadKey !== 'function') return [];
            var key = getCustomerThreadKey(), seen = {}, out = [];
            chatMessagesList.forEach(function (m) {
                var n = String((m && m.orderNumber) || '');
                if (!/^QT-\d+$/.test(n) || m.deleted || m.senderRole !== 'admin') return;
                if (typeof doesChatMessageBelongToThread === 'function' && !doesChatMessageBelongToThread(m, key)) return;
                if (!seen[n]) { seen[n] = 1; out.push(n); }
            });
            return out;
        } catch (e) { return []; }
    }
    function custToken() {
        try { return typeof klilCustToken === 'function' ? klilCustToken() : ''; } catch (e) { return ''; }
    }
    function loadQuotes(force) {
        var nums = myQuoteNumbers(), c = window.supabaseClient, tok = custToken();
        if (!nums.length || !tok || !c || typeof c.rpc !== 'function') return;
        if (state.qtBusy || (!force && Date.now() - state.qtAt < 30000 && nums.every(function (n) { return state.qt[n]; }))) return;
        state.qtBusy = true;
        c.rpc('klil_quote_customer_state', { p_token: tok, p_quotes: nums }).then(function (r) {
            var rows = r && r.data && r.data.ok ? (r.data.rows || {}) : null;
            if (rows) nums.forEach(function (n) { state.qt[n] = rows[n] || { status: 'לא נמצאה', open: false }; });
            state.qtAt = Date.now();
        }).catch(function () {}).then(function () { state.qtBusy = false; render(); drawQuote(); });
    }
    function quoteKind(q) {
        if (!q) return { t: 'טוען…', c: '#64748b', bg: '#f1f5f9', waiting: false };
        if (q.order_number || q.status === 'אושרה') {
            if (!q.order_number) return { t: 'אושרה', c: '#166534', bg: '#dcfce7', waiting: false };
            var ord = myOrders().filter(function (o) { return o.orderNumber === q.order_number; })[0];
            return { t: 'הזמנה ' + q.order_number + (ord ? ' · ' + (ord.status || 'לא טופל') : ''), c: '#166534', bg: '#dcfce7', waiting: false };
        }
        if (q.status === 'נדחתה' || q.status === 'סגורה') return { t: 'נדחתה', c: '#991b1b', bg: '#fee2e2', waiting: false };
        if (!q.open) return { t: 'לא בתוקף', c: '#475569', bg: '#f1f5f9', waiting: false };
        return { t: 'ממתינה לתשובה שלך', c: '#854d0e', bg: '#fef9c3', waiting: true };
    }
    function waitingQuotes() {
        return myQuoteNumbers().filter(function (n) { return quoteKind(state.qt[n]).waiting; });
    }
    function money(v) {
        var n = Number(v);
        if (!isFinite(n)) return '';
        return '₪' + n.toLocaleString('he-IL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    function day(v) {
        if (!v) return '';
        var d = new Date(v);
        if (isNaN(d.getTime())) return esc(String(v).slice(0, 10));
        return d.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' });
    }
    var STATUS_COLORS = {
        'לא טופל': ['#475569', '#f1f5f9'], 'בטיפול': ['#1e5aa8', '#e8f1fb'], 'נשלח לצבע': ['#7c3aed', '#f3e8ff'],
        'מוכן לאספקה': ['#b45309', '#fef3c7'], 'סופק': ['#166534', '#dcfce7']
    };
    function chip(text, c, bg) {
        return '<span class="kcp-chip" style="color:' + c + ';background:' + bg + ';">' + esc(text) + '</span>';
    }
    // 26.12 (יורם: "אני רוצה להימנע מצבעים"): הסטטוס כתוב, בלי צבע לכל סטטוס
    function statusChip(s) { return chip(s || 'לא טופל', '#1f2d3d', '#f1f5f9'); }

    function css() {
        if (document.getElementById('klilCustPortalCss')) return;
        var st = document.createElement('style');
        st.id = 'klilCustPortalCss';
        st.textContent = [
            '#klilCustPortal{--kn-navy:#0b2a5b;--kn-blue:#1e5aa8;--kn-blue-d:#174a8b;--kn-sky:#e8f1fb;--kn-sky2:#d4e5f7;--kn-line:#d6dee8;--kn-bg:#f4f6f9;--kn-text:#1f2d3d;--kn-muted:#5b6b7e;',
            'position:fixed;inset:0;z-index:2100;display:none;direction:rtl;background:var(--kn-bg);color:var(--kn-text);font-family:inherit;',
            'grid-template-columns:232px 1fr;grid-template-rows:auto minmax(0,1fr) auto;grid-template-areas:"head head" "nav main" "foot foot";}',
            '#klilCustPortal .kcp-foot{grid-area:foot;display:flex;justify-content:center;align-items:center;gap:10px;padding:5px 12px;background:#fff;border-top:1px solid var(--kn-line);font-size:.78rem;color:var(--kn-muted);font-weight:bold;}',
            '#klilCustPortal.kcp-on{display:grid;}',
            '#klilCustPortal .kcp-head{grid-area:head;display:flex;align-items:center;gap:14px;padding:10px 18px;background:linear-gradient(90deg,#001a4d 0%,#002060 65%,#0f2f76 100%);color:#fff;border-bottom:2px solid #c9a227;flex-wrap:wrap;}',
            '#klilCustPortal .kcp-logo{height:44px;width:auto;display:block;}',
            '#klilCustPortal .kcp-brand{display:flex;align-items:flex-end;direction:rtl;flex-shrink:0;}#klilCustPortal .kcp-gw{color:#EC8F56;font-family:\'Arial Black\',Heebo,Rubik,\'Segoe UI\',Tahoma,sans-serif;font-weight:900;letter-spacing:-0.5px;line-height:0.78;position:relative;z-index:10;white-space:nowrap;display:inline-block;font-size:13.16px;letter-spacing:-0.19px;margin:0 0 4.21px -9.57px;padding:1.53px 2.3px;}',
            '#klilCustPortal .kcp-title{flex:1;min-width:200px;}',
            '#klilCustPortal .kcp-title b{display:block;font-size:1.15rem;color:#fff;}',
            '#klilCustPortal .kcp-title span{display:block;font-size:.82rem;color:#c9d8ee;margin-top:2px;}',
            '#klilCustPortal .kcp-btn{background:#fff;color:var(--kn-blue);border:1px solid var(--kn-blue);border-radius:8px;padding:7px 14px;font-weight:bold;cursor:pointer;font-size:.88rem;font-family:inherit;}',
            '#klilCustPortal .kcp-btn:hover{background:var(--kn-sky);}',
            '#klilCustPortal .kcp-btn.kcp-pri{background:var(--kn-blue);color:#fff;}',
            '#klilCustPortal .kcp-btn.kcp-pri:hover{background:var(--kn-blue-d);}',
            '#klilCustPortal .kcp-head .kcp-btn{background:transparent;color:#fff;border-color:rgba(255,255,255,.7);}',
            // 26.12: כפתורי ההזמנה אחד מעל השני, באותו רוחב; חיפוש ההזמנות
            '#klilCustPortal .kcp-ord-btns{display:flex;flex-direction:column;gap:5px;width:170px;margin-inline-start:auto;}',
            '#klilCustPortal .kcp-ord-btns .kcp-btn{width:100%;text-align:center;}',
            '#klilCustPortal .kcp-ord-q{flex:1;min-width:200px;max-width:420px;padding:7px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:.9rem;}',
            '#klilCustPortal .kcp-head .kcp-btn:hover{background:rgba(255,255,255,.12);}',
            '#klilCustPortal .kcp-nav{grid-area:nav;background:var(--kn-navy);padding:12px 8px;overflow-y:auto;}',
            '#klilCustPortal .kcp-item{display:flex;align-items:center;gap:8px;width:100%;text-align:right;background:transparent;color:#dbe7f7;border:none;border-right:4px solid transparent;border-radius:6px;padding:10px 12px;margin-bottom:4px;cursor:pointer;font-size:.95rem;font-family:inherit;}',
            '#klilCustPortal .kcp-item:hover{background:rgba(255,255,255,.08);color:#fff;}',
            '#klilCustPortal .kcp-item.kcp-act{background:var(--kn-sky);color:var(--kn-navy);border-right-color:#5aa0e6;font-weight:bold;}',
            '#klilCustPortal .kcp-badge{margin-inline-start:auto;background:#5aa0e6;color:#fff;border-radius:10px;padding:1px 8px;font-size:.78rem;font-weight:bold;}',
            '#klilCustPortal .kcp-main{grid-area:main;overflow-y:auto;padding:18px 22px 40px;}',
            '#klilCustPortal h2{margin:0 0 12px;font-size:1.2rem;color:var(--kn-navy);}',
            '#klilCustPortal .kcp-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:18px;}',
            '#klilCustPortal .kcp-card{background:#fff;border:1px solid var(--kn-line);border-radius:10px;padding:14px;cursor:pointer;}',
            '#klilCustPortal .kcp-card:hover{border-color:var(--kn-blue);}',
            '#klilCustPortal .kcp-card b{display:block;font-size:1.7rem;color:var(--kn-blue);}',
            '#klilCustPortal .kcp-card span{color:var(--kn-muted);font-size:.9rem;}',
            '#klilCustPortal .kcp-box{background:#fff;border:1px solid var(--kn-line);border-radius:10px;overflow:hidden;margin-bottom:16px;}',
            '#klilCustPortal .kcp-box-h{display:flex;align-items:center;gap:8px;padding:10px 14px;background:var(--kn-sky);color:var(--kn-navy);font-weight:bold;flex-wrap:wrap;}',
            '#klilCustPortal table{width:100%;border-collapse:collapse;font-size:.9rem;}',
            '#klilCustPortal th{background:#f8fafc;color:var(--kn-muted);font-weight:bold;text-align:right;padding:8px 10px;border-bottom:1px solid var(--kn-line);}',
            '#klilCustPortal td{padding:8px 10px;border-bottom:1px solid #eef2f6;vertical-align:middle;}',
            '#klilCustPortal .kcp-chip{display:inline-block;border-radius:10px;padding:2px 9px;font-size:.8rem;font-weight:bold;white-space:nowrap;}',
            '#klilCustPortal .kcp-empty{padding:16px;color:var(--kn-muted);}',
            '#klilCustPortal .kcp-tabs{display:flex;gap:6px;margin-inline-start:auto;}',
            '#klilCustPortal .kcp-tab{background:#fff;color:var(--kn-blue);border:1px solid var(--kn-line);border-radius:8px;padding:4px 12px;cursor:pointer;font-family:inherit;font-size:.85rem;}',
            '#klilCustPortal .kcp-tab.kcp-act{background:var(--kn-blue);color:#fff;border-color:var(--kn-blue);}',
            '@media (max-width:760px){#klilCustPortal{grid-template-columns:1fr;grid-template-rows:auto auto minmax(0,1fr) auto;grid-template-areas:"head" "nav" "main" "foot";}',
            '#klilCustPortal .kcp-nav{display:flex;overflow-x:auto;padding:6px;gap:4px;}',
            '#klilCustPortal .kcp-item{width:auto;white-space:nowrap;margin:0;border-right:none;border-bottom:3px solid transparent;}',
            '#klilCustPortal .kcp-item.kcp-act{border-bottom-color:#5aa0e6;}',
            '#klilCustPortal .kcp-main{padding:12px 10px 30px;}',
            '#klilCustPortal .kcp-logo{height:34px;}#klilCustPortal .kcp-gw{font-size:10.17px;letter-spacing:-0.15px;margin:0 0 3.25px -7.39px;padding:1.18px 1.77px;}',
            '#klilCustPortal .kcp-hide-sm{display:none;}}'
        ].join('');
        document.head.appendChild(st);
    }

    function build() {
        var p = document.getElementById('klilCustPortal');
        if (p) return p;
        css();
        p = document.createElement('div');
        p.id = 'klilCustPortal';
        p.innerHTML = '<header class="kcp-head"></header><nav class="kcp-nav"></nav><main class="kcp-main"></main><footer class="kcp-foot"><span>קליל גולן · מערכת הזמנות</span><span class="kcp-ver"></span></footer>';
        p.addEventListener('click', onClick);
        p.addEventListener('input', function (ev) {
            var t = ev.target;
            if (!t || !t.getAttribute || !t.getAttribute('data-kcp-q')) return;
            var pos = t.selectionStart;
            state.ordersQ = t.value;
            render();
            var n = p.querySelector('[data-kcp-q]');
            if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} }
        });
        document.body.appendChild(p);
        return p;
    }

    function headHtml() {
        var c = cust() || {};
        var bits = [];
        if (c.contactName) bits.push('👤 ' + esc(c.contactName));
        if (c.companyId) bits.push(esc(window.klilIdLabel ? window.klilIdLabel(c.companyId) : 'מספר מזהה') + ': ' + esc(c.companyId));
        if (c.deliveryLocation) bits.push('📍 ' + esc(c.deliveryLocation));
        return '<span class="kcp-brand"><span class="kcp-gw">גולן</span><img class="kcp-logo" src="klil-logo-header.png" alt="קליל גולן"></span>' +
            '<div class="kcp-title"><b>' + esc(c.businessName || c.username || '') + ' · מערכת הזמנות</b>' +
            '<span>' + (bits.join(' · ') || 'קליל גולן · פרגולות, גדרות, שערים') + '</span></div>' +
            '<button type="button" class="kcp-btn" data-kcp="logout">🚪 התנתק</button>';
    }

    function navHtml() {
        var openN = myOrders().filter(isOpenOrder).length, waitN = waitingQuotes().length, unread = unreadCount();
        var badge = { orders: openN, quotes: waitN, chat: unread };
        return SECTIONS.map(function (s) {
            var b = badge[s.id] ? '<span class="kcp-badge">' + badge[s.id] + '</span>' : '';
            return '<button type="button" class="kcp-item' + (state.section === s.id ? ' kcp-act' : '') + '" data-kcp-sec="' + s.id + '">' +
                '<span>' + s.icon + '</span><span>' + esc(s.label) + '</span>' + b + '</button>';
        }).join('');
    }

    function ordersTable(list, withSearch) {
        var q = withSearch ? String(state.ordersQ || '').trim().toLowerCase() : '';
        if (q) list = list.filter(function (o) {
            return [o.orderNumber, o.clientLabel, o.businessName, orderColors(o)].join(' ').toLowerCase().indexOf(q) >= 0;
        });
        if (!list.length) return '<div class="kcp-empty">' + (q ? 'אין הזמנות שמתאימות לחיפוש.' : 'אין הזמנות להצגה.') + '</div>';
        list = list.slice().sort(function (a, b) { return String(b.orderNumber || '').localeCompare(String(a.orderNumber || ''), 'he', { numeric: true }); });
        return '<table><thead><tr><th>מס׳ הזמנה</th><th class="kcp-hide-sm">תאריך</th><th class="kcp-hide-sm">לקוח / פרויקט</th><th>סטטוס</th><th></th></tr></thead><tbody>' +
            list.map(function (o) {
                var n = esc(o.orderNumber || ''), open = isUnhandled(o);
                // 26.12 (יורם): הכפתורים אחד מעל השני, באותו רוחב, כולם כחולים. עריכה והוספה רק בהזמנה ב"לא טופל"
                var btns = '<div class="kcp-ord-btns">' +
                    '<button type="button" class="kcp-btn kcp-pri" data-kcp="view-order" data-no="' + n + '">צפה והדפס</button>' +
                    (open ? '<button type="button" class="kcp-btn kcp-pri" data-kcp="edit-order" data-no="' + n + '">צפה וערוך הזמנה</button>' +
                            '<button type="button" class="kcp-btn kcp-pri" data-kcp="add-order" data-no="' + n + '">הוסף פרופילים</button>' : '') +
                    '<button type="button" class="kcp-btn kcp-pri" data-kcp="again-order" data-no="' + n + '" title="מעתיק את השורות לסל כהזמנה חדשה, במחירים של היום">הזמן שוב</button>' +
                    '</div>';
                return '<tr><td><b>' + n + '</b></td><td class="kcp-hide-sm">' + day(o.createdAt || o.created_at) + '</td><td class="kcp-hide-sm">' + esc(o.clientLabel || '') + '</td><td>' + statusChip(o.status) +
                    '</td><td style="text-align:left;">' + btns + '</td></tr>';
            }).join('') + '</tbody></table>';
    }

    function quotesTable(nums) {
        if (!nums.length) return '<div class="kcp-empty">אין הצעות מחיר להצגה.</div>';
        return '<table><thead><tr><th>מס׳ הצעה</th><th class="kcp-hide-sm">תאריך</th><th>סה״כ כולל מע״מ</th><th class="kcp-hide-sm">בתוקף עד</th><th>מצב</th><th></th></tr></thead><tbody>' +
            nums.slice().sort(function (a, b) { return b.localeCompare(a, 'he', { numeric: true }); }).map(function (n) {
                var q = state.qt[n], k = quoteKind(q);
                return '<tr><td><b>' + esc(n) + '</b></td><td class="kcp-hide-sm">' + day(q && q.created_at) + '</td><td>' + (q ? money(q.total_with_vat) : '') +
                    '</td><td class="kcp-hide-sm">' + day(q && q.valid_until) + '</td><td>' + chip(k.t, k.c, k.bg) +
                    '</td><td style="text-align:left;white-space:nowrap;"><button type="button" class="kcp-btn' + (k.waiting ? ' kcp-pri' : '') + '" data-kcp="view-quote" data-no="' + esc(n) + '">צפה בהצעה</button> ' +
                    '<button type="button" class="kcp-btn" data-kcp="chat">פתח בצ׳אט</button></td></tr>';
            }).join('') + '</tbody></table>';
    }

    // 27.12 (יורם): לקוח מוקפא - צפייה וצ'אט בלבד, בלי הסיבה
    var FROZEN_MSG = 'החשבון מוקפא כרגע. לפרטים פנה לקליל גולן.';
    function isFrozen() { var c = cust(); return !!(c && c.frozen && isCustomer()); }
    function frozenToast() { if (typeof showToast === 'function') showToast(FROZEN_MSG, 'error'); }
    function mainHtml() {
        var h = mainHtmlInner();
        if (!isFrozen()) return h;
        h = h.replace(/<button[^>]*data-kcp="(new|edit-order|add-order|again-order)"[^>]*>[^<]*<\/button>/g, '');
        return '<div class="kcp-frozen" style="background:#fef2f2;border:1px solid #fca5a5;color:#b91c1c;font-weight:bold;border-radius:8px;padding:8px 12px;margin-bottom:10px;">' + FROZEN_MSG + '</div>' + h;
    }
    function mainHtmlInner() {
        var orders = myOrders(), openO = orders.filter(isOpenOrder), nums = myQuoteNumbers();
        if (state.section === 'home') {
            var wait = waitingQuotes(), unread = unreadCount();
            return '<h2>ראשי</h2><div class="kcp-cards">' +
                '<div class="kcp-card" data-kcp-sec="orders"><b>' + openO.length + '</b><span>הזמנות פתוחות</span></div>' +
                '<div class="kcp-card" data-kcp-sec="quotes"><b>' + wait.length + '</b><span>הצעות מחיר שמחכות לתשובה שלך</span></div>' +
                '<div class="kcp-card" data-kcp="chat"><b>' + unread + '</b><span>הודעות חדשות בצ׳אט</span></div></div>' +
                (wait.length ? '<div class="kcp-box"><div class="kcp-box-h">📝 הצעות שמחכות לתשובה שלך</div>' + quotesTable(wait) + '</div>' : '') +
                '<div class="kcp-box"><div class="kcp-box-h">📦 הזמנות פתוחות' +
                '<button type="button" class="kcp-btn kcp-pri" style="margin-inline-start:auto;" data-kcp="new">+ הזמנה חדשה</button></div>' + ordersTable(openO) + '</div>';
        }
        if (state.section === 'quotes') {
            var active = nums.filter(function (n) { return quoteKind(state.qt[n]).waiting; });
            var hist = nums.filter(function (n) { return active.indexOf(n) < 0; });
            return '<h2>הצעות מחיר</h2>' +
                '<div class="kcp-box"><div class="kcp-box-h">פעילות' +
                '<button type="button" class="kcp-btn kcp-pri" style="margin-inline-start:auto;" data-kcp="new">+ הצעה חדשה</button></div>' + quotesTable(active) + '</div>' +
                '<div class="kcp-box"><div class="kcp-box-h">היסטוריה</div>' + quotesTable(hist) + '</div>';
        }
        if (state.section === 'orders') {
            var tab = state.ordersTab, list = tab === 'open' ? openO : orders.filter(function (o) { return !isOpenOrder(o); });
            return '<h2>ההזמנות שלי</h2><div class="kcp-box"><div class="kcp-box-h">' +
                '<button type="button" class="kcp-btn kcp-pri" data-kcp="new">+ הזמנה חדשה</button>' +
                '<input type="search" class="kcp-ord-q" data-kcp-q="1" placeholder="חיפוש: מספר הזמנה, לקוח / פרויקט או צבע" value="' + esc(state.ordersQ || '') + '">' +
                '<span class="kcp-tabs"><button type="button" class="kcp-tab' + (tab === 'open' ? ' kcp-act' : '') + '" data-kcp="tab-open">פתוחות (' + openO.length + ')</button>' +
                '<button type="button" class="kcp-tab' + (tab === 'hist' ? ' kcp-act' : '') + '" data-kcp="tab-hist">היסטוריה</button></span></div>' +
                ordersTable(list, true) + '</div>';
        }
        if (state.section === 'prices') {
            return '<h2>מחירון</h2><div class="kcp-box"><div class="kcp-empty">המחירון האישי שלך נפתח בחלון.<br><br>' +
                '<button type="button" class="kcp-btn kcp-pri" data-kcp="prices">💲 פתח את המחירון שלי</button></div></div>';
        }
        if (state.section === 'chat') {
            return '<h2>צ׳אט מול מנהל ההזמנות</h2><div class="kcp-box"><div class="kcp-empty">' +
                (unreadCount() ? 'יש לך ' + unreadCount() + ' הודעות חדשות.<br><br>' : '') +
                '<button type="button" class="kcp-btn kcp-pri" data-kcp="chat">💬 פתח צ׳אט</button></div></div>';
        }
        return '<h2>מסמכים</h2><div class="kcp-box"><div class="kcp-empty">תעודות משלוח וחשבוניות יופיעו כאן ברגע שיתחילו להפיק אותן מהמערכת.</div></div>';
    }

    function render() {
        var p = document.getElementById('klilCustPortal');
        if (!p || !state.shown) return;
        p.querySelector('.kcp-head').innerHTML = headHtml();
        p.querySelector('.kcp-nav').innerHTML = navHtml();
        var m = p.querySelector('.kcp-main'), top = m.scrollTop;
        var ae = document.activeElement, inQ = !!(ae && ae.getAttribute && ae.getAttribute('data-kcp-q')), pos = inQ ? ae.selectionStart : 0;
        m.innerHTML = mainHtml();
        m.scrollTop = top;
        if (inQ) { var nq = m.querySelector('[data-kcp-q]'); if (nq) { nq.focus(); try { nq.setSelectionRange(pos, pos); } catch (e) {} } }
        state.sig = signature();
        version();
    }

    function version() {
        var p = document.getElementById('klilCustPortal'), el = p && p.querySelector('.kcp-ver'), src = document.getElementById('klilBuildVersionBadge');
        if (!el || !src) return;
        var t = (src.textContent || '').replace(/^\s*גרסת מערכת:\s*/, '').trim();
        var txt = t && t !== '…' ? '🕒 גרסת מערכת: ' + t : '';
        if (el.textContent !== txt) el.textContent = txt;
    }
    function signature() {
        var o = myOrders(), c = cust() || {};
        return [c.username, c.businessName, c.deliveryLocation, unreadCount(), myQuoteNumbers().join(','),
            o.map(function (x) { return x.orderNumber + ':' + x.status; }).join(',')].join('|');
    }

    // 26.12 (יורם): "חזור" בדפדפן ובטלפון חוזר צעד אחד בין המסכים של הלקוח
    function go(sec, fromBack) {
        // 27.12: הלקוח מחובר: klil-cust-nav.js רושם את הצעדים של "חזור" (כלל אחד לכל צד הלקוח)
        var navOwns = false; try { navOwns = !!(window.KlilCustNav && window.KlilCustNav.owns()); } catch (e) {}
        if (!fromBack && !navOwns && sec !== state.section) { try { history.pushState({ kcp: sec }, ''); } catch (e) {} }
        state.section = sec;
        if (sec === 'quotes' || sec === 'home') loadQuotes(false);
        render();
        var m = document.querySelector('#klilCustPortal .kcp-main');
        if (m) m.scrollTop = 0;
        if (sec === 'chat') openChat();
        if (sec === 'prices') openPrices();
    }
    function openChat() { if (typeof openCustomerChatModal === 'function') openCustomerChatModal(); }
    function openPrices() {
        var c = cust();
        if (c && typeof window.openMyPriceListModal === 'function') window.openMyPriceListModal(c.id);
    }
    function onClick(ev) {
        var t = ev.target.closest('[data-kcp-sec],[data-kcp]');
        if (!t) return;
        var sec = t.getAttribute('data-kcp-sec');
        if (sec) { go(sec); return; }
        var a = t.getAttribute('data-kcp');
        if (isFrozen() && /^(new|edit-order|add-order|again-order)$/.test(a || '')) { frozenToast(); return; }
        if (a === 'logout' || a === 'switch') {
            if (typeof handleCustomerLogout === 'function') handleCustomerLogout();
            hide();
            if (a === 'switch') setTimeout(function () { var u = document.getElementById('custLoginUsername'); if (u) u.focus(); }, 50);
        } else if (a === 'chat') openChat();
        else if (a === 'prices') openPrices();
        else if (a === 'orders-full') go('orders');
        else if (a === 'edit-order') { if (typeof openLargeOrderViewEditModal === 'function') openLargeOrderViewEditModal(t.getAttribute('data-no')); }
        else if (a === 'add-order') { if (typeof window.loadOrderForEditing === 'function') { hide(); window.loadOrderForEditing(t.getAttribute('data-no'), false); } }
        else if (a === 'again-order') { if (typeof window.loadOrderForEditing === 'function') { hide(); window.loadOrderForEditing(t.getAttribute('data-no'), true); } }
        else if (a === 'view-quote') openQuote(t.getAttribute('data-no'));
        else if (a === 'view-order') { if (typeof viewOrderInExcelDirectly === 'function') viewOrderInExcelDirectly(t.getAttribute('data-no')); }
        else if (a === 'new') { if (typeof startOrder === 'function') startOrder(); }
        else if (a === 'tab-open' || a === 'tab-hist') { state.ordersTab = a === 'tab-open' ? 'open' : 'hist'; render(); }
    }

    // צפייה בהצעה בתוך המערכת, בלי הצ׳אט. אותו כרטיס ואותם כפתורים (אשר / בקש תיקון / דחה) כמו בצ׳אט
    var openQt = '';
    function syncCoreState(n) {
        try { if (typeof _klilQtStates !== 'undefined' && state.qt[n]) _klilQtStates[n] = state.qt[n]; } catch (e) {}
    }
    function quoteBodyHtml(n) {
        syncCoreState(n);
        try { if (typeof klilQuoteActInner === 'function') return klilQuoteActInner(n, false); } catch (e) {}
        return '<div class="kcp-empty">לא הצלחתי להציג את ההצעה. אפשר לפתוח אותה בצ׳אט.</div>';
    }
    function quoteBox() {
        var ov = document.getElementById('klilCustQuoteView');
        if (ov) return ov;
        ov = document.createElement('div');
        ov.id = 'klilCustQuoteView';
        ov.setAttribute('style', 'position:fixed;inset:0;z-index:9650;background:rgba(11,42,91,.45);display:none;align-items:center;justify-content:center;direction:rtl;');
        ov.innerHTML = '<div style="background:#fff;color:#1f2d3d;border-radius:12px;width:min(94vw,780px);max-height:90vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,.3);">' +
            '<div style="display:flex;align-items:center;gap:8px;padding:10px 14px;background:linear-gradient(90deg,#001a4d 0%,#002060 65%,#0f2f76 100%);color:#fff;border-bottom:2px solid #c9a227;font-weight:bold;">' +
            '<span class="kcq-title"></span><button type="button" class="kcq-close" style="margin-inline-start:auto;background:transparent;color:#fff;border:1px solid rgba(255,255,255,.7);border-radius:8px;padding:5px 12px;cursor:pointer;font-weight:bold;font-family:inherit;">✕ סגור</button></div>' +
            '<div class="kcq-body" style="padding:14px;overflow-y:auto;"></div></div>';
        ov.addEventListener('click', function (ev) {
            if (ev.target === ov || ev.target.closest('.kcq-close')) closeQuote();
        });
        document.body.appendChild(ov);
        return ov;
    }
    function drawQuote() {
        var ov = document.getElementById('klilCustQuoteView');
        if (!ov || !openQt) return;
        ov.querySelector('.kcq-title').textContent = '📝 הצעת מחיר ' + openQt;
        ov.querySelector('.kcq-body').innerHTML = quoteBodyHtml(openQt);
    }
    function openQuote(n) {
        if (!n) return;
        openQt = n;
        var ov = quoteBox();
        ov.style.display = 'flex';
        drawQuote();
        if (!state.qt[n]) loadQuotes(true);
    }
    function closeQuote() {
        openQt = '';
        var ov = document.getElementById('klilCustQuoteView');
        if (ov) ov.style.display = 'none';
    }
    // אחרי אישור / תיקון / דחייה, מרעננים גם את החלון הזה. בצ׳אט שום דבר לא משתנה
    (function wrapAct() {
        var orig = window.klilQuoteChatAct;
        if (typeof orig !== 'function' || orig.__kcpWrapped) { if (typeof orig !== 'function') setTimeout(wrapAct, 1000); return; }
        var w = async function (qt, kind) {
            if (isFrozen()) { frozenToast(); return { ok: false, reason: 'customer_frozen' }; }
            var r = await orig.apply(this, arguments);
            if (openQt === qt) { delete state.qt[qt]; state.qtAt = 0; loadQuotes(true); }
            if (kind === 'approve') { try { if (window.KlilSync && typeof window.KlilSync.pullOrders === 'function') await window.KlilSync.pullOrders(true); } catch (e) {} render(); }
            return r;
        };
        w.__kcpWrapped = true;
        window.klilQuoteChatAct = w;
    })();

    function show() {
        var p = build();
        if (!state.shown && !window.KlilCustNav) { try { if (!(history.state && history.state.kcp)) history.replaceState(Object.assign({}, history.state || {}, { kcp: state.section }), ''); } catch (e) {} }
        state.shown = true;
        p.classList.add('kcp-on');
        document.documentElement.classList.remove('kcp-boot');
        loadQuotes(false);
        render();
    }
    function hide() {
        state.shown = false;
        closeQuote();
        var p = document.getElementById('klilCustPortal');
        if (p) p.classList.remove('kcp-on');
    }

    // בדיקה זולה פעם בחצי שנייה: משנה את הדף רק כשמשהו השתנה
    function tick() {
        try {
            var want = isCustomer() && welcomeVisible();
            if (want && !state.shown) show();
            else if (!want && state.shown) hide();
            if (!want && document.readyState === 'complete') document.documentElement.classList.remove('kcp-boot');
            else if (want) {
                var a = document.activeElement, typing = a && a.closest && a.closest('#klilCustPortal') && /INPUT|TEXTAREA|SELECT/.test(a.tagName);
                if (!typing && signature() !== state.sig) { loadQuotes(false); render(); }
                version();
            }
        } catch (e) {}
    }
    window.klilCustPortalRefresh = function () { loadQuotes(true); render(); };
    // 27.12: למודול הניווט של הלקוח (klil-cust-nav.js)
    window.KlilCustPortal = {
        state: function () { return { section: state.section, ordersTab: state.ordersTab, shown: state.shown }; },
        go: go, show: show, hide: hide, closeQuote: closeQuote,
        setOrdersTab: function (t) { if (t !== 'open' && t !== 'hist') return; if (state.ordersTab !== t) { state.ordersTab = t; render(); } }
    };
    setInterval(tick, 500);
    if (document.readyState !== 'loading') tick(); else document.addEventListener('DOMContentLoaded', tick);
    window.addEventListener('popstate', function (ev) {
        try { if (window.KlilCustNav && window.KlilCustNav.owns()) return; } catch (e) {}
        var st = ev.state;
        if (!state.shown || !st || !st.kcp || st.kcp === state.section) return;   // חלון שנסגר באותו מסך: לא זזים
        go(st.kcp, true);
    });
    // 26.12 (יורם): חלון "חיפוש מלא" ירד. כל דרך שפתחה אותו ("מסך מלא ומיון", "ההזמנות שלי במאגר") פותחת את הרשימה הרגילה
    function redirectOldWindow() {
        var orig = window.openMyOrdersModal;
        if (typeof orig !== 'function' || orig.__kcpRedirect) return;
        var w = function () {
            if (isCustomer()) { show(); go('orders'); return; }
            return orig.apply(this, arguments);
        };
        w.__kcpRedirect = true;
        window.openMyOrdersModal = w;
        try { openMyOrdersModal = w; } catch (e) {}
    }
    redirectOldWindow(); setTimeout(redirectOldWindow, 1500);
})();
