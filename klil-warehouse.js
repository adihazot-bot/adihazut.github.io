// =========================================================================
// klil-warehouse.js — המחסן: "בניית מחסן", "מלאי לפי מיקום" ו"תכנון חבילה" (יורם 28.12.2026)
//  * כל חברה מגדירה את המקומות שלה: עץ חופשי (מחסן, קנטיליבר, מדף, גלריה, רצפה, חצר), בכל שם ובכל עומק.
//    שום מספר של מחסן מסוים לא כתוב כאן. העמודות, החיפוש וחישוב המקום נבנים מההגדרה.
//  * המקום של מוט נרשם ביומן נפרד בשרת (stock_place_moves). הכמות במלאי לא משתנה לעולם מכאן.
//    "ללא מיקום" = מה שיש במלאי פחות מה שרשום במקומות.
//  * לכל מקום קוד קבוע (M000001) למדבקה עתידית. הוא לא משתנה כשמשנים שם או מעבירים.
//  * תכנון חבילה: איך החבילה של כל פרופיל בנויה. מה שברור (מלבן, ריבוע, עגול) מחושב לבד ומוצג כהצעה עד שמאשרים.
//    מה שלא ברור נשאל פעם אחת (רוחב וגובה של חבילה), נשמר לפי פרופיל ומספר מוטות, ולא נשאל שוב. הקטלוג לא משתנה מכאן.
//  * דורש בשרת: sql/warehouse_places_2026-12-28.sql
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilWarehouse) return;

    var S = { view: 'stock', mode: 'profile', cur: null, shelf: null, q: '', pq: '', div: '', unplacedOnly: false, emptyOnly: false,
        places: [], placed: [], stock: [], bundles: {}, rules: null, rulesId: null, ordered: {}, held: null, loaded: false, loading: false, error: '', dlg: null, prod: null, pl: null, planType: '', prq: '', pf: 'all', drawn: 0 };
    var X = null;            // אינדקס שנבנה מהנתונים
    var CHUNK = 80;
    var KINDS = ['מחסן', 'קנטיליבר', 'מדף', 'גלריה', 'רצפה', 'חצר'];   // הצעות להקלדה בלבד. אפשר לכתוב כל שם
    var SIDES = ['א', 'ב', 'ג', 'ד'];
    // 28.12 (יורם: רק שדות וכפתורים רלוונטיים): מידות ומשקל רק למקום שהסחורה מונחת עליו. במחסן ובקנטיליבר יש רק שם
    var BOX = { 'מחסן': 1, 'קנטיליבר': 1, 'גלריה': 1 }, INSIDE = { 'מחסן': 'קנטיליבר', 'גלריה': 'קנטיליבר', 'קנטיליבר': 'מדף' };
    function holds(p) { return !kidsOf(p.id).length && (!BOX[p.kind] || (X.at[p.id] || []).length > 0); }
    function shelves(p) { return under(p).filter(holds); }

    // ---------- עזרים ----------
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
    function r2(v) { return Math.round(num(v) * 100) / 100; }
    function fmt(v, d) { return num(v).toLocaleString('he-IL', { maximumFractionDigits: d == null ? 2 : d }); }
    function signed(v) { return '<bdi dir="ltr">' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '</bdi>'; }
    function toast(m, t) { try { if (typeof showToast === 'function') showToast(m, t || 'info'); } catch (e) {} }
    function token() {
        var K = 'klil_auth_admin_token_v1';
        try { var v = window.sessionStorage.getItem(K); if (v) return v; } catch (e) {}
        try { return window.localStorage.getItem(K) || ''; } catch (e) { return ''; }
    }
    function nat(a, b) { return String(a).localeCompare(String(b), 'he', { numeric: true, sensitivity: 'base' }); }
    var REASONS = {
        auth: 'החיבור כמנהל פג. צא והיכנס שוב לממשק הניהול.', 'no-client': 'אין חיבור לשרת. בדוק את האינטרנט ונסה שוב.',
        'no-sql': 'מסכי המחסן עוד לא הותקנו בשרת.', name_required: 'צריך לכתוב סוג ושם.', dup_name: 'כבר יש שם כזה באותו מקום. בחר שם אחר.',
        bad_number: 'אחד המספרים לא תקין. מידות ומשקל צריכים להיות גדולים מ-0.', not_found: 'המקום לא נמצא. אולי הוא נמחק בינתיים.',
        changed: 'מישהו אחר שינה את המקום הזה בינתיים. סגור, פתח שוב ונסה.', side_in_use: 'יש סחורה בצד השני של המדף. קודם מעבירים אותה.',
        parent_not_found: 'המקום שבחרת לא נמצא.', parent_has_stock: 'במקום הזה כבר יש סחורה, ולכן אי אפשר לפתוח בתוכו מקומות. קודם מעבירים את הסחורה.',
        inside_itself: 'אי אפשר לשים מקום בתוך עצמו.', too_many: 'יותר מדי מקומות בבת אחת (עד 5,000).', empty: 'צריך לכתוב כמה ליצור.',
        has_stock: 'יש כאן סחורה, ולכן אי אפשר למחוק. קודם מעבירים אותה.', pick_inner_place: 'צריך לבחור מקום פנימי יותר, למשל מדף.',
        pick_side: 'צריך לבחור צד במדף.', same_place: 'זה אותו מקום.', bad_input: 'חסרים פרטים.', note_required: 'צריך לכתוב סיבה.', profile_not_found: 'הפרופיל לא נמצא בקטלוג.', rules_changed: 'מישהו אחר שינה את הכללים בינתיים. סגור, פתח שוב ונסה.'
    };
    function reason(r) {
        if (r && r.reason === 'not_enough') return 'אין שם כמות כזאת. אפשר להעביר עד ' + fmt(Math.max(0, num(r.have))) + ' מוטות.';
        return REASONS[r && r.reason] || (r && r.reason) || 'שגיאה לא ידועה';
    }
    async function rpc(name, args) {
        var c = window.supabaseClient;
        if (!c || typeof c.rpc !== 'function') return { ok: false, reason: 'no-client' };
        try {
            var res = await c.rpc(name, Object.assign({ p_token: token() }, args || {}));
            if (res.error) {
                var m = String(res.error.message || res.error.code || res.error);
                return { ok: false, reason: /could not find the function|pgrst202/i.test(m) ? 'no-sql' : m };
            }
            return res.data || { ok: false, reason: 'empty' };
        } catch (e) { return { ok: false, reason: String(e && e.message || e) }; }
    }

    // ---------- פרופילים מהקטלוג ----------
    var P = null, pCount = -1;
    var pAt = 0;
    function profs() {
        if (P && Date.now() - pAt < 250) return P; pAt = Date.now(); // נקרא אלפי פעמים בחישוב אחד
        var rows = document.querySelectorAll('.item-row');
        if (P && pCount === rows.length) return P;
        P = { list: [], by: {} }; pCount = rows.length;
        for (var i = 0; i < rows.length; i++) {
            var d = rows[i].dataset || {};
            if (!d.id || P.by[d.id]) continue;
            var sku = d.cat || '', code = d.cat && d.cat !== 'null' ? String(d.cat).trim() : '';
            try { if (typeof window.getProfileBarcodeCode === 'function') sku = window.getProfileBarcodeCode(d.id, sku) || sku; } catch (e) {}
            var p = { id: String(d.id), desc: d.desc || '', sku: sku, code: code, w6: parseFloat(d.weight) || 0, div: d.division || 'pergola' };
            P.list.push(p); P.by[p.id] = p;
        }
        return P;
    }
    function prof(id) { return profs().by[id] || { id: String(id), desc: (X && X.desc[id]) || '', sku: '', code: '', w6: 0, div: 'pergola' }; }
    function pName(p) { return p.sku || p.id; }
    function pText(p) { return pName(p) + ' - ' + p.desc; }
    // המידה כתובה רק בתיאור (80X40X1.4). sure = מלבן, ריבוע או עגול, שאותם אפשר לסדר בלי לשאול.
    // זווית, תעלה, מסגרת, תאורה וכדומה נכנסים זה בתוך זה, ולכן נשאלים
    function dims(p) {
        if (p.dm !== undefined) return p.dm;
        var t = String(p.desc || '').replace(/\s+/g, ' ').trim(), N = '(\\d+(?:\\.\\d+)?)', X1 = '\\s*[xX*×]\\s*', m = t.match(/^עגול (\d+(?:\.\d+)?)$/), a = 0, b = 0;
        if (m) return (p.dm = { a: +m[1], b: +m[1], round: true, sure: true });
        m = t.match(new RegExp(N + X1 + N + '(?:\\s*[xX*×-]\\s*' + N + ')?(' + X1 + '\\d)?'));
        if (!m || m[4]) return (p.dm = null);
        var u = +m[1], v = +m[2], w = m[3] === undefined ? null : +m[3];
        if (w === null) { if (u >= 8 && v >= 8) { a = u; b = v; } }
        else if (u >= 8 && v >= 8 && w <= 6) { a = u; b = v; }         // העובי בסוף
        else if (u <= 6 && v >= 8 && w >= 8) { a = v; b = w; }         // העובי בהתחלה
        if (!a) return (p.dm = null);
        return (p.dm = { a: a, b: b, sure: (/מלבן|ריבוע|מרובע|אטום|FG/.test(t) || /^\d/.test(t)) && !/מעוין|משופע|תאורה|מנוקב/.test(t) });
    }
    // יורם 28.12: הצד הרחב תמיד על הצד הרחב. מוטות זה על זה הם ערימה, והערימות זו ליד זו: [ערימות, מוטות בערימה].
    // 8 = 2 ערימות של 4. בלי סידור ברור (7, 11) לא מנחשים
    function arrange(n) {
        if (n >= 1 && n <= 3) return [1, n];
        for (var i = Math.floor(Math.sqrt(n)); i >= 2; i--) if (n % i === 0 && n / i / i <= 2.5) return [i, n / i];
        return null;
    }
    function r1(v) { return Math.round(num(v) * 10) / 10; }
    function sizeOf(o) { return { w: r1(o.per * o.lie / 10 + num(o.extra)), h: r1(o.rows * o.stand / 10 + num(o.extra)) }; }
    var LENS = [5, 6, 7, 8]; // יורם 28.12: רק האורכים האלה, ולפרופיל יכולים להיות כמה
    // יורם 28.12: מוט של 7.4 מ׳ נכנס למקום של 8. האורך האמיתי נשאר רשום, רק המקום שהוא תופס עולה לאורך הבא
    function slotLen(l) { l = num(l); for (var i = 0; i < LENS.length; i++) if (l <= LENS[i] + 1e-9) return LENS[i]; return l; }
    // בהתחלה: האורכים שנמכרים ומה שיש במלאי. השינוי כאן לא משנה מה לקוח יכול להזמין
    function lensOf(pid) {
        var a = []; try { a = window.KlilColors.lengthsFor(pid) || []; } catch (e) {}
        a = a.concat(S.stock.filter(function (r) { return String(r.profileId) === String(pid) && num(r.qty) > 0; }).map(function (r) { return slotLen(r.lengthM); }));
        a = a.map(slotLen);
        a = LENS.filter(function (l) { return a.indexOf(l) >= 0; }); return a.length ? a : [6];
    }
    var EXTRA = 1; // ס״מ לאריזה ולרווחים, ברוחב ובגובה
    // הצעה: המידה הגדולה לרוחב, הקטנה לגובה. חבילה לא עומדת על הצד הצר: אם יצאה גבוהה מרחבה, מחליפים בין הערימות לגובה
    function suggest(p, bars) {
        var d = dims(p), a = bars > 0 && arrange(bars); if (!d || !d.sure || !a) return null;
        var W = Math.max(d.a, d.b), H = Math.min(d.a, d.b); if (a[1] * H > a[0] * W) { if (bars === 3) return null; a = [a[1], a[0]]; }
        var q = { bars: bars, rows: a[1], perRow: a[0], per: a[0], lie: W, stand: H, extra: EXTRA }, z = sizeOf(q); q.w = z.w; q.h = z.h; return q;
    }
    function saved(pid, bars) { var L = S.bundles[pid] || []; return bars ? L.filter(function (b) { return b.bars === bars; })[0] || null : L[0] || null; }
    function planState(p) { if (saved(p.id)) return 'ok'; var d = dims(p); return d && d.sure ? 'sug' : 'ask'; }
    var STATES = { ok: 'מאושר', sug: 'הצעה, מחושב לבד', ask: 'מחכה לתשובה' };
    function barKg(p, len) { return p.w6 * num(len) / 6; }
    function stateText(st, color) { return st === 'raw' ? 'גולמי' : 'צבוע' + (color ? ' ' + colorText(color) : ''); }
    // ליד קוד צבע של ספק מופיע גם הצבע עצמו (29.12)
    function colorText(c) { try { return window.KlilColors.withColor(c); } catch (e) { return c; } }
    // הצבע של סחורה שעל מדף, במילים (יורם 29.12: "הוא לא אומר לי באיזה צבע זה על המדף, אם זה במיל פיניש... או אם זה בצבע")
    function tone(b) { return b.state === 'raw' ? 'מיל פיניש' : colorText(b.color) || 'צבוע'; }
    // חיפוש: כל המילים צריכות להיות בפרופיל או בצבע של אותה שורה. חיפוש לפי צבע מביא רק את השורות בצבע הזה, ולא את כל הצבעים של הפרופיל (יורם 29.12)
    function rowHit(b, q) { if (scans()[q] === 2) return codeOf(b).toLowerCase() === q; var p = prof(b.pid), t = (pName(p) + ' ' + p.desc + ' ' + p.id + ' ' + stateText(b.state, b.color) + (b.state === 'raw' ? ' מיל פיניש מילפיניש ללא ציפוי' : '')).toLowerCase(); return t.indexOf(q) >= 0 || q.split(/\s+/).every(function (w) { return t.indexOf(w) >= 0; }); }
    function lenText(l) { return fmt(l) + ' מ׳'; }

    // ---------- ברקוד: Code 128 של מק״ט, אורך וגימור, למשל KGA6001-6-MF (יורם 29.12: "הברקוד צריך להכיל גם את האורך וגם המצב") ----------
    // Code 128 לא מקבל עברית, ולכן לכל גימור יש קוד לטיני קבוע: מיל פיניש MF, ראל לפי המספר שלו, קוד של ספק כמו שהוא. הרשימה נעולה: מדבקה שהודפסה נשארת נכונה
    var FIN = { 'עץ כהה': 'WD', 'עץ בהיר': 'WL', 'עץ מקומי': 'WLOC', 'עץ יבוא': 'WIMP', 'פסיבציה': 'PASS', 'אנודייז שחור': 'ANB', 'ברונזה': 'BRZ', 'טבעי משי': 'NATS', 'לבן': '9016', 'שחור': '9005' };
    function finOf(b) {
        if (b.state === 'raw') return 'MF';
        var c = String(b.color || '').replace(/\s+/g, ' ').trim(), m, n = 0, i; if (!c) return 'P'; if (FIN[c]) return FIN[c];
        m = c.match(/^(?:RAL ?)?(\d{4})(?: ?-? ?(מט|MAT|מגורען|לבן|לבן שבור|שחור|חום|שמנת|מטאלי|אפור אנטרציט|אפור גרפיט))?$/i);
        if (m) return m[1] + (/^(מט|MAT)$/i.test(m[2] || '') ? 'M' : m[2] === 'מגורען' ? 'G' : '');
        if (/^[\w.\/+-]+$/.test(c)) return c.toUpperCase();
        for (i = 0; i < c.length; i++) n = (n * 31 + c.charCodeAt(i)) % 1679616; return 'X' + ('000' + n.toString(36)).slice(-4).toUpperCase(); // צבע שאין לו קוד ברשימה: קוד קבוע שנגזר מהשם
    }
    function codeOf(b) { var c = prof(b.pid).code; return c && /^[!-~]+$/.test(c) ? c + '-' + String(b.len) + '-' + finOf(b) : ''; }
    // מה סורק יכול להביא: 2 = שורה אחת (מק״ט, אורך וגימור), 1 = מק״ט בלבד, ממדבקה ישנה
    function scans() { if (!X.scan) { X.scan = {}; Object.keys(X.bucket).forEach(function (k) { var b = X.bucket[k], c = prof(b.pid).code; if (c) { X.scan[c.toLowerCase()] = 1; X.scan[codeOf(b).toLowerCase()] = 2; } }); } return X.scan; }
    // סורק עובד כמו מקלדת: כשהמקלדת על עברית האותיות יוצאות בעברית, ואסקור מחזיר אותן
    var KEYS = { 'ש': 'a', 'נ': 'b', 'ב': 'c', 'ג': 'd', 'ק': 'e', 'כ': 'f', 'ע': 'g', 'י': 'h', 'ן': 'i', 'ח': 'j', 'ל': 'k', 'ך': 'l', 'צ': 'm', 'מ': 'n', 'ם': 'o', 'פ': 'p', 'ר': 'r', 'ד': 's', 'א': 't', 'ו': 'u', 'ה': 'v', 'ס': 'x', 'ט': 'y', 'ז': 'z', 'ץ': '.', '/': 'q', "'": 'w' };
    function typed(v) { var q = v.trim().toLowerCase(), e; if (/[א-ת]/.test(q) && scans()[e = q.replace(/[א-ת\/']/g, function (c) { return KEYS[c] || c; })]) return e; return q; }
    var C128 = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 ' +
        '212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
        '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 ' +
        '214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112').split(' ');
    function barcode(t, h, mod, most) {
        if (!t || !/^[ -~]+$/.test(t)) return '';
        var c = [104], sum = 104, x = 10, d = '';
        for (var i = 0; i < t.length; i++) { var v = t.charCodeAt(i) - 32; c.push(v); sum += v * (i + 1); }
        c.push(sum % 103, 106);
        c.forEach(function (k) { C128[k].split('').forEach(function (w, n) { if (n % 2 === 0) d += 'M' + x + ' 0h' + w + 'v10h-' + w + 'z'; x += +w; }); });
        x += 10;
        if (most) mod = r2(Math.min(parseFloat(mod), most / x)) + 'mm'; return '<svg role="img" aria-label="ברקוד ' + esc(t) + '" viewBox="0 0 ' + x + ' 10" preserveAspectRatio="none" shape-rendering="crispEdges" style="display:block;background:#fff;width:' + (mod.replace(/[\d.]+/, function (m) { return r2(m * x); })) + ';height:' + h + '"><path fill="#000" d="' + d + '"/></svg>';
    }
    // מדבקות 100 על 50 מ״מ, אחת בכל עמוד: לוגו, שם גדול, תיאור וברקוד
    function printStickers(list) {
        var w = window.open('', '_blank'); if (!w) return toast('הדפדפן חסם את חלון ההדפסה.', 'error');
        var logo = ''; try { logo = window.klilLogoBrandHtml(30); } catch (e) {}
        w.document.write('<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="UTF-8"><title>' + esc(list.length === 1 ? 'מדבקה ' + list[0].big : fmt(list.length) + ' מדבקות') + '</title><style>@page{size:100mm 50mm;margin:0}body{margin:0;font-family:Arial,sans-serif;color:#000}' +
            '.s{width:100mm;height:50mm;box-sizing:border-box;padding:3mm 4mm;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;break-after:page;break-inside:avoid}.s:last-child{break-after:auto}.t{display:flex;justify-content:space-between;align-items:flex-start}.c{font-size:26pt;font-weight:700;line-height:1;white-space:nowrap}.d{font-size:12pt}.n{font-size:9pt;direction:ltr}</style></head><body>' +
            list.map(function (x) { return '<div class="s"><div class="t"><div class="c"' + (/^[ -~]+$/.test(x.big) ? ' dir="ltr"' : '') + (x.big.length > 11 ? ' style="font-size:18pt"' : '') + '>' + esc(x.big) + '</div>' + logo + '</div><div class="d">' + esc(x.text) + '</div>' + (x.sub ? '<div class="d" style="font-weight:700">' + esc(x.sub) + '</div>' : '') + '<div style="direction:ltr">' + barcode(x.code, x.sub ? '15mm' : '18mm', '0.5mm', 92) + (x.big === x.code ? '' : '<div class="n">' + esc(x.code) + '</div>') + '</div></div>'; }).join('') + '</body></html>');
        w.document.close();
        setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 700);
    }
    function sticker(key) { var b = X.bucket[key], p = prof(b.pid); printStickers([{ code: codeOf(b), big: p.code, text: p.desc, sub: 'אורך ' + lenText(b.len) + ', ' + tone(b) }]); }
    // מדבקה של מדף: הברקוד הוא הקוד הקבוע, ולכן הוא נשאר נכון גם אחרי שינוי שם. "3-12" = קנטיליבר 3, מדף 12
    function oneName(p) { return p.path.map(function (q) { return q.name; }).join(' '); }
    function shortName(p) { return (p.path.length > 1 ? p.path.slice(1) : p.path).map(function (q) { return q.name; }).join('-'); }
    function placeSticker(id) { printStickers((kidsOf(id).length ? shelves(X.by[id]) : [X.by[id]]).map(function (p) { return { code: p.code, big: shortName(p), text: pathText(p) }; })); }

    // ---------- אינדקס ----------
    function build() {
        var by = {}, kids = {}, ends = [];
        S.places.forEach(function (p) { by[p.id] = p; });
        S.places.forEach(function (p) { var k = p.parentId && by[p.parentId] ? p.parentId : 0; (kids[k] || (kids[k] = [])).push(p); });
        Object.keys(kids).forEach(function (k) { kids[k].sort(function (a, b) { return a.sort - b.sort || nat(a.name, b.name); }); });
        var kinds = {}, order = 0;
        (function walk(id, path) {
            (kids[id] || []).forEach(function (p) {
                var q = path.concat(p), k = kinds[p.kind] || (kinds[p.kind] = { kind: p.kind, max: 0, min: 99, n: order++ });
                k.max = Math.max(k.max, path.length); k.min = Math.min(k.min, path.length);
                p.path = q; p.order = order++;
                p.shut = null; for (var i = 0; i < q.length; i++) if (q[i].noAdvice) { p.shut = q[i]; break; }
                if (kids[p.id]) walk(p.id, q); else ends.push(p);
            });
        })(0, []);
        var at = {}, desc = {}, bucket = {};
        function bk(r) { var k = [r.profileId, num(r.lengthM), r.state, r.color || ''].join('|'); return bucket[k] || (bucket[k] = { key: k, pid: String(r.profileId), len: num(r.lengthM), state: r.state, color: r.color || '', total: 0, placed: 0, rows: [] }); }
        S.stock.forEach(function (r) { bk(r).total += num(r.qty); if (r.desc) desc[r.profileId] = r.desc; });
        S.placed.forEach(function (r) {
            var b = bk(r), row = { b: b, place: r.placeId, side: r.side, qty: num(r.qty) };
            b.placed += row.qty; b.rows.push(row); (at[r.placeId] || (at[r.placeId] = [])).push(row);
        });
        X = { by: by, kids: kids, leaves: [], at: at, desc: desc, bucket: bucket,
            cols: Object.keys(kinds).map(function (k) { return kinds[k]; }).sort(function (a, b) { return a.max - b.max || a.min - b.min || a.n - b.n; }).map(function (k) { return k.kind; }) };
        X.leaves = ends.filter(holds); X.sided = X.leaves.some(function (p) { return p.barsInLength > 1; });
    }
    function kidsOf(id) { return X.kids[id || 0] || []; }
    function under(p) { var out = []; (function w(q) { var k = kidsOf(q.id); if (!k.length) out.push(q); else k.forEach(w); })(p); return out; }
    function label(p) { return p.name.indexOf(p.kind) === 0 ? p.name : p.kind + ' ' + p.name; }
    function pathText(p) { return p.path.map(label).join(' · '); }
    function sideText(p, side) { return p && p.barsInLength > 1 ? 'צד ' + (SIDES[side - 1] || side) : ''; }
    function stockIn(p) { var rows = []; under(p).forEach(function (l) { rows = rows.concat(X.at[l.id] || []); }); return rows; }
    function kgOf(rows) { return rows.reduce(function (s, r) { return s + r.qty * barKg(prof(r.b.pid), r.b.len); }, 0); }
    function qtyOf(rows) { return rows.reduce(function (s, r) { return s + r.qty; }, 0); }
    function usableH(p) { return p.heightCm ? num(p.heightCm) - num(p.liftCm) : 0; }

    // כמה תפוס במקום: משקל, ומקום לפי חבילות
    function load(p, extra, est) {
        var rows = (X.at[p.id] || []).concat(extra || []);
        var o = { rows: rows, qty: qtyOf(rows), kg: kgOf(rows), noBundle: [], guess: [], noKg: [], sides: null };
        var area = num(p.depthCm) * usableH(p), n = p.barsInLength || 1, used = [];
        for (var i = 0; i < n; i++) used.push(0);
        rows.forEach(function (r) {
            var pr = prof(r.b.pid), b = saved(r.b.pid), g = b ? null : est ? guessOf(pr) : suggest(pr, 8);
            if (!pr.w6 && o.noKg.indexOf(pName(pr)) < 0) o.noKg.push(pName(pr));
            if (g) { if (o.guess.indexOf(r.b.pid) < 0) o.guess.push(r.b.pid); used[(r.side || 1) - 1] += r.qty / g.bars * g.w * g.h; return; }
            if (!b) { if (o.noBundle.indexOf(r.b.pid) < 0) o.noBundle.push(r.b.pid); return; }
            used[(r.side || 1) - 1] += Math.ceil(r.qty / b.bars) * b.w * b.h;
        });
        if (area > 0 && !o.noBundle.length) o.sides = used.map(function (u) { return Math.round((1 - u / area) * 100); });
        return o;
    }
    function weightText(p, o) {
        if (!o.rows.length) return p.maxKg ? 'עד ' + fmt(p.maxKg, 0) + ' ק״ג' : '';
        var t = fmt(o.kg, 0) + (p.maxKg ? ' מתוך ' + fmt(p.maxKg, 0) + ' ק״ג' : ' ק״ג');
        if (p.maxKg) t += o.kg > p.maxKg ? ', מעל המותר ב-' + fmt(o.kg - p.maxKg, 0) : ', נשארו ' + fmt(p.maxKg - o.kg, 0);
        return t;
    }
    function spaceText(p, o) {
        if (!o.rows.length) return 'ריק';
        if (!(num(p.depthCm) > 0 && usableH(p) > 0)) return 'חסרות מידות';
        if (!o.sides) return 'חסר תכנון חבילה';
        var one = function (v) { return v < 0 ? 'מלא מדי' : v === 0 ? 'מלא' : 'נשארו כ-' + v + '%'; };
        return o.sides.length === 1 ? one(o.sides[0]) : o.sides.map(function (v, i) { return 'צד ' + SIDES[i] + ': ' + one(v); }).join(', ');
    }

    // ---------- שרת ----------
    async function refresh() {
        if (S.loading) { S.again = true; return; }
        if (!token()) { S.error = REASONS.auth; render(); return; }
        S.loading = true; if (!S.loaded) render();
        var two = await Promise.all([rpc('klil_wh_get'), rpc('klil_wh_rules_get')]), r = two[0], ru = two[1];
        if (ru && ru.ok) { S.rules = ru.rules || null; S.rulesId = ru.id || 0; S.ordered = ru.ordered || {}; } else if (ru && /no-sql|could not find the function/i.test(ru.reason)) { S.rules = null; S.rulesId = null; }
        S.loading = false;
        if (r && r.ok) { S.places = r.places || []; S.places.forEach(function (p) { p.barsInLength = 1; }); /* יורם 28.12: כל מדף הוא עמדה אחת, מוט אחד לאורך */ S.placed = r.placed || []; S.stock = r.stock || []; S.bundles = r.bundles || {}; S.loaded = true; S.error = ''; build(); }
        else S.error = reason(r);
        if (S.again) { S.again = false; return refresh(); }
        render(); loadHeld();
    }
    // ---------- סחורה ששמורה להזמנה (יורם 29.12: "שייך להזמנה, איזה הזמנה?") ----------
    // השמירה רשומה לפי פרופיל, אורך וצבע, לא לפי מדף. לכן כתוב "שמור" רק כשכל המלאי הזה שמור, ואחרת כמה מתוך כמה
    async function loadHeld() {
        var r = await rpc('klil_stock_available_list'); if (!r || !r.ok) return; var by = {};
        (r.reservations || []).forEach(function (x) { if (x.status !== 'פעיל' || x.state === 'painter' || !(num(x.qty) > 0)) return; var k = [x.profile_id, num(x.length_m), x.state, x.color || ''].join('|'), m = by[k] || (by[k] = {}); m[x.order_number] = r2(num(m[x.order_number]) + num(x.qty)); });
        if (JSON.stringify(by) === JSON.stringify(S.held)) return; S.held = by; heldShow();
        // אחרי רענון ההזמנות מגיעות רגע אחרי המלאי: שמות הלקוחות נכתבים כשהם מגיעים
        var no = Object.keys(by).reduce(function (a, k) { return a.concat(Object.keys(by[k])); }, []), n = 0, t = no.some(clientOf) ? 0 : setInterval(function () { if (no.some(clientOf)) heldShow(); else if (++n < 20) return; clearInterval(t); }, 1000);
    }
    function heldShow() { var b = root() && root().querySelector('.two>.pic'); if (b && b._k) picDraw(S.look, b, S.lookMark); }
    function clientOf(no) { try { var o = ordersRepository.find(function (x) { return x.orderNumber === no; }); return o && o.businessName ? String(o.businessName).trim() : ''; } catch (e) { return ''; } }
    // bs = השורות במלאי של אותו פרופיל וצבע שמונחות על המדף
    function heldOf(bs) {
        if (!S.held) return null; var o = {}, n = 0, tot = 0, all = true;
        bs.forEach(function (b) { var m = S.held[b.key] || {}, q = 0; Object.keys(m).forEach(function (no) { o[no] = r2(num(o[no]) + m[no]); q += m[no]; }); n = r2(n + q); tot = r2(tot + b.total); if (q < b.total - 1e-9) all = false; });
        var L = Object.keys(o).sort(nat); var ln = bs.every(function (b) { return b.len === bs[0].len; }) ? bs[0].len : 0; return L.length ? { all: all, len: ln, qty: n, total: tot, orders: L.map(function (no) { return { no: no, qty: o[no] }; }) } : null;
    }
    function heldText(h, link) {
        if (!h) return ''; var one = h.orders.length === 1, name = function (x) { var c = clientOf(x.no), t = '<bdi>' + esc(x.no) + '</bdi>'; return (link ? '<a role="button" tabindex="0" class="pl" onclick="KlilWarehouse.order(\'' + jsq(x.no) + '\')">' + t + '</a>' : t) + (one ? '' : ' (' + fmt(x.qty) + ')') + (c ? ', ' + esc(c) : ''); };
        // יורם 29.12 קרא "8 מתוך 722 במלאי" ככמות שעל המדף. השריון הוא מכלל המלאי של הפרופיל, לא של מדף, וזה כתוב כך
        var n = !h.all && h.qty === 1, who = (one ? ' להזמנה ' : ' להזמנות ') + h.orders.map(name).join('; ');
        return h.all ? 'שמור' + who : (n ? 'מוט אחד שמור' : fmt(h.qty) + ' שמורים') + who + '. השריון הוא מכל ' + fmt(h.total) + ' המוטות במלאי' + (h.len ? ' באורך ' + lenText(h.len) : '') + ', לא ממדף מסוים';
    }
    function order(no) { tip(null); if (typeof viewOrderInExcelDirectly === 'function') viewOrderInExcelDirectly(no); }

    // ---------- עיצוב ----------
    function css() {
        if (document.getElementById('klilWhCss')) return;
        var s = document.createElement('style'); s.id = 'klilWhCss';
        s.textContent = [
            // אותם ערכים של מסכי הרכש (klil-purchase.js: u-btn, table, grid, klilPurDlg). הצבעים של הכפתורים באים מ-klil-admin-nav.js
            '.kwh{direction:rtl;text-align:right;color:#1f2d3d;font-size:0.88rem}',
            '#mgrTabWarehouse{flex:1 1 0%;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px;box-sizing:border-box}',
            '.kwh h3{margin:0 0 10px;color:#002060}.kwh h4{margin:10px 0 6px;color:#002060}.kwh .sub{color:#64748b;margin:0 0 10px}',
            '.kwh .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}',
            '.kwh .find{position:sticky;top:0;z-index:6;background:var(--kn-bg,#f4f7fb);padding:6px 0;margin-bottom:6px}',
            '.kwh button{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:7px 12px;font-size:0.88rem;font-weight:400;cursor:pointer;color:#0f172a;font-family:inherit}.kwh button.primary,.kwh button.klil-sr-on{font-weight:bold}',
            '.kwh button.sm{padding:4px 9px;font-size:0.8rem}',
            '.kwh .crumb{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:0 0 8px}.kwh a.pl,.kwh .crumb a{color:#174a8b;cursor:pointer;text-decoration:underline}',
            '.kwh input,.kwh select{box-sizing:border-box;padding:6px 8px;border:1px solid #94a3b8;border-radius:7px;font-size:0.9rem;font-family:inherit;background:#fff;color:#1f2d3d;max-width:100%}',
            '.kwh .find input[type=text]{flex:0 1 340px;min-width:0}.kwh label.ck{display:inline-flex;align-items:center;gap:4px;cursor:pointer}.kwh label.ck input{width:auto}',
            // טורים צמודים ברוחב קבוע: הטבלה לא נמתחת על כל החלון, ושורות שמצטיירות בגלילה לא מזיזות טורים (24.12)
            '.kwh table{table-layout:fixed;max-width:100%;border-collapse:collapse;font-size:0.86rem;background:#fff}.kwh td{overflow-wrap:anywhere}.kwh td svg{max-width:100%}',
            '.kwh th{background:#eef3f9;color:#002060;padding:7px 6px;text-align:right}.kwh td{padding:6px;border-bottom:1px solid #eef2f7;vertical-align:middle}',
            '.kwh tr.up td:not([rowspan]){border-bottom:0;padding-bottom:0}.kwh tr.bc td{padding:3px 0 6px}.kwh tr.bc div{display:flex;align-items:center;gap:0 6px;flex-wrap:wrap;padding-left:4px}.kwh tr.bc svg{flex:0 0 auto}.kwh tr.bc span{font-size:0.72rem}',
            '.kwh tr.first td{border-top:1px solid #cbd5e1}.kwh td.act button{margin:1px 0 1px 5px;overflow-wrap:normal}',
            '.kwh .d{color:#64748b;font-size:0.8rem}.kwh .box{background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:12px;margin-bottom:12px;max-width:900px;box-sizing:border-box}',
            '.kwh .err{background:#fff;border:1px solid #cbd5e1;border-radius:8px;padding:7px 10px;margin:0 0 10px}',
            '.kwh .big{font-size:1.1rem;font-weight:bold;color:#002060;margin:0 0 6px}',
            '.kwh .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px 12px;margin-bottom:10px;align-items:end}.kwh .grid label{display:flex;flex-direction:column;gap:3px;font-size:0.82rem;color:#334155;min-width:0}',
            '.kwh input[type=number]{appearance:textfield;-moz-appearance:textfield}.kwh input[type=number]::-webkit-inner-spin-button,.kwh input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}',
            '.kwh .grid.ru{grid-template-columns:125px repeat(2,minmax(0,145px))}.kwh .grid.ru>div{align-self:center}',
            '.kwh .grid input,.kwh .grid select{width:100%}.kwh .wide{grid-column:1/-1}.kwh [hidden]{display:none!important}',
            '#klilWhDlg,#klilWhNote{position:fixed;inset:0;background:rgba(15,23,42,.6);z-index:100000;display:flex;align-items:flex-start;justify-content:center;padding:4vh 14px 14px;overflow:auto}#klilWhNote{z-index:1000020;padding-top:18vh}#klilWhNote .dlg{max-width:420px}',
            '#klilWhDlg .dlg,#klilWhNote .dlg{background:#f8fafc;border-radius:12px;max-width:620px;width:100%;padding:16px;position:relative;box-sizing:border-box;box-shadow:0 20px 50px rgba(0,0,0,.3)}',
            '#klilWhDlg .x{position:absolute;top:8px;left:8px;width:34px;height:34px;min-height:34px;padding:0;border-radius:50%!important;font-size:18px;line-height:1}#klilWhDlg h3{padding-left:44px}',
            '#klilWhDlg .foot,#klilWhNote .foot{display:flex;gap:8px;margin-top:10px}#klilWhDlg .msg{margin-top:8px}',
            '.kwh .two{display:flex;gap:20px;align-items:flex-start}.kwh .two .main{flex:0 0 auto;max-width:calc(100% - 300px)}.kwh .two.by .main{max-width:none;min-width:0}.kwh .kwmap.side{flex:1 1 280px;min-width:0;max-width:900px;position:sticky;top:0;overflow-y:auto}',
            // תמונת הקנטיליבר: ברצועה שנשארה פנויה מעבר למפה. הטבלה והמפה לא זזות בשבילה (יורם 29.12)
            '.kwh .two>.pic{flex:1 1 0;min-width:0;max-width:560px;position:sticky;top:0;overflow-y:auto}.pic{color:#1f2d3d}.pic .cap{min-height:36px;margin:0 0 6px;color:#64748b;font-size:0.8rem;line-height:1.4}.pic .cap span.h{display:block;color:#002060;font-size:1rem}.pic canvas{display:block;width:100%;border-radius:10px;background:#d5d9de}',
            '.kwh .free{max-height:max(170px,min(290px,36vh));overflow-y:auto;border:1px solid #cbd5e1;border-radius:8px;margin:6px 0 10px;background:#fff}.kwh .free table{width:100%!important}.kwh .free th{position:sticky;top:0;z-index:2}.kwh .ch .bar{margin-bottom:8px}.kwh .ch .pic{margin-bottom:10px}',
            '.pic .tx{display:grid;grid-template-columns:1fr 1fr;gap:3px 12px;margin-top:8px;font-size:0.76rem;line-height:1.35}.pic .tx>div{display:flex;gap:6px;min-width:0}.pic .tx i{font-style:normal;flex:0 0 20px;color:#64748b}.pic .tx span span{display:block}.pic .tx>div[data-s]{cursor:pointer}.pic .tx .it{border-radius:3px}.pic .det:empty{display:none}.pic .det{position:relative;margin-top:8px;padding:8px 10px;background:#fff;border:1px solid #cbd5e1;border-radius:10px;font-size:0.8rem;line-height:1.45}.pic .det .p{display:flex;gap:8px;align-items:center;margin-top:4px}.pic .det .p+.p{border-top:1px solid #eef2f7;padding-top:6px;margin-top:6px}.pic .det img{flex:0 0 52px;width:52px;height:44px;object-fit:contain}.kwh .pic .det .dx{position:absolute;top:4px;left:4px;width:26px;height:26px;min-height:26px;padding:0;font-size:13px;line-height:1;border-radius:50%}.pic .tx .it:hover,.pic .tx .it:focus-visible{background:#eef4fb;outline:none}.pic .tx .on{background:#dfe9f6}.pic .for{margin-top:8px;font-size:0.8rem}.pic .for:empty{display:none}#klilWhTip{position:fixed;z-index:1000030;box-sizing:border-box;width:230px;padding:8px 10px;background:#fff;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 8px 24px rgba(15,23,42,.22);direction:rtl;text-align:right;color:#1f2d3d;font-size:0.84rem;line-height:1.4;pointer-events:none}#klilWhTip img{display:block;max-width:100%;height:96px;margin:0 auto 6px;object-fit:contain}#klilWhTip.many .p{display:flex;gap:10px;align-items:center}#klilWhTip.many .p+.p{border-top:1px solid #eef2f7;margin-top:6px;padding-top:6px}#klilWhTip.many img{flex:0 0 72px;width:72px;height:56px;margin:0}#klilWhDlg .pic .cap .h{display:none}.kwmap .bay.look>div.arms{border-color:#174a8b}.kwmap .nm[role=button]{cursor:pointer}.kwh tr.at td{background:#eef4fb}',
            '.kwmap section{margin:0 0 16px}.kwh .kwmap .sub{margin-bottom:6px}.kwmap .bays{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px 14px}',
            // קנטיליבר: שלט למעלה, שני עמודים בצדדים ומדפים ביניהם
            '.kwmap .nm{text-align:center;color:#fff;background:#174a8b;border-radius:5px 5px 0 0;padding:2px 4px;font-size:0.84rem;line-height:1.35}.kwmap .bay>div.arms{background:#fff;border:solid #9fb0c6;border-width:0 3px 3px;padding:3px 2px 0}',
            '.kwmap .sh{display:grid;grid-template-columns:13px minmax(0,1fr) 62px;gap:3px;align-items:end;height:21px;cursor:pointer;color:#1f2d3d;font-size:0.74rem;line-height:17px}.kwmap .sh:hover,.kwmap .sh.on{background:#dfe9f6}.kwmap .sh.on{outline:2px solid #174a8b}.kwmap .sh:focus-visible{outline:2px solid #174a8b}',
            '.kwmap .sh i,.kwmap .sh em{font-style:normal;white-space:nowrap;overflow:hidden}.kwmap .sh i,.kwmap .sh.free em{color:#64748b}.kwmap .sh i{text-align:center}',
            '.kwmap .sh b{display:block;height:18px;border-bottom:2px solid #7f93ad;box-sizing:border-box}.kwmap .sh s{display:block;height:100%;background:#4a7ab8;border-radius:2px 2px 0 0;text-decoration:none}',
            // חלון שגבוה מהמסך: כפתורי השמירה והסגירה נשארים לפני העיניים בגלילה
            '@media(max-height:820px) and (min-width:761px){#klilWhDlg{padding-top:12px}#klilWhDlg .foot{position:sticky;bottom:-14px;z-index:5;background:#f8fafc;padding:8px 0 12px;margin-bottom:-12px}#klilWhDlg .x{position:sticky;top:-4px;float:left;z-index:6;margin:-8px 0 0 -8px}}',
            '@media(max-width:760px){.kwmap .bays{grid-template-columns:repeat(auto-fill,minmax(160px,1fr))}.kwmap .sh{height:32px;font-size:0.82rem}.kwmap .sh b{height:26px}.kwh table.t{width:auto!important}.kwh table.t,.kwh table.t tbody,.kwh table.t tr,.kwh table.t td{display:block}.kwh table.t{background:none}.kwh table.t thead,.kwh table.t colgroup{display:none}',
            '.kwh table.t tr{background:#fff;border:1px solid #cbd5e1;border-radius:10px;margin:0 0 8px;padding:6px 10px}.kwh table.t td,.kwh table.t tr.first td{border:0;padding:3px 0}',
            '.kwh table.t td[data-l]:not(:empty)::before{content:attr(data-l) ": ";color:#64748b;font-size:0.8rem}.kwh table.t td[data-l]{display:inline-block;margin-inline-end:16px}.kwh table.t td.e{display:none}.kwh table.t td.act{padding:6px 0 4px}.kwh table.t tr.up{margin:0;border-bottom:0;border-radius:10px 10px 0 0;padding-bottom:0}.kwh table.t tr.bc{border-top:0;border-radius:0 0 10px 10px;padding-top:0}',
            '.kwh .grid.ru{grid-template-columns:1fr 1fr}.kwh .grid.ru>div{grid-column:1/-1}.kwh button{min-height:40px}#mgrTabWarehouse{padding:8px}#klilWhDlg{padding:8px 6px}#klilWhDlg .dlg{padding:12px}}'
        ].join('\n');
        document.head.appendChild(s);
    }

    // ---------- מסך ----------
    function root() { return document.getElementById('mgrTabWarehouse'); }
    function render() {
        var el = root(); if (!el) return;
        var act = document.activeElement, fid = act && el.contains(act) ? act.id : '', a = 0;
        if (fid) { try { a = act.selectionStart; } catch (e) {} }
        var h = '';
        if (S.error) h += '<div class="err">' + esc(S.error) + ' <button type="button" class="sm" onclick="KlilWarehouse.refresh()">נסה שוב</button></div>';
        if (!S.loaded) h += S.error ? '' : '<div class="sub">טוען את המחסן...</div>';
        else {
            if (S.cur && !X.by[S.cur]) S.cur = null;
            if (S.shelf && !X.by[S.shelf]) S.shelf = null;
            fitW = window.innerWidth > 760 && el.clientWidth ? el.clientWidth - 40 : 0; h += S.view === 'build' ? buildHtml() : stockHtml();
        }
        var sm = el.querySelector('.kwmap.side'), st0 = sm ? sm.scrollTop : 0;
        var pic = el.querySelector('.two>.pic'), now; el.innerHTML = h;
        if (pic && pic._x === X && (now = el.querySelector('.two>.pic')) && now.dataset.f === pic.dataset.f) now.replaceWith(pic); // מה שכבר מצויר לא מצויר שוב
        if (st0 && (sm = el.querySelector('.kwmap.side'))) sm.scrollTop = st0;
        if (S.loaded) { more(); mapMark(); if (el.querySelector('.two>.pic')) picFirst(); }
        if (fid) { var f = document.getElementById(fid); if (f) { f.focus(); try { f.setSelectionRange(a, a); } catch (e) {} } }
        if (S.view === 'stock' && S.prod && S.loaded) planPaint();
    }

    // ---------- בניית מחסן ----------
    function crumb(p) {
        var h = '<div class="crumb"><a role="button" tabindex="0" onclick="KlilWarehouse.open(0)">כל המקומות</a>';
        (p ? p.path : []).forEach(function (q, i, all) { h += '<span>‹</span>' + (i === all.length - 1 ? '<span>' + esc(label(q)) + '</span>' : '<a role="button" tabindex="0" onclick="KlilWarehouse.open(' + q.id + ')">' + esc(label(q)) + '</a>'); });
        return h + '</div>';
    }
    function countKinds(list) {
        var c = {}, o = []; list.forEach(function (p) { if (!c[p.kind]) { c[p.kind] = 0; o.push(p.kind); } c[p.kind]++; });
        return o.map(function (k) { return k + ': ' + fmt(c[k]); }).join(', ');
    }
    function allUnder(p) { var out = []; (function w(id) { kidsOf(id).forEach(function (k) { out.push(k); w(k.id); }); })(p ? p.id : 0); return out; }
    // טבלה ברוחב התוכן: לכל טור רוחב קבוע
    // fitW = כמה רוחב יש במסך כשהטבלה עומדת לבד. טבלה רחבה יותר מצטמצמת ולא יוצאת מהמסך
    var fitW = 0;
    // יורם 29.12: "קנטיליבר" ו"מדף" התחברו במחשב נייד. האותיות רחבות יותר במחשב אחד מאשר באחר, ולכן מודדים אותן במסך עצמו:
    // אף טור לא צר מהמילה הארוכה שבו (כותרת, או דוגמה של תוכן בחלק השלישי של הטור), ועוד רווח
    var wordPx = {}, wordKey = '';
    function words(list) {
        var el = root(); if (!el || !el.clientWidth) return;
        var c = getComputedStyle(el), k = c.fontFamily + c.fontSize + c.letterSpacing + window.devicePixelRatio; if (k !== wordKey) { wordKey = k; wordPx = {}; }
        list = list.filter(function (t, i) { return t && wordPx[t] === undefined && list.indexOf(t) === i; }); if (!list.length) return;
        var d = document.createElement('div'); d.className = 'kwh'; d.style.cssText = 'position:absolute;visibility:hidden;top:0;width:3000px;height:0;overflow:hidden';
        d.innerHTML = list.map(function (t) { var g = t.charAt(0) === '<' ? 'td' : 'th'; return '<table style="table-layout:auto;width:1px;max-width:none"><tr><' + g + (t.indexOf('<button') ? '' : ' class="act"') + ' style="overflow-wrap:normal">' + t + '</' + g + '></tr></table>'; }).join('');
        el.appendChild(d); Array.prototype.forEach.call(d.querySelectorAll('th,td'), function (x, i) { wordPx[list[i]] = Math.ceil(x.getBoundingClientRect().width) + 4; }); d.remove();
    }
    function least(c) { return [esc(c[0])].concat(c[2] || []).reduce(function (m, t) { return Math.max(m, wordPx[t] || 0); }, 0); }
    var BTN = { move: '<button type="button" class="sm">העבר</button>', open: '<button type="button" class="sm">פתח</button>', plan: '<button type="button" class="sm">תכנון חבילה</button>', stick: '<button type="button" class="sm">הדפס מדבקה</button>' };
    var QTY = '<span>10,000</span>', LEN = '<span style="white-space:nowrap">7.5 מ׳</span>', TONE = '<span>מטאלי GJH7887G25</span>';
    function table(cols, id) {
        cols = cols.filter(Boolean); words(cols.reduce(function (a, c) { return a.concat(esc(c[0]), c[2] || []); }, []));
        cols = cols.map(function (c) { var m = least(c); return [c[0], Math.max(c[1], m), m || 40]; });
        var sum = cols.reduce(function (a, c) { return a + c[1]; }, 0), slack = cols.reduce(function (a, c) { return a + c[1] - c[2]; }, 0);
        if (fitW && sum > fitW && slack > 0) { var f = Math.min(1, (sum - fitW) / slack); cols = cols.map(function (c) { return [c[0], Math.floor(c[1] - (c[1] - c[2]) * f)]; }); }
        return '<table class="t" style="width:' + cols.reduce(function (a, c) { return a + c[1]; }, 0) + 'px"><colgroup>' + cols.map(function (c) { return '<col style="width:' + c[1] + 'px">'; }).join('') + '</colgroup><thead><tr>' +
            cols.map(function (c) { return '<th>' + esc(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody' + (id ? ' id="' + id + '"' : '') + '>';
    }
    // שורת החיפוש קפואה בגלילה, כמו ברכש, ולידה "נקה" כשיש מה לנקות
    function find(id, key, hint, more) {
        return '<div class="bar find klil-stk-own"><input type="text" id="' + id + '" placeholder="' + hint + '" value="' + esc(S[key]) + '" oninput="KlilWarehouse.set(\'' + key + '\',this.value)">' +
            (S[key] ? '<button type="button" class="sm" onclick="KlilWarehouse.set(\'' + key + '\',\'\')">נקה</button>' : '') + (more || '') + '</div>';
    }
    function buildHtml() {
        var p = S.cur ? X.by[S.cur] : null, list = kidsOf(S.cur), all = allUnder(p), sh = p ? shelves(p).filter(function (q) { return q !== p; }) : [];
        var cap = sh.reduce(function (s, l) { return s + num(l.maxKg); }, 0), stock = p && !list.length && (X.at[p.id] || []).length;
        var h = '<h3>בניית מחסן</h3>' + (p ? crumb(p) : '');
        if (p && all.length) h += '<div class="sub">' + esc(countKinds(all)) + (cap ? '. ביחד עד ' + fmt(cap / 1000, 1) + ' טון' : '') + '.</div>';
        h += '<div class="bar">';
        if (!stock) h += '<button type="button" class="' + (p ? '' : 'primary') + '" onclick="KlilWarehouse.edit(0)">' + (p ? 'הוסף מקום' : 'הוסף מחסן') + '</button>' + (!p && X.leaves.length && S.rulesId != null ? '<button type="button" onclick="KlilWarehouse.rules()">כללי סידור</button>' : '') + (p && (!list.length || list.some(function (q) { return BOX[q.kind]; })) ? '<button type="button" class="' + (all.length ? '' : 'primary') + '" onclick="KlilWarehouse.quick()">יצירה מהירה</button>' : ''); // בקנטיליבר שכבר יש בו מדפים אין מה ליצור מהר
        if (p && sets(p).length) h += '<button type="button" onclick="KlilWarehouse.rename()">שנה את כל השמות</button>';
        if (sh.length > 1) h += '<button type="button" onclick="KlilWarehouse.sizes()">מידות לכל ' + fmt(sh.length) + ' ' + esc(many(sh)) + '</button><button type="button" onclick="KlilWarehouse.placeSticker(' + p.id + ')">הדפס מדבקות ל-' + fmt(sh.length) + ' ' + esc(many(sh)) + '</button>';
        h += '</div>';
        if (!list.length) return h + '<div class="box">' + (!p ? 'עוד לא הוגדר מחסן.' : stock ? 'יש כאן ' + fmt(qtyOf(X.at[p.id])) + ' מוטות.' : 'עוד אין כאן מקומות.') + '</div>';
        // טור של מידה מופיע רק כשיש בו משהו
        var cols = [['מוט עד', 'lengthCm', 'מטר'], ['עומק', 'depthCm', 'ס״מ'], ['גובה', 'heightCm', 'ס״מ'], ['משקל מרבי', 'maxKg', 'ק״ג']].filter(function (c) { return list.some(function (q) { return q[c[1]]; }); });
        h += table([['מקום', 190]].concat(cols.map(function (c) { return [c[0] + ' (' + c[2] + ')', c[1] === 'maxKg' ? 125 : 85]; }), [['מה יש בו', 230], ['', 230, [BTN.stick]]]));
        list.forEach(function (q) {
            var inside = allUnder(q), rows = stockIn(q), t = [], hold = holds(q);
            if (inside.length) t.push(countKinds(inside));
            if (rows.length) t.push(fmt(qtyOf(rows)) + ' מוטות'); else if (hold) t.push('ריק'); else if (!inside.length) t.push('עוד אין בו מקומות');
            var what = pathText(q) + (inside.length ? ', יחד עם ' + fmt(inside.length) + ' המקומות שבתוכו' : '');
            h += '<tr><td><b>' + esc(label(q)) + '</b>' + (q.noAdvice ? '<div class="d">לא מוצע כמקום ריק' + (q.note ? ': ' + esc(q.note) : '') + '</div>' : '') + '</td>' +
                cols.map(function (c) { return cell(c[0], c[1] === 'lengthCm' ? num(q.lengthCm) / 100 : q[c[1]]); }).join('') + '<td data-l="יש בו">' + esc(t.join('. ')) + '</td><td class="act">' +
                (hold && (rows.length || q.kind === 'מדף') ? '' : '<button type="button" class="sm" onclick="KlilWarehouse.open(' + q.id + ')">פתח</button>') + '<button type="button" class="sm" onclick="KlilWarehouse.edit(' + q.id + ')">ערוך</button>' +
                (hold ? '<button type="button" class="sm" onclick="KlilWarehouse.placeSticker(' + q.id + ')">הדפס מדבקה</button>' : '') +
                (rows.length ? '' : '<button type="button" class="sm danger" data-name="' + esc(what) + '" onclick="KlilWarehouse.del(' + q.id + ')">מחק</button>') + '</td></tr>';
        });
        return h + '</tbody></table>';
    }
    function many(list) { return list.every(function (p) { return p.kind === 'מדף'; }) ? 'מדפים' : 'מקומות'; }
    function cell(l, v) { return '<td data-l="' + l + '"' + (v ? '' : ' class="e"') + '>' + (v ? fmt(v) : '') + '</td>'; }

    // ---------- מלאי לפי מיקום ----------
    function buckets() {
        return Object.keys(X.bucket).map(function (k) { return X.bucket[k]; }).filter(function (b) { b.total = r2(b.total); b.placed = r2(b.placed); b.un = r2(b.total - b.placed); return b.total || b.placed; });
    }
    var MODES = [['profile', 'לפי פרופיל'], ['place', 'לפי מדף'], ['prod', 'תכנון חבילה']];
    // התאמה לכל המסכים (יורם 29.12: "אחד הכללים זה שאנחנו עושים התאמות לכל המסכים"): במסך רחב הטבלה, המפה והקנטיליבר זה ליד זה.
    // במחשב נייד המפה היא כפתור למעלה, והקנטיליבר נשאר ליד הטבלה. כשצר עוד יותר הטורים מצטופפים, ואף טור לא נעלם
    // DEN = כמה צפוף: 0 רגיל, 1 צפוף, 2 המקום בטור אחד
    var DEN = 0, tw = [{}, {}, {}];
    function d3(a, b, c) { return DEN === 0 ? a : DEN === 1 || c === undefined ? b : c; }
    function stockHtml() {
        DEN = 0; var el = root(), cw = el.clientWidth - 24, h, d, m, q, w, all = 0; if (S.prod || !X.leaves.length || cw < 520 || window.innerWidth <= 760) return stockMain(false);
        var room0 = fitW; fitW = 0; function at(k, side) { DEN = k; h = stockMain(side); var key = S.shelf ? 'shelf' : S.mode, t = h.match(/class="t" style="width:\d+px/g); if (t) tw[k][key] = Math.max.apply(null, t.map(function (x) { return +x.match(/\d+/)[0]; })); return tw[k][key] || [760, 640, 520][k]; }
        for (d = 0; d < 2; d++) {
            at(d, true); Object.keys(tw[d]).forEach(function (k) { all = Math.max(all, tw[d][k]); }); w = cw - all - 40; all = 0;
            if (w >= (d ? 780 : 900)) { m = w >= 1200 ? 900 : Math.round(w * 0.58); q = picH(w - m); return withMap(h, m, q); }
        }
        if (S.mode === 'map' && !S.shelf) { h = stockMain(false); q = Math.min(480, Math.round(cw * 0.36)); return q < 260 ? h : nearPic(h, cw - q - 20, q); }
        for (d = 0; d < 3; d++) { w = at(d, false); q = cw - w - 20; if (q >= [380, 300, 245][d]) return nearPic(h, w, q); }
        fitW = cw - 265; w = at(2, false); fitW = 0; if (w <= cw - 265) return nearPic(h, w, cw - w - 20); // עוד קצת צפוף, ועדיין בלי לשבור מילים
        // אין מקום לקנטיליבר ליד הטבלה: הוא נפתח בחלון בלחיצה, והטבלה בצפיפות הקטנה שנכנסת
        for (d = 0; d < 2 && at(d, false) > room0; d++); DEN = d; fitW = room0; return stockMain(false);
    }
    function stockMain(side) {
        var h = '<h3>מלאי לפי מיקום</h3>', mode = S.mode === 'map' && (side || !X.leaves.length) ? 'profile' : S.mode;
        if (S.prod) return h + prodHtml(prof(S.prod));
        if (S.shelf) return h + (S.from && S.from.nav === navGet() ? '<div class="bar"><button type="button" id="whFrom" onclick="KlilWarehouse.goFrom()">' + esc(S.from.label) + '</button></div>' : '') + shelfHtml(X.by[S.shelf]);
        h += '<div class="bar seg">' + MODES.concat(side || !X.leaves.length ? [] : [['map', 'מפת המחסן']]).map(function (m) { return '<button type="button" class="' + (mode === m[0] ? 'primary' : '') + '" aria-pressed="' + (mode === m[0]) + '" onclick="KlilWarehouse.mode(\'' + m[0] + '\')">' + m[1] + '</button>'; }).join('') + '</div>';
        if (!X.leaves.length && mode === 'place') return h + '<div class="box">עוד אין מדפים. <button type="button" class="primary" onclick="KlilAdminNav.go(\'wh-build\')">לבניית המחסן</button></div>';
        return h + (mode === 'map' ? '<div class="kwmap">' + mapHtml() + '</div>' : mode === 'prod' ? prodsHtml() : mode === 'place' ? placesHtml() : profilesHtml());
    }
    // ---------- מפת המחסן ----------
    // יורם 29.12: "להכין מפה ולראות דרך המפה הזאת בצורה ויזואלית יפה כמה מקום יש במדפים".
    // כל מדף מתמלא לפי מה שתופס בו יותר, נפח או משקל. גוון אחד לכולם: זה כמה תפוס, לא סטטוס
    function room(p) {
        var o = load(p), v = null, k = p.maxKg ? (1 - o.kg / p.maxKg) * 100 : null;
        if (!o.rows.length) return { free: 100, bar: 0, t: 'פנוי', full: 'ריק' };
        if (o.sides) v = o.sides.reduce(function (a, b) { return Math.min(a, b); });
        // בלי גודל חבילה או בלי מידות: לפי המשקל בלבד, וזה כתוב ליד המספר. מדף עם סחורה אף פעם לא נראה ריק (יורם 29.12)
        var f = v === null ? k : k === null ? v : Math.min(v, k), only = v === null && k !== null;
        var full = fmt(o.qty) + ' מוטות. נפח: ' + spaceText(p, o) + '. משקל: ' + weightText(p, o) + (o.noKg.length ? ' (חסר משקל בקטלוג)' : '');
        if (f === null) return { free: null, bar: 6, t: 'יש סחורה', full: full };
        f = Math.min(99, Math.round(f)); var fr = Math.max(0, f); return { free: fr, bar: Math.max(6, 100 - fr), kg: only, t: f < 0 ? 'מלא מדי' : f === 0 ? 'מלא' : f + '%' + (only ? ' משקל' : ''), full: full };
    }
    function mapHtml() {
        if (!X.map) X.map = kidsOf(0).map(function (w) {
            var L = shelves(w); if (!L.length) return '';
            var bays = [], by = {}, used = 0;
            L.forEach(function (p) { var k = p === w ? w.id : p.parentId; if (!by[k]) bays.push(by[k] = { p: X.by[k], L: [] }); by[k].L.push(p); if ((X.at[p.id] || []).length) used++; });
            return '<section><h4>' + esc(label(w)) + '</h4><div class="sub">' + fmt(L.length) + ' ' + many(L) + ', ' + fmt(L.length - used) + ' פנויים</div><div class="bays">' + bays.map(function (b) {
                // המדף הראשון הוא התחתון, כמו שהם עומדים
                var up = (S.rules || {}).bottom === false ? b.L : b.L.slice().reverse();
                var tap = b.p !== w; return '<div class="bay"' + (tap ? ' data-bay="' + b.p.id + '"' : '') + '><div class="nm"' + (tap ? ' role="button" tabindex="0" onclick="KlilWarehouse.look(' + b.p.id + ')"' : '') + '>' + esc(b.p === w ? label(w) : b.p.path.slice(1).map(function (q) { return q.name; }).join('-')) + '</div><div class="arms">' + up.map(function (p) {
                    var r = room(p), name = pathText(p) + ': ' + r.full;
                    return '<a role="button" tabindex="0" class="sh' + (r.full === 'ריק' ? ' free' : '') + '" data-id="' + p.id + '" title="' + esc(name) + '" aria-label="' + esc(name) + '" onclick="KlilWarehouse.shelf(' + p.id + ')"><i>' + esc(p.name) + '</i><b><s style="width:' + r.bar + '%"></s></b><em>' + r.t + '</em></a>';
                }).join('') + '</div></div>';
            }).join('') + '</div></section>';
        }).join('');
        return '<div class="sub">הכחול הוא מה שתפוס, והמספר הוא כמה נשאר. לחיצה על מדף מראה מה יש בו.' + (X.map.indexOf(' משקל</em>') > 0 ? ' "משקל" ליד המספר: אין עוד גודל חבילה, ולכן החישוב לפי המשקל בלבד.' : '') + '</div>' + X.map;
    }
    // ---------- תמונה של הקנטיליבר (יורם 29.12): מצביעים על קנטיליבר במפה, ורואים איך הסחורה שרשומה בו מונחת עליו ----------
    // פרופיל שעוד אין לו גודל חבילה מצויר לפי הערכה מהמידות שבתיאור, וזה כתוב ליד
    // תמונת הקטלוג של הפרופיל. ממנה נלקחת הצורה של כל מוט בחבילה, חוץ ממלבן ועגול שהמידה שלהם ידועה
    function picOf(id) { var im = document.querySelector('.item-row[data-id="' + id + '"] .item-img'), s = im && im.getAttribute('src') || ''; return /^data:image\/svg/i.test(s) ? '' : s; }
    function drawPack(p) {
        var b = saved(p.id), d = dims(p), t = String(p.desc || ''), a, c, n, w = p.w6, m, known = false;
        if (d) { a = Math.max(d.a, d.b); c = Math.min(d.a, d.b); }
        else { m = (t.match(/\d+(\.\d+)?/g) || []).map(Number).filter(function (v) { return v >= 20 && v <= 250; }); if (m.length) { a = Math.max.apply(null, m); c = Math.min(a, a >= 140 ? 50 : a >= 60 ? 40 : 30); known = true; } else { m = w < 2 ? [30, 20] : w < 6 ? [60, 40] : w < 12 ? [100, 40] : [120, 50]; a = m[0]; c = m[1]; } }
        n = b ? b.bars : a >= 100 ? 2 : a >= 60 && c > 25 ? 4 : 8; var g = b && b.rows && b.perRow ? [b.perRow, b.rows] : arrange(n) || [1, n]; if (!b && g[1] * c > g[0] * a) g = [g[1], g[0]];
        var lie = b && b.lie || a, st = b && b.stand || c, W = b ? num(b.w) : g[0] * lie / 10 + EXTRA, H = b ? num(b.h) : g[1] * st / 10 + EXTRA;
        lie = Math.min(lie, (W - 0.4) * 10 / g[0]); st = Math.min(st, (H - 0.4) * 10 / g[1]);
        if (st > lie) { m = st; st = lie; lie = m; } // הצד הרחב תמיד שוכב
        var th = (t.match(/[xX*×]\s*(\d(?:\.\d+)?)\s*$/) || [])[1], shape = /עגול/.test(t) ? 'round' : /זווית/.test(t) ? 'L' : /תעלה|(^|\s)[UC]\d/.test(t) ? 'U' : d && d.sure ? 'box' : /קורה|תאורה|הקפית|מסגרת|(^|\s)T|T(\s|$)|מרזב|קודקוד|פינה|עמוד/.test(t) ? 'beam' : 'box';
        return { per: n, cols: g[0], rows: g[1], lie: lie / 1000, stand: st / 1000, w: W / 100, h: H / 100, shape: shape, wall: Math.max(0.002, num(th) / 1000 || 0.0022), est: !b, dim: !!(b || d || known), src: d && d.sure || shape === 'round' ? '' : picOf(p.id) };
    }
    var RAL = { '9016': '#f1f0ea', '9010': '#f1ece1', '9005': '#101114', '7016': '#383e42', '7024': '#45494e', '8017': '#44322d', '1015': '#e6d2b5', '1013': '#e3d9c6', '9006': '#a5a8a6', '9007': '#8f8f8c', '1035': '#7c705f' };
    function paintOf(c) { var t = colorText(c), k = (t.match(/\d{4}(?!\d)/g) || []).filter(function (x) { return RAL[x]; })[0]; return { color: k ? RAL[k] : /כהה/.test(t) ? '#6b3f22' : /בהיר/.test(t) ? '#b5824a' : /עץ/.test(t) ? '#8b5a2b' : /שחור/.test(t) ? '#17181a' : '#c9ced3', kind: k === '9006' || k === '9007' || k === '1035' ? 'metal' : 'paint' }; }
    // שני צדדים (יורם 29.12): אי זוגי מימין, זוגי משמאל. 1 ו-2 על הרגליים, ומשם למעלה. גובה כל קומה לפי הרישום שלה
    function rackOf(id) {
        var c = X.by[id], L = c ? kidsOf(id).filter(holds) : [], up; if (!L.length) return null; up = (S.rules || {}).bottom === false ? L.slice().reverse() : L; var two = up.length > 1;
        return { place: c, rows: up, depth: Math.max.apply(null, up.map(function (p) { return num(p.depthCm) || 80; })) / 100, shelves: up.map(function (p, i) {
            return { level: two ? Math.floor(i / 2) : i, side: two ? i % 2 : 0, h: (num(p.heightCm) || 100) / 100, use: (usableH(p) || 80) / 100, goods: (X.at[p.id] || []).filter(function (r) { return r.qty > 0; }).map(function (r) { var g = drawPack(prof(r.b.pid)), q = r.b.state === 'raw' ? { kind: 'raw', color: '' } : paintOf(r.b.color); g.qty = Math.ceil(r.qty); g.len = r.b.len; g.kind = q.kind; g.color = q.color; g.pid = r.b.pid; g.c = tone(r.b); g.b = r.b; return g; }) };
        }) };
    }
    // הציור עצמו בקובץ נפרד, שנטען רק כשצריך תמונה (יורם: "אסור שזה יכביד על המערכת")
    var rackJs = null;
    function rackLoad() { return rackJs || (rackJs = new Promise(function (ok) { var s = document.createElement('script'); s.src = 'klil-rack.js?v=20261229_5'; s.onload = function () { ok(true); }; s.onerror = function () { rackJs = null; ok(false); }; document.head.appendChild(s); })); }
    function picHtml(h, f, top) { return '<div class="pic" role="img" data-f="' + (f || '') + '"' + (top ? ' style="max-height:' + top + 'px"' : '') + '><div class="cap"></div><canvas style="height:' + h + 'px"></canvas><div class="det"></div><div class="tx"></div><div class="for"></div></div>'; }
    // בהתחלה: הקנטיליבר של המדף הפתוח, ואחרת האחרון שהסתכלו עליו, ואחרת הראשון שיש בו סחורה. נטען אחרי שהמסך כבר מוכן
    function picFirst() {
        var m = S.shelf && X.by[S.shelf] ? S.aim && S.aim.place === S.shelf ? S.aim : { place: S.shelf } : S.look && X.by[S.look] ? S.lookMark : null, o = m ? X.by[m.place] && X.by[m.place].parentId : S.look; if (!o || !rackOf(o)) { m = null; o = X.leaves.filter(function (l) { return l.parentId && (X.at[l.id] || []).length; })[0] || X.leaves[0]; o = o && o.parentId; }
        var b = root().querySelector('.two>.pic'); if (b._x === X && b._k === picKey(o, m)) { mapLook(o); return; } if (window.KlilRack) picDraw(o, null, m); else setTimeout(function () { var e = root() && root().querySelector('.two>.pic'); if (e && !e._k) picDraw(o, null, m); }, 60);
    }
    function picKey(id, m) { return [id, m && m.place, m && m.pid, m && m.c].join('|'); }
    function mapLook(id) { var r = root(); if (!r) return; r.querySelectorAll('.kwmap .bay.look').forEach(function (b) { b.classList.remove('look'); }); var bay = r.querySelector('.kwmap .bay[data-bay="' + id + '"]'); if (bay) bay.classList.add('look'); }
    // למה הקנטיליבר מיועד, לפי כללי הסידור השמורים (יורם 29.12: "ולמטה אפשר לרשום שקנטיליבר זה מיועד למי שזה מיועד"). כלל שהשתנה משנה גם את השורה
    function meant(c) {
        if (!S.rules) return ''; if (X.forId !== S.rulesId || !X.forC) { X.forId = S.rulesId; X.forC = rulesCtx(); }
        var C = X.forC, inn = function (a) { return !!a && c.path.indexOf(a) >= 0; }, t = inn(C.long) ? ['למוטות ארוכים'] : inn(C.cust) ? ['לסחורה שחזרה מצביעה ומחכה ללקוח'] : inn(C.stor) ? ['לאחסון של מה שמעבר למדפים הקבועים'] : AREAS.filter(function (a) { return C.area[a[0]] && C.area[a[0]].indexOf(c) >= 0; }).map(function (a) { return 'ל' + a[1]; });
        if (C.quick && C.quick.indexOf(c) >= 0 && !inn(C.long)) t.push('למה שיוצא הרבה'); return t.length ? 'הקנטיליבר הזה מיועד ' + t.join(', ') + '.' : '';
    }
    // מה מונח על מדף: שורה לכל פרופיל בכל צבע
    function lots(l) { var by = {}, o = []; l.goods.forEach(function (g) { var k = g.pid + '|' + g.c; if (!by[k]) o.push(by[k] = { pid: g.pid, c: g.c, qty: 0, bs: [] }); by[k].qty += g.qty; if (by[k].bs.indexOf(g.b) < 0) by[k].bs.push(g.b); }); o.forEach(function (k) { k.held = heldOf(k.bs); }); return o; }
    // לחיצה על מדף, בציור או ברשימה: מה מונח עליו, ולאיזו הזמנה הוא שמור (יורם 29.12). לחיצה נוספת סוגרת
    function detPaint(box, d) {
        var e = box.querySelector('.det'), i = S.det ? d.rows.findIndex(function (p) { return p.id === S.det; }) : -1; if (!e) return; if (i < 0 || box.closest('.ch')) { e.innerHTML = ''; return; }
        var L = []; lots(d.shelves[i]).forEach(function (k) { k.bs.forEach(function (b) { L.push({ pid: k.pid, c: k.c, b: b, qty: d.shelves[i].goods.reduce(function (s, g) { return s + (g.b === b ? g.qty : 0); }, 0), held: heldOf([b]) }); }); });
        e.innerHTML = '<button type="button" class="dx" aria-label="סגור" title="סגור" onclick="KlilWarehouse.det(0)">✕</button><b>מדף ' + esc(d.rows[i].name) + '</b>' + (L.length ? L.map(function (k) { var p = prof(k.pid), im = document.querySelector('.item-row[data-id="' + p.id + '"] .item-img'), src = im && im.getAttribute('src') || ''; return '<div class="p">' + (src ? '<img alt="" decoding="async" src="' + esc(src) + '" onerror="this.remove()">' : '') + '<div><bdi>' + esc(pName(p)) + '</bdi> ' + esc(p.desc) + ', ' + lenText(k.b.len) + ', ' + esc(k.c) + '<br>על המדף: ' + fmt(k.qty) + ' מוטות.<br>' + (k.held ? heldText(k.held, true) : 'אין שריון') + '.</div></div>'; }).join('') : '<div>פנוי</div>');
    }
    function det(id) { S.det = id && S.det !== id ? id : null; tip(null); document.querySelectorAll('.pic').forEach(function (b) { var d = b.closest('.ch') ? null : rackOf(S.look); if (d) detPaint(b, d); }); var e = S.det && document.querySelector('.pic .det'); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'nearest' }); }
    // mark = { place, pid, c }: המדף, ואם צריך גם הפרופיל והצבע שמסומנים עליו
    function picDraw(id, box, mark) {
        box = box || (root() && root().querySelector('.two>.pic')); if (!box || !id) return Promise.resolve(false); var d = rackOf(id); if (!d) return Promise.resolve(false); S.look = id; S.lookMark = mark || null; box._x = X; box._k = picKey(id, mark);
        var est = false, all = 0, at = -1, list = d.shelves.map(function (l, i) {
            var o = lots(l); l.goods.forEach(function (g) { var k = o.filter(function (q) { return q.pid === g.pid && q.c === g.c; })[0]; g.tag = k.held && k.held.all ? k.held.orders.map(function (x) { return x.no; }).join(', ') : ''; all += g.qty; if (g.est) est = true; }); if (mark && d.rows[i].id === mark.place) at = i;
            // יורם 29.12: שורה קצרה, פרופיל וכמות. הצבע נכתב רק כשהסחורה צבועה, והשריון נפתח בלחיצה על המדף
            return { o: o, h: '<i>' + esc(d.rows[i].name) + '</i><span>' + (o.length ? o.slice(0, 3).map(function (k, n) { return '<span class="it" role="button" tabindex="0" data-p="' + esc(k.pid) + '" data-s="' + i + '" data-n="' + n + '"><bdi>' + esc(pName(prof(k.pid))) + '</bdi> ' + fmt(k.qty) + (k.bs[0].state === 'raw' ? '' : ', ' + esc(k.c)) + '</span>'; }).join('') + (o.length > 3 ? '<span>ועוד ' + (o.length - 3) + '</span>' : '') : 'פנוי') + '</span>' };
        });
        var cap = '<span class="h">' + esc(pathText(d.place)) + '</span>', pid = mark && mark.pid;
        if (at >= 0 && pid !== undefined) {
            // כל שאר המקומות של אותו פרופיל, בלחיצה
            var more = []; Object.keys(X.bucket).forEach(function (k) { var b = X.bucket[k]; if (b.pid === String(pid) && (mark.c === undefined || tone(b) === mark.c)) b.rows.forEach(function (r) { if (r.place !== mark.place && r.qty > 0 && more.indexOf(r.place) < 0) more.push(r.place); }); }); more.sort(function (a, b) { return X.by[a].order - X.by[b].order; });
            cap += esc(pName(prof(pid))) + ' במדף ' + esc(d.rows[at].name) + ', ' + fmt(list[at].o.reduce(function (s, k) { return s + (k.pid === String(pid) && (mark.c === undefined || k.c === mark.c) ? k.qty : 0); }, 0)) + ' מוטות' + (mark.c ? ', ' + esc(mark.c) : '') + (more.length ? '. נמצא גם ב-' + more.slice(0, 6).map(function (q) { return '<a role="button" tabindex="0" class="pl" onclick="KlilWarehouse.onMap(' + q + ',\'' + jsq(pid) + '\'' + (mark.c === undefined ? '' : ',\'' + jsq(mark.c) + '\'') + ')">' + esc(shortName(X.by[q])) + '</a>'; }).join(', ') + (more.length > 6 ? ' ועוד ' + (more.length - 6) : '') : '');
        } else cap += at >= 0 ? 'מדף ' + esc(d.rows[at].name) + ', ' + (list[at].o.length ? fmt(list[at].o.reduce(function (s, k) { return s + k.qty; }, 0)) + ' מוטות' : 'פנוי') : all ? fmt(all) + ' מוטות' : 'כל המדפים פנויים';
        box.querySelector('.cap').innerHTML = cap + (est ? '. גודל החבילות לפי הערכה' : ''); box.setAttribute('aria-label', pathText(d.place) + ', ' + fmt(all) + ' מוטות');
        // הרשימה מסודרת כמו הקנטיליבר: הקומה העליונה למעלה, אי זוגי מימין
        var tx = '', lv = d.shelves[d.shelves.length - 1].level; for (; lv >= 0; lv--) [0, 1].forEach(function (sd) { var i = d.shelves.findIndex(function (l) { return l.level === lv && l.side === sd; }); tx += '<div' + (i < 0 ? '' : ' data-s="' + i + '"') + (i === at && i >= 0 ? ' class="on"' : '') + '>' + (i < 0 ? '' : list[i].h) + '</div>'; }); box.querySelector('.tx').innerHTML = tx; if (S.det && !d.rows.some(function (p) { return p.id === S.det; })) S.det = null; detPaint(box, d); box.querySelector('.for').textContent = meant(d.place);
        mapLook(id);
        return rackLoad().then(function (ok) { if (!ok || box._k !== picKey(id, mark)) return false; 
            var R = window.KlilRack, ask = [], late = false, show = function () { return box._k !== picKey(id, mark) ? false : R.show(box.querySelector('canvas'), d, { letter: d.place.name, nums: d.rows.map(function (p) { return p.name; }), mark: at >= 0 ? { shelf: at, pid: pid, c: mark.c } : null }); };
            d.shelves.forEach(function (l) { l.goods.forEach(function (g) { if (g.src && !(g.src in R.shapes) && ask.indexOf(g.src) < 0) ask.push(g.src); }); }); if (!ask.length) return show();
            // בפעם הראשונה מחכים רגע לצורות. מה שמתעכב מצטרף כשהוא מגיע, והתמונה לא מחכה לו
            var all = Promise.all(ask.map(R.shape)); all.then(function () { if (late) show(); });
            return Promise.race([all, new Promise(function (ok) { setTimeout(function () { late = true; ok(); }, 350); })]).then(show); });
    }
    // מצביעים על שם של קנטיליבר במפה: כולו. על מדף שלו במפה: אותו מדף מואר בתמונה (יורם 29.12). על שורה של פרופיל או מדף בטבלה: הקנטיליבר שלו, והמקום מסומן
    var hoverT = 0;
    function point(e) {
        var t = e.target, b = t.closest && (t.closest('.two .bay[data-bay]') || t.closest('.kwh .two tr[data-at]')); if (!b) return null;
        if (b.dataset.bay) { var h = t.closest('.sh[data-id]'); return { id: Number(b.dataset.bay), m: h ? { place: Number(h.dataset.id) } : null }; } var p = X && X.by[b.dataset.at]; return p && p.parentId ? { id: p.parentId, m: { place: p.id, pid: b.dataset.pid, c: b.dataset.c } } : null;
    }
    document.addEventListener('mouseover', function (e) { var q = point(e); clearTimeout(hoverT); if (!q) return; if (picKey(q.id, q.m) !== picKey(S.look, S.lookMark)) hoverT = setTimeout(function () { picDraw(q.id, null, q.m); }, 90); });
    document.addEventListener('focusin', function (e) { if (e.target.matches && !e.target.matches(':focus-visible')) return; var q = point(e); if (q && picKey(q.id, q.m) !== picKey(S.look, S.lookMark)) picDraw(q.id, null, q.m); });
    // עומדים על מק״ט ברשימה שמתחת לתמונה, או על מדף בתמונה עצמה: התיאור והתמונה מהקטלוג. בטלפון בנגיעה
    // (יורם 29.12: "אני לא יכול לדעת מה זה המק״ט", "כשאני עומד על המדף, גם אז הוא נותן לי את התיאור של הפרופיל")
    // key = על מה עומדים, a = המקום שלו במסך, out = הקצה של התמונה כשההסבר עומד לידה
    function tip(key, goods, a, out) {
        var o = document.getElementById('klilWhTip'); if (!key) { if (o) o.remove(); return; } if (o && o._k === key) return; if (o) o.remove(); if (!goods.length) return;
        o = document.createElement('div'); o.id = 'klilWhTip'; o._k = key; o.setAttribute('role', 'tooltip'); if (goods.length > 1) o.className = 'many';
        o.innerHTML = goods.slice(0, 4).map(function (k) { var p = prof(k.pid), im = document.querySelector('.item-row[data-id="' + p.id + '"] .item-img'), src = im && im.getAttribute('src') || ''; return '<div class="p">' + (src ? '<img alt="" decoding="async" src="' + esc(src) + '" onerror="this.remove()">' : '') + '<div><b><bdi>' + esc(pName(p)) + '</bdi></b><br>' + esc(p.desc || 'אין תיאור בקטלוג') + '<br>' + esc(k.c) + ', על המדף ' + fmt(k.qty) + ' מוטות' + (k.held ? '<br><b>' + heldText(k.held) + '</b>' : '') + '</div></div>'; }).join('') + (goods.length > 4 ? '<div>ועוד ' + (goods.length - 4) + '</div>' : '');
        document.body.appendChild(o); var b = o.getBoundingClientRect(), x = a.left + a.width / 2 - b.width / 2, y = a.top - b.height - 6;
        if (out && out.right + 8 + b.width < window.innerWidth) { x = out.right + 8; y = a.top; } else if (y < 8) y = a.bottom + 6;
        o.style.left = Math.max(8, Math.min(window.innerWidth - b.width - 8, x)) + 'px'; o.style.top = Math.max(8, Math.min(window.innerHeight - b.height - 8, y)) + 'px';
    }
    function tipAt(e) {
        var t = e.target, box = t.closest && t.closest('.pic'), it = box && t.closest('.tx .it'), c, z, i, d;
        if (box && e.type === 'click' && (c = t.closest('.tx>div[data-s]'))) { d = rackOf(S.look); d = d && d.rows[c.dataset.s]; return d && (t.closest('.ch') ? choseTo('take', d.id) : det(d.id)); }
        if (it) { d = rackOf(S.look); return tip('it' + box._k + it.dataset.s + '|' + it.dataset.n, d ? lots(d.shelves[it.dataset.s]).slice(it.dataset.n).slice(0, 1) : [], it.getBoundingClientRect()); }
        if (!box || t.tagName !== 'CANVAS' || !t._zones || e.type === 'focusin') return tip(null);
        c = t.getBoundingClientRect(); i = t._zones.findIndex(function (q) { var x = e.clientX - c.left, y = e.clientY - c.top; return x >= q.l && x <= q.r && y >= q.t && y <= q.b; }); d = i >= 0 && rackOf(S.look); if (!d || !d.rows[i]) return tip(null);
        if (e.type === 'click' && S.dlg && S.dlg.ch && S.dlg.ch.show && t.closest('.ch')) return choseTo('take', d.rows[i].id); // בחלון ההעברה לחיצה על מדף בציור בוחרת אותו
        z = t._zones[i]; t.style.cursor = 'pointer'; if (e.type === 'click') return det(d.rows[i].id); // לחיצה על מדף, גם על התווית של ההזמנה, פותחת את השריון, ומשם את ההזמנה
        tip('sh' + d.rows[i].id, lots(d.shelves[i]), { left: c.left + z.l, top: c.top + z.t, bottom: c.top + z.b, width: z.r - z.l }, c); if (!S.lookMark || S.lookMark.place !== d.rows[i].id) picDraw(S.look, box, { place: d.rows[i].id });
    }
    ['mouseover', 'mousemove', 'focusin', 'click'].forEach(function (n) { document.addEventListener(n, function (e) { if (document.getElementById('klilWhTip') || e.target.closest && e.target.closest('.pic')) tipAt(e); }); });
    document.addEventListener('scroll', function () { tip(null); }, true);
    // בטלפון, ובמחשב בלי רצועה פנויה: לחיצה על שם הקנטיליבר פותחת את התמונה
    function look(id, mark) { var el = root(); if (el && el.querySelector('.two>.pic')) return picDraw(id, null, mark); if (!rackOf(id)) return; openDlg({ kind: 'look', always: true }, '<h3>' + esc(pathText(X.by[id])) + '</h3>' + picHtml(Math.round(Math.min(window.innerHeight * 0.66, 760)))); return picDraw(id, dlgEl().querySelector('.pic'), mark); }
    // לחיצה על מקום של פרופיל: המפה מגיעה למדף ומסמנת אותו, והתמונה נפתחת עליו
    function onMap(id, pid, c) {
        var p = X.by[id]; if (!p) return; var side = root().querySelector('.kwmap.side'), m = { place: id, pid: pid === '' ? undefined : pid, c: c };
        if (!side) { if (S.dlg && S.dlg.kind === 'look') shut(); if (S.mode !== 'map' || S.shelf || S.prod) go(function () { S.mode = 'map'; S.shelf = null; S.prod = null; }); }
        S.pin = id; mapMark(); return p.parentId && look(p.parentId, m);
    }

    // גובה הציור: במסך נמוך הוא נשאר גדול מספיק, והרשימה שמתחתיו נגללת
    function picH(w) { var h = root().clientHeight; return Math.round(Math.max(Math.min(320, h - 110), Math.min(h - 230, 760, w * 1.8), 200)); }
    function top0() { return Math.max(300, root().clientHeight - 24); }
    function key0(q) { return q + 'x' + root().clientWidth + 'x' + DEN; }
    function withMap(h, m, q) {
        return '<div class="two"><div class="main">' + h + '</div><div class="kwmap side" style="flex:0 1 ' + m + 'px;max-height:' + top0() + 'px"><h3>מפת המחסן</h3>' + mapHtml() + '</div>' + picHtml(q, key0(q), top0()) + '</div>';
    }
    function nearPic(h, w, p) { var q = picH(p); return '<div class="two by"><div class="main" style="flex:0 0 ' + w + 'px">' + h + '</div>' + picHtml(q, key0(q) + (S.mode === 'map' && !S.shelf), top0()) + '</div>'; }
    function mapMark() {
        var el = root(), id = S.shelf || S.pin, o; if (!el) return; el.querySelectorAll('.kwmap .sh.on').forEach(function (e) { e.classList.remove('on'); }); if (!id || !(o = el.querySelector('.kwmap [data-id="' + id + '"]'))) return;
        o.classList.add('on'); var m = o.closest('.side') || el, a = o.getBoundingClientRect(), b = m.getBoundingClientRect(); if (a.top < b.top || a.bottom > b.bottom) m.scrollTop += a.top - b.top - b.height / 2;
    }
    function profilesHtml() {
        var bs = buckets(), tot = 0, un = 0, by = {}, divs = {};
        bs.forEach(function (b) { var p = prof(b.pid); (by[b.pid] || (by[b.pid] = { p: p, b: [] })).b.push(b); divs[p.div] = 1; });
        // פרגולות וסיסטמות לא מתערבבות: רשימה אחת בכל פעם
        var dk = Object.keys(divs).sort(function (a, b) { return (a === 'pergola' ? 0 : 1) - (b === 'pergola' ? 0 : 1) || nat(a, b); });
        if (dk.indexOf(S.div) < 0) S.div = dk[0] || '';
        var q = typed(S.pq); if (scans()[q]) Object.keys(by).some(function (k) { if (String(by[k].p.code).toLowerCase() !== q && !by[k].b.some(function (b) { return codeOf(b).toLowerCase() === q; })) return false; S.div = by[k].p.div; return true; }); // סריקה מביאה את הפרופיל גם אם הוא בתחום השני
        var list = Object.keys(by).map(function (k) { return by[k]; }).filter(function (g) { return g.p.div === S.div; });
        list.forEach(function (g) { g.b.forEach(function (b) { tot += Math.max(0, b.total); un += Math.max(0, b.un); }); });
        list = list.filter(function (g) {
            if (q) g.b = g.b.filter(function (b) { return rowHit(b, q); });
            return g.b.length && (!S.unplacedOnly || g.b.some(function (b) { return b.un; }));
        }).sort(function (a, b) { return nat(pName(a.p), pName(b.p)); });
        var h = '';
        if (dk.length > 1) h += '<div class="bar seg">' + dk.map(function (d) { return '<button type="button" class="sm ' + (S.div === d ? 'primary' : '') + '" onclick="KlilWarehouse.set(\'div\',\'' + esc(d) + '\')">' + esc(divName(d)) + '</button>'; }).join('') + '</div>';
        h += '<div class="sub">' + fmt(tot) + ' מוטות במחסן, מהם ' + fmt(un) + ' ללא מיקום.' + (X.leaves.length ? '' : ' <a role="button" tabindex="0" class="pl" onclick="KlilAdminNav.go(\'wh-build\')">לבניית המחסן</a>') + '</div>';
        h += find('whPq', 'pq', 'מק״ט, תיאור או צבע', '<label class="ck"><input type="checkbox" id="whUn" ' + (S.unplacedOnly ? 'checked' : '') + ' onchange="KlilWarehouse.set(\'unplacedOnly\',this.checked)">רק ללא מיקום</label>');
        if (!list.length) return h + '<div class="box">לא נמצאו פרופילים.</div>';
        var cols = X.cols, den = DEN;
        h += table([['פרופיל', d3(186, 160, 152)]].concat(placeHead()), 'whBody') + '</tbody></table>';
        S.list = { items: list, cols: (den > 1 ? 1 : cols.length) + 5 + (X.sided ? 1 : 0), row: groupRows };
        return h;
    }
    // כל המקומות של פרופיל אחד
    // השם הארוך ביותר בסוג המקום הזה, כדי שגם מתחת לכותרת לא תישבר מילה
    function longName(c) { var t = ''; S.places.forEach(function (p) { if (p.kind === c) String(p.name).split(/\s+/).forEach(function (w) { if (w.length > t.length && w.length < 13) t = w; }); }); return t ? ['<span>' + esc(t) + '</span>'] : []; }
    function placeHead(one) { return [['אורך', d3(52, 48), [LEN]], ['גימור', d3(124, 98, 92), [TONE]]].concat(DEN > 1 && X.cols.length ? [['מקום', 96]] : X.cols.length || X.sided ? X.cols.map(function (c) { return [c, d3(68, 65), longName(c)]; }) : [['מקום', 130]], [X.sided && ['צד', 38], ['מוטות', d3(54, 52), [QTY]], ['', d3(158, 104), [BTN.move, one ? BTN.stick : BTN.plan]]]); }
    function groupRows(g) {
        var out = '', first = true, cols = X.cols, one = S.prod === g.p.id;
        g.b.sort(function (a, b) { return a.len - b.len || nat(a.state, b.state) * -1 || nat(a.color, b.color); }).forEach(function (b) {
            var rows = b.rows.slice().sort(function (r, s) { return X.by[r.place].order - X.by[s.place].order || r.side - s.side; }).map(function (r) { return { r: r, pl: X.by[r.place] }; });
            if (b.un) rows.push({ un: true });
            rows.forEach(function (o, i) {
                var act = '', mid;
                // הברקוד בשורה משלו, מתחת לאורך, לגימור ולמקום: כך הוא נשאר ברוחב מלא וקריא לסורק גם במחשב נייד
                var code = codeOf(b), two = code ? ' rowspan="2"' : '', at = o.un ? '' : ' data-at="' + o.pl.id + '" data-pid="' + esc(b.pid) + '" data-c="' + esc(tone(b)) + '"';
                out += '<tr class="' + (first ? 'first' : '') + (code ? ' up' : '') + '"' + at + '>' + (one ? '' : '<td' + two + (first ? '' : ' class="d"') + '>' + (first ? '<b>' + esc(pName(g.p)) + '</b> ' : esc(pName(g.p)) + ' ') + '<span class="d">' + esc(g.p.desc) + '</span>' + (code || !first ? '' : '<div class="d">אין מק״ט, ולכן אין ברקוד</div>') + '</td>') +
                    '<td data-l="אורך">' + lenText(b.len) + '</td><td data-l="גימור">' + esc(stateText(b.state, b.color)) + '</td>';
                if (o.un) {
                    var t = b.un > 0 ? 'ללא מיקום' : b.placed > 0 ? 'במקומות רשומים ' + fmt(-b.un) + ' יותר ממה שיש במלאי. צריך להוריד אותם מהמדף שממנו יצאו' : 'יתרה שלילית במלאי. צריך ספירה';
                    mid = '<td colspan="' + ((DEN > 1 ? 1 : cols.length) + (X.sided ? 1 : 0) || 1) + '">' + t + '</td>';
                    if (b.un > 0 && X.leaves.length) act = '<button type="button" class="sm" onclick="KlilWarehouse.move(\'' + jsq(b.key) + '\',0,0)">שים במקום</button>';
                    out += mid + '<td data-l="מוטות">' + signed(b.un) + '</td>';
                } else {
                    out += placeCells(o.pl, b.pid, tone(b)) + sideCell(o.pl, o.r.side) + '<td data-l="מוטות">' + fmt(o.r.qty) + '</td>';
                    act = '<button type="button" class="sm" onclick="KlilWarehouse.move(\'' + jsq(b.key) + '\',' + o.pl.id + ',' + o.r.side + ')">העבר</button>';
                }
                if (first && !one) act += '<button type="button" class="sm" onclick="KlilWarehouse.prod(\'' + jsq(g.p.id) + '\')">תכנון חבילה</button>';
                if (one && code) act += '<button type="button" class="sm" onclick="KlilWarehouse.sticker(\'' + jsq(b.key) + '\')">הדפס מדבקה</button>';
                out += '<td class="act"' + two + '>' + act + '</td></tr>';
                if (code) out += '<tr class="bc"' + at + '><td colspan="' + ((DEN > 1 ? 1 : cols.length || 1) + 3 + (X.sided ? 1 : 0)) + '"><div>' + barcode(code, '26px', '1px') + '<span class="d" dir="ltr">' + esc(code) + '</span></div></td></tr>';
                first = false;
            });
        });
        return out;
    }
    function sideCell(p, side) { return X.sided ? '<td data-l="צד"' + (p.barsInLength > 1 ? '' : ' class="e"') + '>' + (p.barsInLength > 1 ? SIDES[side - 1] : '') + '</td>' : ''; }
    function prodLink(p) { return '<a role="button" tabindex="0" class="pl" onclick="KlilWarehouse.prod(\'' + jsq(p.id) + '\')">' + esc(pName(p)) + '</a>'; }
    function divName(d) { if (d === 'pergola') return 'פרגולות'; if (d === 'windows') return 'סיסטמות'; try { return window.KlilDivisions.label(d) || d; } catch (e) { return d; } }
    function jsq(s) { return esc(String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")); }
    // המקום של פרופיל הוא קישור: הוא מראה אותו במפה (יורם 29.12: "אפשרות ללחוץ על N, והוא יראה לי את זה במפה")
    function placeCells(p, pid, c0) {
        if (DEN > 1 && X.cols.length) return '<td data-l="מקום">' + (pid === undefined ? esc(oneName(p)) : '<a role="button" tabindex="0" class="pl" onclick="KlilWarehouse.onMap(' + p.id + ',\'' + jsq(pid) + '\',\'' + jsq(c0) + '\')">' + esc(oneName(p)) + '</a>') + '</td>';
        return X.cols.map(function (c) {
            var t = p.path.filter(function (q) { return q.kind === c; }).map(function (q) { return q.name; }).join(' / ');
            return '<td data-l="' + esc(c) + '"' + (t ? '' : ' class="e"') + '>' + (t && pid !== undefined ? '<a role="button" tabindex="0" class="pl" onclick="KlilWarehouse.onMap(' + p.id + ',\'' + jsq(pid) + '\',\'' + jsq(c0) + '\')">' + esc(t) + '</a>' : esc(t)) + '</td>';
        }).join('');
    }
    function placesHtml() {
        // "קנטיליבר 3 מדף 12": כל מילה שהיא סוג של מקום פותחת חלק, והמספר שאחריה שייך רק לה
        var q = typed(S.q), parts = [], shut = {}, shutN = 0, kinds = X.cols.map(function (c) { return c.toLowerCase(); });
        q.split(/[\s,·]+/).filter(Boolean).forEach(function (w) { if (kinds.indexOf(w) >= 0 || !parts.length || !parts[parts.length - 1].kind) parts.push(kinds.indexOf(w) >= 0 ? { kind: w, name: '' } : { kind: '', name: w }); else { var l = parts[parts.length - 1]; l.name = (l.name + ' ' + w).trim(); } });
        var list = X.leaves.filter(function (p) {
            var rows = X.at[p.id] || [];
            if (S.emptyOnly) {
                if (rows.length) return false;
                if (p.shut) { shutN++; shut[p.shut.id] = p.shut; return false; }
            }
            if (!q) return true;
            if (p.code.toLowerCase() === q) return true;
            if (parts.every(function (s) { return p.path.some(function (x) { return (!s.kind || x.kind.toLowerCase() === s.kind) && (!s.name || x.name.toLowerCase() === s.name); }); })) return true;
            return rows.some(function (r) { return rowHit(r.b, q); });
        });
        var full = X.leaves.filter(function (p) { return (X.at[p.id] || []).length; }).length;
        var h = '<div class="sub">' + fmt(X.leaves.length) + ' ' + many(X.leaves) + ', ' + fmt(full) + ' עם סחורה, ' + fmt(X.leaves.length - full) + ' ריקים.</div>' +
            find('whQ', 'q', 'קנטיליבר 3 מדף 12, מק״ט או צבע', '<label class="ck"><input type="checkbox" id="whEm" ' + (S.emptyOnly ? 'checked' : '') + ' onchange="KlilWarehouse.set(\'emptyOnly\',this.checked)">רק ריקים</label>');
        if (shutN) h += '<div class="sub">' + fmt(shutN) + ' מקומות ריקים לא מוצעים: ' + esc(Object.keys(shut).map(function (k) { return pathText(shut[k]) + (shut[k].note ? ' (' + shut[k].note + ')' : ''); }).join(', ')) + '.</div>';
        if (!list.length) return h + '<div class="box">לא נמצאו מקומות.</div>';
        h += table((DEN > 1 ? [['מקום', 104]] : X.cols.map(function (c) { return [c, d3(72, 62), longName(c)]; })).concat([['מה יש', d3(230, 170, 150)], ['משקל', d3(205, 130, 120)], ['נפח', d3(200, 130, 110)], ['', 62, [BTN.open]]]), 'whBody') + '</tbody></table>';
        S.list = { items: list, cols: (DEN > 1 ? 1 : X.cols.length) + 4, row: function (p) {
            var o = load(p), ids = {}; o.rows.forEach(function (r) { ids[r.b.pid] = 1; });
            var tones = {}; o.rows.forEach(function (r) { var c = tone(r.b); tones[c] = 1; ids[r.b.pid + '|' + c] = c; delete ids[r.b.pid]; }); var one = Object.keys(tones).length === 1;
            var names = Object.keys(ids).map(function (k) { return pName(prof(k.split('|')[0])) + (one ? '' : ' ' + ids[k]); });
            var what = !names.length ? 'ריק' : fmt(o.qty) + ' מוטות' + (one ? ' ' + Object.keys(tones)[0] : '') + ': ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ' ועוד ' + (names.length - 3) : '');
            return '<tr data-at="' + p.id + '">' + placeCells(p) + '<td data-l="יש">' + esc(what) + '</td><td data-l="משקל">' + esc(weightText(p, o)) + '</td><td data-l="נפח">' + esc(o.rows.length ? spaceText(p, o) : 'פנוי') + '</td>' +
                '<td class="act"><button type="button" class="sm" onclick="KlilWarehouse.shelf(' + p.id + ')">פתח</button></td></tr>';
        } };
        return h;
    }
    function shelfHtml(p) {
        var o = load(p), h = '<div class="big">' + esc(pathText(p)) + '</div><div class="box"><div>משקל: ' + esc(weightText(p, o)) + '</div><div>נפח: ' + esc(spaceText(p, o)) + '</div>';
        if (o.noKg.length) h += '<div class="d">אין משקל בקטלוג: ' + esc(o.noKg.join(', ')) + '. המשקל האמיתי גבוה יותר.</div>';
        if (o.noBundle.length && num(p.depthCm) > 0) h += '<div class="d">כדי לדעת כמה נפח נשאר צריך תכנון חבילה: ' + o.noBundle.map(function (id) { return '<button type="button" class="sm" onclick="KlilWarehouse.prod(\'' + jsq(id) + '\')">' + esc(pName(prof(id))) + '</button>'; }).join(' ') + '</div>';
        if (o.sides && o.guess.length) h += '<div class="d">הנפח מחושב לפי הצעה שעוד לא אושרה: ' + o.guess.map(function (id) { return prodLink(prof(id)); }).join(', ') + '</div>';
        if (p.shut) h += '<div class="d">לא מוצע כמקום ריק: ' + esc(p.shut.note || label(p.shut)) + '</div>';
        h += '</div><div class="bar"><button type="button" class="primary" onclick="KlilWarehouse.put()">שים כאן סחורה</button></div>';
        if (!o.rows.length) return h + '<div class="box">המקום ריק.</div>';
        h += table([['פרופיל', d3(260, 180, 150)], ['אורך', d3(60, 50), [LEN]], ['גימור', d3(120, 100, 92), [TONE]], X.sided && ['צד', 38], ['מוטות', d3(65, 54), [QTY]], ['משקל (ק״ג)', d3(85, 66)], ['', d3(175, 112), [BTN.move, BTN.stick]]]);
        o.rows.slice().sort(function (a, b) { return a.side - b.side || nat(pName(prof(a.b.pid)), pName(prof(b.b.pid))); }).forEach(function (r) {
            var pr = prof(r.b.pid), aim = S.aim && S.aim.place === p.id && S.aim.pid === r.b.pid && (S.aim.c === undefined || S.aim.c === tone(r.b));
            h += '<tr' + (aim ? ' class="at"' : '') + '><td><b>' + esc(pName(pr)) + '</b> <span class="d">' + esc(pr.desc) + '</span></td><td data-l="אורך">' + lenText(r.b.len) + '</td><td data-l="גימור">' + esc(stateText(r.b.state, r.b.color)) + '</td>' +
                sideCell(p, r.side) + '<td data-l="מוטות">' + fmt(r.qty) + '</td><td data-l="משקל">' + (pr.w6 ? fmt(r.qty * barKg(pr, r.b.len), 0) : 'אין משקל') + '</td>' +
                '<td class="act"><button type="button" class="sm" onclick="KlilWarehouse.move(\'' + jsq(r.b.key) + '\',' + p.id + ',' + r.side + ')">העבר</button>' + (pr.code ? '<button type="button" class="sm" onclick="KlilWarehouse.sticker(\'' + jsq(r.b.key) + '\')">הדפס מדבקה</button>' : '') + '</td></tr>';
        });
        return h + '</tbody></table>';
    }

    // ציור בחלקים, כמו במסך המלאי: 80 ראשונים, והשאר בגלילה
    function more() {
        var L = S.list, tb = document.getElementById('whBody');
        if (!L || !tb) { S.list = null; return; }
        if (!L.n) { L.n = 0; add(Math.max(CHUNK, Math.min(S.drawn || 0, L.items.length))); }
        function add(k) {
            var old = document.getElementById('whMore'); if (old) old.remove();
            var end = Math.min(L.items.length, L.n + k), h = '';
            for (var i = L.n; i < end; i++) h += L.row(L.items[i]);
            tb.insertAdjacentHTML('beforeend', h); L.n = end; S.drawn = end;
            if (end >= L.items.length) return;
            tb.insertAdjacentHTML('beforeend', '<tr id="whMore"><td colspan="' + L.cols + '" style="text-align:center">מוצגים ' + fmt(end) + ' מתוך ' + fmt(L.items.length) + '. <button type="button" class="sm">הצג עוד</button></td></tr>');
            var tr = document.getElementById('whMore');
            tr.querySelector('button').onclick = function () { add(CHUNK); };
            if ('IntersectionObserver' in window) {
                var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); if (tr.isConnected) add(CHUNK); } }, { rootMargin: '600px 0px' });
                io.observe(tr);
            }
        }
    }

    // ---------- מחשבון חבילות ----------
    function shelfTypes() {
        var m = {}, o = [];
        X.leaves.forEach(function (p) {
            if (!(num(p.depthCm) > 0 && usableH(p) > 0) && !p.maxKg) return;
            var k = [p.lengthCm, p.depthCm, p.heightCm, p.liftCm, p.maxKg, p.barsInLength].join('|');
            if (!m[k]) { m[k] = { k: k, p: p, n: 0 }; o.push(m[k]); } m[k].n++;
        });
        return o.sort(function (a, b) { return b.n - a.n; });
    }
    // כמה חבילות נכנסות: לפי מקום, לפי משקל, והקטן מביניהם
    function fit(p, len, b, kgBar) {
        var o = { deep: 0, high: 0, rows: p.barsInLength || 1, space: null, weight: null, best: null, first: '' };
        if (num(p.depthCm) > 0 && usableH(p) > 0) {
            if (p.lengthCm) o.rows = Math.min(o.rows, Math.floor(num(p.lengthCm) / (slotLen(len) * 100) + 1e-9));
            o.deep = Math.floor(num(p.depthCm) / b.w + 1e-9); o.high = Math.floor(usableH(p) / b.h + 1e-9);
            o.space = o.deep * o.high * o.rows;
        }
        if (p.maxKg && kgBar > 0) { o.bundleKg = kgBar * b.bars; o.weight = Math.floor(num(p.maxKg) / o.bundleKg + 1e-9); }
        if (o.space != null && o.weight != null) { o.best = Math.min(o.space, o.weight); o.first = o.space < o.weight ? 'הנפח' : o.weight < o.space ? 'המשקל' : 'שניהם יחד'; }
        else o.best = o.space != null ? o.space : o.weight;
        return o;
    }
    // ---------- תכנון חבילה ----------
    function qtyByProfile() { var q = {}; buckets().forEach(function (b) { q[b.pid] = (q[b.pid] || 0) + Math.max(0, b.total); }); return q; }
    function planText(p) {
        var b = saved(p.id), st = planState(p);
        if (b) return (S.bundles[p.id] || []).map(function (x) { return fmt(x.bars) + ' מוטות: ' + fmt(x.w) + ' על ' + fmt(x.h) + ' ס״מ'; }).join('. ');
        return st === 'sug' ? 'צריך רק לכתוב כמה מוטות בחבילה' : 'למדוד פעם אחת רוחב וגובה של חבילה';
    }
    // high = מוטות זה על זה, side = ערימות זו ליד זו
    function rowsText(high, side) {
        if (high * side === 1) return 'מוט אחד';
        if (side === 1) return high === 2 ? 'אחד על השני' : 'זה על זה';
        if (high === 1) return side === 2 ? 'אחד ליד השני' : 'זה ליד זה';
        return fmt(side) + ' ערימות של ' + fmt(high) + ', זו ליד זו';
    }
    function prodsHtml() {
        var all = profs().list, divs = {}, qty = qtyByProfile(), n = { ok: 0, sug: 0, ask: 0 }, waitStock = 0; all.forEach(function (p) { divs[p.div] = 1; });
        var dk = Object.keys(divs).sort(function (a, b) { return (a === 'pergola' ? 0 : 1) - (b === 'pergola' ? 0 : 1) || nat(a, b); });
        if (dk.indexOf(S.div) < 0) S.div = dk[0] || '';
        var q = S.prq.trim().toLowerCase(), list = all.filter(function (p) { return p.div === S.div; });
        list.forEach(function (p) { p.st = planState(p); n[p.st]++; if (p.st === 'ask' && qty[p.id]) waitStock++; });
        list = list.filter(function (p) { return (S.pf === 'all' || p.st === S.pf) && (!q || (pName(p) + ' ' + p.desc + ' ' + p.id).toLowerCase().indexOf(q) >= 0); })
            .sort(function (a, b) { return (qty[b.id] ? 1 : 0) - (qty[a.id] ? 1 : 0) || nat(pName(a), pName(b)); });
        var h = '';
        if (dk.length > 1) h += '<div class="bar seg">' + dk.map(function (d) { return '<button type="button" class="sm ' + (S.div === d ? 'primary' : '') + '" onclick="KlilWarehouse.set(\'div\',\'' + esc(d) + '\')">' + esc(divName(d)) + '</button>'; }).join('') + '</div>';
        h += '<div class="sub">מאושרים: ' + fmt(n.ok) + '. מחושבים לבד: ' + fmt(n.sug) + '. מחכים לתשובה: ' + fmt(n.ask) + (waitStock ? ', מהם ' + fmt(waitStock) + ' שיש במלאי' : '') + '.</div>';
        h += find('whRq', 'prq', 'מק״ט או תיאור', '<select id="whPf" aria-label="מה להציג" onchange="KlilWarehouse.set(\'pf\',this.value)">' + [['all', 'הכול'], ['ask', 'מחכים לתשובה'], ['sug', 'מחושבים לבד'], ['ok', 'מאושרים']].map(function (o) { return '<option value="' + o[0] + '"' + (S.pf === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>');
        if (!list.length) return h + '<div class="box">לא נמצאו פרופילים.</div>';
        h += table([['פרופיל', d3(260, 200, 170)], ['במלאי', d3(70, 60), [QTY]], ['החבילה', d3(330, 260, 190)], ['מצב', d3(110, 90, 80)], ['', 62 + d3(3, 0), [BTN.open]]], 'whBody') + '</tbody></table>';
        S.list = { items: list, cols: 5, row: function (p) {
            return '<tr><td><b>' + esc(pName(p)) + '</b> <span class="d">' + esc(p.desc) + '</span></td><td data-l="במלאי">' + (qty[p.id] ? fmt(qty[p.id]) : 'אין') + '</td><td data-l="החבילה">' + esc(planText(p)) + '</td><td data-l="מצב">' + STATES[p.st] + '</td>' +
                '<td class="act"><button type="button" class="sm" onclick="KlilWarehouse.prod(\'' + jsq(p.id) + '\')">פתח</button></td></tr>';
        } };
        return h;
    }
    // דף של פרופיל אחד: איפה הוא, איך החבילה בנויה, וכמה נכנס במדף
    function prodHtml(p) {
        var c = S.pl, types = shelfTypes(), L = S.bundles[p.id] || [];
        var g = { p: p, b: buckets().filter(function (b) { return b.pid === p.id; }) };
        function f(id, k, l, v, step) { return '<label>' + l + '<input id="' + id + '" type="number" inputmode="' + (step ? 'numeric' : 'decimal') + '" min="0" step="' + (step || 'any') + '" value="' + esc(v) + '" oninput="KlilWarehouse.plan(\'' + k + '\',this.value)"></label>'; }
        var h = '<div class="big">' + esc(pName(p)) + ' <span style="font-weight:400">' + esc(p.desc) + '</span></div>' + (p.code ? '' : '<div class="d">אין מק״ט בקטלוג, ולכן אין ברקוד.</div>') + '<h4>החבילה</h4><div class="box">';
        if (L.length > 1) h += '<div class="bar seg">' + L.map(function (b) { return '<button type="button" class="sm" onclick="KlilWarehouse.planPick(' + b.bars + ')">' + fmt(b.bars) + ' מוטות</button>'; }).join('') + '</div>';
        h += '<div id="whPst"></div><div class="grid">' + f('whCb', 'bars', 'מוטות בחבילה', c.bars, '1');
        h += f('whCw', 'w', 'רוחב חבילה (ס״מ)', c.w) + f('whCh', 'h', 'גובה חבילה (ס״מ)', c.h) + '</div>' +
            '<div class="bar"><button type="button" id="whCsave" onclick="KlilWarehouse.planSave()">שמור</button><button type="button" class="sm" id="whCed" onclick="KlilWarehouse.planEdit()">שנה מידה</button><button type="button" id="whCauto" class="sm" onclick="KlilWarehouse.planAuto()">חזור לחישוב</button></div></div>';
        h += '<h4>כמה נכנס במדף</h4>';
        if (!types.length) h += '<div class="box">כדי לחשב צריך מידות או משקל מרבי של מדף. <button type="button" class="sm" onclick="KlilAdminNav.go(\'wh-build\')">לבניית המחסן</button></div>';
        else {
            if (!types.some(function (t) { return t.k === S.planType; })) S.planType = types[0].k;
            h += '<div class="box"><div class="grid"' + (types.length > 1 ? '' : ' hidden') + '><label class="wide">איזה מדף<select id="whCs" onchange="KlilWarehouse.plan(\'type\',this.value)">' + types.map(function (t) {
                var q = t.p, z = []; if (q.lengthCm) z.push('מוט עד ' + fmt(num(q.lengthCm) / 100) + ' מטר'); if (q.depthCm) z.push('עומק ' + fmt(q.depthCm)); if (q.heightCm) z.push('גובה ' + fmt(q.heightCm) + (q.liftCm ? ' (מהם ' + fmt(q.liftCm) + ' להרמה)' : ''));
                return '<option value="' + esc(t.k) + '"' + (t.k === S.planType ? ' selected' : '') + '>' + esc(q.kind + ': ' + z.join(', ') + (q.maxKg ? ', עד ' + fmt(q.maxKg, 0) + ' ק״ג' : '') + ' (' + fmt(t.n) + ' כאלה)') + '</option>';
            }).join('') + '</select></label></div><div id="whCout"></div></div>';
        }
        h += '<h4>איפה הוא נמצא</h4>';
        if (!g.b.length) return h + '<div class="box">אין ממנו עכשיו במלאי.</div>';
        return h + table(placeHead(true)) + groupRows(g) + '</tbody></table>';
    }
    function planVals() {
        var c = S.pl, v = { bars: Math.floor(num(c.bars)), w: num(c.w), h: num(c.h), measured: !!c.measured, lengths: LENS.slice() };
        if (num(c.rows) > 0 && num(c.per) > 0 && c.lie) { v.rows = Math.floor(num(c.rows)); v.perRow = Math.floor(num(c.per)); v.lie = c.lie; v.stand = c.stand; v.extra = num(c.extra); }
        return v;
    }
    function planPaint() {
        var c = S.pl, st = document.getElementById('whPst'); if (!c || !st) return;
        var p = prof(S.prod), d = dims(p), v = planVals(), old = saved(p.id, v.bars), ok = v.bars > 0 && v.w > 0 && v.h > 0, auto = !!suggest(p, v.bars);
        // רוחב וגובה נשאלים רק כשאסקור לא יודע לבד, או כשמנהל המחסן רוצה לשנות
        var ask = v.bars > 0 ? !auto || v.measured || !!c.edit : !(d && d.sure);
        ['whCw', 'whCh'].forEach(function (k) { var e = document.getElementById(k); if (e) e.parentNode.hidden = !ask; });
        hide('whCed', !(auto && !ask)); hide('whCauto', !(auto && ask));
        var same = old && ['w', 'h'].every(function (k) { return num(old[k]) === num(v[k]); }) && !!old.measured === v.measured;
        saveBtn(document.getElementById('whCsave'), ok && !same);
        var t, size = fmt(v.w) + ' על ' + fmt(v.h) + ' ס״מ', n = v.bars === 1 ? '' : fmt(v.bars) + ' מוטות, ', how = v.rows && !v.measured ? n + rowsText(v.rows, v.perRow) + '. ' + size + ', כולל אריזה.' : size + '.';
        if (!v.bars) t = d && d.sure ? 'כמה מוטות יש בחבילה? את הגודל אסקור יחשב לבד.' : 'אסקור לא יודע לבד מה גודל החבילה הזאת. כתוב כמה מוטות יש בה, ומדוד פעם אחת את הרוחב והגובה שלה.';
        else if (!ok) t = 'אסקור לא בטוח איך מסודרת חבילה של ' + fmt(v.bars) + '. מדוד פעם אחת את הרוחב והגובה שלה. זה יישמר, ולא יישאל שוב.';
        else if (same) t = 'מאושר' + (old.by ? ' על ידי ' + old.by : '') + ': ' + how;
        else t = (v.measured ? 'מידה שנמדדה, עוד לא נשמרה: ' : 'הצעה, עוד לא נשמרה: ') + how;
        st.innerHTML = '<div style="margin:0 0 8px">' + esc(t) + '</div>';
        var out = document.getElementById('whCout'); if (!out) return;
        if (!ok) { out.innerHTML = '<div class="d">התשובה תופיע כשגודל החבילה ידוע.</div>'; return; }
        out.innerHTML = fitText(p, v, shelfTypes().filter(function (x) { return x.k === S.planType; })[0].p).map(function (x, i) { return '<div style="' + (i ? 'margin-top:6px;' : '') + (x.b ? 'font-weight:700' : '') + '">' + esc(x.t) + '</div>'; }).join('');
    }
    // יורם 28.12: מודגש מה שנכנס באמת, הקטן מבין הנפח והמשקל. מה שלא מגביל נאמר מתחת, לא מודגש
    function fitText(p, v, s) {
        function many(n) { return n === 1 ? 'חבילה אחת, ' + fmt(v.bars) + ' מוטות' : fmt(n) + ' חבילות, ' + fmt(n * v.bars) + ' מוטות'; }
        var space = fit(s, 0, v, 0).space, L = {}, out = [], no = [], R = [];
        function say(t, b) { out.push({ t: t, b: !!b }); }
        S.stock.forEach(function (r) { if (String(r.profileId) === String(p.id) && num(r.qty) > 0) L[num(r.lengthM)] = 1; });
        L = Object.keys(L).map(Number); if (!L.length) L = lensOf(p.id); L.sort(function (a, b) { return a - b; });
        L.forEach(function (len) {
            if (s.lengthCm && slotLen(len) * 100 > num(s.lengthCm)) { no.push(len); return; }
            var o = fit(s, len, v, barKg(p, len)); if (o.best != null) R.push({ len: len, n: o.best, heavy: o.weight != null && (space == null || o.weight < space) });
        });
        if (space === 0) say('החבילה גדולה מהמדף הזה.', true);
        else {
            // נוסח של יורם: מודגש "נכנסות 37 חבילות, 74 מוטות". מתחת, רק כשהמשקל נגמר קודם: הנפח, המשקל שלו, מקף והמקסימום של המדף
            var heavy = R.filter(function (x) { return x.heavy; }), one = R.every(function (x) { return x.n === R[0].n; }) && !heavy.length;
            if (!R.length && space != null && !no.length) say('נכנסות ' + many(space), true);
            (one ? R.slice(0, 1) : R).forEach(function (x) {
                var L1 = R.length > 1 && !one ? 'ב-' + fmt(x.len) + ' מטר: ' : '';
                say(L1 + (x.n > 0 ? (x.n === 1 ? 'נכנסת ' : 'נכנסות ') + many(x.n) : 'חבילה שלמה כבדה מהמותר'), true);
                if (x.heavy && space != null) say('לפי הנפח ' + many(space) + ', ' + fmt(space * v.bars * barKg(p, x.len), 0) + ' ק״ג - מקסימום משקל מדף ' + fmt(s.maxKg, 0) + ' ק״ג');
            });
            if (space == null) say('אין לעומק ולגובה של המדף הזה מידה, ולכן חושב רק המשקל.');
        }
        no.forEach(function (len) { say('מוט של ' + fmt(len) + ' מטר ארוך מהמדף הזה.', !R.length); });
        if (s.maxKg && !(p.w6 > 0)) say('אין לפרופיל משקל בקטלוג, ולכן המשקל לא נבדק.');
        return out;
    }
    function saveBtn(b, on) {
        if (!b) return;
        b.disabled = !on; b.classList.toggle('klil-sr-on', on); b.classList.toggle('klil-sr-off', !on);
        b.title = on ? 'יש שינוי שלא נשמר' : 'אין שינוי לשמור';
    }

    // ---------- חלונות ----------
    function dlgEl() { return document.getElementById('klilWhDlg'); }
    function openDlg(d, html) {
        shut(); S.dlg = d;
        var el = document.createElement('div'); el.id = 'klilWhDlg'; el.className = 'kwh klil-classic-dlg'; el.setAttribute('role', 'dialog');
        document.body.appendChild(el); el.innerHTML = '<div class="dlg"></div>'; fill(html); d.snap = snap();
        el.addEventListener('input', dirtyPaint); el.addEventListener('change', dirtyPaint); dirtyPaint();
        var f = el.querySelector('input:not([type=checkbox])'); if (f && window.innerWidth > 760) f.focus();
    }
    function fill(html) { dlgEl().firstChild.innerHTML = '<button type="button" class="x" title="סגור" aria-label="סגור" onclick="KlilWarehouse.close()">✕</button>' + html; }
    function snap() { var el = dlgEl(); return el ? Array.prototype.map.call(el.querySelectorAll('input,select'), function (i) { return i.type === 'checkbox' ? i.checked : i.value.trim(); }).join('\u0001') : ''; }
    function dirty() { return !!(S.dlg && S.dlg.snap !== snap()); }
    function dirtyPaint() { var b = document.getElementById('whSave'); if (b && !(S.dlg && S.dlg.busy)) saveBtn(b, S.dlg && S.dlg.always ? !S.dlg.block : dirty()); if (S.dlg && S.dlg.live) S.dlg.live(); }
    function shut() { lookBack(S.dlg); var el = dlgEl(); if (el) el.remove(); el = document.getElementById('klilWhNote'); if (el) el.remove(); S.dlg = null; }
    function close() { if (S.dlg && /^(rename|rec|cont)$/.test(S.dlg.kind) && S.dlg.busy) return; if (S.dlg && !S.dlg.always && dirty() && !window.confirm('יש שינוי שלא נשמר. לסגור בלי לשמור?')) return; shut(); }
    function val(id) { var e = document.getElementById(id); return e ? (e.type === 'checkbox' ? e.checked : e.value.trim()) : ''; }
    function msg(t) { var e = document.getElementById('whMsg'); if (e) e.textContent = t || ''; }
    async function send(name, args, done) {
        var b = document.getElementById('whSave'); if (S.dlg) S.dlg.busy = true; if (b) b.disabled = true; msg('שומר...');
        var r = await rpc(name, args); if (S.dlg) S.dlg.busy = false;
        if (!r || !r.ok) { msg(reason(r)); if (b) b.disabled = false; return false; }
        shut(); toast(done(r), 'success'); await refresh(); return true;
    }
    function f(id, lab, v, opt) { return '<label>' + lab + '<input id="' + id + '" ' + (opt || 'type="number" inputmode="decimal" min="0" step="any"') + ' value="' + esc(v == null ? '' : v) + '"></label>'; }
    // הסוגים של החברה עצמה, ו"סוג אחר" לכל שם שירצו
    function kindSel(id, v, only) {
        var k = KINDS.slice(1); S.places.forEach(function (p) { if (p.parentId && k.indexOf(p.kind) < 0) k.push(p.kind); });
        if (only) k = k.filter(function (x) { return !BOX[x]; });
        return '<label>סוג<select id="' + id + '">' + k.map(function (x) { return '<option' + (x === v ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '<option value="*">סוג אחר</option></select></label><label id="' + id + 'B" hidden>איזה סוג' +
            '<input id="' + id + 'X" type="text" maxlength="40" autocomplete="off"></label>';
    }
    function kindVal(id) { var v = val(id); return v === '*' ? val(id + 'X') : v; }
    function hide(id, h) { var e = document.getElementById(id); if (e) e.hidden = h; }
    function sizeFields(v, lift) {
        return lenSel(v.lengthCm) + f('whD', 'עומק (ס״מ)', v.depthCm) + f('whH', 'גובה (ס״מ)', v.heightCm) + f('whLift', 'רווח להרמה (ס״מ)', v.liftCm == null ? lift : v.liftCm) + f('whKg', 'משקל מרבי (ק״ג)', v.maxKg);
    }
    // האורך נשמר בס״מ כמו קודם. ערך אחר שכבר נשמר נשאר ברשימה
    function lenSel(v) {
        var c = num(v), o = LENS.map(function (l) { return l * 100; }); if (c > 0 && o.indexOf(c) < 0) o.push(c);
        return '<label>המוט הכי ארוך שנכנס (מטר)<select id="whL"><option value="">בחר</option>' + o.map(function (x) { return '<option value="' + x + '"' + (x === c ? ' selected' : '') + '>' + fmt(x / 100) + '</option>'; }).join('') + '</select></label>';
    }
    // יורם 29.12: "למה אין ביטול?" כמו בחלונות המלאי והרכש: ליד שמור, ועושה בדיוק מה שה-X עושה
    var CANCEL = '<button type="button" onclick="KlilWarehouse.close()">ביטול</button>';
    function foot(t) { return '<div class="msg" id="whMsg" role="status"></div><div class="foot"><button type="button" id="whSave" class="klil-sr-off" onclick="KlilWarehouse.save()">' + (t || 'שמור') + '</button>' + CANCEL + '</div>'; }

    // השדות הולכים אחרי הסוג: מחסן = שם. קנטיליבר = שם. מדף וכל מקום ששמים עליו סחורה = גם מידות ומשקל
    function edit(id) {
        var p = id ? X.by[id] : null, v = p || {}, up = p ? X.by[p.parentId] : S.cur ? X.by[S.cur] : null, h, kind = p ? p.kind : up ? nextKind(up) : 'מחסן';
        if (!up) h = '<h3>' + (p ? 'עריכת ' + esc(label(p)) : 'מחסן חדש') + '</h3><div class="grid">' + f('whName', p ? 'שם' : 'שם המחסן', v.name, 'type="text" maxlength="60" autocomplete="off"') + '</div>';
        else {
            var bad = {}, opts = []; if (p) allUnder(p).concat(p).forEach(function (q) { bad[q.id] = 1; });
            // להעביר אפשר רק למקום שיש בתוכו מקומות
            if (p) opts = S.places.filter(function (q) { return !bad[q.id] && (q.id === p.parentId || (!(X.at[q.id] || []).length && BOX[q.kind]) || kidsOf(q.id).length); }).sort(function (a, b) { return a.order - b.order; });
            h = '<h3>' + (p ? 'עריכת ' + esc(pathText(p)) : 'מקום חדש ב' + esc(pathText(up))) + '</h3><div class="grid">' + kindSel('whKind', kind) + f('whName', 'שם או מספר', v.name, 'type="text" maxlength="60" autocomplete="off"') +
                (opts.length > 1 ? '<label>נמצא בתוך<select id="whParent">' + opts.map(function (q) { return '<option value="' + q.id + '"' + (q.id === p.parentId ? ' selected' : '') + '>' + esc(pathText(q)) + '</option>'; }).join('') + '</select></label>' : '') + '</div>' +
                '<div class="grid" id="whSizes">' + sizeFields(v) + '</div>' +
                '<div id="whNoBox"><label class="ck"><input type="checkbox" id="whNo"' + (v.noAdvice ? ' checked' : '') + '>לא להציע כאן מקומות ריקים</label><div class="grid" id="whWhy" style="margin-top:8px"><label class="wide">הסיבה<input type="text" id="whNote" maxlength="200" value="' + esc(v.note || '') + '"></label></div></div>';
        }
        openDlg({ kind: 'edit', p: p, up: up, live: editLive }, h + foot());
    }
    // אותו שם לא נרשם פעמיים באותו מקום, גם כשהסוג שונה: אחרת אי אפשר להבדיל ביניהם
    function norm(t) { return String(t || '').trim().replace(/\s+/g, ' ').toLowerCase(); }
    function taken(upId, kind, name, self) {
        var n = norm(name), l = norm(label({ kind: String(kind || ''), name: String(name || '').trim() })); if (!n) return null;
        return kidsOf(upId).filter(function (q) { return q.id !== self && (norm(q.name) === n || norm(label(q)) === l); })[0] || null;
    }
    function takenMsg(q) { msg(q ? 'כבר יש כאן ' + label(q) + '. צריך שם אחר.' : ''); if (q) saveBtn(document.getElementById('whSave'), false); return !!q; }
    function nextKind(p) { var n = {}, best = ''; kidsOf(p.id).forEach(function (k) { n[k.kind] = (n[k.kind] || 0) + 1; if (!best || n[k.kind] > n[best]) best = k.kind; }); return best || INSIDE[p.kind] || 'מדף'; }
    function editLive() {
        var p = S.dlg.p, up = S.dlg.up; takenMsg(taken(document.getElementById('whParent') ? Number(val('whParent')) : up ? up.id : 0, up ? kindVal('whKind') : 'מחסן', val('whName'), p && p.id)); if (!up) return;
        var k = kindVal('whKind'), other = val('whKind') === '*', sized = p && ['lengthCm', 'depthCm', 'heightCm', 'maxKg'].some(function (x) { return p[x]; });
        S.dlg.sizes = !(p && kidsOf(p.id).length) && !BOX[k] || sized; hide('whKindB', !other); hide('whSizes', !S.dlg.sizes);
        hide('whNoBox', !(p && p.noAdvice) && (k === 'מחסן' || k === 'קנטיליבר' || k === 'מדף')); hide('whWhy', !val('whNo'));
    }
    function quick() {
        var p = X.by[S.cur], n = function (id, l, min) { return f(id, l, '', 'type="number" inputmode="numeric" min="' + min + '" step="1"'); }, t = function (id) { return f(id, 'השם הראשון', '1', 'type="text" maxlength="50" autocomplete="off"'); };
        openDlg({ kind: 'quick', live: quickLive }, '<h3>יצירה מהירה ב' + esc(pathText(p)) + '</h3><div class="grid">' + kindSel('whK1', nextKind(p)) + n('whN1', 'כמה', 1) + t('whF1') + '</div>' +
            '<div id="whIn"><h4 id="whInT"></h4><div class="grid">' + kindSel('whK2', 'מדף', true) + n('whN2', 'כמה', 0) + t('whF2') + '</div></div>' +
            '<div id="whSizes"><h4 id="whSizesT"></h4><div class="grid">' + sizeFields({}, '20') + '</div></div><div class="d" id="whPrev"></div>' + foot('צור'));
    }
    // השם הראשון קובע את הסימון: 1, 01, A, א או A1, ומשם ממשיכים
    function names(first, n) {
        first = String(first || '').trim(); var out = [], m = first.match(/^(.*?)(\d+)$/), i;
        var HE = 'אבגדהוזחטיכלמנסעפצקרשת', EN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', set = first.length === 1 ? (HE.indexOf(first) >= 0 ? HE : EN.indexOf(first.toUpperCase()) >= 0 ? EN : '') : '';
        if (!first) return [];
        for (i = 0; i < n; i++) {
            if (m) { var s = String(Number(m[2]) + i); while (s.length < m[2].length) s = '0' + s; out.push(m[1] + s); }
            else if (set) { var k = set.indexOf(set === EN ? first.toUpperCase() : first) + i, t = ''; do { t = set[k % set.length] + t; k = Math.floor(k / set.length) - 1; } while (k >= 0); out.push(t); }
            else out.push(n === 1 ? first : first + ' ' + (i + 1));
        }
        return out;
    }
    function quickVals() {
        var n1 = Math.floor(num(val('whN1'))), n2 = Math.floor(num(val('whN2'))), lv = [];
        if (n1 > 0 && n1 <= 5000) lv.push({ kind: kindVal('whK1'), names: names(val('whF1'), n1) });
        if (!BOX[kindVal('whK1')]) n2 = 0;
        if (n1 > 0 && n2 > 0 && n1 * n2 <= 5000) lv.push({ kind: kindVal('whK2'), names: names(val('whF2'), n2) });
        return { n1: n1, n2: n2, lv: lv };
    }
    function quickLive() {
        var e = document.getElementById('whPrev'); if (!e) return; msg(''); var v = quickVals(), k1 = kindVal('whK1'), box = !!BOX[k1], last = box ? kindVal('whK2') : k1;
        hide('whK1B', val('whK1') !== '*'); hide('whK2B', val('whK2') !== '*'); hide('whIn', !box);
        document.getElementById('whInT').textContent = 'בתוך כל ' + k1; document.getElementById('whSizesT').textContent = 'מידות של כל ' + (last || 'מקום');
        if (v.n1 < 1 || !k1 || (v.n2 > 0 && !last)) { e.textContent = 'כתוב כמה ליצור.'; saveBtn(document.getElementById('whSave'), false); return; }
        if (v.n1 + v.n1 * Math.max(0, v.n2) > 5000) { e.textContent = REASONS.too_many; saveBtn(document.getElementById('whSave'), false); return; }
        if (takenMsg(v.lv[0].names.map(function (n) { return taken(S.cur, k1, n); }).filter(Boolean)[0])) { e.textContent = ''; return; }
        var a = v.lv[0], b = v.lv[1], T = function (l, last) { return l.kind + ' ' + l.names[last ? l.names.length - 1 : 0]; };
        e.textContent = 'ייווצרו ' + a.kind + ': ' + fmt(v.n1) + (b ? ', ' + b.kind + ': ' + fmt(v.n1 * v.n2) : '') + '. מ-' + T(a) + (b ? ', ' + T(b) : '') + ' עד ' + T(a, 1) + (b ? ', ' + T(b, 1) : '') + '.';
    }
    // ---------- שינוי כל השמות שבתוך מקום במכה אחת (יורם 28.12). רק השם משתנה: הקוד, המדבקה, המידות והסחורה נשארים ----------
    function sets(p) {
        var m = {}; kidsOf(p.id).forEach(function (q) { (m[q.kind] || (m[q.kind] = [])).push(q); });
        return Object.keys(m).map(function (k) { return m[k]; }).filter(function (l) { return l.length > 1; }).sort(function (a, b) { return b.length - a.length; });
    }
    function rename() {
        var p = X.by[S.cur], L = sets(p); if (!L.length) return;
        openDlg({ kind: 'rename', p: p, sets: L, set: L[0], live: renameLive }, '<h3>שינוי שמות ב' + esc(pathText(p)) + '</h3><div class="grid">' +
            (L.length > 1 ? '<label>של מה<select id="whSet">' + L.map(function (l, i) { return '<option value="' + i + '">' + esc(l[0].kind) + '</option>'; }).join('') + '</select></label>' : '') +
            f('whF1', 'השם הראשון', L[0][0].name, 'type="text" maxlength="50" autocomplete="off"') + '</div><div id="whPrev"></div>' + foot());
    }
    function span(l) { return String(names(l[0], l.length)) === String(l) ? l[0] + ' עד ' + l[l.length - 1] : l.join(', '); }
    function renameLive() {
        var d = S.dlg, i = document.getElementById('whSet'), set = d.sets[i ? Number(i.value) : 0], e = document.getElementById('whF1');
        if (set !== d.set) { d.set = set; e.value = set[0].name; }
        var now = set.map(function (q) { return q.name; }), to = d.to = names(e.value, set.length), others = kidsOf(d.p.id).filter(function (q) { return set.indexOf(q) < 0; });
        var hit = others.filter(function (q) { return to.some(function (n) { return norm(n) === norm(q.name) || norm(label({ kind: set[0].kind, name: n })) === norm(label(q)); }); })[0];
        document.getElementById('whPrev').innerHTML = '<div>' + esc(set[0].kind + ', ' + fmt(set.length) + '. היום: ') + '<bdi>' + esc(span(now)) + '</bdi></div>' + (to.length ? '<div>אחרי השמירה: <bdi>' + esc(span(to)) + '</bdi></div>' : '');
        saveBtn(document.getElementById('whSave'), to.length > 0 && String(to) !== String(now)); takenMsg(hit);
    }
    // שומרים אחד אחד בסדר ששום שם לא נרשם פעמיים בדרך. אם משהו נכשל, השמות חוזרים למה שהיו
    async function renameRun(d) {
        var L = d.set.map(function (q) { return { q: q, name: q.name, at: q.updatedAt }; }), old = L.map(function (x) { return x.name; }), n = 0, r;
        d.busy = true; saveBtn(document.getElementById('whSave'), false);
        async function put(x, name) {
            var a = {}; ['id', 'kind', 'parentId', 'lengthCm', 'depthCm', 'heightCm', 'maxKg', 'liftCm', 'barsInLength', 'noAdvice', 'note'].forEach(function (k) { a[k] = x.q[k] == null ? '' : x.q[k]; });
            a.noAdvice = !!x.q.noAdvice; a.name = name; a.updatedAt = x.at; var z = await rpc('klil_wh_place_save', { p: a });
            if (z && z.ok) { x.name = name; x.at = z.place.updatedAt; } return z || { ok: false, reason: 'empty' };
        }
        async function run(goal) {
            while (true) {
                var left = L.filter(function (x, i) { x.goal = goal[i]; return x.name !== x.goal; }); if (!left.length) return { ok: true };
                var free = left.filter(function (x) { return !L.some(function (y) { return y !== x && norm(y.name) === norm(x.goal); }); })[0];
                var z = await put(free || left[0], free ? free.goal : left[0].goal + ' זמני'); if (!z.ok) return z;
                if (S.dlg === d) msg('שומר ' + fmt(++n) + ' מתוך ' + fmt(L.length) + '...');
            }
        }
        r = await run(d.to); var back = r.ok || (await run(old)).ok; if (S.dlg === d) shut();
        toast(r.ok ? 'השמות שונו: ' + span(d.to) + '.' : reason(r) + (back ? ' השמות נשארו כמו שהיו.' : ' חלק מהשמות כבר שונו. אפשר לפתוח שוב את "שנה את כל השמות" ולשמור, וזה ישלים את השאר.'), r.ok ? 'success' : 'error');
        await refresh();
    }
    function sizes() {
        var p = X.by[S.cur], L = shelves(p), same = function (k) { var v = L[0][k]; return L.every(function (q) { return q[k] === v; }) ? v : null; };
        var v = {}, mixed = false; ['lengthCm', 'depthCm', 'heightCm', 'liftCm', 'maxKg'].forEach(function (k) { v[k] = same(k); if (v[k] === null && L.some(function (q) { return q[k] != null; })) mixed = true; });
        openDlg({ kind: 'sizes', p: p, n: L.length }, '<h3>מידות לכל ' + fmt(L.length) + ' ' + many(L) + ' ב' + esc(pathText(p)) + '</h3><div class="sub">רק מה שתשנה יעודכן, בכולם.' + (mixed ? ' שדה ריק: היום זה לא אחיד.' : '') + '</div><div class="grid">' + sizeFields(v) + '</div>' + foot());
        var d = S.dlg; d.was = {}; [['whL', 'lengthCm'], ['whD', 'depthCm'], ['whH', 'heightCm'], ['whLift', 'liftCm'], ['whKg', 'maxKg']].forEach(function (k) { d.was[k[1]] = { id: k[0], v: val(k[0]) }; });
    }

    // העברה: בוחרים כמות, ומקום אחרי מקום עד המדף
    function move(key, from, side) {
        var b = X.bucket[key]; if (!b) return;
        var have = from ? qtyOf(b.rows.filter(function (r) { return r.place === from && r.side === side; })) : r2(b.total - b.placed);
        if (!from && X.leaves.length) return recOpen(b, have);
        openMove({ kind: 'move', b: b, from: from, side: side, have: have, to: null, toSide: 0 });
    }

    // ---------- המלצה איפה לשים. אסקור רק ממליץ: שום דבר לא נרשם לפני "אשר", ובכל שורה אפשר לשנות ----------
    // יורם 29.12: חומר גולמי נשמר רק בתוך המחסן, אף פעם לא מומלץ לחצר. צבוע יכול לעמוד גם בחוץ. חצר = לפי הסוג או לפי השם
    function isOut(p) { return p.path.some(function (x) { return /חצר/.test(x.kind + ' ' + x.name); }); }
    // גולמי שעובדים עליו: אפשר לבחור חצר ביד, ואז כותבים למה, וזה נרשם עם ההעברה
    function outRaw(b, id, from) { var t = id && X.by[id]; return !!b && b.state === 'raw' && !!t && isOut(t) && !(from && X.by[from] && isOut(X.by[from])); }
    function whyInp(v, id, fn) { return '<label class="wide">למה חומר גולמי בחצר<input type="text" id="' + id + '" maxlength="120" autocomplete="off" value="' + esc(v || '') + '" oninput="' + fn + '"></label>'; }
    var WHYOUT = 'צריך לכתוב למה חומר גולמי נמצא בחצר.';
    // יורם 29.12: קודם קופצת הודעה קצרה, ואחריה ממלאים את הסיבה. פעם אחת לכל בחירה של חצר
    function warnOut(o, on) {
        if (!on) { o.told = false; return; } if (o.told) return; o.told = true; noteShut();
        var el = document.createElement('div'); el.id = 'klilWhNote'; el.className = 'kwh klil-classic-dlg'; el.setAttribute('role', 'alertdialog');
        el.innerHTML = '<div class="dlg"><h3>חומר גולמי בחצר</h3><div>לא מאחסנים חומר גולמי בחצר לטווח ארוך. אסור לו לבוא במגע עם מים, זה גורם לקורוזיה.</div><div class="foot"><button type="button" class="primary" onclick="KlilWarehouse.noteShut()">הבנתי</button></div></div>';
        document.body.appendChild(el); el.querySelector('button').focus();
    }
    function noteShut() { var el = document.getElementById('klilWhNote'); if (!el) return; el.remove(); var f = document.getElementById('whRy') || document.getElementById('whCy') || document.getElementById('whMy'); if (f) f.focus(); }
    function outNote(v) { return 'חומר גולמי בחצר: ' + String(v || '').trim(); }
    function isUp(p) { return p.path.some(function (x) { return /גלריה|קומה עליונה/.test(x.kind + ' ' + x.name); }); }
    // פרופילים שקל להתבלבל ביניהם: אותה צורה, והפרש של עד 10 מ״מ בכל צד (עגול 50 ועגול 40, או אותה מידה בעובי אחר)
    var AL = {};
    function alike(a, b) { var k = a + '|' + b; return AL[k] === undefined ? (AL[k] = alike0(a, b)) : AL[k]; }
    function alike0(a, b) {
        if (String(a) === String(b)) return false; var x = dims(prof(a)), y = dims(prof(b)); if (!x || !y || !x.round !== !y.round) return false;
        return Math.abs(Math.max(x.a, x.b) - Math.max(y.a, y.b)) <= 10 && Math.abs(Math.min(x.a, x.b) - Math.min(y.a, y.b)) <= 10;
    }
    function rowsAt(p, ex) { return (X.at[p.id] || []).concat(ex[p.id] || []); }
    // יורם 29.12: "צבע אחד במדף". עד שני פרופילים, ושניהם באותו גימור. 9007 שלנו ו-9007 בקוד של ספק הם אותו צבע. מחזיר את הגימור האחר שכבר שם, או כלום
    function hue(b) { var c = b.color; if (b.state !== 'raw') try { c = window.KlilColors.ofCode(c) || c; } catch (e) {} return finOf({ state: b.state, color: c }); }
    function mixed(p, b, ex) {
        var net = {}, h = hue(b), k; rowsAt(p, ex || {}).forEach(function (r) { var z = hue(r.b); if (z === h) return; (net[z] || (net[z] = { q: 0, t: tone(r.b) })).q += num(r.qty); });
        for (k in net) if (net[k].q > 0.001) return net[k].t; return '';
    }
    function mixText(t) { return t ? 'יש שם סחורה בגימור אחר (' + t + '). הכלל הוא צבע אחד במדף.' : ''; }
    // פרופיל דומה על אותו מדף או על מדף שכן
    function nearAlike(p, pid, ex) {
        var k = kidsOf(p.parentId), i = k.indexOf(p), hit = null;
        [p, k[i - 1], k[i + 1]].forEach(function (q) { if (q && !hit) rowsAt(q, ex).forEach(function (r) { if (!hit && r.qty > 0 && alike(r.b.pid, pid)) hit = { p: q, pid: r.b.pid }; }); });
        return hit;
    }
    // כמה חבילות עוד נכנסות: פרופילים שונים עומדים זה ליד זה לעומק המדף ולא זה על זה, והמשקל לפי מה שכבר יש
    function roomFor(p, it, b, ex) {
        var r = roomParts(p, it, b, ex); if (r.no || (r.space == null && r.left == null)) return 0;
        var w = r.left == null ? null : Math.floor(r.left / (b.bars * barKg(prof(it.pid), it.len)) + 1e-9);
        return Math.max(0, r.space == null ? w : w == null ? r.space : Math.min(r.space, w));
    }
    // space = חבילות לפי הנפח, left = ק״ג שנשארו. est: פרופיל שעוד אין לו גודל חבילה נכנס לחישוב לפי הערכה
    function roomParts(p, it, b, ex, est) {
        var o = { no: false, space: null, left: null, est: false }; if (p.lengthCm && slotLen(it.len) * 100 > num(p.lengthCm)) { o.no = true; return o; }
        var rows = rowsAt(p, ex), H = usableH(p), D = num(p.depthCm);
        if (D > 0 && H > 0) {
            var g = {}, mine = 0, used = 0;
            rows.forEach(function (r) {
                if (!(r.qty > 0)) return; var z = saved(r.b.pid); if (!z) { z = est ? guessOf(prof(r.b.pid)) : suggest(prof(r.b.pid), 8); if (est) o.est = true; } if (!z) { o.no = true; return; }
                var n = Math.ceil(r.qty / z.bars - 1e-9); if (String(r.b.pid) === String(it.pid)) mine += n; else (g[r.b.pid] = g[r.b.pid] || { z: z, n: 0 }).n += n;
            });
            if (o.no) return o;
            Object.keys(g).forEach(function (k) { var q = g[k], up = Math.max(1, Math.floor(H / q.z.h + 1e-9)); used += Math.ceil(q.n / up) * q.z.w; });
            if (b) o.space = Math.floor((D - used) / b.w + 1e-9) * Math.floor(H / b.h + 1e-9) - mine; else if (used >= D) o.no = true;
        }
        if (barKg(prof(it.pid), it.len) > 0) p.path.forEach(function (a) { if (!a.maxKg) return; var kg = 0; under(a).forEach(function (l) { kg += kgOf(rowsAt(l, ex)); }); var c = num(a.maxKg) - kg; if (o.left == null || c < o.left) o.left = c; });
        return o;
    }
    // ---------- מקומות פנויים לפי הכמות (יורם 29.12: "לפי הנפח היא יכולה לדעת איזה תא יכול לקבל את הנפח הזה", "רשימה של מקומות פנויים") ----------
    // גודל חבילה: מה שנשמר לפרופיל, ועד שנשמר, הערכה לפי המידות שלו. אותה הערכה שמציירת את התמונה
    function guessOf(p) { if (!p.gs) { var g = drawPack(p); p.gs = { bars: g.per, w: r1(g.w * 100), h: r1(g.h * 100), dim: g.dim }; } return p.gs; }
    function packOf(p) { var g = saved(p.id); if (g) return { bars: g.bars, w: num(g.w), h: num(g.h), est: false }; g = guessOf(p); return g.dim ? { bars: g.bars, w: g.w, h: g.h, est: true } : null; }
    // כמה מוטות נכנסים במדף: נפח, משקל ואורך. vol = לפי הנפח בלבד. kg = לפי המשקל בלבד, כי אין מידות. n = null כשאי אפשר לדעת
    function fitIn(p, b, ex) {
        var pr = prof(b.pid), k = packOf(pr), r = roomParts(p, { pid: b.pid, len: b.len }, k, ex, true), v, w; if (r.no) return { n: 0, vol: 0 };
        v = k && r.space != null ? Math.max(0, r.space) * k.bars : null; w = r.left == null ? null : Math.max(0, Math.floor(r.left / barKg(pr, b.len) + 1e-9));
        return { n: v == null ? w : w == null ? v : Math.min(v, w), vol: v, est: v != null && (k.est || r.est), kg: v == null };
    }
    // רק מדפים שכל הכמות נכנסת בהם. קודם מדף שכבר יש בו אותו פרופיל, אחריו ריק, ואז מדף עם עוד סוג אחד. מדף שמיועד לסוג אחר בסוף
    function freeList(b, q, top, from, ex) {
        var K = num((S.rules || {}).kinds) === 1 ? 1 : 2, L = [], most = null, blind = false, pid = String(b.pid);
        shelves(X.by[top]).forEach(function (p) {
            if (p.id === from || p.shut) return; var on = {}, ids, same, f, o; rowsAt(p, ex).forEach(function (r) { if (r.qty > 0) on[r.b.pid] = num(on[r.b.pid]) + r.qty; });
            ids = Object.keys(on); same = ids.indexOf(pid) >= 0; if (!same && ids.length >= K || mixed(p, b, ex)) return; f = fitIn(p, b, ex); if (f.n == null) { blind = true; return; } if (!(f.n > 0)) return;
            o = { p: p, on: on, ids: ids, f: f, mis: same ? '' : misfit(p, b), g: same ? 0 : ids.length ? 2 : 1 }; if (!most || f.n > most.f.n) most = o; if (f.n >= q) L.push(o);
        });
        L.sort(function (a, c) { return (a.mis ? 1 : 0) - (c.mis ? 1 : 0) || a.g - c.g || a.p.order - c.p.order; }); return { rows: L, most: most, blind: blind };
    }
    function placeIn(p) { return p.path.length > 1 ? p.path.slice(1).map(label).join(' · ') : label(p); }
    // הבחירה של מקום בחלון: מחסן, ואז רשימת המקומות הפנויים, הציור של הקנטיליבר, או בחירה ידנית. o = { b, q, from, ex, call, off, pad }
    function choose(d, o) {
        var c = d.ch || (d.ch = {}), fn = 'KlilWarehouse.' + o.call + '(', top = d.pick && !d.off ? X.by[d.pick].path[0] : null, tops = kidsOf(0), h, inner = top && kidsOf(top.id).length, rack = c.show && X.by[c.show], R;
        h = '<div class="grid"><label>' + esc(tops.every(function (k) { return k.kind === tops[0].kind; }) ? tops[0].kind : 'איפה') + '<select id="whLv0" onchange="' + fn + '\'pick\',this.value,0)"><option value="">בחר</option>' + tops.map(function (k) { return '<option value="' + k.id + '"' + (top === k ? ' selected' : '') + '>' + esc(label(k)) + '</option>'; }).join('') + (o.off ? '<option value="off"' + (d.off ? ' selected' : '') + '>להוריד מהמקום (ללא מיקום)</option>' : '') + '</select></label>' + (c.man && inner ? pickHtml(d.pick, fn + '\'pick\',', 1) : '') + '</div>';
        if (!inner) return '<div class="ch">' + h + '</div>';
        if (rack) return '<div class="ch">' + h + '<div class="bar"><button type="button" class="sm" onclick="' + fn + '\'back\')">חזור לרשימה</button><b>' + esc(placeIn(rack)) + '</b><span class="d">לחיצה על מדף בוחרת אותו.</span></div>' + picHtml(Math.round(Math.max(210, Math.min(window.innerHeight - 330, 480)))) + '</div>';
        h += '<div class="bar seg">' + [['', 'מקומות פנויים'], ['1', 'בחירה ידנית']].map(function (m) { var y = !!c.man === !!m[0]; return '<button type="button" class="sm' + (y ? ' primary' : '') + '" aria-pressed="' + y + '" onclick="' + fn + '\'man\',\'' + m[0] + '\')">' + m[1] + '</button>'; }).join('') + '</div>';
        if (c.man) return '<div class="ch">' + h + '</div>';
        if (!(o.q > 0)) return '<div class="ch">' + h + '<div class="d">כתוב כמה מוטות, ויופיעו המקומות שהכמות נכנסת בהם.</div></div>';
        R = freeList(o.b, o.q, top.id, o.from, o.ex || {}); var L = R.rows, none = !L.length; if (none && R.most) L = [R.most];
        h += '<div class="d">' + (!none ? (L.length === 1 ? 'מקום אחד שנכנסים בו ' : fmt(L.length) + ' מקומות שנכנסים בהם ') + fmt(o.q) + ' מוטות.' : R.most ? 'אין ב' + esc(label(top)) + ' מדף שנכנסים בו ' + fmt(o.q) + ' מוטות. זה המדף שנכנס בו הכי הרבה:' : R.blind ? 'חסרות מידות ומשקל, ולכן אי אפשר לחשב מה נכנס. אפשר לבחור ידנית.' : 'אין ב' + esc(label(top)) + ' מדף עם מקום לפרופיל הזה.') +
            (L.some(function (x) { return x.f.est; }) ? ' "הערכה": עוד לא נשמר גודל חבילה, ולכן הנפח מחושב לפי מידות הפרופיל.' : '') + '</div>';
        if (L.length) {
            var was = fitW, w = dlgEl().firstChild.clientWidth; fitW = window.innerWidth > 760 && w ? w - 50 - num(o.pad) : 0; words(['<span>מדף 10</span>']);
            h += '<div class="free">' + table([['מקום', 140, ['<b>קנטיליבר</b>']], ['מה מונח שם', 262, ['<span>10,000 מוטות</span>']], ['כמה נכנס', 96, ['<span>10,000 מוטות</span>']], ['', 176, ['<button type="button" class="sm">הצג קנטיליבר</button>']]]); fitW = was;
            L.forEach(function (x) {
                var y = d.pick === x.p.id, par = X.by[x.p.parentId], see = par && par.parentId && kidsOf(par.id).length <= 24;
                h += '<tr' + (y ? ' class="at"' : '') + '><td data-l="מקום"><b>' + esc(placeIn(x.p)) + '</b>' + (x.mis ? '<div class="d">' + esc(x.mis) + '</div>' : '') + '</td><td data-l="מה מונח שם">' + (x.ids.length ? x.ids.map(function (i) { var p = prof(i); return '<div><b><bdi>' + esc(pName(p)) + '</bdi></b> ' + esc(p.desc) + ', ' + fmt(x.on[i]) + ' מוטות</div>'; }).join('') : 'ריק') + '</td><td data-l="כמה נכנס">' + fmt(x.f.n) + ' מוטות' + (x.f.est || x.f.kg ? '<div class="d">' + (x.f.kg ? 'לפי המשקל בלבד' : 'הערכה') + '</div>' : '') + '</td>' +
                    '<td class="act"><button type="button" class="sm' + (y ? ' primary' : '') + '" aria-pressed="' + y + '" onclick="' + fn + '\'take\',' + x.p.id + ')">' + (y ? 'נבחר' : 'בחר') + '</button>' + (see ? '<button type="button" class="sm" onclick="' + fn + '\'show\',' + x.p.id + ')">הצג קנטיליבר</button>' : '') + '</td></tr>';
            });
            h += '</tbody></table></div>';
        }
        if (d.pick && holds(X.by[d.pick]) && !L.some(function (x) { return x.p.id === d.pick; })) h += '<div class="box">נבחר: ' + esc(pathText(X.by[d.pick])) + '</div>';
        return '<div class="ch">' + h + '</div>';
    }
    // true = טופל כאן, וצריך רק לצייר שוב
    function chose(d, k, v) {
        var c = d.ch || (d.ch = {}); if (k === 'man') { c.man = !!v; return true; }
        if (k === 'show') { if (!c.was) c.was = [S.look, S.lookMark]; c.show = X.by[v].parentId; c.at = Number(v); return true; }
        if (k === 'back') { lookBack(d); return true; }
        if (k === 'take') { lookBack(d); d.off = false; d.pick = Number(v); c.go = true; return true; }
        if (k === 'pick') lookBack(d); return false;
    }
    // הציור בחלון משתמש באותה תמונה של המסך. כשיוצאים ממנו המסך חוזר לקנטיליבר שהיה בו
    function lookBack(d) { var c = d && d.ch; if (!c || !c.show) return; c.show = 0; tip(null); S.look = c.was[0]; S.lookMark = c.was[1]; c.was = null; if (S.look) mapLook(S.look); }
    function choseTo(k, v) { var d = S.dlg; return d.kind === 'rec' ? rc(k, v) : d.kind === 'cont' ? ct(k, v) : mv(k, v); }
    // אחרי כל ציור של החלון: הגלילה של הרשימה נשארת, והציור מצטייר
    function choosePaint(d, y) {
        var c = d.ch || {}, el = dlgEl(), f = el && el.querySelector('.free'), t, b = c.show && el && el.querySelector('.ch .pic');
        if (f) { f.scrollTop = y || 0; t = c.go && f.querySelector('tr.at'); if (t) { var a = t.getBoundingClientRect(), z = f.getBoundingClientRect(); if (a.bottom > z.bottom) f.scrollTop += a.bottom - z.bottom; else if (a.top < z.top + 32) f.scrollTop -= z.top + 32 - a.top; } }
        c.go = false; if (b) picDraw(c.show, b, { place: d.pick && X.by[d.pick].parentId === c.show ? d.pick : c.at });
    }
    function freeY() { var f = dlgEl() && dlgEl().querySelector('.free'); return f ? f.scrollTop : 0; }
    // פריטים: { pid, len, state, color, qty }. קודם מדף שכבר יש בו אותו פרופיל, אחר כך מדף ריק. מעט חבילות נכנסות למדף שכבר התחילו למלא. הגלריה אחרונה
    function advise(items, ex) {
        if (S.rules) return adviseBy(rulesCtx(), items, ex || {});
        AL = {}; ex = ex || {}; var every = X.leaves.filter(function (p) { return !p.shut; }).sort(function (a, b) { return (isUp(a) ? 1 : 0) - (isUp(b) ? 1 : 0) || a.order - b.order; });
        return items.map(function (it) {
            var b = saved(it.pid), o = { it: it, b: b, lines: [], left: it.qty }, all = every.filter(function (p) { return it.state !== 'raw' || !isOut(p); }); if (!b) { o.why = 'bundle'; return o; }
            var rm = {}, nr0 = {};
            function room(p) { return rm[p.id] === undefined ? (rm[p.id] = mixed(p, it, ex) ? 0 : roomFor(p, it, b, ex)) : rm[p.id]; }
            function near(p) { return nr0[p.id] === undefined ? (nr0[p.id] = nearAlike(p, it.pid, ex)) : nr0[p.id]; }
            function put(p, why) {
                var c = room(p); if (c < 1) return false;
                var q = Math.min(o.left, c * b.bars), row = { b: { pid: String(it.pid), len: it.len, state: it.state, color: it.color }, qty: q }, nr = near(p);
                (ex[p.id] || (ex[p.id] = [])).push(row); if (p.path.some(function (a) { return a !== p && a.maxKg; })) rm = {}; else delete rm[p.id]; o.left = r2(o.left - q); o.lines.push({ place: p.id, qty: q, why: why, near: nr }); return true;
            }
            function need() { return Math.ceil(o.left / b.bars - 1e-9); }
            all.forEach(function (p) { if (o.left > 0 && rowsAt(p, ex).some(function (r) { return String(r.b.pid) === String(it.pid) && r.qty > 0; })) put(p, 'same'); });
            [false, true].forEach(function (ok) {
                var go = true;
                while (o.left > 0 && go) {
                    go = false;
                    var free = [], part = [];
                    all.forEach(function (p) { if (o.lines.some(function (l) { return l.place === p.id; }) || (!ok && near(p))) return; (rowsAt(p, ex).some(function (r) { return r.qty > 0; }) ? part : free).push(p); });
                    var first = free.filter(function (p) { return room(p) > 0; })[0], small = !first || need() * 2 < room(first), up = first && isUp(first);
                    var tries = [];
                    if (small || up) { var whole = part.filter(function (p) { return room(p) >= need(); })[0]; if (whole) tries.push([whole, 'part']); }
                    if (up) { var low = part.filter(function (p) { return !isUp(p) && room(p) > 0; })[0]; if (low) tries.push([low, 'part']); }
                    if (first) tries.push([first, 'free']);
                    var any = !first && part.filter(function (p) { return room(p) > 0; })[0]; if (any) tries.push([any, 'part']);
                    if (tries.length) go = put(tries[0][0], tries[0][1]);
                }
            });
            return o;
        });
    }
    var WHY = { same: 'כבר יש שם מהפרופיל הזה', free: 'מדף ריק', part: 'יש שם עוד סחורה ונשאר מקום', own: 'בחירה שלך' };
    // ---------- כללי סידור: התשובות של החברה, פעם אחת, ואפשר לשנות תמיד. ההמלצה על מדף הולכת לפיהן ----------
    var AREAS = [['perg', 'פרגולות'], ['rail', 'מאחזי יד'], ['sys', 'סיסטמות']];
    function parentsOfShelves(skip) {
        var seen = {}, out = []; X.leaves.forEach(function (l) { var c = X.by[l.parentId]; if (!c || seen[c.id] || (skip || []).some(function (a) { return a && l.path.indexOf(a) >= 0; })) return; seen[c.id] = 1; out.push(c); });
        return out.sort(function (a, b) { return a.order - b.order; });
    }
    function rulesCtx() {
        var R = S.rules || {}, C = { R: R, stor: X.by[R.storage] || null, cust: X.by[R.customer] || null, long: X.by[R.long] || null, pos: {}, area: {}, fast: {}, w: [] };
        C.cols = parentsOfShelves([C.stor, C.cust]); if (R.near === 'last') C.cols.reverse();
        var run = C.cols.filter(function (c) { return c !== C.long; }), at = function (id) { return C.cols.indexOf(X.by[id]); };
        run.forEach(function (c, i) { C.pos[c.id] = run.length > 1 ? i / (run.length - 1) : 0; });
        var range = function (z) { var f = at((z || {}).from), t = at((z || {}).to); if (f < 0 && t < 0) return null; if (f < 0) f = t; if (t < 0) t = f; return C.cols.slice(Math.min(f, t), Math.max(f, t) + 1); };
        AREAS.forEach(function (a) { var z = range((R.areas || {})[a[0]]); if (z) C.area[a[0]] = z; });
        // יורם 29.12: למה שיוצא הרבה בוחרים קנטיליברים, מאיזה עד איזה. בלי בחירה: קרוב ליציאה, כמו קודם
        C.quick = R.fast ? range(R.fastArea) : null;
        // ולפרופילים כבדים בוחרים מדפים, ממדף עד מדף (מקום המדף בקנטיליבר, 1 הוא הראשון). בלי בחירה: עדיף נמוך, כמו קודם
        var hs = R.heavy && R.heavyShelves, up = R.bottom === false ? -1 : 1; C.deep = hs && hs.from && hs.to ? { lo: Math.min(up * hs.from, up * hs.to), hi: Math.max(up * hs.from, up * hs.to), up: up } : null;
        // יוצא הרבה: הרבע העליון של מה שהוזמן ב-90 הימים האחרונים, לפי מספר ההזמנות ואז לפי כמות. לפחות שתי הזמנות
        var o = Object.keys(S.ordered).sort(function (a, b) { return S.ordered[b][0] - S.ordered[a][0] || S.ordered[b][1] - S.ordered[a][1]; });
        o.slice(0, Math.ceil(o.length / 4)).forEach(function (id) { if (S.ordered[id][0] > 1) C.fast[id] = 1; });
        var had = {}; buckets().forEach(function (b) { var w = prof(b.pid).w6; if (b.total > 0 && w > 0 && !had[b.pid]) { had[b.pid] = 1; C.w.push(w); } }); C.w.sort(function (a, b) { return a - b; });
        return C;
    }
    // יורם 29.12: מאחז יד ומעקה זה אותו דבר, ומזהים אותם לפי התיאור. פרופיל של סיסטמות נשאר בסיסטמות
    function areaKey(p) { return p.div !== 'pergola' ? 'sys' : /מאחז|מסעד\s*יד|מעק(ה|ות)/.test(p.desc || '') ? 'rail' : 'perg'; }
    function weightRank(C, w) { if (!(w > 0) || C.w.length < 4) return null; var n = 0; while (n < C.w.length && C.w[n] < w) n++; return n / C.w.length; }
    // גובה המדף בקנטיליבר: 0 למטה, 1 למעלה
    function level(C, p) { var k = kidsOf(p.parentId), i = k.length > 1 ? k.indexOf(p) / (k.length - 1) : 0; return C.R.bottom === false ? 1 - i : i; }
    function adviseBy(C, items, ex) {
        AL = {}; var R = C.R, open = X.leaves.filter(function (p) { return !p.shut; }), inn = function (p, a) { return !!a && p.path.indexOf(a) >= 0; };
        var split = function (L) { var G = { cust: [], stor: [], long: [], main: [] }; L.forEach(function (p) { G[inn(p, C.cust) ? 'cust' : inn(p, C.stor) ? 'stor' : inn(p, C.long) ? 'long' : 'main'].push(p); }); return G; };
        var any = split(open), roof = split(open.filter(function (p) { return !isOut(p); }));
        return items.map(function (it) {
            var G = it.state === 'raw' ? roof : any, b = saved(it.pid), pr = prof(it.pid), o = { it: it, b: b, lines: [], left: it.qty }; if (!b) { o.why = 'bundle'; return o; }
            var rm = {}, nr0 = {}, wr = weightRank(C, pr.w6), heavy = !!R.heavy && wr != null && wr >= 0.75, fast = !!R.fast && !!C.fast[it.pid], key = areaKey(pr), mine = C.area[key];
            var name = AREAS.filter(function (a) { return a[0] === key; })[0][1], isLong = slotLen(it.len) >= 7, quick = null;
            function room(p) { return rm[p.id] === undefined ? (rm[p.id] = mixed(p, it, ex) ? 0 : roomFor(p, it, b, ex)) : rm[p.id]; }
            function near(p) { return nr0[p.id] === undefined ? (nr0[p.id] = nearAlike(p, it.pid, ex)) : nr0[p.id]; }
            function used(p) { return o.lines.some(function (l) { return l.place === p.id; }); }
            function pids(p) { var m = {}; rowsAt(p, ex).forEach(function (r) { if (r.qty > 0) m[r.b.pid] = 1; }); return Object.keys(m); }
            function has(p) { return pids(p).indexOf(String(it.pid)) >= 0; }
            function put(p, why, txt) {
                var c = room(p); if (c < 1) return false; var q = Math.min(o.left, c * b.bars), nr = near(p);
                (ex[p.id] || (ex[p.id] = [])).push({ b: { pid: String(it.pid), len: it.len, state: it.state, color: it.color }, qty: q }); if (p.path.some(function (a) { return a !== p && a.maxKg; })) rm = {}; else delete rm[p.id];
                o.left = r2(o.left - q); o.lines.push({ place: p.id, qty: q, why: why, txt: txt, near: nr }); return true;
            }
            function same(list) { list.forEach(function (p) { if (o.left > 0 && has(p) && !used(p)) put(p, 'same'); }); }
            // המדף הריק הטוב ביותר לפי הציון. קודם בלי פרופיל דומה לידו
            function best(list, cost) {
                var L = list.filter(function (p) { return !used(p) && !pids(p).length && room(p) > 0; }).map(function (p, i) { return { p: p, c: cost(p), i: i }; }).sort(function (a, c) { return a.c - c.c || a.i - c.i; }).map(function (x) { return x.p; });
                return L.filter(function (p) { return !near(p); })[0] || L[0];
            }
            function all(list, cost, why, txt) { var p; while (o.left > 0 && (p = best(list, cost))) if (!put(p, why, txt(p))) break; }
            function far(p) { return C.pos[p.parentId] || 0; }
            function lvl(p) { return level(C, p); }
            // מה שיוצא הרבה: קרוב ונמוך. כל השאר: ככל שהפרופיל כבד יותר כך נמוך יותר, ומשאירים את הקרוב למה שיוצא הרבה
            function cost(p) { return fast ? far(p) + lvl(p) + (quick ? 10 * away(p) : 0) + (heavy && C.deep ? 10 * steps(p) : 0) : (heavy && C.deep ? low(p) : (R.heavy && wr != null ? Math.abs(lvl(p) - (1 - wr)) : 0) + (steps(p) === 0 ? 0.5 : 0)) + (quick ? (inQ(p) ? (heavy ? 0.5 : 3 * (1 - lvl(p)) + 1 - far(p)) : 0.25 * far(p)) : R.fast ? 0.5 * (1 - far(p)) : 0.5 * far(p)); }
            // המדפים שנבחרו לכבדים: 0. כשהם מלאים, המדף שמעליהם, ורק בסוף מתחתיהם
            function steps(p) { var D = C.deep, v; if (!D) return null; v = D.up * (kidsOf(p.parentId).indexOf(p) + 1); return v > D.hi ? v - D.hi : v < D.lo ? 100 + D.lo - v : 0; }
            function low(p) { return C.deep ? 10 * steps(p) + lvl(p) : lvl(p); }
            // בתוך הקנטיליברים שנבחרו למה שיוצא הרבה: 0. כשהם מלאים, הבא אחריהם, ורק בסוף מה שלפניהם
            function inQ(p) { return !!quick && quick.indexOf(X.by[p.parentId]) >= 0; }
            function rest(p) { return !inQ(p); }
            function away(p) { var i = C.cols.indexOf(X.by[p.parentId]), a = C.cols.indexOf(C.quick[0]), z = a + C.quick.length - 1; return i > z ? i - z : i < a ? C.cols.length + a - i : 0; }
            function say(p) {
                if (!fast && inQ(p)) return 'שאר האזור מלא, לכן בקנטיליבר של מה שיוצא הרבה';
                if (heavy && C.deep && !fast) return steps(p) ? 'פרופיל כבד, והמדפים שנבחרו לכבדים מלאים' : 'פרופיל כבד, לכן במדפים שנבחרו לכבדים';
                var low = lvl(p) <= 0.35, by = far(p) <= 0.35, t = fast && quick ? (inQ(p) ? 'יוצא הרבה, לכן בקנטיליברים שנבחרו לזה' + (low ? ' ובמדף נמוך' : '') : 'יוצא הרבה, והקנטיליברים שנבחרו לזה מלאים') : fast ? (low && by ? 'יוצא הרבה, לכן קרוב ליציאה ובמדף נמוך' : low ? 'יוצא הרבה, לכן במדף נמוך' : by ? 'יוצא הרבה, לכן קרוב ליציאה' : '') : heavy && low ? 'פרופיל כבד, לכן במדף נמוך' : '';
                return t || 'מדף ריק' + (mine ? ' באזור של ' + name : '');
            }
            // סחורה צבועה שמחכה ללקוח עומדת בנפרד מהמלאי
            if (it.state === 'painted' && C.cust) {
                same(G.cust); all(G.cust, function (p) { return heavy ? low(p) : 0; }, 'free', function () { return 'סחורה שחזרה מצביעה, בנפרד מהמלאי'; }); share(G.cust); return o;
            }
            function share(list) {
                if (R.kinds === 1) return;
                list.forEach(function (p) { if (o.left > 0 && !used(p) && pids(p).length === 1 && !has(p) && !near(p) && room(p) > 0) put(p, 'part', 'אין מדף ריק מתאים, ולכן יחד עם עוד פרופיל אחד'); });
            }
            var work = mine ? G.main.filter(function (p) { return mine.indexOf(X.by[p.parentId]) >= 0; }) : G.main.filter(function (p) { var c = X.by[p.parentId]; return !AREAS.some(function (a) { return C.area[a[0]] && C.area[a[0]].indexOf(c) >= 0; }); });
            // האזור של הסוג קודם: אם אין בו אף קנטיליבר שנבחר למה שיוצא הרבה, נשארים באזור, קרוב ליציאה ונמוך
            quick = C.quick && work.some(function (p) { return C.quick.indexOf(X.by[p.parentId]) >= 0; }) ? C.quick : null;
            if (isLong && C.long) { same(G.long); all(G.long, function (p) { return heavy ? low(p) : cost(p); }, 'free', function () { return 'המקום של המוטות הארוכים'; }); }
            var K = num(R.shelves) || 99, here = function () { return G.main.filter(has).concat(o.lines.map(function (l) { return X.by[l.place]; }).filter(function (p) { return G.main.indexOf(p) >= 0 && !has(p); })); };
            same(G.main);
            // יורם 29.12: פרופיל בלי הזמנות הוא פרופיל רגיל. לאחסון הולך רק העודף, אף פעם לא בגלל שאין היסטוריה
            while (o.left > 0 && here().length < K) {
                // קודם בתוך הקנטיליברים והמדפים שנבחרו
                var W = work, keep = function (f) { var q = W.filter(function (p) { return f(p) && !used(p) && !pids(p).length && room(p) > 0; }); if (q.length) W = q; };
                // יורם 29.12: בקנטיליברים שנבחרו למה שיוצא הרבה עומד רק מה שיוצא הרבה, גם אם הוא כבד. כל השאר בהמשך האזור
                if (quick) keep(fast ? inQ : rest); if (heavy && C.deep) keep(function (p) { return steps(p) === 0; });
                var H = here(), side = H.length ? W.filter(function (p) { return H.some(function (q) { return beside(p, q); }); }) : [], next = best(side.filter(function (p) { return H.some(function (q) { return q.parentId === p.parentId; }); }), cost) || best(side, cost), p = next || best(W, cost);
                if (!p || !put(p, 'free', next ? 'ליד המדף הראשון של הפרופיל' : say(p))) break;
            }
            if (C.stor && !heavy) { same(G.stor); all(G.stor, function () { return 0; }, 'free', function () { return 'מעבר למדפים הקבועים, לכן באחסון'; }); share(G.stor); } // אין שם מדף ריק: יחד עם עוד פרופיל אחד, ורק אחר כך בחזרה למחסן
            // עודף כבד לא עולה לאחסון: נשאר באזור שלו, רחוק מהיציאה ונמוך. עודף קל שאין לו מקום באחסון: למעלה
            var out = quick && !fast ? work.filter(rest) : work, more = function (L) { all(L, function (p) { return (heavy ? low(p) : 1 - lvl(p)) + 1 - far(p); }, 'free', function (p) { return !fast && inQ(p) ? say(p) : heavy ? 'עודף כבד, לכן לא באחסון למעלה' : 'עודף, במדף פנוי באזור שלו'; }); };
            more(out); share(out); more(work); share(work);
            return o;
        });
    }
    // מדף סמוך: מעליו או מתחתיו באותו קנטיליבר, או באותו גובה בקנטיליבר שליד
    function beside(p, q) {
        var a = kidsOf(p.parentId), b = kidsOf(q.parentId), i = a.indexOf(p), j = b.indexOf(q); if (p.parentId === q.parentId) return Math.abs(i - j) === 1;
        var P1 = X.by[p.parentId], Q1 = X.by[q.parentId]; if (!P1 || !Q1 || P1.parentId !== Q1.parentId || i !== j) return false; var k = kidsOf(P1.parentId); return Math.abs(k.indexOf(P1) - k.indexOf(Q1)) === 1;
    }

    function pickSel(id, lab, opts, v) { return '<label>' + lab + '<select id="' + id + '">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v == null ? '' : v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>'; }
    function rulesOpen() {
        openDlg({ kind: 'rules', live: rulesLive }, rulesHtml(S.rules || {})); S.dlg.tops = val('ruStorage') + '|' + val('ruCustomer'); }
    function rulesHtml(R) {
        var A = R.areas || {}, tops = kidsOf(0).filter(function (p) { return shelves(p).length; }), cols = parentsOfShelves([X.by[R.storage], X.by[R.customer]]), many = tops.length > 1;
        // בכל שדה אפשר להשאיר "לא נקבע", ואז אסקור לא מתחשב בו
        var none = ['', 'לא נקבע'], place = function (p) { return [p.id, pathText(p)]; }, col = function (p) { return [p.id, label(p)]; }, first = cols[0], last = cols[cols.length - 1];
        var all = parentsOfShelves().filter(function (c) { return cols.indexOf(c) >= 0; });
        var h = '<h3>כללי סידור</h3><div class="sub">אסקור ממליץ על מדף לפי הכללים האלה. תמיד אפשר לשנות אותם.</div><h4>המבנה</h4><div class="grid">' +
            pickSel('ruBottom', 'מדף 1 הוא', [none, ['1', 'התחתון'], ['0', 'העליון']], R.bottom == null ? '' : R.bottom ? '1' : '0') +
            (cols.length > 1 ? pickSel('ruNear', 'הכי קרוב ליציאה', [none, ['first', label(first)], ['last', label(last)]], R.near) : '') +
            pickSel('ruLong', 'למוטות של 7 ו-8 מטר', [none].concat(all.map(col)), R.long) + '</div><h4>מה שמים איפה</h4><div class="grid">' +
            pickSel('ruKinds', 'פרופילים על מדף אחד', [none, ['1', 'תמיד אחד'], ['2', 'אחד, ובמקרה חריג שניים באותו צבע']], R.kinds) +
            pickSel('ruShelves', 'מדפים קבועים לפרופיל', [none, ['1', 'אחד'], ['2', 'עד 2 סמוכים'], ['3', 'עד 3 סמוכים'], ['4', 'עד 4 סמוכים']], R.shelves) +
            (many ? pickSel('ruStorage', 'עודף של פרופיל', [none].concat(tops.map(place)), R.storage) + pickSel('ruCustomer', 'חזר מצביעה ומחכה ללקוח', [none].concat(tops.map(place)), R.customer) : '') + '</div>';
        // שורה של "מאיזה עד איזה". מי ששמר קודם "קרוב ליציאה" רואה את זה עד שהוא בוחר קנטיליברים
        var row = function (k, t, z, L, zero) { z = z || {}; return '<div class="grid ru"><div>' + t + '</div>' + pickSel('ruF_' + k, 'מ', [zero || none].concat(L), z.from) + pickSel('ruT_' + k, 'עד', [none].concat(L), z.to) + '</div>'; };
        var C = cols.map(col), tall = cols.slice().sort(function (a, b) { return kidsOf(b.id).length - kidsOf(a.id).length; })[0], M = tall ? kidsOf(tall.id).map(function (p, i) { return [i + 1, label(p)]; }) : [], rows = '';
        if (C.length > 1) rows += row('fast', 'מה שיוצא הרבה', R.fastArea, C, old('fast', 'fastArea') ? ['', 'קרוב ליציאה'] : null);
        if (M.length > 1) rows += row('heavy', 'פרופילים כבדים', R.heavyShelves, M, old('heavy', 'heavyShelves') ? ['', 'עדיף נמוך'] : null);
        if (C.length > 1) rows += AREAS.map(function (a) { return row(a[0], a[1], A[a[0]], C); }).join('');
        if (rows) h += '<h4>מאיפה עד איפה</h4>' + rows;
        return h + foot();
    }
    function old(k, z) { var R = S.rules || {}; return !!R[k] && !R[z]; }
    function rulesRead() {
        var n = function (id) { var v = val(id); return v ? Number(v) : null; }, R = { bottom: val('ruBottom') ? val('ruBottom') === '1' : null, near: val('ruNear') || null, long: n('ruLong'), fast: old('fast', 'fastArea'), heavy: old('heavy', 'heavyShelves'), kinds: n('ruKinds'), shelves: n('ruShelves'), storage: n('ruStorage'), customer: n('ruCustomer'), areas: {} };
        var two = function (k) { var x = n('ruF_' + k), y = n('ruT_' + k); return x || y ? { from: x || y, to: y || x } : null; }, z = two('fast'); if (z) { R.fast = true; R.fastArea = z; } z = two('heavy'); if (z) { R.heavy = true; R.heavyShelves = z; }
        AREAS.forEach(function (a) { var q = two(a[0]); if (q) R.areas[a[0]] = q; }); return R;
    }
    // סוגים שונים לא חולקים קנטיליבר, והאחסון והמקום של הלקוחות הם שני מקומות
    function rulesBad(R) {
        if (R.storage && R.storage === R.customer) return 'האחסון והסחורה שמחכה ללקוח לא יכולים להיות באותו מקום.';
        var o = parentsOfShelves(), at = function (id) { return o.indexOf(X.by[id]); }, hit = '', busy = {};
        AREAS.forEach(function (a) { var z = R.areas[a[0]]; if (!z) return; for (var i = Math.min(at(z.from), at(z.to)); i <= Math.max(at(z.from), at(z.to)); i++) { if (busy[i] && !hit) hit = label(o[i]) + ' נמצא גם ב' + busy[i] + ' וגם ב' + a[1] + '.'; busy[i] = a[1]; } });
        return hit;
    }
    function rulesLive() {
        // רשימות הקנטיליברים בלי האחסון ובלי המקום של הלקוחות, ולכן הן מתעדכנות כשבוחרים אותם
        var d = S.dlg, k = val('ruStorage') + '|' + val('ruCustomer'); if (d.tops !== undefined && k !== d.tops) { d.tops = k; var id = (document.activeElement || {}).id; fill(rulesHtml(rulesRead())); if (id && document.getElementById(id)) document.getElementById(id).focus(); saveBtn(document.getElementById('whSave'), dirty()); }
        var t = rulesBad(rulesRead()); msg(t); if (t) saveBtn(document.getElementById('whSave'), false); }
    function rulesSave() { var R = rulesRead(); if (rulesBad(R)) return; return send('klil_wh_rules_save', { p_id: S.rulesId, p: R }, function () { return 'הכללים נשמרו'; }); }
    function recOpen(b, have) { openDlg({ kind: 'rec', b: b, have: have, qty: have, always: true, ed: -1 }, ''); dlgEl().firstChild.style.maxWidth = '780px'; recCalc(); recDraw(); }
    function recCalc() { var d = S.dlg, b = d.b, q = Math.min(num(d.qty), d.have); d.ed = -1; d.rec = q > 0 ? advise([{ pid: b.pid, len: b.len, state: b.state, color: b.color, qty: q }])[0] : { b: saved(b.pid), lines: [], left: 0, why: saved(b.pid) ? '' : 'bundle' }; }
    function bundles(q, b) { var n = Math.ceil(q / b.bars - 1e-9); return (n === 1 ? 'חבילה אחת' : fmt(n) + ' חבילות') + ', ' + fmt(q) + ' מוטות'; }
    function recDraw() {
        var d = S.dlg, b = d.b, p = prof(b.pid), R = d.rec, sure = (dims(p) || {}).sure;
        var h = '<h3>שים במקום</h3><div class="box"><b>' + esc(pName(p)) + '</b> ' + esc(p.desc) + ', ' + lenText(b.len) + ', ' + esc(stateText(b.state, b.color)) + '<div class="d">ללא מיקום: ' + fmt(d.have) + ' מוטות</div></div>';
        if (R.why === 'bundle') {
            fill(h + '<div class="box">אין עדיין המלצה. חסר גודל החבילה של הפרופיל הזה: ' + (sure ? 'כמה מוטות יש בחבילה.' : 'כמה מוטות יש בחבילה, ומה הרוחב והגובה שלה.') + ' ממלאים פעם אחת, ואסקור זוכר.</div>' +
                '<div class="foot"><button type="button" class="primary" onclick="KlilWarehouse.rc(\'plan\')">תכנון חבילה</button><button type="button" onclick="KlilWarehouse.rc(\'hand\')">בחר מדף לבד</button>' + CANCEL + '</div>'); return;
        }
        h += '<div class="grid"><label>כמה מוטות<input type="number" inputmode="numeric" min="0" step="any" id="whQty" value="' + esc(d.qty) + '" oninput="KlilWarehouse.rc(\'qty\',this.value)"></label></div><div id="whRec"></div>' + foot('אשר');
        fill(h); recBody();
    }
    function recBody() {
        var d = S.dlg, R = d.rec, e = document.getElementById('whRec'); if (!e) return;
        var h = '';
        if (R.lines.length) {
            h += '<h4>ההמלצה של אסקור</h4>' + table([['לאן', 330], ['כמה', 160], ['', 70]]);
            R.lines.forEach(function (l, i) {
                var t = l.place && X.by[l.place], c = t && l.why === 'own' ? roomFor(t, { pid: d.b.pid, len: d.b.len }, R.b, {}) : null, n = [];
                if (l.why !== 'own') n.push(l.txt || WHY[l.why]);
                if (t && c != null && Math.ceil(num(l.qty) / R.b.bars - 1e-9) > c) n.push(c > 0 ? 'לפי החישוב נכנסות שם רק ' + bundles(c * R.b.bars, R.b) : 'לפי החישוב אין שם מקום');
                if (t && l.why === 'own' && mixed(t, d.b, {})) n.push(mixText(mixed(t, d.b, {})).slice(0, -1));
                var nr = t && nearAlike(t, d.b.pid, {}); if (nr) n.push('שים לב: ' + (nr.p === t ? 'על המדף' : 'במדף ליד') + ' יש פרופיל דומה, ' + pName(prof(nr.pid)));
                h += '<tr><td><b>' + (t ? esc(pathText(t)) : 'עוד לא נבחר מדף') + '</b>' + (n.length ? '<div class="d">' + esc(n.join('. ')) + '</div>' : '') + '</td><td data-l="כמה">' + (num(l.qty) > 0 ? bundles(num(l.qty), R.b) : '') + '</td>' +
                    '<td class="act">' + (d.ed === i ? '' : '<button type="button" class="sm" onclick="KlilWarehouse.rc(\'ed\',' + i + ')">שנה</button>') + '</td></tr>';
            });
            h += '</tbody></table>';
        }
        if (d.ed >= 0) {
            var L = R.lines[d.ed]; h += '<h4>שינוי</h4><div class="box"><div class="grid"><label>כמה מוטות<input type="number" inputmode="numeric" min="0" step="any" id="whRq2" value="' + esc(L.qty) + '" onchange="KlilWarehouse.rc(\'lq\',this.value)"></label>' + (outRaw(d.b, L.place || d.pick) ? whyInp(L.reason, 'whRy', 'KlilWarehouse.rc(\'why\',this.value)') : '') + '</div>' + choose(d, { b: d.b, q: num(L.qty), from: 0, ex: recEx(L), call: 'rc', pad: 26 }) + '</div>';
        }
        var sum = R.lines.reduce(function (a, l) { return a + num(l.qty); }, 0), want = Math.min(num(d.qty), d.have), rest = r2(want - sum), up = {}, notes = [];
        if (rest > 0) h += '<div class="box">' + (R.lines.length ? 'נשארים ללא מיקום: ' + fmt(rest) + ' מוטות.' : 'לא נמצא מדף מתאים.') + '' + (d.touched ? '' : ' אין להם מקום במדפים לפי הנפח, המשקל והאורך.') + '</div>';
        if (!(prof(d.b.pid).w6 > 0) && R.lines.length) h += '<div class="d">אין לפרופיל משקל בקטלוג, ולכן המשקל לא נבדק.</div>';
        R.lines.forEach(function (l) { var t = l.place && X.by[l.place]; if (t && isUp(t)) { var a = t.path.filter(function (x) { return /גלריה|קומה עליונה/.test(x.kind + ' ' + x.name); })[0]; up[a.id] = up[a.id] || { t: t, q: 0 }; up[a.id].q += num(l.qty); } });
        Object.keys(up).forEach(function (k) { h += floorNote({ b: d.b, from: 0 }, up[k].t, up[k].q); });
        var y0 = freeY(); e.innerHTML = h; if (d.ed >= 0) choosePaint(d, y0); recCheck(); if (d.ed >= 0) warnOut(R.lines[d.ed], outRaw(d.b, R.lines[d.ed].place || d.pick));
    }
    function recEx(but) { var ex = {}; S.dlg.rec.lines.forEach(function (l) { if (l !== but && l.place && num(l.qty) > 0) (ex[l.place] || (ex[l.place] = [])).push({ b: S.dlg.b, qty: num(l.qty) }); }); return ex; }
    function recCheck() {
        var d = S.dlg, R = d.rec, sum = R.lines.reduce(function (a, l) { return a + num(l.qty); }, 0), dry = R.lines.some(function (l) { return outRaw(d.b, l.place) && !String(l.reason || '').trim(); });
        var twice = {}, dup = R.lines.some(function (l) { var x = twice[l.place]; twice[l.place] = 1; return l.place && x; });
        d.block = !R.lines.length || dup || dry || sum > d.have || num(d.qty) > d.have || R.lines.some(function (l) { return !l.place || !(num(l.qty) > 0); });
        saveBtn(document.getElementById('whSave'), !d.block);
        msg(num(d.qty) > d.have || sum > d.have ? 'יש רק ' + fmt(d.have) + ' מוטות ללא מיקום.' : dup ? 'אותו מדף מופיע פעמיים.' : dry ? WHYOUT : '');
    }
    function rc(k, v, base) {
        var d = S.dlg; if (!d || d.kind !== 'rec' || d.busy) return;
        if (k === 'plan') { var id = d.b.pid; shut(); if (S.prod !== id) go(function () { S.prod = id; planLoad(); }); var f = document.getElementById('whCb'); if (f) f.focus(); return; }
        if (k === 'hand') { shut(); return openMove({ kind: 'move', b: d.b, from: 0, side: 0, have: d.have, to: null, toSide: 0 }); }
        if (k === 'qty') { d.qty = v; d.touched = false; recCalc(); }
        else if (k === 'ed') { lookBack(d); d.ch = {}; d.ed = v; d.pick = d.rec.lines[v].place; }
        else if (/^(man|show|back)$/.test(k)) chose(d, k, v);
        else {
            var L = d.rec.lines[d.ed]; if (!L) return; d.touched = true; L.why = 'own';
            if (k === 'why') { L.reason = v; return recCheck(); }
            if (k === 'lq') L.qty = num(v);
            else { if (!chose(d, k, v)) d.pick = pickTo(v, base); L.place = d.pick && holds(X.by[d.pick]) ? d.pick : null; }
        }
        recBody();
    }
    // כל שורה נרשמת בשרת כהעברה משלה, עם מי ומתי. אם משהו נעצר באמצע, אומרים בדיוק מה כן נרשם
    async function recRun(d) {
        var b = d.b, done = 0, n = 0, bad = null, btn = document.getElementById('whSave'); d.busy = true; saveBtn(btn, false); msg('רושם...');
        for (var i = 0; i < d.rec.lines.length && !bad; i++) {
            var l = d.rec.lines[i], r = await rpc('klil_wh_move', { p: { profileId: b.pid, lengthM: b.len, state: b.state, color: b.color, qty: num(l.qty), toPlace: l.place, toSide: null, note: outRaw(b, l.place) ? outNote(l.reason) : '' } });
            if (r && r.ok) { done += num(l.qty); n++; } else bad = r || {};
        }
        d.busy = false; shut();
        if (bad) toast((n ? 'נרשמו רק ' + fmt(done) + ' מוטות ב-' + fmt(n) + ' מדפים. ' : 'לא נרשם. ') + reason(bad), 'error');
        else toast(fmt(done) + ' מוטות של ' + pName(prof(b.pid)) + ' רשומים עכשיו ' + (n === 1 ? 'ב' + pathText(X.by[d.rec.lines[0].place]) : 'ב-' + fmt(n) + ' מדפים') + '.', 'success');
        await refresh();
    }
    // ---------- המלצה לקונטיינר שלם (יורם 28.12: "כל פעם שאת רואה בפקינג ליסט... איפה ההמלצה של איפה לשים") ----------
    // לפני ההגעה: רואים ומדפיסים, שום דבר לא נרשם. אחרי הקליטה: אותו חלון על מה שנכנס בפועל, ומאשרים שורה או הכול
    async function fresh() { while (S.loading) await new Promise(function (k) { setTimeout(k, 60); }); await refresh(); }
    async function ready() { css(); await fresh(); return S.loaded && !!X && X.leaves.length > 0; }
    async function before() { try { css(); await fresh(); if (S.error || !S.loaded || !X.leaves.length) return null; var o = {}; buckets().forEach(function (b) { o[b.key] = b.un; }); return o; } catch (e) { return null; } }
    async function landed(was, title) {
        if (!was) return; await fresh(); if (S.error) return;
        var L = buckets().map(function (b) { return { pid: b.pid, len: b.len, state: b.state, color: b.color, qty: Math.min(r2(b.un - num(was[b.key])), b.un) }; }).filter(function (x) { return x.qty > 0; });
        if (L.length) contOpen(L, title, true);
    }
    async function container(list, title, note) {
        if (!(await ready())) return toast(S.error || 'עוד אין מדפים. קודם בונים את המחסן ב"בניית מחסן".', 'error');
        var m = {}, L = [];
        list.forEach(function (x) { if (!(num(x.qty) > 0)) return; var k = [x.pid, num(x.len), x.color || ''].join('|'), o = m[k]; if (!o) L.push(o = m[k] = { pid: String(x.pid), len: num(x.len), state: x.color ? 'painted' : 'raw', color: x.color || '', qty: 0, per: 0 }); o.qty = r2(o.qty + num(x.qty)); if (num(x.per) > 0) o.per = Math.floor(num(x.per)); });
        contOpen(L, title, false, note);
    }
    function contOpen(L, title, real, note) {
        openDlg({ kind: 'cont', items: L, title: title, real: real, note: note || '', always: true, ed: null, fill: {} }, ''); dlgEl().firstChild.style.maxWidth = '980px'; dlgEl().style.zIndex = 1000012;
        contCalc(); contDraw();
    }
    // הגדולים קודם, כדי שיקבלו מדף ריק, והמעטים משלימים. מה שכבר אושר לא מחושב שוב
    function contCalc() {
        var d = S.dlg, todo = d.items.filter(function (it) { return !it.done && !it.own; }), vol = function (it) { var b = saved(it.pid); return b ? Math.ceil(it.qty / b.bars) * b.w * b.h : 0; };
        var ex = {}; d.items.forEach(function (it) { if (it.own && !it.done) it.rec.lines.forEach(function (l) { if (l.place) (ex[l.place] || (ex[l.place] = [])).push({ b: it, qty: num(l.qty) }); }); });
        advise(todo.slice().sort(function (a, b) { return vol(b) - vol(a); }), ex).forEach(function (o) { o.it.rec = o; });
        d.items.sort(function (a, b) { return nat(pName(prof(a.pid)), pName(prof(b.pid))) || a.len - b.len || nat(a.color, b.color); });
    }
    // מה שאר הקונטיינר תופס במדפים, בלי השורה שבודקים
    function contEx(but) { var ex = {}; S.dlg.items.forEach(function (it) { if (it.done || !it.rec) return; it.rec.lines.forEach(function (l) { if (l !== but && l.place && num(l.qty) > 0) (ex[l.place] || (ex[l.place] = [])).push({ b: it, qty: num(l.qty) }); }); }); return ex; }
    function lineBad(it) { var t = {}, s = 0; return it.rec.lines.some(function (l) { s += num(l.qty); if (!l.place || !(num(l.qty) > 0) || t[l.place] || (S.dlg.real && outRaw(it, l.place) && !String(l.reason || '').trim())) return true; t[l.place] = 1; return false; }) || r2(s) > it.qty; }
    function contBlock() {
        var d = S.dlg, L = d.items.filter(function (it) { return !it.done && it.rec.lines.length; }), b = document.getElementById('whSave'); d.block = !L.length || L.some(lineBad); if (b) saveBtn(b, !d.block && !d.busy);
        d.items.forEach(function (it, i) { var o = document.getElementById('cok' + i); if (o) o.disabled = !!d.busy || lineBad(it); });
        if (!d.busy) msg(d.real && d.items.some(function (it) { return !it.done && it.rec.lines.some(function (l) { return outRaw(it, l.place) && !String(l.reason || '').trim(); }); }) ? WHYOUT : '');
    }
    function contDraw() {
        var d = S.dlg, R = d.real, miss = [], seen = {}, on = 0, q = 0, open = 0, rest = 0, pl = {};
        d.items.forEach(function (it) { if (it.rec.why === 'bundle' && !it.done) { if (!seen[it.pid]) { seen[it.pid] = 1; miss.push(it); } } if (it.done) return; q += it.qty; var s = 0; it.rec.lines.forEach(function (l) { s += num(l.qty); if (l.place) pl[l.place] = 1; }); on += s; rest += Math.max(0, it.qty - s); if (it.rec.lines.length) open++; });
        var h = '<h3>איפה לשים · ' + esc(d.title) + '</h3><div class="sub">' + (R ? 'הסחורה נכנסה למלאי ועוד אין לה מקום. ' : 'המלצה בלבד, לפני שהסחורה הגיעה. המקומות נרשמים אחרי הקליטה. ') +
            (q ? fmt(q) + ' מוטות' + (on ? ', מהם ' + fmt(on) + ' מומלצים ב-' + fmt(Object.keys(pl).length) + ' מדפים' : '') + (rest > 0 ? '. ' + fmt(rest) + ' בלי המלצה' : '') + '.' : 'הכול נרשם.') + (d.note ? ' ' + esc(d.note) : '') + '</div>';
        if (miss.length) {
            h += '<h4>חסר גודל חבילה</h4>' + table([['פרופיל', 330], ['מוטות בחבילה', 120], ['רוחב, ס״מ', 100], ['גובה, ס״מ', 100]]);
            miss.forEach(function (it) {
                var p = prof(it.pid); if (!d.fill[it.pid]) d.fill[it.pid] = { bars: it.per || '', w: '', h: '' };
                h += '<tr><td><b>' + esc(pName(p)) + '</b> ' + esc(p.desc) + (it.per ? '<div class="d">מוטות בחבילה לפי רשימת האריזה</div>' : '') + '</td><td data-l="מוטות בחבילה">' + fillInp(it.pid, 'bars', 'מוטות בחבילה') + '</td><td data-l="רוחב" id="cfw' + esc(it.pid) + '">' + fillCell(it.pid, 'w', 'רוחב') + '</td><td data-l="גובה" id="cfh' + esc(it.pid) + '">' + fillCell(it.pid, 'h', 'גובה') + '</td></tr>';
            });
            h += '</tbody></table><div class="bar" style="margin-top:8px"><button type="button" id="whCtF" onclick="KlilWarehouse.ct(\'fs\')">שמור גודל חבילה</button><span class="d">ממלאים פעם אחת לכל פרופיל, ואסקור זוכר.</span></div>';
        }
        if (d.items.some(function (it) { return it.rec.lines.length || it.done || it.rec.why !== 'bundle'; })) {
            h += '<h4>ההמלצה של אסקור</h4>' + table([['פרופיל', 230], ['אורך', 60], ['צבע', 124], ['כמה', 150], ['לאן', 270], ['', R ? 120 : 70]]);
            d.items.forEach(function (it, i) {
                if (it.rec.why === 'bundle' && !it.done) return;
                var p = prof(it.pid), b = it.rec.b, head = function (first) { return '<tr' + (first ? ' class="first"' : '') + '><td' + (first ? '' : ' class="e"') + '>' + (first ? '<b>' + esc(pName(p)) + '</b> ' + esc(p.desc) + (it.per && b && it.per !== b.bars ? '<div class="d">ברשימת האריזה ' + fmt(it.per) + ' בחבילה, באסקור רשום ' + fmt(b.bars) + '</div>' : '') : '') + '</td><td data-l="אורך"' + (first ? '' : ' class="e"') + '>' + (first ? lenText(it.len) : '') + '</td><td data-l="צבע"' + (first ? '' : ' class="e"') + '>' + (first ? esc(colorText(it.color) || 'גולמי') : '') + '</td>'; }, s = 0;
                it.rec.lines.forEach(function (l, j) {
                    s += num(l.qty); var t = l.place && X.by[l.place], n = [], ed = d.ed && d.ed[0] === it && d.ed[1] === j;
                    if (!it.done && t) {
                        if (l.why !== 'own') n.push(l.txt || WHY[l.why]);
                        else { var c = roomFor(t, it, b, contEx(l)); if (Math.ceil(num(l.qty) / b.bars - 1e-9) > c) n.push(c > 0 ? 'לפי החישוב נכנסות שם רק ' + bundles(c * b.bars, b) : 'לפי החישוב אין שם מקום'); var mx = mixed(t, it, contEx(l)); if (mx) n.push(mixText(mx).slice(0, -1)); }
                        var nr = nearAlike(t, it.pid, contEx(l)); if (nr) n.push('שים לב: ' + (nr.p === t ? 'על המדף' : 'במדף ליד') + ' יש פרופיל דומה, ' + pName(prof(nr.pid)));
                    }
                    h += head(j === 0) + '<td data-l="כמה">' + (num(l.qty) > 0 ? bundles(num(l.qty), b) : '') + '</td><td data-l="לאן">' + (t ? esc(pathText(t)) : 'עוד לא נבחר מדף') + (n.length ? '<div class="d">' + esc(n.join('. ')) + '</div>' : '') + '</td><td class="act">' +
                        (it.done ? (j === 0 ? 'נרשם' : '') : (R && j === 0 ? '<button type="button" class="sm" id="cok' + i + '" onclick="KlilWarehouse.ct(\'ok\',' + i + ')">אשר</button>' : '') + (ed ? '' : '<button type="button" class="sm" onclick="KlilWarehouse.ct(\'ed\',' + i + ',' + j + ')">שנה</button>')) + '</td></tr>';
                    if (ed) h += '<tr><td colspan="6"><div class="grid"><label>כמה מוטות<input type="number" inputmode="numeric" min="0" step="any" id="whCq" value="' + esc(l.qty) + '" oninput="KlilWarehouse.ct(\'lq\',this.value)" onchange="KlilWarehouse.ct(\'draw\')"></label>' + (R && outRaw(it, l.place || d.pick) ? whyInp(l.reason, 'whCy', 'KlilWarehouse.ct(\'why\',this.value)') : '') + '</div>' + choose(d, { b: it, q: num(l.qty), from: 0, ex: contEx(l), call: 'ct', pad: 14 }) + '</td></tr>';
                });
                var left = r2(it.qty - s);
                if (!it.done && left) h += head(!it.rec.lines.length) + '<td data-l="כמה">' + (left > 0 ? fmt(left) + ' מוטות' : '') + '</td><td data-l="לאן">' + (left > 0 ? (it.own ? 'יישארו ללא מיקום' : 'אין להם מקום במדפים לפי הנפח, המשקל והאורך') : 'יש רק ' + fmt(it.qty) + ' מוטות') + '</td><td class="act"></td></tr>';
            });
            h += '</tbody></table>';
        }
        var up = {}; d.items.forEach(function (it) { if (it.done) return; it.rec.lines.forEach(function (l) { var t = l.place && X.by[l.place]; if (!t || !isUp(t)) return; var a = t.path.filter(function (x) { return /גלריה|קומה עליונה/.test(x.kind + ' ' + x.name); })[0], u = up[a.id] || (up[a.id] = { a: a, kg: kgOf(stockIn(a)), was: kgOf(stockIn(a)) }); u.kg += num(l.qty) * barKg(prof(it.pid), it.len); }); });
        Object.keys(up).forEach(function (k) { var u = up[k]; h += '<div class="box" style="margin-top:10px">עומס על הרצפה, ' + esc(pathText(u.a)) + ': עכשיו יש שם ' + fmt(u.was, 0) + ' ק״ג, ואחרי זה יהיו ' + fmt(u.kg, 0) + ' ק״ג. כדאי לוודא שהרצפה עומדת בזה.</div>'; });
        var nokg = d.items.filter(function (it) { return !it.done && it.rec.lines.length && !(prof(it.pid).w6 > 0); }); if (nokg.length) h += '<div class="d">בלי משקל בקטלוג, ולכן המשקל לא נבדק: ' + esc(nokg.map(function (it) { return pName(prof(it.pid)); }).join(', ')) + '</div>';
        h += '<div class="msg" id="whMsg" role="status"></div><div class="foot">' + (R && (open || d.busy) ? '<button type="button" id="whSave" class="klil-sr-off" onclick="KlilWarehouse.save()">אשר הכול</button>' : '') + (R && (open || d.busy) ? CANCEL : '') + (open ? '<button type="button" onclick="KlilWarehouse.ct(\'print\')">הדפס</button>' : '') + '</div>';
        var el = dlgEl(), y = el.scrollTop, y0 = freeY(), act = document.activeElement, fid = act && el.contains(act) ? act.id : ''; fill(h); if (d.ed) choosePaint(d, y0); el.scrollTop = y; if (fid && document.getElementById(fid)) document.getElementById(fid).focus(); contBlock(); fillPaint();
        if (d.ed && !d.ed[0].done) { var el2 = d.ed[0].rec.lines[d.ed[1]]; if (el2) warnOut(el2, outRaw(d.ed[0], el2.place || d.pick)); }
    }
    function fillInp(pid, k, lab) { return '<input type="number" inputmode="decimal" min="0" step="any" aria-label="' + lab + '" id="cf' + k + '_' + esc(pid) + '" style="width:80px" value="' + esc(S.dlg.fill[pid][k]) + '" oninput="KlilWarehouse.ct(\'f\',\'' + esc(pid) + '\',\'' + k + '\',this.value)">'; }
    // את הרוחב והגובה אסקור מחשב. רק כשהוא לא יודע, מבקשים אותם
    function fillCell(pid, k, lab) { var n = Math.floor(num(S.dlg.fill[pid].bars)), g = n > 0 && suggest(prof(pid), n); return g ? fmt(g[k]) : n > 0 ? fillInp(pid, k, lab) : ''; }
    function fillVals(pid) {
        var v = S.dlg.fill[pid], n = v ? Math.floor(num(v.bars)) : 0, g = n > 0 && suggest(prof(pid), n);
        if (g) return { bars: n, w: g.w, h: g.h, measured: false, lengths: LENS.slice(), rows: g.rows, perRow: g.perRow, lie: g.lie, stand: g.stand, extra: g.extra };
        return n > 0 && num(v.w) > 0 && num(v.h) > 0 ? { bars: n, w: num(v.w), h: num(v.h), measured: true, lengths: LENS.slice() } : null;
    }
    function fillPaint() { var b = document.getElementById('whCtF'); if (b) saveBtn(b, Object.keys(S.dlg.fill).some(function (k) { return !saved(k) && fillVals(k); })); }
    async function ct(k, a, b, c) {
        var d = S.dlg; if (!d || d.kind !== 'cont' || d.busy) return;
        if (k === 'print') return contPrint(d);
        if (k === 'f') { d.fill[a][b] = c; if (b === 'bars') { document.getElementById('cfw' + a).innerHTML = fillCell(a, 'w', 'רוחב'); document.getElementById('cfh' + a).innerHTML = fillCell(a, 'h', 'גובה'); } return fillPaint(); }
        if (k === 'draw') return setTimeout(function () { if (S.dlg === d && !d.busy) contDraw(); }, 300); // אחרי הלחיצה, כדי שלא תלך לאיבוד
        if (k === 'fs') {
            var bad = null, n = 0, L = Object.keys(d.fill).filter(function (x) { return !saved(x) && fillVals(x); }); d.busy = true; saveBtn(document.getElementById('whCtF'), false); msg('שומר...');
            for (var i = 0; i < L.length && !bad; i++) { var r = await rpc('klil_wh_bundle_save', { p_profile: L[i], p: fillVals(L[i]) }); if (r && r.ok) { S.bundles[L[i]] = [r.bundle].concat(S.bundles[L[i]] || []); n++; } else bad = r || {}; }
            d.busy = false; if (S.dlg !== d) return; contCalc(); contDraw(); render(); return bad ? toast(reason(bad), 'error') : toast(n === 1 ? 'גודל החבילה נשמר.' : 'נשמר גודל חבילה ל-' + fmt(n) + ' פרופילים.', 'success');
        }
        if (k === 'ok') return contRun(d, [d.items[a]]);
        if (/^(man|show|back)$/.test(k)) chose(d, k, a);
        else if (k === 'ed') { lookBack(d); d.ch = {}; d.ed = [d.items[a], b]; d.pick = d.items[a].rec.lines[b].place; }
        else {
            var it = d.ed && d.ed[0], l = it && it.rec.lines[d.ed[1]]; if (!l) return; it.own = true; l.why = 'own';
            if (k === 'why') { l.reason = a; return contBlock(); }
            if (k === 'lq') { l.qty = num(a); return contBlock(); } if (!chose(d, k, a)) d.pick = pickTo(a, b); l.place = d.pick && holds(X.by[d.pick]) ? d.pick : null;
        }
        contDraw();
    }
    // כל שורה נרשמת בשרת כהעברה משלה. שורה שנעצרה נשארת פתוחה עם מה שעוד לא נרשם
    async function contRun(d, L) {
        var bad = null, n = 0, at = {}; L = L.filter(function (it) { return !it.done && it.rec.lines.length && !lineBad(it); }); if (!L.length) return;
        d.busy = true; d.ed = null; Array.prototype.forEach.call(dlgEl().querySelectorAll('button:not(.x)'), function (b) { b.disabled = true; }); msg('רושם...');
        for (var i = 0; i < L.length && !bad; i++) {
            var it = L[i], lines = it.rec.lines, ok = [];
            for (var j = 0; j < lines.length && !bad; j++) { var l = lines[j], r = await rpc('klil_wh_move', { p: { profileId: it.pid, lengthM: it.len, state: it.state, color: it.color, qty: num(l.qty), toPlace: l.place, toSide: null, note: outRaw(it, l.place) ? outNote(l.reason) : '' } }); if (r && r.ok) { ok.push(l); n += num(l.qty); at[l.place] = 1; } else bad = r || {}; }
            if (ok.length === lines.length) it.done = true; else { ok.forEach(function (l) { it.qty = r2(it.qty - num(l.qty)); }); it.rec.lines = lines.filter(function (l) { return ok.indexOf(l) < 0; }); it.own = true; }
        }
        await fresh(); d.busy = false;
        if (S.dlg === d) contDraw();
        if (bad) toast((n ? 'נרשמו ' + fmt(n) + ' מוטות. השאר לא נרשם: ' : 'לא נרשם. ') + reason(bad), 'error'); else toast(fmt(n) + ' מוטות רשומים עכשיו ב-' + fmt(Object.keys(at).length) + ' מדפים.', 'success');
    }
    // דף לפורקים, עם לוגו. "מדף בפועל" נשאר ריק לכתיבה ביד כששמו במקום אחר
    function contPrint(d) {
        var w = window.open('', '_blank'); if (!w) return toast('הדפדפן חסם את חלון ההדפסה.', 'error');
        var logo = ''; try { logo = window.klilLogoBrandHtml(46); } catch (e) {}
        var td = function (v) { return '<td>' + v + '</td>'; }, rows = '';
        d.items.forEach(function (it) {
            var p = prof(it.pid), b = it.rec.b, s = 0, base = td('<b>' + esc(pName(p)) + '</b> ' + esc(p.desc)) + td(lenText(it.len)) + td(esc(colorText(it.color) || 'גולמי')), one = function (q, t) { rows += '<tr>' + base + td(b ? fmt(Math.ceil(q / b.bars - 1e-9)) : '') + td(fmt(q)) + td(t) + td('') + '</tr>'; };
            it.rec.lines.forEach(function (l) { s += num(l.qty); one(num(l.qty), l.place ? esc(pathText(X.by[l.place])) : ''); }); if (!it.done && it.qty - s > 0) one(r2(it.qty - s), b ? 'אין מדף מתאים' : 'חסר גודל חבילה');
        });
        w.document.write('<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="UTF-8"><title>איפה לשים ' + esc(d.title) + '</title><style>@page{size:A4 landscape;margin:10mm}body{margin:0;font-family:Arial,sans-serif;color:#1f2d3d;font-size:10.5pt}.t{display:flex;justify-content:space-between;align-items:center;margin-bottom:4mm}h1{font-size:16pt;color:#002060;margin:0}table{border-collapse:collapse;width:100%}thead{display:table-header-group}tr{break-inside:avoid}th,td{border:1px solid #b9c6d6;padding:1.6mm 2mm;text-align:right}th{background:#eef3f9;color:#002060;-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body><div class="t"><h1>איפה לשים · ' + esc(d.title) + '</h1>' + logo + '</div><table><thead><tr>' +
            ['פרופיל', 'אורך', 'צבע', 'חבילות', 'מוטות', 'לאן', 'מדף בפועל'].map(function (x) { return '<th>' + x + '</th>'; }).join('') + '</tr></thead><tbody>' + rows + '</tbody></table></body></html>');
        w.document.close(); setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 700);
    }
    // בחירת מקום שלב אחרי שלב: מחסן, קנטיליבר, מדף
    function pickHtml(pick, fn, skip) {
        var h = '', id = 0, lv = 0, path = pick ? X.by[pick].path : []; if (skip && path.length) { id = path[0].id; lv = 1; }
        while (true) {
            var ks = kidsOf(id); if (!ks.length) break; var cur = path[lv];
            h += '<label>' + esc(ks.every(function (k) { return k.kind === ks[0].kind; }) ? ks[0].kind : lv ? 'מקום' : 'איפה') + '<select id="whLv' + lv + '" onchange="' + fn + 'this.value,' + id + ')"><option value="">בחר</option>' + ks.map(function (k) { return '<option value="' + k.id + '"' + (cur === k ? ' selected' : '') + '>' + esc(label(k)) + '</option>'; }).join('') + '</select></label>';
            if (!cur) break; id = cur.id; lv++;
        }
        return h;
    }
    function pickTo(v, base) { var p = v ? Number(v) : base || null; while (v && p && kidsOf(p).length === 1) p = kidsOf(p)[0].id; return p; }
    // יורם 29.12: "הוא אמור לתת לי את הפרופיל הזה, או אופציה של אחר". הפרופיל שעל המדף כבר נבחר, ו"פרופיל אחר" פותח חיפוש בכל הקטלוג
    function put() {
        var d = { kind: 'move', put: true, b: null, from: 0, side: 0, have: 0, to: S.shelf, toSide: 0, find: '', pid: '', on: [], src: '', why2: '' }, q = {};
        (X.at[S.shelf] || []).forEach(function (r) { if (r.qty > 0) { if (!q[r.b.pid]) d.on.push(r.b.pid); q[r.b.pid] = num(q[r.b.pid]) + r.qty; } });
        d.on.sort(function (a, b) { return q[b] - q[a]; }); d.other = !d.on.length; if (d.on.length === 1) putPick(d, d.on[0]);
        openMove(d);
    }
    function unplaced(pid) { return buckets().filter(function (x) { return x.un > 0 && (!pid || x.pid === String(pid)); }).sort(function (x, y) { return nat(pName(prof(x.pid)), pName(prof(y.pid))) || x.len - y.len; }); }
    function lensOf(pid) {
        var L = []; try { L = window.KlilColors.lengthsFor(pid); } catch (e) {} L = L.map(num); buckets().forEach(function (b) { if (b.pid === String(pid)) L.push(b.len); });
        L = L.filter(function (l, i) { return l > 0 && L.indexOf(l) === i; }).sort(function (a, b) { return a - b; }); return L.length ? L : [6];
    }
    // גולמי, הצבעים מהטבלה של אסקור, וגם צבע שכבר רשום במלאי של הפרופיל
    function colorsOf(pid) {
        var C = []; try { C = window.KlilColors.list().filter(function (c) { return c.group !== 'A00'; }).map(function (c) { return c.name; }); } catch (e) {}
        buckets().forEach(function (b) { if (b.pid === String(pid) && b.state === 'painted' && b.color && C.indexOf(b.color) < 0) C.unshift(b.color); }); return C;
    }
    // src: '' = סחורה חדשה, אחרת השורה במלאי שללא מיקום. אם יש כזאת היא קודמת, כדי שאותה סחורה לא תיספר פעמיים
    function putPick(d, pid) {
        d.pid = String(pid || ''); d.src = ''; d.b = null; d.have = 0; d.qty = ''; if (!d.pid) return;
        var u = unplaced(d.pid)[0], top = (X.at[d.to] || []).filter(function (r) { return r.b.pid === d.pid && r.qty > 0; }).sort(function (a, b) { return b.qty - a.qty; })[0], L = lensOf(d.pid);
        d.len = top ? top.b.len : L.indexOf(6) >= 0 ? 6 : L[0]; d.col = top && top.b.state === 'painted' ? top.b.color : ''; if (u) putSrc(d, u.key); else putNew(d);
    }
    function putSrc(d, key) { d.src = key || ''; if (!d.src) { d.qty = ''; return putNew(d); } d.b = X.bucket[d.src] || null; d.have = d.b ? r2(d.b.total - d.b.placed) : 0; d.qty = d.have || ''; }
    function putNew(d) { d.b = { key: 'new', isNew: true, pid: d.pid, len: num(d.len), state: d.col ? 'painted' : 'raw', color: d.col || '', total: 0, placed: 0, rows: [] }; d.have = Infinity; }
    // הקנטיליבר מיועד לסוג אחר לפי כללי הסידור
    function misfit(t, b) {
        var c = X.by[t.parentId], m = c && meant(c); if (!m) return ''; var C = X.forC, inn = function (a) { return !!a && c.path.indexOf(a) >= 0; }, A = AREAS.filter(function (a) { return C.area[a[0]] && C.area[a[0]].indexOf(c) >= 0; });
        if (inn(C.stor) || inn(C.cust)) return ''; if (inn(C.long)) return slotLen(b.len) >= 7 ? '' : m; var k = areaKey(prof(b.pid)); return A.length && !A.some(function (a) { return a[0] === k; }) ? m : '';
    }
    function putHtml(d) {
        var h = '', b = d.b;
        if (d.on.length) h += '<h4>איזה פרופיל</h4><div class="bar seg">' + d.on.map(function (id) { var y = !d.other && d.pid === String(id); return '<button type="button" class="' + (y ? 'primary' : '') + '" aria-pressed="' + y + '" onclick="KlilWarehouse.mv(\'prof\',\'' + jsq(id) + '\')">' + esc(pName(prof(id))) + '</button>'; }).join('') +
            '<button type="button" class="' + (d.other ? 'primary' : '') + '" aria-pressed="' + !!d.other + '" onclick="KlilWarehouse.mv(\'other\')">פרופיל אחר</button></div>';
        if (d.other) {
            var q = d.find.trim().toLowerCase(), hit = function (p, c) { return !q || (pName(p) + ' ' + p.desc + ' ' + (c || '')).toLowerCase().indexOf(q) >= 0; }, U = unplaced().filter(function (x) { return hit(prof(x.pid), colorText(x.color)); }),
                L = q ? profs().list.filter(function (p) { return hit(p); }).sort(function (a, c) { return nat(pName(a), pName(c)); }) : [], cut = L.length > 200, cur = d.src && b ? b.key : d.pid ? 'p:' + d.pid : '';
            var op = function (v, t) { return '<option value="' + esc(v) + '"' + (cur === v ? ' selected' : '') + '>' + esc(t) + '</option>'; };
            h += '<div class="grid"><label class="wide">חיפוש בכל הקטלוג<input type="text" id="whFind" autocomplete="off" placeholder="מק״ט או תיאור" value="' + esc(d.find) + '" oninput="KlilWarehouse.mv(\'find\',this.value)"></label>';
            if (U.length || L.length) h += '<label class="wide">פרופיל<select id="whWhat" onchange="KlilWarehouse.mv(\'what\',this.value)"><option value="">' + (q ? 'נמצאו ' + fmt(L.length || U.length) + ', בחר' : 'בחר') + '</option>' +
                (U.length ? '<optgroup label="כבר במלאי, ללא מיקום">' + U.slice(0, 200).map(function (x) { var p = prof(x.pid); return op(x.key, pName(p) + ' ' + p.desc + ', ' + lenText(x.len) + ', ' + stateText(x.state, x.color) + ', ' + fmt(x.un) + ' מוטות'); }).join('') + '</optgroup>' : '') +
                (L.length ? '<optgroup label="סחורה חדשה, מהקטלוג">' + L.slice(0, 200).map(function (p) { return op('p:' + p.id, pName(p) + ' ' + p.desc); }).join('') + '</optgroup>' : '') + '</select></label>';
            h += '</div>' + (cut ? '<div class="d">מוצגים 200 ראשונים. החיפוש מצמצם.</div>' : q && !U.length && !L.length ? '<div class="d">לא נמצא פרופיל כזה בקטלוג.</div>' : '');
        }
        if (!b) return h;
        var p0 = prof(b.pid), un = unplaced(b.pid);
        h += '<div class="box"><b>' + esc(pName(p0)) + '</b> ' + esc(p0.desc) + (b.isNew ? '' : ', ' + lenText(b.len) + ', ' + esc(stateText(b.state, b.color)) + '<div class="d">ללא מיקום: ' + fmt(d.have) + ' מוטות</div>') + '</div>';
        if (un.length && !(d.other && d.src)) h += '<div class="grid"><label class="wide">מאיפה הסחורה<select id="whSrc" onchange="KlilWarehouse.mv(\'src\',this.value)">' + un.map(function (x) { return '<option value="' + esc(x.key) + '"' + (d.src === x.key ? ' selected' : '') + '>' + esc('כבר במלאי, ללא מיקום: ' + lenText(x.len) + ', ' + stateText(x.state, x.color) + ', ' + fmt(x.un) + ' מוטות') + '</option>'; }).join('') + '<option value=""' + (d.src ? '' : ' selected') + '>סחורה חדשה, נוספת עכשיו למלאי</option></select></label></div>';
        if (b.isNew) h += '<div class="grid"><label>אורך<select id="whNl" onchange="KlilWarehouse.mv(\'len\',this.value)">' + lensOf(b.pid).map(function (l) { return '<option value="' + l + '"' + (l === b.len ? ' selected' : '') + '>' + lenText(l) + '</option>'; }).join('') + '</select></label>' +
            '<label>צבע<select id="whNc" onchange="KlilWarehouse.mv(\'col\',this.value)"><option value="">גולמי</option>' + colorsOf(b.pid).map(function (c) { return '<option value="' + esc(c) + '"' + (c === b.color ? ' selected' : '') + '>' + esc(colorText(c)) + '</option>'; }).join('') + '</select></label></div>';
        return h;
    }
    function openMove(d) { var k = kidsOf(0); if (!d.put) while (k.length === 1 && !holds(k[0])) { d.pick = k[0].id; k = kidsOf(d.pick); } if (d.from && !d.pick && kidsOf(X.by[d.from].path[0].id).length) d.pick = X.by[d.from].path[0].id; d.always = true; d.qty = d.have || ''; openDlg(d, ''); if (!d.put) dlgEl().firstChild.style.maxWidth = '780px'; drawMove(); }
    function moveChoose() { var d = S.dlg, ex = {}; if (d.from) ex[d.from] = [{ b: d.b, qty: -num(d.qty) }]; return choose(d, { b: d.b, q: num(d.qty), from: d.from, ex: ex, call: 'mv', off: !!d.from }); }
    function drawMove() {
        var d = S.dlg, b = d.b, h = '<h3>' + (d.put ? 'שים סחורה ב' + esc(pathText(X.by[d.to])) : d.from ? 'העברה ממקום למקום' : 'שים במקום') + '</h3>';
        if (d.put) h += putHtml(d);
        else {
            var p0 = prof(b.pid);
            h += '<div class="box"><b>' + esc(pName(p0)) + '</b> ' + esc(p0.desc) + ', ' + lenText(b.len) + ', ' + esc(stateText(b.state, b.color)) + '<div class="d">' + (d.from ? 'נמצא ב' + esc(pathText(X.by[d.from])) + (sideText(X.by[d.from], d.side) ? ', ' + sideText(X.by[d.from], d.side) : '') + ': ' : 'ללא מיקום: ') + fmt(d.have) + ' מוטות</div></div>';
        }
        h += '<div class="grid"><label>כמה מוטות<input type="number" inputmode="numeric" min="0" step="any" id="whQty" value="' + esc(d.qty) + '" oninput="KlilWarehouse.mv(\'qty\',this.value)"></label>' + (b && b.isNew ? '<label class="wide">למה מוסיפים<input type="text" id="whWhy" maxlength="160" autocomplete="off" value="' + esc(d.why2) + '" oninput="KlilWarehouse.mv(\'why2\',this.value)"></label>' : '') + '</div>' + (b && b.isNew ? '<div class="d">סחורה מהזמנת רכש נקלטת בהזמנת הרכש ולא כאן, כדי שלא תיספר פעמיים.</div>' : '');
        if (!d.put) {
            h += '<h4>לאן</h4><div id="whCh">' + moveChoose() + '</div>'; d.to = d.pick && holds(X.by[d.pick]) ? d.pick : null;
        }
        var t = d.to && X.by[d.to];
        if (t && t.barsInLength > 1) {
            h += '<h4>באיזה צד של המדף</h4><div class="bar seg">';
            for (var s = 1; s <= t.barsInLength; s++) h += '<button type="button" class="' + (d.toSide === s ? 'primary' : '') + '" aria-pressed="' + (d.toSide === s) + '" onclick="KlilWarehouse.mv(\'side\',' + s + ')">צד ' + SIDES[s - 1] + '</button>';
            h += '</div>';
        }
        d.dry = !d.off && outRaw(b, d.pick || d.to, d.from); if (d.dry) h += '<div class="grid">' + whyInp(d.why, 'whMy', 'KlilWarehouse.mv(\'why\',this.value)') + '</div>';
        h += '<div id="whInfo"></div>' + foot();
        var act = document.activeElement, fid = act && dlgEl().contains(act) ? act.id : '', c = 0; try { c = act.selectionStart; } catch (e) {}
        var y0 = freeY(); fill(h); choosePaint(d, y0);
        if (fid) { var e2 = document.getElementById(fid); if (e2) { e2.focus(); try { e2.setSelectionRange(c, c); } catch (e) {} } }
        moveInfo(); warnOut(d, d.dry);
    }
    // יורם 28.12: כששמים סחורה בגלריה קופצת הערה על העומס על הרצפה. הערה בלבד. גלריה = לפי הסוג או לפי השם
    function floorNote(d, t, q) {
        var a = t && t.path.filter(function (x) { return /גלריה|קומה עליונה/.test(x.kind + ' ' + x.name); })[0]; if (!a) return '';
        var rows = stockIn(a), kg = kgOf(rows), inside = d.from && X.by[d.from].path.indexOf(a) >= 0, add = d.b && q > 0 && !inside ? q * barKg(prof(d.b.pid), d.b.len) : 0;
        var part = rows.concat(d.b ? [{ b: d.b }] : []).some(function (r) { return !prof(r.b.pid).w6; });
        return '<div class="box">עומס על הרצפה, ' + esc(pathText(a)) + ': עכשיו יש שם ' + fmt(kg, 0) + ' ק״ג' + (d.b && q > 0 ? (inside ? ', וזה לא משתנה בהעברה הזאת' : ', ואחרי זה יהיו ' + fmt(kg + add, 0) + ' ק״ג') : '') + '. כדאי לוודא שהרצפה עומדת בזה.' + (part ? ' הסכום חלקי, כי יש פרופילים בלי משקל בקטלוג.' : '') + '</div>';
    }
    // מה יהיה במדף אחרי ההעברה. אזהרות בלבד: רושמים מה שקורה באמת
    function moveInfo() {
        var d = S.dlg, e = document.getElementById('whInfo'); if (!e || !d) return;
        var t = d.to && X.by[d.to], q = num(d.qty), n = t ? (t.barsInLength > 1 ? d.toSide : 1) : 0, w = [], h = '';
        if (d.b && t && q > 0) {
            var x = [{ b: d.b, place: t.id, side: n || 1, qty: q }]; if (d.from === t.id) x.push({ b: d.b, place: t.id, side: d.side, qty: -q });
            var o = load(t, x, true), pk = packOf(prof(d.b.pid)), ex = {}; if (d.from) ex[d.from] = [{ b: d.b, qty: -q }]; var fi = fitIn(t, d.b, ex); h = '<div class="box">' + (d.put ? '' : '<b>' + esc(pathText(t)) + '.</b> ') + 'אחרי זה יהיו שם: ' + esc(weightText(t, o)) + '. ' + (!pk ? 'אין לפרופיל מידות, ולכן החישוב לפי המשקל בלבד' : 'נפח: ' + esc(spaceText(t, o)) + (o.sides && o.guess.length ? ' (הערכה)' : '')) + '.</div>';
            if (t.maxKg && o.kg > t.maxKg) w.push('זה מעל המשקל המרבי של המדף.');
            t.path.slice(0, -1).forEach(function (a) { if (!a.maxKg) return; var k = kgOf(stockIn(a)) + (d.from && X.by[d.from].path.indexOf(a) >= 0 ? 0 : q * barKg(prof(d.b.pid), d.b.len)); if (k > a.maxKg) w.push('זה מעל המשקל המרבי של ' + pathText(a) + '.'); });
            if (pk && fi.vol != null && fi.vol < q && d.from !== t.id && !(t.lengthCm && slotLen(d.b.len) * 100 > num(t.lengthCm))) w.push(fi.vol > 0 ? 'לפי הנפח נכנסים שם רק ' + fmt(fi.vol) + ' מוטות.' : 'לפי הנפח אין שם מקום.');
            if (t.lengthCm) {
                var sl = slotLen(d.b.len); if (sl !== d.b.len) h += '<div class="d">מוט של ' + fmt(d.b.len) + ' מטר תופס מקום של ' + fmt(sl) + ' מטר.</div>';
                if (sl * 100 > num(t.lengthCm)) w.push('המוט ארוך מדי. שם נכנס מוט עד ' + fmt(num(t.lengthCm) / 100) + ' מטר.');
            }
            var sorts = {}; (X.at[t.id] || []).forEach(function (r) { if (r.qty > 0) sorts[r.b.pid] = 1; }); if (!sorts[d.b.pid] && Object.keys(sorts).length > 1) w.push('יש שם כבר ' + Object.keys(sorts).length + ' סוגי פרופילים. הכלל הוא עד שניים במדף.');
            var mx = mixText(mixed(t, d.b, ex)); if (mx) w.push(mx);
            var mis = misfit(t, d.b); if (mis) w.push(mis);
            if (t.shut) w.push(pathText(t.shut) + ': ' + (t.shut.note || 'סומן שלא להציע שם מקום') + '.');
        }
        e.innerHTML = h + floorNote(d, t, q) + (w.length ? '<div class="box">שים לב: ' + esc(w.join(' ')) + '</div>' : '');
        var here = !!d.from && d.to === d.from; d.block = here || !(d.b && q > 0 && q <= d.have && (d.off || (t && n)) && !(d.dry && !String(d.why || '').trim()) && !(d.b.isNew && (q !== Math.floor(q) || String(d.why2 || '').trim().length < 3)));
        saveBtn(document.getElementById('whSave'), !d.block);
        msg(here ? 'הסחורה כבר במדף הזה.' : d.b && q > d.have ? 'יש שם רק ' + fmt(d.have) + ' מוטות.' : d.dry && !String(d.why || '').trim() ? WHYOUT : d.b && d.b.isNew && q > 0 ? (q !== Math.floor(q) ? 'מספר המוטות צריך להיות שלם.' : String(d.why2 || '').trim().length < 3 ? 'צריך לכתוב למה מוסיפים.' : '') : '');
    }
    function mv(k, v, base) {
        var d = S.dlg; if (!d) return;
        if (k === 'qty') { d.qty = v; var ce = document.getElementById('whCh'), cy = freeY(); if (ce && !(d.ch && (d.ch.show || d.ch.man))) { ce.innerHTML = moveChoose(); choosePaint(d, cy); } moveInfo(); return; }
        if (k === 'why') { d.why = v; moveInfo(); return; }
        if (k === 'why2') { d.why2 = v; moveInfo(); return; }
        if (k === 'find') { d.find = v; if (d.b) putPick(d, ''); }
        else if (k === 'what') { if (/^p:/.test(v)) { putPick(d, v.slice(2)); } else { putPick(d, ''); if (v) { putSrc(d, v); d.pid = d.b ? d.b.pid : ''; } } }
        else if (k === 'prof') { d.other = false; d.find = ''; putPick(d, v); }
        else if (k === 'other') { d.other = true; putPick(d, ''); setTimeout(function () { var e = document.getElementById('whFind'); if (e) e.focus(); }, 0); }
        else if (k === 'src') putSrc(d, v);
        else if (k === 'len') { d.len = num(v); putNew(d); }
        else if (k === 'col') { d.col = v; putNew(d); }
        else if (k === 'side') d.toSide = Number(v);
        else if (chose(d, k, v)) { if (k === 'take') d.toSide = 0; }
        else if (k === 'pick') {
            d.off = v === 'off'; d.toSide = 0; d.pick = d.off ? null : v ? Number(v) : base || null;
            // רמה שיש בה רק אפשרות אחת נבחרת לבד
            while (v && d.pick && kidsOf(d.pick).length === 1) d.pick = kidsOf(d.pick)[0].id;
        }
        drawMove();
    }

    function save() {
        var d = S.dlg; if (!d || d.busy) return;
        if (d.kind === 'edit') {
            var o = d.p || {}, z = d.up && d.sizes, keep = function (id, k) { return z ? val(id) : o[k] == null ? '' : o[k]; };
            var a = { kind: d.up ? kindVal('whKind') : o.kind || 'מחסן', name: val('whName'), parentId: document.getElementById('whParent') ? val('whParent') : d.up ? d.up.id : '',
                lengthCm: keep('whL', 'lengthCm'), depthCm: keep('whD', 'depthCm'), heightCm: keep('whH', 'heightCm'), maxKg: keep('whKg', 'maxKg'), liftCm: keep('whLift', 'liftCm'), barsInLength: 1,
                noAdvice: d.up ? val('whNo') : !!o.noAdvice, note: d.up ? val('whNote') : o.note || '' };
            if (d.p) { a.id = d.p.id; a.updatedAt = d.p.updatedAt; }
            if (num(a.liftCm) && num(a.heightCm) && num(a.liftCm) >= num(a.heightCm)) return msg('הגובה להרמה צריך להיות קטן מהגובה.');
            return send('klil_wh_place_save', { p: a }, function (r) { return (d.p ? 'נשמר: ' : 'נוסף: ') + (d.up && !d.p ? pathText(d.up) + ' · ' : '') + label(r.place); });
        }
        if (d.kind === 'rename') return renameRun(d);
        if (d.kind === 'rules') return rulesSave(d);
        if (d.kind === 'rec') return d.block ? null : recRun(d);
        if (d.kind === 'cont') return d.block || !d.real ? null : contRun(d, d.items);
        if (d.kind === 'quick') {
            var v = quickVals(), leaf = { lengthCm: val('whL'), depthCm: val('whD'), heightCm: val('whH'), liftCm: val('whLift'), maxKg: val('whKg'), barsInLength: 1 };
            if (!v.lv.length) return msg('כתוב כמה ליצור.');
            if (BOX[v.lv[v.lv.length - 1].kind]) leaf = {};
            if (num(leaf.liftCm) && num(leaf.heightCm) && num(leaf.liftCm) >= num(leaf.heightCm)) return msg('הגובה להרמה צריך להיות קטן מהגובה.');
            return send('klil_wh_build', { p: { parentId: S.cur, levels: v.lv, leaf: leaf } }, function (r) { return 'נוצרו ' + fmt(r.made) + ' מקומות.'; });
        }
        if (d.kind === 'sizes') {
            var p = {}; Object.keys(d.was).forEach(function (k) { var now = val(d.was[k].id); if (now !== d.was[k].v) p[k] = now; });
            return send('klil_wh_leaves_save', { p_id: d.p.id, p: p }, function (r) { return 'עודכנו ' + fmt(r.changed) + ' מקומות.'; });
        }
        if (d.kind === 'move' && !d.block) {
            var b = d.b, m = { profileId: b.pid, lengthM: b.len, state: b.state, color: b.color, qty: num(d.qty) };
            if (d.from) { m.fromPlace = d.from; m.fromSide = d.side; }
            if (!d.off) { m.toPlace = d.to; m.toSide = d.toSide || null; if (d.dry) m.note = outNote(d.why); }
            if (b.isNew) return send('klil_wh_add', { p: { profileId: b.pid, profileDesc: pName(prof(b.pid)) + ' ' + prof(b.pid).desc, lengthM: b.len, state: b.state, color: b.color, qty: num(d.qty), toPlace: d.to, toSide: d.toSide || null, reason: String(d.why2).trim() + (d.dry ? '. ' + outNote(d.why) : ''), placeNote: m.note || '' } },
                function () { return 'נוספו למלאי ' + fmt(m.qty) + ' מוטות של ' + pName(prof(b.pid)) + ', והם רשומים ב' + pathText(X.by[d.to]) + '.'; });
            var where = d.off ? 'ללא מיקום' : pathText(X.by[d.to]);
            return send('klil_wh_move', { p: m }, function () { return fmt(m.qty) + ' מוטות של ' + pName(prof(b.pid)) + ' רשומים עכשיו ב' + where + '.'; });
        }
    }
    // האישור השני עם שם הפריט נשאל ב-klil-admin-nav.js (כל כפתור "מחק")
    async function del(id) {
        var p = X.by[id]; if (!p) return;
        var r = await rpc('klil_wh_place_delete', { p_id: id });
        if (r && r.ok) toast('נמחק: ' + label(p), 'success'); else toast(reason(r), 'error');
        refresh();
    }
    // ---------- תכנון חבילה: מצב העריכה ----------
    function planLoad(bars) {
        var p = prof(S.prod), b = saved(p.id, bars), d = dims(p), c = S.pl = { bars: bars || '', rows: '', per: '', lie: 0, stand: 0, extra: EXTRA, w: '', h: '', measured: !(d && d.sure), edit: false };
        if (d && d.sure) { c.lie = d.a; c.stand = d.b; }
        if (b) { c.bars = b.bars; c.w = b.w; c.h = b.h; c.measured = !!b.measured; if (b.rows) { c.rows = b.rows; c.per = b.perRow; c.lie = num(b.lie) || c.lie; c.stand = num(b.stand) || c.stand; c.extra = num(b.extra); } }
        else if (bars) { var s = suggest(p, bars); if (s) { c.rows = s.rows; c.per = s.per; c.lie = s.lie; c.stand = s.stand; c.w = s.w; c.h = s.h; } }
    }
    var FIELDS = { bars: 'whCb', w: 'whCw', h: 'whCh' };
    function planFill(skip) { Object.keys(FIELDS).forEach(function (k) { var e = document.getElementById(FIELDS[k]); if (e && k !== skip) e.value = S.pl[k]; }); }
    function plan(k, v) {
        var c = S.pl;
        if (k === 'type') S.planType = v; 
        else if (k === 'bars') {
            var n = Math.floor(num(v)), w = c.w, h = c.h; planLoad(n > 0 ? n : 0);
            if (n > 0 && !saved(S.prod, n) && !suggest(prof(S.prod), n)) { S.pl.measured = true; if (c.measured) { S.pl.w = w; S.pl.h = h; } }
            S.pl.bars = v; planFill('bars');
        } else { c[k] = v; c.measured = true; planFill(k); }
        planPaint();
    }
    function planEdit() { S.pl.edit = true; planPaint(); var e = document.getElementById('whCw'); if (e) e.focus(); }
    function planAuto() { var c = S.pl, g = suggest(prof(S.prod), Math.floor(num(c.bars))); c.edit = c.measured = false; if (g) { c.rows = g.rows; c.per = g.per; c.lie = g.lie; c.stand = g.stand; c.extra = g.extra; c.w = g.w; c.h = g.h; } planFill(); planPaint(); }
    function planPick(bars) { planLoad(bars); render(); }
    async function planSave() {
        var id = S.prod, v = planVals();
        saveBtn(document.getElementById('whCsave'), false);
        var r = await rpc('klil_wh_bundle_save', { p_profile: id, p: v });
        if (r && r.ok) { S.bundles[id] = [r.bundle].concat((S.bundles[id] || []).filter(function (b) { return b.bars !== r.bundle.bars; })); X.map = null; toast('החבילה של ' + pName(prof(id)) + ' נשמרה.', 'success'); if (S.prod === id) render(); }
        else { toast(reason(r), 'error'); planPaint(); }
    }

    // ---------- ניווט: כל מסך פנימי הוא צעד אחד ב"חזור" (klil-nav.js) ----------
    function top() { var el = root(); if (el) el.scrollTop = 0; }
    function go(fn) { fn(); S.drawn = 0; render(); top(); }
    // מסך אחר פותח מדף: KlilWarehouse.openAt(מספר המקום, { profileId, state, color, back: { label, restore } }).
    // המדף נפתח, והפרופיל מסומן בטבלה ובתמונה. כפתור החזרה מופיע רק כשמגיעים ככה (יורם 29.12: "רק כשאני מגיע אליו ככה יופיע לו כפתור חזור, למסך הקודם")
    function openAt(id, o) {
        o = o || {}; var N = window.KlilNav, b = o.back, on = N && N.onReturn; if (b && b.restore && on) N.onReturn(b.restore);
        window.KlilAdminNav.go('wh-stock'); S.shelf = Number(id);
        S.aim = { place: S.shelf, pid: o.profileId === undefined ? undefined : String(o.profileId), c: o.state ? tone({ state: o.state, color: o.color || '' }) : undefined };
        var f = S.from = b ? { nav: navGet(), label: b.label || 'חזור למסך הקודם', restore: b.restore } : null; render(); top();
        if (on) N.onReturn(function () { S.from = f; render(); });
    }
    function goFrom() { var f = S.from; if (window.KlilNav) window.KlilNav.back(); else { window.KlilAdminNav.go('stock'); if (f && f.restore) f.restore(); } }
    function navGet() { return S.view === 'build' ? (S.cur ? 'b' + S.cur : '') : S.prod ? 'p' + S.prod + '|' + (S.shelf || '') + ':' + S.mode : S.shelf ? 's' + S.shelf + ':' + S.mode : S.mode === 'profile' ? '' : S.mode; }
    function navSet(v) {
        v = String(v || '');
        go(function () {
            if (S.view === 'build') { S.cur = /^b\d+$/.test(v) ? Number(v.slice(1)) : null; return; }
            var x = v.match(/^p(.+)\|(\d*):(\w+)$/); S.prod = x ? x[1] : null; if (x) { S.shelf = x[2] ? Number(x[2]) : null; S.mode = x[3]; planLoad(); return; }
            var m = v.match(/^s(\d+):(\w+)$/); S.shelf = m ? Number(m[1]) : null; S.mode = m ? m[2] : v || 'profile';
        });
    }
    function menu(v) { S.view = v; S.from = S.aim = null; S.cur = null; S.shelf = null; S.prod = null; S.mode = 'profile'; S.q = S.pq = S.prq = ''; S.pf = 'all'; S.unplacedOnly = S.emptyOnly = false; S.drawn = 0; render(); top(); }

    // ---------- הלשונית ----------
    function ensure() {
        var bar = document.querySelector('#profileManagerOverlay .mgr-tabs'), body = document.querySelector('#profileManagerOverlay .mgr-modal-body');
        if (!bar || !body) return false;
        css();
        if (!document.getElementById('mgrTabWarehouseBtn')) {
            var b = document.createElement('button'); b.type = 'button'; b.id = 'mgrTabWarehouseBtn'; b.className = 'mgr-tab-btn'; b.textContent = 'מחסן';
            b.onclick = function () { window.switchMgrTab('warehouse'); }; bar.appendChild(b);
        }
        if (!root()) { var d = document.createElement('div'); d.id = 'mgrTabWarehouse'; d.className = 'kwh'; d.style.display = 'none'; body.appendChild(d); }
        return true;
    }
    function show() {
        if (!ensure()) return;
        Array.prototype.forEach.call(document.querySelector('#profileManagerOverlay .mgr-modal-body').children, function (c) { if (c.id !== 'mgrTabWarehouse') c.style.display = 'none'; });
        document.querySelectorAll('#profileManagerOverlay .mgr-tab-btn').forEach(function (b) { b.classList.remove('active'); });
        document.querySelectorAll('.active-header-tab').forEach(function (b) { b.classList.remove('active-header-tab'); });
        document.body.classList.remove('admin-chat-tab-open');
        document.getElementById('mgrTabWarehouseBtn').classList.add('active');
        root().style.display = 'block';
        render(); refresh();
    }
    function wrap() {
        var orig = window.switchMgrTab;
        if (typeof orig !== 'function' || orig.__klilWh) return;
        var w = function (tab) {
            if (tab === 'warehouse') { show(); return; }
            var el = root(); if (el) el.style.display = 'none';
            var b = document.getElementById('mgrTabWarehouseBtn'); if (b) b.classList.remove('active');
            var r = orig.apply(this, arguments); ensure(); return r;
        };
        Object.keys(orig).forEach(function (k) { if (!(k in w)) w[k] = orig[k]; });
        w.__klilWh = true; window.switchMgrTab = w;
    }

    window.KlilWarehouse = {
        menu: menu, refresh: refresh, open: function (id) { go(function () { S.cur = id || null; }); }, mode: function (m) { go(function () { S.mode = m; S.shelf = null; S.prod = null; }); },
        shelf: function (id) { go(function () { S.shelf = id; S.prod = null; }); }, set: function (k, v) { S[k] = v; S.drawn = 0; render(); },
        look: look, det: det, onMap: onMap, openAt: openAt, goFrom: goFrom, order: order, _held: heldOf, _heldText: heldText, _rack: rackOf, _pic: picDraw, edit: edit, quick: quick, rules: rulesOpen, rename: rename, sizes: sizes, del: del, move: move, put: put, mv: mv, rc: rc, ct: ct, container: container, _cont: contOpen, before: before, landed: landed, save: save, close: close, noteShut: noteShut,
        prod: function (id) { go(function () { S.prod = String(id); planLoad(); }); }, sticker: sticker, placeSticker: placeSticker, plan: plan, planEdit: planEdit, planSave: planSave, planPick: planPick, planAuto: planAuto,
        navGet: navGet, navSet: navSet, _state: S, _fit: fit, _dims: dims, _barcode: barcode, _c128: C128, _fin: finOf, _code: codeOf, _arrange: arrange, _suggest: suggest, _fitText: fitText, _advise: advise, _alike: alike, _room: roomFor, _fitIn: fitIn, _mixed: mixed, _free: freeList, _pack: packOf, _ctx: rulesCtx, _names: names, _shelfRoom: room, _index: function () { return X; }
    };
    // שינוי רוחב החלון: המפה עוברת מהצד למסך משלה, ולהפך. וכשמגיעים שמות הצבעים מציירים שוב
    var was = null, tick = 0;
    function again() { var el = root(); if (!el || !el.offsetParent || !S.loaded || S.view !== 'stock' || S.dlg) return; var a = document.activeElement; if (a && el.contains(a) && /INPUT|SELECT/.test(a.tagName) && was === window.innerWidth) return; render(); }
    window.addEventListener('resize', function () { clearTimeout(tick); tick = setTimeout(function () { again(); was = window.innerWidth; }, 200); });
    window.addEventListener('klil-color-codes', again);
    // גלגלת או חץ מעל שדה מספר שינו אותו בלי לשים לב (80 נשמר כ-79, 28.12). כאן מספר משתנה רק בהקלדה
    function numField(e) { var t = e.target; return t && t.type === 'number' && t.closest && t.closest('.kwh') ? t : null; }
    document.addEventListener('wheel', function (e) { var t = numField(e); if (t && t === document.activeElement) t.blur(); }, { capture: true, passive: true });
    document.addEventListener('keydown', function (e) { if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && numField(e)) e.preventDefault(); }, true);
    document.addEventListener('keydown', function (e) { var t = e.target; if ((e.key === 'Enter' || e.key === ' ') && t && t.matches && t.matches('.kwh a[role=button],.pic .tx .it')) { e.preventDefault(); t.click(); } });
    function boot() { wrap(); ensure(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
    window.addEventListener('load', boot);
})(window, document);
