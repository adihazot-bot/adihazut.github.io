// =========================================================================
// klil-admin-nav.js — מערכת הניהול: תפריט צד מימין, צבעים קלאסיים (כחול ותכלת),
// ואישור שני לכל כפתור מחיקה.
//  * לא משנה נתונים ולא מחליף שום פונקציה קיימת: התפריט קורא ל-switchMgrTab
//    ולמסכי המשנה של כל מודול (KlilPurchase.view, KlilPaint.view, KlilInventory.setView).
//  * שורת הלשוניות הישנה נשארת בדף אבל מוסתרת, כי מודולים קוראים ממנה מונים והרשאות.
//  * פריט בתפריט מוצג רק אם הלשונית שלו קיימת ולא מוסתרת (למשל משתמשים: מנהל ראשי בלבד).
// נטען אחרון.
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilAdminNav && window.KlilAdminNav.__init) return;

    // ---------- מבנה התפריט: כל פעולה במקום אחד ----------
    var SECTIONS = [
        { key: 'customers', icon: '👥', title: 'לקוחות', home: 'customers', items: [
            { key: 'customers', label: 'לקוחות', tab: 'customers', badge: 'pendingCustomersTabBadge' },
            { key: 'quotes', label: 'הצעות מחיר', tab: 'quotes', badge: 'klilQuotesNavBadge' },
            { key: 'orders', label: 'הזמנות', tab: 'orders', badge: 'klilOrdersNavBadge' },
            { key: 'ship', label: 'משלוחים (יציאה ללקוח)', tab: 'inventory', sub: function () {
                if (!window.KlilInventory) return;
                try { window.KlilInventory.setView('stock'); } catch (e) {}
                setTimeout(function () { try { window.KlilInventory.openIssue(); } catch (e) {} }, 150);
            } },
            // 20.12 (יורם): כניסה אחת "מחירונים", ובתוכה בחירה בין פרגולות לסיסטמות (klil-prices-view.js)
            { key: 'prices', label: 'מחירונים', tab: 'prices' },
            { key: 'analytics', label: 'דוחות מכירה', tab: 'analytics' },
            // 30.12 (יורם): סוכנים מתעדים ביקורים אצל לקוחות (klil-visits.js, visits.html)
            { key: 'visits', label: 'ביקורי סוכנים', tab: 'customers', sub: function () {
                setTimeout(function () { try { window.KlilVisits && window.KlilVisits.openAll(); } catch (e) {} }, 120);
            }, action: true },
            { key: 'banner-msgs', label: 'הודעות בבאנר ללקוחות', tab: 'customers', sub: function () {
                setTimeout(function () { try { window.KlilBannerMsgs && window.KlilBannerMsgs.openAdmin(); } catch (e) {} }, 120);
            }, action: true },
            { key: 'announce', label: 'הודעות בקישור', tab: 'customers', master: true, sub: function () {
                setTimeout(function () { try { window.KlilAnnounce && window.KlilAnnounce.openAdmin(); } catch (e) {} }, 120);
            }, action: true }
        ] },
        { key: 'purchase', icon: '🚢', title: 'רכש', home: 'po-open', items: [
            { key: 'po-new', label: 'הזמנת רכש חדשה', tab: 'purchase', sub: function () {
                try { window.KlilPurchase.view('open'); } catch (e) {}
                setTimeout(function () { try { window.KlilPurchase.newPo(); } catch (e) {} }, 150);
            } },
            { key: 'po-open', label: 'הזמנות רכש פתוחות', tab: 'purchase', sub: function () { window.KlilPurchase && window.KlilPurchase.view('open'); } },
            { key: 'po-all', label: 'כל הזמנות הרכש', tab: 'purchase', sub: function () { window.KlilPurchase && window.KlilPurchase.view('all'); } },
            { key: 'suppliers', label: 'ספקים', tab: 'purchase', sub: function () { window.KlilPurchase && window.KlilPurchase.view('suppliers'); } }
        ] },
        { key: 'stock', icon: '📦', title: 'מלאי', home: 'wh-stock', items: [
            // 28.12 (יורם): המקום האמיתי של כל מוט, לפי המחסן שהוגדר ב"בניית מחסן" (klil-warehouse.js). המסך הקודם נשאר בשם "מצב מלאי"
            { key: 'wh-stock', label: 'מלאי לפי מיקום', tab: 'warehouse', sub: function () { window.KlilWarehouse && window.KlilWarehouse.menu('stock'); } },
            { key: 'stock', label: 'מצב מלאי', tab: 'inventory', sub: function () { window.KlilInventory && window.KlilInventory.setView('stock'); } },
            { key: 'reserved', label: 'שריונים ופנוי', tab: 'purchase', sub: function () { window.KlilPurchase && window.KlilPurchase.view('stock'); } },
            { key: 'incoming', label: '🚚 בדרך', tab: 'purchase', sub: function () { window.KlilPurchase && window.KlilPurchase.view('incoming'); } },
            { key: 'log', label: 'יומן תנועות', tab: 'inventory', sub: function () { window.KlilInventory && window.KlilInventory.setView('log'); } },
            { key: 'count', label: 'ספירה / תיקון', tab: 'inventory', sub: function () {
                if (!window.KlilInventory) return;
                window.KlilInventory.setView('stock');
                if (typeof window.KlilInventory.open === 'function') window.KlilInventory.open('adjust');
            }, action: true },
            { key: 'wh-build', label: 'בניית מחסן', tab: 'warehouse', sub: function () { window.KlilWarehouse && window.KlilWarehouse.menu('build'); } }
        ] },
        { key: 'paint', icon: '🎨', title: 'מצבעות', home: 'paint-open', items: [
            { key: 'paint-new', label: 'שליחה חדשה למצבעה', tab: 'paint', sub: function () {
                if (!window.KlilPaint) return;
                window.KlilPaint.view('open');
                window.KlilPaint.send('');
            }, action: true },
            { key: 'paint-open', label: 'תעודות פתוחות וקליטה', tab: 'paint', sub: function () { window.KlilPaint && window.KlilPaint.view('open'); } },
            { key: 'paint-all', label: 'כל התעודות', tab: 'paint', sub: function () { window.KlilPaint && window.KlilPaint.view('all'); } }
        ] },
        { key: 'catalog', icon: '📐', title: 'קטלוג', home: 'profiles', items: [
            { key: 'profiles', label: 'פרופילים', tab: 'list' },
            { key: 'prof-missing', label: 'פרופילים עם חוסרים', tab: 'list', sub: function () {
                setTimeout(function () { try { window.KlilDivisions && window.KlilDivisions.openMissing(); } catch (e) {} }, 120);
            }, action: true },
            { key: 'sku', label: 'מקטי ספקים', tab: 'purchase', sub: function () { window.KlilPurchase && window.KlilPurchase.view('sku'); } }
        ] },
        { key: 'chat', icon: '💬', title: "צ'אט", items: [
            { key: 'chat', label: "צ'אט לקוחות", tab: 'chat', badge: 'adminChatUnreadTabBadge' }
        ] },
        { key: 'settings', icon: '⚙️', title: 'הגדרות ומשתמשים', items: [
            { key: 'admins', label: 'משתמשים ולוג', tab: 'admins', badge: 'pendingAdminsTabBadge' }
        ] }
    ];
    // לשונית → מזהה הכפתור הישן שלה (בשביל נראות והרשאות)
    var TAB_BTN = { customers: 'mgrTabCustomersBtn', quotes: 'mgrTabQuotesBtn', orders: 'mgrTabOrdersBtn', prices: 'mgrTabPricesBtn',
        analytics: 'mgrTabAnalyticsBtn', purchase: 'mgrTabPurchaseBtn', inventory: 'mgrTabInventoryBtn', warehouse: 'mgrTabWarehouseBtn', paint: 'mgrTabPaintBtn',
        list: 'mgrTabListBtn', form: 'mgrTabFormBtn', chat: 'mgrTabChatBtn', admins: 'mgrTabAdminsBtn' };

    var st = { current: null, open: {}, closed: {}, switching: false };

    // ---------- עיצוב ----------
    var CSS = [
        // 5. "מחק (נעול)" לא עושה כלום, מוסתר
        'button.btn-mgr-del[style*="not-allowed"]{display:none !important;}',
        'button.kn-locked{background:#94a3b8 !important;cursor:not-allowed;}',
        ':root{--kn-navy:#0b2a5b;--kn-blue:#1e5aa8;--kn-blue-d:#174a8b;--kn-sky:#e8f1fb;--kn-sky2:#d4e5f7;--kn-line:#d6dee8;--kn-bg:#f4f6f9;--kn-text:#1f2d3d;--kn-muted:#5b6b7e;--kn-red:#c0392b;--kn-green:#2e7d32;}',
        /* פריסה: תפריט מימין, תוכן משמאל */
        '#profileManagerOverlay.klil-nav-on>.mgr-modal{display:grid!important;grid-template-columns:232px minmax(0,1fr)!important;grid-template-rows:auto minmax(0,1fr) auto!important;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>.mgr-modal-header{grid-column:1/-1;grid-row:1;}',
        '#profileManagerOverlay .kn-logo{height:44px;width:auto;display:block;margin-inline-end:6px;}',
        '#profileManagerOverlay .kn-brand{display:flex;align-items:flex-end;direction:rtl;margin-inline-end:6px;}#profileManagerOverlay .kn-brand .kn-logo{margin-inline-end:0;}#profileManagerOverlay .kn-gw{color:#EC8F56;font-family:\'Arial Black\',Heebo,Rubik,\'Segoe UI\',Tahoma,sans-serif;font-weight:900;letter-spacing:-0.5px;line-height:0.78;position:relative;z-index:10;white-space:nowrap;display:inline-block;font-size:13.16px;letter-spacing:-0.19px;margin:0 0 4.21px -9.57px;padding:1.53px 2.3px;}',
        /* כפתורים כפולים שהוסרו (13.12): הפונקציה נשארת זמינה מהתפריט */
        '#profileManagerOverlay .mgr-modal-header #headerQuickBtnPrices,#profileManagerOverlay .mgr-modal-header #headerQuickBtnAdmins,#profileManagerOverlay .mgr-modal-header button[onclick^="refreshSupplierOrdersNow"],#profileManagerOverlay .mgr-modal-header button[onclick="closeProfileManager()"]{display:none!important;}',
        /* הועברו: קישור ללקוחות ללקוחות; סנכרון, לוג וגיבוי להגדרות */
        '#profileManagerOverlay .mgr-modal-header button[onclick="copyCustomerPortalUrl()"],#profileManagerOverlay .mgr-modal-header #btnHeaderCloudSyncNow,#profileManagerOverlay .mgr-modal-header #btnHeaderToggleAuditDock,#profileManagerOverlay .mgr-modal-header #btnHeaderBackupVault{display:none!important;}',
        '#mgrTabInventory button[onclick="window.switchMgrTab(\'purchase\')"],#mgrTabInventory button[onclick="KlilInventory.open(\'to_painter\')"],#mgrTabInventory button[onclick="KlilInventory.open(\'adjust\')"]{display:none!important;}',
        '#profileManagerOverlay[data-kn-key="sku"] #mgrTabPurchase>.u-bar:first-child,#profileManagerOverlay[data-kn-key="suppliers"] button[onclick="KlilPurchase.newPo()"],#profileManagerOverlay[data-kn-key="reserved"] button[onclick="KlilPurchase.newPo()"]{display:none!important;}',
        '.kn-toolbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;background:#f1f5f9;border:1px solid #dbe3ee;border-radius:10px;padding:8px 12px;margin:0 0 12px;}',
        '.kn-toolbar b{color:#0f2a5c;margin-inline-end:6px;}',
        '.kn-toolbar button{background:#fff;color:#1e3a8a;border:1px solid #bfd2ee;border-radius:8px;padding:6px 12px;font-weight:700;cursor:pointer;}',
        '.kn-toolbar button:hover{background:#e0ecfb;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>.mgr-tabs{display:none!important;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>#klilAdminNav{grid-column:1;grid-row:2;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>.mgr-modal-body{grid-column:2;grid-row:2;min-width:0;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>.mgr-modal-footer{grid-column:1/-1;grid-row:3;}',
        '#klilAdminNav{background:var(--kn-navy);color:#dbe7f6;overflow-y:auto;padding:10px 0 16px;font-size:0.93rem;border-left:1px solid #08214a;}',
        '#klilAdminNav .kn-sec{margin:2px 0;}',
        '#klilAdminNav .kn-head{display:flex;align-items:center;gap:9px;width:100%;background:none;border:none;color:#ffffff;font-weight:700;font-size:0.97rem;padding:10px 16px;cursor:pointer;text-align:right;font-family:inherit;}',
        '#klilAdminNav .kn-head:hover{background:rgba(255,255,255,0.06);}',
        // 30.12 (יורם): אותו חץ כמו בשדות הרשימה. פתוח = כלפי מטה, סגור = אל שם הכותרת
        '#klilAdminNav .kn-head .kn-arrow{margin-right:auto;display:inline-flex;align-items:center;opacity:0.9;transition:transform .15s;padding:4px 8px;margin-block:-4px;cursor:pointer;transform:rotate(-90deg);}',
        '#klilAdminNav .kn-sec.open .kn-arrow{transform:none;}',
        'html.kn-busy, html.kn-busy *{cursor:progress!important;}',
        '#klilAdminNav .kn-sec.has-active>.kn-head{color:#ffffff;}',
        '#klilAdminNav .kn-head.kn-solo.active{background:var(--kn-sky);color:var(--kn-navy);box-shadow:inset -3px 0 0 #5aa0e6;}',
        '#klilAdminNav .kn-items{display:none;padding:2px 0 6px;}',
        '#klilAdminNav .kn-sec.open .kn-items{display:block;}',
        '#klilAdminNav .kn-item{display:flex;align-items:center;gap:8px;width:100%;background:none;border:none;border-right:3px solid transparent;color:#c7d6ea;padding:8px 16px 8px 12px;padding-right:40px;cursor:pointer;text-align:right;font-size:0.9rem;font-family:inherit;}',
        '#klilAdminNav .kn-item:hover{background:rgba(255,255,255,0.07);color:#fff;}',
        '#klilAdminNav .kn-item.active{background:var(--kn-sky);color:var(--kn-navy);font-weight:700;border-right-color:#5aa0e6;}',
        '#klilAdminNav .kn-badge{margin-right:auto;background:#5aa0e6;color:#fff;border-radius:10px;padding:0 7px;font-size:0.75rem;font-weight:700;}',
        '#klilAdminNav .kn-item.active .kn-badge{background:var(--kn-blue);}',
        /* כפתורי מסכי המשנה הישנים בתוך המודולים: עכשיו בתפריט, כדי שכל פעולה תהיה במקום אחד */
        '#profileManagerOverlay.klil-nav-on #mgrTabPurchase button[onclick^="KlilPurchase.view"],#profileManagerOverlay.klil-nav-on #mgrTabPaint button[onclick^="KlilPaint.view"],#profileManagerOverlay.klil-nav-on #mgrTabInventory button[onclick^="KlilInventory.setView"]{display:none!important;}',
        /* צבעים קלאסיים */
        '#profileManagerOverlay.klil-classic,#profileManagerOverlay.klil-classic>.mgr-modal>.mgr-modal-body{background:var(--kn-bg)!important;color:var(--kn-text);}',
        '#profileManagerOverlay.klil-classic .mgr-modal-body button,.klil-classic-dlg button{background:#ffffff!important;background-image:none!important;color:var(--kn-blue-d)!important;border:1px solid #b9cde4!important;box-shadow:none!important;text-shadow:none!important;border-radius:6px!important;}',
        '#profileManagerOverlay.klil-classic .mgr-modal-body button:hover,.klil-classic-dlg button:hover{background:var(--kn-sky)!important;}',
        /* פעולה ראשית: כחול מלא */
        '#profileManagerOverlay.klil-classic .mgr-modal-body button:is([style*="#27ae60" i],[style*="#16a34a" i],[style*="#15803d" i],[style*="#059669" i],[style*="#2563eb" i],[style*="#1d4ed8" i],[style*="#0284c7" i],[style*="#002060" i],[style*="#0f766e" i]),#profileManagerOverlay.klil-classic .mgr-modal-body button:is(.primary,.u-primary,.p-primary,.green,.blue,.on,.active),.klil-classic-dlg button:is([style*="#27ae60" i],[style*="#16a34a" i],[style*="#2563eb" i],[style*="#002060" i],.primary,.u-primary,.p-primary,.green,.blue){background:var(--kn-blue)!important;color:#ffffff!important;border-color:var(--kn-blue)!important;}',
        '#profileManagerOverlay.klil-classic .mgr-modal-body button:is([style*="#27ae60" i],[style*="#16a34a" i],[style*="#2563eb" i],[style*="#002060" i],.primary,.u-primary,.on,.active):hover{background:var(--kn-blue-d)!important;}',
        /* מחיקה וביטול: אדום רק בטקסט */
        '#profileManagerOverlay.klil-classic .mgr-modal-body button:is([style*="#dc2626" i],[style*="#e74c3c" i],[style*="#b91c1c" i],[style*="#ef4444" i],[style*="#c0392b" i],.red,.danger),.klil-classic-dlg button:is([style*="#dc2626" i],[style*="#b91c1c" i],.red,.danger){background:#ffffff!important;color:var(--kn-red)!important;border-color:#e3b3ae!important;}',
        /* פסים ובאנרים צבעוניים בתוך המסכים: תכלת שקט */
        '#profileManagerOverlay.klil-classic .mgr-modal-body :is(div,section,header,h2,h3,h4,th)[style*="gradient" i]{background:var(--kn-sky)!important;background-image:none!important;color:var(--kn-navy)!important;border-color:var(--kn-sky2)!important;box-shadow:none!important;}',
        '#profileManagerOverlay.klil-classic .mgr-modal-body :is(div,section,header,h2,h3,h4)[style*="gradient" i] :is(h1,h2,h3,h4,b,strong,span:not([class*="badge"]):not([id*="Badge"]),div,p,label){color:var(--kn-navy)!important;}',
        '#profileManagerOverlay.klil-classic .mgr-modal-body table th{background:#eef3f9!important;color:var(--kn-navy)!important;}',
        '#profileManagerOverlay.klil-classic .mgr-modal-body table td{border-color:var(--kn-line)!important;}',
        '#profileManagerOverlay.klil-classic .mgr-modal-body input,#profileManagerOverlay.klil-classic .mgr-modal-body select,#profileManagerOverlay.klil-classic .mgr-modal-body textarea{border:1px solid #c3cfdc!important;border-radius:6px!important;background:#fff!important;}',
        '#profileManagerOverlay.klil-classic>.mgr-modal>.mgr-modal-footer{background:#fff!important;border-top:1px solid var(--kn-line)!important;}',
        /* טלפון: התפריט עובר לשורה למעלה */
        '#klilAdminNav .kn-morehint{display:none;}',
        '@media (max-width:760px){#profileManagerOverlay.klil-nav-on>.mgr-modal{grid-template-columns:minmax(0,1fr)!important;grid-template-rows:auto auto minmax(0,1fr) auto!important;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>#klilAdminNav{grid-column:1;grid-row:2;display:flex;overflow-x:auto;overflow-y:hidden;padding:4px;white-space:nowrap;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>.mgr-modal-body{grid-column:1;grid-row:3;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>.mgr-modal-footer{grid-row:4;}',
        '#klilAdminNav .kn-sec{display:flex;align-items:center;margin:0;}#klilAdminNav .kn-head{padding:7px 10px;width:auto;}#klilAdminNav .kn-arrow{display:none;}',
        '#klilAdminNav .kn-items{display:none!important;}#klilAdminNav .kn-sec.open .kn-items{display:flex!important;padding:0;}',
        '#klilAdminNav .kn-item{width:auto;padding:6px 10px;border-right:none;border-bottom:3px solid transparent;}#klilAdminNav .kn-item.active{border-bottom-color:#5aa0e6;}',
        /* 27.12 (יורם: "עמדת מנהל חייב להיות לה פורמט של הטלפון"): כל הקבוצות גלויות בשורה אחת או שתיים, בלי גלילה הצידה,
           והכפתורים של הקבוצה הפתוחה בשורה מתחתיהן. הכותרת העליונה מצומצמת, כדי שיישאר מקום לתוכן */
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>#klilAdminNav{flex-wrap:wrap;overflow:visible;white-space:normal;gap:3px;padding:5px 6px;}',
        '#klilAdminNav .kn-sec{display:contents;}',
        '#klilAdminNav .kn-head{order:1;flex:0 0 auto;min-height:38px;padding:6px 11px;font-size:0.9rem;border-radius:7px;gap:5px;}',
        '#klilAdminNav .kn-sec.open>.kn-head:not(.kn-solo){background:rgba(255,255,255,0.16);}',
        '#klilAdminNav .kn-head.kn-solo.active{box-shadow:none;}',
        '#klilAdminNav .kn-sec.open .kn-items{order:2;flex:1 0 100%;overflow-x:auto;white-space:nowrap;background:rgba(255,255,255,0.07);border-radius:7px;margin-top:2px;}',
        '#klilAdminNav .kn-item{min-height:38px;font-size:0.88rem;flex:0 0 auto;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>.mgr-modal-header{padding:6px 8px!important;gap:6px!important;row-gap:4px!important;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>.mgr-modal-header :is(#headerLoggedAdminIdentity,#supplierHeaderChatAlertBtn,#klilAdminCatalogBtn){display:none!important;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>.mgr-modal-header button{padding:6px 10px!important;font-size:0.82rem!important;min-height:36px;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>.mgr-modal-header .kn-brand img{height:26px!important;width:auto!important;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>.mgr-modal-header :is(#knVersion,div:first-child>span:not([class]):not([id])){display:none!important;}',
        /* המסך כולו נגלל, גם שורת החיפוש והסינון שלמעלה, כדי שהרשימה לא תצטמצם לחלון קטן בתחתית */
        '#mgrTabOrders,#mgrTabList{overflow-y:auto!important;}',
        '#mgrTabOrders .supplier-scrollable-orders-area,#mgrTabList>#mgrItemsListContainer{overflow:visible!important;flex:none!important;padding:10px 8px 24px!important;}',
        '#mgrTabOrders .supplier-fixed-controls-top,#mgrTabList>.mgr-list-toolbar{padding:8px!important;box-shadow:none!important;}',
        '#mgrTabCustomers,#mgrTabForm,#mgrTabPrices{padding:10px 8px 24px!important;}',
        /* מוני הסטטוסים בהזמנות: בשורות, בלי גלילה הצידה */
        '#profileManagerOverlay :has(>.supplier-kpi-card){flex-wrap:wrap!important;overflow-x:visible!important;gap:6px!important;}',
        '#profileManagerOverlay .supplier-kpi-card{flex:1 1 30%!important;min-width:0!important;}',
        /* בלקוחות: ההסבר הארוך מתחת לכותרת לא מוצג בטלפון */
        '#mgrTabCustomers h3+div{display:none!important;}',
        /* 27.12 תיקונים מהתמונה: קופסת הכפתורים בכרטיס לקוח בתוך הכרטיס, שתי עמודות שמתכווצות לרוחב */
        '#mgrTabCustomers .kcc-right{min-width:0!important;}',
        '#mgrTabCustomers .kcc-right .mgr-item-actions{box-sizing:border-box!important;width:100%!important;max-width:100%!important;min-width:0!important;padding:6px!important;}',
        '#mgrTabCustomers .kcc-right .mgr-item-actions>div[style*="grid"]{grid-template-columns:repeat(2,minmax(0,1fr))!important;width:100%!important;min-width:0!important;}',
        '#mgrTabCustomers .kcc-right .mgr-item-actions button{min-width:0!important;white-space:normal!important;overflow-wrap:anywhere;}',
        /* מוני הלקוחות: שניים בשורה, והטקסט יורד שורה במקום לגעת בקצה */
        '#supplierCustomersKpiBar .supplier-kpi-card{box-sizing:border-box!important;flex:1 1 calc(50% - 6px)!important;justify-content:flex-start!important;text-align:start!important;padding:6px 8px!important;}',
        '#profileManagerOverlay .supplier-kpi-label{white-space:normal!important;line-height:1.25!important;min-width:0;}',
        /* הפס העליון בשורה אחת: לוגו, התנתק, סוכן, מסך ראשי */
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>.mgr-modal-header{flex-wrap:wrap!important;align-items:center!important;justify-content:space-between!important;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>.mgr-modal-header>div{flex-wrap:nowrap!important;gap:5px!important;min-width:0;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>.mgr-modal-header #klilAdminLogoutBtn{font-size:0!important;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>.mgr-modal-header #klilAdminLogoutBtn::after{content:"התנתק";font-size:0.82rem;}',
        '#klilAdminNav .kn-head{min-height:34px!important;padding:5px 10px!important;}#klilAdminNav .kn-item{min-height:34px!important;}',
        '#profileManagerOverlay.klil-nav-on>.mgr-modal>#klilAdminNav{padding:4px 6px!important;}',
        /* שורת המשנה: בלי פס גלילה לבן; כשיש עוד כפתורים בצד, הקצה דוהה ומופיע חץ */
        '#klilAdminNav .kn-sec.open .kn-items{scrollbar-width:none;position:relative;}#klilAdminNav .kn-sec.open .kn-items::-webkit-scrollbar{display:none;}',
        '#klilAdminNav .kn-morehint{display:none;}',
        '#klilAdminNav .kn-items.kn-more>.kn-morehint{display:flex;position:sticky;left:0;flex:0 0 auto;align-self:stretch;align-items:center;justify-content:center;width:30px;margin-inline-start:auto;color:#fff;font-weight:800;font-size:1.25rem;pointer-events:none;background:linear-gradient(to left,#0b2b63 55%,rgba(11,43,99,0));}}',
        /* חלון אישור מחיקה */
        '#klilDelConfirm{position:fixed;inset:0;background:rgba(11,42,91,0.35);display:flex;align-items:center;justify-content:center;z-index:99999;direction:rtl;}',
        '#klilDelConfirm .kd-box{background:#fff;border-radius:10px;max-width:420px;width:92%;padding:20px 22px;box-shadow:0 10px 30px rgba(0,0,0,0.2);font-family:inherit;color:#1f2d3d;}',
        '#klilDelConfirm h3{margin:0 0 8px;color:#0b2a5b;font-size:1.08rem;}',
        '#klilDelConfirm .kd-item{background:#f4f6f9;border:1px solid #d6dee8;border-radius:6px;padding:8px 10px;margin:8px 0 14px;font-weight:700;word-break:break-word;}',
        '#klilDelConfirm .kd-row{display:flex;gap:8px;justify-content:flex-start;}',
        '#klilDelConfirm button{padding:8px 16px;border-radius:6px;font-weight:700;cursor:pointer;font-size:0.92rem;font-family:inherit;}',
        '#klilDelConfirm .kd-yes{background:#c0392b;color:#fff;border:1px solid #c0392b;}',
        '#klilDelConfirm .kd-no{background:#fff;color:#174a8b;border:1px solid #b9cde4;}'
    ].join('\n');

    function injectCss() {
        if (document.getElementById('klilAdminNavCss')) return;
        var s = document.createElement('style');
        s.id = 'klilAdminNavCss';
        s.textContent = CSS;
        document.head.appendChild(s);
    }

    // ---------- תפריט ----------
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function tabAvailable(tab) {
        var id = TAB_BTN[tab];
        var b = id && document.getElementById(id);
        if (!b) return false;
        return b.style.display !== 'none' && !b.hidden;
    }
    function badgeText(id) {
        var el = id && document.getElementById(id);
        if (!el) return '';
        var t = (el.textContent || '').trim();
        if (!t || t === '0' || el.style.display === 'none') return '';
        return t;
    }
    function findItem(key) {
        for (var i = 0; i < SECTIONS.length; i++) for (var j = 0; j < SECTIONS[i].items.length; j++) {
            if (SECTIONS[i].items[j].key === key) return { sec: SECTIONS[i], item: SECTIONS[i].items[j] };
        }
        return null;
    }
    function isMasterAdmin() {
        try { return !!(currentLoggedAdminUser && (currentLoggedAdminUser.isMaster || currentLoggedAdminUser.is_master)); } catch (e) { return false; }
    }
    function toolbar(hostId, barId, html) {
        var host = document.getElementById(hostId);
        if (!host || document.getElementById(barId)) return;
        var d = document.createElement('div');
        d.id = barId; d.className = 'kn-toolbar'; d.innerHTML = html;
        host.insertBefore(d, host.firstChild);
    }
    // ===== סקירת לקוחות, אישור יורם 13.12 10:53 (תצוגה מקדימה) =====
    // 1. בלי שדה סיסמה בכרטיס לקוח ומנהל: הסיסמה שמורה רק בשרת ולכן הוצג undefined
    function hidePasswordFields(root) {
        var walker = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT, null);
        var hits = [], n;
        while ((n = walker.nextNode())) {
            if (/(?:🔑\s*)?סיסמה( רשומה אצלנו)?:/.test(n.nodeValue) && n.nextSibling && n.nextSibling.nodeName === 'B') hits.push(n);
        }
        hits.forEach(function (t) {
            var b = t.nextSibling;
            if (b && b.parentNode) b.parentNode.removeChild(b);
            t.nodeValue = t.nodeValue.replace(/\|?\s*(?:🔑\s*)?סיסמה( רשומה אצלנו)?:\s*$/, '').replace(/[\u00a0\s]*\|[\u00a0\s]*$/, '');
        });
    }
    // 2. העתקה לוואטסאפ: קישור ושם משתמש בלבד
    function patchWhatsapp() {
        if (window.__knWaPatched || typeof window.copyCustomerCredentialsForWhatsApp !== 'function') return;
        window.__knWaPatched = true;
        window.copyCustomerCredentialsForWhatsApp = function (custId) {
            try { loadCustomersData(); } catch (e) {}
            var list = (typeof customersList !== 'undefined') ? customersList : [];
            var c = list.find(function (x) { return String(x.id) === String(custId); });
            if (!c) return;
            var user = (typeof normalizePhoneNoHyphen === 'function') ? normalizePhoneNoHyphen(c.username || '') : (c.username || '');
            var msg = ['שלום ' + (c.contactName || c.businessName || '') + ',',
                'פרטי הכניסה שלך למערכת הזמנות קליל גולן:',
                '🔗 קישור לאתר: ' + (typeof SITE_PUBLIC_URL !== 'undefined' ? SITE_PUBLIC_URL : location.href),
                '👤 שם משתמש: ' + user,
                'אם אין לך סיסמה, פנה לקליל גולן לקבלת סיסמה.'].join(String.fromCharCode(10));
            var done = function () { try { showToast('📋 הקישור ושם המשתמש של "' + c.businessName + '" הועתקו.', 'success'); } catch (e) {} };
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(msg).then(done).catch(function () { try { fallbackCopyText(msg, c.businessName); } catch (e) {} });
            else { try { fallbackCopyText(msg, c.businessName); } catch (e) {} }
        };
    }
    // 4. עריכת הזמנה ננעלת אחרי "סופק" (בשרת: טריגר שמוכן להעלאה, לא הופעל)
    function patchOrderEdit() {
        if (window.__knEditPatched || typeof window.openSupplierOrderEditorModal !== 'function') return;
        window.__knEditPatched = true;
        var orig = window.openSupplierOrderEditorModal;
        window.openSupplierOrderEditorModal = function (orderNumber) {
            try {
                loadOrdersRepositoryData();
                var o = ordersRepository.find(function (x) { return x.orderNumber === orderNumber; });
                if (o && o.status === 'סופק') { showToast('ההזמנה ' + orderNumber + ' סופקה, ולכן אי אפשר לערוך את השורות שלה.', 'error'); return; }
            } catch (e) {}
            return orig.apply(this, arguments);
        };
    }
    function markSuppliedEditButtons() {
        var btns = document.querySelectorAll('button[onclick^="openSupplierOrderEditorModal("]');
        for (var i = 0; i < btns.length; i++) {
            var m = /openSupplierOrderEditorModal\('([^']+)'\)/.exec(btns[i].getAttribute('onclick') || '');
            var o = null;
            try { loadOrdersRepositoryData(); o = m && ordersRepository.find(function (x) { return x.orderNumber === m[1]; }); } catch (e) {}
            var locked = !!(o && o.status === 'סופק');
            btns[i].classList.toggle('kn-locked', locked);
            if (locked) { btns[i].textContent = '🔒 סופקה, לא ניתן לערוך'; btns[i].title = 'ההזמנה סופקה, השורות נעולות'; }
        }
    }
    // רכש, אישור יורם 13.12 11:02: אחרי קליטה ראשונה ננעלים ספק, סוג ומטבע (בשרת: טריגר מוכן, לא הופעל)
    function poHeaderLock() {
        var warns = document.querySelectorAll('.warn');
        for (var i = 0; i < warns.length; i++) {
            var w = warns[i];
            if (w.textContent.indexOf('כבר נקלטה סחורה') < 0 || w.getAttribute('data-kn-po') === '1') continue;
            w.setAttribute('data-kn-po', '1');
            w.textContent = 'כבר נקלטה סחורה מההזמנה הזו: אפשר לעדכן תאריך, שער ועלויות. ספק, סוג, מטבע ופריטים נעולים.';
            var box = w.parentNode;
            var sels = box ? box.querySelectorAll('select[onchange*="p.supplier_id"], select[onchange*="p.currency"], select[onchange*="p.po_type"]') : [];
            for (var j = 0; j < sels.length; j++) { sels[j].disabled = true; sels[j].title = 'נעול אחרי קליטה'; }
        }
    }
    function watchPoDialog() {
        if (window.__knPoObs || !window.MutationObserver) return;
        window.__knPoObs = new MutationObserver(function () { try { poHeaderLock(); } catch (e) {} });
        window.__knPoObs.observe(document.body, { childList: true, subtree: true });
    }
    // מלאי, אישור יורם 13.12 11:05 (בשרת: klil_stock_cancel חדש מוכן, לא הופעל)
    // 1. ביטול ביומן: חסום לתנועה שנוצרה מתעודה, וחובה סיבה
    var DOC_REF = /\b(PO|SH|GS|KL|BR)-\d+\b/;
    function patchStockCancel() {
        if (window.__knCancelPatched || !window.KlilInventory || typeof window.KlilInventory.cancel !== 'function') return;
        window.__knCancelPatched = true;
        var orig = window.KlilInventory.cancel;
        window.KlilInventory.cancel = function (id) {
            var btn = document.querySelector('button[onclick="KlilInventory.cancel(' + Number(id) + ')"]');
            var row = btn && btn.closest('tr');
            var m = row && DOC_REF.exec(row.textContent || '');
            if (m || (row && /מצבעה|למצבע/.test(row.textContent || ''))) {
                try { showToast('התנועה נוצרה מ' + (m ? ' ' + m[0] : 'תעודה') + '. מתקנים אותה דרך התעודה עצמה, לא ביומן.', 'error'); } catch (e) {}
                return;
            }
            var origPrompt = window.prompt;
            window.prompt = function (msg, def) {
                var v = origPrompt.call(window, msg, def);
                while (v !== null && String(v).trim().length < 3) v = origPrompt.call(window, 'חובה לכתוב סיבה לביטול (3 תווים לפחות).\n\n' + msg, v || '');
                return v;
            };
            try { return orig.apply(this, arguments); } finally { window.prompt = origPrompt; }
        };
    }
    // מצבעות: אי אפשר לפתוח תעודה מעבר למה שנשאר לשלוח בהזמנה
    function patchPaintSend() {
        if (window.__knPaintPatched || !window.KlilPaint || typeof window.KlilPaint.doSend !== 'function') return;
        window.__knPaintPatched = true;
        var orig = window.KlilPaint.doSend;
        window.KlilPaint.doSend = function () {
            var w = Array.prototype.some.call(document.querySelectorAll('.warn'), function (el) { return el.getAttribute('data-kn-over') === '1'; });
            if (w) { try { showToast('אי אפשר לשלוח למצבעה יותר ממה שנשאר בהזמנה. תקנו את הכמות.', 'error'); } catch (e) {} return; }
            return orig.apply(this, arguments);
        };
    }
    function paintTidy() {
        Array.prototype.forEach.call(document.querySelectorAll('.warn'), function (el) {
            if (el.getAttribute('data-kn-over') === '1' || el.textContent.indexOf('נשלח יותר ממה שיש בהזמנה') < 0) return;
            el.setAttribute('data-kn-over', '1');
            el.textContent = 'בחלק מהשורות הכמות גבוהה ממה שנשאר לשלוח. אי אפשר לפתוח תעודה עד שמתקנים אותה.';
        });
    }
    // 2. שחרור שריון: האישור מציין הזמנה ופרופיל
    function patchRelease() {
        if (window.__knReleasePatched || !window.KlilPurchase || typeof window.KlilPurchase.release !== 'function') return;
        window.__knReleasePatched = true;
        var orig = window.KlilPurchase.release;
        window.KlilPurchase.release = function (id) {
            var st = window.KlilPurchase._state || {};
            var r = (st.reservations || []).find(function (x) { return Number(x.id) === Number(id); });
            var what = r ? ('השמירה של הזמנה ' + r.order_number + ': ' + r.profile_id + (r.profile_desc ? ' ' + r.profile_desc : '') + ', ' + r.qty + ' מוטות' + (r.color ? ', ' + r.color : '')) : ('שמירה #' + id);
            if (!window.confirm('לשחרר את ' + what + '?\nהכמות תחזור למלאי הפנוי.')) return;
            var origConfirm = window.confirm;
            window.confirm = function () { return true; };
            try { return orig.apply(this, arguments); } finally { window.confirm = origConfirm; }
        };
    }
    function customersTidy() {
        try { patchStockCancel(); patchRelease(); patchPaintSend(); paintTidy(); } catch (e) {}
        try { watchPoDialog(); poHeaderLock(); } catch (e) {}
        try { hidePasswordFields(); } catch (e) {}
        try { patchWhatsapp(); patchOrderEdit(); markSuppliedEditButtons(); } catch (e) {}
    }

    function ensureToolbars() {
        customersTidy();
        toolbar('mgrTabCustomers', 'knCustTools', '<button type="button" onclick="copyCustomerPortalUrl()">🔗 העתק קישור ללקוחות</button>');
        if (isMasterAdmin()) toolbar('mgrTabAdmins', 'knSysTools', '<b>כלי מערכת:</b>'
            + '<button type="button" onclick="triggerManualCloudSync()">☁️ סנכרן ענן</button>'
            + '<button type="button" onclick="toggleGlobalAdminAuditDockVisibility()">📜 הצג / הסתר שורת לוג</button>'
            + '<button type="button" onclick="openBackupVaultModal()">💾 גיבוי נתונים</button>');
    }

    function render() {
        try { addLogo(); ensureToolbars(); } catch (e) {}
        try { var ovk = document.getElementById('profileManagerOverlay'); if (ovk) ovk.setAttribute('data-kn-key', st.current || ''); } catch (e) {}
        var nav = document.getElementById('klilAdminNav');
        if (!nav) return;
        var h = '';
        SECTIONS.forEach(function (sec) {
            var items = sec.items.filter(function (it) { return tabAvailable(it.tab) && (!it.master || isMasterAdmin()); });
            if (!items.length) return;
            var hasActive = items.some(function (it) { return it.key === st.current; });
            // 26.12 (יורם): החץ סוגר כל קבוצה, גם כשהמסך הפתוח שייך אליה. קבוצה שלא נסגרה בחץ נפתחת לבד כשנכנסים למסך שלה
            var open = st.closed[sec.key] ? false : (st.open[sec.key] || hasActive);
            // 27.12 (יורם: "להתאים את זה לפלאפון"): בטלפון פתוחה קבוצה אחת בלבד, זו שנלחצה או זו של המסך הפתוח
            if (isPhone()) open = st.phoneOpen ? st.phoneOpen === sec.key : hasActive;
            h += '<div class="kn-sec' + (open ? ' open' : '') + (hasActive ? ' has-active' : '') + '" data-sec="' + sec.key + '">';
            if (items.length === 1) {
                var sb = badgeText(items[0].badge);
                h += '<button type="button" class="kn-head kn-solo' + (hasActive ? ' active' : '') + '" data-key="' + items[0].key + '" onclick="KlilAdminNav.press(\'' + items[0].key + '\')">' +
                    '<span>' + sec.icon + '</span><span>' + esc(sec.title) + '</span>' + (sb ? '<span class="kn-badge">' + esc(sb) + '</span>' : '') + '</button>';
            } else {
                // 28.12 (יורם: "כל אחד מהם צריך לפתוח ישר את הקטגוריה שנמצאת מתחתיו"): לחיצה על הכותרת פותחת את המסך הראשי של הקבוצה, והחץ סוגר
                h += '<button type="button" class="kn-head" aria-expanded="' + (open ? 'true' : 'false') + '" onclick="KlilAdminNav.head(\'' + sec.key + '\')"><span>' + sec.icon + '</span><span>' + esc(sec.title) + '</span><span class="kn-arrow" role="button" title="פתח / סגור" aria-label="פתח / סגור" onclick="event.stopPropagation();KlilAdminNav.toggle(\'' + sec.key + '\')"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span></button>';
                h += '<div class="kn-items">';
                items.forEach(function (it) {
                    var b = badgeText(it.badge);
                    h += '<button type="button" class="kn-item' + (it.key === st.current ? ' active' : '') + '" data-key="' + it.key + '" onclick="KlilAdminNav.press(\'' + it.key + '\', true)">' +
                        '<span>' + esc(it.label) + '</span>' + (b ? '<span class="kn-badge">' + esc(b) + '</span>' : '') + '</button>';
                });
                h += '<span class="kn-morehint" aria-hidden="true">‹</span></div>';
            }
            h += '</div>';
        });
        if (nav.innerHTML !== h) nav.innerHTML = h;
        moreHint();
    }
    // 27.12: בטלפון, כשיש עוד כפתורים בשורת המשנה שלא נראים, חץ קטן בקצה מראה שאפשר לגלול הצידה
    function moreHint() {
        var box = document.querySelector('#klilAdminNav .kn-sec.open .kn-items');
        if (!box) return;
        if (!box.__knHint) { box.__knHint = true; box.addEventListener('scroll', moreHint, { passive: true }); }
        var left = box.scrollWidth - box.clientWidth - Math.abs(box.scrollLeft);
        var on = isPhone() && left > 6;
        if (box.classList.contains('kn-more') !== on) box.classList.toggle('kn-more', on);
    }
    try { window.addEventListener('resize', function () { try { moreHint(); } catch (e) {} }); } catch (e) {}
    function go(key, pressed) {
        var f = findItem(key);
        if (!f) return;
        st.current = key;
        st.open[f.sec.key] = true; st.closed[f.sec.key] = false;
        st.phoneOpen = '';
        st.switching = true;
        try {
            if (typeof window.switchMgrTab === 'function') window.switchMgrTab(f.item.tab);
        } finally { st.switching = false; }
        st.current = key;
        // 27.12 (יורם: "כשאני לוחץ על הזמנות, הוא צריך להיכנס לרשימת כל ההזמנות"): כל לחיצה בתפריט פותחת את הרשימה המלאה,
        // מההתחלה, ולא את המסך הפנימי שהיה פתוח בפעם הקודמת
        try { fresh(f.item); } catch (e) {}
        if (pressed && key === 'customers') { try { freshCustomers(); } catch (e) {} }
        if (f.item.sub) { try { f.item.sub(); } catch (e) {} }
        if (f.item.action) { // כפתור פעולה (פותח חלון): הסימון נשאר על הרשימה של אותו מסך
            for (var a = 0; a < f.sec.items.length; a++) if (!f.sec.items[a].action && f.sec.items[a].tab === f.item.tab) { st.current = f.sec.items[a].key; break; }
        }
        saveLast();
        render();
    }
    // 30.12 (יורם: לחץ "לקוחות" אחרי שמירה וזה לא הגיב): הטופס נשאר פתוח והרשימה גלולה, אז הלחיצה לא שינתה כלום על המסך.
    // לחיצה בתפריט סוגרת את הטופס (עם השאלה הרגילה אם יש שינוי שלא נשמר) ומביאה לתחילת הרשימה
    function freshCustomers() {
        var w = document.getElementById('custFormCardWrap');
        if (w && w.style.display !== 'none' && typeof toggleCustomerFormCard === 'function') { toggleCustomerFormCard(false); if (w.style.display !== 'none') return; }
        var top = function () { var b = typeof klilCustScroller === 'function' ? klilCustScroller() : null; if (b) b.scrollTop = 0; };
        top(); requestAnimationFrame(function () { requestAnimationFrame(top); }); // klil-keep-scroll.js מחזיר את הגלילה הישנה בציור הבא
    }
    function fresh(item) {
        if (item.tab === 'orders' && window.klilOrdersDrill) window.klilOrdersDrill.fresh();
        var Q = window.KlilQuotes;
        if (item.tab === 'quotes' && Q && Q._navSub) {
            var q = Q._navSub();
            if (q === 'len') Q.lenClose(); else if (q === 'gp') Q.gpClose(); else if (q === 'edit') Q.back();
        }
    }
    // ---------- רענון הדף חוזר לאותו מסך ----------
    var LAST_KEY = 'klil_admin_nav_last_v1';
    function saveLast() {
        try { if (st.current) window.sessionStorage.setItem(LAST_KEY, st.current); } catch (e) {}
    }
    function adminSignedIn() {
        try { if (typeof currentLoggedCustomer !== 'undefined' && currentLoggedCustomer && currentLoggedCustomer.isAdmin) return true; } catch (e) {}
        return false;
    }
    function restoreLast() {
        // 27.12: רענון נשאר באותו מסך, ומי שמטפל בזה הוא klil-nav.js (כלל אחד לכל מרכז הניהול)
        if (window.KlilNav) { st.restored = true; return; }
        var key = null;
        try { key = window.sessionStorage.getItem(LAST_KEY); } catch (e) {}
        // 26.12 (יורם): רענון כשמחובר מביא למסך הראשי, "לקוחות", ולא למסך האחרון
        key = 'customers';
        var f = key && findItem(key);
        if (!f || f.item.action) { st.restored = true; return; }
        var tries = 0;
        (function attempt() {
            // מחכים שהאתר יטען את המנהל המחובר ואת מסך הניהול
            if (adminSignedIn() && typeof window.openProfileManager === 'function' && document.getElementById('profileManagerOverlay')) {
                try {
                    var ov = document.getElementById('profileManagerOverlay');
                    if (!ov || ov.style.display === 'none' || !ov.style.display) window.openProfileManager(f.item.tab);
                    if (mount()) go(key);
                } catch (e) {}
                st.restored = true;
                return;
            }
            if (++tries < 60) setTimeout(attempt, 250); else st.restored = true;
        })();
    }
    function isPhone() { try { return window.matchMedia('(max-width:760px)').matches; } catch (e) { return false; } }
    try { window.matchMedia('(max-width:760px)').addEventListener('change', function () { st.phoneOpen = ''; try { render(); } catch (e) {} }); } catch (e) {}
    // כותרת קבוצה: פותחת את המסך הראשי שלה (רק מתוך המסכים שהמנהל רשאי לראות), והשורות שמתחתיה נפתחות
    // 30.12 (יורם: "אני לוחץ על לקוחות, נפתחת לי רשימה, אבל אין לי דרך לסגור אותה"): לחיצה שנייה על כותרת פתוחה סוגרת אותה,
    // בלי לעזוב את המסך הפתוח. כותרת סגורה של המסך שבו אתה רק נפתחת. כותרת סגורה אחרת פותחת את המסך הראשי שלה, כמו קודם
    function head(secKey) {
        var el0 = document.querySelector('.kn-sec[data-sec="' + secKey + '"]');
        if (el0 && (el0.classList.contains('open') || el0.classList.contains('has-active'))) { toggle(secKey); return; }
        var sec = null;
        for (var i = 0; i < SECTIONS.length; i++) if (SECTIONS[i].key === secKey) sec = SECTIONS[i];
        if (!sec) return;
        var items = sec.items.filter(function (it) { return tabAvailable(it.tab) && (!it.master || isMasterAdmin()) && !it.action; });
        var target = null;
        for (var j = 0; j < items.length; j++) if (items[j].key === sec.home) target = items[j];
        if (!target) target = items[0];
        if (!target) { toggle(secKey); return; }
        press(target.key);
    }
    // 30.12 (יורם: "אני לוחץ על הזמנות, הוא לא מגיב, ורק אחר כך הוא מגיב"): לחיצה בתפריט מסמנת את הפריט מיד,
    // והמסך נבנה אחרי שהסימון כבר על המסך. לחיצה שנייה על אותו פריט בזמן הבנייה לא עושה כלום; לחיצה על פריט אחר גוברת
    function press(key, pressed) {
        if (st.pending === key) return;
        st.pending = key;
        try {
            var all = document.querySelectorAll('#klilAdminNav .kn-item.active, #klilAdminNav .kn-head.kn-solo.active');
            for (var i = 0; i < all.length; i++) all[i].classList.remove('active');
            var b = document.querySelector('#klilAdminNav [data-key="' + key + '"]');
            if (b) { b.classList.add('active'); b.setAttribute('aria-busy', 'true'); }
            document.documentElement.classList.add('kn-busy');
        } catch (e) {}
        var run = function () {
            if (st.pending !== key) return;
            st.pending = null;
            try { go(key, pressed); } finally { try { document.documentElement.classList.remove('kn-busy'); var bb = document.querySelector('#klilAdminNav [aria-busy]'); if (bb) bb.removeAttribute('aria-busy'); } catch (e) {} }
        };
        if (window.requestAnimationFrame) requestAnimationFrame(function () { setTimeout(run, 0); }); else setTimeout(run, 0);
    }
    function toggle(secKey) {
        var el = document.querySelector('.kn-sec[data-sec="' + secKey + '"]');
        if (isPhone()) { st.phoneOpen = el && el.classList.contains('open') ? '' : secKey; render(); return; }
        var isOpen = el ? el.classList.contains('open') : !!st.open[secKey];
        st.open[secKey] = !isOpen; st.closed[secKey] = isOpen;
        render();
    }
    // כשמסך נפתח מתוך כפתור אחר (למשל "צ'אט" בכותרת), התפריט מסמן את הפריט הנכון
    function syncFromTab(tab) {
        if (st.switching) return;
        var cur = st.current && findItem(st.current);
        if (cur && cur.item.tab === tab) { render(); return; }
        var t = tab === 'form' ? 'list' : tab;
        for (var i = 0; i < SECTIONS.length; i++) for (var j = 0; j < SECTIONS[i].items.length; j++) {
            if (SECTIONS[i].items[j].tab === t && !SECTIONS[i].items[j].action) { st.current = SECTIONS[i].items[j].key; saveLast(); render(); return; }
        }
    }
    function wrapSwitch() {
        if (typeof window.switchMgrTab !== 'function' || window.switchMgrTab.__klilNav) return;
        var orig = window.switchMgrTab;
        var w = function (tab) {
            var r = orig.apply(this, arguments);
            try { syncFromTab(tab); } catch (e) {}
            return r;
        };
        // שומר על הסימונים של עוטפים קודמים
        Object.keys(orig).forEach(function (k) { try { w[k] = orig[k]; } catch (e) {} });
        w.__klilNav = true;
        window.switchMgrTab = w;
    }
    // לוגו החברה בפס העליון, לפני הכותרת
    function addLogo() {
        var h = document.querySelector('#profileManagerOverlay .mgr-modal-header');
        if (!h || h.querySelector('.kn-logo')) return;
        var title = [].slice.call(h.querySelectorAll('span')).filter(function (x) { return /מרכז ניהול|ניהול מערכת/.test(x.textContent); })[0];
        var img = document.createElement('img');
        img.className = 'kn-logo'; img.src = 'klil-logo-header.png'; img.alt = 'קליל גולן';
        // לוגו מלא: "גולן" ליד הלוגו, כמו בחלון הראשי (יורם 16.12)
        var brand = document.createElement('span'); brand.className = 'kn-brand';
        var gw = document.createElement('span'); gw.className = 'kn-gw'; gw.textContent = 'גולן';
        brand.appendChild(gw); brand.appendChild(img);
        if (title) { title.textContent = title.textContent.replace(/^\s*🏭\s*/, ''); title.parentNode.insertBefore(brand, title); }
        else h.insertBefore(brand, h.firstChild);
    }

    // תאריך ושעת העדכון האחרון של האתר, בפס העליון של מרכז הניהול
    function addVersion() {
        var h = document.querySelector('#profileManagerOverlay .mgr-modal-header');
        var src = document.getElementById('klilBuildVersionBadge');
        if (!h || !src) return;
        var t = (src.textContent || '').replace(/^\s*גרסת מערכת:\s*/, '').trim();
        if (!t || t === '…') return;
        var el = document.getElementById('knVersion');
        if (!el) {
            el = document.createElement('span');
            el.id = 'knVersion';
            el.style.cssText = 'font-size:0.8rem;color:#c7d6ea;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.18);border-radius:12px;padding:3px 10px;white-space:nowrap;font-weight:600;';
            el.title = 'התאריך והשעה של העדכון האחרון שעלה לאתר';
            h.appendChild(el);
        }
        var txt = '🕒 עודכן: ' + t;
        if (el.textContent !== txt) el.textContent = txt;
    }

    function mount() {
        var ov = document.getElementById('profileManagerOverlay');
        var modal = ov && ov.querySelector('.mgr-modal');
        if (!modal) return false;
        injectCss();
        if (!document.getElementById('klilAdminNav')) {
            var nav = document.createElement('nav');
            nav.id = 'klilAdminNav';
            nav.setAttribute('aria-label', 'תפריט מערכת הניהול');
            var body = modal.querySelector('.mgr-modal-body');
            modal.insertBefore(nav, body || null);
        }
        ov.classList.add('klil-nav-on', 'klil-classic');
        addLogo(); addVersion();
        if (!st.tidyTimer) st.tidyTimer = setInterval(function () { try { addLogo(); addVersion(); ensureToolbars(); } catch (e) {} }, 2000);
        wrapSwitch();
        render();
        return true;
    }

    // ---------- אישור שני לכל מחיקה ----------
    var DEL_RX = /מחק|מחיקה|🗑|הסר\b|הסרה|הסר /;
    function isDeleteButton(b) {
        if (!b || b.closest('#klilDelConfirm') || b.closest('#klilAdminNav')) return false;
        var t = ((b.textContent || '') + ' ' + (b.getAttribute('title') || '') + ' ' + (b.getAttribute('aria-label') || '')).trim();
        return DEL_RX.test(t);
    }
    function inAdminArea(b) {
        if (b.closest('#profileManagerOverlay')) return true;
        // 17.12 (יורם): גם לקוח מקבל אישור שני כשהוא מוחק שורה מהסל
        if (b.closest('.cart-item')) return true;
        // חלונות של מודולי הניהול נפתחים מחוץ למסך הניהול
        var dlg = b.closest('[id^="klil"],[class*="klil"],[id*="Dlg"],[id*="dlg"],.mgr-modal-overlay');
        if (dlg && !dlg.closest('#klilDelConfirm')) return true;
        try { return !!(window.sessionStorage.getItem('klil_auth_admin_token_v1') || window.localStorage.getItem('klil_auth_admin_token_v1')); } catch (e) { return false; }
    }
    function itemName(b) {
        var own = (b.getAttribute('data-name') || '').trim();
        if (own) return own;
        var row = b.closest('tr, .item-row, .cart-item, .mgr-item, .mgr-list-item, li, .card, [data-id]');
        var txt = '';
        if (row) {
            var c = row.cloneNode(true);
            c.querySelectorAll('button, select, input, textarea, script, style').forEach(function (x) { x.remove(); });
            txt = (c.textContent || '').replace(/\s+/g, ' ').trim();
            if (!txt) {
                var inp = row.querySelector('input[type=text], input:not([type])');
                if (inp && inp.value) txt = inp.value;
            }
        }
        if (!txt) {
            var form = b.closest('.mgr-form-card, [role=dialog], .dlg, [id*="Dlg"]');
            var ttl = form && form.querySelector('h2, h3, h4');
            if (ttl) txt = ttl.textContent.replace(/\s+/g, ' ').trim();
        }
        if (!txt) {
            var idEl = document.getElementById('mgrFieldDesc');
            if (b.closest('#mgrTabForm') && idEl && idEl.value) txt = (document.getElementById('mgrFieldId') || {}).value + ' ' + idEl.value;
        }
        if (!txt) txt = (b.textContent || b.getAttribute('title') || '').replace(/\s+/g, ' ').trim();
        return txt.length > 120 ? txt.slice(0, 117) + '...' : txt;
    }
    function askDelete(b) {
        injectCss();
        var old = document.getElementById('klilDelConfirm');
        if (old) old.remove();
        var w = document.createElement('div');
        w.id = 'klilDelConfirm';
        w.innerHTML = '<div class="kd-box" role="dialog" aria-modal="true"><h3>לאשר מחיקה?</h3>' +
            '<div>הפריט שיימחק:</div><div class="kd-item"></div>' +
            '<div class="kd-row"><button type="button" class="kd-yes">כן, למחוק</button><button type="button" class="kd-no">ביטול</button></div></div>';
        w.querySelector('.kd-item').textContent = itemName(b) || 'הפריט הזה';
        w.querySelector('.kd-no').onclick = function () { w.remove(); };
        w.addEventListener('click', function (e) { if (e.target === w) w.remove(); });
        w.querySelector('.kd-yes').onclick = function () {
            w.remove();
            b.__klilDelOk = true;
            try { b.click(); } finally { b.__klilDelOk = false; }
        };
        document.body.appendChild(w);
        try { w.querySelector('.kd-no').focus(); } catch (e) {}
    }
    function onClick(e) {
        var b = e.target && e.target.closest && e.target.closest('button, [role=button], a.btn');
        if (!b || b.__klilDelOk || b.disabled) return;
        if (!isDeleteButton(b) || !inAdminArea(b)) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        askDelete(b);
    }

    // ---------- הפעלה ----------
    function boot() {
        document.addEventListener('click', onClick, true);
        var tries = 0;
        (function tryMount() {
            if (mount()) return;
            if (++tries < 40) setTimeout(tryMount, 250);
        })();
        // מודולים מוסיפים לשוניות ומונים אחרי הטעינה: מרעננים את התפריט
        restoreLast();
        setInterval(function () {
            var ov = document.getElementById('profileManagerOverlay');
            // מסך הניהול נסגר: רענון אחרי זה נשאר בחלון הראשי
            if (!ov || ov.style.display === 'none') { if (st.restored) { try { window.sessionStorage.removeItem(LAST_KEY); } catch (e) {} } return; }
            wrapSwitch();
            render();
        }, 1500);
    }

    window.KlilAdminNav = {
        __init: true,
        go: go,
        press: press,
        toggle: toggle,
        head: head,
        render: render,
        mount: mount,
        sections: SECTIONS,
        _state: st,
        _isDelete: isDeleteButton,
        _itemName: itemName
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})(window, document);
