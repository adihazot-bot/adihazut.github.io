/* klil-visits.js — ביקורי סוכנים אצל לקוחות (יורם 30.12.2026).
   הסוכן עובד בדף visits.html ורואה רק את הלקוחות של הקבוצה שלו. המנהל רואה כאן את כל הביקורים.
   אין סוכנים אמיתיים עדיין: הלקוחות מחולקים לקבוצות, וסוכן שמצטרף הוא רק שם על קבוצה (חלון "סוכנים וקבוצות").
   הקובץ משמש גם את visits.html: הטופס, רשימת הביקורים והתאריכים כתובים פעם אחת.
   השרת: klil_rep_* ו-klil_visit_* (sql/rep_visits_2026-12-30.sql). סיסמה של סוכן נשמרת בשרת מוצפנת בלבד. */
(function (window, document) {
    'use strict';
    if (window.KlilVisits) return;

    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    // net = לא הגיעה תשובה מהשרת (אין קליטה); אחרת התשובה עצמה
    function rpc(name, args) {
        return window.fetch(window.SUPABASE_URL + '/rest/v1/rpc/' + name, { method: 'POST',
            headers: { 'content-type': 'application/json', apikey: window.SUPABASE_ANON_KEY, authorization: 'Bearer ' + window.SUPABASE_ANON_KEY },
            body: JSON.stringify(args || {}) })
            .then(function (r) { return r.ok ? r.json() : { ok: false, reason: 'server' }; }, function () { return { ok: false, reason: 'net' }; })
            .then(function (j) { return j || { ok: false, reason: 'server' }; }, function () { return { ok: false, reason: 'server' }; });
    }
    var WHY = { net: 'אין חיבור לשרת. לא נשמר, ומה שכתבת נשאר כאן. נסו שוב כשיש קליטה.', auth: 'הכניסה הסתיימה. צריך להיכנס שוב.', summary_required: 'צריך לכתוב מה סוכם.',
        bad_date: 'תאריך הביקור לא יכול להיות בעתיד.', bad_next: 'התאריך לחזור צריך להיות אחרי הביקור.', not_yours: 'הלקוח הזה לא בקבוצה שלך.', not_found: 'לא נמצא. כדאי לרענן את המסך.',
        forbidden: 'רק המנהל הראשי יכול לעשות את זה.', name_taken: 'כבר יש קבוצה בשם הזה. צריך שם אחר.', phone_taken: 'הטלפון הזה כבר של סוכן אחר.', name_required: 'צריך שם לקבוצה.',
        phone_required: 'צריך טלפון של הסוכן. זה גם שם המשתמש שלו.' };
    function why(r) { return WHY[r && r.reason] || 'השמירה לא הצליחה. נסו שוב.'; }

    // ---------- תאריכים: תמיד לפי ישראל ----------
    function today() {
        try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
        catch (e) { return new Date().toISOString().slice(0, 10); }
    }
    function fmt(d) { var m = String(d || '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? (+m[3]) + '.' + (+m[2]) + '.' + m[1] : ''; }
    function utc(d) { var m = String(d).split('-'); return Date.UTC(+m[0], +m[1] - 1, +m[2]); }
    function days(a, b) { return Math.round((utc(b) - utc(a)) / 86400000); }
    function plus(d, n) {
        var x = new Date(utc(d) + n * 86400000), w = x.getUTCDay();
        if (w === 5) x = new Date(+x + 2 * 86400000); else if (w === 6) x = new Date(+x + 86400000); // שישי ושבת עוברים ליום ראשון
        return x.toISOString().slice(0, 10);
    }
    function dueText(next, now) {
        if (!next) return '';
        var n = days(now, next);
        return n === 0 ? 'לחזור היום' : n === 1 ? 'לחזור מחר' : n > 0 ? 'לחזור ב-' + fmt(next) : n === -1 ? 'היה צריך לחזור אתמול' : 'היה צריך לחזור ב-' + fmt(next);
    }

    // ---------- טופס ביקור ----------
    function formHtml(v, contact, now) {
        v = v || {};
        return '<div class="kvs-form">' +
            '<div><label>תאריך הביקור</label><input type="date" data-k="date" max="' + now + '" value="' + esc(v.date || now) + '"></div>' +
            '<div><label>עם מי נפגשתם</label><input data-k="metWith" maxlength="120" value="' + esc(v.id ? v.metWith : (v.metWith != null ? v.metWith : contact)) + '"></div>' +
            '<div class="full"><label>מה סוכם</label><textarea data-k="summary" rows="4" maxlength="3000">' + esc(v.summary) + '</textarea></div>' +
            '<div class="full"><label>הצעד הבא (לא חובה)</label><input data-k="nextStep" maxlength="500" value="' + esc(v.nextStep) + '"></div>' +
            '<div class="full"><label>מתי לחזור ללקוח (לא חובה)</label><div class="kvs-row kvs-next"><input type="date" data-k="nextDate" value="' + esc(v.nextDate) + '">' +
            '<button type="button" data-q="7">שבוע</button><button type="button" data-q="14">שבועיים</button><button type="button" data-q="30">חודש</button></div></div>' +
            '</div><p class="kvs-err" data-err></p>' +
            '<div class="kvs-row"><button type="button" class="kvs-main" data-a="save">שמירה</button><button type="button" data-a="cancel">ביטול</button></div>';
    }
    // box: האלמנט שמחזיק את הטופס. o: { v, contact, now, customerId, token(), onSaved(visit), onCancel(), onInput(values) }
    function mountForm(box, o) {
        box.innerHTML = formHtml(o.v, o.contact, o.now);
        var save = box.querySelector('[data-a=save]'), err = box.querySelector('[data-err]'), busy = false;
        function vals() { var r = {}; box.querySelectorAll('[data-k]').forEach(function (e) { r[e.getAttribute('data-k')] = e.value.trim(); }); return r; }
        var first = JSON.stringify(vals());
        function dirty() { return JSON.stringify(vals()) !== first; }
        function paint() { save.disabled = busy || !vals().summary || (!!(o.v && o.v.id) && !dirty()); }
        function changed() { err.textContent = ''; paint(); if (o.onInput) o.onInput(vals()); }
        box.addEventListener('input', changed); box.addEventListener('change', changed);
        box.addEventListener('click', function (ev) {
            var b = ev.target.closest && ev.target.closest('button'); if (!b || busy) return;
            var q = b.getAttribute('data-q');
            if (q) { box.querySelector('[data-k=nextDate]').value = plus(o.now, +q); return changed(); }
            if (b.getAttribute('data-a') === 'cancel') { if (dirty() && !window.confirm('הביקור לא נשמר. לסגור בלי לשמור?')) return; return o.onCancel(); }
            if (b.getAttribute('data-a') !== 'save') return;
            var p = vals(); p.customerId = o.customerId; if (o.v && o.v.id) p.id = o.v.id;
            busy = true; paint(); save.textContent = 'שומר...';
            rpc('klil_visit_save', { p_token: o.token(), p: p }).then(function (r) {
                busy = false; save.textContent = 'שמירה'; paint();
                if (!r.ok) { err.textContent = why(r); return; }
                o.onSaved(r.visit);
            });
        });
        paint();
        return { dirty: dirty };
    }
    function visitHtml(v, now, isLast, canDelete) {
        return '<div class="kvs-visit" data-v="' + v.id + '"><div class="kvs-vh"><b>' + fmt(v.date) + '</b><span>' + esc(v.by) + '</span>' + (v.metWith ? '<span>נפגשו עם: ' + esc(v.metWith) + '</span>' : '') + (v.edited ? '<span class="kvs-muted">נערך</span>' : '') + '</div>' +
            '<div class="kvs-sum">' + esc(v.summary) + '</div>' +
            (v.nextStep ? '<div><b>הצעד הבא:</b> ' + esc(v.nextStep) + '</div>' : '') +
            (v.nextDate ? '<div><b>' + (isLast ? dueText(v.nextDate, now) : 'נקבע לחזור ב-' + fmt(v.nextDate)) + '</b></div>' : '') +
            (v.canEdit || canDelete ? '<div class="kvs-row kvs-small">' + (v.canEdit ? '<button type="button" data-a="edit" data-id="' + v.id + '">עריכה</button>' : '') +
                (canDelete ? '<button type="button" class="kvs-del" data-a="del" data-id="' + v.id + '" data-name="' + esc('ביקור מ-' + fmt(v.date) + ', ' + v.by) + '">מחיקה</button>' : '') + '</div>' : '') + '</div>';
    }

    var CSS =
        '.kvs-ov{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:99990;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 10px;box-sizing:border-box}' +
        '.kvs-card{background:#fff;border-radius:10px;max-width:1080px;width:100%;box-sizing:border-box;padding:16px 18px;direction:rtl;box-shadow:0 10px 30px rgba(0,0,0,.25);color:#0f172a;font-family:inherit}' +
        '.kvs-card.kvs-mid{max-width:720px}' +
        '.kvs-top{display:flex;align-items:center;justify-content:space-between;gap:10px}.kvs-top h3{margin:0;color:#002060}' +
        '.kvs-guide li{margin-bottom:8px}.kvs-guide ol,.kvs-guide ul{padding-inline-start:22px;margin:6px 0}.kvs-guide h2{font-size:1.05rem;margin:14px 0 4px;color:#00205b}' +
        '.kvs-sub{margin:4px 0 10px;color:#475569;font-size:.92rem}.kvs-muted{color:#64748b}.kvs-err{color:#b91c1c;font-weight:700;margin:6px 0 0;min-height:0}.kvs-err:empty{display:none}' +
        '.kvs-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px}.kvs-small{margin-top:6px}' +
        '.kvs button{min-height:36px;padding:0 14px;border-radius:6px;border:1px solid #c3cad3;background:#fff;color:#17202b;font-weight:600;cursor:pointer;font-family:inherit;font-size:.95rem}' +
        '.kvs button:hover{background:#f1f4f8}.kvs button.kvs-main{background:#2c5282;border-color:#234268;color:#fff}.kvs button.kvs-main:hover{background:#234268}' +
        '.kvs button:disabled,.kvs button.kvs-main:disabled{background:#fff;color:#94a3b8;border:1px solid #cbd5e1;cursor:not-allowed}.kvs button.kvs-del{color:#b91c1c;border-color:#e3b3ae}' +
        '.kvs input,.kvs select,.kvs textarea{box-sizing:border-box;padding:8px;border:1px solid #c3cad3;border-radius:6px;font:inherit;font-size:16px;background:#fff;color:#0f172a;max-width:100%}' +
        '.kvs-form{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px;margin-top:10px}.kvs-form .full{grid-column:1/-1}.kvs-form label,.kvs-lbl{display:block;font-size:.88rem;font-weight:600;margin-bottom:3px}' +
        '.kvs-form>div>input,.kvs-form textarea{width:100%}.kvs-next{margin-top:0}' +
        '.kvs-visit{border:1px solid #d6dee8;border-radius:8px;padding:10px 12px;margin-top:10px;line-height:1.5}.kvs-vh{display:flex;gap:4px 14px;flex-wrap:wrap}.kvs-sum{white-space:pre-wrap;overflow-wrap:anywhere;margin:4px 0}' +
        '.kvs-scroll{max-height:62vh;overflow:auto;border:1px solid #e2e8f0;border-radius:8px;margin-top:10px}' +
        '.kvs-tbl{width:100%;border-collapse:collapse;font-size:.92rem}.kvs-tbl th{position:sticky;top:0;background:#f1f4f8;padding:8px 6px;text-align:right;font-weight:600;white-space:nowrap}' +
        '.kvs-tbl td{border-bottom:1px solid #e2e8f0;padding:8px 6px;vertical-align:top;text-align:right}.kvs-tbl tr[data-c]{cursor:pointer}.kvs-tbl tr[data-c]:hover td{background:#f8fafc}.kvs-nw{white-space:nowrap}.kvs-long{min-width:160px;max-width:300px;overflow-wrap:anywhere}' +
        '@media (max-width:760px){.kvs-ov{padding:0}.kvs-card{border-radius:0;min-height:100%;padding:14px 12px}.kvs-form{grid-template-columns:1fr}.kvs-scroll{max-height:none;border:0}' +
        '.kvs-tbl,.kvs-tbl tbody,.kvs-tbl tr,.kvs-tbl td{display:block;width:auto}.kvs-tbl tr.kvs-hd{display:none}.kvs-tbl tr{border:1px solid #d6dee8;border-radius:8px;margin-top:8px;padding:6px 10px}.kvs-tbl td{border:0;padding:3px 0;max-width:none}.kvs-tbl td:empty{display:none}.kvs-tbl td[data-l]::before{content:attr(data-l) ": ";font-weight:600}' +
        '.kvs-flt>*{flex:1 1 100%}}';
    function css() {
        if (document.getElementById('klilVisitsCss')) return;
        var s = document.createElement('style'); s.id = 'klilVisitsCss'; s.textContent = CSS; document.head.appendChild(s);
    }

    // ================= צד המנהל =================
    function tok() { try { return (typeof klilAdminToken === 'function' && klilAdminToken()) || ''; } catch (e) { return ''; } }
    function toast(m, k) { try { if (typeof showToast === 'function') showToast(m, k || 'success'); } catch (e) {} }
    var D = null; // { today, master, groups, customers, visits }
    var flt = { g: '', q: '', due: false, n: 100 };
    function load() { return rpc('klil_rep_admin_get', { p_token: tok() }).then(function (r) { if (r.ok) D = r; return r; }); }
    function win(id, cls) {
        css(); var o = document.getElementById(id); if (o) o.remove();
        o = document.createElement('div'); o.id = id; o.className = 'kvs-ov kvs'; o.innerHTML = '<div class="kvs-card ' + (cls || '') + '"><p>טוען...</p></div>';
        document.body.appendChild(o); return o;
    }
    function shut(id) { var o = document.getElementById(id); if (!o) return true; if (o._dirty && o._dirty() && !window.confirm('יש שינוי שלא נשמר. לסגור בלי לשמור?')) return false; o.remove(); return true; }
    function head(t) { return '<div class="kvs-top"><h3>' + esc(t) + '</h3><button type="button" data-a="close">סגור</button></div>'; }
    function fail(o, t, r) { o.firstChild.innerHTML = head(t) + '<p class="kvs-err">' + (r.reason === 'auth' ? 'צריך להתחבר מחדש כמנהל.' : 'לא הצלחתי לטעון. נסו שוב.') + '</p>'; o.onclick = function (e) { if (e.target.closest('[data-a=close]')) shut(o.id); }; }
    function groupOf(id) { return D.groups.filter(function (g) { return String(g.id) === String(id); })[0]; }
    function gLabel(g) { return g ? g.name + (g.repName ? ', ' + g.repName : '') : ''; }
    function custMap() { var m = {}; D.customers.forEach(function (c) { m[c.id] = c; }); return m; }

    // ---------- כל הביקורים ----------
    function openAll() {
        var o = win('klilVisits');
        load().then(function (r) { if (!o.isConnected) return; if (!r.ok) return fail(o, 'ביקורי סוכנים', r); drawAll(o); });
    }
    function drawAll(o) {
        o.firstChild.innerHTML = head('ביקורי סוכנים') +
            '<div class="kvs-row kvs-flt"><input type="search" data-f="q" placeholder="חיפוש לקוח, סוכן או טקסט" value="' + esc(flt.q) + '">' +
            '<select data-f="g"><option value="">כל הקבוצות</option>' + D.groups.map(function (g) { return '<option value="' + g.id + '"' + (String(flt.g) === String(g.id) ? ' selected' : '') + '>' + esc(gLabel(g)) + '</option>'; }).join('') +
            '<option value="none"' + (flt.g === 'none' ? ' selected' : '') + '>לקוחות בלי קבוצה</option></select>' +
            '<select data-f="due"><option value="">כל הביקורים</option><option value="1"' + (flt.due ? ' selected' : '') + '>צריך לחזור היום או באיחור</option></select>' +
            '<button type="button" data-a="groups">סוכנים וקבוצות</button></div><p class="kvs-sub" data-cnt></p><div data-list></div>';
        listAll(o);
        o.oninput = o.onchange = function (e) {
            var f = e.target.getAttribute && e.target.getAttribute('data-f'); if (!f) return;
            flt[f] = f === 'due' ? !!e.target.value : e.target.value; flt.n = 100; listAll(o);
        };
        o.onclick = function (e) {
            var b = e.target.closest('[data-a]'), a = b && b.getAttribute('data-a');
            if (a === 'close') return shut('klilVisits');
            if (a === 'groups') return openGroups();
            if (a === 'more') { flt.n += 100; return listAll(o); }
            var tr = e.target.closest('tr[data-c]'); if (tr) openCust(tr.getAttribute('data-c'));
        };
    }
    function listAll(o) {
        var m = custMap(), q = flt.q.trim().toLowerCase();
        var rows = D.visits.filter(function (v) {
            var c = m[v.customerId] || {};
            if (flt.g === 'none' ? c.groupId : flt.g && String(c.groupId) !== String(flt.g)) return false;
            if (flt.due && !(v.last && v.nextDate && v.nextDate <= D.today)) return false;
            return !q || [c.name, c.contact, v.by, v.metWith, v.summary, v.nextStep].join(' ').toLowerCase().indexOf(q) >= 0;
        });
        if (flt.due) rows.sort(function (a, b) { return a.nextDate < b.nextDate ? -1 : a.nextDate > b.nextDate ? 1 : 0; });
        o.querySelector('[data-cnt]').textContent = rows.length ? (rows.length === 1 ? 'ביקור אחד' : rows.length + ' ביקורים') + '. לחיצה על שורה פותחת את הלקוח.' : '';
        o.querySelector('[data-list]').innerHTML = !rows.length ? '<p class="kvs-muted">' + (D.visits.length ? 'אין ביקורים בסינון הזה.' : 'עדיין לא נרשמו ביקורים. ביקור רושמים מכרטיס הלקוח, או בטלפון של הסוכן.') + '</p>' :
            '<div class="kvs-scroll"><table class="kvs-tbl"><tr class="kvs-hd"><th>תאריך</th><th>לקוח</th><th>מי ביקר</th><th>עם מי</th><th>מה סוכם</th><th>הצעד הבא</th><th>מתי לחזור</th></tr>' +
            rows.slice(0, flt.n).map(function (v) {
                var c = m[v.customerId] || {};
                return '<tr data-c="' + v.customerId + '"><td class="kvs-nw">' + fmt(v.date) + '</td><td><b>' + esc(c.name) + '</b></td><td data-l="מי ביקר">' + esc(v.by) + '</td><td' + (v.metWith ? ' data-l="עם מי"' : '') + '>' + esc(v.metWith) +
                    '</td><td class="kvs-long">' + esc(v.summary) + '</td><td class="kvs-long"' + (v.nextStep ? ' data-l="הצעד הבא"' : '') + '>' + esc(v.nextStep) + '</td><td>' + (v.nextDate ? (v.last ? esc(dueText(v.nextDate, D.today)) : fmt(v.nextDate)) : '') + '</td></tr>';
            }).join('') + '</table></div>' + (rows.length > flt.n ? '<div class="kvs-row"><button type="button" data-a="more">הצג עוד</button></div>' : '');
    }
    function refreshAll() { var o = document.getElementById('klilVisits'); return load().then(function (r) { if (r.ok && o && o.isConnected && o.querySelector('[data-list]')) listAll(o); }); }

    // ---------- לקוח אחד: הביקורים שלו והקבוצה שלו ----------
    function openCustomer(username) {
        var o = win('klilVisitCust', 'kvs-mid');
        load().then(function (r) {
            if (!o.isConnected) return; if (!r.ok) return fail(o, 'ביקורים', r);
            var c = D.customers.filter(function (x) { return x.username === String(username); })[0];
            if (!c) return fail(o, 'ביקורים', {}); drawCust(o, c);
        });
    }
    function openCust(id) { var o = win('klilVisitCust', 'kvs-mid'); drawCust(o, custMap()[id]); }
    function drawCust(o, c) {
        rpc('klil_visit_list', { p_token: tok(), p_customer: c.id }).then(function (r) {
            if (!o.isConnected) return; if (!r.ok) return fail(o, c.name, r);
            var form = null;
            o._dirty = function () { return !!(form && form.dirty()); };
            o.firstChild.innerHTML = head('ביקורים אצל ' + c.name) + (window.klilNoPassHtml ? window.klilNoPassHtml({ user: c.username, biz: c.name }) : '') +
                '<div class="kvs-row"><span class="kvs-lbl" style="margin:0">קבוצת סוכן</span>' + (D.master ? '<select data-grp><option value="">בלי קבוצה</option>' + D.groups.map(function (g) { return '<option value="' + g.id + '"' + (String(g.id) === String(c.groupId) ? ' selected' : '') + '>' + esc(gLabel(g)) + '</option>'; }).join('') + '</select><button type="button" class="kvs-main" data-a="grp" disabled>שמירת הקבוצה</button>' : '<b>' + (esc(gLabel(groupOf(c.groupId))) || 'בלי קבוצה') + '</b>') + '</div>' +
                '<div data-new><div class="kvs-row"><button type="button" class="kvs-main" data-a="new">ביקור חדש</button></div></div><div data-vis>' +
                (r.visits.length ? r.visits.map(function (v, i) { return visitHtml(v, r.today, i === 0, D.master, c.name); }).join('') : '<p class="kvs-muted">עדיין לא נרשם ביקור אצל הלקוח הזה.</p>') + '</div>';
            function start(v) {
                form = mountForm(o.querySelector('[data-new]'), { v: v, contact: c.contact, now: r.today, customerId: c.id, token: tok,
                    onSaved: function () { form = null; toast('הביקור נשמר'); drawCust(o, c); refreshAll(); }, onCancel: function () { form = null; drawCust(o, c); } });
                o.scrollTop = 0; var s = o.querySelector('[data-k=summary]'); if (s) s.focus();
            }
            var sel = o.querySelector('[data-grp]'), gb = o.querySelector('[data-a=grp]');
            if (sel) sel.onchange = function () { gb.disabled = String(sel.value || '') === String(c.groupId || ''); };
            o.onclick = function (e) {
                var b = e.target.closest('[data-a]'); if (!b) return; var a = b.getAttribute('data-a'), id = b.getAttribute('data-id');
                if (a === 'close') return shut('klilVisitCust');
                if (a === 'new') return start(null);
                var v = id && r.visits.filter(function (x) { return String(x.id) === id; })[0];
                if (a === 'edit' && v) { if (o._dirty() && !window.confirm('הביקור שפתוח לא נשמר. לעבור בלי לשמור?')) return; return start(v); }
                if (a === 'del' && v) {
                    // האישור השני, עם שם הביקור, מגיע מ-klil-admin-nav.js כמו בכל כפתור מחיקה
                    return rpc('klil_visit_delete', { p_token: tok(), p_id: v.id }).then(function (x) { if (!x.ok) return toast(why(x), 'error'); toast('הביקור נמחק'); drawCust(o, c); refreshAll(); });
                }
                if (a === 'grp') {
                    gb.disabled = true;
                    return rpc('klil_rep_assign', { p_token: tok(), p_customers: [c.id], p_group: sel.value ? +sel.value : null }).then(function (x) {
                        if (!x.ok) { gb.disabled = false; return toast(why(x), 'error'); }
                        c.groupId = sel.value ? +sel.value : null; toast('הקבוצה נשמרה'); refreshAll();
                    });
                }
            };
        });
    }

    // ---------- ההסבר לסוכן חדש: טקסט אחד, לדף של הסוכן ולמנהל ----------
    var GUIDE =
      '<p>יש לך קבוצת לקוחות. התפקיד שלך הוא להכיר אותם, לבקר אותם, ולדאוג שמה שסוכם באמת קורה. אסקור זוכר בשבילך מה היה ומתי לחזור.</p>' +
      '<h2>בתחילת היום</h2><ol><li>פותחים את הדף ורואים את <b>לחזור עכשיו</b>. אלה הלקוחות שקבעת לחזור אליהם היום, או שהתאריך שלהם כבר עבר.</li><li>מתחילים מהם. אחר כך מוסיפים לקוחות שעוד לא היה אצלם ביקור.</li></ol>' +
      '<h2>לפני שנכנסים ללקוח</h2><ol><li>פותחים את הלקוח וקוראים את הביקור האחרון: מה סוכם, ומה היה הצעד הבא.</li></ol>' +
      '<h2>מיד אחרי הביקור</h2><ol><li>לוחצים <b>ביקור חדש</b> עוד לפני שנוסעים. זה לוקח דקה, ואחר כך שוכחים פרטים.</li><li><b>מה סוכם:</b> מה הלקוח צריך, מה הובטח לו, ומה הפריע לו. כותבים כך שגם מי שלא היה שם יבין.</li><li><b>הצעד הבא:</b> דבר אחד שצריך לקרות, למשל "להביא דוגמת צבע".</li><li><b>מתי לחזור:</b> בוחרים תאריך, או לוחצים שבוע, שבועיים או חודש. בלי תאריך אסקור לא יזכיר.</li></ol>' +
      '<h2>כדאי לדעת</h2><ul><li>רואים כאן רק את הלקוחות של הקבוצה שלך. לקוח שחסר ברשימה, מבקשים מהמנהל להוסיף.</li><li>מחירים והזמנות לא מופיעים כאן. בקשה להצעת מחיר או להזמנה כותבים בביקור ומעבירים למשרד.</li><li>המנהל רואה את כל הביקורים.</li><li>אפשר לתקן ביקור שרשמת. גם הנוסח הקודם נשמר.</li><li>אין קליטה? מה שכתבת נשאר בטלפון. לוחצים שמירה שוב כשיש קליטה.</li></ul>';

    // ---------- סוכנים וקבוצות: שם על קבוצה, והסוכן מקבל את הלקוחות שלה ----------
    function repUrl() { return location.origin + location.pathname.replace(/[^\/]*$/, '') + 'visits.html'; }
    function openGroups() {
        var o = win('klilRepGroups', 'kvs-mid');
        load().then(function (r) { if (!o.isConnected) return; if (!r.ok) return fail(o, 'סוכנים וקבוצות', r); drawGroups(o); });
    }
    function drawGroups(o) {
        o._dirty = null;
        var none = D.customers.filter(function (c) { return !c.groupId; }).length;
        o.firstChild.innerHTML = head('סוכנים וקבוצות') + '<p class="kvs-sub">סוכן שמצטרף מקבל קבוצה: רושמים את השם והטלפון שלו, והוא רואה את הלקוחות שלה ואת כל הביקורים שכבר היו אצלם.</p>' +
            '<div class="kvs-scroll"><table class="kvs-tbl"><tr class="kvs-hd"><th>קבוצה</th><th>לקוחות</th><th>סוכן</th><th>כניסה</th><th></th></tr>' + D.groups.map(function (g) {
                return '<tr><td><b>' + esc(g.name) + '</b></td><td data-l="לקוחות">' + g.customers + '</td><td data-l="סוכן">' + (g.repName ? esc(g.repName) + ' <span class="kvs-nw" dir="ltr">' + esc(g.repPhone) + '</span>' : 'עוד אין סוכן') +
                    '</td><td data-l="כניסה">' + (!g.repName ? 'אין' : !g.active ? 'חסומה' : !g.hasPassword ? 'חסרה סיסמה' : g.lastLogin ? 'נכנס לאחרונה ב-' + fmt(g.lastLogin) : 'פתוחה, עוד לא נכנס') + '</td><td>' + (D.master ? '<button type="button" data-a="edit" data-id="' + g.id + '">עריכה</button>' : '') + '</td></tr>';
            }).join('') + (none ? '<tr><td>בלי קבוצה</td><td data-l="לקוחות">' + none + '</td><td></td><td></td><td></td></tr>' : '') + '</table></div>' +
            '<div class="kvs-row">' + (D.master ? '<button type="button" class="kvs-main" data-a="new">קבוצה חדשה</button>' : '') + '<button type="button" data-a="guide">ההסבר לסוכן חדש</button></div>';
        o.onclick = function (e) {
            var b = e.target.closest('[data-a]'); if (!b) return; var a = b.getAttribute('data-a');
            if (a === 'close') return shut('klilRepGroups');
            if (a === 'back') return drawGroups(o);
            if (a === 'guide') { o.firstChild.innerHTML = head('ההסבר לסוכן חדש') + '<p class="kvs-sub">ככה הסוכן רואה את זה בדף שלו, בכפתור "איך עובדים".</p><div class="kvs-guide">' + GUIDE + '</div><div class="kvs-row"><button type="button" data-a="back">חזרה לרשימה</button></div>'; return; }
            if (a === 'new') return editGroup(o, { name: '', repName: '', repPhone: '', active: true });
            if (a === 'edit') return editGroup(o, groupOf(b.getAttribute('data-id')));
        };
        o.oninput = o.onchange = null;
    }
    function editGroup(o, g) {
        o.firstChild.innerHTML = head(g.id ? 'קבוצה ' + g.name : 'קבוצה חדשה') +
            '<div class="kvs-form"><div class="full"><label>שם הקבוצה</label><input data-k="name" maxlength="60" value="' + esc(g.name) + '"></div>' +
            '<div><label>שם הסוכן</label><input data-k="repName" maxlength="60" value="' + esc(g.repName) + '" placeholder="עוד אין סוכן"></div>' +
            '<div><label>טלפון הסוכן (זה שם המשתמש שלו)</label><input data-k="repPhone" type="tel" dir="ltr" maxlength="20" value="' + esc(g.repPhone) + '"></div>' +
            '<div class="full"><label style="font-weight:400"><input type="checkbox" data-k="active" style="width:auto"' + (g.active || !g.repName ? ' checked' : '') + '> הסוכן יכול להיכנס</label></div></div>' +
            '<p class="kvs-err" data-err></p><div class="kvs-row"><button type="button" class="kvs-main" data-a="save">שמירה</button>' + (g.id && g.repName ? '<button type="button" data-a="pw">' + (g.hasPassword ? 'סיסמה חדשה' : 'יצירת סיסמה') + '</button>' : '') + '<button type="button" data-a="back">חזרה לרשימה</button></div><div data-pw></div>';
        var save = o.querySelector('[data-a=save]'), pwb = o.querySelector('[data-a=pw]'), err = o.querySelector('[data-err]');
        function vals() { var r = {}; o.querySelectorAll('[data-k]').forEach(function (e) { r[e.getAttribute('data-k')] = e.type === 'checkbox' ? e.checked : e.value.trim(); }); return r; }
        var first = JSON.stringify(vals());
        function dirty() { return JSON.stringify(vals()) !== first; }
        function paint() { var v = vals(); save.disabled = !dirty() || !v.name; if (pwb) pwb.disabled = dirty(); }
        o._dirty = dirty; o.oninput = o.onchange = function () { err.textContent = ''; paint(); }; paint();
        o.onclick = function (e) {
            var b = e.target.closest('[data-a]'); if (!b || b.disabled) return; var a = b.getAttribute('data-a');
            if (a === 'close') return shut('klilRepGroups');
            if (a === 'back') { if (dirty() && !window.confirm('יש שינוי שלא נשמר. לחזור בלי לשמור?')) return; return load().then(function () { drawGroups(o); }); }
            if (a === 'save') {
                var p = vals(); if (g.id) p.id = g.id;
                if (g.repName && p.repName !== g.repName && !window.confirm('להחליף את הסוכן בקבוצה ' + g.name + '?\n\nהכניסה של ' + g.repName + ' תיסגר מיד. הביקורים שכבר נרשמו נשארים.')) return;
                save.disabled = true;
                return rpc('klil_rep_group_save', { p_token: tok(), p: p }).then(function (r) {
                    if (!r.ok) { err.textContent = why(r); return paint(); }
                    toast('נשמר');
                    load().then(function () { var n = groupOf(r.id); if (n && n.repName && !n.hasPassword) editGroup(o, n); else drawGroups(o); refreshAll(); });
                });
            }
            if (a === 'pw') {
                if (g.hasPassword && !window.confirm('ליצור סיסמה חדשה ל' + g.repName + '?\n\nהסיסמה הקודמת תפסיק לעבוד מיד.')) return;
                return rpc('klil_rep_password_new', { p_token: tok(), p_id: g.id }).then(function (r) {
                    if (!r.ok) { err.textContent = why(r); return; }
                    g.hasPassword = true; pwb.textContent = 'סיסמה חדשה';
                    var txt = 'כניסה לאסקור, ביקורי סוכנים:\n' + repUrl() + '\nשם משתמש: ' + r.username + '\nסיסמה: ' + r.password;
                    o.querySelector('[data-pw]').innerHTML = '<div class="kvs-visit"><b>פרטי הכניסה של ' + esc(g.repName) + '</b><div class="kvs-sum" dir="auto">' + esc(txt) + '</div><p class="kvs-muted" style="margin:4px 0">הסיסמה מוצגת רק עכשיו. באסקור היא נשמרת מוצפנת, ואי אפשר לראות אותה שוב.</p><button type="button" data-a="copy">העתקת פרטי הכניסה</button></div>';
                    o.querySelector('[data-a=copy]').onclick = function (ev) {
                        ev.stopPropagation();
                        var ok = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(txt) : Promise.reject();
                        ok.then(function () { toast('הועתק'); }, function () { window.prompt('העתקה:', txt); });
                    };
                });
            }
        };
    }

    window.KlilVisits = { openAll: openAll, openCustomer: openCustomer, openGroups: openGroups, shut: shut,
        ui: { esc: esc, rpc: rpc, why: why, today: today, fmt: fmt, days: days, dueText: dueText, mountForm: mountForm, visitHtml: visitHtml, css: css, guide: GUIDE } };
})(window, document);
