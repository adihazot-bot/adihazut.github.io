/* 21.12 (יורם): סינון בסגנון אקסל בכותרת עמודה. רכיב כללי, אפשר לשים על כל טבלה.
   שימוש: rows = KlilColFilter.apply('שם-טבלה', rows, { key: function (row) { return ['ערך', ...]; } }, rerender);
          בכותרת: KlilColFilter.head('שם-טבלה', 'key', 'כותרת');
   אין בו שמירה בשרת: הסינון חי עד רענון הדף. */
(function () {
    'use strict';
    var F = {};      // table -> key -> { value: true }
    var D = {};      // table -> { rows, cols, rerender }
    var pop = null;  // { t, k, vals: [{ v, n }] }

    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function jsq(s) { return esc(String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")); }
    function vals(t, k, r) { var f = D[t] && D[t].cols[k]; var v = f ? f(r) : []; return (Array.isArray(v) ? v : [v]).map(function (x) { return String(x == null || x === '' ? '(ריק)' : x); }); }
    function sel(t, k) { return F[t] && F[t][k] && Object.keys(F[t][k]).length ? F[t][k] : null; }
    function pass(t, r, except) {
        var m = F[t] || {};
        return Object.keys(m).every(function (k) { var s = sel(t, k); return k === except || !s || vals(t, k, r).some(function (v) { return s[v]; }); });
    }
    function css() {
        if (document.getElementById('klilCfCss')) return;
        var s = document.createElement('style'); s.id = 'klilCfCss';
        s.textContent = '.cf-btn{border:1px solid #cbd5e1;background:#fff;border-radius:6px;padding:0 5px;margin-inline-start:4px;cursor:pointer;font-size:11px;line-height:18px;color:#334155}' +
            '.cf-btn.on{background:#002060;color:#fff;border-color:#002060}' +
            '#klilCfPop{position:fixed;z-index:100100;background:#fff;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.2);padding:8px;min-width:200px;max-width:300px;direction:rtl;font-size:13px}' +
            '#klilCfPop .lst{max-height:280px;overflow:auto;margin:6px 0;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;padding:4px 0}' +
            '#klilCfPop label{display:flex;gap:6px;align-items:center;padding:3px 4px;cursor:pointer;border-radius:6px}#klilCfPop label:hover{background:#f1f5f9}' +
            '#klilCfPop .n{color:#64748b;margin-inline-start:auto;font-size:11px}#klilCfPop .bar{display:flex;gap:6px;justify-content:space-between}' +
            '#klilCfPop .bar button{border:1px solid #cbd5e1;background:#f8fafc;border-radius:6px;padding:3px 8px;cursor:pointer}';
        document.head.appendChild(s);
    }
    function renderPop() {
        var el = document.getElementById('klilCfPop');
        if (!pop) { if (el) el.remove(); return; }
        var btn = document.querySelector('.cf-btn[data-cf="' + pop.t + '|' + pop.k + '"]');
        if (!btn) { pop = null; if (el) el.remove(); return; }
        if (!el) { el = document.createElement('div'); el.id = 'klilCfPop'; document.body.appendChild(el); }
        var s = sel(pop.t, pop.k) || {};
        el.innerHTML = '<div><b>סינון</b></div><div class="lst">' + (pop.vals.length ? pop.vals.map(function (x, i) {
            return '<label><input type="checkbox"' + (s[x.v] ? ' checked' : '') + ' onchange="KlilColFilter.toggle(' + i + ')"> <span>' + esc(x.v) + '</span><span class="n">' + x.n + '</span></label>';
        }).join('') : '<div style="color:#64748b;padding:4px">אין ערכים</div>') + '</div>' +
            '<div class="bar"><button type="button" onclick="KlilColFilter.clear()">נקה סינון</button><button type="button" onclick="KlilColFilter.close()">סגור</button></div>';
        var r = btn.getBoundingClientRect(), w = el.offsetWidth || 220, h = el.offsetHeight || 300;
        var left = Math.min(Math.max(8, r.right - w), (window.innerWidth || 1200) - w - 8), top = r.bottom + 4;
        if (top + h > (window.innerHeight || 800) - 8) top = Math.max(8, r.top - h - 4);
        el.style.left = left + 'px'; el.style.top = top + 'px';
    }
    function rebuild() {
        if (!pop) return;
        var d = D[pop.t]; if (!d) return;
        var cnt = {};
        d.rows.forEach(function (r) { if (!pass(pop.t, r, pop.k)) return; vals(pop.t, pop.k, r).forEach(function (v) { cnt[v] = (cnt[v] || 0) + 1; }); });
        var s = sel(pop.t, pop.k) || {};
        Object.keys(s).forEach(function (v) { if (!(v in cnt)) cnt[v] = 0; }); // ערך מסומן נשאר ברשימה גם כשאין לו שורות
        pop.vals = Object.keys(cnt).sort(function (a, b) { return a.localeCompare(b, 'he', { numeric: true }); }).map(function (v) { return { v: v, n: cnt[v] }; });
    }
    function changed(t) { var d = D[t]; if (d && d.rerender) { try { d.rerender(); } catch (e) {} } rebuild(); renderPop(); }
    document.addEventListener('mousedown', function (e) {
        if (!pop) return;
        var el = document.getElementById('klilCfPop');
        if (el && el.contains(e.target)) return;
        if (e.target && e.target.classList && e.target.classList.contains('cf-btn')) return;
        pop = null; renderPop();
    }, true);
    document.addEventListener('keydown', function (e) { if (pop && e.key === 'Escape') { pop = null; renderPop(); } });

    window.KlilColFilter = {
        apply: function (t, rows, cols, rerender) {
            css(); D[t] = { rows: rows.slice(), cols: cols, rerender: rerender };
            if (pop && pop.t === t) setTimeout(function () { rebuild(); renderPop(); }, 0);
            return rows.filter(function (r) { return pass(t, r, null); });
        },
        head: function (t, k, label) {
            var on = !!sel(t, k);
            return esc(label) + '<button type="button" class="cf-btn' + (on ? ' on' : '') + '" data-cf="' + esc(t + '|' + k) + '" title="סינון" onclick="KlilColFilter.open(\'' + jsq(t) + '\',\'' + jsq(k) + '\')">' + (on ? '▼' : '▾') + '</button>';
        },
        active: function (t) { return Object.keys(F[t] || {}).filter(function (k) { return sel(t, k); }).length; },
        open: function (t, k) {
            if (pop && pop.t === t && pop.k === k) { pop = null; renderPop(); return; }
            pop = { t: t, k: k, vals: [] }; rebuild(); renderPop();
        },
        toggle: function (i) {
            if (!pop || !pop.vals[i]) return;
            var t = pop.t, k = pop.k, v = pop.vals[i].v;
            F[t] = F[t] || {}; F[t][k] = F[t][k] || {};
            if (F[t][k][v]) delete F[t][k][v]; else F[t][k][v] = true;
            changed(t);
        },
        clear: function () { if (!pop) return; var t = pop.t; if (F[t]) delete F[t][pop.k]; changed(t); },
        clearAll: function (t) { delete F[t]; changed(t); },
        reset: function (t) { delete F[t]; if (pop && pop.t === t) { pop = null; renderPop(); } }, // בלי ציור מחדש, כשעוזבים את המסך
        close: function () { pop = null; renderPop(); }
    };
})();
