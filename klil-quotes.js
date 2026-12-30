// =========================================================================
// klil-quotes.js — הצעות מחיר (קליל גולן)
//  * לשונית "📝 הצעות מחיר" בממשק הניהול (מנהל בלבד).
//  * לכל הצעה מספר משלה (QT-####). נשמרת בשרת בטבלת quotes, דרך פונקציות שבודקות טוקן מנהל.
//  * "אשר והפוך להזמנה" יוצר הזמנה KG חדשה בשרת, מקשר בין שתיהן ונועל את ההצעה.
//  * המחיר בהצעה ננעל בהזמנה, גם אם מחירון הלקוח ישתנה אחר כך.
//  * בהמשך (כשתהיה חברת חשבוניות): תעודת משלוח וחשבונית ייווצרו מתוך ההזמנה.
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilQuotes && window.KlilQuotes.__init) return;

    var TOKEN_ADMIN = 'klil_auth_admin_token_v1';
    var VAT = 0.18;
    var WEIGHT_NOTE = 'המשקל בהצעה תיאורטי. החיוב לפי משקל בפועל בעת האספקה.';
    var STATUS = {
        'טיוטה': { cls: 'q-no', label: 'טיוטה (שמירה אוטומטית)' },
        'פתוחה': { cls: 'q-open', label: 'פתוחה' },
        'נשלחה': { cls: 'q-sent', label: 'נשלחה ללקוח' },
        'אושרה': { cls: 'q-ok', label: 'אושרה, הפכה להזמנה' },
        'נדחתה': { cls: 'q-no', label: 'נדחתה' },
        'בוטלה': { cls: 'q-no', label: 'בוטלה' },
        'סגורה': { cls: 'q-no', label: 'נדחתה, נסגרה' }
    };
    var st = { rows: [], loaded: false, loading: false, error: '', filter: 'active', q: '', edit: null, busy: false, f: { from: '', to: '', status: '', wMin: '', wMax: '', tMin: '', tMax: '' }, sort: { k: 'date', dir: -1 } };

    // ---------- עזרים ----------
    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
    function r2(v) { return Math.round(num(v) * 100) / 100; }
    function r3(v) { return Math.round(num(v) * 1000) / 1000; }
    function money(v) { return num(v).toLocaleString('he-IL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₪'; }
    function fmt(v, d) { return num(v).toLocaleString('he-IL', { maximumFractionDigits: d == null ? 2 : d }); }
    function dShort(v) { try { return new Date(v).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' }); } catch (e) { return ''; } }
    function toast(msg, type) { try { if (typeof showToast === 'function') showToast(msg, type || 'info'); else alert(msg); } catch (e) {} }
    // תוקף הצעה: שבועיים מיום ההכנה (יורם 14.12.2026)
    function isoDay(d) { var x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); }
    function plus14(from) { var d = from ? new Date(from) : new Date(); d.setDate(d.getDate() + 14); return isoDay(d); }
    function validUntil(r) { return (r && r.valid_until) ? String(r.valid_until).slice(0, 10) : (r && r.created_at ? plus14(r.created_at) : ''); }
    function isExpired(r) { var v = validUntil(r); return !!v && isoDay(new Date()) > v; }
    function isOpenValid(r) { return (r.status === 'פתוחה' || r.status === 'נשלחה') && !isExpired(r); }
    function updateNavBadge() {
        try {
            var el = document.getElementById('klilQuotesNavBadge');
            if (!el) { el = document.createElement('span'); el.id = 'klilQuotesNavBadge'; el.hidden = true; document.body.appendChild(el); }
            var n = st.rows.filter(isOpenValid).length;
            el.textContent = n > 0 ? String(n) : '';
        } catch (e) {}
    }
    function token() {
        try { var v = window.sessionStorage.getItem(TOKEN_ADMIN); if (v) return v; } catch (e) {}
        try { var w = window.localStorage.getItem(TOKEN_ADMIN); if (w) return w; } catch (e) {}
        return '';
    }
    async function rpc(name, args) {
        var c = window.supabaseClient;
        if (!c || typeof c.rpc !== 'function') return { ok: false, reason: 'no-client' };
        try {
            var r = await c.rpc(name, args);
            if (r.error) return { ok: false, reason: r.error.message || 'error' };
            return r.data || { ok: false, reason: 'empty' };
        } catch (e) { return { ok: false, reason: String(e && e.message || e) }; }
    }
    function reasonText(r) {
        var d = String((r && r.detail) || '');
        if (/expired/.test(d)) return 'פג התוקף של ההצעה. צריך לפתוח אותה מחדש לפני שהופכים אותה להזמנה';
        if (r && r.reason === 'history') return 'ההצעה בהיסטוריה, לצפייה בלבד';
        if (r && r.reason === 'sent_no_delete') return 'הצעה שנשלחה ללקוח לא נמחקת';
        if (r && r.reason === 'already_sent') return 'ההצעה כבר סומנה שנשלחה';
        if (r && r.reason === 'customer_only') return 'הצעה שנשלחה ללקוח נדחית רק על ידי הלקוח';
        var m = { auth: 'צריך להתחבר שוב כמנהל', locked: 'ההצעה כבר הפכה להזמנה ולא ניתן לשנות אותה', not_found: 'ההצעה לא נמצאה', bad_input: 'חסרים נתונים' };
        return m[r && r.reason] || ((r && (r.detail || r.reason)) || 'שגיאה');
    }

    // ---------- קטלוג ולקוחות ----------
    // פרופיל שסומן "לא פעיל" לא מוצע בבחירה להצעה חדשה, אבל שורות קיימות עדיין מוצאות אותו
    function getProfiles(withInactive) {
        var rows = document.querySelectorAll('.item-row');
        var out = [];
        for (var i = 0; i < rows.length; i++) {
            var d = rows[i].dataset || {};
            if (!d.id) continue;
            if (!withInactive && d.inactive === '1') continue;
            var img = rows[i].querySelector('img');
            out.push({ id: String(d.id), desc: d.desc || '', cat: d.cat || '', weight6: parseFloat(d.weight) || 0, img: img ? img.getAttribute('src') : '' });
        }
        return out;
    }
    function profileById(id) {
        var list = getProfiles(true);
        for (var i = 0; i < list.length; i++) if (list[i].id === String(id)) return list[i];
        return null;
    }
    function findProfile(text) {
        var t = String(text || '').trim();
        if (!t) return null;
        var idPart = t.split(' - ')[0].replace(/^#/, '').trim();
        var p = profileById(idPart);
        if (p) return p;
        var low = t.toLowerCase(), list = getProfiles();
        for (var i = 0; i < list.length; i++) if (list[i].cat.toLowerCase() === low) return list[i];
        return null;
    }
    function customers() {
        try { return (typeof customersList !== 'undefined' && Array.isArray(customersList)) ? customersList.filter(function (c) { return !c.deleted && !c.deletedAt; }) : []; } catch (e) { return []; }
    }
    function findCustomer(q) {
        var user = String(q && q.customer_username || '').trim().toLowerCase();
        var biz = String(q && q.business_name || '').trim().toLowerCase();
        var list = customers();
        for (var i = 0; i < list.length; i++) {
            var c = list[i];
            if ((user && String(c.username || '').trim().toLowerCase() === user) || (biz && String(c.businessName || '').trim().toLowerCase() === biz)) return c;
        }
        return null;
    }
    // רשימת צבעים סגורה (14.12.2026). צבע ישן שלא ברשימה נשאר ומסומן "לא ברשימה"
    function colorSelect(value, emptyLabel, onchange, dis) {
        var KC = window.KlilColors, list = KC ? KC.list() : [];
        var v = String(value || '').trim(), hit = KC && v ? KC.find(v) : null;
        var sel = hit ? hit.name : v;
        var o = '<option value=""' + (v ? '' : ' selected') + '>' + esc(emptyLabel) + '</option>';
        if (v && !hit) o += '<option value="' + esc(v) + '" selected>' + esc(v) + ' (לא ברשימה)</option>';
        // 23.12: צבע קיים שהוסתר מהבחירה (עץ יבוא) נשאר מוצג בשורה שכבר יש בה אותו
        if (hit && hit.pick === false) o += '<option value="' + esc(hit.name) + '" selected>' + esc((KC.labelOf ? KC.labelOf(hit) : hit.name)) + '</option>';
        o += list.map(function (c) {
            return '<option value="' + esc(c.name) + '"' + (c.name === sel ? ' selected' : '') + '>' + esc((KC.labelOf ? KC.labelOf(c) : c.name)) + '</option>';
        }).join('');
        return '<select style="max-width:190px" onchange="' + onchange + '"' + dis + '>' + o + '</select>';
    }
    function knownColors() {
        var dl = document.getElementById('klilColorList');
        var out = [];
        if (dl) Array.prototype.forEach.call(dl.options, function (o) { if (o.value) out.push(o.value); });
        if (!out.length) out = ['RAL 9016 לבן', 'RAL 9005 שחור', 'RAL 9006', 'RAL 7016', 'עץ', 'גולמי (מילפיניש)'];
        return out;
    }

    // אורכים לכל פרופיל (מהשרת; ברירת מחדל 6 מ׳)
    function lengthsOf(id) {
        var KC = window.KlilColors;
        var L = (KC && typeof KC.lengthsFor === 'function') ? KC.lengthsFor(id) : [6];
        L = (L || []).map(Number).filter(function (x) { return x > 0; });
        return L.length ? L : [6];
    }
    function lengthSelect(it, i, dis) {
        var L = lengthsOf(it.itemId).slice(), cur = num(it.length) || 6;
        var extra = L.indexOf(cur) === -1 ? '<option value="' + cur + '" selected>' + fmt(cur) + ' מ׳ (לא ברשימה)</option>' : '';
        return '<select onchange="KlilQuotes.line(' + i + ',\'length\',this.value)"' + dis + '>' + extra + L.map(function (l) {
            return '<option value="' + l + '"' + (cur === l ? ' selected' : '') + '>' + fmt(l) + ' מ׳</option>';
        }).join('') + '</select>';
    }

    // ---------- בחירה עם חיפוש: פרופיל וצבע ----------
    var combo = { el: null, kind: '', i: -1, items: [], idx: -1 };
    function comboBox() {
        var b = document.getElementById('klilQCombo');
        if (!b) {
            b = document.createElement('div'); b.id = 'klilQCombo';
            b.style.cssText = 'position:fixed;z-index:100000;background:#fff;border:1px solid #94a3b8;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.18);max-height:280px;overflow-y:auto;display:none;direction:rtl;font-size:0.9rem;min-width:240px';
            document.body.appendChild(b);
        }
        return b;
    }
    function comboList(kind, text) {
        var toks = String(text || '').toLowerCase().split(/\s+/).filter(Boolean);
        var hit = function (hay) { hay = hay.toLowerCase(); for (var k = 0; k < toks.length; k++) if (hay.indexOf(toks[k]) === -1) return false; return true; };
        if (kind === 'cust') {
            return customers().filter(function (c) { return hit((c.businessName || '') + ' ' + (c.username || '')); }).slice(0, 200).map(function (c) {
                // 26.12 (יורם): לקוח לא פעיל מופיע בחיפוש, מסומן, אבל אי אפשר לבחור אותו עד שיהפוך לפעיל
                return { value: c.businessName || '', html: '<b>' + esc(c.businessName || '') + '</b> <span style="color:#94a3b8">' + esc(c.username || '') + '</span>' + (c.active === false ? ' <span style="color:#991b1b;background:#fee2e2;border:1px solid #fca5a5;border-radius:6px;padding:0 6px;font-size:0.8rem">🔴 לא פעיל</span>' : '') };
            });
        }
        if (kind === 'prof') {
            var KD = window.KlilDivisions, its = (st.edit && st.edit.items) || [];
            return getProfiles().filter(function (p) { return hit(p.id + ' ' + p.cat + ' ' + p.desc) && (!KD || !KD.quoteLineCheck || KD.quoteLineCheck(its, combo.i, p.id).ok); }).slice(0, 200).map(function (p) {
                return { value: p.id, html: '<b>' + esc(p.cat) + '</b> ' + esc(p.desc) + ' <span style="color:#94a3b8">#' + esc(p.id) + '</span>' };
            });
        }
        var KC = window.KlilColors, list = KC ? KC.list() : [];
        // 30.12 (יורם): מספר ואז שם, פעם אחת, בלי שם הקבוצה בסוף. החיפוש עדיין מוצא גם "RAL 9010" ואת שם הקבוצה
        return list.filter(function (c) { return hit(c.name + ' ' + (KC.labelOf ? KC.labelOf(c) : c.name) + ' ' + (c.aliases || []).join(' ') + ' ' + c.group + ' ' + KC.groupLabel(c.group)); }).map(function (c) {
            return { value: c.name, html: '<span dir="rtl">' + esc((KC.labelOf ? KC.labelOf(c) : c.name)) + '</span>' };
        });
    }
    function comboShow(el, kind, i) {
        if (!el || el.disabled) return;
        combo.el = el; combo.kind = kind; combo.i = i; combo.idx = -1;
        var text = el.dataset.typed === '1' ? el.value : '';
        combo.items = comboList(kind, text);
        var b = comboBox(), r = el.getBoundingClientRect();
        var extra = (kind !== 'prof' && kind !== 'cust' && text.trim() && !(window.KlilColors && window.KlilColors.find(text.trim())))
            ? '<div data-new="1" style="padding:7px 10px;cursor:pointer;color:#0369a1;border-top:1px solid #e2e8f0">➕ צבע חדש: <b>' + esc(text.trim()) + '</b></div>' : '';
        b.innerHTML = (combo.items.length ? combo.items.map(function (x, k) {
            return '<div data-k="' + k + '" style="padding:7px 10px;cursor:pointer;border-bottom:1px solid #f1f5f9">' + x.html + '</div>';
        }).join('') : '<div style="padding:8px 10px;color:#94a3b8">לא נמצא' + (kind === 'prof' ? ' פרופיל' : '') + '</div>') + extra;
        b.style.top = Math.min(r.bottom + 2, window.innerHeight - 120) + 'px';
        b.style.right = Math.max(4, window.innerWidth - r.right) + 'px';
        b.style.width = Math.max(r.width, kind === 'prof' ? 340 : 240) + 'px';
        b.style.display = 'block';
        Array.prototype.forEach.call(b.children, function (d) {
            d.onmousedown = function (ev) {
                ev.preventDefault();
                if (d.dataset.new) comboPick(null, el.value.trim());
                else if (d.dataset.k) comboPick(combo.items[Number(d.dataset.k)].value);
            };
        });
    }
    function comboHide() { var b = document.getElementById('klilQCombo'); if (b) b.style.display = 'none'; }
    function comboPick(value, newColor) {
        var kind = combo.kind, i = combo.i;
        comboHide(); combo.el = null;
        if (newColor) return addNewColor(newColor, kind, i);
        if (kind === 'cust') changeCustomer(value);
        else if (kind === 'prof') setLine(i, 'profile', value);
        else if (kind === 'color') setLine(i, 'color', value);
        else if (kind === 'dcolor') setField('default_color', value);
    }
    function comboInput(el, kind, i) { el.dataset.typed = '1'; comboShow(el, kind, i); }
    function comboKey(ev, el, kind, i) {
        var b = comboBox();
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
            if (b.style.display !== 'block') comboShow(el, kind, i);
            var n = combo.items.length; if (!n) return;
            combo.idx = (combo.idx + (ev.key === 'ArrowDown' ? 1 : n - 1)) % n;
            Array.prototype.forEach.call(b.querySelectorAll('[data-k]'), function (d) { d.style.background = Number(d.dataset.k) === combo.idx ? '#e0f2fe' : ''; });
            var cur = b.querySelector('[data-k="' + combo.idx + '"]'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
            ev.preventDefault();
        } else if (ev.key === 'Enter') {
            ev.preventDefault();
            combo.el = el; combo.kind = kind; combo.i = i;
            if (combo.idx >= 0 && combo.items[combo.idx]) return comboPick(combo.items[combo.idx].value);
            var t = el.value.trim();
            if (kind === 'prof') { if (combo.items.length === 1) comboPick(combo.items[0].value); else if (findProfile(t)) comboPick(findProfile(t).id); return; }
            if (kind === 'cust') { if (combo.items.length === 1) comboPick(combo.items[0].value); return; }
            commitColorText(t, kind, i);
        } else if (ev.key === 'Escape') { comboHide(); render(); }
    }
    function comboBlur(el, kind, i) {
        setTimeout(function () {
            if (combo.el && combo.el !== el) return;
            comboHide();
            if (el.dataset.typed !== '1') return;
            var t = el.value.trim();
            if (kind === 'cust') {
                var cl = comboList('cust', t), exact = cl.filter(function (x) { return x.value === t; });
                if (exact.length) return changeCustomer(exact[0].value);
                if (t && cl.length === 1) return changeCustomer(cl[0].value);
                return render();
            }
            if (kind === 'prof') {
                var items = comboList('prof', t);
                if (t && items.length === 1) return setLine(i, 'profile', items[0].value);
                return render();
            }
            commitColorText(t, kind, i);
        }, 160);
    }
    function commitColorText(t, kind, i) {
        comboHide();
        var KC = window.KlilColors;
        if (!t) { if (kind === 'color') setLine(i, 'color', ''); else render(); return; }
        var hit = KC ? KC.find(t) : null;
        if (hit) { if (kind === 'color') setLine(i, 'color', hit.name); else setField('default_color', hit.name); return; }
        addNewColor(t, kind, i);
    }
    // החלפת לקוח בהצעה פתוחה: עם שאלה, והמחירים מחושבים מחדש לפי המחירון של הלקוח החדש
    function changeCustomer(name) {
        if (!st.edit || locked()) return;
        var cur = st.edit.business_name || '';
        if (!name || name === cur) { render(); return; }
        if (cur && st.edit.status === 'נשלחה') { toast('ההצעה כבר נשלחה ל' + cur + '. ללקוח אחר: פתח הצעה חדשה.', 'warning'); render(); return; }
        var hasLines = (st.edit.items || []).some(function (it) { return it.itemId; });
        if (cur && hasLines && !window.confirm('להחליף את הלקוח בהצעה מ"' + cur + '" ל"' + name + '"?\n\nהמחירים יחושבו מחדש לפי המחירון של הלקוח החדש. מחיר שהוזן ידנית נשאר.')) { render(); return; }
        (st.edit.items || []).forEach(function (it) { if (!(num(it.customUnitPrice) > 0)) it.unitPrice = 0; });
        if (cur) st.edit.delivery_location = '';
        setField('business_name', name);
    }

    // צבע חדש: נכנס לרשימה עם קוד מחיר שבוחרים פעם אחת
    async function addNewColor(name, kind, i) {
        // קודי הזמנת יבוא (V40, V15, V20) נבחרים בשורה, לא כקבוצת מחיר של צבע
        var imp = window.KLIL_IMPORT_CODES || [];
        var meta = (window.KLIL_PRICE_ITEMS_META || []).filter(function (m) { return m && m.key && m.key !== 'PASS_IMPORT' && imp.indexOf(m.key) === -1; });
        var codes = meta.map(function (m) { return m.code; }).join(', ');
        var ans = window.prompt('צבע חדש: "' + name + '"\nבאיזה קוד מחירון לתמחר אותו?\n(' + codes + ')', 'A40');
        if (ans === null) { render(); return; }
        var a = String(ans).trim().toUpperCase().replace(/\s+/g, '');
        var m = meta.find(function (x) { return x.key.toUpperCase() === a || String(x.code).toUpperCase().replace(/\s+/g, '') === a; });
        if (!m) { toast('הקוד ' + ans + ' לא נמצא במחירונים', 'warning'); render(); return; }
        var KC = window.KlilColors;
        var r = KC && KC.addColor ? await KC.addColor(name, m.key) : { ok: false };
        if (!r || !r.ok) toast('הצבע לא נשמר ברשימה (' + reasonText(r || {}) + ')', 'warning');
        else toast('הצבע "' + name + '" נוסף לרשימה עם קוד ' + m.code, 'success');
        if (r && r.ok) { if (kind === 'color') setLine(i, 'color', name); else setField('default_color', name); }
        else render();
    }
    // 30.12 (יורם: "אין סימטריה בדף"): בלי טקסט מתחת לתיבה. הקבוצה או "לא ברשימה" עוברים לכותרת או לעמודה משלהם
    function colorSub(value) {
        var KC = window.KlilColors, v = String(value || '').trim(), hit = KC && v ? KC.find(v) : null;
        return { hit: hit, text: hit ? KC.groupLabel(hit.group) : (v ? 'לא ברשימה' : '') };
    }
    function colorInput(value, placeholder, kind, i, dis, noSub) {
        var KC = window.KlilColors, v = String(value || '').trim(), hit = KC && v ? KC.find(v) : null;
        var label = hit ? (KC.labelOf ? KC.labelOf(hit) : hit.name) : v;
        var sub = noSub ? '' : (hit ? KC.groupLabel(hit.group) : (v ? 'לא ברשימה' : ''));
        return '<input class="klil-listfield" data-kq="' + kind + '" value="' + esc(label) + '" placeholder="' + esc(placeholder) + '" autocomplete="off" style="max-width:190px"' +
            ' onfocus="KlilQuotes.cShow(this,\'' + kind + '\',' + i + ')" oninput="KlilQuotes.cInput(this,\'' + kind + '\',' + i + ')"' +
            ' onkeydown="KlilQuotes.cKey(event,this,\'' + kind + '\',' + i + ')" onblur="KlilQuotes.cBlur(this,\'' + kind + '\',' + i + ')"' + dis + '>' +
            (sub ? '<div style="font-size:0.72rem;color:' + (hit ? '#64748b' : '#b45309') + '">' + esc(sub) + '</div>' : '');
    }

    // ---------- תמחור שורה (אותו מנוע של ההזמנות) ----------
    function linePrice(it, cust, defColor, keepCode) {
        var manual = num(it.customUnitPrice);
        var probe = { itemId: it.itemId, cat: it.cat, desc: it.desc, color: it.color, length: it.length, qty: it.qty, weight: it.weight };
        if (keepCode) { probe.priceCode = it.priceCode; probe.unitType = it.unitType; probe.unitPrice = it.unitPrice; }
        else if (it.codeManual && it.priceCode) { probe.priceCode = it.priceCode; probe.codeManual = true; }
        else if (it.importCode) probe.importCode = it.importCode; // הזמנת יבוא (30.12)
        if (manual > 0) probe.customUnitPrice = manual;
        try {
            if (typeof window.calculateOrderItemPricing === 'function') return window.calculateOrderItemPricing(probe, cust, defColor || 'לבן');
        } catch (e) {}
        var p = manual || num(it.unitPrice) || num(it.price);
        return { unitPrice: p, unitType: 'kg', unitLabel: '₪/ק״ג', lineSubtotal: r2(p * num(it.weight)), codeKey: '', displayCode: '' };
    }
    function recalc(q) {
        var cust = findCustomer(q), units = 0, kg = 0, sub = 0;
        // הצעה שנשלחה ללקוח שומרת את המחירים שלה; שינוי במחירון חל רק על הצעות חדשות
        var keep = !!(q.order_number || q.status === 'אושרה' || q.status === 'נשלחה');
        (q.items || []).forEach(function (it) {
            var p = profileById(it.itemId);
            var w6 = p ? p.weight6 : (num(it.qty) && num(it.length) ? num(it.weight) / (num(it.qty) * num(it.length) / 6) : 0);
            it.weight = r3(w6 * num(it.qty) * (num(it.length) || 6) / 6);
            var pr = linePrice(it, cust, q.default_color, keep);
            it.unitPrice = pr.unitPrice; it.unitType = pr.unitType; it.priceCode = pr.codeKey || it.priceCode || '';
            it._line = pr.lineSubtotal; it._unitLabel = pr.unitLabel; it._code = pr.displayCode || '';
            units += num(it.qty); kg += it.weight; sub += pr.lineSubtotal;
        });
        q.total_units = units; q.total_weight = r3(kg);
        q.subtotal_before_vat = r2(sub); q.vat_amount = r2(sub * VAT); q.total_with_vat = r2(q.subtotal_before_vat + q.vat_amount);
        q._custFound = !!cust;
        return q;
    }
    function cleanForSave(q) {
        return {
            quote_number: q.quote_number || '',
            customer_username: q.customer_username || '', business_name: q.business_name || '',
            delivery_location: q.delivery_location || '', default_color: q.default_color || '',
            notes: q.notes || '', valid_until: q.valid_until || '',
            items: (q.items || []).filter(function (it) { return it.itemId && num(it.qty) > 0; }).map(function (it) {
                var o = { itemId: String(it.itemId), cat: it.cat || '', desc: it.desc || '', color: it.color || '', length: num(it.length) || 6,
                    qty: num(it.qty), weight: r3(it.weight), priceCode: it.priceCode || '', unitType: it.unitType || 'kg',
                    unitPrice: r2(it.unitPrice), note: it.note || '', lineTotal: r2(it._line), unitLabel: it._unitLabel || '' };
                if (it.codeManual) o.codeManual = true;
                if (it.importCode) o.importCode = it.importCode;
                if (num(it.customUnitPrice) > 0) o.customUnitPrice = r2(it.customUnitPrice);
                return o;
            }),
            total_units: q.total_units, total_weight: q.total_weight,
            subtotal_before_vat: q.subtotal_before_vat, vat_amount: q.vat_amount, total_with_vat: q.total_with_vat
        };
    }
    function fromRow(row) {
        var q = JSON.parse(JSON.stringify(row || {}));
        q.items = (q.items || []).map(function (it) {
            if (!(num(it.unitPrice) > 0) && num(it.price) > 0) { it.unitPrice = num(it.price); it.customUnitPrice = num(it.price); }
            delete it.price;
            return it;
        });
        // הזמנת יבוא: בחירה אחת להצעה, נשמרת בכל שורה
        var ic = q.items.map(function (it) { return it.importCode || ''; });
        q.import_code = (ic.length && ic.every(function (c) { return c && c === ic[0]; })) ? ic[0] : '';
        return q;
    }

    // ---------- טעינה ושמירה ----------
    async function refresh() {
        if (st.loading) return;
        st.loading = true; st.error = ''; render();
        var r = await rpc('klil_quotes_list', { p_token: token() });
        st.loading = false;
        if (r.ok) { st.rows = r.rows || []; st.loaded = true; updateNavBadge(); } else st.error = reasonText(r);
        render();
    }
    async function save(silent) {
        if (!st.edit || st.busy) return null;
        var q = recalc(st.edit);
        if (!q.business_name) { toast('בחר לקוח להצעה', 'warning'); return null; }
        var body = cleanForSave(q);
        if (!body.items.length) { toast('הוסף לפחות שורה אחת עם כמות', 'warning'); return null; }
        st.busy = true; render();
        var r = await rpc('klil_quotes_save', { p_token: token(), p: body });
        st.busy = false;
        if (!r.ok) { toast('ההצעה לא נשמרה: ' + reasonText(r), 'error'); render(); return null; }
        if (q._agent && !silent) { try { window.KlilAgent && window.KlilAgent._log('saved_quote', 'נשמרה הצעה ' + r.row.quote_number + ' · ' + (r.row.business_name || '') + ' · ' + (r.row.items || []).length + ' שורות', null); } catch (e) {} }
        st.edit = fromRow(r.row); st.dirty = false; dropLocalDraft();
        if (q._agent && silent) st.edit._agent = true;
        upsertRow(r.row); updateNavBadge();
        if (!silent) toast('הצעה ' + r.row.quote_number + ' נשמרה', 'success');
        render();
        return r.row;
    }
    // ---------- שמירה אוטומטית (יורם 14.12.2026) ----------
    var DRAFT_KEY = 'klil_quote_draft_v1', autoT = null;
    function canAutoSave() {
        var q = st.edit;
        // 23.12 (יורם): טיוטה שהסוכן פתח לא נשמרת לבד. נשמרת רק כשהמנהל לוחץ "שמור הצעה"
        if (q && q._agent) return false;
        return !!(q && !locked() && q.business_name && (q.items || []).some(function (it) { return it.itemId && num(it.qty) > 0; }));
    }
    function keepLocalDraft() {
        try { if (st.edit && !st.edit.quote_number) localStorage.setItem(DRAFT_KEY, JSON.stringify(st.edit)); } catch (e) {}
    }
    function dropLocalDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch (e) {} }
    function klilCanon(v) { // 26.12: השוואה לפי ערך: "0.1", 0.1 ו-"0.10" זהים, ריק = לא קיים
        if (v === null || v === undefined || v === '') return null;
        if (typeof v === 'string') { var t = v.trim(); if (t === '') return null; if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t); return t; }
        if (Array.isArray(v)) return v.map(klilCanon);
        if (typeof v === 'object') { var o = {}; Object.keys(v).sort().forEach(function (k) { if (k.charAt(0) === '_') return; var c = klilCanon(v[k]); if (c !== null) o[k] = c; }); return o; }
        return v;
    }
    // 26.12: הכפתור כחול רק כשההצעה שונה ממה שנשמר (שינוי והחזרה לערך הקודם = אין שינוי)
    // 30.12: שם נפרד. לפונקציה quoteSig(q) למטה יש אותו שם, והיא גברה על זו, אז הצעה שמורה נפלה כאן
    function quoteEditSig() { try { return JSON.stringify(klilCanon(cleanForSave(recalc(st.edit)))); } catch (e) { return ''; } }
    function quoteHasChange(q) {
        if (!q || !q.quote_number || q.status === 'טיוטה') return true;
        if (st._baseFor !== st.edit) { st._baseFor = st.edit; st._base = quoteEditSig(); return false; }
        return quoteEditSig() !== st._base;
    }
    function paintQSave() {
        var sb = document.getElementById('klilQSaveBtn'); if (!sb || st.busy) return;
        var on = quoteHasChange(st.edit);
        sb.disabled = !on; sb.classList.toggle('klil-sr-on', on); sb.classList.toggle('klil-sr-off', !on);
        sb.title = on ? 'יש שינוי שלא נשמר' : 'אין שינוי לשמור';
    }
    function markDirty() {
        st.dirty = true; keepLocalDraft();
        paintQSave();
        clearTimeout(autoT);
        autoT = setTimeout(autoSave, 1500);
    }
    async function autoSave() {
        clearTimeout(autoT);
        if (!st.dirty || st.busy || !canAutoSave()) return false;
        var q = recalc(st.edit), body = cleanForSave(q);
        if (!body.items.length) return false;
        if (!q.quote_number || q.status === 'טיוטה') body.draft = true; // טיוטה לא נספרת עד שמירה ידנית
        var ed = st.edit;
        st.autoBusy = true;
        var r = await rpc('klil_quotes_save', { p_token: token(), p: body });
        st.autoBusy = false;
        if (!r || !r.ok) return false;
        upsertRow(r.row); updateNavBadge(); dropLocalDraft();
        if (st.edit === ed) {
            ed.quote_number = r.row.quote_number; ed.status = r.row.status; ed.created_at = r.row.created_at;
            var again = cleanForSave(recalc(ed)); if (body.draft) again.draft = true;
            if (JSON.stringify(again) === JSON.stringify(body)) { st.dirty = false; st._baseFor = null; } else markDirty();
            var a = document.activeElement, typing = a && a.closest && a.closest('#mgrTabQuotes') && /INPUT|TEXTAREA|SELECT/.test(a.tagName);
            if (!typing) render(); else { var t = document.getElementById('klilQAutoMark'); if (t) t.textContent = '✓ נשמר אוטומטית ' + r.row.quote_number; }
        }
        return true;
    }
    function upsertRow(row) {
        var i = st.rows.findIndex(function (x) { return x.quote_number === row.quote_number; });
        if (row.deleted_at) { if (i >= 0) st.rows.splice(i, 1); return; }
        if (i >= 0) st.rows[i] = row; else st.rows.unshift(row);
    }
    async function setStatus(status) {
        if (!st.edit || !st.edit.quote_number) return;
        if (status === 'מחק' && !confirm('למחוק את הצעה ' + st.edit.quote_number + '?')) return;
        st.busy = true; render();
        var r = await rpc('klil_quotes_set_status', { p_token: token(), p_quote: st.edit.quote_number, p_status: status });
        st.busy = false;
        if (!r.ok) { toast(reasonText(r), 'error'); render(); return; }
        upsertRow(r.row);
        st.edit = status === 'מחק' ? null : fromRow(r.row);
        render();
    }
    async function closeRejected() {
        if (!st.edit || !st.edit.quote_number || st.edit.status !== 'נדחתה') return;
        var rr = rejectReason(st.edit);
        var reason = window.prompt('סגירת הצעה ' + st.edit.quote_number + ' שנדחתה.' + (rr ? '\nסיבת הלקוח: ' + rr : '') + '\nמה הסיבה? (חובה)', rr);
        if (reason === null) return;
        reason = String(reason).trim();
        if (!reason) { toast('צריך לכתוב סיבה כדי לסגור', 'warning'); return; }
        st.busy = true; render();
        var r = await rpc('klil_quote_close', { p_token: token(), p_quote: st.edit.quote_number, p_reason: reason });
        st.busy = false;
        if (!r.ok) { toast(r.reason === 'not_rejected' ? 'אפשר לסגור רק הצעה שנדחתה' : reasonText(r), 'error'); render(); return; }
        upsertRow(r.row); st.edit = fromRow(r.row);
        toast('הצעה ' + r.row.quote_number + ' נסגרה', 'success');
        render();
    }

    // ---------- תגובות לקוחות מהצ'אט ----------
    var KIND = { approve: '✅ אישר', reject: '❌ דחה', fix: '✏️ ביקש תיקון' };
    function respBox() {
        // יורם 15.12.2026: הצעה שהוכרעה (אושרה/נדחתה/בוטלה) עברה להיסטוריה: התגובות שלה לא מוצגות כאן ולא צריך לסמן אותן נקרא
        var done = {};
        (st.rows || []).forEach(function (r) { if (inHistory(r)) done[r.quote_number] = 1; });
        var list = (st.resp || []).filter(function (x) { return !x.seen_at && !done[x.quote_number]; });
        if (!list.length) return '';
        var h = '<div class="card" style="border:2px solid #f59e0b;background:#fffbeb"><b style="color:#92400e">📨 תגובות לקוחות להצעות (' + list.length + ')</b>' +
            '<button class="q-btn" style="margin-inline-start:8px" onclick="KlilQuotes.respSeen()">סמן הכול כנקרא</button>';
        list.slice(0, 20).forEach(function (x) {
            h += '<div style="margin-top:6px;padding-top:6px;border-top:1px solid #fde68a">' +
                '<b>' + esc(x.quote_number) + '</b> · ' + esc(x.business_name || '') + ' · ' + (KIND[x.kind] || esc(x.kind)) +
                (x.order_number ? ' · הזמנה <b>' + esc(x.order_number) + '</b>' : '') +
                (x.text ? '<div style="color:#475569">' + esc(x.text) + '</div>' : '') +
                ' <button class="q-btn" onclick="KlilQuotes.open(\'' + esc(x.quote_number) + '\')">פתח</button>' +
                ' <button class="q-btn" onclick="KlilQuotes.respSeen(' + Number(x.id) + ')">נקרא</button></div>';
        });
        return h + '</div>';
    }
    var respToastMax = -1;
    async function loadResp() {
        if (!token()) return;
        var r = await rpc('klil_quote_responses_list', { p_token: token() });
        if (!r || !r.ok) return;
        st.resp = r.rows || [];
        var unseen = st.resp.filter(function (x) { return !x.seen_at; });
        var maxId = unseen.reduce(function (m, x) { return Math.max(m, Number(x.id) || 0); }, 0);
        if (respToastMax >= 0 && maxId > respToastMax) {
            var x = unseen[0];
            toast('📨 ' + (x.business_name || '') + ' ' + (KIND[x.kind] || '') + ' את הצעה ' + x.quote_number, 'info');
            // לקוח אישר/דחה: הרשימה נטענת מחדש מיד, כדי שההצעה תעבור להיסטוריה בלי לחכות (יורם 15.12.2026)
            respToastMax = Math.max(respToastMax, maxId, 0);
            setTimeout(function () { bgRefresh(true); }, 0);
        }
        respToastMax = Math.max(respToastMax, maxId, 0);
        updateNavBadge();
    }
    async function respSeen(id) {
        var r = await rpc('klil_quote_responses_seen', { p_token: token(), p_id: id || null });
        if (!r.ok) { toast(reasonText(r), 'error'); return; }
        (st.resp || []).forEach(function (x) { if (!id || Number(x.id) === Number(id)) x.seen_at = new Date().toISOString(); });
        updateNavBadge(); if (!st.edit) render();
    }

    async function convert() {
        if (!st.edit) return;
        var q = recalc(st.edit);
        var msg = 'להפוך את ההצעה להזמנה?\n\n' + (q.business_name || '') + '\n' + fmt(q.total_weight, 1) + ' ק״ג, ' + money(q.total_with_vat) +
            ' כולל מע״מ\n\nתיפתח הזמנה חדשה בסטטוס "לא טופל", וההצעה תינעל לשינויים.';
        if (!confirm(msg)) return;
        var saved = await save(true); // שומרים קודם כל שינוי אחרון
        if (!saved) return;
        st.busy = true; render();
        var r = await rpc('klil_quotes_convert', { p_token: token(), p_quote: saved.quote_number });
        st.busy = false;
        if (!r.ok) { toast('לא הפכה להזמנה: ' + reasonText(r), 'error'); render(); return; }
        toast('נפתחה הזמנה ' + r.order_number + ' מהצעה ' + saved.quote_number, 'success');
        await refresh();
        var row = st.rows.find(function (x) { return x.quote_number === saved.quote_number; });
        st.edit = row ? fromRow(row) : null;
        render();
        try { if (window.KlilAuth && typeof window.KlilAuth.refresh === 'function') window.KlilAuth.refresh(); } catch (e) {}
    }

    // ---------- עריכה ----------
    // 30.12 (יורם): "הצעה חדשה" נפתחת תמיד ריקה. הצעה שלא נשמרה ויש בה שורות לא נמחקת בשקט:
    // היא עוברת לצד, ומעל ההצעה החדשה יש שורה עם "המשך אותה" או "מחק אותה". הצעה שיש בה רק לקוח, בלי שורות, לא שווה שאלה.
    var PREV_KEY = 'klil_quote_draft_prev_v1';
    function prevDraft() { try { var d = JSON.parse(localStorage.getItem(PREV_KEY) || 'null'); return d && !d.quote_number && (d.items || []).some(function (it) { return it.itemId; }) ? d : null; } catch (e) { return null; } }
    function newQuote() {
        st.dirty = false;
        var d = null;
        try { d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) {}
        if (d && !d.quote_number && (d.items || []).some(function (it) { return it.itemId; })) { try { localStorage.setItem(PREV_KEY, JSON.stringify(d)); } catch (e) {} }
        dropLocalDraft();
        st.edit = { quote_number: '', status: 'פתוחה', customer_username: '', business_name: '', delivery_location: '', default_color: '', notes: '', valid_until: plus14(), items: [] };
        addLine(); render();
    }
    function prevUse() {
        var d = prevDraft(); if (!d) { render(); return; }
        var cur = st.edit;
        // מה שכבר התחלת בהצעה החדשה לא הולך לאיבוד: היא עוברת לצד במקום הישנה
        try { if (cur && !cur.quote_number && (cur.items || []).some(function (it) { return it.itemId; })) localStorage.setItem(PREV_KEY, JSON.stringify(cur)); else localStorage.removeItem(PREV_KEY); } catch (e) {}
        st.edit = d; st.dirty = true; keepLocalDraft(); render();
    }
    function prevDrop() {
        var d = prevDraft(); if (!d) { render(); return; }
        var n = (d.items || []).filter(function (it) { return it.itemId; }).length;
        if (!window.confirm('למחוק את ההצעה שלא נשמרה' + (d.business_name ? ' ל' + d.business_name : '') + ', ' + n + ' שורות?\nאי אפשר להחזיר אותה.')) return;
        try { localStorage.removeItem(PREV_KEY); } catch (e) {}
        render();
    }
    function open(qn) {
        var row = st.rows.find(function (x) { return x.quote_number === qn; });
        if (row) { st.dirty = false; st.edit = fromRow(row); if (!st.edit.valid_until) st.edit.valid_until = validUntil(row); render(); }
    }
    function locked() { return inHistory(st.edit); }
    function addLine() {
        if (!st.edit || locked()) return;
        st.edit.items.push({ itemId: '', cat: '', desc: '', color: st.edit.default_color || '', length: 6, qty: '', weight: 0, note: '', importCode: st.edit.import_code || '' });
        setTimeout(function () { var ins = document.querySelectorAll('#mgrTabQuotes input[data-kq="prof"]'); if (ins.length) ins[ins.length - 1].focus(); }, 30);
        render();
    }
    function delLine(i) { if (!locked()) { st.edit.items.splice(i, 1); markDirty(); render(); } }
    function setField(k, v) {
        if (!st.edit || locked()) return;
        markDirty();
        var prevDefault = st.edit.default_color || '';
        var prevBiz = st.edit.business_name || '';
        st.edit[k] = v;
        if (k === 'import_code') st.edit.items.forEach(function (it) { it.importCode = v || ''; });
        if (k === 'business_name') {
            var c = customers().find(function (x) { return String(x.businessName || '') === v; });
            if (c && c.active === false) {
                st.edit[k] = prevBiz;
                toast('הלקוח "' + (c.businessName || '') + '" לא פעיל. הפוך אותו לפעיל ב"לקוחות" ואז בחר אותו.', 'error');
                render();
                return;
            }
            if (c) { st.edit.customer_username = c.username || ''; if (!st.edit.delivery_location) st.edit.delivery_location = c.deliveryLocation || ''; }
            else st.edit.customer_username = '';
        }
        // שורות שהולכות לפי צבע ברירת המחדל משתנות איתו; שורה שקיבלה צבע משלה נשארת
        if (k === 'default_color') st.edit.items.forEach(function (it) { if (!it.color || it.color === prevDefault) it.color = v; });
        render();
    }
    function setLine(i, k, v) {
        if (!st.edit || locked()) return;
        markDirty();
        var it = st.edit.items[i];
        if (!it) return;
        if (k === 'profile') {
            var p = findProfile(v);
            if (!p) { toast('הפרופיל לא נמצא בקטלוג', 'warning'); render(); return; }
            var prow = document.querySelector('.item-row[data-id="' + String(p.id).replace(/"/g, '') + '"]');
            if (prow && prow.dataset.inactive === '1' && String(it.itemId) !== String(p.id)) { toast('⏸️ פרופיל ' + p.id + ' סומן כלא פעיל. בחר את הפרופיל שנפתח במקומו.', 'warning'); render(); return; }
            var KD = window.KlilDivisions, dv = (KD && KD.quoteLineCheck) ? KD.quoteLineCheck(st.edit.items, i, p.id) : null;
            if (dv && !dv.ok) { toast(dv.msg, 'warning'); render(); return; } // תחום אחד בכל הצעה (יורם 17.12)
            it.itemId = p.id; it.cat = p.cat; it.desc = p.desc;
            if (dv) { it.division = dv.division; it.series = dv.series || ''; }
            var L = lengthsOf(p.id);
            if (L.indexOf(num(it.length)) === -1) it.length = L.indexOf(6) !== -1 ? 6 : L[0];
        } else if (k === 'code') {
            it.codeManual = !!v; it.priceCode = v || '';
        } else if (k === 'customUnitPrice') {
            it.customUnitPrice = num(v) > 0 ? num(v) : '';
        } else it[k] = (k === 'qty' || k === 'length') ? num(v) : v;
        render();
    }

    // ---------- הדפסה / תמונה ללקוח ----------
    function printQuote() {
        if (!st.edit) return;
        var html = quoteHtml(recalc(st.edit));
        var w = window.open('', '_blank');
        if (!w) { toast('הדפדפן חסם חלון חדש. אפשר חלונות קופצים לאתר', 'warning'); return; }
        w.document.open(); w.document.write(html); w.document.close();
    }
    function quoteHtml(q) {
        var logo = new URL('klil-logo-full.png', document.baseURI).href; // לוגו מלא עם "גולן", כמו בחלון הראשי (יורם 16.12)
        var rows = (q.items || []).filter(function (it) { return it.itemId; }).map(function (it) {
            var p = profileById(it.itemId) || {};
            return '<tr><td class="im">' + (p.img ? '<img src="' + esc(p.img) + '">' : '') + '</td>' +
                '<td><b>' + esc((it.cat + ' ' + it.desc).trim()) + '</b><div class="clr">צבע ' + esc(it.color || q.default_color || '') + '</div>' +
                '<div class="sm">אורך ' + fmt(it.length || 6) + ' מ׳' + (it.note ? ' · ' + esc(it.note) : '') + '</div></td>' +
                '<td>' + fmt(it.qty, 0) + ' מוטות<div class="wt">' + fmt(it.weight, 2) + ' ק״ג</div></td>' +
                '<td>' + fmt(it.unitPrice, 2) + '<div class="sm">' + esc(it._unitLabel || '₪/ק״ג') + '</div></td>' +
                '<td><b>' + money(it._line) + '</b></td></tr>';
        }).join('');
        var html = '<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="UTF-8"><title>הצעת מחיר ' + esc(q.quote_number || 'טיוטה') + '</title><style>' +
            'body{font-family:Segoe UI,Tahoma,Arial,sans-serif;color:#111b21;margin:0;padding:24px;max-width:820px;margin:auto}' +
            '.hd{background:#002349;color:#fff;padding:18px 24px;display:flex;justify-content:space-between;align-items:center;border-bottom:6px solid #f5a243}' +
            '.hd h1{margin:0;font-size:30px}.hd .brand{display:flex;flex-wrap:nowrap;align-items:flex-end;gap:0;direction:rtl;background:#fff;border-radius:6px;padding:3px 6px}.hd img{height:48px;width:auto;display:block;flex-shrink:0;margin:0}.hd .gw{color:#EC8F56;font-family:\'Arial Black\',Heebo,Rubik,\'Segoe UI\',Tahoma,sans-serif;font-weight:900;letter-spacing:-0.5px;line-height:0.78;position:relative;z-index:10;white-space:nowrap;display:inline-block;font-size:14.36px;letter-spacing:-0.21px;margin:0 0 4.59px -10.43px;padding:1.67px 2.5px}' +
            'h2{color:#002349;margin:22px 0 4px;font-size:30px}.meta{color:#667781;font-size:14px}' +
            'table{width:100%;border-collapse:collapse;margin-top:16px}th{background:#f0f2f5;color:#667781;text-align:right;padding:8px}' +
            'td{padding:10px 8px;border-bottom:1px solid #e9edef;vertical-align:middle}.im img{width:110px;max-height:70px;object-fit:contain}' +
            '.clr{font-weight:bold;margin-top:3px}.wt{font-weight:bold;color:#002349;font-size:14px;margin-top:3px}.sm{color:#667781;font-size:13px}.tot td{border:none;padding:4px 8px}' +
            '.grand td{font-size:22px;color:#002349;font-weight:bold;border-top:3px solid #f5a243}.note{color:#667781;font-size:13px;margin-top:18px}' +
            '@media print{.noprint{display:none}body{padding:0}}</style></head><body>' +
            '<div class="hd"><h1>קליל גולן</h1><div class="brand"><span class="gw">גולן</span><img src="' + esc(logo) + '" onerror="this.remove()"></div></div>' +
            '<h2>הצעת מחיר' + (q.quote_number ? ' ' + esc(q.quote_number) : '') + '</h2>' + '<div style="font-weight:bold;color:#334155">' + esc((window.KlilDivisions ? window.KlilDivisions.docLabel(q.items) : '')) + '</div>' +
            '<div class="meta">תאריך: ' + dShort(q.created_at || Date.now()) + (q.valid_until ? ' · בתוקף עד ' + dShort(q.valid_until) : '') + '</div>' +
            '<div style="margin-top:10px;font-size:18px">לכבוד: <b>' + esc(q.business_name) + '</b></div>' +
            (q.delivery_location ? '<div class="meta">כתובת אספקה: ' + esc(q.delivery_location) + '</div>' : '') +
            '<table><thead><tr><th></th><th>פריט</th><th>כמות</th><th>מחיר</th><th>סה״כ</th></tr></thead><tbody>' + rows + '</tbody></table>' +
            '<table class="tot"><tr><td>משקל כולל</td><td style="text-align:left"><b>' + fmt(q.total_weight, 2) + ' ק״ג</b></td></tr>' +
            '<tr><td>סה״כ לפני מע״מ</td><td style="text-align:left">' + money(q.subtotal_before_vat) + '</td></tr>' +
            '<tr><td>מע״מ 18%</td><td style="text-align:left">' + money(q.vat_amount) + '</td></tr>' +
            '<tr class="grand"><td>סה״כ לתשלום</td><td style="text-align:left">' + money(q.total_with_vat) + '</td></tr></table>' +
            (q.notes ? '<div class="note">' + esc(q.notes) + '</div>' : '') +
            '<div class="note">' + WEIGHT_NOTE + '</div>' +
            '<div class="noprint" style="margin-top:20px"><button onclick="window.print()" style="padding:10px 18px;font-size:16px">🖨️ הדפס / שמור PDF</button></div>' +
            '</body></html>';
        return html;
    }

    // ---------- תצוגה ----------
    function injectCss() {
        if (document.getElementById('klilQuotesCss')) return;
        var s = document.createElement('style');
        s.id = 'klilQuotesCss';
        s.textContent = [
            '#mgrTabQuotes{padding:4px 8px 24px;direction:rtl;flex:1 1 0%;min-height:0;overflow-y:auto;box-sizing:border-box}',
            '#mgrTabQuotes .q-act{position:sticky;top:0;z-index:6;background:#f1f5f9;padding:8px 0;border-bottom:1px solid #cbd5e1}',
            '#mgrTabQuotes .q-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}',
            '#mgrTabQuotes .q-btn{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:7px 12px;font-size:0.88rem;cursor:pointer;color:#0f172a}',
            '#mgrTabQuotes .q-btn.on,#mgrTabQuotes .q-btn.pri{background:#002060;color:#fff;border-color:#002060;font-weight:bold}',
            '#mgrTabQuotes .q-btn.go{background:#15803d;color:#fff;border-color:#15803d;font-weight:bold}',
            '#mgrTabQuotes .q-btn.del{color:#b91c1c;border-color:#fecaca}',
            '#mgrTabQuotes .q-btn[disabled]{opacity:.5;cursor:default}',
            '#mgrTabQuotes input,#mgrTabQuotes select,#mgrTabQuotes textarea{padding:6px 8px;border:1px solid #94a3b8;border-radius:7px;font-size:0.9rem;font-family:inherit}',
            '#mgrTabQuotes table{width:100%;border-collapse:collapse;font-size:0.87rem;background:#fff}',
            '#mgrTabQuotes th{background:#002060;color:#fff;padding:7px 6px;text-align:right;white-space:nowrap}',
            '#mgrTabQuotes td{padding:6px;border-bottom:1px solid #eef2f7;vertical-align:middle}',
            '#mgrTabQuotes tr.clk{cursor:pointer}#mgrTabQuotes tr.clk:hover{background:#f8fafc}',
            '#mgrTabQuotes .badge{border-radius:10px;padding:2px 9px;font-size:0.78rem;white-space:nowrap}',
            '#mgrTabQuotes .q-open{background:#e0e7ff;color:#1e3a8a}#mgrTabQuotes .q-sent{background:#fef3c7;color:#92400e}',
            '#mgrTabQuotes .q-ok{background:#dcfce7;color:#166534}#mgrTabQuotes .q-no{background:#f1f5f9;color:#64748b}',
            '#mgrTabQuotes .card{background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:12px;margin-bottom:12px}',
            '#mgrTabQuotes .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}',
            '#mgrTabQuotes label{display:block;font-size:0.8rem;color:#475569;margin-bottom:3px}',
            '#mgrTabQuotes .grid input,#mgrTabQuotes .grid select{width:100%;max-width:none !important;box-sizing:border-box}',
            // 30.12 (יורם: "אין סימטריה ברובליקות"): כל התיבות באותו גובה, מיושרות למעלה, ובאותו רוחב בכל עמודה
            '#mgrTabQuotes .grid{align-items:start}',
            // 30.12: חמש תיבות הכותרת בשורה אחת בכל מחשב, גם נייד קטן. בטלפון חוזר לשורות
            '@media (min-width:900px){#mgrTabQuotes .card.grid{grid-template-columns:repeat(5,minmax(0,1fr))}}',
            '#mgrTabQuotes input:not([type=checkbox]):not([type=radio]),#mgrTabQuotes select{height:36px;box-sizing:border-box;line-height:normal}',
            '#mgrTabQuotes table.q-lines th,#mgrTabQuotes table.q-lines td{padding:6px 6px;vertical-align:middle;text-align:right}',
            '#mgrTabQuotes table.q-lines td.q-t{white-space:nowrap;font-weight:normal;color:#0f172a}',
            '#mgrTabQuotes table.q-lines input[data-kq="prof"]{width:180px;min-width:0 !important}',
            '#mgrTabQuotes table.q-lines input[data-kq="color"]{width:136px;max-width:none !important}',
            '#mgrTabQuotes table.q-lines input[type=number]{width:70px !important}',
            '#mgrTabQuotes table.q-lines td > select{width:84px}',
            '#mgrTabQuotes .tots{display:flex;flex-direction:column;align-items:flex-end;gap:6px;margin-top:12px}',
            '#mgrTabQuotes .tot-box{display:flex;justify-content:space-between;gap:16px;width:240px;max-width:100%;box-sizing:border-box;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:6px 12px}',
            '#mgrTabQuotes .tot-box .l{font-size:0.85rem;color:#475569}',
            '#mgrTabQuotes .tot-box .v{font-size:0.95rem;font-weight:bold;color:#0f172a;white-space:nowrap}',
            '#mgrTabQuotes .tot-box.grand{background:#002060;border-color:#002060}',
            '#mgrTabQuotes .tot-box.grand .l{color:#cbd5e1}#mgrTabQuotes .tot-box.grand .v{color:#fff}',
            '#mgrTabQuotes tfoot td{border-top:2px solid #94a3b8;background:#f8fafc;font-weight:bold;color:#0f172a;white-space:nowrap}',
            '#mgrTabQuotes .warn{background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;border-radius:8px;padding:7px 10px;font-size:0.85rem;margin:8px 0}',
            '#mgrTabQuotes .ok{background:#f0fdf4;border:1px solid #bbf7d0;color:#166534;border-radius:8px;padding:8px 10px;margin:8px 0}',
            '#mgrTabQuotes .empty{padding:18px;text-align:center;color:#64748b}',
            '#mgrTabQuotes .wrap{overflow-x:auto}'
        ].join('\n');
        document.head.appendChild(s);
    }
    function ensureUi() {
        var bar = document.querySelector('#profileManagerOverlay .mgr-tabs');
        var body = document.querySelector('#profileManagerOverlay .mgr-modal-body');
        if (!bar || !body) return false;
        injectCss();
        if (!document.getElementById('mgrTabQuotesBtn')) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.id = 'mgrTabQuotesBtn';
            btn.className = 'mgr-tab-btn';
            btn.textContent = '📝 הצעות מחיר';
            btn.onclick = function () { window.switchMgrTab('quotes'); };
            var after = document.getElementById('mgrTabOrdersBtn');
            if (after && after.parentNode === bar) bar.insertBefore(btn, after.nextSibling);
            else bar.appendChild(btn);
        }
        if (!document.getElementById('mgrTabQuotes')) {
            var div = document.createElement('div');
            div.id = 'mgrTabQuotes';
            div.style.display = 'none';
            body.appendChild(div);
        }
        return true;
    }
    function showTab() {
        if (!ensureUi()) return;
        var body = document.querySelector('#profileManagerOverlay .mgr-modal-body');
        Array.prototype.forEach.call(body.children, function (ch) { if (ch.id !== 'mgrTabQuotes') ch.style.display = 'none'; });
        document.querySelectorAll('#profileManagerOverlay .mgr-tab-btn').forEach(function (b) { b.classList.remove('active'); });
        document.querySelectorAll('.active-header-tab').forEach(function (b) { b.classList.remove('active-header-tab'); });
        document.body.classList.remove('admin-chat-tab-open');
        document.getElementById('mgrTabQuotesBtn').classList.add('active');
        document.getElementById('mgrTabQuotes').style.display = 'block';
        render();
        if (!st.loaded) refresh(); else bgRefresh(true);
    }
    function wrapSwitch() {
        var orig = window.switchMgrTab;
        if (typeof orig !== 'function' || orig.__klilQuotes) return;
        var wrapped = function (tab) {
            if (tab === 'quotes') { showTab(); return; }
            var el = document.getElementById('mgrTabQuotes');
            if (el) el.style.display = 'none';
            var b = document.getElementById('mgrTabQuotesBtn');
            if (b) b.classList.remove('active');
            var res = orig.apply(this, arguments);
            ensureUi();
            return res;
        };
        wrapped.__klilQuotes = true;
        // שומרים על עטיפות קודמות (למשל ניתוח מכירות)
        Object.keys(orig).forEach(function (k) { if (!(k in wrapped)) wrapped[k] = orig[k]; });
        window.switchMgrTab = wrapped;
    }

    function badge(s) { var m = STATUS[s] || { cls: 'q-no', label: s || '' }; return '<span class="badge ' + m.cls + '">' + esc(m.label) + '</span>'; }

    function sortTh(k, label) {
        var on = st.sort.k === k;
        return '<th class="clk" style="cursor:pointer;white-space:nowrap" title="מיין" onclick="KlilQuotes.sortBy(\'' + k + '\')">' + label + (on ? (st.sort.dir < 0 ? ' ▼' : ' ▲') : ' <span style="opacity:.35">⇅</span>') + '</th>';
    }
    function filterBar(all, shown) {
        var f = st.f, opts = st.filter === 'history' ? ['אושרה', 'נדחתה', 'בוטלה', 'סגורה'] : ['טיוטה', 'פתוחה', 'נשלחה', 'לא בתוקף'];
        var inp = function (k, type, ph, w) { return '<input type="' + type + '" value="' + esc(f[k]) + '" placeholder="' + ph + '" onchange="KlilQuotes.setF(\'' + k + '\',this.value)" style="width:' + w + 'px;padding:5px 7px;border:1px solid #cbd5e1;border-radius:7px;font-size:0.84rem">'; };
        var any = Object.keys(f).some(function (k) { return f[k] !== ''; });
        return '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#f8fafc;border:1px solid #e2e8f0;border-radius:9px;padding:8px 10px;margin-bottom:10px;font-size:0.84rem;color:#334155">' +
            '<b>סינון:</b>' +
            '<span>מתאריך ' + inp('from', 'date', '', 140) + '</span><span>עד ' + inp('to', 'date', '', 140) + '</span>' +
            '<span>סטטוס <select onchange="KlilQuotes.setF(\'status\',this.value)" style="padding:5px 7px;border:1px solid #cbd5e1;border-radius:7px;font-size:0.84rem"><option value="">הכול</option>' +
            opts.map(function (o) { return '<option' + (f.status === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></span>' +
            '<span>משקל (ק״ג) ' + inp('wMin', 'number', 'מ-', 80) + ' ' + inp('wMax', 'number', 'עד', 80) + '</span>' +
            '<span>סה״כ כולל מע״מ (₪) ' + inp('tMin', 'number', 'מ-', 95) + ' ' + inp('tMax', 'number', 'עד', 95) + '</span>' +
            (any ? '<button class="q-btn" onclick="KlilQuotes.clearF()">✕ נקה סינון</button>' : '') +
            '<span style="margin-inline-start:auto">מוצגות <b>' + shown + '</b> מתוך ' + all + '</span></div>';
    }

    function renderList() {
        if (st.gp) return renderGeneral();
        if (st.len) return renderLengths();
        var h = '<div class="q-bar"><button class="q-btn pri" onclick="KlilQuotes.new()">➕ הצעה חדשה</button><button class="q-btn" onclick="KlilQuotes.gpOpen()">📏 מחירון כללי</button><button class="q-btn" onclick="KlilQuotes.lenOpen()">📐 אורכים לפרופיל</button>' +
            ['active:פתוחות ונשלחו', 'history:🗂️ היסטוריה'].map(function (x) {
                var p = x.split(':'); return '<button class="q-btn' + (st.filter === p[0] ? ' on' : '') + '" onclick="KlilQuotes.filter(\'' + p[0] + '\')">' + p[1] + '</button>';
            }).join('') +
            '<input type="text" placeholder="🔍 מספר הצעה, לקוח או הזמנה" value="' + esc(st.q) + '" oninput="KlilQuotes.search(this.value)" style="min-width:220px">' +
            '<button class="q-btn" onclick="KlilQuotes.refresh()">🔄 רענן</button></div>';
        if (st.loading) return h + '<div class="empty">טוען הצעות…</div>';
        if (st.error) return h + '<div class="warn">' + esc(st.error) + '</div>';
        h += respBox();
        var q = st.q.trim().toLowerCase(), f = st.f;
        var inView = st.rows.filter(function (r) { return st.filter === 'history' ? inHistory(r) : !inHistory(r); });
        var rows = inView.filter(function (r) {
            if (q && [r.quote_number, r.business_name, r.order_number].join(' ').toLowerCase().indexOf(q) === -1) return false;
            var day = r.created_at ? isoDay(r.created_at) : '';
            if (f.from && (!day || day < f.from)) return false;
            if (f.to && (!day || day > f.to)) return false;
            if (f.status) {
                var exp = (r.status === 'פתוחה' || r.status === 'נשלחה') && isExpired(r);
                if (f.status === 'לא בתוקף' ? !exp : (r.status !== f.status || exp)) return false;
            }
            if (f.wMin !== '' && num(r.total_weight) < num(f.wMin)) return false;
            if (f.wMax !== '' && num(r.total_weight) > num(f.wMax)) return false;
            if (f.tMin !== '' && num(r.total_with_vat) < num(f.tMin)) return false;
            if (f.tMax !== '' && num(r.total_with_vat) > num(f.tMax)) return false;
            return true;
        });
        var sk = st.sort.k, sd = st.sort.dir;
        rows.sort(function (x, y) {
            var a, b;
            if (sk === 'weight') { a = num(x.total_weight); b = num(y.total_weight); }
            else if (sk === 'total') { a = num(x.total_with_vat); b = num(y.total_with_vat); }
            else if (sk === 'cust') { return sd * String(x.business_name || '').localeCompare(String(y.business_name || ''), 'he'); }
            else if (sk === 'num') { a = num(String(x.quote_number || '').replace(/\D/g, '')); b = num(String(y.quote_number || '').replace(/\D/g, '')); }
            else { a = new Date(x.created_at || 0).getTime(); b = new Date(y.created_at || 0).getTime(); }
            return sd * (a - b);
        });
        h += filterBar(inView.length, rows.length);
        // כמה הצעות נסגרו (מכל ההצעות שכבר הוכרעו)
        var decided = st.rows.filter(function (r) { return ['אושרה', 'נדחתה', 'בוטלה'].indexOf(r.status) !== -1; });
        var won = decided.filter(function (r) { return r.status === 'אושרה'; }).length;
        if (decided.length) h += '<div style="font-size:0.85rem;color:#475569;margin-bottom:8px">אחוז סגירה: <b>' + Math.round(won / decided.length * 100) + '%</b> (' + won + ' מתוך ' + decided.length + ' הצעות שהוכרעו)</div>';
        if (!rows.length) return h + '<div class="empty">אין הצעות להצגה</div>';
        h += '<div class="wrap"><table><thead><tr>' + sortTh('num', 'הצעה') + sortTh('date', 'תאריך') + sortTh('cust', 'לקוח') + sortTh('weight', 'משקל') + sortTh('total', 'סה״כ כולל מע״מ') + '<th>סטטוס</th><th>הזמנה</th></tr></thead><tbody>';
        rows.forEach(function (r) {
            h += '<tr class="clk" onclick="KlilQuotes.open(\'' + esc(r.quote_number) + '\')"><td><b>' + esc(r.quote_number) + '</b></td><td>' + dShort(r.created_at) + '</td>' +
                '<td>' + esc(r.business_name) + '</td><td>' + fmt(r.total_weight, 1) + ' ק״ג</td><td>' + money(r.total_with_vat) + '</td>' +
                '<td>' + badge(r.status) + (fixPending(r) ? ' <span style="color:#b45309;font-weight:bold;font-size:0.8rem">✏️ הלקוח ביקש תיקון</span>' : '') + ((r.status === 'פתוחה' || r.status === 'נשלחה') && isExpired(r) ? ' <span style="color:#b91c1c;font-weight:bold;font-size:0.8rem">לא בתוקף</span>' : '') + ((r.status === 'נדחתה' || r.status === 'סגורה') && rejectReason(r) ? '<div style="color:#b91c1c;font-size:0.8rem">סיבה: ' + esc(rejectReason(r)) + '</div>' : '') + '</td><td>' + (r.order_number ? '<b>' + esc(r.order_number) + '</b>' : '–') + '</td></tr>';
        });
        return h + '</tbody></table></div>';
    }

    function renderEdit() {
        var q = recalc(st.edit), lock = locked(), dis = lock || st.busy ? ' disabled' : '';
        var h = '<div class="q-bar"><button class="q-btn" onclick="KlilQuotes.back()">→ חזרה לרשימה</button>' +
            '<b style="font-size:1.1rem;color:#002060">' + (q.quote_number ? 'הצעת מחיר ' + esc(q.quote_number) : 'הצעת מחיר חדשה') + '</b> ' + (window.KlilDivisions ? window.KlilDivisions.badgeHtml(q.items) + ' ' : '') + (q.quote_number ? badge(q.status) : '') + '</div>' + ((q.status === 'נדחתה' || q.status === 'סגורה') && rejectReason(q) ? '<div style="color:#b91c1c;font-weight:bold;margin:4px 0">סיבת הדחייה של הלקוח: ' + esc(rejectReason(q)) + '</div>' : '');
        h += actionBar(q, lock);
        if (lock && q.order_number) h += '<div class="ok">✅ ההצעה אושרה והפכה להזמנה <b>' + esc(q.order_number) + '</b>. היא בהיסטוריה, לצפייה בלבד. שינויים נעשים מעכשיו בהזמנה.</div>';
        else if (!lock && q.quote_number && (q.status === 'פתוחה' || q.status === 'נשלחה') && isExpired(q)) h += '<div class="warn">⏰ פג התוקף של ההצעה. אי אפשר להפוך אותה להזמנה או לשלוח אותה ללקוח עד שפותחים אותה מחדש.</div>';
        else if (lock) { var hr = histReason(q); h += '<div class="warn">🗂️ ההצעה ' + esc(q.status) + ' ונמצאת בהיסטוריה, לצפייה בלבד.' + (hr ? ' סיבה: ' + esc(hr) : '') + '</div>'; }
        var pd = !q.quote_number && !lock ? prevDraft() : null;
        if (pd) { var pn = (pd.items || []).filter(function (it) { return it.itemId; }).length; h += '<div class="warn" data-k="prev-draft" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">יש הצעה שלא נשמרה' + (pd.business_name ? ' ל' + esc(pd.business_name) : '') + ', ' + pn + ' שורות. <button class="q-btn" onclick="KlilQuotes.prevUse()">המשך אותה</button><button class="q-btn" onclick="KlilQuotes.prevDrop()">מחק אותה</button></div>'; }
        var fx = fixPending(q); if (fx) h += '<div class="warn" style="border-color:#f59e0b;background:#fffbeb">✏️ הלקוח ביקש תיקון: <b>' + esc(fx.trim()) + '</b><div style="font-size:0.8rem">עדכן את ההצעה ושלח שוב לצ׳אט. הלקוח יראה "ההצעה עודכנה, ממתין לאישור".</div></div>';
        if (q.business_name && window.klilNoPassHtml) h += window.klilNoPassHtml({ user: q.customer_username, biz: q.business_name }); // 30.12 (יורם): התראה, לא חוסמת
        if (!lock && q.business_name && !q._custFound) h += '<div class="warn">הלקוח לא נמצא ברשימת הלקוחות, אז אין מחירון אוטומטי. הזן מחיר ידני בכל שורה.</div>';

        var custOpts = customers().map(function (c) { return '<option value="' + esc(c.businessName || '') + '">' + esc(c.username || '') + '</option>'; }).join('');
        var profOpts = getProfiles().map(function (p) { return '<option value="' + esc(p.id + ' - ' + p.desc) + '">' + esc(p.cat) + '</option>'; }).join('');
        var colorOpts = knownColors().map(function (c) { return '<option value="' + esc(c) + '">'; }).join('');
        h += '<datalist id="klilQCust">' + custOpts + '</datalist><datalist id="klilQProf">' + profOpts + '</datalist><datalist id="klilQColor">' + colorOpts + '</datalist>';

        h += '<div class="card grid">' +
            '<div><label>לקוח</label><input class="klil-listfield" data-kq="cust" value="' + esc(q.business_name) + '" placeholder="🔍 חפש לקוח" autocomplete="off"' +
                ' onfocus="KlilQuotes.cShow(this,\'cust\',-1)" oninput="KlilQuotes.cInput(this,\'cust\',-1)" onkeydown="KlilQuotes.cKey(event,this,\'cust\',-1)" onblur="KlilQuotes.cBlur(this,\'cust\',-1)"' + dis + '></div>' +
            '<div><label>כתובת אספקה</label><input value="' + esc(q.delivery_location) + '" onchange="KlilQuotes.set(\'delivery_location\',this.value)"' + dis + '></div>' +
            '<div><label>צבע ברירת מחדל' + (colorSub(q.default_color).text ? ' · ' + esc(colorSub(q.default_color).text) : '') + '</label>' + colorInput(q.default_color, 'בחר או הקלד צבע', 'dcolor', -1, dis, true) + '</div>' +
            '<div><label>הזמנת יבוא</label><select data-kq="imp" onchange="KlilQuotes.set(\'import_code\',this.value)"' + dis + '><option value="">לא</option>' +
                [['V40', 10], ['V15', 15], ['V20', 20]].map(function (o) { return '<option value="' + o[0] + '"' + (q.import_code === o[0] ? ' selected' : '') + '>' + o[1] + ' שנות אחריות (' + o[0] + ')</option>'; }).join('') + '</select></div>' +
            '<div><label>בתוקף עד' + (q.quote_number && isExpired(q) && (q.status === 'פתוחה' || q.status === 'נשלחה') ? ' · <span style="color:#b91c1c">לא בתוקף</span>' : '') + '</label><input type="date" value="' + esc(q.valid_until || '') + '" onchange="KlilQuotes.set(\'valid_until\',this.value)"' + dis + '></div>' +
            '</div>';

        // 30.12 (יורם: "אין סימטריה בדף"): כל נתון בעמודה משלו, הכל על קו אמצע אחד, כותרת וערך על אותו קו ימני, בלי הדגשה
        h += '<div class="card wrap"><table class="q-lines"><thead><tr><th>מק״ט</th><th>פרופיל</th><th>צבע</th><th>אורך</th><th>מוטות</th><th>משקל</th><th>מחיר</th><th>יחידה</th><th>קוד</th><th>סה״כ</th><th></th></tr></thead><tbody>';
        q.items.forEach(function (it, i) {
            var pLabel = it.itemId ? (it.itemId + ' - ' + (it.desc || '')) : '';
            var cs = colorSub(it.color), noPrice = it.itemId && !(num(it.unitPrice) > 0);
            h += '<tr><td class="q-t" data-k="q-cat">' + esc(it.cat || '') + '</td>' +
                '<td><input class="klil-listfield" data-kq="prof" value="' + esc(pLabel) + '" placeholder="חפש מק״ט, מספר או שם" autocomplete="off"' +
                ' onfocus="KlilQuotes.cShow(this,\'prof\',' + i + ')" oninput="KlilQuotes.cInput(this,\'prof\',' + i + ')"' +
                ' onkeydown="KlilQuotes.cKey(event,this,\'prof\',' + i + ')" onblur="KlilQuotes.cBlur(this,\'prof\',' + i + ')"' + dis + '></td>' +
                '<td>' + colorInput(it.color, q.default_color ? 'כמו ברירת המחדל' : 'בחר או הקלד צבע', 'color', i, dis, true) + '</td>' +
                '<td>' + lengthSelect(it, i, dis) + '</td>' +
                '<td><input type="number" min="0" step="1" value="' + esc(it.qty) + '" onchange="KlilQuotes.line(' + i + ',\'qty\',this.value)"' + dis + '></td>' +
                '<td class="q-t" data-k="q-kg">' + fmt(it.weight, 2) + ' ק״ג</td>' +
                '<td><input type="number" min="0" step="0.1" value="' + esc(num(it.customUnitPrice) > 0 ? it.customUnitPrice : '') + '" placeholder="' + esc(fmt(it.unitPrice, 2)) + '" title="ריק = לפי מחירון הלקוח" onchange="KlilQuotes.line(' + i + ',\'customUnitPrice\',this.value)"' + dis + '></td>' +
                '<td class="q-t" data-k="q-unit">' + (it.itemId ? esc(it._unitLabel || '') + (num(it.customUnitPrice) > 0 ? ' ידני' : '') : '') + '</td>' +
                '<td class="q-t" data-k="q-code">' + (cs.text && !cs.hit ? '<span style="color:#b45309">צבע לא ברשימה</span>' : (it.itemId ? esc(it._code || '') : '')) + '</td>' +
                '<td class="q-t" data-k="q-total">' + (!it.itemId ? '' : noPrice ? '<span style="color:#b91c1c">אין מחיר</span>' : money(it._line)) + '</td>' +
                '<td>' + (lock ? '' : '<button class="q-btn del" onclick="KlilQuotes.delLine(' + i + ')" title="מחק שורה">✕</button>') + '</td></tr>';
        });
        h += '</tbody><tfoot><tr><td colspan="4" style="text-align:left">סה״כ</td><td>' + fmt(q.total_units, 0) + ' מוטות</td><td>' + fmt(q.total_weight, 2) + ' ק״ג</td><td></td><td></td><td></td><td></td><td></td></tr></tfoot></table>' +
            (lock ? '' : '<button class="q-btn" style="margin-top:8px" onclick="KlilQuotes.addLine()">➕ שורה</button>');
        var tbox = function (l, v, cls) { return '<div class="tot-box' + (cls ? ' ' + cls : '') + '"><div class="l">' + l + '</div><div class="v">' + v + '</div></div>'; };
        h += '<div class="tots">' +
            tbox('סה״כ לפני מע״מ', money(q.subtotal_before_vat)) + tbox('מע״מ 18%', money(q.vat_amount)) +
            tbox('סה״כ לתשלום', money(q.total_with_vat), 'grand') + '</div></div>';

        h += '<div class="card"><label>הערות ללקוח</label><textarea rows="2" style="width:100%;box-sizing:border-box" onchange="KlilQuotes.set(\'notes\',this.value)"' + dis + '>' + esc(q.notes || '') + '</textarea>' +
            '<div style="font-size:0.78rem;color:#64748b;margin-top:4px">' + WEIGHT_NOTE + '</div></div>';

        return h;
    }
    // הצעה שאושרה והפכה להזמנה (או נסגרה/בוטלה) לא נשלחת שוב; שינוי אחרי אישור עובר דרך "הזמנה מעודכנת"
    // היסטוריה (15.12.2026, לבקשת יורם): הצעה שאושרה, נדחתה, נסגרה או בוטלה יוצאת מהרשימה, נשמרת לצפייה בלבד
    var HIST = ['אושרה', 'נדחתה', 'סגורה', 'בוטלה'];
    function inHistory(q) { return !!(q && (q.order_number || HIST.indexOf(q.status) >= 0)); }
    function quoteDone(q) { return !!(q && (q.order_number || ['אושרה', 'סגורה', 'בוטלה'].indexOf(q.status) >= 0)); }
    function actionBar(q, lock) {
        var b = st.busy ? ' disabled' : '';
        var a = '<div class="q-bar q-act">';
        var exp = !lock && q.quote_number && (q.status === 'פתוחה' || q.status === 'נשלחה') && isExpired(q);
        if (!lock) {
            // 26.12 (יורם): כחול כשיש מה לשמור, לבן ונעול כשאין. טיוטה או הצעה שלא נשמרה עדיין תמיד אפשר לשמור (השמירה גם פותחת אותה)
            var qOn = quoteHasChange(q);
            a += '<button id="klilQSaveBtn" class="q-btn pri ' + (qOn ? 'klil-sr-on' : 'klil-sr-off') + '" onclick="KlilQuotes.save()"' + ((st.busy || !qOn) ? ' disabled' : '') + ' title="' + (qOn ? 'יש שינוי שלא נשמר' : 'אין שינוי לשמור') + '">💾 שמור הצעה</button>';
            if (exp) a += '<button class="q-btn go" onclick="KlilQuotes.status(\'פתוחה\')"' + b + '>↩️ פתח מחדש ל-14 יום</button>';
            else a += '<button class="q-btn go" onclick="KlilQuotes.convert()"' + b + '>✅ אשר והפוך להזמנה</button>';
        }
        a += '<button class="q-btn" onclick="KlilQuotes.print()">🖨️ הדפסה / PDF ללקוח</button>';
        if (q.order_number) a += '<button class="q-btn" onclick="KlilQuotes.openOrder(\'' + esc(q.order_number) + '\')">📦 פתח הזמנה ' + esc(q.order_number) + '</button>';
        if (q.business_name && !quoteDone(q) && !inHistory(q) && !exp) {
            var sl = sendLog(q), last = sl.length ? sl[sl.length - 1] : null;
            a += '<button class="q-btn" onclick="KlilQuotes.sendChat()"' + b + '>' + (wasSent(q) ? '🔁 שלח שוב לצ׳אט' : '💬 שלח לצ׳אט של הלקוח') + '</button>';
            if (last) a += '<span style="color:#475569;font-size:0.8rem">נשלחה ' + sl.length + ' פעמים, אחרונה ' + esc(new Date(last.at).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) + '</span>';
        }
        if (!lock && q.quote_number) {
            if (q.status !== 'נשלחה' && !wasSent(q)) a += '<button class="q-btn" onclick="KlilQuotes.status(\'נשלחה\')"' + b + '>📤 סמן שנשלחה</button>';
            // הצעה שנשלחה ללקוח: אין מחיקה ואין "הלקוח דחה" במסך המנהל; רק הלקוח דוחה, עם סיבה (15.12.2026)
            if (!wasSent(q)) {
                a += '<button class="q-btn" onclick="KlilQuotes.status(\'נדחתה\')"' + b + '>👎 הלקוח דחה</button>';
                a += '<button class="q-btn del" onclick="KlilQuotes.status(\'מחק\')"' + b + '>🗑️ מחק</button>';
            }
        }
        if (st.busy) a += '<span style="color:#64748b">שומר…</span>';
        else if (!lock && q._agent && !q.quote_number) a += '<span id="klilQAutoMark" style="color:#b45309;font-size:0.85rem">טיוטה מהסוכן: נשמרת רק כשתלחץ "💾 שמור הצעה"</span>';
        else if (!lock) a += '<span id="klilQAutoMark" style="color:#64748b;font-size:0.8rem">' + (st.dirty ? (canAutoSave() ? 'נשמר אוטומטית בעוד רגע…' : 'שמירה אוטומטית אחרי שבוחרים לקוח ושורה עם כמות') : (q.quote_number ? '✓ שמור' : '')) + '</span>';
        return a + '</div>';
    }


    // ---------- אורכים לכל פרופיל (מה שמוצע בהצעה) ----------
    function renderLengths() {
        var KC = window.KlilColors, map = KC && KC.lengthsMap ? KC.lengthsMap() : {};
        var h = '<div class="q-bar"><button class="q-btn" onclick="KlilQuotes.lenClose()">→ חזרה לרשימה</button><b style="font-size:1.1rem;color:#002060">📐 אורכים לפרופיל</b>' +
            '<input type="text" placeholder="🔍 חפש פרופיל" value="' + esc(st.lenQ || '') + '" oninput="KlilQuotes._state.lenQ=this.value;KlilQuotes.lenOpen();var i=document.querySelector(\'#mgrTabQuotes .q-bar input[type=text]\');if(i){i.focus();i.setSelectionRange(this.value.length,this.value.length);}" style="min-width:200px"></div>' +
            '<div class="card" style="font-size:0.85rem;color:#475569">בהצעת מחיר כל פרופיל מציע רק את האורכים שלו. פרופיל בלי שורה כאן: 6 מ׳. כותבים אורכים עם פסיק, למשל 6,7.</div>';
        var toks = String(st.lenQ || '').toLowerCase().split(/\s+/).filter(Boolean);
        var list = getProfiles().filter(function (p) { var hay = (p.id + ' ' + p.cat + ' ' + p.desc).toLowerCase(); return toks.every(function (t) { return hay.indexOf(t) !== -1; }); });
        h += '<div class="card wrap"><table><thead><tr><th>פרופיל</th><th>אורכים (מ׳)</th><th></th></tr></thead><tbody>';
        list.forEach(function (p) {
            var L = map[p.id] || [6];
            h += '<tr><td><b>' + esc(p.cat) + '</b> ' + esc(p.desc) + ' <span style="color:#94a3b8">#' + esc(p.id) + '</span></td>' +
                '<td><input id="klilLen_' + esc(p.id) + '" value="' + esc(L.join(',')) + '" style="width:110px"></td>' +
                '<td><button class="q-btn" onclick="KlilQuotes.lenSave(\'' + esc(p.id) + '\')">שמור</button></td></tr>';
        });
        return h + '</tbody></table></div>';
    }
    async function lenSave(id) {
        var el = document.getElementById('klilLen_' + id);
        var arr = String(el ? el.value : '').split(/[,\s]+/).map(Number).filter(function (x) { return x > 0 && x <= 20; });
        if (!arr.length) { toast('כתוב לפחות אורך אחד', 'warning'); return; }
        var KC = window.KlilColors;
        var r = KC && KC.saveLengths ? await KC.saveLengths(id, arr) : { ok: false };
        if (r && r.ok) toast('האורכים של ' + id + ' נשמרו: ' + arr.join(', ') + ' מ׳', 'success');
        else toast('לא נשמר: ' + reasonText(r || {}), 'error');
        render();
    }

    // ---------- שליחת ההצעה לצ'אט של הלקוח ----------
    // נשלחת כהודעת טקסט: הודעות טקסט נשמרות בשרת ומגיעות ללקוח גם אם הוא לא מחובר באותו רגע
    function quoteChatText(q) {
        var lines = ['📝 הצעת מחיר ' + q.quote_number + ' · קליל גולן', 'תחום: ' + (window.KlilDivisions ? window.KlilDivisions.docLabel(q.items) : ''), 'לכבוד: ' + (q.business_name || '')];
        (q.items || []).filter(function (it) { return it.itemId; }).forEach(function (it, k) {
            lines.push((k + 1) + '. ' + ((it.cat || '') + ' ' + (it.desc || '')).trim() + ' · צבע ' + (it.color || q.default_color || '') +
                ' · ' + fmt(it.qty, 0) + ' מוטות × ' + fmt(it.length || 6) + ' מ׳ · ' + fmt(it.unitPrice, 2) + ' ' + (it._unitLabel || '₪/ק״ג') + ' · ' + money(it._line));
        });
        lines.push('סה״כ לפני מע״מ: ' + money(q.subtotal_before_vat));
        lines.push('מע״מ 18%: ' + money(q.vat_amount));
        lines.push('סה״כ לתשלום: ' + money(q.total_with_vat));
        if (q.valid_until) lines.push('בתוקף עד ' + dShort(q.valid_until));
        if (q.notes) lines.push(q.notes);
        lines.push(WEIGHT_NOTE);
        return lines.join('\n');
    }
    // ---------- שליחה לצ'אט, כולל שליחה חוזרת (14.12.2026) ----------
    var SENT = 'נשלח לצ\'אט';
    function histReason(q) {
        var h = (q.status_history || []).filter(function (x) { return x && (x.s === 'סגורה' || x.s === 'בוטלה') && x.note; });
        return h.length ? String(h[h.length - 1].note) : '';
    }
    function rejectReason(q) {
        var h = (q.status_history || []).filter(function (x) { return x && x.s === 'נדחתה' && x.note; });
        return h.length ? String(h[h.length - 1].note) : '';
    }
    function sendLog(q) { return (q.status_history || []).filter(function (h) { return h && h.s === SENT; }); }
    function wasSent(q) { return sendLog(q).length > 0 || q.status === 'נשלחה' || (q.status_history || []).some(function (h) { return h && h.s === 'נשלחה'; }); }
    function quoteSig(q) {
        var t = JSON.stringify((q.items || []).filter(function (it) { return it.itemId && num(it.qty) > 0; }).map(function (it) {
            return [String(it.itemId), it.color || '', num(it.length) || 6, num(it.qty), r2(num(it.customUnitPrice) > 0 ? it.customUnitPrice : it.unitPrice)];
        })) + '|' + r2(q.total_with_vat);
        var h = 0; for (var i = 0; i < t.length; i++) { h = ((h << 5) - h + t.charCodeAt(i)) | 0; }
        return String(h);
    }
    function resendNote(q) {
        var hist = q.status_history || [], lastSend = -1;
        hist.forEach(function (h, k) { if (h && h.s === SENT) lastSend = k; });
        if (lastSend < 0) return wasSent(q) ? 'נשלח בעבר, ממתין לאישור.' : '';
        var changed = String(hist[lastSend].sig || '') !== quoteSig(q);
        // יורם 15.12.2026: נשלחה שוב אחרי שינוי (עם או בלי בקשת תיקון) = "ההצעה עודכנה"
        return changed ? 'ההצעה עודכנה, ממתין לאישור.' : 'נשלח בעבר, ממתין לאישור.';
    }
    // בקשת תיקון מהלקוח שעוד לא טופלה: אחרי הבקשה ההצעה לא נשלחה שוב (יורם 15.12.2026)
    function fixPending(q) {
        if (!q || inHistory(q)) return '';
        var hist = q.status_history || [], lastSend = -1, lastFix = -1;
        hist.forEach(function (h, k) { if (!h) return; if (h.s === SENT || h.s === 'נשלחה') lastSend = k; if (h.s === 'בקשת תיקון') lastFix = k; });
        return lastFix > lastSend ? String(hist[lastFix].note || ' ') : '';
    }
    async function sendToChat() {
        if (!st.edit || st.busy) return;
        var cust = findCustomer(st.edit);
        if (!cust) { toast('הלקוח לא נמצא ברשימת הלקוחות, אין לו צ׳אט', 'warning'); return; }
        if (st.dirty || !st.edit.quote_number) { var saved = await save(true); if (!saved) return; }
        var q = recalc(st.edit);
        var note = resendNote(q), times = sendLog(q).length || (wasSent(q) ? 1 : 0);
        var ask = times
            ? 'לשלוח שוב את הצעת מחיר ' + q.quote_number + ' לצ׳אט של ' + (cust.businessName || cust.username) + '?\n\nכבר נשלחה ' + times + ' פעמים. הלקוח יראה: "' + note + '"\nהכפתורים יופיעו רק על ההודעה החדשה.'
            : 'לשלוח את הצעת מחיר ' + q.quote_number + ' לצ׳אט של ' + (cust.businessName || cust.username) + '?\n\nההצעה תישלח כהודעה בצ׳אט שלו, עם כפתורים ללקוח: אשר (הופך להזמנה), דחה, בקש תיקון. הסטטוס יעבור ל"נשלחה".';
        if (!window.confirm(ask)) return;
        if (quoteDone(q)) { toast('הצעה ' + q.quote_number + ' כבר אושרה והפכה להזמנה. שינוי עכשיו עובר דרך "הזמנה מעודכנת".', 'error'); return; }
        var m = await rpc('klil_quote_mark_sent', { p_token: token(), p_quote: q.quote_number, p_sig: quoteSig(q), p_note: note });
        if (m && m.reason === 'done') { toast('הצעה ' + q.quote_number + ' כבר אושרה והפכה להזמנה. אי אפשר לשלוח אותה שוב.', 'error'); return; }
        if (m && m.ok && m.row) { upsertRow(m.row); st.edit.status_history = m.row.status_history; }
        var text = '📝 הצעת מחיר ' + q.quote_number + ' · ' + (q.business_name || '') + ' · סה״כ לתשלום ' + money(q.total_with_vat) + (note ? '\n' + note : '');
        var ok = typeof window.klilSendQuoteToChat === 'function' ? window.klilSendQuoteToChat(cust.username, text, null, q.quote_number) : false;
        if (!ok) { toast('ההצעה לא נשלחה לצ׳אט', 'error'); return; }
        toast('הצעה ' + q.quote_number + (times ? ' נשלחה שוב' : ' נשלחה') + ' לצ׳אט של ' + (cust.businessName || cust.username), 'success');
        if (q.status === 'פתוחה') await setStatus('נשלחה'); else render();
    }

    // ---------- וואטסאפ: פותח וואטסאפ עם ההצעה, יורם לוחץ שלח בעצמו (14.12.2026) ----------
    function waPhone(cust) {
        var cands = [cust && cust.phone, cust && cust.username, cust && cust.contactPhone];
        for (var i = 0; i < cands.length; i++) {
            var m = String(cands[i] || '').replace(/[^0-9+]/g, ' ').match(/\+?\d[\d ]{7,}/);
            if (!m) continue;
            var d = m[0].replace(/\D/g, '');
            if (/^972\d{8,9}$/.test(d)) return d;
            if (/^0\d{8,9}$/.test(d)) return '972' + d.slice(1);
        }
        return '';
    }
    function waText(q) {
        var t = quoteChatText(q).split('\n');
        t[0] = '*' + t[0] + '*';
        return t.join('\n');
    }
    async function openWhatsApp() {
        if (!st.edit || st.busy) return;
        var cust = findCustomer(st.edit);
        var ph = cust ? waPhone(cust) : '';
        if (!ph) { toast('אין טלפון נייד בכרטיס הלקוח, אי אפשר לפתוח וואטסאפ. הוסף טלפון בכרטיס הלקוח.', 'warning'); return; }
        var win = window.open('', '_blank'); // נפתח מיד כדי שהדפדפן לא יחסום
        if (st.dirty || !st.edit.quote_number) { var saved = await save(true); if (!saved) { try { win && win.close(); } catch (e) {} return; } }
        var url = 'https://wa.me/' + ph + '?text=' + encodeURIComponent(waText(recalc(st.edit)));
        if (win) win.location.href = url; else window.location.href = url;
        toast('וואטסאפ נפתח עם ההצעה. ההודעה יוצאת רק כשלוחצים שלח בוואטסאפ.', 'info');
    }

    // ---------- מחירון כללי: מחיר אחד למטר לכל הלקוחות ----------
    function renderGeneral() {
        var KC = window.KlilColors, rows = KC ? KC.general() : [];
        var h = '<div class="q-bar"><button class="q-btn" onclick="KlilQuotes.gpClose()">→ חזרה לרשימה</button><b style="font-size:1.1rem;color:#002060">📏 מחירון כללי</b></div>' +
            '<div class="card" style="font-size:0.85rem;color:#475569">מחיר אחד למטר לכל הלקוחות. בהצעה ובהזמנה: מחיר למטר × אורך × כמות. פרופיל שנמצא כאן לא נלקח מהמחירון של הלקוח.</div>';
        h += '<div class="card wrap"><table><thead><tr><th>פרופיל</th><th>מחיר למטר</th><th>הערה</th><th></th></tr></thead><tbody>';
        if (!rows.length) h += '<tr><td colspan="4" class="empty">אין עדיין פרופילים במחירון הכללי</td></tr>';
        rows.forEach(function (r) {
            var p = profileById(r.profile_id) || {};
            h += '<tr><td><b>' + esc(r.cat || p.cat || '') + '</b> ' + esc(p.desc || '') + '<div style="font-size:0.75rem;color:#64748b">' + esc(r.profile_id) + '</div></td>' +
                '<td><b>' + fmt(r.price_per_m, 2) + ' ₪</b></td><td>' + esc(r.note || '') + '</td>' +
                '<td><button class="q-btn del" onclick="KlilQuotes.gpDel(\'' + esc(r.profile_id) + '\')">מחק</button></td></tr>';
        });
        var profOpts = getProfiles().map(function (p) { return '<option value="' + esc(p.id + ' - ' + p.desc) + '">' + esc(p.cat) + '</option>'; }).join('');
        h += '</tbody></table></div><div class="card grid"><datalist id="klilGpProf">' + profOpts + '</datalist>' +
            '<div><label>פרופיל</label><input id="klilGpProfIn" list="klilGpProf" placeholder="מספר או שם פרופיל"></div>' +
            '<div><label>מחיר למטר (₪)</label><input id="klilGpPrice" type="number" min="0" step="0.1"></div>' +
            '<div><label>הערה</label><input id="klilGpNote"></div>' +
            '<div style="align-self:end"><button class="q-btn pri" onclick="KlilQuotes.gpSave()">שמור</button></div></div>';
        return h;
    }
    async function gpSave() {
        var p = findProfile((document.getElementById('klilGpProfIn') || {}).value);
        var price = num((document.getElementById('klilGpPrice') || {}).value);
        var note = ((document.getElementById('klilGpNote') || {}).value || '').trim();
        if (!p) { toast('בחר פרופיל מהרשימה', 'warning'); return; }
        if (!(price > 0)) { toast('הזן מחיר למטר', 'warning'); return; }
        var r = await window.KlilColors.saveGeneral(p.id, price, note);
        if (r && r.ok) toast('נשמר: ' + (p.cat || p.id) + ' ' + fmt(price, 2) + ' ₪ למטר', 'success'); else toast(reasonText(r), 'error');
        render();
    }
    async function gpDel(id) {
        var p = profileById(id) || {};
        var name = (p.cat ? p.cat + ' ' : '') + (p.desc || id);
        if (!window.confirm('למחוק את ' + name + ' מהמחירון הכללי? אחרי המחיקה המחיר שלו יילקח מהמחירון של כל לקוח.')) return;
        var r = await window.KlilColors.deleteGeneral(id);
        if (r && r.ok) toast('נמחק מהמחירון הכללי: ' + name, 'success'); else toast(reasonText(r), 'error');
        render();
    }
    window.addEventListener('klil-colors-changed', function () { render(); });

    function render() {
        var root = document.getElementById('mgrTabQuotes');
        if (!root || root.style.display === 'none') return;
        // החלון של הניהול נגלל בפנים: שומרים את מיקום הגלילה כדי שהמסך לא יקפוץ בכל שינוי
        var box = root;
        var y = box ? box.scrollTop : 0;
        root.innerHTML = st.edit ? renderEdit() : renderList();
        if (box) box.scrollTop = y;
    }

    window.KlilQuotes = {
        __init: true,
        // 23.12 (יורם): הסוכן. קריאה בלבד, ופתיחת טיוטה חדשה על המסך. שום דבר לא נשמר עד שהמנהל שומר.
        // 23.12 עדכון חי: טוען את הרשימה מחדש; הצעה פתוחה שנערכת לא נדרסת (bgRefresh מכבד את זה)
        _liveRefresh: function () { if (st.loading || st.busy || document.hidden) return false; bgRefresh(false); return true; },
        _agentRows: function () { return (st.rows || []).slice(); },
        // 23.12 (יורם): הסוכן פותח הצעה קיימת במסך ההדפסה של אסקור, בלי לגעת במה שפתוח לעריכה
        _agentPrint: function (qn) {
            var row = (st.rows || []).find(function (x) { return String(x.quote_number || '').toUpperCase() === String(qn || '').toUpperCase(); });
            if (!row) return false;
            var w = window.open('', '_blank');
            if (!w) { toast('הדפדפן חסם חלון חדש. אפשר חלונות קופצים לאתר', 'warning'); return false; }
            w.document.open(); w.document.write(quoteHtml(recalc(fromRow(row)))); w.document.close();
            return true;
        },
        _agentFill: function (d) {
            d = d || {};
            try { if (typeof window.switchMgrTab === 'function') window.switchMgrTab('quotes'); } catch (e) {}
            newQuote();
            if (!st.edit) return { ok: false, reason: 'לא נפתחה הצעה חדשה' };
            st.edit._agent = true;
            var rep = { ok: true, customer: '', lines: [], missing: [] };
            var cust = customers().find(function (c) { return String(c.businessName || '').trim() === String(d.customer || '').trim(); });
            if (cust) { setField('business_name', cust.businessName); rep.customer = cust.businessName; } else rep.missing.push('לקוח: ' + (d.customer || ''));
            if (d.default_color) setField('default_color', String(d.default_color));
            if (d.notes) setField('notes', String(d.notes));
            var lines = Array.isArray(d.lines) ? d.lines : [];
            lines.forEach(function (ln, i) {
                if (i > 0 || st.edit.items.length === 0) addLine();
                var idx = st.edit.items.length - 1;
                setLine(idx, 'profile', String(ln.profile || ''));
                var it = st.edit.items[idx];
                if (!it || !it.itemId) { rep.missing.push('פרופיל: ' + (ln.profile || '')); return; }
                if (ln.length) setLine(idx, 'length', ln.length);
                if (ln.color) setLine(idx, 'color', String(ln.color));
                if (ln.qty) setLine(idx, 'qty', ln.qty);
                rep.lines.push({ profile: it.cat, length: it.length, color: it.color, qty: it.qty });
            });
            // שורה ריקה שנשארה בסוף לא נשמרת ממילא; מנקים אותה כדי שהמסך יהיה נקי
            st.edit.items = st.edit.items.filter(function (it, i, all) { return it.itemId || i < all.length - 1 || all.length === 1; });
            render();
            return rep;
        },
        refresh: refresh,
        new: newQuote,
        prevUse: prevUse,
        prevDrop: prevDrop,
        open: open,
        closeRejected: closeRejected,
        respSeen: respSeen,
        _loadResp: function () { return loadResp(); },
        back: async function () {
            comboHide();
            if (st.dirty && st.edit && !locked()) {
                if (canAutoSave()) { var ok = await autoSave(); if (ok) toast('ההצעה ' + (st.edit.quote_number || '') + ' נשמרה', 'success'); else keepLocalDraft(); }
                else if ((st.edit.items || []).some(function (it) { return it.itemId; }) || st.edit.business_name) { keepLocalDraft(); toast('ההצעה עוד בלי לקוח או כמות, אז שמרתי אותה כטיוטה במכשיר. "➕ הצעה חדשה" ממשיך ממנה.', 'info'); }
            }
            clearTimeout(autoT); st.edit = null; st.dirty = false; render();
        },
        cShow: comboShow, cInput: comboInput, cKey: comboKey, cBlur: comboBlur,
        sendChat: sendToChat,
        whatsapp: openWhatsApp,
        _waPhone: waPhone, _waText: function () { return waText(recalc(st.edit)); },
        lenOpen: function () { st.len = true; render(); },
        lenClose: function () { st.len = false; render(); },
        lenSave: lenSave,
        gpOpen: function () { st.gp = true; if (window.KlilColors) window.KlilColors.loadGeneral().then(render); render(); },
        gpClose: function () { st.gp = false; render(); },
        // 27.12 (klil-nav.js): איזה מסך פנימי פתוח בהצעות המחיר, בשביל "חזור" צעד אחד ורשימה מלאה מהתפריט
        _navSub: function () { return st.edit ? 'edit' : st.len ? 'len' : st.gp ? 'gp' : ''; },
        gpSave: gpSave,
        gpDel: gpDel,
        filter: function (f) { if (st.filter !== f) st.f.status = ''; st.filter = f; render(); },
        setF: function (k, v) { if (!(k in st.f)) return; st.f[k] = String(v == null ? '' : v).trim(); render(); },
        clearF: function () { Object.keys(st.f).forEach(function (k) { st.f[k] = ''; }); render(); },
        sortBy: function (k) { if (st.sort.k === k) st.sort.dir = -st.sort.dir; else { st.sort.k = k; st.sort.dir = (k === 'cust' || k === 'num') ? 1 : -1; } render(); },
        openOrder: function (no) {
            try { if (typeof setSupplierStatusFilter === 'function') setSupplierStatusFilter('all'); } catch (e) {}
            try { window.switchMgrTab('orders'); } catch (e) {}
            var inp = document.getElementById('adminOrdersSearchInput');
            if (inp) { inp.value = no; try { renderAdminOrdersRepository(); } catch (e) {} }
        },
        search: function (v) { st.q = v; render(); var i = document.querySelector('#mgrTabQuotes .q-bar input[type=text]'); if (i) { i.focus(); i.setSelectionRange(v.length, v.length); } },
        set: setField,
        line: setLine,
        addLine: addLine,
        delLine: delLine,
        save: function () { return save(false); },
        status: setStatus,
        convert: convert,
        print: printQuote,
        _state: st
    };

    async function bgRefresh(listOnly) {
        if (!token() || st.loading || document.hidden) return;
        var r = await rpc('klil_quotes_list', { p_token: token() });
        if (r && r.ok) { st.rows = r.rows || []; st.loaded = true; updateNavBadge(); }
        if (!listOnly) await loadResp();
        // ההצעה פתוחה ולא נערכה: מתעדכנת מהשרת, כדי שתגובת לקוח תופיע גם בתוכה
        if (st.edit && !st.dirty && !st.busy && r && r.ok && st.edit.quote_number) {
            var fresh = (st.rows || []).filter(function (x) { return x.quote_number === st.edit.quote_number; })[0];
            if (fresh && String(fresh.updated_at || '') !== String(st.edit.updated_at || '')) { st.edit = fromRow(fresh); render(); }
        }
        if (!st.edit && r && r.ok) render();
    }
    setTimeout(bgRefresh, 4000);
    setInterval(bgRefresh, 120000);
    setInterval(function () { if (!document.hidden && token()) loadResp().then(function () { if (!st.edit && st.loaded) render(); }); }, 20000);
    setInterval(updateNavBadge, 60000);
    function boot() { wrapSwitch(); ensureUi(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
    window.addEventListener('load', function () { setTimeout(function () { wrapSwitch(); ensureUi(); }, 0); });
})(window, document);
