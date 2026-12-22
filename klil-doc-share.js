/* klil-doc-share.js — מסך שליחת PDF מהטלפון (יורם 22.12: "אין לי מחשב כרגע... זה לא צריך להיות כזה קשה").
   מחפשים הזמנת רכש או הזמנת לקוח, לוחצים "הכן PDF", ואז "שתף" (וואטסאפ / מייל דרך תפריט השיתוף של הטלפון) או "שמור".
   ה-PDF נבנה מאותו מסמך של אסקור כמו ההדפסה וכפתור "⬇️ PDF". לא משנה נתונים.
   ביטול: להסיר את שורת הסקריפט מ-index.html ואת פריט התפריט "📤 שלח PDF (טלפון)". */
(function () {
    'use strict';
    if (window.KlilDocShare) return;
    var st = { tab: 'po', q: '', ready: {} };

    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function jsq(s) { return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'"); }
    function norm(s) { return String(s || '').toLowerCase().replace(/[\s\-_]/g, ''); }
    function safeName(s) { return String(s || '').replace(/[^\w\u0590-\u05FF-]+/g, '_'); }
    function toastMsg(m, t) { if (typeof window.showToast === 'function') window.showToast(m, t || 'info'); }

    function poRows() {
        var P = window.KlilPurchase; if (!P || !P.poList) return [];
        return P.poList().filter(function (p) { return !p.deleted_at; }).map(function (p) {
            return { key: p.po_number, title: p.po_number, sub: (p.supplier_name || '') + ' · ' + (p.status || ''), when: p.order_date || p.created_at || '' };
        });
    }
    function orderRows() {
        var D = window.KlilOrderDoc; if (!D) return [];
        return D.list().filter(function (o) { return o && o.orderNumber; }).map(function (o) {
            return { key: o.orderNumber, title: o.orderNumber, sub: (o.businessName || o.customerName || '') + (o.status ? ' · ' + o.status : ''), when: o.createdAt || o.date || '' };
        });
    }
    function rows() {
        var list = st.tab === 'po' ? poRows() : orderRows();
        var q = norm(st.q);
        if (q) list = list.filter(function (r) { return norm(r.title + ' ' + r.sub).indexOf(q) >= 0; });
        list.sort(function (a, b) { return String(b.when).localeCompare(String(a.when)) || String(b.title).localeCompare(String(a.title)); });
        return list.slice(0, 40);
    }

    function css() {
        if (document.getElementById('klilDocShareCss')) return;
        var s = document.createElement('style'); s.id = 'klilDocShareCss';
        s.textContent = '#klilDocShare{position:fixed;inset:0;z-index:100000;background:#f1f5f9;direction:rtl;font-family:Arial,Heebo,sans-serif;display:flex;flex-direction:column}' +
            '#klilDocShare .hd{background:#002060;color:#fff;padding:12px 14px;display:flex;align-items:center;gap:10px}' +
            '#klilDocShare .hd h2{margin:0;font-size:19px;flex:1}#klilDocShare .x{background:none;border:0;color:#fff;font-size:26px;line-height:1;padding:4px 8px}' +
            '#klilDocShare .tabs{display:flex;gap:8px;padding:10px 12px 0}#klilDocShare .tabs button{flex:1;padding:12px;font-size:16px;border:2px solid #002060;border-radius:10px;background:#fff;color:#002060}' +
            '#klilDocShare .tabs button.on{background:#002060;color:#fff}' +
            '#klilDocShare .srch{padding:10px 12px}#klilDocShare .srch input{width:100%;box-sizing:border-box;padding:12px;font-size:17px;border:1px solid #94a3b8;border-radius:10px}' +
            '#klilDocShare .list{flex:1;overflow:auto;padding:0 12px 20px}' +
            '#klilDocShare .row{background:#fff;border-radius:12px;padding:12px;margin-bottom:10px;box-shadow:0 1px 3px rgba(0,0,0,.12)}' +
            '#klilDocShare .t{font-weight:bold;font-size:18px;color:#002060}#klilDocShare .s{color:#475569;font-size:14px;margin:2px 0 10px}' +
            '#klilDocShare .acts{display:flex;gap:8px;flex-wrap:wrap}#klilDocShare .acts button{flex:1;min-width:110px;padding:12px;font-size:16px;border-radius:10px;border:0}' +
            '#klilDocShare .mk{background:#002060;color:#fff}#klilDocShare .sh{background:#16a34a;color:#fff}#klilDocShare .sv{background:#e2e8f0;color:#0f172a}' +
            '#klilDocShare .empty{color:#64748b;text-align:center;padding:30px 10px}';
        document.head.appendChild(s);
    }

    function render() {
        var el = document.getElementById('klilDocShare'); if (!el) return;
        var list = rows();
        var h = '<div class="hd"><h2>📤 שליחת PDF</h2><button class="x" aria-label="סגור" onclick="KlilDocShare.close()">✕</button></div>' +
            '<div class="tabs"><button class="' + (st.tab === 'po' ? 'on' : '') + '" onclick="KlilDocShare.tab(\'po\')">הזמנות רכש</button>' +
            '<button class="' + (st.tab === 'ord' ? 'on' : '') + '" onclick="KlilDocShare.tab(\'ord\')">הזמנות לקוח</button></div>' +
            '<div class="srch"><input id="klilDocShareQ" type="search" placeholder="חיפוש לפי מספר, ספק או לקוח" value="' + esc(st.q) + '" oninput="KlilDocShare.search(this.value)"></div><div class="list">';
        if (!list.length) h += '<div class="empty">' + (st.q ? 'לא נמצאו הזמנות לחיפוש הזה.' : 'טוען הזמנות…') + '</div>';
        list.forEach(function (r) {
            var id = st.tab + '|' + r.key, rd = st.ready[id];
            h += '<div class="row"><div class="t">' + esc(r.title) + '</div><div class="s">' + esc(r.sub) + '</div><div class="acts">';
            if (rd === 'busy') h += '<button class="mk" disabled>מכין PDF…</button>';
            else if (rd && rd.file) h += '<button class="sh" onclick="KlilDocShare.share(\'' + jsq(id) + '\')">📤 שתף</button><button class="sv" onclick="KlilDocShare.save(\'' + jsq(id) + '\')">⬇️ שמור</button>';
            else h += '<button class="mk" onclick="KlilDocShare.make(\'' + jsq(st.tab) + '\',\'' + jsq(r.key) + '\')">📄 הכן PDF</button>';
            h += '</div></div>';
        });
        h += '</div>';
        var q = document.activeElement && document.activeElement.id === 'klilDocShareQ', pos = q ? document.activeElement.selectionStart : 0;
        el.innerHTML = h;
        if (q) { var inp = document.getElementById('klilDocShareQ'); inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (e) {} }
    }

    function docFor(tab, key) {
        if (tab === 'po') {
            var P = window.KlilPurchase, po = P && P.poByNumber(key);
            return po ? { html: P.docHtml(po), name: P.poPdfName(po) } : null;
        }
        var D = window.KlilOrderDoc, ord = D && D.list().filter(function (o) { return o.orderNumber === key; })[0];
        return ord ? { html: D.html(ord), name: safeName(ord.orderNumber + '-' + (ord.businessName || '')) + '.pdf' } : null;
    }

    var api = {
        open: function () {
            css();
            if (!document.getElementById('klilDocShare')) {
                var el = document.createElement('div'); el.id = 'klilDocShare'; el.setAttribute('data-klil-nologo', '1');
                document.body.appendChild(el);
            }
            st.ready = {};
            render();
            try { if (window.KlilPurchase && window.KlilPurchase.refresh) Promise.resolve(window.KlilPurchase.refresh()).then(render); } catch (e) {}
            setTimeout(render, 1500);
        },
        close: function () { var el = document.getElementById('klilDocShare'); if (el) el.remove(); st.ready = {}; },
        tab: function (t) { st.tab = t === 'ord' ? 'ord' : 'po'; render(); },
        search: function (v) { st.q = v; render(); },
        make: function (tab, key) {
            var id = tab + '|' + key, d = docFor(tab, key);
            if (!d) { toastMsg('ההזמנה לא נמצאה', 'error'); return; }
            st.ready[id] = 'busy'; render();
            window.KlilPurchase.docToPdf(d.html, d.name, { blob: true, quiet: true }).then(function (blob) {
                if (!blob) { delete st.ready[id]; render(); return; }
                var file;
                try { file = new File([blob], d.name, { type: 'application/pdf' }); } catch (e) { file = blob; file.name = d.name; }
                st.ready[id] = { file: file, name: d.name };
                render();
            });
        },
        // השיתוף בלחיצה נפרדת: הטלפון מאפשר לפתוח את תפריט השיתוף רק מיד אחרי לחיצה
        share: function (id) {
            var rd = st.ready[id]; if (!rd || !rd.file) return;
            var data = { files: [rd.file], title: rd.name };
            if (navigator.canShare && navigator.canShare(data) && navigator.share) {
                navigator.share(data).catch(function (e) { if (e && e.name !== 'AbortError') api.save(id); });
            } else {
                toastMsg('בטלפון הזה אין שיתוף ישיר. הקובץ נשמר, ואפשר לשלוח אותו מהקבצים.', 'info');
                api.save(id);
            }
        },
        save: function (id) {
            var rd = st.ready[id]; if (!rd || !rd.file) return;
            var a = document.createElement('a'); a.href = URL.createObjectURL(rd.file); a.download = rd.name;
            document.body.appendChild(a); a.click();
            setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
        }
    };
    window.KlilDocShare = api;
})();
