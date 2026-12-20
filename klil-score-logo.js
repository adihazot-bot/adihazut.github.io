/* klil-score-logo.js — הלוגו של SCORE (20.12.2026, לפי הבחירה של יורם: S מאלומיניום עם עומק זהב, CORE בכחול, ונקודה זהובה).
   klilScoreLogo(px) מחזיר את הלוגו כ-HTML, כש-px הוא גובה ה-S. תמיד משמאל לימין (S לפני CORE), גם בדף בעברית.
   להסרה: למחוק את תגית הסקריפט ב-index.html, ואז השמות חוזרים לטקסט. */
(function (window, document) {
  'use strict';
  var FONTS = 'https://fonts.googleapis.com/css2?family=Abril+Fatface&family=Playfair+Display:wght@500&display=swap';
  function addFonts(doc) {
    try {
      doc = doc || document;
      if (doc.getElementById('klilScoreFonts')) return;
      var l = doc.createElement('link'); l.id = 'klilScoreFonts'; l.rel = 'stylesheet'; l.href = FONTS;
      (doc.head || doc.documentElement).appendChild(l);
    } catch (e) {}
  }
  function r(n) { return Math.round(n * 100) / 100; }
  function logo(px, opts) {
    px = Number(px) || 40; opts = opts || {};
    var k = px / 95, sh = [];
    for (var i = 1; i <= 14; i++) { var d = r(0.5 * i * k); sh.push(d + 'px ' + d + 'px 0 ' + (i <= 7 ? '#F2B705' : '#B8860B')); }
    sh.push(r(9 * k) + 'px ' + r(10 * k) + 'px ' + r(9 * k) + 'px rgba(0,0,0,0.45)');
    var core = r(32 * k), mb = r(9 * k), dot = Math.max(3, r(8 * k));
    return '<span class="klil-score-logo" dir="ltr" role="img" aria-label="SCORE" style="display:inline-flex;align-items:flex-end;gap:' + r(6 * k) + 'px;direction:ltr;unicode-bidi:isolate;line-height:1;vertical-align:' + (opts.valign || 'middle') + '">' +
      '<span aria-hidden="true" style="font-family:\'Abril Fatface\',\'Times New Roman\',serif;font-size:' + px + 'px;line-height:1;color:#F9FAFB;-webkit-text-stroke:' + Math.max(0.6, r(1.5 * k)) + 'px #6B7280;text-shadow:' + sh.join(',') + '">S</span>' +
      '<span aria-hidden="true" style="font-family:\'Playfair Display\',Georgia,serif;font-size:' + core + 'px;font-weight:500;letter-spacing:' + r(2 * k) + 'px;line-height:1;color:#1E3A8A;text-shadow:' + r(Math.max(1, k)) + 'px ' + r(Math.max(1, k)) + 'px 0 #F2B705,' + r(2 * k) + 'px ' + r(2.5 * k) + 'px ' + r(3 * k) + 'px rgba(0,0,0,0.35);margin-bottom:' + mb + 'px">CORE</span>' +
      '<span aria-hidden="true" style="display:block;width:' + dot + 'px;height:' + dot + 'px;border-radius:50%;background:#B8860B;margin-bottom:' + mb + 'px;-webkit-print-color-adjust:exact;print-color-adjust:exact"></span>' +
      '</span>';
  }
  addFonts(document);
  window.klilScoreLogo = logo;
  window.klilScoreFontsLink = '<link rel="stylesheet" href="' + FONTS + '">';
})(window, document);
