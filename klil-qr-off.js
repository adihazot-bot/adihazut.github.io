/* klil-qr-off.js — הסרת QR מכל המסכים (יורם 16.12.2026). להחזרה: למחוק את תגית הסקריפט ב-index.html.
   הקוד שמייצר QR נשאר בקבצים, רק מוסתר ונחסם. שום נתון לא נמחק. */
(function () {
    'use strict';
    window.KLIL_QR_OFF = true;
    var css = [
        '[onclick*="openPriorityOrderQrModal"]', '[onclick*="openCustomerPriorityQrModal"]',
        '[onclick*="runPriorityQrSimulationTest"]', '[onclick*="togglePerItemPriorityQrSection"]',
        '[onclick*="setPriorityQrMode"]',
        '.order-side-qr-box', '.single-profile-admin-qr-section', '.supplier-card-side-qr',
        '#custLoggedPriorityQrBox', '#liveCartQrPreviewWrap', '#btnWelcomeCustPriorityQr', '#btnBannerCustPriorityQr',
        '#priorityQrModalOverlay', '#customerPriorityQrModalOverlay',
        'img[alt^="QR"]', 'img[alt*="Priority QR"]', 'img[title^="QR"]'
    ].join(',') + '{display:none!important}';
    var st = document.createElement('style');
    st.id = 'klilQrOffStyle';
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
    function off() { return false; }
    ['openPriorityOrderQrModal', 'openCustomerPriorityQrModal', 'runPriorityQrSimulationTest'].forEach(function (n) {
        try { window[n] = off; } catch (e) {}
    });
})();
