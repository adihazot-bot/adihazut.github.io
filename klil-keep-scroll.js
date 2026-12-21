/* klil-keep-scroll.js — 21.12.2026 (יורם: "החלונות קופצים"). רשימות המנהל נמחקות ונבנות מחדש בכל רענון,
   הדף מתכווץ לרגע והגלילה קופצת למעלה. כאן שומרים את מקום הגלילה ואת גובה הרשימה בזמן הבנייה.
   להסרה: למחוק את תגית הסקריפט ב-index.html. */
(function () {
    'use strict';
    var LISTS = { renderAdminCustomersList: 'adminCustomersListContainer', renderAdminOrdersRepository: 'adminOrdersListContainer' };
    function scroller(el) {
        for (var p = el && el.parentElement; p; p = p.parentElement) {
            var cs = window.getComputedStyle(p);
            if (/(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight) return p;
        }
        return document.scrollingElement || document.documentElement;
    }
    function wrap(name, listId) {
        var orig = window[name];
        if (typeof orig !== 'function' || orig.__klilKeep) return;
        var w = function () {
            var list = document.getElementById(listId);
            if (!list || !list.offsetParent) return orig.apply(this, arguments);
            var box = scroller(list), y = box.scrollTop, h = list.offsetHeight;
            list.style.minHeight = h + 'px';
            try { return orig.apply(this, arguments); }
            finally {
                box.scrollTop = y;
                requestAnimationFrame(function () { list.style.minHeight = ''; box.scrollTop = y; });
            }
        };
        w.__klilKeep = true;
        Object.keys(orig).forEach(function (k) { try { w[k] = orig[k]; } catch (e) {} });
        window[name] = w;
    }
    function boot() { Object.keys(LISTS).forEach(function (n) { wrap(n, LISTS[n]); }); }
    boot();
    window.addEventListener('load', boot);
})();
