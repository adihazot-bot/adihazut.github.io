// TEST PAGE ONLY. Full path: manager puts a name on a group, the rep signs in, records visits, the manager sees them. Log on the page: #tvlog
(function () {
  var L = [], ok = 0, bad = 0, REP = /visits/.test(location.pathname), errs = [];
  addEventListener('error', function (e) { errs.push(e.message); }); addEventListener('unhandledrejection', function (e) { errs.push('p:' + (e.reason && e.reason.message)); });
  function t(n, c, x) { c ? ok++ : bad++; L.push((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' | ' + (x || ''))); }
  function w(ms) { return new Promise(function (r) { setTimeout(r, ms || 250); }); }
  function $(s, r) { return (r || document).querySelector(s); } function txt(r) { return (r || document.body).innerText; }
  function btn(r, s) { return Array.prototype.filter.call((r || document).querySelectorAll('button'), function (b) { return b.textContent.trim().indexOf(s) === 0 && b.offsetParent; })[0]; }
  function set(el, v) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
  function fits(n) { var o = document.documentElement; t(n + ': no sideways scroll at ' + innerWidth, o.scrollWidth <= innerWidth + 1, o.scrollWidth); Array.prototype.forEach.call(document.querySelectorAll('.kvs-ov'), function (v) { t(n + ': window ' + v.id + ' fits', v.scrollWidth <= v.clientWidth + 1, v.scrollWidth + '/' + v.clientWidth); }); }
  function done() { t('no script errors', !errs.length, errs.join(' ; ')); L.push('SUMMARY ' + ok + ' ok, ' + bad + ' fail DONE'); var d = document.createElement('pre'); d.id = 'tvlog'; d.style.cssText = 'position:fixed;inset:0;z-index:999999;background:#fff;overflow:auto;margin:0;padding:8px;font-size:12px;direction:ltr;text-align:left'; d.textContent = L.join('\n'); document.body.appendChild(d); }
  var TD = KlilVisitsToday();
  function KlilVisitsToday() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date()); }
  async function rep() {
    localStorage.clear(); await w(400);
    t('login screen', !!$('#u')); fits('login');
    set($('#u'), '050-1112222'); set($('#p'), 'wrong'); btn(null, 'כניסה').click(); await w(); t('wrong password message', /לא נכונים/.test(txt()));
    set($('#p'), 'test-1234'); btn(null, 'כניסה').click(); await w(500);
    t('home by name', /שלום אבי לדוגמה/.test(txt())); t('due now: 2', /לחזור עכשיו \(2\)/.test(txt()), txt().slice(0, 300)); t('coming week: 1', /בשבוע הקרוב \(1\)/.test(txt()));
    var own = __tv.db.cust.filter(function (c) { return c.groupId === 1; }); t('only own customers counted', txt().indexOf('כל הלקוחות שלך (' + own.length + ')') >= 0);
    t('40 rows first, then more', $('#ls').querySelectorAll('.cu').length === Math.min(40, own.length)); fits('home');
    set($('#q'), '1000008'); await w(50); t('search by phone', $('#ls').querySelectorAll('.cu').length === 1); set($('#q'), 'לקוח שני'); await w(50); t('other customers not found', $('#ls').querySelectorAll('.cu').length === 0); set($('#q'), '');
    $('[data-c="3"]').click(); await w(); t('customer opens with his visits', /סיור היכרות/.test(txt()) && /איש קשר 3/.test(txt())); t('phone is a link', !!$('a[href^="tel:"]')); t('no prices', !/₪|מחירון/.test(txt())); fits('customer');
    btn(null, 'ביקור חדש').click(); await w(); var s = btn(null, 'שמירה'); t('save locked when empty', s.disabled); fits('form');
    set($('[data-k=summary]'), 'סוכם על דוגמה'); t('save opens after typing', !s.disabled); btn(null, 'שבועיים').click(); var nd = $('[data-k=nextDate]').value, dw = new Date(nd).getUTCDay(); t('two weeks ahead, not Fri/Sat', nd > TD && dw !== 5 && dw !== 6, nd);
    __tv.off = true; s.click(); await w(); t('no signal: clear message, text kept', /אין חיבור/.test(txt()) && $('[data-k=summary]').value === 'סוכם על דוגמה');
    history.back(); await w(400); t('Back from the form goes to the customer', location.hash === '#c=3'); __tv.off = false; t('unsaved visit offered', !!btn(null, 'המשך ביקור שלא נשמר'));
    btn(null, 'המשך ביקור').click(); await w(); t('typed text is back', $('[data-k=summary]').value === 'סוכם על דוגמה'); btn(null, 'שמירה').click(); await w(700);
    t('saved, back on the customer', location.hash === '#c=3' && /סוכם על דוגמה/.test(txt()), location.hash); t('draft gone', !!btn(null, 'ביקור חדש'));
    btn($('#vs'), 'עריכה').click(); await w(); set($('[data-k=summary]'), 'סוכם על שתי דוגמאות'); btn(null, 'שמירה').click(); await w(700); t('edit saved and marked', /שתי דוגמאות/.test(txt()) && /נערך/.test(txt()));
    history.back(); await w(400); t('Back to the list', /שלום אבי/.test(txt()) && /לחזור עכשיו \(1\)/.test(txt()), txt().slice(0, 200)); 
    $('[data-c="11"]').click(); await w(); t('manager visit is read only', /הכול בסדר/.test(txt()) && !btn($('#vs'), 'עריכה')); history.back(); await w(400);
    btn(null, 'איך עובדים').click(); await w(); t('guide opens', /בתחילת היום/.test(txt())); fits('guide'); btn(null, 'חזרה').click(); await w(400);
    btn(null, 'יציאה').click(); await w(400); t('sign out', !!$('#u') && !localStorage.getItem('klil_rep_token_v1')); done();
  }
  async function mgr() {
    for (var i = 0; i < 40 && !(window.KlilAdminNav && $('#klilAdminNav .kn-item')); i++) await w(300);
    var many = __tv.db.cust.length > 600;
    KlilAdminNav.go('visits'); await w(900); var o = $('#klilVisits'); t('menu opens the visits window', !!o && /ביקורי סוכנים/.test(txt(o))); t('4 visits', o.querySelectorAll('tr[data-c]').length === 4); fits('visits');
    set($('[data-f=due]', o), '1'); t('due filter: 2', o.querySelectorAll('tr[data-c]').length === 2); set($('[data-f=due]', o), ''); set($('[data-f=q]', o), 'קטלוג'); t('search in text: 1', o.querySelectorAll('tr[data-c]').length === 1); set($('[data-f=q]', o), '');
    btn(o, 'סוכנים וקבוצות').click(); await w(500); var g = $('#klilRepGroups'); t('groups, no rep yet', /עוד אין סוכן/.test(txt(g)) && /בלי קבוצה/.test(txt(g))); fits('groups'); btn(g, 'ההסבר לסוכן חדש').click(); await w(); t('manager reads the guide', /בתחילת היום/.test(txt(g))); fits('mguide'); btn(g, 'חזרה לרשימה').click(); await w(); t('guide back to groups', /בלי קבוצה/.test(txt(g)));
    btn(g, 'עריכה').click(); await w(); t('save locked with no change', btn(g, 'שמירה').disabled); set($('[data-k=repName]', g), 'דנה לדוגמה'); btn(g, 'שמירה').click(); await w(); t('phone is asked for', /צריך טלפון/.test(txt(g)));
    set($('[data-k=repPhone]', g), '052-7654321'); btn(g, 'שמירה').click(); await w(700); btn(g, 'יצירת סיסמה').click(); await w(400); t('password shown once', /0527654321/.test(txt(g)) && /סיסמה: demo/.test(txt(g)), txt(g)); fits('rep');
    btn(g, 'חזרה לרשימה').click(); await w(500); t('name is on the group', /דנה לדוגמה/.test(txt(g))); btn(g, 'קבוצה חדשה').click(); await w(); set($('[data-k=name]', g), "יורם א'"); btn(g, 'שמירה').click(); await w(400); t('same name refused', /כבר יש קבוצה/.test(txt(g)));
    set($('[data-k=name]', g), "יורם ה'"); btn(g, 'שמירה').click(); await w(700); t('new group in the list', /יורם ה'/.test(txt(g))); btn(g, 'סגור').click(); await w(500); t('closing keeps the window under it', !$('#klilRepGroups') && !!$('#klilVisits'));
    history.back(); await w(700); t('Back closes the visits window only', !$('#klilVisits') && $('#profileManagerOverlay').style.display !== 'none');
    var cb = btn($('#adminCustomersListContainer'), 'ביקורי סוכנים'); t('button on the customer card', !!cb); cb.click(); await w(700); var c = $('#klilVisitCust'); t('customer window', !!c && /ביקורים אצל/.test(txt(c)), c && txt(c)); fits('customer');
    var sel = $('[data-grp]', c); t('group save locked', btn(c, 'שמירת הקבוצה').disabled); set(sel, '2'); btn(c, 'שמירת הקבוצה').click(); await w(400); t('group changed', __tv.db.cust[0].groupId === 2 || __tv.db.cust[1].groupId === 2);
    btn(c, 'ביקור חדש').click(); await w(); set($('[data-k=summary]', c), 'ביקור של המנהל'); btn(c, 'שמירה').click(); await w(700); t('manager visit saved', /ביקור של המנהל/.test(txt(c)));
    btn(c, 'מחיקה').click(); await w(300); var k = $('#klilDelConfirm'); t('second confirm names the visit', !!k && /ביקור מ-/.test(txt(k)), k && txt(k)); var kz = k && document.elementFromPoint(innerWidth / 2, innerHeight / 2); t('confirm is on top', !!kz && !!kz.closest('#klilDelConfirm')); if (k) $('.kd-yes', k).click(); await w(700); t('visit deleted', !/ביקור של המנהל/.test(txt(c)));
    btn(c, 'ביקור חדש').click(); await w(); set($('[data-k=summary]', c), 'xx'); window.__confirmAnswer = false; btn(c, 'סגור').click(); await w(300); t('unsaved: asks before closing', !!$('#klilVisitCust')); window.__confirmAnswer = true; btn(c, 'סגור').click(); await w(500); t('closed after yes', !$('#klilVisitCust'));
    if (many) { var a = performance.now(); KlilVisits.openAll(); await w(0); while (!$('#klilVisits [data-list]')) await w(10); t('window opens fast with 703 customers', performance.now() - a < 700, Math.round(performance.now() - a)); KlilVisits.shut('klilVisits'); }
    done();
  }
  var V = (location.hash.match(/show=(\w+)/) || [])[1];
  addEventListener('load', function () { if (/run=visits/.test(location.hash)) (REP ? rep() : mgr()).catch(function (e) { t('stopped: ' + e.message, false); done(); }); });
})();
