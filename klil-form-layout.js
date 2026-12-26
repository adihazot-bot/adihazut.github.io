/* 21.12 (יורם): "אין סדר בחלון הזה". סידור חלון הוספת/עריכת פרופיל בקבוצות עם כותרות.
   רק פריסה: השדות עצמם עוברים למקום אחר בתוך אותו טופס, בלי לשנות שום לוגיקה או נעילה. */
(function () {
    'use strict';
    function field(id) { var el = document.getElementById(id); return el ? el.closest('.mgr-field') : null; }
    function css() {
        if (document.getElementById('klilFormLayCss')) return;
        var s = document.createElement('style'); s.id = 'klilFormLayCss';
        s.textContent = '#mgrTabForm .kfl-sec{border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px 12px;margin-bottom:12px;background:#fff}' +
            '#mgrTabForm .kfl-sec>h4{margin:0 0 10px;color:#002060;font-size:0.95rem}' +
            '#mgrTabForm .kfl-sec>.kfl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;align-items:start}' +
            '#mgrTabForm .kfl-sec.kfl-img>.kfl-grid{grid-template-columns:repeat(auto-fit,minmax(300px,1fr))}' +
            '#mgrTabForm .kfl-sec .mgr-field{min-width:0}' +
            '#mgrTabForm .kfl-sec input[type="file"]{min-width:0;width:100%;max-width:100%;box-sizing:border-box;font-size:0.82rem}' +
            '#mgrTabForm .kfl-unit label{margin-top:0!important}#mgrTabForm .kfl-hint{font-size:0.78rem;color:#64748b;margin-top:4px;font-weight:normal}';
        document.head.appendChild(s);
    }
    function lay() {
        var grid = document.querySelector('#mgrTabForm .mgr-form-grid');
        if (!grid) return false;
        if (grid.__klilLay) return true;
        if (!field('mgrFieldId') || !field('mgrFieldDesc')) return false;
        css();
        var sec = function (title, cls) {
            var d = document.createElement('div'); d.className = 'kfl-sec' + (cls ? ' ' + cls : '');
            d.innerHTML = '<h4>' + title + '</h4><div class="kfl-grid"></div>';
            return d;
        };
        var sDet = sec('פרטי הפרופיל'), sW = sec('משקל ומכירה'), sImg = sec('תמונות', 'kfl-img');
        var put = function (s, id) { var f = field(id); if (f && !f.__kflMoved) { f.__kflMoved = true; s.querySelector('.kfl-grid').appendChild(f); } return f; };
        ['mgrFieldId', 'mgrFieldSku', 'mgrFieldDesc', 'mgrFieldCategory', 'mgrFieldDivision', 'mgrFieldSeries'].forEach(function (id) { put(sDet, id); });
        put(sW, 'mgrFieldWeight');
        var u = put(sW, 'mgrFieldUnitSale');
        if (u) {
            u.classList.add('kfl-unit'); u.style.justifyContent = 'flex-start';
            var lab = document.createElement('label'); lab.textContent = 'אופן מכירה'; u.insertBefore(lab, u.firstChild);
            var hint = document.createElement('div'); hint.className = 'kfl-hint'; hint.textContent = 'מסמנים רק לפריט שנמכר ביחידות ולא לפי משקל, למשל אביזר.'; u.appendChild(hint);
        }
        put(sImg, 'mgrFieldImgFile'); put(sImg, 'mgrFieldDimImgFile');
        // כל שדה אחר שנשאר בטופס (או שמודול אחר הוסיף) עובר לקבוצת הפרטים, כדי ששום דבר לא ייעלם
        Array.prototype.slice.call(grid.children).forEach(function (c) { if (c.classList && c.classList.contains('mgr-field')) { c.__kflMoved = true; sDet.querySelector('.kfl-grid').appendChild(c); } });
        grid.style.display = 'block';
        grid.appendChild(sDet); grid.appendChild(sW); grid.appendChild(sImg);
        grid.__klilLay = true;
        return true;
    }
    // 21.12 (יורם): סטטוס פעיל / לא פעיל בחלון העריכה. לא פעיל = נסתר. משתמש באותה פעולה של "סמן כלא פעיל" ברשימה
    function curId() { var o = document.getElementById('mgrEditOriginalId'); return o && o.value.trim() ? o.value.trim() : ''; }
    function statusField() {
        var host = document.querySelector('#mgrTabForm .kfl-sec .kfl-grid');
        if (!host) return null;
        var f = document.getElementById('kflActiveWrap');
        if (!f) {
            f = document.createElement('div'); f.className = 'mgr-field'; f.id = 'kflActiveWrap';
            f.innerHTML = '<label>סטטוס</label><select id="kflActive" style="font-weight:bold"><option value="1">🟢 פעיל</option><option value="0">⏸️ לא פעיל (נסתר)</option></select>' +
                '<div class="kfl-hint">לא פעיל: נסתר מהלקוחות ולא מוצע בהצעות ובהזמנות חדשות. נשאר בהזמנות קיימות, בהזמנות רכש ובמלאי. נשמר מיד.</div>';
            host.insertBefore(f, host.firstChild);
            f.querySelector('select').addEventListener('change', onStatus);
        }
        return f;
    }
    function refreshStatus() {
        var f = statusField(); if (!f) return;
        var cs = window.KlilCatalogSync, id = curId(), title = document.getElementById('mgrFormTitle');
        var editing = !!id && title && /^(?:✏️\s*)?עריכת פרופיל/.test(title.textContent.trim());
        var ok = editing && cs && cs.setActive && cs.isInactive && (!cs.canManage || cs.canManage());
        f.style.display = ok ? '' : 'none';
        if (ok) { var sel = f.querySelector('select'); sel.value = cs.isInactive(id) ? '0' : '1'; sel.style.color = sel.value === '1' ? '#15803d' : '#b45309'; }
    }
    async function onStatus(e) {
        var sel = e.target, cs = window.KlilCatalogSync, id = curId(); if (!cs || !id) return;
        var active = sel.value === '1';
        var no = window.klilProfileNo ? window.klilProfileNo(id) : id, desc = (document.getElementById('mgrFieldDesc') || {}).value || '';
        var name = no + (desc ? ' · ' + desc : '');
        var q = active ? 'להחזיר את הפרופיל ' + name + ' לפעיל? הוא יחזור להופיע ללקוחות ובהזמנות חדשות.'
            : 'לסמן את הפרופיל ' + name + ' כלא פעיל?\nהוא ייעלם מהלקוחות ולא יוצע בהצעות ובהזמנות חדשות.\nהוא נשאר בהזמנות קיימות, בהזמנות רכש ובמלאי.';
        if (!window.confirm(q)) { refreshStatus(); return; }
        sel.disabled = true;
        try { await cs.setActive(id, active); } finally { sel.disabled = false; refreshStatus(); }
    }
    var obsOn = false;
    function watchTitle() {
        var t = document.getElementById('mgrFormTitle'); if (!t || obsOn) return;
        obsOn = true; new MutationObserver(function () { setTimeout(refreshStatus, 50); }).observe(t, { childList: true, characterData: true, subtree: true });
        refreshStatus();
    }
    // שדות שנוספים אחר כך (תחום/סדרה נוספים ליד הקטגוריה) נכנסים לבד לקבוצת הפרטים, כי הם נוספים ליד שדה שכבר שם
    var tries = 0, t = setInterval(function () { if (lay()) { watchTitle(); clearInterval(t); } else if (++tries > 240) clearInterval(t); }, 500);
    window.KlilFormLayout = { lay: lay, refreshStatus: refreshStatus };
})();
