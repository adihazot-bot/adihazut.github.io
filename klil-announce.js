/* klil-announce.js — הודעות בקישור (יורם 27.12).
   מנהל ראשי כותב הודעה (כותרת, טקסט, טבלת פרופילים, קובץ PDF או תמונה) ומקבל קישור אחד לשלוח במקום טקסט וקובץ.
   מי שיש לו הקישור רואה רק את ההודעה הזאת, בדף msg.html. עדכון נשאר באותו קישור. אפשר לכבות קישור; אין מחיקה.
   השרת: klil_admin_announcements / klil_admin_announcement_save / klil_admin_announcement_active. */
(function () {
    'use strict';
    if (window.KlilAnnounce) return;

    var MAX_FILE = 5 * 1024 * 1024;

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function adminToken() { try { return (typeof klilAdminToken === 'function' && klilAdminToken()) || ''; } catch (e) { return ''; } }
    function isMaster() {
        try { return !!(currentLoggedAdminUser && (currentLoggedAdminUser.isMaster || currentLoggedAdminUser.is_master)); } catch (e) { return false; }
    }
    function rpc(name, args) {
        var sb = window.supabaseClient;
        if (!sb || typeof sb.rpc !== 'function') return Promise.resolve(null);
        return sb.rpc(name, args).then(function (r) { return r && r.data ? r.data : null; }, function () { return null; });
    }
    function toast(msg, kind) { try { if (typeof showToast === 'function') return showToast(msg, kind || 'success'); } catch (e) {} }
    function audit(action, detail) { try { if (typeof recordAdminAuditLog === 'function') recordAdminAuditLog(action, 'הודעות בקישור', detail); } catch (e) {} }
    function okImg(s) { return /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+\/=]+$/.test(String(s || '')); }
    // קישור קצר בכתובת של קליל גולן; הודעה בלי קוד קצר מקבלת את הקישור הישן
    function linkOf(key, code) {
        if (code && /^[A-Za-z0-9]{10}$/.test(code)) return 'https://klil-golan.github.io/?' + code;
        var base = location.origin + location.pathname.replace(/[^\/]*$/, '');
        return base + 'msg.html?k=' + encodeURIComponent(key);
    }
    function fmt(ts) {
        if (!ts) return '';
        var d = new Date(ts); if (isNaN(d)) return '';
        return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + d.getFullYear() + ' ' +
            ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    }

    function css() {
        if (document.getElementById('klilAnnounceCss')) return;
        var s = document.createElement('style'); s.id = 'klilAnnounceCss';
        s.textContent =
            '.kan-ov{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:999995;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 10px}' +
            '.kan-card{background:#fff;border-radius:10px;max-width:980px;width:100%;box-sizing:border-box;min-height:calc(100vh - 24px);padding:18px 18px 16px;direction:rtl;box-shadow:0 10px 30px rgba(0,0,0,.25);color:#0f172a}' +
            '.kan-card h3{margin:0 0 4px;color:#002060}.kan-card h4{margin:14px 0 6px;color:#002060}' +
            '.kan-sub{margin:0 0 10px;color:#475569;font-size:.92rem}' +
            '.kan-err{color:#b91c1c;font-weight:700}' +
            '.kan-form{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px}.kan-form .full{grid-column:1/-1}' +
            '.kan-form label{display:block;font-size:.85rem;font-weight:600;margin-bottom:3px}' +
            '.kan-form input,.kan-form textarea{width:100%;box-sizing:border-box;padding:7px 8px;border:1px solid #c3cad3;border-radius:6px;font:inherit}' +
            '.kan-tbl{width:100%;border-collapse:collapse;font-size:.9rem}.kan-tbl th{background:#f1f4f8;padding:6px 4px;text-align:right;font-weight:600}' +
            '.kan-tbl td{border-bottom:1px solid #e2e8f0;padding:4px;vertical-align:middle}.kan-tbl input{width:100%;box-sizing:border-box;padding:5px 6px;border:1px solid #c3cad3;border-radius:6px;font:inherit}' +
            '.kan-tbl img{width:64px;height:34px;object-fit:contain;display:block}' +
            '.kan-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px}' +
            '.kan-card button{min-height:34px;padding:0 12px;border-radius:6px;border:1px solid #c3cad3;background:#fff;color:#17202b;font-weight:600;cursor:pointer;font-family:inherit}' +
            '.kan-card button:hover{background:#f1f4f8}.kan-card button.kan-main{background:#2c5282;border-color:#234268;color:#fff}' +
            '.kan-card button.kan-main:hover{background:#234268}.kan-card button.kan-del{color:#b91c1c;border-color:#e3b3ae}' +
            '.kan-card td button{min-height:30px;font-size:.84rem;margin:2px}' +
            '.kan-link{direction:ltr;font-size:.8rem;color:#475569;word-break:break-all}' +
            '.kan-muted{color:#64748b}' +
            '@media (max-width:640px){.kan-form{grid-template-columns:1fr}.kan-hide-m{display:none}}';
        document.head.appendChild(s);
    }

    function openAdmin() {
        if (!adminToken()) { toast('צריך להיות מחובר כמנהל', 'error'); return; }
        if (!isMaster()) { toast('רק המנהל הראשי יכול לנהל הודעות בקישור', 'error'); return; }
        css();
        var ov = document.createElement('div'); ov.className = 'kan-ov';
        var all = [], ed = null, msg = '', busy = false, newFile = null, removeFile = false;

        function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); document.removeEventListener('keydown', onKey, true); }
        function onKey(e) { if (e.key === 'Escape' && ov.parentNode) { e.stopPropagation(); close(); } }
        function fetchAll() {
            return rpc('klil_admin_announcements', { p_token: adminToken() }).then(function (r) {
                if (!r || !r.ok) { msg = 'לא הצלחתי לטעון את ההודעות. צריך להתחבר מחדש כמנהל.'; all = []; }
                else all = r.items || [];
            });
        }
        function blank() { return { id: null, title: '', subtitle: '', body: '', footer: '', rows: [], fileName: '', hasFile: false, active: false }; }
        function rowsHtml(rows) {
            return '<table class="kan-tbl"><tr><th>אורך</th><th>מק"ט</th><th>תיאור</th><th>צבע</th><th>כמות מוטות</th><th class="kan-hide-m">תמונה</th><th></th></tr>' +
                rows.map(function (r, i) {
                    return '<tr data-i="' + i + '">' +
                        '<td><input data-r="len" value="' + esc(r.len) + '"></td>' +
                        '<td><input data-r="code" dir="ltr" value="' + esc(r.code) + '"></td>' +
                        '<td><input data-r="desc" value="' + esc(r.desc) + '"></td>' +
                        '<td><input data-r="color" value="' + esc(r.color) + '"></td>' +
                        '<td><input data-r="bars" value="' + esc(r.bars) + '"></td>' +
                        '<td class="kan-hide-m">' + (okImg(r.img) ? '<img alt="" src="' + r.img + '">' : '<span class="kan-muted">מהקטלוג בשמירה</span>') + '</td>' +
                        '<td><button type="button" class="kan-del" data-a="delrow" data-i="' + i + '">הסר שורה</button></td></tr>';
                }).join('') + '</table>';
        }
        function formHtml() {
            var e = ed;
            var fileLine = newFile ? 'קובץ חדש: ' + esc(newFile.name) + ' (יישמר בלחיצה על שמירה)'
                : (removeFile ? 'הקובץ יוסר בשמירה' : (e.hasFile ? 'קובץ מצורף: ' + esc(e.fileName) : 'אין קובץ מצורף'));
            return '<div class="kan-form">' +
                '<div><label>כותרת</label><input data-k="title" maxlength="200" value="' + esc(e.title) + '"></div>' +
                '<div><label>כותרת משנה</label><input data-k="subtitle" maxlength="200" value="' + esc(e.subtitle) + '"></div>' +
                '<div class="full"><label>טקסט (לא חובה)</label><textarea data-k="body" rows="3" maxlength="5000">' + esc(e.body) + '</textarea></div>' +
                '<div class="full"><label>שורה בסוף הדף (לא חובה)</label><input data-k="footer" maxlength="500" value="' + esc(e.footer) + '"></div>' +
                '</div>' +
                '<h4>טבלת פרופילים (' + e.rows.length + ')</h4>' +
                (e.rows.length ? rowsHtml(e.rows) : '<p class="kan-muted">אין שורות. הודעה בלי טבלה מציגה את הקובץ המצורף.</p>') +
                '<div class="kan-row"><button type="button" data-a="addrow">הוסף שורה</button>' +
                '<span class="kan-muted">תמונה לשורה חדשה, או לשורה שהמק"ט שלה השתנה, נלקחת מהקטלוג בשמירה.</span></div>' +
                '<h4>קובץ להורדה</h4>' +
                '<div class="kan-row"><span>' + fileLine + '</span>' +
                '<button type="button" data-a="pickfile">' + (e.hasFile || newFile ? 'החלף קובץ' : 'צרף קובץ') + '</button>' +
                ((e.hasFile && !removeFile) || newFile ? '<button type="button" class="kan-del" data-a="rmfile">הסר קובץ</button>' : '') +
                '<input type="file" data-k="file" accept="application/pdf,image/png,image/jpeg,image/webp" style="display:none"></div>';
        }
        function draw() {
            var list = all.map(function (n) {
                return '<tr><td><b>' + esc(n.title) + '</b>' + (n.subtitle ? '<div class="kan-muted">' + esc(n.subtitle) + '</div>' : '') +
                    '<div class="kan-link">' + esc(linkOf(n.key, n.code)) + '</div></td>' +
                    '<td>' + (n.active ? 'הקישור פעיל' : 'הקישור כבוי') + '</td>' +
                    '<td class="kan-hide-m">' + esc(fmt(n.updatedAt)) + '</td>' +
                    '<td style="white-space:nowrap"><button type="button" data-a="edit" data-id="' + n.id + '">עריכה</button>' +
                    (n.active ? '<button type="button" data-a="copy" data-id="' + n.id + '">העתק קישור</button>' +
                        '<button type="button" data-a="open" data-id="' + n.id + '">פתח את הדף</button>' : '') +
                    '<button type="button" data-a="toggle" data-id="' + n.id + '">' + (n.active ? 'כבה קישור' : 'הפעל קישור') + '</button></td></tr>';
            }).join('');
            ov.innerHTML = '<div class="kan-card">' +
                '<h3>הודעות בקישור</h3>' +
                '<p class="kan-sub">כותבים הודעה ושולחים את הקישור שלה במקום טקסט וקובץ. מי שיש לו הקישור רואה רק את ההודעה הזאת, וקישור כבוי לא מציג כלום. עדכון נשאר באותו קישור.</p>' +
                (msg ? '<p class="kan-err">' + esc(msg) + '</p>' : '') +
                (ed ? '<h4>' + (ed.id ? 'עריכת הודעה' : 'הודעה חדשה') + '</h4>' + formHtml() +
                    '<div class="kan-row"><button type="button" class="kan-main" data-a="save">' + (ed.id ? 'שמירת השינויים' : 'יצירת ההודעה') + '</button>' +
                    '<button type="button" data-a="cancel">ביטול</button></div>'
                    : '<div class="kan-row"><button type="button" class="kan-main" data-a="new">הודעה חדשה</button></div>') +
                '<h4>כל ההודעות (' + all.length + ')</h4>' +
                (all.length ? '<table class="kan-tbl"><tr><th>הודעה</th><th>מצב</th><th class="kan-hide-m">עודכנה</th><th></th></tr>' + list + '</table>'
                    : '<p class="kan-muted">עדיין אין הודעות.</p>') +
                '<div class="kan-row" style="margin-top:14px"><button type="button" data-a="close">סגור</button></div></div>';
        }
        function byId(id) { for (var i = 0; i < all.length; i++) if (String(all[i].id) === String(id)) return all[i]; return null; }
        function readForm() {
            if (!ed) return;
            ['title', 'subtitle', 'body', 'footer'].forEach(function (k) { var el = ov.querySelector('[data-k="' + k + '"]'); if (el) ed[k] = el.value; });
            ov.querySelectorAll('tr[data-i]').forEach(function (tr) {
                var r = ed.rows[+tr.getAttribute('data-i')]; if (!r) return;
                tr.querySelectorAll('input[data-r]').forEach(function (inp) {
                    var k = inp.getAttribute('data-r'), v = inp.value;
                    if (k === 'code' && String(r.code || '').trim().toUpperCase() !== v.trim().toUpperCase()) r.img = '';
                    r[k] = v;
                });
            });
        }
        function copyText(t) {
            if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return false; });
            return Promise.resolve(false);
        }
        function save() {
            readForm();
            var title = String(ed.title || '').trim();
            if (title.length < 2) { msg = 'צריך כותרת להודעה.'; return draw(); }
            var p = { id: ed.id || '', title: title, subtitle: ed.subtitle || '', body: ed.body || '', footer: ed.footer || '',
                rows: ed.rows.filter(function (r) { return ['len', 'code', 'desc', 'color', 'bars'].some(function (k) { return String(r[k] || '').trim(); }); })
                    .map(function (r) { return { len: r.len || '', code: r.code || '', desc: r.desc || '', color: r.color || '', bars: r.bars || '', img: r.img || '' }; }) };
            busy = true;
            var go = function () {
                rpc('klil_admin_announcement_save', { p_token: adminToken(), p: p }).then(function (r) {
                    busy = false;
                    if (!r || !r.ok) {
                        msg = 'השמירה לא הצליחה' + (r && r.reason === 'auth' ? ': צריך להתחבר מחדש כמנהל.' : r && r.reason === 'bad_file' ? ': הקובץ לא נתמך.' : '.');
                        return draw();
                    }
                    audit(ed.id ? 'עדכון הודעה בקישור' : 'הודעה חדשה בקישור', title);
                    toast(ed.id ? 'ההודעה עודכנה. הקישור נשאר אותו קישור.' : 'ההודעה נוצרה. הקישור כבוי עד שתפעיל אותו.');
                    ed = null; newFile = null; removeFile = false; msg = '';
                    fetchAll().then(draw);
                });
            };
            if (newFile) {
                var fr = new FileReader();
                fr.onload = function () { p.file = { name: newFile.name, mime: newFile.type, data: String(fr.result || '') }; go(); };
                fr.onerror = function () { busy = false; msg = 'לא הצלחתי לקרוא את הקובץ.'; draw(); };
                fr.readAsDataURL(newFile);
            } else {
                if (removeFile) p.removeFile = true;
                go();
            }
        }
        ov.addEventListener('change', function (ev) {
            var t = ev.target;
            if (!t || t.getAttribute('data-k') !== 'file' || !t.files || !t.files[0]) return;
            var f = t.files[0];
            if (['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].indexOf(f.type) < 0) { readForm(); msg = 'אפשר לצרף PDF או תמונה בלבד.'; return draw(); }
            if (f.size > MAX_FILE) { readForm(); msg = 'הקובץ גדול מ-5MB.'; return draw(); }
            readForm(); newFile = f; removeFile = false; msg = ''; draw();
        });
        ov.addEventListener('click', function (ev) {
            if (ev.target === ov) return;
            var b = ev.target && ev.target.closest ? ev.target.closest('button[data-a]') : null;
            if (!b || busy) return;
            var a = b.getAttribute('data-a'), n = byId(b.getAttribute('data-id'));
            if (a === 'close') return close();
            if (a === 'new') { ed = blank(); newFile = null; removeFile = false; msg = ''; return draw(); }
            if (a === 'cancel') { ed = null; newFile = null; removeFile = false; msg = ''; return draw(); }
            if (a === 'edit' && n) {
                ed = JSON.parse(JSON.stringify({ id: n.id, title: n.title, subtitle: n.subtitle, body: n.body, footer: n.footer,
                    rows: n.rows || [], fileName: n.fileName || '', hasFile: !!n.hasFile, active: n.active }));
                newFile = null; removeFile = false; msg = ''; draw();
                var t = ov.querySelector('[data-k="title"]'); if (t) t.focus();
                return;
            }
            if (a === 'addrow' && ed) { readForm(); ed.rows.push({ len: '', code: '', desc: '', color: '', bars: '', img: '' }); return draw(); }
            if (a === 'delrow' && ed) {
                readForm();
                var i = +b.getAttribute('data-i'), r = ed.rows[i]; if (!r) return;
                if (!window.confirm('להסיר את השורה מההודעה?\n\n' + [r.code, r.desc, r.color, r.len].filter(Boolean).join(' · '))) return;
                ed.rows.splice(i, 1); return draw();
            }
            if (a === 'pickfile' && ed) { var fi = ov.querySelector('[data-k="file"]'); if (fi) fi.click(); return; }
            if (a === 'rmfile' && ed) {
                readForm();
                var nm = newFile ? newFile.name : ed.fileName;
                if (!window.confirm('להסיר את הקובץ מההודעה?\n\n' + nm)) return;
                if (newFile) newFile = null; else removeFile = true;
                return draw();
            }
            if (a === 'save' && ed) return save();
            if (a === 'copy' && n) {
                copyText(linkOf(n.key, n.code)).then(function (ok) {
                    if (ok) toast('הקישור הועתק');
                    else window.prompt('העתק את הקישור:', linkOf(n.key, n.code));
                });
                return;
            }
            if (a === 'open' && n) { window.open(linkOf(n.key, n.code), '_blank', 'noopener'); return; }
            if (a === 'toggle' && n) {
                if (n.active && !window.confirm('לכבות את הקישור של ההודעה?\n\n"' + n.title + '"\n\nמי שיפתח אותו לא יראה כלום, עד שתפעיל אותו שוב.')) return;
                if (ed) readForm();
                busy = true;
                rpc('klil_admin_announcement_active', { p_token: adminToken(), p_id: n.id, p_active: !n.active }).then(function (r) {
                    busy = false;
                    if (!r || !r.ok) { msg = 'השינוי לא הצליח.'; return draw(); }
                    audit(n.active ? 'כיבוי קישור להודעה' : 'הפעלת קישור להודעה', n.title);
                    toast(n.active ? 'הקישור כובה' : 'הקישור פעיל');
                    fetchAll().then(draw);
                });
            }
        });
        document.addEventListener('keydown', onKey, true);
        document.body.appendChild(ov);
        ov.innerHTML = '<div class="kan-card"><p>טוען הודעות...</p></div>';
        fetchAll().then(draw);
    }

    window.KlilAnnounce = { openAdmin: openAdmin };
})();
