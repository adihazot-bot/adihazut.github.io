/* klil-banner-msgs.js — הודעות בבאנר הכחול של הלקוח (יורם 17.12).
   הודעה: טקסט, תחום (כולם / פרגולות / סיסטמות), תאריך התחלה וסיום, פעילה או לא.
   אצל הלקוח: ההודעות שבתוקף לתחום שלו מתחלפות אחת אחרי השנייה בבאנר הכחול. תחומים לא מתערבבים.
   אצל המנהל: מסך "הודעות בבאנר ללקוחות" להוספה, עריכה, כיבוי ומחיקה (עם אישור שני שמציג את ההודעה).
   השרת: klil_banner_list / klil_banner_save / klil_banner_delete. */
(function () {
    'use strict';
    if (window.KlilBannerMsgs) return;

    var ROTATE_MS = 6000, REFRESH_MS = 120000;
    var DIVS = [{ v: 'all', t: 'לכל הלקוחות' }, { v: 'pergola', t: 'רק פרגולות, גדרות ושערים' }, { v: 'windows', t: 'רק סיסטמות' }];
    var st = { list: [], idx: 0, loadedAt: 0, loading: false, shownKey: '' };

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function custToken() { try { return (typeof klilCustToken === 'function' && klilCustToken()) || ''; } catch (e) { return ''; } }
    function adminToken() { try { return (typeof klilAdminToken === 'function' && klilAdminToken()) || ''; } catch (e) { return ''; } }
    function rpc(name, args) {
        var sb = window.supabaseClient;
        if (!sb || typeof sb.rpc !== 'function') return Promise.resolve(null);
        return sb.rpc(name, args).then(function (r) { return r && r.data ? r.data : null; }, function () { return null; });
    }
    function toast(msg, kind) { try { if (typeof showToast === 'function') return showToast(msg, kind || 'success'); } catch (e) {} }
    function audit(action, detail) { try { if (typeof recordAdminAuditLog === 'function') recordAdminAuditLog(action, 'הודעות בבאנר', detail); } catch (e) {} }
    function divText(v) { for (var i = 0; i < DIVS.length; i++) if (DIVS[i].v === v) return DIVS[i].t; return ''; }
    function fmtDate(d) { if (!d) return ''; var p = String(d).split('-'); return p.length === 3 ? (p[2] + '.' + p[1] + '.' + p[0]) : String(d); }

    // ---------- תצוגה בבאנר ----------
    function curDivision() {
        try { if (window.KlilDivisions && typeof window.KlilDivisions.current === 'function') return window.KlilDivisions.current() || ''; } catch (e) {}
        return '';
    }
    function load(force) {
        var t = custToken() || adminToken();
        if (!t) { st.list = []; return Promise.resolve(); }
        if (st.loading || (!force && Date.now() - st.loadedAt < REFRESH_MS)) return Promise.resolve();
        st.loading = true;
        return rpc('klil_banner_list', { p_token: t }).then(function (r) {
            st.loading = false; st.loadedAt = Date.now();
            st.list = (r && r.ok && Array.isArray(r.messages)) ? r.messages.filter(function (m) { return m && m.live; }) : [];
        });
    }
    function visible() {
        var d = curDivision();
        return st.list.filter(function (m) { return m.division === 'all' || (d && m.division === d); });
    }
    function ensureRow() {
        // בסרגל הכחול התחתון (יורם 17.12: "לבאנר למטה, לא לעליון"), בין הסה"כ לכפתורים
        var bar = document.querySelector('.footer-bar');
        if (!bar) return null;
        var row = document.getElementById('kbmRow');
        var items = visible();
        if (!items.length) { if (row) row.remove(); return null; }
        if (!row || row.parentNode !== bar) {
            if (row) row.remove();
            row = document.createElement('div');
            row.id = 'kbmRow'; row.className = 'kbm-row'; row.setAttribute('aria-live', 'polite');
            row.innerHTML = '<span class="kbm-ico" aria-hidden="true">📢</span><span class="kbm-txt"></span><span class="kbm-cnt"></span>';
            st.shownKey = '';
        }
        var info = bar.querySelector('.footer-info');
        if (info) { if (row.previousElementSibling !== info) info.insertAdjacentElement('afterend', row); }
        else if (!row.parentNode) bar.insertBefore(row, bar.firstChild);
        return row;
    }
    function show(advance) {
        var row = ensureRow();
        if (!row) return;
        var items = visible();
        if (advance) st.idx++;
        if (st.idx >= items.length) st.idx = 0;
        var m = items[st.idx];
        var key = m.id + '|' + m.body + '|' + items.length;
        if (key === st.shownKey) return;
        st.shownKey = key;
        var txt = row.querySelector('.kbm-txt'), cnt = row.querySelector('.kbm-cnt');
        row.classList.add('kbm-fade');
        setTimeout(function () {
            txt.textContent = m.body;
            cnt.textContent = items.length > 1 ? (st.idx + 1) + '/' + items.length : '';
            row.classList.remove('kbm-fade');
        }, advance ? 250 : 0);
    }
    var lastRotate = Date.now();
    function tick() {
        load(false).then(function () {
            var adv = Date.now() - lastRotate >= ROTATE_MS;
            if (adv) lastRotate = Date.now();
            show(adv);
        });
    }

    function css() {
        if (document.getElementById('kbmCss')) return;
        var s = document.createElement('style'); s.id = 'kbmCss';
        s.textContent =
            '.kbm-row{flex:1 1 260px;min-width:0;display:flex;align-items:center;justify-content:center;gap:6px;background:rgba(255,255,255,.14);border-radius:8px;padding:3px 10px;color:#fff;font-weight:700;transition:opacity .25s;opacity:1}' +
            '.kbm-row.kbm-fade{opacity:0}' +
            '.kbm-txt{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}' +
            '.kbm-cnt{font-size:.75em;opacity:.75;font-weight:600;white-space:nowrap}' +
            '.footer-bar .kbm-row{margin:0 12px;font-size:.95rem}' +
            '@media (max-width:768px){.footer-bar{flex-wrap:wrap}.footer-bar .kbm-row{order:-1;flex:0 0 100%;margin:0 0 6px;font-size:.85rem;justify-content:flex-start}.footer-bar .kbm-txt{white-space:normal}}' +
            '.kbm-tbl{width:100%;border-collapse:collapse;font-size:.88rem}.kbm-tbl th,.kbm-tbl td{border-bottom:1px solid #e2e8f0;padding:6px 4px;text-align:right;vertical-align:top}' +
            '.kbm-tbl th{color:#002060;background:#f1f5f9}.kbm-off{color:#94a3b8}.kbm-live{color:#15803d;font-weight:700}' +
            '.kbm-form{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}.kbm-form .kbm-full{grid-column:1/-1}' +
            '.kbm-form label{display:block;font-weight:700;color:#002060;font-size:.85rem;margin-bottom:2px}' +
            '.kbm-form textarea,.kbm-form input,.kbm-form select{width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;font:inherit}' +
            '.kbm-acts button{margin-inline-start:4px;padding:3px 8px;border-radius:6px;border:1px solid #94a3b8;background:#fff;cursor:pointer;font-size:.8rem}' +
            '.kbm-acts .kbm-del{border-color:#dc2626;color:#dc2626}' +
            '@media (max-width:600px){.kbm-form{grid-template-columns:1fr}.kbm-tbl .kbm-hide-m{display:none}}';
        document.head.appendChild(s);
    }

    // ---------- מסך המנהל ----------
    function isAdmin() { try { return typeof isAdminAuthenticated !== 'undefined' && !!isAdminAuthenticated; } catch (e) { return false; } }
    function openAdmin() {
        if (!isAdmin() || !adminToken()) { toast('צריך להיות מחובר כמנהל', 'error'); return; }
        css();
        var ov = document.createElement('div'); ov.className = 'kdiv-ov';
        var all = [], editing = null, msg = '';
        function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); load(true).then(function () { show(false); }); }
        function fetchAll() {
            return rpc('klil_banner_list', { p_token: adminToken() }).then(function (r) {
                if (!r || !r.ok) { msg = 'לא הצלחתי לטעון את ההודעות. צריך להתחבר מחדש כמנהל.'; all = []; }
                else all = r.messages || [];
            });
        }
        function stateText(m) {
            if (!m.active) return '<span class="kbm-off">כבויה</span>';
            if (m.live) return '<span class="kbm-live">מוצגת עכשיו</span>';
            return '<span class="kbm-off">' + (m.starts_on && m.starts_on > todayStr() ? 'תתחיל ב-' + fmtDate(m.starts_on) : 'הסתיימה') + '</span>';
        }
        function todayStr() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
        function formHtml() {
            var e = editing || {};
            return '<div class="kbm-form">' +
                '<div class="kbm-full"><label>טקסט ההודעה (עד 200 תווים)</label><textarea data-k="body" rows="2" maxlength="200" placeholder="לדוגמה: המפעל סגור בחג, נחזור לספק ביום ראשון">' + esc(e.body || '') + '</textarea></div>' +
                '<div class="kbm-full"><label>למי</label><select data-k="division">' + DIVS.map(function (d) { return '<option value="' + d.v + '"' + ((e.division || 'all') === d.v ? ' selected' : '') + '>' + esc(d.t) + '</option>'; }).join('') + '</select></div>' +
                '<div><label>מתאריך (ריק = מהיום)</label><input type="date" data-k="starts" value="' + esc(e.starts_on || '') + '"></div>' +
                '<div><label>עד תאריך (ריק = בלי סוף)</label><input type="date" data-k="ends" value="' + esc(e.ends_on || '') + '"></div>' +
                '<div class="kbm-full"><label style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" data-k="active" style="width:auto"' + (e.active === false ? '' : ' checked') + '> פעילה</label></div>' +
                '</div>';
        }
        function draw() {
            var rows = all.map(function (m) {
                return '<tr><td>' + esc(m.body) + '</td><td class="kbm-hide-m">' + esc(divText(m.division)) + '</td>' +
                    '<td class="kbm-hide-m">' + (m.starts_on ? fmtDate(m.starts_on) : 'מיד') + ' – ' + (m.ends_on ? fmtDate(m.ends_on) : 'בלי סוף') + '</td>' +
                    '<td>' + stateText(m) + '</td>' +
                    '<td class="kbm-acts" style="white-space:nowrap"><button type="button" data-a="edit" data-id="' + m.id + '">עריכה</button>' +
                    '<button type="button" data-a="toggle" data-id="' + m.id + '">' + (m.active ? 'כבה' : 'הפעל') + '</button>' +
                    '<button type="button" class="kbm-del" data-a="del" data-id="' + m.id + '">מחק</button></td></tr>';
            }).join('');
            ov.innerHTML = '<div class="kdiv-card" style="max-width:760px;box-sizing:border-box;height:min(720px,90vh)">' +
                '<h3>📢 הודעות בבאנר ללקוחות</h3>' +
                '<p class="kdiv-sub">הודעה שבתוקף מופיעה בבאנר הכחול במסך ההזמנה. כמה הודעות מתחלפות אחת אחרי השנייה. הודעה לפרגולות לא תופיע בסיסטמות, ולהפך.</p>' +
                (msg ? '<p style="color:#b91c1c;font-weight:700">' + esc(msg) + '</p>' : '') +
                '<h4 style="margin:10px 0 0;color:#002060">' + (editing && editing.id ? 'עריכת הודעה' : 'הודעה חדשה') + '</h4>' + formHtml() +
                '<div class="kdiv-row"><button type="button" class="kdiv-pri" data-a="save">' + (editing && editing.id ? 'שמירת השינויים' : 'הוספת ההודעה') + '</button>' +
                (editing && editing.id ? '<button type="button" data-a="new">ביטול עריכה</button>' : '') + '</div>' +
                '<h4 style="margin:16px 0 6px;color:#002060">כל ההודעות (' + all.length + ')</h4>' +
                (all.length ? '<table class="kbm-tbl"><tr><th>הודעה</th><th class="kbm-hide-m">למי</th><th class="kbm-hide-m">תאריכים</th><th>מצב</th><th></th></tr>' + rows + '</table>'
                    : '<p class="kdiv-muted">עדיין אין הודעות.</p>') +
                '<div class="kdiv-row" style="margin-top:14px"><button type="button" data-a="close">סגור</button></div></div>';
        }
        function byId(id) { for (var i = 0; i < all.length; i++) if (String(all[i].id) === String(id)) return all[i]; return null; }
        function val(k) { var el = ov.querySelector('[data-k="' + k + '"]'); if (!el) return null; return el.type === 'checkbox' ? el.checked : el.value; }
        function save(m, fields) {
            return rpc('klil_banner_save', {
                p_token: adminToken(), p_id: m ? m.id : null, p_body: fields.body, p_division: fields.division,
                p_starts: fields.starts || null, p_ends: fields.ends || null, p_active: fields.active
            });
        }
        var busy = false;
        ov.addEventListener('click', function (ev) {
            var b = ev.target && ev.target.closest ? ev.target.closest('button[data-a]') : null;
            if (!b || busy) return;
            var a = b.getAttribute('data-a'), m = byId(b.getAttribute('data-id'));
            if (a === 'close') return close();
            if (a === 'new') { editing = null; msg = ''; return draw(); }
            if (a === 'edit' && m) { editing = m; msg = ''; draw(); var t = ov.querySelector('[data-k="body"]'); if (t) t.focus(); return; }
            if (a === 'save') {
                var f = { body: String(val('body') || '').trim(), division: val('division') || 'all', starts: val('starts'), ends: val('ends'), active: !!val('active') };
                if (!f.body) { msg = 'צריך לכתוב את טקסט ההודעה.'; return draw(); }
                if (f.starts && f.ends && f.ends < f.starts) { msg = 'תאריך הסיום לפני תאריך ההתחלה.'; return draw(); }
                busy = true;
                save(editing && editing.id ? editing : null, f).then(function (r) {
                    busy = false;
                    if (!r || !r.ok) { msg = 'השמירה לא הצליחה' + (r && r.reason === 'auth' ? ': צריך להתחבר מחדש כמנהל.' : '.'); return draw(); }
                    audit(editing && editing.id ? '📢 עדכון הודעה בבאנר' : '📢 הודעה חדשה בבאנר', f.body + ' · ' + divText(f.division));
                    toast(editing && editing.id ? 'ההודעה עודכנה' : 'ההודעה נוספה');
                    editing = null; msg = '';
                    fetchAll().then(draw);
                });
                return;
            }
            if (a === 'toggle' && m) {
                busy = true;
                save(m, { body: m.body, division: m.division, starts: m.starts_on, ends: m.ends_on, active: !m.active }).then(function (r) {
                    busy = false;
                    if (!r || !r.ok) { msg = 'השינוי לא הצליח.'; return draw(); }
                    audit(m.active ? '📢 כיבוי הודעה בבאנר' : '📢 הפעלת הודעה בבאנר', m.body);
                    fetchAll().then(draw);
                });
                return;
            }
            if (a === 'del' && m) {
                // אישור שני שמציג את ההודעה עצמה
                if (!window.confirm('למחוק את ההודעה?\n\n"' + m.body + '"\n' + divText(m.division))) return;
                busy = true;
                rpc('klil_banner_delete', { p_token: adminToken(), p_id: m.id }).then(function (r) {
                    busy = false;
                    if (!r || !r.ok) { msg = 'המחיקה לא הצליחה.'; return draw(); }
                    audit('📢 מחיקת הודעה בבאנר', m.body);
                    toast('ההודעה נמחקה');
                    if (editing && editing.id === m.id) editing = null;
                    fetchAll().then(draw);
                });
            }
        });
        document.body.appendChild(ov);
        ov.innerHTML = '<div class="kdiv-card" style="max-width:760px;box-sizing:border-box;height:min(720px,90vh)"><p>טוען הודעות…</p></div>';
        fetchAll().then(draw);
    }

    function start() {
        css();
        tick();
        setInterval(tick, 1000);
        window.addEventListener('focus', function () { load(true).then(function () { show(false); }); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

    window.KlilBannerMsgs = { openAdmin: openAdmin, reload: function () { return load(true).then(function () { show(false); }); } };
})();
