// הפקת קטלוג פרופילים מאויר (כולל מק"ט, שרטוט, משקל ו-QR לכל פרופיל) להדפסה ושמירה כ-PDF
(function() {
    if (window.__klilCatalogModalLoaded) return;
    window.__klilCatalogModalLoaded = true;

    function ensureCatalogModalDOM() {
        if (document.getElementById('catalogModalOverlay')) return;
        const overlay = document.createElement('div');
        overlay.id = 'catalogModalOverlay';
        overlay.className = 'mgr-modal-overlay';
        overlay.style.display = 'none';
        overlay.style.zIndex = '6000';
        overlay.onclick = function(e) { if (e.target === overlay) closeCatalogModal(); };
        overlay.innerHTML = `
            <div class="mgr-modal" style="width:94vw; max-width:1080px; max-height:92vh; display:flex; flex-direction:column;">
                <div class="mgr-modal-header">
                    <span>📘 הפקת קטלוג פרופילים מלא (כולל שרטוט, מק״ט, משקל ו-QR לכל פרופיל)</span>
                    <div style="display:flex; gap:8px; align-items:center;">
                        <button type="button" onclick="printCatalogToPdf()" style="background:#27ae60; color:#fff; border:none; padding:7px 14px; border-radius:6px; font-weight:bold; cursor:pointer; font-size:0.9rem;">🖨️ הדפס / שמור קטלוג כ-PDF</button>
                        <button type="button" onclick="closeCatalogModal()" style="background:#475569; color:#fff; border:none; padding:6px 14px; border-radius:6px; font-weight:bold; cursor:pointer; font-size:0.88rem;">🔙 חזור לחלון הקודם</button>
                        <button type="button" class="excel-modal-close" onclick="closeCatalogModal()">✕</button>
                    </div>
                </div>
                <div style="padding:10px 18px; background:#f8fafc; border-bottom:1px solid #cbd5e1; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                    <input type="text" id="catalogSearchFilter" placeholder="🔍 סנן פרופילים בקטלוג לפי שם, מק״ט או קטגוריה..." oninput="renderCatalogPreviewBody()" style="flex:1; min-width:240px; padding:8px 12px; border:1px solid #002060; border-radius:8px;">
                    <label style="display:flex; align-items:center; gap:6px; font-size:0.88rem; font-weight:bold; color:#002060; cursor:pointer;">
                        <input type="checkbox" id="catalogShowQrToggle" checked onchange="renderCatalogPreviewBody()">
                        <span>הצג קוד QR לכל פרופיל בקטלוג</span>
                    </label>
                </div>
                <div class="mgr-modal-body" id="catalogModalBody" style="flex:1; overflow-y:auto; padding:18px; background:#fff;"></div>
                <div class="mgr-modal-footer" style="display:flex; justify-content:space-between; align-items:center;">
                    <button type="button" onclick="closeCatalogModal()" style="background:#475569; color:#fff; border:none; padding:9px 18px; border-radius:8px; font-weight:bold; cursor:pointer;">🔙 חזור לחלון הקודם</button>
                    <button type="button" onclick="printCatalogToPdf()" style="background:#002060; color:#fff; border:none; padding:10px 22px; border-radius:8px; font-weight:bold; font-size:0.98rem; cursor:pointer;">🖨️ הדפס / שמור קטלוג מלא כ-PDF</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);
    }

    window.openCatalogModal = function() {
        ensureCatalogModalDOM();
        renderCatalogPreviewBody();
        document.getElementById('catalogModalOverlay').style.display = 'flex';
    };

    window.closeCatalogModal = function() {
        const ov = document.getElementById('catalogModalOverlay');
        if (ov) ov.style.display = 'none';
    };

    window.renderCatalogPreviewBody = function() {
        const body = document.getElementById('catalogModalBody');
        if (!body) return;
        const q = (document.getElementById('catalogSearchFilter')?.value || '').toLowerCase().trim();
        const showQr = document.getElementById('catalogShowQrToggle') ? document.getElementById('catalogShowQrToggle').checked : true;

        let html = '';
        document.querySelectorAll('.category-section').forEach(sec => {
            const catTitle = sec.querySelector('.category-title')?.textContent.trim() || 'כללי';
            let rowsHtml = '';
            sec.querySelectorAll('.item-row').forEach(row => {
                const id = row.dataset.id || '';
                const desc = row.dataset.desc || '';
                const sku = (row.dataset.cat && row.dataset.cat !== 'null') ? row.dataset.cat : '';
                const weight = row.dataset.weight || '';
                const barcode = typeof window.getProfileBarcodeCode === 'function' ? window.getProfileBarcodeCode(id, sku) : (sku || ('KLIL-P' + id));
                if (q && !(`${id} ${desc} ${sku} ${barcode} ${catTitle}`.toLowerCase().includes(q))) return;

                const imgEl = row.querySelector('.item-img');
                const imgSrc = imgEl ? imgEl.src : '';
                const qrSvgUri = (showQr && typeof window.generateQrSvgDataUri === 'function')
                    ? window.generateQrSvgDataUri(barcode, 56)
                    : '';

                rowsHtml += `
                    <tr>
                        <td style="font-weight:bold;">${id}</td>
                        <td>${imgSrc ? `<img src="${imgSrc}" style="width:52px;height:52px;object-fit:contain;">` : '-'}</td>
                        <td style="font-weight:bold; color:#002060;">${sku || '<span style="color:#94a3b8;">ללא מק״ט</span>'}</td>
                        <td style="text-align:right; font-weight:bold;">${desc}</td>
                        <td>${(!isNaN(parseFloat(weight)) && parseFloat(weight) > 0) ? parseFloat(weight) + ' ק״ג ל-6 מ׳' : 'מכירה לפי יחידה'}</td>
                        ${showQr ? `<td style="text-align:center;">${qrSvgUri ? `<img src="${qrSvgUri}" style="width:52px;height:52px;display:block;margin:0 auto;"><div style="font-size:0.7rem;color:#334155;font-family:monospace;">${barcode}</div>` : barcode}</td>` : ''}
                    </tr>
                `;
            });
            if (rowsHtml) {
                html += `
                    <h3 style="background:#D9E1F2; color:#002060; padding:8px 12px; border-radius:6px; margin:16px 0 8px 0;">${catTitle}</h3>
                    <table class="excel-sheet-table" style="margin-bottom:14px;">
                        <thead>
                            <tr>
                                <th style="width:50px;">#</th>
                                <th style="width:70px;">שרטוט</th>
                                <th style="width:120px;">מק״ט</th>
                                <th>תיאור פרופיל</th>
                                <th style="width:130px;">משקל</th>
                                ${showQr ? '<th style="width:95px;">QR פרופיל</th>' : ''}
                            </tr>
                        </thead>
                        <tbody>${rowsHtml}</tbody>
                    </table>
                `;
            }
        });
        body.innerHTML = html || '<div style="text-align:center;padding:30px;color:#64748b;">לא נמצאו פרופילים התואמים לחיפוש.</div>';
    };

    window.printCatalogToPdf = function() {
        const body = document.getElementById('catalogModalBody');
        if (!body) return;
        const printWin = window.open('', '_blank', 'width=1000,height=800');
        if (!printWin) { alert('נא לאפשר חלונות קופצים בדפדפן.'); return; }
        printWin.document.write('<html dir="rtl" lang="he"><head><title>קטלוג פרופילים - קליל גולן</title>');
        printWin.document.write('<style>body{font-family:Tahoma,sans-serif;padding:20px;direction:rtl;}table{width:100%;border-collapse:collapse;margin-bottom:18px;}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:center;font-size:0.88rem;}th{background:#002060;color:#fff;}h3{background:#D9E1F2;color:#002060;padding:8px 12px;border-radius:4px;}</style></head><body>');
        printWin.document.write('<h1 style="color:#002060;text-align:center;margin-bottom:12px;">קליל גולן - קטלוג פרופילים וברקודי QR</h1>');
        printWin.document.write(body.innerHTML);
        printWin.document.write('</bo' + 'dy></ht' + 'ml>');
        printWin.document.close();
        printWin.focus();
        setTimeout(() => { printWin.print(); printWin.close(); }, 500);
    };
})();
