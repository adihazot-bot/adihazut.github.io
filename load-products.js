// טעינת מוצרים ותמונות מ-Supabase עם שמירה על עריכות מנהל (klil_golan_profile_edits_v3)
(function() {
  if (window.__klilLoadProductsLoaded) return;
  window.__klilLoadProductsLoaded = true;

  try { localStorage.removeItem('klil_golan_catalog_v1'); } catch (e) {}

  const BASE_IMG_URL = (typeof STORAGE_BASE_URL !== 'undefined' && STORAGE_BASE_URL)
    ? STORAGE_BASE_URL
    : (window.STORAGE_BASE_URL || "https://ovmtaeqstvrmmecyskka.supabase.co/storage/v1/object/public/product-images/");

  function normStr(s) {
    return String(s ?? "").replace(/\s+/g, " ").trim();
  }

  async function cacheImageAsDataUri(url, row) {
    if (!url || url.startsWith('data:')) return;
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) return;
      const blob = await res.blob();
      const reader = new FileReader();
      reader.onloadend = function() {
        if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
          row.dataset.imgDataUri = reader.result;
        }
      };
      reader.readAsDataURL(blob);
    } catch (e) {}
  }

  async function loadProductsFromSupabase() {
    const client = window.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    if (!client) {
      if (typeof window.applySavedProfileEdits === 'function') window.applySavedProfileEdits();
      return;
    }

    try {
      let { data: products, error } = await client.from('products').select('*').is('deleted_at', null);
      if (error) {
        const retryRes = await client.from('products').select('*');
        products = retryRes.data;
        error = retryRes.error;
      }
      if (error || !Array.isArray(products)) {
        if (typeof window.applySavedProfileEdits === 'function') window.applySavedProfileEdits();
        return;
      }

      const matchedIds = new Set();
      const skuCount = {};
      products.forEach(p => {
        const s = normStr(p.product_number).toUpperCase();
        if (s) skuCount[s] = (skuCount[s] || 0) + 1;
      });

      document.querySelectorAll('.item-row').forEach(row => {
        const rowDesc = normStr(row.dataset.desc);
        const rowSku = normStr(row.dataset.cat).toUpperCase();

        let product = products.find(p => !matchedIds.has(p.id) && normStr(p.name) === rowDesc);
        if (!product && rowSku && skuCount[rowSku] === 1) {
          product = products.find(p => !matchedIds.has(p.id) && normStr(p.product_number).toUpperCase() === rowSku);
        }

        if (product) {
          matchedIds.add(product.id);
          row.dataset.supaId = String(product.id);

          if (product.weight_per_6m !== null && product.weight_per_6m !== undefined) {
            row.dataset.weight = Number(product.weight_per_6m) > 0 ? String(product.weight_per_6m) : 'מכירה לפי יחידה';
          }
          if (product.product_number) {
            row.dataset.cat = normStr(product.product_number);
          }
          if (product.name) {
            row.dataset.desc = normStr(product.name);
            const titleEl = row.querySelector('.item-title');
            if (titleEl) titleEl.textContent = `${row.dataset.id}. ${row.dataset.desc}`;
          }
          const metaEl = row.querySelector('.item-meta');
          if (metaEl && typeof window.formatMetaText === 'function') {
            metaEl.innerHTML = window.formatMetaText(row.dataset.cat || '', row.dataset.weight || '');
          }
          let hasCustomSavedImg = false;
          try {
            const rawEdits = localStorage.getItem('klil_golan_profile_edits_v3');
            if (rawEdits) {
              const parsedEdits = JSON.parse(rawEdits);
              const ed = parsedEdits && parsedEdits.edits && parsedEdits.edits[String(row.dataset.id || '')];
              if (ed && (ed.customImgUrl || (ed.customImgData && ed.customImgData.startsWith('data:image/')))) {
                hasCustomSavedImg = true;
              }
            }
          } catch (ex) {}
          let imgEl = row.querySelector('.item-img');
          if (product.image_url && imgEl && !hasCustomSavedImg) {
            const cleanPath = String(product.image_url).trim();
            const fullUrl = /^https?:\/\//i.test(cleanPath) ? cleanPath : BASE_IMG_URL + cleanPath;
            imgEl.src = fullUrl;
            cacheImageAsDataUri(fullUrl, row);
          }
        }
      });
    } catch (e) {}

    if (typeof window.applySavedProfileEdits === 'function') {
      window.applySavedProfileEdits();
    }
    if (typeof window.renderMgrProfileList === 'function' && document.getElementById('profileManagerOverlay')?.style.display === 'flex') {
      window.renderMgrProfileList();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadProductsFromSupabase);
  } else {
    loadProductsFromSupabase();
  }
})();
