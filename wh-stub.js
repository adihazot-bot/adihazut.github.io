// TEST PAGE ONLY. Sample server for the warehouse screens, in memory (kept in this tab). Same answers as sql/warehouse_places_2026-12-28.sql.
(function () {
  if (!/run=wh/.test(location.hash)) return;
  var K = 'stub_wh', D = null;
  if (/fresh/.test(location.hash) && !sessionStorage.getItem('wh_phase')) sessionStorage.removeItem(K);
  if (/demo=/.test(location.hash) && sessionStorage.getItem('wh_demo') !== location.search) sessionStorage.removeItem(K);
  function load() {
    if (D) return D;
    try { D = JSON.parse(sessionStorage.getItem(K) || 'null'); } catch (e) {}
    if (!D) D = { n: 0, places: [], placed: [], bundles: {}, stock: null };
    if (!D.stock) {
      var rows = Array.prototype.filter.call(document.querySelectorAll('.item-row'), function (r) { return r.dataset.id && r.dataset.cat; }), st = [];
      rows.slice(0, 120).forEach(function (r, i) {
        var f = { profileId: r.dataset.id, desc: r.dataset.desc || '' };
        st.push(Object.assign({ lengthM: 6, state: 'raw', color: '', qty: i === 5 ? -15 : 40 + i }, f));
        if (i % 3 === 0) st.push(Object.assign({ lengthM: 7, state: 'raw', color: '', qty: 30 + i }, f));
        if (i === 2) st.push(Object.assign({ lengthM: 7.4, state: 'raw', color: '', qty: 10 }, f));
        if (i % 5 === 0) st.push(Object.assign({ lengthM: 6, state: 'painted', color: 'RAL 9016', qty: 12 + i }, f));
      });
      ['154', '103', '115', '25', '29', '159'].forEach(function (id) { var r = document.querySelector('.item-row[data-id="' + id + '"]'); if (r && !st.some(function (x) { return x.profileId === id && x.lengthM === 6; })) st.push({ profileId: id, desc: r.dataset.desc || '', lengthM: 6, state: 'raw', color: '', qty: 24 }); });
      if (!rows.length) return D; D.stock = st;
    }
    return D;
  }
  function save() { sessionStorage.setItem(K, JSON.stringify(D)); }
  function n(p, k) { var v = p[k]; return v == null || String(v).trim() === '' ? null : Number(v); }
  function kids(id) { return D.places.filter(function (p) { return p.parentId === id; }); }
  function tree(id) { var o = [id]; kids(id).forEach(function (k) { o = o.concat(tree(k.id)); }); return o; }
  function has(ids) { return D.placed.some(function (r) { return ids.indexOf(r.placeId) >= 0 && r.qty; }); }
  function no(r, x) { return Object.assign({ ok: false, reason: r }, x || {}); }
  function sizes(p) { return { lengthCm: n(p, 'lengthCm'), depthCm: n(p, 'depthCm'), heightCm: n(p, 'heightCm'), liftCm: n(p, 'liftCm'), maxKg: n(p, 'maxKg'), barsInLength: n(p, 'barsInLength') || 1 }; }
  function mk(par, kind, name, z) { D.n++; var p = Object.assign({ id: D.n, code: 'M' + ('00000' + D.n).slice(-6), parentId: par, kind: kind, name: name, sort: kids(par).length + 1, noAdvice: false, note: '', updatedAt: 't' + D.n + '.0' }, z); D.places.push(p); return p; }
  function dup(par, kind, name, id) { return kids(par).some(function (p) { return p.id !== id && p.kind === kind && p.name === name; }); }
  window.__whCalls = [];
  window.__whReset = function () { D = null; sessionStorage.removeItem(K); load(); };
  window.__whAdd = function (r) { load(); D.stock.push(r); save(); };
  window.__wh = function (name, a) {
    load(); var p = a.p || {}, r; if (name !== 'klil_wh_get' && name !== 'klil_wh_rules_get' && name !== 'klil_wh_paint') window.__whCalls.push([name, JSON.parse(JSON.stringify(a))]);
    if (name === 'klil_wh_get') return { ok: true, places: D.places, placed: D.placed.filter(function (x) { return x.qty; }), stock: D.stock || [], bundles: D.bundles };
    // sql/warehouse_rules_2026-12-28.sql
    if (window.__noRules && /klil_wh_rules/.test(name)) return no('Could not find the function public.' + name);
    if (name === 'klil_wh_rules_get') return { ok: true, id: (D.rules || []).length, rules: (D.rules || []).slice(-1)[0] || null, ordered: window.__whOrdered || {} };
    if (name === 'klil_wh_rules_save') { D.rules = D.rules || []; if (a.p_id !== D.rules.length) return no('rules_changed'); D.rules.push(JSON.parse(JSON.stringify(p))); save(); return { ok: true, id: D.rules.length, rules: p }; }
    if (name === 'klil_wh_place_save') {
      if (!String(p.kind || '').trim() || !String(p.name || '').trim()) return no('name_required');
      var par = n(p, 'parentId'), id = n(p, 'id'), q = D.places.filter(function (x) { return x.id === id; })[0];
      if (id && window.__failRename && !--window.__failRename) return no('auth');
      if (id && !q) return no('not_found'); if (q && p.updatedAt !== q.updatedAt) return no('changed');
      if (dup(par, p.kind, p.name, id)) return no('dup_name');
      if (par && has([par]) && (!q || q.parentId !== par)) return no('parent_has_stock');
      if (q) Object.assign(q, sizes(p), { kind: p.kind, name: p.name, parentId: par, noAdvice: !!p.noAdvice, note: p.note || '', updatedAt: q.updatedAt + '1' });
      else { q = mk(par, p.kind, p.name, sizes(p)); q.noAdvice = !!p.noAdvice; q.note = p.note || ''; }
      save(); return { ok: true, place: q };
    }
    if (name === 'klil_wh_build') {
      var ps = [p.parentId || null], made = 0, bad = false; if (ps[0] && has(ps)) return no('parent_has_stock');
      p.levels[0].names.forEach(function (x) { if (dup(ps[0], p.levels[0].kind, x)) bad = true; }); if (bad) return no('dup_name');
      p.levels.forEach(function (l, i) { var nx = []; ps.forEach(function (par) { l.names.forEach(function (x) { nx.push(mk(par, l.kind, x, i === p.levels.length - 1 ? sizes(p.leaf) : sizes({})).id); }); }); made += nx.length; ps = nx; });
      save(); return { ok: true, made: made };
    }
    if (name === 'klil_wh_leaves_save') { var L = tree(a.p_id).filter(function (i) { return i !== a.p_id && !kids(i).length; }); D.places.forEach(function (x) { if (L.indexOf(x.id) >= 0) Object.keys(p).forEach(function (k) { x[k] = n(p, k); }); }); save(); return { ok: true, changed: L.length }; }
    if (name === 'klil_wh_place_delete') { var t = tree(a.p_id); if (has(t)) return no('has_stock'); D.places = D.places.filter(function (x) { return t.indexOf(x.id) < 0; }); save(); return { ok: true, deleted: t.length }; }
    if (name === 'test_bundle_forget') { delete D.bundles[a.p_profile]; save(); return { ok: true }; }
    if (name === 'klil_wh_bundle_save') { if (!(p.w > 0 && p.h > 0 && p.bars > 0) || !(p.lengths || []).length || p.lengths.some(function (l) { return [5, 6, 7, 8].indexOf(l) < 0; })) return { ok: false, reason: 'bad_number' }; var nb = Object.assign({ rows: null, perRow: null, lie: null, stand: null, extra: 0 }, p, { by: 'בודק', at: new Date().toISOString() }); D.bundles[a.p_profile] = [nb].concat((D.bundles[a.p_profile] || []).filter(function (x) { return x.bars !== nb.bars; })); save(); return { ok: true, bundle: JSON.parse(JSON.stringify(nb)) }; }
    // sql/warehouse_add_2026-12-29.sql
    if (name === 'klil_wh_add') {
      if (window.__noAdd) return no('Could not find the function public.klil_wh_add'); if (!(p.qty > 0) || p.qty % 1 || !(p.lengthM > 0) || (p.state === 'painted' && !p.color)) return no('bad_input'); if (String(p.reason || '').trim().length < 3) return no('note_required');
      var sm = function (x) { return x.profileId === p.profileId && x.lengthM === p.lengthM && x.state === p.state && (x.color || '') === (p.color || ''); }, s0 = D.stock.filter(sm)[0], p0 = D.placed.filter(function (x) { return sm(x) && x.placeId === p.toPlace && x.side === (p.toSide || 1); })[0];
      if (s0) s0.qty += p.qty; else D.stock.push({ profileId: p.profileId, desc: p.profileDesc, lengthM: p.lengthM, state: p.state, color: p.color || '', qty: p.qty }); if (p0) p0.qty += p.qty; else D.placed.push({ placeId: p.toPlace, side: p.toSide || 1, profileId: p.profileId, lengthM: p.lengthM, state: p.state, color: p.color || '', qty: p.qty });
      save(); return { ok: true, id: 1, movement: { id: 1 } };
    }
    if (name === 'klil_wh_move') {
      var same = function (x) { return x.profileId === p.profileId && x.lengthM === p.lengthM && x.state === p.state && (x.color || '') === (p.color || ''); }, sum = function (l) { return l.reduce(function (s, x) { return s + x.qty; }, 0); };
      var src = p.fromPlace ? D.placed.filter(function (x) { return same(x) && x.placeId === p.fromPlace && x.side === p.fromSide; }) : null;
      var have = src ? sum(src) : sum(D.stock.filter(same)) - sum(D.placed.filter(same)); if (p.qty > have) return no('not_enough', { have: have });
      if (src) src[0].qty -= p.qty;
      if (p.toPlace) { var sd = p.toSide || 1, d = D.placed.filter(function (x) { return same(x) && x.placeId === p.toPlace && x.side === sd; })[0]; if (d) d.qty += p.qty; else D.placed.push({ placeId: p.toPlace, side: sd, profileId: p.profileId, lengthM: p.lengthM, state: p.state, color: p.color || '', qty: p.qty }); }
      save(); return { ok: true, id: 1 };
    }
    // sql/warehouse_links_2026-12-28.sql : what leaves for paint / a customer leaves its shelf. window.__noLinks = the server part is not installed
    if (window.__noLinks && /klil_wh_(paint|paint_send|order_ship)$/.test(name)) return no('Could not find the function public.' + name);
    if (name === 'klil_wh_paint') return { ok: true, shops: SHOPS, rows: (D.paint || []).map(function (x) { return x; }) };
    if (name === 'klil_wh_paint_send' || name === 'klil_wh_order_ship') {
      var od = window.__whOrders[a.p_order], picks = []; a.p_lines.forEach(function (l) { picks = picks.concat(l.from || []); }); D.nn = (D.nn || 0) + 1; D.paint = D.paint || [];
      var shop = SHOPS.filter(function (x) { return x.code === a.p_shop; })[0], ref = shop ? shop.code + '-90' + D.nn : 'SH-90' + D.nn;
      a.p_lines.forEach(function (l) {
        var it = od.items[l.i], q = Number(l.qty), stt = !shop && l.color ? 'painted' : 'raw', col = stt === 'raw' ? '' : l.color;
        leave(it.itemId, Number(it.length) || 6, stt, col, q, picks);
        if (shop) D.paint.push({ shopId: shop.id, note: ref, order: a.p_order, profileId: it.itemId, desc: it.desc || '', lengthM: Number(it.length) || 6, color: it.color, qty: q, sentAt: new Date().toISOString() });
      });
      save(); return { ok: true, dispatch_number: ref, shipment_number: ref };
    }
    return no('?');
  };
  var SHOPS = [{ id: 1, name: 'גלוסי', code: 'GS' }, { id: 2, name: 'קולורס', code: 'KL' }];
  window.__whOrders = {};
  function leave(pid, len, stt, col, q, picks) {
    var same = function (x) { return x.profileId === pid && x.lengthM === len && x.state === stt && (x.color || '') === (col || ''); }, sum = function (l) { return l.reduce(function (s, x) { return s + x.qty; }, 0); };
    var P = D.placed.filter(function (x) { return same(x) && x.qty > 0; }), before = sum(D.stock.filter(same)), un = before - sum(P), left = q, picked = false;
    D.stock.filter(same).forEach(function (x, i) { if (!i) x.qty -= q; });
    picks.filter(same).forEach(function (k) { picked = true; var r = P.filter(function (x) { return x.placeId === k.place && x.side === (k.side || 1); })[0]; if (!r || left <= 0) return; var t = Math.min(left, r.qty, k.qty); r.qty -= t; left -= t; k.qty -= t; });
    var n = {}; P.forEach(function (x) { n[x.placeId] = 1; });
    if (before - q <= 0) P.forEach(function (x) { x.qty = 0; }); else if (!picked && Object.keys(n).length === 1 && un <= 0) P.forEach(function (x) { var t = Math.min(left, x.qty); x.qty -= t; left -= t; });
  }
  // the paint screen's own list is empty here, with the two sample shops
  var F = window.fetch; window.fetch = function (u) { var U = String(u && u.url || u), J = function (o, st) { return Promise.resolve(new Response(JSON.stringify(o), { status: st || 200, headers: { 'content-type': 'application/json' } })); };
    if (window.__noLinks && /rpc\/klil_wh_(paint|paint_send|order_ship)$/.test(U)) return J({ code: 'PGRST202', message: 'Could not find the function public.klil_wh in the schema cache' }, 404);
    if (window.__noLinks && /rpc\/klil_paint_send/.test(U)) { window.__oldCalls = (window.__oldCalls || 0) + 1; return J({ ok: true, dispatch_number: 'GS-9099' }); }
    // back from the paint shop: from "at the shop" to painted, with no place, as in the live function
    if (/rpc\/klil_supplier_colors_get/.test(U)) return J({ ok: true, customers: {}, codes: [['0097', 'GJH7887G25'], ['9007', 'GJH7887G25'], ['1013', 'GCG1096G55'], ['9005', 'GCG9942G25'], ['9016', 'GCG9084G68']].map(function (x) { return { supplier_id: 1, color_key: x[0], color_set: 'regular', supplier_code: x[1] }; }) });
    if (/rpc\/klil_paint_receive/.test(U)) { load(); (D.paint || []).forEach(function (x) { if (x.note === window.__paintRows[0].dispatch_number) { D.stock.push({ profileId: x.profileId, desc: x.desc, lengthM: x.lengthM, state: 'painted', color: x.color, qty: x.qty }); x.qty = 0; } }); D.paint = D.paint.filter(function (x) { return x.qty; }); save(); return J({ ok: true, status: 'התקבל' }); }
    if (/rpc\/klil_paint_list/.test(String(u && u.url || u))) return Promise.resolve(new Response(JSON.stringify({ ok: true, rows: window.__paintRows || [], shops: SHOPS }), { status: 200, headers: { 'content-type': 'application/json' } })); return F.apply(this, arguments); };
  // stock leaves with no place recorded (what happens today when an order ships)
  window.__whShip = function (pid, len, q) { load(); D.stock.forEach(function (x) { if (x.profileId === pid && x.lengthM === len && x.state === 'raw') x.qty -= q; }); save(); };
})();
