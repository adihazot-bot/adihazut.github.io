/* klil-login-look.js — מראה דף הכניסה: לוח צר מימין עם הטופס, אזור תמונה גדול משמאל.
   משנה מראה בלבד. לוגיקת הכניסה לא נגעה. החזרה: להוריד את תגית הסקריפט מ-index.html. */
(function () {
  'use strict';

  // תמונות אמיתיות של קליל גולן, ברזולוציה גבוהה. ריק = עיצוב גרפי בלבד.
  // דוגמה: ['img/login-1.jpg', 'img/login-2.jpg', 'img/login-3.jpg']
  var PHOTOS = [];

  var NAVY = '#002060', GOLD = '#c9a227', PANEL_W = 440;

  var css = '' +
    '#klilLoginArt{display:none}' +
    '#klilLoginWelcome{display:none}' +
    '@media (min-width:900px){' +
    'html.klil-login-split #welcome-screen.welcome-screen{left:auto!important;right:0!important;width:' + PANEL_W + 'px!important;' +
    'background-color:#f0f2f5!important;background-image:linear-gradient(rgba(255,255,255,.965),rgba(255,255,255,.965)),url("data:image/svg+xml,%3Csvg width=\'120\' height=\'120\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Crect x=\'15\' y=\'15\' width=\'30\' height=\'30\' fill=\'none\' stroke=\'%23002060\' stroke-width=\'2\'/%3E%3Crect x=\'60\' y=\'25\' width=\'45\' height=\'20\' fill=\'none\' stroke=\'%23002060\' stroke-width=\'2\'/%3E%3Crect x=\'25\' y=\'65\' width=\'70\' height=\'40\' fill=\'none\' stroke=\'%23002060\' stroke-width=\'2\'/%3E%3C/svg%3E")!important;background-repeat:repeat!important;border-left:3px solid #c9a227!important;box-shadow:-8px 0 30px rgba(0,32,96,.12)!important;justify-content:flex-start!important;padding:44px 34px 28px!important;overflow-y:auto!important}' +
    'html.klil-login-split #welcome-screen.welcome-screen::before{display:none!important}' +
    'html.klil-login-split #welcome-screen .klil-golan-brand-row{margin-bottom:0!important}' +
    'html.klil-login-split #welcome-screen #klilLoginWelcome{margin-top:14vh}' +
    'html.klil-login-split #welcome-screen #klilBuildVersionBadge{margin-top:auto!important;padding-top:24px}' +
    'html.klil-login-split #welcome-screen > h1{display:none!important}' +
    'html.klil-login-split #klilLoginWelcome{display:block;width:100%;text-align:right;margin:0 0 18px}' +
    'html.klil-login-split #welcome-screen .cust-auth-card{width:100%!important;max-width:none!important;box-shadow:none!important;border:none!important;padding:0!important;background:transparent!important}' +
    'html.klil-login-split #klilLoginArt{display:block;position:fixed;top:0;bottom:0;left:0;right:' + PANEL_W + 'px;z-index:1999;' +
    'background-color:#f0f2f5;overflow:hidden}' +
    'html.klil-login-split #klilLoginArt::before{content:"";position:absolute;inset:0;background-image:url("data:image/svg+xml,%3Csvg width=\'120\' height=\'120\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Crect x=\'15\' y=\'15\' width=\'30\' height=\'30\' fill=\'none\' stroke=\'%23002060\' stroke-width=\'2\'/%3E%3Crect x=\'60\' y=\'25\' width=\'45\' height=\'20\' fill=\'none\' stroke=\'%23002060\' stroke-width=\'2\'/%3E%3Crect x=\'25\' y=\'65\' width=\'70\' height=\'40\' fill=\'none\' stroke=\'%23002060\' stroke-width=\'2\'/%3E%3C/svg%3E");background-repeat:repeat;opacity:.12;pointer-events:none}' +
    '}' +
    '#klilLoginWelcome .kl-hi{font-size:.95rem;color:#475569}' +
    '#klilLoginWelcome .kl-name{font-size:1.9rem;font-weight:800;color:' + NAVY + ';line-height:1.15}' +
    '#klilLoginWelcome .kl-sub{font-size:.88rem;color:#64748b;margin-top:4px}' +
    '#klilLoginWelcome .kl-bar{width:100%;height:4px;border-radius:2px;background:' + GOLD + ';margin-top:10px}' +
        '#klilLoginArt .kl-photo{position:absolute;border-radius:28px;background-size:cover;background-position:center;box-shadow:0 18px 40px rgba(0,0,0,.35)}' +
    '#klilLoginArt .kl-tiles{position:absolute;inset:0;direction:ltr}' +
    '#klilLoginArt .kl-tile{position:absolute;overflow:hidden;border-radius:24px;box-shadow:0 10px 28px rgba(0,32,96,.18);border:1px solid rgba(0,32,96,.08)}' +
    '#klilLoginArt .kl-tile img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}' +
    '#klilLoginArt .kl-brand{position:absolute;left:6%;top:7%;text-align:right;color:#002060;direction:rtl}' +
    '#klilLoginArt .kl-brand b{display:block;font-size:3.4rem;font-weight:800;letter-spacing:.5px;line-height:1}' +
    '#klilLoginArt .kl-brand span{display:block;font-size:1.05rem;color:' + GOLD + ';margin-top:10px;letter-spacing:1px}' +
    /* short screens (laptops): fit the sign-in panel without scrolling; tall screens unchanged */
    '@media (min-width:900px) and (max-height:860px){html.klil-login-split #welcome-screen.welcome-screen{padding:3vh 34px 2vh!important}html.klil-login-split #welcome-screen .klil-golan-brand-row{zoom:.8}html.klil-login-split #welcome-screen #klilLoginWelcome{margin-top:5vh}html.klil-login-split #welcome-screen #custAuthCard{zoom:.92}html.klil-login-split #welcome-screen #klilBuildVersionBadge{padding-top:10px}}' +
    '@media (min-width:900px) and (max-height:720px){html.klil-login-split #welcome-screen .klil-golan-brand-row{zoom:.72}html.klil-login-split #welcome-screen #klilLoginWelcome{margin-top:4vh}html.klil-login-split #welcome-screen #custAuthCard{zoom:.9}html.klil-login-split #welcome-screen #klilBuildVersionBadge{padding-top:6px}}';

  // איור מצויר (SVG, חד בכל גודל): פרגולה מעץ עם תאורה ומאוורר, ואנשים מחייכים מתחתיה.
  /* drawn tiles kept for later: */
  // var art = "<div class=\"kl-tiles\"><div class=\"kl-tile\" style=\"left:8%;top:31%;width:43%;height:61%;\"><img src=\"klil-login-art.svg?v=20261216_5\" alt=\"\" style=\"object-position:center 60%\"></div><div class=\"kl-tile\" style=\"left:60%;top:9%;width:27%;height:43%;\"><img src=\"klil-login-gate.svg?v=20261216_5\" alt=\"\" style=\"object-position:center 75%\"></div><div class=\"kl-tile\" style=\"left:39%;top:12%;width:9%;aspect-ratio:1;background:linear-gradient(135deg,#0b2f7a,#002060)\"><svg viewBox=\"0 0 200 200\" preserveAspectRatio=\"xMidYMid meet\" style=\"position:absolute;inset:0;width:100%;height:100%\"><rect x=\"40\" y=\"55\" width=\"120\" height=\"90\" rx=\"6\" fill=\"none\" stroke=\"#c9a227\" stroke-width=\"7\"/><line x1=\"80\" y1=\"58\" x2=\"80\" y2=\"142\" stroke=\"#c9a227\" stroke-width=\"5\"/><line x1=\"120\" y1=\"58\" x2=\"120\" y2=\"142\" stroke=\"#c9a227\" stroke-width=\"5\"/><line x1=\"43\" y1=\"100\" x2=\"157\" y2=\"100\" stroke=\"#c9a227\" stroke-width=\"4\" opacity=\".7\"/><rect x=\"30\" y=\"140\" width=\"20\" height=\"10\" fill=\"#c9a227\"/><rect x=\"150\" y=\"140\" width=\"20\" height=\"10\" fill=\"#c9a227\"/></svg></div><div class=\"kl-tile\" style=\"left:76%;top:73%;width:12%;aspect-ratio:1;background:linear-gradient(135deg,#d9b84a,#b8921c)\"></div></div>";
  var art = "<div class=\"kl-tiles\"><div class=\"kl-tile\" style=\"left:6%;top:30%;width:44%;height:40%;\"><img src=\"https://images.pexels.com/photos/19825178/pexels-photo-19825178.jpeg?auto=compress&cs=tinysrgb&w=1200\" alt=\"\" decoding=\"async\" style=\"object-position:center\"></div><div class=\"kl-tile\" style=\"left:56%;top:8%;width:36%;height:34%;\"><img src=\"https://images.pexels.com/photos/15508177/pexels-photo-15508177.jpeg?auto=compress&cs=tinysrgb&w=1200\" alt=\"\" decoding=\"async\" style=\"object-position:center\"></div><div class=\"kl-tile\" style=\"left:62%;top:50%;width:24%;height:40%;\"><img src=\"https://images.pexels.com/photos/10797598/pexels-photo-10797598.jpeg?auto=compress&cs=tinysrgb&w=1200\" alt=\"\" decoding=\"async\" style=\"object-position:center\"></div><div class=\"kl-tile\" style=\"left:20%;top:75%;width:30%;height:20%;\"><img src=\"https://images.pexels.com/photos/36878025/pexels-photo-36878025.jpeg?auto=compress&cs=tinysrgb&w=1200\" alt=\"\" decoding=\"async\" style=\"object-position:center\"></div></div>";

  function photoTiles() {
    var spots = [
      'left:6%;top:12%;width:38%;height:40%',
      'left:48%;top:12%;width:42%;height:52%',
      'left:6%;top:56%;width:38%;height:30%'
    ];
    return PHOTOS.slice(0, 3).map(function (src, i) {
      return '<div class="kl-photo" style="' + spots[i] + ';background-image:url(\'' + String(src).replace(/'/g, '') + '\')"></div>';
    }).join('');
  }

  function build() {
    if (!document.getElementById('klilLoginLookCss')) {
      var st = document.createElement('style');
      st.id = 'klilLoginLookCss';
      st.textContent = css;
      document.head.appendChild(st);
    }
    var w = document.getElementById('welcome-screen');
    if (!w) return;
    if (!document.getElementById('klilLoginArt')) {
      var a = document.createElement('div');
      a.id = 'klilLoginArt';
      a.innerHTML = (PHOTOS.length ? photoTiles() : art) +
        '<div class="kl-brand"><b>' + (window.klilScoreLogo ? window.klilScoreLogo(78) : 'SCORE') + '</b><span>פרגולות · גדרות · מעקות</span></div>';
      document.body.appendChild(a);
    }
    var lg = document.querySelector('#welcome-screen .klil-golan-brand-row img');
    if (lg && !lg.dataset.klClear) { lg.dataset.klClear = '1'; lg.src = 'klil-logo-full.png'; }
    if (!document.getElementById('klilLoginWelcome')) {
      var h = document.createElement('div');
      h.id = 'klilLoginWelcome';
      h.innerHTML = '<div class="kl-hi">ברוכים הבאים ל</div><div class="kl-name">' + (window.klilScoreLogo ? window.klilScoreLogo(54) : 'SCORE') + '</div>' +
        '<div class="kl-sub">מערכת ההזמנות של קליל גולן</div><div class="kl-bar"></div>';
      var brand = w.querySelector('.klil-golan-brand-row');
      if (brand && brand.nextSibling) w.insertBefore(h, brand.nextSibling); else w.insertBefore(h, w.firstChild);
    }
  }

  function shown(el) { return !!el && getComputedStyle(el).display !== 'none'; }

  function update() {
    build();
    var w = document.getElementById('welcome-screen');
    var on = shown(w) && shown(document.getElementById('custLoginBox')) &&
      !shown(document.getElementById('custLoggedBox')) && !document.body.classList.contains('admin-mode');
    document.documentElement.classList.toggle('klil-login-split', on);
  }

  var queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; update(); });
  }

  function start() {
    update();
    new MutationObserver(schedule).observe(document.body, { attributes: true, attributeFilter: ['style', 'class'], subtree: true, childList: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.KlilLoginLook = { refresh: update };
})();
