/* klil-cust-story.js — כרטיס לקוח: תקציר למעלה וציר זמן אחד (יורם 30.12.2026: "ציר הזמן שמספר את הסיפור של כל מה שקורה עם הלקוח").
   שורה אחת לכל דבר: הזמנה, הצעת מחיר, ביקור, הודעות של יום אחד, שינוי במחירון, שינוי במצב הלקוח. החדש למעלה, ולחיצה פותחת את הפרטים.
   הזמנה והצעה הן שורה אחת עם כל המהלך בפנים (צבע, משלוח, הזמנות רכש), והשורה עומדת לפי הדבר האחרון שקרה בה.
   קריאה בלבד מפונקציות שכבר קיימות בשרת. הכתיבה היחידה: ביקור וקבוצת סוכן, באותו טופס ובאותן פונקציות כמו קודם (klil-visits.js). */
(function (window, document) {
    'use strict';
    if (window.KlilCustStory) return;
    var ID = 'klilCustStory', PAGE = 40;
    var V = function () { return window.KlilVisits; };
    function esc(s) { return V().ui.esc(s); }
    function rpc(n, a) { return V().ui.rpc(n, a); }
    function arr(x) { return Array.isArray(x) ? x : []; }
    function num(x) { return Number(x) || 0; }
    function low(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
    function n2(x) { return num(x).toLocaleString('he-IL', { maximumFractionDigits: 2 }); }
    function money(x) { return num(x).toLocaleString('he-IL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₪'; }
    function bars(n) { n = num(n); return n === 1 ? 'מוט אחד' : n2(n) + ' מוטות'; }
    function clean(s) { s = String(s == null ? '' : s); try { return window.KlilNoEmoji ? window.KlilNoEmoji.strip(s).trim() : s.trim(); } catch (e) { return s.trim(); } }
    // ---------- תאריכים: תמיד לפי ישראל ----------
    function ms(x) {
        if (x == null || x === '') return 0;
        if (typeof x === 'number') return x;
        if (/^\d{4}-\d\d-\d\d/.test(x)) { var t = Date.parse(x.length === 10 ? x + 'T12:00:00Z' : x); return isNaN(t) ? 0 : t; }
        var m = String(x).match(/^(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})(?:\D+(\d{1,2}):(\d\d))?/); // תאריך ישן שנשמר בכתב
        return m ? new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 12), +(m[5] || 0)).getTime() : 0;
    }
    function iso(t) { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)); } catch (e) { return new Date(t).toISOString().slice(0, 10); } }
    function day(t) { return t ? V().ui.fmt(iso(t)) : ''; }
    function hour(t) { try { return new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' }).format(new Date(t)); } catch (e) { return ''; } }

    // אותו חץ כחול כמו בשדות הרשימה בכל אסקור (klilListArrowCss ב-index.html)
    var ARROW = "data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 12 12%27%3E%3Cpath d=%27M2 4l4 4 4-4%27 fill=%27none%27 stroke=%27%23002060%27 stroke-width=%272%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27/%3E%3C/svg%3E";

    // ---------- מה ששמור כבר בדפדפן ----------
    function custs() { try { return arr(customersList); } catch (e) { return []; } }
    function local(c) {
        var u = low(c.username), b = String(c.businessName || '');
        function mine(user, biz) { return (u && low(user) === u) || (b && String(biz || '') === b); }
        // אותו כלל כמו בצ'אט עצמו: לפי שם משתמש, שם העסק או טלפון
        var dg = function (x) { return String(x || '').replace(/\D/g, ''); }, bl = low(b), ph = dg(c.phone);
        function talk(m) { var a = low(m.threadUsername), z = low(m.businessName), d; if ((u && (a === u || z === u)) || (bl && (a === bl || z === bl))) return true; d = dg(m.threadUsername); return ph.length >= 7 && d === ph; }
        var o = [], ch = [], pr = [];
        try { if (typeof loadOrdersRepositoryData === 'function') loadOrdersRepositoryData(); o = arr(ordersRepository).filter(function (x) { return mine(x.customerUsername, x.businessName); }); } catch (e) {}
        try { if (typeof loadChatMessagesData === 'function') loadChatMessagesData(false); ch = arr(chatMessagesList).filter(function (m) { return !m.deleted && talk(m); }); } catch (e) {}
        try { var k = klilPriceRowKey(c); pr = k ? arr(priceControlHistoryMap[k]) : []; } catch (e) {}
        return { mine: mine, talk: talk, orders: o, chat: ch, prices: pr };
    }
    function stage(o) { var h = arr(o.statusHistory), z = h[h.length - 1]; if (z && z.s === 'בוטל') return 'בוטל'; try { return getStageMeta(o.status).id; } catch (e) { return o.status || ''; } }

    // ---------- בניית השורות ----------
    var KINDS = { order: 'הזמנה', quote: 'הצעת מחיר', visit: 'ביקור', chat: 'הודעות', price: 'מחירון', cust: 'לקוח' };
    var FILTERS = [['all', 'הכול'], ['open', 'פתוח עכשיו'], ['order', 'הזמנות'], ['quote', 'הצעות מחיר'], ['visit', 'ביקורים'], ['chat', 'הודעות'], ['price', 'מחירון'], ['cust', 'מצב הלקוח']];
    function step(at, text, note) { return { at: ms(at), text: text, note: note || '' }; }
    // אותו מצב פעמיים ברצף (הצעה שנשלחה שוב לצ'אט) נשאר פעם אחת
    function tidy(list) {
        var out = [];
        list.sort(function (a, b) { return a.at - b.at; }).forEach(function (s) {
            var p = out[out.length - 1];
            if (p && p.text === s.text && p.note === s.note) { p.at = s.at; return; }
            out.push(s);
        });
        return out;
    }
    function quoteSteps(q) {
        return arr(q.status_history).map(function (h) {
            var w = h.s === 'נשלח לצ\'אט' ? 'נשלחה לצ\'אט של הלקוח' : h.s;
            return step(h.at, 'הצעת מחיר ' + q.quote_number + ': ' + w, h.s === 'נדחתה' || h.s === 'בקשת תיקון' ? clean(h.note) : '');
        });
    }
    function quoteOpen(q, today) {
        var until = String(q.valid_until || '').slice(0, 10), end = q.order_number || ['אושרה', 'נדחתה', 'סגורה', 'בוטלה'].indexOf(q.status) >= 0;
        var exp = !end && (q.status === 'פתוחה' || q.status === 'נשלחה') && until && until < today;
        return { open: !end && !exp, word: exp ? 'לא בתוקף' : q.status, until: until };
    }
    function near(a, b) { return Math.abs(a - b) < 10 * 60000; }
    // המהלך של הזמנה אחת: סטטוסים, צבע, משלוח, הזמנות רכש וההצעה שממנה נפתחה. מכאן גם השורה בציר וגם "מהלך ההזמנה" בחלון ההזמנה
    var SEP = ',\u200f '; // בלי הסימן, "GS-9007, 47" מתהפך והמספר נצמד למילה הלא נכונה
    function orderSteps(o, x) {
        var extra = [], hist = arr(o.statusHistory), steps;
        x.paint.forEach(function (p) {
            extra.push(step(p.sent_at || p.created_at, 'נשלח לצבע', [p.shop_name, p.dispatch_number, bars(p.total_units), n2(p.total_weight) + ' ק"ג'].filter(Boolean).join(SEP)));
            arr(p.status_history).forEach(function (h) { if (h.s === 'התקבל') extra.push(step(h.at, 'חזר מהצבע', [p.shop_name, h.units ? bars(h.units) : '', num(p.received_weight) ? n2(p.received_weight) + ' ק"ג' : ''].filter(Boolean).join(SEP))); });
        });
        x.ship.forEach(function (p) { extra.push(step(p.shipped_at || p.created_at, 'יצא ללקוח', [p.shipment_number, bars(p.total_units), n2(p.total_weight) + ' ק"ג'].filter(Boolean).join(SEP))); });
        arr(x.pos).forEach(function (p) {
            var h = arr(p.status_history), z = h[h.length - 1];
            extra.push(step(z && z.at || p.created_at, 'הזמנת רכש ' + p.po_number + ': ' + p.status, [p.supplier_name, p.expected_date && !p.received_at ? 'צפוי ב-' + V().ui.fmt(p.expected_date) : ''].filter(Boolean).join(SEP)));
        });
        steps = hist.map(function (h, i) { return step(h.at, i === 0 && h.s === 'לא טופל' ? 'ההזמנה נפתחה' : h.s); });
        if (!steps.length && ms(o.createdAt)) steps.push(step(o.createdAt, 'ההזמנה נפתחה'));
        // "נשלח לצבע" של הסטטוס ותעודת הצבע הם אותו דבר: נשארת השורה עם הפרטים
        steps = steps.filter(function (s) { return !(s.text === 'נשלח לצבע' && extra.some(function (e) { return e.text === 'נשלח לצבע' && near(e.at, s.at); })); }).concat(extra);
        steps = tidy((x.quote ? quoteSteps(x.quote) : []).concat(steps)); // באותה דקה: קודם ההצעה אושרה, ואז ההזמנה נפתחה
        return steps;
    }
    function build(S) {
        var L = S.local, out = [], byOrder = {};
        L.orders.forEach(function (o) { byOrder[o.orderNumber] = { quote: null, paint: [], ship: [] }; });
        arr(S.quotes).forEach(function (q) { if (q.order_number && byOrder[q.order_number]) byOrder[q.order_number].quote = q; });
        arr(S.paint).forEach(function (p) { if (byOrder[p.order_number]) byOrder[p.order_number].paint.push(p); });
        arr(S.ship).forEach(function (p) { if (byOrder[p.order_number]) byOrder[p.order_number].ship.push(p); });
        L.orders.forEach(function (o) {
            var x = byOrder[o.orderNumber], st = stage(o), steps = orderSteps(o, x);
            var shop = st === 'נשלח לצבע' && x.paint.length ? x.paint[0].shop_name : '', total = num(o.totalWithVat);
            out.push({ kind: 'order', id: 'o' + o.orderNumber, at: steps.length ? steps[steps.length - 1].at : ms(o.createdAt), title: 'הזמנה ' + o.orderNumber, state: st + (shop ? ', ' + shop : ''),
                sub: [bars(o.totalUnits), n2(o.totalWeight) + ' ק"ג', total ? money(total) : ''].filter(Boolean).join(', '),
                open: st !== 'סופק' && st !== 'בוטל', cancel: st === 'בוטל', born: ms(o.createdAt), o: o, steps: steps });
        });
        arr(S.quotes).forEach(function (q) {
            if (q.order_number && byOrder[q.order_number]) return; // נכנסה לשורה של ההזמנה
            var w = quoteOpen(q, S.today), steps = tidy(quoteSteps(q));
            out.push({ kind: 'quote', id: 'q' + q.quote_number, at: steps.length ? steps[steps.length - 1].at : ms(q.created_at), title: 'הצעת מחיר ' + q.quote_number, state: w.word,
                sub: [bars(q.total_units), n2(q.total_weight) + ' ק"ג', num(q.total_with_vat) ? money(q.total_with_vat) : ''].filter(Boolean).join(', '),
                open: w.open, q: q, until: w.until, steps: steps });
        });
        arr(S.visits).forEach(function (v, i) {
            out.push({ kind: 'visit', id: 'v' + v.id, at: ms(v.date), title: 'ביקור' + (v.metWith ? ' אצל ' + v.metWith : ''), state: '', sub: v.summary, open: false, v: v, last: i === 0 });
            // מה שעוד לפנינו: חזרה ללקוח שנקבעה בביקור האחרון. נקודה מקווקוות, מעל "היום"
            if (i === 0 && v.nextDate) out.push({ kind: 'visit', id: 'n' + v.id, at: ms(v.nextDate), ahead: true, title: 'לחזור ללקוח', state: V().ui.dueText(v.nextDate, S.today), sub: v.nextStep || '', open: true, v: v });
        });
        // צ'אט: בלי ההודעות שאסקור שולח לבד על הזמנה או הצעה, כי הן כבר בשורה שלהן
        var days = {};
        L.chat.forEach(function (m) {
            var t = clean(m.textContent), id = num(m.id), at = id > 1700000000000 ? id : ms(m.timestamp);
            if (!at || /^(הזמנה|הצעת מחיר|עודכן מחיר בהזמנה|אישרתי את הצעת מחיר|דחיתי את הצעת מחיר|בקשת תיקון להצעת מחיר)\s*#?(KG|QT)?-?\d*/.test(t) && /(KG|QT)-\d+/.test(t)) return;
            var d = iso(at); (days[d] = days[d] || []).push({ at: at, me: m.senderRole === 'admin', by: clean(m.senderName), text: t || 'תמונה או קובץ' });
        });
        Object.keys(days).forEach(function (d) {
            var g = days[d].sort(function (a, b) { return a.at - b.at; }), z = g[g.length - 1];
            out.push({ kind: 'chat', id: 'c' + d, at: z.at, title: g.length === 1 ? 'הודעה בצ\'אט' : g.length + ' הודעות בצ\'אט', state: '', sub: (z.me ? 'אנחנו: ' : 'הלקוח: ') + z.text, msgs: g });
        });
        var pd = {};
        L.prices.forEach(function (p) { var at = ms(p.changedAtIso) || ms(p.changedAt); if (!at) return; var d = iso(at); (pd[d] = pd[d] || []).push({ at: at, p: p }); });
        Object.keys(pd).forEach(function (d) {
            var g = pd[d].sort(function (a, b) { return b.at - a.at; });
            out.push({ kind: 'price', id: 'p' + d, at: g[0].at, title: 'המחירון עודכן', state: '', sub: g.map(function (x) { return priceText(x.p); }).join(', '), list: g });
        });
        arr(S.c.activeLog).forEach(function (h, i) { if (ms(h.at)) out.push({ kind: 'cust', id: 'a' + i, at: ms(h.at), title: h.s === 'פעיל' ? 'הלקוח חזר להיות פעיל' : 'הלקוח סומן לא פעיל', state: '', sub: h.reason || '', by: h.by }); });
        arr(S.c.freezeLog).forEach(function (h, i) { if (ms(h.at)) out.push({ kind: 'cust', id: 'f' + i, at: ms(h.at), title: /בוטלה/.test(h.s || '') ? 'ההקפאה בוטלה' : 'הלקוח הוקפא', state: '', sub: h.reason || '', by: h.by }); });
        // אותו יום: ביקור נרשם בלי שעה, ולכן השעה שלו לא מעידה על הסדר
        return out.sort(function (a, b) { return (b.ahead ? 1 : 0) - (a.ahead ? 1 : 0) || b.at - a.at; });
    }
    function priceText(p) { return (p.label || p.code || '') + ' ' + (p.newPrice == null ? 'בלי מחיר' : n2(p.newPrice)) + (p.oldPrice == null ? '' : ' במקום ' + n2(p.oldPrice)); }

    // ---------- תקציר ----------
    function tile(t, a, b) { return '<div class="kcs-tile"><span>' + t + '</span><b>' + a + '</b><small title="' + String(b || '').replace(/<[^>]*>/g, '').replace(/"/g, '&quot;') + '">' + (b || '') + '</small></div>'; }
    function summary(S, all) {
        var ord = all.filter(function (x) { return x.kind === 'order' && !x.cancel; }), byBorn = ord.slice().sort(function (a, b) { return b.born - a.born; }), last = byBorn[0];
        var op = ord.filter(function (x) { return x.open; }), qo = all.filter(function (x) { return x.kind === 'quote' && x.open; }), v = arr(S.visits)[0];
        function sum(l, f) { return l.reduce(function (n, x) { return n + num(f(x)); }, 0); }
        var from = Date.now() - 365 * 864e5, yr = ord.filter(function (x) { return x.born >= from; });
        var wait = '<span class="kvs-muted">טוען...</span>';
        return '<div class="kcs-sum">' +
            tile('הזמנה אחרונה', last ? day(last.born) : 'אין', last ? esc(last.o.orderNumber + ', ' + last.state) : '') +
            tile('הזמנות פתוחות', op.length ? String(op.length) : 'אין', op.length ? money(sum(op, function (x) { return x.o.totalWithVat; })) : '') +
            tile('הצעות פתוחות', S.quotes === undefined ? wait : S.quotes === null ? 'לא נטען' : qo.length ? String(qo.length) : 'אין', qo.length ? money(sum(qo, function (x) { return x.q.total_with_vat; })) : '') +
            tile('ביקור אחרון', S.visits === undefined ? wait : S.visits === null ? 'לא נטען' : v ? V().ui.fmt(v.date) : 'אין', v && v.nextDate ? esc(V().ui.dueText(v.nextDate, S.today)) : '') +
            tile('הזמנות ב-12 חודשים', yr.length ? String(yr.length) : 'אין', yr.length ? n2(Math.round(sum(yr, function (x) { return x.o.totalWeight; }))) + ' ק"ג' : '') + '</div>';
    }
    function details(S) {
        var c = S.c, r = [], div = arr(c.divisions).map(function (d) { return d === 'pergola' ? 'פרגולות, גדרות ושערים' : d === 'windows' ? 'סיסטמות' : ''; }).filter(Boolean).join(', ');
        function row(l, h) { if (h) r.push('<div><dt>' + l + '</dt><dd>' + h + '</dd></div>'); }
        row('איש קשר', c.contactName && low(c.contactName) !== low(c.businessName) ? esc(c.contactName) : '');
        row('טלפון', c.phone ? '<a href="tel:' + esc(String(c.phone).replace(/[^\d+]/g, '')) + '" dir="ltr">' + esc(c.phone) + '</a>' : '');
        row('מייל', c.email ? '<a href="mailto:' + esc(c.email) + '" dir="ltr">' + esc(c.email) + '</a>' : '');
        row('כתובת', esc(c.deliveryLocation));
        row('תחום', esc(div));
        row('הערות', c.notes ? '<span class="kcs-pre">' + esc(c.notes) + '</span>' : '');
        var g = '';
        if (S.groups) {
            var cur = S.groups.filter(function (x) { return String(x.id) === String(S.groupId); })[0], lab = V().ui.gLabel;
            g = S.master ? '<select data-grp aria-label="קבוצת סוכן"><option value="">בלי קבוצה</option>' + S.groups.map(function (x) { return '<option value="' + x.id + '"' + (x === cur ? ' selected' : '') + '>' + esc(lab(x)) + '</option>'; }).join('') + '</select>' +
                '<button type="button" class="kvs-main" data-a="grp" disabled>שמירת הקבוצה</button>' : esc(lab(cur)) || 'בלי קבוצה';
        }
        else if (!S.done) g = '<select disabled aria-label="קבוצת סוכן"><option>טוען...</option></select><button type="button" class="kvs-main" disabled>שמירת הקבוצה</button>'; // המקום נשמר עד שהקבוצות מגיעות
        row('קבוצת סוכן', g);
        return '<dl class="kcs-det">' + (r.join('') || '<p class="kvs-muted">אין פרטים בכרטיס.</p>') + '</dl>';
    }

    // ---------- פרטי שורה פתוחה ----------
    function lines(items) {
        items = arr(items); if (!items.length) return '';
        return '<h5>פרופילים</h5><div class="kcs-lines">' + items.map(function (it) {
            return '<div><b dir="ltr">' + esc(it.cat) + '</b><span>' + esc(clean(it.desc)) + '</span><span>' + n2(it.qty) + ' × ' + n2(it.length || 6) + ' מטר</span><span>' + esc(it.color) + '</span></div>';
        }).join('') + '</div>';
    }
    function course(steps) {
        return steps.length ? '<h5>מהלך</h5><ol class="kcs-steps">' + steps.map(function (s) { return '<li><time>' + day(s.at) + ' ' + hour(s.at) + '</time><span>' + esc(s.text) + (s.note ? '<small>' + esc(s.note) + '</small>' : '') + '</span></li>'; }).join('') + '</ol>' : '';
    }
    function body(S, x) {
        if (x.kind === 'quote') return (x.until && x.open ? '<p>בתוקף עד ' + V().ui.fmt(x.until) + '</p>' : '') + course(x.steps) + lines(x.q.items) + (x.q.notes ? '<h5>הערות</h5><p class="kcs-pre">' + esc(clean(x.q.notes)) + '</p>' : '') +
            '<div class="kvs-row"><button type="button" data-a="quote" data-n="' + esc(x.q.quote_number) + '">פתיחת ההצעה</button></div>';
        if (x.ahead) return (x.sub ? '<p>הצעד הבא: ' + esc(x.sub) + '</p>' : '') + '<p>נקבע בביקור מ-' + V().ui.fmt(x.v.date) + (x.v.by ? ', ' + esc(x.v.by) : '') + '</p>';
        if (x.kind === 'visit') return V().ui.visitHtml(x.v, S.today, x.last, S.master);
        if (x.kind === 'chat') return '<div class="kcs-msgs">' + x.msgs.map(function (m) { return '<p><time>' + hour(m.at) + '</time><b>' + (m.me ? 'אנחנו' : 'הלקוח') + ':</b> <span class="kcs-pre">' + esc(m.text) + '</span></p>'; }).join('') + '</div><div class="kvs-row"><button type="button" data-a="chat">פתיחת הצ\'אט</button></div>';
        if (x.kind === 'price') return '<div class="kcs-msgs">' + x.list.map(function (g) { return '<p><time>' + hour(g.at) + '</time>' + esc(priceText(g.p)) + (g.p.changedBy ? '<small> ' + esc(String(g.p.changedBy).replace(/\s*\(.*$/, '')) + '</small>' : '') + '</p>'; }).join('') + '</div>';
        return '<p>' + (x.sub ? 'סיבה: ' + esc(x.sub) + '. ' : '') + (x.by ? 'נרשם על ידי ' + esc(x.by) + '.' : '') + '</p>';
    }

    // ---------- החלון ----------
    function css() {
        V().ui.css(); if (document.getElementById('klilCustStoryCss')) return;
        var s = document.createElement('style'); s.id = 'klilCustStoryCss';
        s.textContent = 'body:has(#' + ID + ') #excelModalOverlay{z-index:99995!important}' + // טופס ההזמנה נפתח מעל כרטיס הלקוח
            '.kvs-card.kcs{max-width:1240px}.kcs h4{margin:0 0 8px;color:#002060;font-size:1rem}.kcs h5{margin:12px 0 4px;font-size:.88rem;color:#475569;font-weight:400}.kcs b{font-weight:400}.kcs a{color:#1d4f91}.kcs-pre{white-space:pre-wrap;overflow-wrap:anywhere}' +
            '.kcs-sum{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:12px 0}.kcs-tile{border:1px solid #d6dee8;border-radius:8px;padding:10px 12px;display:flex;flex-direction:column;gap:2px;min-width:0}.kcs-tile span{font-size:.85rem;color:#475569}.kcs-tile b{font-size:1.1rem;color:#0f172a}.kcs-tile small{font-size:.85rem;line-height:1.4;color:#334155;min-height:1.4em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
            '.kcs-cols{display:grid;grid-template-columns:270px minmax(0,1fr);gap:18px;align-items:start}.kcs-side{border:1px solid #d6dee8;border-radius:8px;padding:12px}.kcs-side summary{color:#002060;font-size:1rem;font-weight:700;list-style:none;pointer-events:none}.kcs-side summary::-webkit-details-marker{display:none}.kcs-det{padding-top:8px}.kcs-det{margin:0;}.kcs-det>div{margin-bottom:10px}.kcs-det>div:last-child{margin-bottom:0}.kcs-det dt{font-size:.85rem;color:#475569}.kcs-det dd{margin:0;overflow-wrap:anywhere;line-height:1.45}.kcs-det select{width:100%;margin:2px 0 6px}' +
            '.kcs-flt{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px}.kcs-flt button[aria-pressed=true]{background:#2c5282;border-color:#234268;color:#fff}.kcs-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px}.kcs-head h4{margin:0}.kcs-head .kvs-row{margin:0}' +
            '.kcs-row{position:relative;padding:0 124px 8px 0}.kcs-box{border:1px solid #d6dee8;border-radius:8px;background:#fff}.kcs-row .kcs-d{position:absolute;right:0;top:12px;width:88px;text-align:right}' +
            '.kcs-row::before,.kcs-now::before{content:"";position:absolute;right:105px;top:0;bottom:0;width:2px;background:#9fb1c7}.kcs-axis>:first-child::before{top:18px}.kcs-axis>:last-child::before{bottom:auto;height:18px}.kcs-axis>:first-child:last-child::before{display:none}' +
            '.kcs-row::after{content:"";position:absolute;right:99px;top:15px;width:14px;height:14px;box-sizing:border-box;border-radius:50%;background:#2c5282;border:2px solid #2c5282}.kcs-row.ahead::after{background:#fff;border-style:dashed}.kcs-row.ahead::before{background:repeating-linear-gradient(#9fb1c7 0 5px,transparent 5px 10px)}' +
            '.kcs-now{position:relative;height:30px;color:#002060;font-size:.9rem}.kcs-now span{position:absolute;right:0;top:2px;width:88px}.kcs-now::after{content:"";position:absolute;right:97px;left:0;top:12px;border-top:1px solid #9fb1c7}' +
            '.kvs .kcs-box>button{display:grid;grid-template-columns:190px minmax(0,1fr) 200px 16px;gap:4px 12px;align-items:center;width:100%;text-align:right;border:0;background:none;padding:9px 12px;font-weight:400;border-radius:8px;min-height:44px;line-height:1.4}' +
            '.kcs-box>button b{overflow-wrap:anywhere}.kvs .kcs-box>button:focus-visible{outline:2px solid #2c5282;outline-offset:-2px}.kcs-row .kcs-s{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#334155}.kcs-row .kcs-st{color:#0f172a}.kcs-row .kcs-ar,.kcs-side summary::after{width:12px;height:12px;background:url("' + ARROW + '") center/12px 12px no-repeat;transition:transform .15s}.kcs-row.on .kcs-ar{transform:rotate(180deg)}.kcs-row .kcs-ar.go{transform:rotate(90deg)}.kcs-body{border-top:1px solid #e2e8f0;padding:6px 14px 12px;line-height:1.5}.kcs-body p{margin:6px 0}.kcs-body .kvs-visit{border:0;padding:0;margin:4px 0 0}' +
            '.kcs-steps{list-style:none;margin:0;padding:0}.kcs-steps li{display:grid;grid-template-columns:130px minmax(0,1fr);gap:10px;padding:3px 0}.kcs-steps small{display:block;color:#475569;font-size:.88rem}.kcs time{color:#475569;font-size:.9rem}.kcs-msgs time{display:inline-block;min-width:48px}' +
            '.kcs-lines>div{display:grid;grid-template-columns:90px minmax(0,1fr) 110px 130px;gap:10px;padding:3px 0;border-bottom:1px solid #eef2f6}.kcs-lines b{text-align:right}.kcs-more{text-align:center;margin-top:10px}' +
            '@media (max-width:900px){.kcs-side summary{pointer-events:auto;cursor:pointer;display:flex;justify-content:space-between}.kcs-side summary{align-items:center}.kcs-side summary::after{content:"";flex:none}.kcs-side[open] summary::after{transform:rotate(180deg)}.kcs-cols{grid-template-columns:1fr;gap:12px}.kcs-det{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}.kcs-sum{grid-template-columns:repeat(2,minmax(0,1fr))}.kcs-sum .kcs-tile:first-child{grid-column:1/-1}.kcs-tile small{white-space:normal;min-height:2.8em}.kcs-tile:first-child small{min-height:1.4em}}' +
            '@media (max-width:760px){.kcs-row{padding-right:26px}.kcs-row::before,.kcs-now::before{right:8px}.kcs-row::after{right:2px}.kcs-now span{right:26px;width:auto;background:#fff;padding-left:8px;z-index:1}.kcs-now::after{right:2px}.kvs .kcs-box>button{grid-template-columns:minmax(0,1fr) auto 16px;gap:2px 8px}.kcs-row .kcs-d{position:static;width:auto;grid-column:1;grid-row:2;font-size:.88rem}.kcs-row .kcs-t{grid-column:1;grid-row:1}.kcs-row .kcs-st{grid-column:2;grid-row:1;text-align:left}.kcs-row .kcs-ar{grid-column:3;grid-row:1}.kcs-row .kcs-s{grid-column:1/-1;grid-row:3}.kcs-steps li{grid-template-columns:1fr;gap:0}.kcs-lines>div{grid-template-columns:auto 1fr;gap:0 10px}.kcs-top2{align-items:flex-start}}';
        document.head.appendChild(s);
    }
    function tok() { return V().ui.tok(); }
    function find(key) {
        var l = custs(), k = low(key.username), i = String(key.id == null ? '' : key.id);
        return l.filter(function (c) { return k ? low(c.username) === k : String(c.id) === i; })[0];
    }
    var MEM = {}; // מה שנטען לכל לקוח מאז שהדף נפתח
    // key: { username } או { id }. opt: { filter, open, scroll } לחזרה לאותו מקום
    function open(key, opt) {
        var c = find(key || {}); if (!c || !V()) return false;
        css(); opt = opt || {};
        var o = V().ui.win(ID, 'kcs'), S = { c: c, el: o, today: V().ui.today(), filter: opt.filter || 'all', on: opt.on || {}, n: opt.n || PAGE, local: local(c), form: null, bad: [], fold: window.innerWidth <= 900 }; // במסך צר הפרטים סגורים, כדי שציר הזמן יופיע מיד
        // לקוח שכבר נפתח קודם: מציגים מיד את מה שידוע, ומרעננים בשקט. מה שלא השתנה לא מצויר שוב
        var old = MEM[low(c.username)]; if (old) { for (var k in old) S[k] = old[k]; S.done = true; }
        o._S = S; o._dirty = function () { return !!(S.form && S.form.dirty()); };
        o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'כרטיס לקוח, ' + (c.businessName || ''));
        draw(S);
        if (opt.scroll) o.scrollTop = opt.scroll;
        load(S, !!old).then(function () { if (opt.scroll && !old && o.isConnected) o.scrollTop = opt.scroll; });
        // שרת איטי: אחרי 4 שניות מציגים את מה שכבר יש, והשאר נכנס כשהוא מגיע
        setTimeout(function () { if (!S.done && o.isConnected && !S.form) { S.slow = true; draw(S); } }, 4000);
        watch(S);
        return true;
    }
    // הודעה או הזמנה שהגיעה בזמן שהכרטיס פתוח נכנסת לציר לבד. לא בזמן שכותבים ביקור או מחליפים קבוצה
    function sig(S) {
        var a = 0, b = '';
        try { chatMessagesList.forEach(function (m) { if (!m.deleted && S.local.talk(m)) a++; }); } catch (e) {}
        try { ordersRepository.forEach(function (o) { if (S.local.mine(o.customerUsername, o.businessName)) b += o.orderNumber + ':' + o.status + ':' + arr(o.statusHistory).length + ','; }); } catch (e) {}
        return a + '|' + b;
    }
    function watch(S) {
        var h = setInterval(function () {
            if (!S.el.isConnected) return clearInterval(h);
            var sel = S.el.querySelector('.kcs-side select');
            if (S.form || (sel && (document.activeElement === sel || String(sel.value || '') !== String(S.groupId || '')))) return;
            if (sig(S) !== S.sig) draw(S);
        }, 2000);
    }
    function load(S, again) {
        S.bad = []; var t = tok(), c = S.c;
        function one(name, p, put) { return p.then(function (r) { if (r && r.ok) { put(r); return; } if (S.bad.indexOf(name) < 0) S.bad.push(name); if (r && r.reason === 'auth') S.auth = true; }).then(function () { if (S.slow && S.el.isConnected && !S.form) draw(S); }); }
        var mine = S.local.mine;
        return Promise.all([
            one('הצעות מחיר', rpc('klil_quotes_list', { p_token: t }), function (r) { S.quotes = arr(r.rows).filter(function (q) { return mine(q.customer_username, q.business_name); }); }).then(function () { if (S.quotes === undefined) S.quotes = null; }),
            one('צבע', rpc('klil_paint_list', { p_token: t, p_order: null }), function (r) { S.paint = arr(r.rows); }),
            one('משלוחים', rpc('klil_order_shipments', { p_token: t, p_order: null }), function (r) { S.ship = arr(r.rows); }),
            loadVisits(S, again)
        ]).then(function () { S.done = true; keep(S); if (S.el.isConnected && !S.form) draw(S); });
    }
    function keep(S) { if (S.bad.length) return; var m = MEM[low(S.c.username)] = {}; ['quotes', 'paint', 'ship', 'visits', 'groups', 'groupId', 'sid', 'master'].forEach(function (k) { m[k] = S[k]; }); }
    // מספר הלקוח בשרת והקבוצה שלו מגיעים עם רשימת הקבוצות, ואז כל הביקורים שלו
    function loadVisits(S, fresh) {
        var t = tok();
        function bad(r) { if (S.visits === undefined) S.visits = null; if (S.bad.indexOf('ביקורים') < 0) S.bad.push('ביקורים'); if (r && r.reason === 'auth') S.auth = true; }
        return (S.sid && !fresh ? Promise.resolve({ ok: true, same: 1 }) : V().ui.load()).then(function (r) {
            if (!r.ok) return bad(r);
            if (!r.same) {
                var x = arr(r.customers).filter(function (y) { return low(y.username) === low(S.c.username); })[0]; if (!x) return bad();
                S.sid = x.id; S.groupId = x.groupId; S.groups = arr(r.groups); S.master = !!r.master;
            }
            return rpc('klil_visit_list', { p_token: t, p_customer: S.sid }).then(function (v) { if (!v.ok) return bad(v); S.visits = arr(v.visits); S.today = v.today || S.today; });
        });
    }
    function draw(S) {
        S.local = local(S.c); // הזמנות והודעות שהגיעו בינתיים
        S.sig = sig(S);
        var all = S.all = build(S), have = {}, box = S.el.firstChild, y = S.el.scrollTop;
        all.forEach(function (x) { have[x.kind] = 1; if (x.open) have.open = 1; });
        if (S.filter !== 'all' && !have[S.filter] && S.done) S.filter = 'all';
        var wait = !S.done && !S.slow;
        var rows = wait ? [] : all.filter(function (x) { return S.filter === 'all' || (S.filter === 'open' ? x.open : x.kind === S.filter); });
        var fl = FILTERS.filter(function (f) { return f[0] === 'all' || wait || have[f[0]] || f[0] === S.filter; });
        var name = S.c.businessName || S.c.username, state = S.c.frozen ? 'מוקפא' : S.c.active === false ? 'לא פעיל' : S.c.approved === false ? 'ממתין לאישור' : '';
        var html = '<div class="kvs-top"><h3>' + esc(name) + (state ? ' <small>(' + state + ')</small>' : '') + '</h3><button type="button" class="kvs-x" data-a="close" title="סגור" aria-label="סגור">✕</button></div>' +
            (window.klilNoPassHtml ? window.klilNoPassHtml({ id: S.c.id, user: S.c.username, biz: S.c.businessName }) : '') + // אותה התראה כמו בכל מסך של לקוח
            summary(S, all) + '<div class="kcs-cols"><details class="kcs-side"' + (S.fold ? '' : ' open') + '><summary>פרטי הלקוח</summary>' + details(S) + '</details><section><div class="kcs-head"><h4>ציר הזמן</h4>' +
            '<button type="button" class="kvs-main" data-a="new"' + (S.sid ? '' : ' disabled') + '>ביקור חדש</button>' + '</div><div data-new></div>' +
            (fl.length > 2 ? '<div class="kcs-flt"' + (wait ? ' style="visibility:hidden"' : '') + ' role="group" aria-label="סינון">' + fl.map(function (f) { return '<button type="button" data-f="' + f[0] + '" aria-pressed="' + (S.filter === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div>' : '') +
            (S.bad.length ? '<p class="kvs-err">' + (S.auth ? 'צריך להתחבר מחדש כמנהל כדי לראות הכול.' : 'לא הצלחתי לטעון: ' + esc(S.bad.join(', ')) + '.') + '</p>' + (S.auth ? '' : '<div class="kvs-row"><button type="button" data-a="again">לנסות שוב</button></div>') : '') +
            '<div data-list>' + (rows.length ? axis(S, rows.slice(0, S.n)) : S.done ? '<p class="kvs-muted">עדיין לא נרשם שום דבר אצל הלקוח הזה.</p>' : '') + '</div>' +
            (S.done ? '' : '<p class="kvs-muted">טוען...</p>') + (rows.length > S.n ? '<div class="kcs-more"><button type="button" data-a="more">הצג עוד</button></div>' : '') + '</section></div>';
        if (html === S.html) return; // אין חדש: לא נוגעים במסך
        S.html = html; box.innerHTML = html; S.el.scrollTop = y; wire(S);
    }
    // הציר: קו אחד, נקודה לכל אירוע והתאריך לידה. מה שעוד לפנינו נמצא מעל "היום", בנקודה מקווקוות
    function axis(S, rows) {
        var cut = 0; while (cut < rows.length && rows[cut].ahead) cut++;
        if (cut && String(rows[cut - 1].v.nextDate).slice(0, 10) < S.today) cut = 0; // המועד כבר עבר: נשאר ראשון ומקווקו, בלי הקו של "היום"
        return '<div class="kcs-axis">' + rows.map(function (x, i) { return (cut && i === cut ? NOW : '') + rowHtml(S, x); }).join('') + (cut && cut === rows.length ? NOW : '') + '</div>';
    }
    var NOW = '<div class="kcs-now"><span>היום</span></div>';
    function rowHtml(S, x) {
        var on = !!S.on[x.id];
        return '<div class="kcs-row' + (on ? ' on' : '') + (x.ahead ? ' ahead' : '') + '" data-id="' + esc(x.id) + '"><div class="kcs-box"><button type="button" data-a="row"' + (x.kind === 'order' ? ' aria-haspopup="dialog"' : ' aria-expanded="' + on + '"') + '><time class="kcs-d">' + day(x.at) + '</time><b class="kcs-t">' + esc(x.title) + '</b><span class="kcs-s">' + esc(x.sub) + '</span><span class="kcs-st">' + esc(x.state) + '</span><span class="kcs-ar' + (x.kind === 'order' ? ' go' : '') + '" aria-hidden="true"></span></button>' +
            (on ? '<div class="kcs-body">' + body(S, x) + '</div>' : '') + '</div></div>';
    }
    // מעבר למסך אחר: "חזור" מחזיר לכרטיס הזה, לאותו סינון, לאותן שורות פתוחות ולאותה גלילה
    function leave(S, go) {
        if (S.el._dirty() && !window.confirm('הביקור לא נשמר. לעבור בלי לשמור?')) return;
        var key = { username: S.c.username, id: S.c.id }, opt = { filter: S.filter, on: S.on, n: S.n, scroll: S.el.scrollTop }, N = window.KlilNav;
        S.form = null;
        Array.prototype.forEach.call(document.querySelectorAll('.kvs-ov'), function (w) { w.remove(); });
        if (N && N.onReturn) N.onReturn(function () { open(key, opt); setTimeout(function () { N.onReturn(null); }, 0); });
        go();
    }
    function wire(S) {
        var o = S.el, sel = o.querySelector('[data-grp]'), gb = o.querySelector('[data-a=grp]');
        var side = o.querySelector('.kcs-side'); side.ontoggle = function () { S.fold = !side.open; };
        if (sel) sel.onchange = function () { gb.disabled = String(sel.value || '') === String(S.groupId || ''); };
        function reload() { return loadVisits(S).then(function () { keep(S); if (o.isConnected) draw(S); V().refreshAll(); }); }
        function start(v) {
            S.html = null;
            var b = o.querySelector('[data-new]');
            S.form = V().ui.mountForm(b, { v: v, contact: low(S.c.contactName) !== low(S.c.businessName) ? S.c.contactName : '', now: S.today, customerId: S.sid, token: tok,
                onSaved: function (x) { S.form = null; V().ui.toast('הביקור נשמר'); if (x && x.id) S.on['v' + x.id] = 1; reload(); }, onCancel: function () { S.form = null; draw(S); } });
            var h = o.querySelector('[data-a=new]'); if (h) h.style.display = 'none';
            b.scrollIntoView({ block: 'nearest' }); var s = b.querySelector('[data-k=summary]'); if (s) s.focus();
        }
        o.onclick = function (e) {
            var f = e.target.closest('[data-f]'); if (f) { if (S.form) { if (S.form.dirty()) return V().ui.toast('הביקור עוד לא נשמר', 'warning'); S.form = null; } S.filter = f.getAttribute('data-f'); S.n = PAGE; return draw(S); }
            var b = e.target.closest('[data-a]'); if (!b || b.closest('[data-new]')) return;
            var a = b.getAttribute('data-a'), n = b.getAttribute('data-n'), id = b.getAttribute('data-id');
            if (a === 'close') return V().shut(ID);
            if (a === 'row') {
                var w = b.closest('.kcs-row'), k = w.getAttribute('data-id'), x = S.all.filter(function (y) { return y.id === k; })[0]; if (!x) return;
                // 30.12 (יורם: "שיפתח לי ממש את ההזמנה עצמה... כמו שאסקור יודע לפתוח"): אותו חלון הזמנה כמו במסך הזמנות, מעל הציר
                if (x.kind === 'order') return viewOrderInExcelDirectly(x.o.orderNumber);
                if (S.on[k]) delete S.on[k]; else S.on[k] = 1;
                var t = document.createElement('div'); t.innerHTML = rowHtml(S, x); w.parentNode.replaceChild(t.firstChild, w); S.html = null;
                var nb = o.querySelector('.kcs-row[data-id="' + k + '"] [data-a=row]'); if (nb) nb.focus({ preventScroll: true });
                return;
            }
            if (a === 'more') { S.n += PAGE; return draw(S); }
            if (a === 'again') { S.quotes = S.quotes || undefined; S.visits = S.visits || undefined; S.done = false; S.bad = []; draw(S); return load(S); }
            if (a === 'new') return start(null);
            if (a === 'quote') return openQuote(S, b, n);
            if (a === 'chat') return leave(S, function () { openAdminChatForCustomerOrder(S.c.username); });
            var v = id && arr(S.visits).filter(function (y) { return String(y.id) === id; })[0];
            if (a === 'edit' && v) { if (S.form && S.form.dirty() && !window.confirm('הביקור שפתוח לא נשמר. לעבור בלי לשמור?')) return; return start(v); }
            // האישור השני, עם שם הביקור, מגיע מ-klil-admin-nav.js כמו בכל כפתור מחיקה
            if (a === 'del' && v) return rpc('klil_visit_delete', { p_token: tok(), p_id: v.id }).then(function (r) { if (!r.ok) return V().ui.toast(V().ui.why(r), 'error'); V().ui.toast('הביקור נמחק'); reload(); });
            if (a === 'grp') {
                gb.disabled = true; var g = sel.value ? +sel.value : null;
                return rpc('klil_rep_assign', { p_token: tok(), p_customers: [S.sid], p_group: g }).then(function (r) {
                    if (!r.ok) { gb.disabled = false; return V().ui.toast(V().ui.why(r), 'error'); }
                    S.groupId = g; keep(S); V().ui.toast('הקבוצה נשמרה'); V().refreshAll();
                });
            }
        };
    }
    // ההצעה נטענת לפני המעבר, כדי ש"חזור" אחד יחזיר לכרטיס ולא לרשימת ההצעות
    function openQuote(S, b, no) {
        var Q = window.KlilQuotes; if (!Q) return;
        function has() { return arr(Q._state.rows).some(function (r) { return r.quote_number === no; }); }
        function go() {
            b.disabled = false; if (!S.el.isConnected) return;
            if (!has()) return V().ui.toast('ההצעה לא נטענה. נסו שוב.', 'error');
            leave(S, function () { window.switchMgrTab('quotes'); Q.open(no); });
        }
        if (has()) return go();
        b.disabled = true; Promise.resolve(Q.refresh()).then(go, go);
    }
    // ---------- "מהלך ההזמנה" בתחתית חלון ההזמנה (30.12) ----------
    // למנהל בלבד ורק במרכז הניהול: לא אצל לקוח או ספק, לא ב"כנס למשתמש", ולא בהדפסה, במייל או בקובץ.
    // אותו חלון נפתח ממסך הזמנות ומציר הזמן, ולכן הקטע מופיע בשניהם. after: דוח היתרות נכנס קודם, והקטע מתחתיו בלי להזיז כלום
    var courseRun = 0;
    function mayCourse(no) {
        try {
            var pm = document.getElementById('profileManagerOverlay'), imp = typeof currentLoggedCustomer !== 'undefined' && currentLoggedCustomer && currentLoggedCustomer._impersonatedTab;
            return !!isAdminAuthenticated && !imp && !!pm && !!pm.style.display && pm.style.display !== 'none' && activeExcelModalOrderNumber === no && !!V();
        } catch (e) { return false; }
    }
    function orderCourse(no, after) {
        var run = ++courseRun, old = document.getElementById('klilFormCourse'); if (old) old.remove();
        if (!no || !mayCourse(no)) return;
        var t = tok(), x = { quote: null, paint: [], ship: [], pos: [] }, bad = [];
        function one(name, p, put) { return Promise.resolve(p).then(function (r) { if (r && r.ok) put(r); else bad.push(name); }, function () { bad.push(name); }); }
        return Promise.all([
            one('הצעת מחיר', rpc('klil_quotes_list', { p_token: t }), function (r) { x.quote = arr(r.rows).filter(function (q) { return q.order_number === no; })[0] || null; }),
            one('צבע', rpc('klil_paint_list', { p_token: t, p_order: no }), function (r) { x.paint = arr(r.rows).filter(function (p) { return p.order_number === no; }); }),
            one('משלוחים', rpc('klil_order_shipments', { p_token: t, p_order: no }), function (r) { x.ship = arr(r.rows).filter(function (p) { return p.order_number === no; }); }),
            one('הזמנות רכש', rpc('klil_order_purchase', { p_token: t, p_order: no }), function (r) { x.pos = arr(r.pos); }),
            Promise.resolve(after).catch(function () {})
        ]).then(function () {
            var body = document.getElementById('excelModalBody'), o = null;
            try { o = ordersRepository.filter(function (y) { return y.orderNumber === no; })[0]; } catch (e) {}
            if (run !== courseRun || !body || !o || !mayCourse(no)) return;
            var steps = orderSteps(o, x); if (!steps.length && !bad.length) return;
            if (!document.getElementById('klilFormCourseCss')) {
                var s = document.createElement('style'); s.id = 'klilFormCourseCss';
                s.textContent = '#klilFormCourse{direction:rtl;margin-top:10px;border:1.5px solid #002060;border-radius:8px;padding:8px;background:#fff}#klilFormCourse h4{margin:0 0 6px;color:#002060;font-size:1.05rem}#klilFormCourse p{margin:0 0 6px;color:#334155;font-size:.9rem}' +
                    '#klilFormCourse table{width:100%;border-collapse:collapse;font-size:.85rem;table-layout:fixed}#klilFormCourse th{border:1px solid #ccc;padding:4px 6px;background:#002060;color:#fff}#klilFormCourse td{border:1px solid #ccc;padding:4px 6px;text-align:right;font-weight:400;color:#0f172a;overflow-wrap:anywhere}' +
                    '#klilFormCourse th:first-child{width:130px}#klilFormCourse th:nth-child(2){width:38%}#klilFormCourse time span{display:inline-block}@media (max-width:600px){#klilFormCourse th:first-child{width:84px}}@media print{#klilFormCourse{display:none}}';
                document.head.appendChild(s);
            }
            var d = document.createElement('div'); d.id = 'klilFormCourse'; d.className = 'klil-screen-only';
            d.innerHTML = '<h4>מהלך ההזמנה</h4>' + (bad.length ? '<p>לא הצלחתי לטעון: ' + esc(bad.join(', ')) + '.</p>' : '') +
                (steps.length ? '<table><thead><tr><th>תאריך</th><th>מה קרה</th><th>פירוט</th></tr></thead><tbody>' + steps.map(function (s) {
                    return '<tr><td><time>' + (s.at ? '<span>' + day(s.at) + '</span> <span>' + hour(s.at) + '</span>' : '') + '</time></td><td>' + esc(s.text) + '</td><td>' + esc(s.note) + '</td></tr>';
                }).join('') + '</tbody></table>' : '');
            old = document.getElementById('klilFormCourse'); if (old) old.remove();
            body.appendChild(d);
        });
    }
    window.KlilCustStory = { open: open, orderCourse: orderCourse, _build: build, _mem: MEM };
})(window, document);
