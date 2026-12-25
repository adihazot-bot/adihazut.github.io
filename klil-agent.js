/*
 * klil-agent.js - סוכן בתוך אסקור, שלב 1 (23.12, יורם). רק למנהל.
 * ----------------------------------------------------------------------
 * - הצ'אט פונה לפונקציה klil-agent בשרת. רק היא מדברת עם Claude, והמפתח נשאר שם.
 * - הכלים רצים כאן, בדפדפן של המנהל, דרך אותם מסכים ופעולות של הדשבורד.
 *   לכן כל הנעילות והכללים של אסקור חלים גם על הסוכן.
 * - אין לסוכן מחיקה, ביטול, שליחה, שינוי סטטוס או מחיר.
 * - הכנת הצעת מחיר או הזמנת רכש: כרטיס "פתח טיוטה" בצ'אט. אחרי הלחיצה נפתחת טיוטה על המסך,
 *   ושום דבר לא נשמר עד שהמנהל בודק ולוחץ שמור בעצמו.
 */
(function (window, document) {
    'use strict';
    if (window.KlilAgent && window.KlilAgent.__init) return;

    var FN = 'klil-agent';
    var MAX_ROUNDS = 8;          // סבבי כלים לכל הודעה
    var MAX_RESULT = 12000;      // תווים לכל תוצאת כלי
    var st = { open: false, busy: false, msgs: [], view: [], sticky: '', spent: null, caps: null, pending: null };

    // ---------- עזרים ----------
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function token() { try { return (typeof klilAdminToken === 'function' && klilAdminToken()) || ''; } catch (e) { return ''; } }
    function client() { return window.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null); }
    function lc(s) { return String(s == null ? '' : s).toLowerCase(); }
    function adminVisible() {
        var o = document.getElementById('profileManagerOverlay');
        if (!o || !token()) return false;
        var cs = window.getComputedStyle(o);
        return cs.display !== 'none' && cs.visibility !== 'hidden';
    }
    function cut(v) {
        var s = typeof v === 'string' ? v : JSON.stringify(v);
        return s.length > MAX_RESULT ? s.slice(0, MAX_RESULT) + ' ...[קוצר]' : s;
    }
    function profiles() {
        var rows = document.querySelectorAll('.item-row'), out = [], seen = {};
        for (var i = 0; i < rows.length; i++) {
            var d = rows[i].dataset || {};
            if (!d.id || seen[d.id]) continue;
            seen[d.id] = 1;
            var KD = window.KlilDivisions, div = '', no = '';
            try { div = KD ? (KD.label(KD.profileDiv(d.id)) || '') : ''; } catch (e) {}
            try { no = KD && KD.profileNo ? String(KD.profileNo(d.id) || '') : ''; } catch (e) {}
            out.push({ number: no || d.id, code: d.cat || '', desc: d.desc || '', weight_6m: parseFloat(d.weight) || 0, division: div, inactive: d.inactive === '1' });
        }
        return out;
    }
    function customers() {
        try { return (typeof customersList !== 'undefined' && Array.isArray(customersList)) ? customersList.filter(function (c) { return !c.deleted && !c.deletedAt; }) : []; } catch (e) { return []; }
    }
    function orders() {
        try { return (typeof ordersRepository !== 'undefined' && Array.isArray(ordersRepository)) ? ordersRepository.filter(function (o) { return !o.deleted && !o.deletedAt; }) : []; } catch (e) { return []; }
    }
    function lineOut(it) {
        return { code: it.cat || '', desc: it.desc || '', qty: it.qty, length: it.length, color: it.color || it.colorName || '', weight: it.weight || it.actualWeight || '' };
    }

    // ---------- יומן פעולות (23.12, יורם): נשמר בשרת, רק למנהל, לא נשלח ל-Claude ----------
    function logAct(kind, text, detail) {
        try {
            var c = client(); if (!c || !token()) return;
            c.rpc('klil_agent_log_add', { p_token: token(), p_kind: kind, p_text: String(text || ''), p_detail: detail || null }).then(function () {}, function () {});
        } catch (e) {}
    }
    function linesText(lines) {
        return (lines || []).map(function (l) { return (l.profile || '') + ' × ' + (l.qty || '') + (l.length ? ', ' + l.length + ' מ׳' : '') + (l.color ? ', ' + l.color : ''); }).join(' | ');
    }

    // ---------- הכלים (קריאה) ----------
    var TOOLS = {
        find_profiles: function (a) {
            var q = lc(a.query).trim(); if (!q) return { error: 'חסר חיפוש' };
            var words = q.split(/\s+/);
            var hits = profiles().filter(function (p) {
                var hay = lc(p.code + ' ' + p.desc + ' ' + p.number);
                return words.every(function (w) { return hay.indexOf(w) !== -1; });
            });
            return { count: hits.length, profiles: hits.slice(0, 15) };
        },
        find_customers: function (a) {
            var q = lc(a.query).trim();
            var hits = customers().filter(function (c) { return !q || lc(c.businessName).indexOf(q) !== -1; });
            return { count: hits.length, customers: hits.slice(0, 15).map(function (c) {
                return { business_name: c.businessName || '', delivery: c.deliveryLocation || '', approved: c.approved !== false, color_codes: c.colorSet || c.color_set || '' };
            }) };
        },
        list_orders: function (a) {
            var q = lc(a.query).trim(), s = String(a.status || '').trim(), lim = Math.min(Number(a.limit) || 30, 60);
            var CLOSED = ['סופק', 'בוטל', 'בוטלה'];
            var hits = orders().filter(function (o) {
                if (a.open && CLOSED.indexOf(String(o.status || '')) !== -1) return false;
                if (s && String(o.status || '') !== s) return false;
                return !q || lc((o.orderNumber || '') + ' ' + (o.businessName || o.customerName || '')).indexOf(q) !== -1;
            }).slice().reverse();
            var byStatus = {}; hits.forEach(function (o) { var k = String(o.status || ''); byStatus[k] = (byStatus[k] || 0) + 1; });
            return { count: hits.length, shown: Math.min(hits.length, lim), by_status: byStatus, orders: hits.slice(0, lim).map(function (o) {
                return { order_number: o.orderNumber || '', business: o.businessName || o.customerName || '', status: o.status || '', date: o.date || o.createdAt || '', lines: (o.items || []).length };
            }) };
        },
        get_order: function (a) {
            var n = String(a.order_number || '').trim().toUpperCase(); if (/^\d+$/.test(n)) n = 'KG-' + n;
            var o = orders().filter(function (x) { return String(x.orderNumber || '').toUpperCase() === n; })[0];
            if (!o) return { error: 'ההזמנה לא נמצאה: ' + n };
            return { order_number: o.orderNumber, business: o.businessName || o.customerName || '', status: o.status || '', date: o.date || o.createdAt || '',
                     delivery: o.deliveryLocation || '', notes: o.notes || '', lines: (o.items || []).map(lineOut) };
        },
        list_quotes: function (a) {
            var KQ = window.KlilQuotes; if (!KQ || !KQ._agentRows) return { error: 'מסך ההצעות לא נטען' };
            var q = lc(a.query).trim(), lim = Math.min(Number(a.limit) || 20, 50);
            var hits = KQ._agentRows().filter(function (r) { return !q || lc((r.quote_number || '') + ' ' + (r.business_name || '')).indexOf(q) !== -1; }).reverse();
            return { count: hits.length, quotes: hits.slice(0, lim).map(function (r) {
                return { quote_number: r.quote_number, business: r.business_name || '', status: r.status || '', valid_until: r.valid_until || '', lines: (r.items || []).map(lineOut) };
            }) };
        },
        list_pos: async function (a) {
            var KP = window.KlilPurchase; if (!KP || !KP._agentPos) return { error: 'מסך הרכש לא נטען' };
            await KP._agentLoad();
            var sups = {}; KP._agentSuppliers().forEach(function (s) { sups[s.id] = s.name; });
            var q = lc(a.query).trim(), lim = Math.min(Number(a.limit) || 20, 50);
            var hits = KP._agentPos().filter(function (p) { return !q || lc((p.po_number || '') + ' ' + (sups[p.supplier_id] || '') + ' ' + (p.customer_order_number || '')).indexOf(q) !== -1; }).reverse();
            return { count: hits.length, suppliers: KP._agentSuppliers(), pos: hits.slice(0, lim).map(function (p) {
                return { po_number: p.po_number, supplier: sups[p.supplier_id] || '', type: p.po_type, status: (KP._statusName ? KP._statusName(p) : p.status), for_order: p.customer_order_number || '', expected: p.expected_date || '', lines: (p.items || []).length };
            }) };
        },
        get_po: async function (a) {
            var KP = window.KlilPurchase; if (!KP || !KP._agentPos) return { error: 'מסך הרכש לא נטען' };
            await KP._agentLoad();
            var n = String(a.po_number || '').trim().toUpperCase(); if (/^\d+$/.test(n)) n = 'PO-' + n;
            var p = KP._agentPos().filter(function (x) { return String(x.po_number || '').toUpperCase() === n; })[0];
            if (!p) return { error: 'הזמנת הרכש לא נמצאה: ' + n };
            var sup = KP._agentSuppliers().filter(function (s) { return Number(s.id) === Number(p.supplier_id); })[0];
            return { po_number: p.po_number, supplier: sup ? sup.name : '', type: p.po_type, currency: p.currency, status: (KP._statusName ? KP._statusName(p) : p.status), for_order: p.customer_order_number || '',
                     expected: p.expected_date || '', at_sea: (p.sea_items || []).length > 0, received_lines: (p.received_items || []).length,
                     lines: (p.items || []).map(function (it) { return { code: it.cat || '', desc: it.desc || '', qty: it.qty, length: it.length, color: it.color || '' }; }) };
        },
        stock: async function (a) {
            var KP = window.KlilPurchase; if (!KP || !KP._agentStock) return { error: 'מסך הרכש לא נטען' };
            var s = KP._agentStock();
            if (!s.loaded && KP._agentLoadAvail) { await KP._agentLoadAvail(); s = KP._agentStock(); }
            var q = lc(a.query).trim();
            var match = function (r) { return !q || lc((r.cat || '') + ' ' + (r.desc || '') + ' ' + (r.item_id || r.itemId || '')).indexOf(q) !== -1; };
            var rows = s.rows.filter(match);
            return { count: rows.length, stock: rows.slice(0, 30), reservations: s.reservations.filter(match).slice(0, 30) };
        }
    };

    // ---------- הדפסה: מסך ההדפסה של אסקור עצמו (23.12, יורם) ----------
    var KINDN = { quote: 'הצעה', order: 'הזמנה', po: 'הזמנת רכש' };
    function normNo(kind, n) {
        n = String(n || '').trim().toUpperCase();
        var pre = { quote: 'QT-', order: 'KG-', po: 'PO-' }[kind];
        return /^\d+$/.test(n) && pre ? pre + n : n;
    }
    function findDoc(kind, no) {
        if (kind === 'order') return orders().filter(function (o) { return String(o.orderNumber || '').toUpperCase() === no; })[0] || null;
        if (kind === 'quote') return window.KlilQuotes && window.KlilQuotes._agentRows ? window.KlilQuotes._agentRows().filter(function (q) { return String(q.quote_number || '').toUpperCase() === no; })[0] || null : null;
        if (kind === 'po') return window.KlilPurchase && window.KlilPurchase._agentPos ? window.KlilPurchase._agentPos().filter(function (p) { return String(p.po_number || '').toUpperCase() === no; })[0] || null : null;
        return null;
    }
    TOOLS.open_print = async function (a) {
        var kind = String(a.kind || ''), no = normNo(kind, a.number);
        if (!KINDN[kind]) return { error: 'סוג לא מוכר' };
        if (kind === 'po' && window.KlilPurchase && window.KlilPurchase._agentLoad) await window.KlilPurchase._agentLoad();
        if (!findDoc(kind, no)) return { error: KINDN[kind] + ' לא נמצאה: ' + no };
        say('card', '<div class="ka-card"><b>' + esc(KINDN[kind]) + ' ' + esc(no) + '</b><div class="ka-note">נפתח במסך ההדפסה של אסקור, עם "הדפס / שמור PDF".</div>' +
            '<button type="button" class="ka-ok" onclick="KlilAgent._print(\'' + esc(kind) + '\',\'' + esc(no) + '\')">פתח להדפסה</button></div>');
        return { ok: true, note: 'כפתור "פתח להדפסה" הוצג למנהל. הוא לוחץ עליו בעצמו.' };
    };
    function printDoc(kind, no) {
        var d = findDoc(kind, no);
        if (!d) { say('sys', 'לא נמצא: ' + esc(no)); return; }
        try {
            if (kind === 'po') { window.KlilPurchase.print(no); return; }
            if (kind === 'quote') { if (!window.KlilQuotes._agentPrint(no)) say('sys', 'לא נפתח. אולי הדפדפן חסם חלון חדש.'); return; }
            if (typeof window.klilBuildOrderPrintHtml !== 'function') { say('sys', 'מסך ההדפסה של ההזמנות לא נטען.'); return; }
            var w = window.open('', '_blank');
            if (!w) { say('sys', 'הדפדפן חסם חלון חדש. אפשר חלונות קופצים לאתר.'); return; }
            w.document.open(); w.document.write(window.klilBuildOrderPrintHtml(d)); w.document.close();
        } catch (e) { say('sys', 'לא הצלחתי לפתוח: ' + esc(e && e.message || e)); }
    }

    // ---------- הכנות: מחכות ללחיצה של המנהל ----------
    var PREPARE = { prepare_quote: 'הצעת מחיר', prepare_po: 'הזמנת רכש' };
    function prepareCard(name, input) {
        var lines = (input.lines || []).map(function (l) {
            return '<li>' + esc(l.profile) + ' × ' + esc(l.qty) + (l.length ? ', ' + esc(l.length) + ' מ׳' : '') + (l.color ? ', ' + esc(l.color) : '') + '</li>';
        }).join('');
        var head = name === 'prepare_quote' ? 'לקוח: ' + esc(input.customer || '') : 'ספק: ' + esc(input.supplier || '') + (input.customer_order_number ? ' · להזמנה ' + esc(input.customer_order_number) : ' · למלאי');
        return '<div class="ka-card"><b>הכנת ' + PREPARE[name] + '</b><div>' + head + '</div><ul>' + lines + '</ul>' +
            '<div class="ka-note">נפתחת טיוטה על המסך. שום דבר לא נשמר עד שתלחץ שמור בעצמך.</div>' +
            '<button type="button" class="ka-ok" onclick="KlilAgent._decide(true)">פתח טיוטה</button> ' +
            '<button type="button" class="ka-no" onclick="KlilAgent._decide(false)">בטל</button></div>';
    }
    function runPrepare(name, input) {
        if (name === 'prepare_quote') {
            var KQ = window.KlilQuotes; if (!KQ || !KQ._agentFill) return { error: 'מסך ההצעות לא נטען' };
            return KQ._agentFill(input);
        }
        var KP = window.KlilPurchase; if (!KP || !KP._agentFill) return { error: 'מסך הרכש לא נטען' };
        return KP._agentLoad().then(function () { return KP._agentFill(input); });
    }

    // ---------- שיחה ----------
    async function callServer() {
        var c = client(); if (!c || !c.functions) return { ok: false, reason: 'no_client' };
        try {
            var r = await c.functions.invoke(FN, { body: { token: token(), messages: st.msgs, sticky: st.sticky } });
            if (r.error) return { ok: false, reason: 'server', detail: String(r.error.message || r.error) };
            return r.data || { ok: false, reason: 'empty' };
        } catch (e) { return { ok: false, reason: 'server', detail: String(e && e.message || e) }; }
    }
    function reasonText(r) {
        var m = { cap: 'הגעתי לתקרת ההוצאה' + (r.caps ? ' (' + r.caps.day + '$ ביום, ' + r.caps.month + '$ בחודש)' : '') + '. נמשיך מחר, או שתעלה את התקרה.',
                  not_admin: 'הסוכן פתוח רק למנהל מחובר. צריך להתחבר מחדש.', rate_limit: 'יותר מדי בקשות ברגע. נסה שוב בעוד דקה.',
                  bad_key: 'המפתח בשרת לא תקין.', too_long: 'השיחה ארוכה מדי. לחץ "שיחה חדשה".', no_client: 'אין חיבור לשרת.' };
        return m[r.reason] || ('תקלה בשרת' + (r.detail ? ': ' + r.detail : ''));
    }
    function say(role, html) { st.view.push({ role: role, html: html }); render(); }
    function textOf(content) {
        return (content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('\n').trim();
    }

    async function send(text) {
        text = String(text || '').trim();
        if (!text || st.busy) return;
        if (st.pending) { say('sys', 'קודם צריך להחליט על הטיוטה שמחכה למעלה.'); return; }
        st.msgs.push({ role: 'user', content: text });
        say('user', esc(text));
        logAct('ask', text, null);
        await loop(0);
    }
    async function loop(round) {
        st.busy = true; render();
        var r = await callServer();
        st.busy = false;
        if (!r || !r.ok) { say('sys', esc(reasonText(r || {}))); st.msgs.pop(); render(); return; }
        st.spent = r.spent; st.caps = r.caps; if (r.sticky) st.sticky = r.sticky;
        st.msgs.push({ role: 'assistant', content: r.content });
        var t = textOf(r.content);
        if (t) say('bot', esc(t).replace(/\n/g, '<br>'));
        if (r.stop_reason === 'refusal') { say('sys', 'הבקשה נדחתה. נסה לנסח אחרת.'); return; }
        if (r.stop_reason !== 'tool_use') { render(); return; }
        if (round >= MAX_ROUNDS) { say('sys', 'עצרתי אחרי ' + MAX_ROUNDS + ' צעדים. אפשר להמשיך בהודעה חדשה.'); dropOpenTools(); return; }
        var uses = (r.content || []).filter(function (b) { return b.type === 'tool_use'; });
        var results = [];
        for (var i = 0; i < uses.length; i++) {
            var u = uses[i];
            if (PREPARE[u.name]) {
                var ok = await ask(u.name, u.input || {});
                var inp = u.input || {}, who = u.name === 'prepare_quote' ? 'לקוח: ' + (inp.customer || '') : 'ספק: ' + (inp.supplier || '') + (inp.customer_order_number ? ', להזמנה ' + inp.customer_order_number : '');
                var res = ok ? await runPrepare(u.name, inp) : { declined: true, note: 'המנהל ביטל, לא נפתחה טיוטה' };
                logAct(ok ? (u.name === 'prepare_quote' ? 'draft_quote' : 'draft_po') : 'declined',
                    (ok ? 'נפתחה טיוטת ' : 'בוטלה טיוטת ') + PREPARE[u.name] + ' · ' + who + ' · ' + linesText(inp.lines),
                    ok && res && res.missing && res.missing.length ? { missing: res.missing } : null);
                if (ok && res && res.ok) {
                    var btn = u.name === 'prepare_quote' ? '"💾 שמור הצעה" (ולהזמנה: "✅ אשר והפוך להזמנה")' : '"✅ פתח הזמנת רכש"';
                    say('sys', 'הטיוטה פתוחה במסך הרגיל. סגרתי את חלון הסוכן כדי שתראה אותה. לשמירה: ' + btn + '.' + (res.missing && res.missing.length ? ' לא נמצאו: ' + esc(res.missing.join(', ')) : ''));
                    st.open = false; render();
                    try { window.scrollTo(0, 0); } catch (e) {}
                } else if (ok) say('sys', 'הטיוטה לא נפתחה: ' + esc((res && (res.reason || res.error)) || 'סיבה לא ידועה'));
                results.push({ type: 'tool_result', tool_use_id: u.id, content: cut(res) });
                continue;
            }
            var fn = TOOLS[u.name], out;
            try { out = fn ? await fn(u.input || {}) : { error: 'כלי לא מוכר' }; } catch (e) { out = { error: String(e && e.message || e) }; }
            results.push({ type: 'tool_result', tool_use_id: u.id, content: cut(out), is_error: !!(out && out.error) });
        }
        st.msgs.push({ role: 'user', content: results });
        await loop(round + 1);
    }
    function dropOpenTools() {
        var last = st.msgs[st.msgs.length - 1];
        if (last && last.role === 'assistant' && (last.content || []).some(function (b) { return b.type === 'tool_use'; })) {
            st.msgs.push({ role: 'user', content: (last.content || []).filter(function (b) { return b.type === 'tool_use'; }).map(function (b) {
                return { type: 'tool_result', tool_use_id: b.id, content: 'נעצר', is_error: true };
            }) });
        }
    }
    function ask(name, input) {
        return new Promise(function (resolve) {
            st.pending = { resolve: resolve };
            say('card', prepareCard(name, input));
        });
    }
    function decide(yes) {
        var p = st.pending; if (!p) return;
        st.pending = null;
        st.view = st.view.map(function (v) { return v.role === 'card' && !v.done ? { role: 'card', done: true, html: v.html.replace(/<button[\s\S]*?<\/button>/g, '') + '<div class="ka-note">' + (yes ? 'נפתחה טיוטה' : 'בוטל') + '</div>' } : v; });
        render();
        p.resolve(!!yes);
    }
    function reset() {
        if (st.busy) return;
        if (st.pending) decide(false);
        st.msgs = []; st.view = []; st.sticky = ''; render();
    }

    // ---------- תצוגה ----------
    function ensureDom() {
        if (document.getElementById('klilAgentBox')) return;
        var css = document.createElement('style');
        css.textContent = '#klilAgentBtn{cursor:pointer}' +
            '#klilAgentBox{position:fixed;left:16px;top:70px;z-index:100051;width:min(420px,calc(100vw - 32px));height:min(620px,calc(100vh - 90px));background:#fff;border:1px solid #c8d3e6;border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.25);display:none;flex-direction:column;direction:rtl;font-size:14px}' +
            '#klilAgentBox .ka-top{background:#002060;color:#fff;padding:8px 12px;border-radius:12px 12px 0 0;display:flex;gap:8px;align-items:center}' +
            '#klilAgentBox .ka-top b{flex:1}#klilAgentBox .ka-top button{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.5);border-radius:6px;padding:2px 8px;cursor:pointer}' +
            '#klilAgentBox .ka-log{flex:1;overflow:auto;padding:10px;display:flex;flex-direction:column;gap:8px;background:#f6f8fc}' +
            '#klilAgentBox .ka-m{max-width:88%;padding:8px 10px;border-radius:10px;line-height:1.45;white-space:normal;word-break:break-word}' +
            '#klilAgentBox .ka-user{align-self:flex-start;background:#002060;color:#fff}#klilAgentBox .ka-bot{align-self:flex-end;background:#fff;border:1px solid #dde4f0}' +
            '#klilAgentBox .ka-sys{align-self:center;color:#555;font-size:12.5px;background:transparent}' +
            '#klilAgentBox .ka-card{align-self:stretch;background:#fff8e6;border:1px solid #e6c766;border-radius:10px;padding:8px 10px}#klilAgentBox .ka-card ul{margin:6px 0;padding-right:18px}' +
            '#klilAgentBox .ka-note{font-size:12.5px;color:#555;margin:4px 0}#klilAgentBox .ka-ok{background:#002060;color:#fff;border:0;border-radius:6px;padding:5px 12px;cursor:pointer}' +
            '#klilAgentBox .ka-no{background:#fff;border:1px solid #999;border-radius:6px;padding:5px 12px;cursor:pointer}' +
            '#klilAgentBox .ka-in{display:flex;gap:6px;padding:8px;border-top:1px solid #dde4f0}#klilAgentBox textarea{flex:1;resize:none;height:44px;border:1px solid #c8d3e6;border-radius:8px;padding:6px;font:inherit}' +
            '#klilAgentBox .ka-send{background:#002060;color:#fff;border:0;border-radius:8px;padding:0 14px;cursor:pointer}' +
            '#klilAgentBox .ka-j{background:#fff;border:1px solid #dde4f0;border-radius:8px;padding:6px 8px;font-size:13px}#klilAgentBox .ka-jt{color:#555;font-size:12px}' +
            '#klilAgentBox .ka-cost{font-size:12px;opacity:.85}@media print{#klilAgentBtn,#klilAgentBox{display:none!important}}';
        document.head.appendChild(css);
        // 23.12 (יורם): הכפתור יושב בשורה העליונה של מסך הניהול, ליד שאר הכפתורים, ולא מכסה כלום
        var b = document.createElement('button');
        b.id = 'klilAgentBtn'; b.type = 'button'; b.textContent = '🤖 סוכן'; b.className = 'mgr-header-quick-btn';
        b.onclick = function () { st.open = !st.open; render(); };
        btnEl = b; placeBtn(b);
        var box = document.createElement('div');
        box.id = 'klilAgentBox';
        box.innerHTML = '<div class="ka-top"><b>🤖 סוכן אסקור</b><span class="ka-cost" id="klilAgentCost"></span>' +
            '<button type="button" onclick="KlilAgent.journal()">יומן</button><button type="button" onclick="KlilAgent.reset()">שיחה חדשה</button><button type="button" onclick="KlilAgent.toggle(false)">✕</button></div>' +
            '<div class="ka-log" id="klilAgentLog"></div>' +
            '<div class="ka-in"><textarea id="klilAgentIn" placeholder="מה לעשות? למשל: תכין הצעה לדוקה בע״מ, 20 מוטות KGP1044 לבן"></textarea>' +
            '<button type="button" class="ka-send" id="klilAgentSend">שלח</button></div>';
        document.body.appendChild(box);
        var inp = document.getElementById('klilAgentIn');
        document.getElementById('klilAgentSend').onclick = function () { var v = inp.value; inp.value = ''; send(v); };
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); var v = inp.value; inp.value = ''; send(v); } });
    }
    var KIND = { ask: 'בקשה', draft_quote: 'נפתחה טיוטת הצעה', draft_po: 'נפתחה טיוטת רכש', declined: 'בוטל', saved_quote: 'נשמרה הצעה', saved_po: 'נשמרה הזמנת רכש' };
    async function journal() {
        if (st.journal) { st.journal = null; render(); return; }
        st.journal = { loading: true, rows: [] }; render();
        var c = client(), r = null;
        try { r = c ? (await c.rpc('klil_agent_log_list', { p_token: token(), p_limit: 200 })).data : null; } catch (e) {}
        st.journal = r && r.ok ? { rows: r.rows || [] } : { error: 'לא הצלחתי לטעון את היומן' };
        render();
    }
    function journalHtml() {
        var j = st.journal;
        if (j.loading) return '<div class="ka-m ka-sys">טוען יומן...</div>';
        if (j.error) return '<div class="ka-m ka-sys">' + esc(j.error) + '</div>';
        if (!j.rows.length) return '<div class="ka-m ka-sys">היומן ריק עדיין.</div>';
        return '<div class="ka-m ka-sys">יומן פעולות הסוכן. לחץ "יומן" שוב כדי לחזור לשיחה.</div>' + j.rows.map(function (x) {
            var d = new Date(x.at), t = isNaN(d) ? '' : d.toLocaleString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
            var miss = x.detail && x.detail.missing ? ' · לא נמצאו: ' + x.detail.missing.join(', ') : '';
            return '<div class="ka-j"><span class="ka-jt">' + esc(t) + ' · ' + esc(x.admin || '') + ' · ' + esc(KIND[x.kind] || x.kind) + '</span><div>' + esc(x.text || '') + esc(miss) + '</div></div>';
        }).join('');
    }
    var btnEl = null;
    function placeBtn(b) {
        b = b || btnEl; if (!b) return;
        var anchor = document.getElementById('headerQuickBtnAdmins') || document.getElementById('headerQuickBtnPrices');
        if (anchor && anchor.parentNode && b.parentNode !== anchor.parentNode) anchor.parentNode.insertBefore(b, anchor);
        else if (!anchor && !b.parentNode) { b.style.display = 'none'; document.body.appendChild(b); }
    }
    function render() {
        ensureDom(); placeBtn();
        var vis = adminVisible();
        var b = btnEl, box = document.getElementById('klilAgentBox');
        b.style.display = vis && b.parentNode !== document.body ? '' : 'none';
        box.style.display = vis && st.open ? 'flex' : 'none';
        if (!vis || !st.open) return;
        var log = document.getElementById('klilAgentLog');
        if (st.journal) { log.innerHTML = journalHtml(); log.scrollTop = 0; document.getElementById('klilAgentSend').disabled = true; return; }
        var h = st.view.length ? '' : '<div class="ka-m ka-sys">אני רואה את הקטלוג, הלקוחות, ההזמנות, הצעות המחיר, הרכש והמלאי. אני מכין טיוטות, ושום דבר לא נשמר בלי שתלחץ שמור.</div>';
        st.view.forEach(function (v) { h += v.role === 'card' ? v.html : '<div class="ka-m ka-' + v.role + '">' + v.html + '</div>'; });
        if (st.busy) h += '<div class="ka-m ka-sys">חושב...</div>';
        log.innerHTML = h;
        log.scrollTop = log.scrollHeight;
        var c = document.getElementById('klilAgentCost');
        c.textContent = st.spent ? 'היום ' + st.spent.day.toFixed(2) + '$ · החודש ' + st.spent.month.toFixed(2) + '$' : '';
        document.getElementById('klilAgentSend').disabled = st.busy;
    }
    // הכפתור מופיע ונעלם עם מסך הניהול
    setInterval(function () { try { var b = btnEl; if (!b || !document.body.contains(b) || !document.getElementById('headerQuickBtnAdmins') || b.parentNode === document.body || (b.style.display !== 'none') !== adminVisible()) render(); } catch (e) {} }, 1500);

    window.KlilAgent = {
        __init: true,
        toggle: function (v) { st.open = v == null ? !st.open : !!v; render(); },
        journal: journal,
        _log: logAct,
        reset: reset,
        send: send,
        _decide: decide,
        _print: printDoc,
        _tools: TOOLS,
        _state: function () { return st; }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render); else render();
})(window, document);
