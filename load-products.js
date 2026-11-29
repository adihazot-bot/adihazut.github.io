// טעינת מוצרים ותמונות מ-Supabase עם שמירה על עריכות מנהל (klil_golan_profile_edits_v3)
(function() {
  if (window.__klilLoadProductsLoaded) return;
  window.__klilLoadProductsLoaded = true;

  try { localStorage.removeItem('klil_golan_catalog_v1'); } catch (e) {}

  const BASE_IMG_URL = (typeof STORAGE_BASE_URL !== 'undefined' && STORAGE_BASE_URL)
    ? STORAGE_BASE_URL
    : (window.STORAGE_BASE_URL || "https://qcuvyojflktthqjxsrim.supabase.co/storage/v1/object/public/product-images/");

  function normStr(s) {
    return String(s ?? "").replace(/\s+/g, " ").trim();
  }

  let _cachedQueue = [];
  let _cacheWorkerRunning = false;
  function processNextImageCacheBatch() {
    if (_cacheWorkerRunning || _cachedQueue.length === 0) return;
    _cacheWorkerRunning = true;
    const batch = _cachedQueue.splice(0, 3);
    Promise.all(batch.map(async ({ url, row }) => {
      if (!url || url.startsWith('data:') || row.dataset.imgDataUri) return;
      try {
        const res = await fetch(url, { mode: 'cors' });
        if (!res.ok) return;
        const blob = await res.blob();
        await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = function() {
            if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
              row.dataset.imgDataUri = reader.result;
            }
            resolve();
          };
          reader.onerror = resolve;
          reader.readAsDataURL(blob);
        });
      } catch (e) {}
    })).finally(() => {
      _cacheWorkerRunning = false;
      if (_cachedQueue.length > 0) {
        setTimeout(processNextImageCacheBatch, 180);
      }
    });
  }

  function cacheImageAsDataUri(url, row) {
    if (!url || url.startsWith('data:')) return;
    _cachedQueue.push({ url, row });
    if (!_cacheWorkerRunning) {
      setTimeout(processNextImageCacheBatch, 250);
    }
  }

  let _productsLoadedOnce = false;
  async function loadProductsFromSupabase() {
    if (_productsLoadedOnce) return;
    _productsLoadedOnce = true;

    const client = window.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    if (!client) {
      if (typeof window.applySavedProfileEdits === 'function' && window._klilCatalogAndAdminHydrated) {
        window.applySavedProfileEdits();
      }
      return;
    }

    try {
      const { data: products, error } = await client.from('products').select('*');
      if (error || !Array.isArray(products)) {
        if (typeof window.applySavedProfileEdits === 'function' && window._klilCatalogAndAdminHydrated) {
          window.applySavedProfileEdits();
        }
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
          let imgEl = row.querySelector('.item-img');
          if (product.image_url && imgEl) {
            const cleanPath = String(product.image_url).trim();
            const fullUrl = /^https?:\/\//i.test(cleanPath) ? cleanPath : BASE_IMG_URL + cleanPath;
            imgEl.src = fullUrl;
            cacheImageAsDataUri(fullUrl, row);
          }
        }
      });
    } catch (e) {}

    if (typeof window.applySavedProfileEdits === 'function' && window._klilCatalogAndAdminHydrated) {
      window.applySavedProfileEdits();
    } else {
      window._klilPendingCatalogEditsRefresh = true;
    }
    if (typeof window.renderMgrProfileList === 'function' && document.getElementById('profileManagerOverlay')?.style.display === 'flex') {
      window.renderMgrProfileList();
    }
  }

  window.loadProductsFromSupabaseNow = loadProductsFromSupabase;

  function scheduleNonBlockingProductLoad() {
    const welcome = document.getElementById('welcome-screen');
    const isWelcomeVisible = welcome && welcome.style.display !== 'none' && getComputedStyle(welcome).display !== 'none';
    if (isWelcomeVisible) {
      // Wait until user enters catalog/admin OR 2.5s idle when not typing in an input
      const checkIdle = () => {
        const ae = document.activeElement;
        if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) {
          setTimeout(checkIdle, 800);
          return;
        }
        loadProductsFromSupabase();
      };
      setTimeout(checkIdle, 2200);
    } else {
      setTimeout(loadProductsFromSupabase, 120);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scheduleNonBlockingProductLoad);
  } else {
    scheduleNonBlockingProductLoad();
  }
})();
