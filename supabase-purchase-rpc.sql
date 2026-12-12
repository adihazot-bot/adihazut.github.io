-- =========================================================================
-- supabase-purchase-rpc.sql — פונקציות לאתר: ספקים, הזמנות רכש, קליטה, שמירות מלאי
-- כל פונקציה בודקת טוקן מנהל (klil_admin_from_token) ועוטפת את פונקציות הליבה
-- (receive_purchase_order, reserve_stock, release_reservation, klil_po_recalc_cost).
-- שגיאות חוזרות כ- {ok:false, reason:'failed', detail}.
-- =========================================================================

CREATE OR REPLACE FUNCTION public.klil_purchase_list(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token);
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    RETURN jsonb_build_object('ok', TRUE,
        'suppliers', COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.active DESC, s.origin, s.name) FROM public.suppliers s), '[]'::jsonb),
        'pos', COALESCE((SELECT jsonb_agg(to_jsonb(p) || jsonb_build_object('supplier_name', s.name) ORDER BY p.id DESC)
                           FROM public.purchase_orders p LEFT JOIN public.suppliers s ON s.id = p.supplier_id
                          WHERE p.deleted_at IS NULL), '[]'::jsonb));
END; $$;

CREATE OR REPLACE FUNCTION public.klil_stock_available_list(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token);
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    RETURN jsonb_build_object('ok', TRUE,
        'rows', COALESCE((SELECT jsonb_agg(to_jsonb(v)) FROM public.stock_available v WHERE v.on_hand <> 0 OR v.reserved <> 0), '[]'::jsonb),
        'reservations', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id DESC) FROM public.stock_reservations r WHERE r.status = 'פעיל'), '[]'::jsonb));
END; $$;

CREATE OR REPLACE FUNCTION public.klil_order_purchase(p_token text, p_order text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token);
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    RETURN jsonb_build_object('ok', TRUE,
        'reservations', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id DESC) FROM public.stock_reservations r WHERE r.order_number = p_order), '[]'::jsonb),
        'pos', COALESCE((SELECT jsonb_agg(to_jsonb(p) || jsonb_build_object('supplier_name', s.name) ORDER BY p.id DESC)
                           FROM public.purchase_orders p LEFT JOIN public.suppliers s ON s.id = p.supplier_id
                          WHERE p.deleted_at IS NULL AND p.customer_order_number = p_order), '[]'::jsonb));
END; $$;

CREATE OR REPLACE FUNCTION public.klil_supplier_save(p_token text, p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token); v_id bigint := NULLIF(p->>'id','')::bigint;
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    BEGIN
        IF COALESCE(trim(p->>'name'), '') = '' THEN RAISE EXCEPTION 'name required'; END IF;
        IF v_id IS NULL THEN
            INSERT INTO public.suppliers(name, origin, country, currency, contact_name, phone, email, notes, active)
            VALUES (trim(p->>'name'), COALESCE(NULLIF(p->>'origin',''), 'local'), NULLIF(p->>'country',''),
                    COALESCE(NULLIF(p->>'currency',''), 'ILS'), NULLIF(p->>'contact_name',''), NULLIF(p->>'phone',''),
                    NULLIF(p->>'email',''), NULLIF(p->>'notes',''), COALESCE((p->>'active')::boolean, TRUE))
            RETURNING id INTO v_id;
        ELSE
            UPDATE public.suppliers SET name = trim(p->>'name'), origin = COALESCE(NULLIF(p->>'origin',''), origin),
                   country = NULLIF(p->>'country',''), currency = COALESCE(NULLIF(p->>'currency',''), currency),
                   contact_name = NULLIF(p->>'contact_name',''), phone = NULLIF(p->>'phone',''),
                   email = NULLIF(p->>'email',''), notes = NULLIF(p->>'notes',''),
                   active = COALESCE((p->>'active')::boolean, active)
             WHERE id = v_id;
            IF NOT FOUND THEN RAISE EXCEPTION 'supplier % not found', v_id; END IF;
        END IF;
    EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'failed', 'detail', SQLERRM); END;
    RETURN jsonb_build_object('ok', TRUE, 'id', v_id);
END; $$;

-- שמירת הזמנת רכש (חדשה או עריכה). פריטים נעולים לעריכה אחרי שנקלט משהו; עלויות תמיד אפשר לעדכן.
CREATE OR REPLACE FUNCTION public.klil_po_save(p_token text, p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token);
        v_by text; po public.purchase_orders; v_id bigint := NULLIF(p->>'id','')::bigint;
        v_items jsonb := COALESCE(p->'items', '[]'::jsonb); v_total numeric; v_sup public.suppliers;
        v_type text; v_cur text; v_cust text;
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    v_by := COALESCE(a.data->>'fullName', a.username);
    BEGIN
        SELECT * INTO v_sup FROM public.suppliers WHERE id = NULLIF(p->>'supplier_id','')::bigint;
        IF v_sup.id IS NULL THEN RAISE EXCEPTION 'supplier required'; END IF;
        IF jsonb_typeof(v_items) <> 'array' OR jsonb_array_length(v_items) = 0 THEN RAISE EXCEPTION 'no items'; END IF;
        IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_items) x WHERE COALESCE(NULLIF(x->>'qty','')::numeric, 0) <= 0) THEN
            RAISE EXCEPTION 'bad qty';
        END IF;
        v_type := COALESCE(NULLIF(p->>'po_type',''), v_sup.origin);
        v_cur := COALESCE(NULLIF(p->>'currency',''), v_sup.currency);
        v_cust := NULLIF(upper(trim(p->>'customer_order_number')), '');
        IF v_cust IS NOT NULL AND v_type <> 'local' THEN RAISE EXCEPTION 'customer link only for local'; END IF;
        IF v_cust IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.orders WHERE order_number = v_cust AND deleted_at IS NULL) THEN
            RAISE EXCEPTION 'order % not found', v_cust;
        END IF;
        IF v_cur <> 'ILS' AND NULLIF(p->>'exchange_rate','') IS NULL THEN RAISE EXCEPTION 'exchange rate required'; END IF;
        -- סכום ההזמנה: מחושב מהמחירים בשורות אם יש, אחרת מה שהוקלד
        SELECT CASE WHEN bool_and(NULLIF(x->>'price','') IS NOT NULL) THEN round(sum((x->>'qty')::numeric * (x->>'price')::numeric), 2) END
          INTO v_total FROM jsonb_array_elements(v_items) x;
        v_total := COALESCE(v_total, NULLIF(p->>'total_amount','')::numeric);

        IF v_id IS NULL THEN
            INSERT INTO public.purchase_orders(supplier_id, po_type, currency, exchange_rate, expected_date, customer_order_number,
                   items, total_amount, freight_cost, customs_cost, other_costs, notes, status_history)
            VALUES (v_sup.id, v_type, v_cur, CASE WHEN v_cur = 'ILS' THEN 1 ELSE NULLIF(p->>'exchange_rate','')::numeric END,
                    NULLIF(p->>'expected_date','')::date, v_cust, v_items, v_total,
                    NULLIF(p->>'freight_cost','')::numeric, NULLIF(p->>'customs_cost','')::numeric, NULLIF(p->>'other_costs','')::numeric,
                    NULLIF(p->>'notes',''),
                    jsonb_build_array(jsonb_build_object('status', 'טיוטה', 'at', now(), 'by', v_by)))
            RETURNING * INTO po;
        ELSE
            SELECT * INTO po FROM public.purchase_orders WHERE id = v_id AND deleted_at IS NULL FOR UPDATE;
            IF po.id IS NULL THEN RAISE EXCEPTION 'po not found'; END IF;
            IF po.status = 'בוטל' THEN RAISE EXCEPTION 'po is cancelled'; END IF;
            IF jsonb_array_length(po.received_items) > 0 AND po.items IS DISTINCT FROM v_items THEN
                RAISE EXCEPTION 'items locked after receiving';
            END IF;
            IF jsonb_array_length(po.received_items) > 0 AND po.customer_order_number IS DISTINCT FROM v_cust THEN
                RAISE EXCEPTION 'customer link locked after receiving';
            END IF;
            UPDATE public.purchase_orders SET supplier_id = v_sup.id, po_type = v_type, currency = v_cur,
                   exchange_rate = CASE WHEN v_cur = 'ILS' THEN 1 ELSE NULLIF(p->>'exchange_rate','')::numeric END,
                   expected_date = NULLIF(p->>'expected_date','')::date, customer_order_number = v_cust,
                   items = v_items, total_amount = v_total,
                   freight_cost = NULLIF(p->>'freight_cost','')::numeric, customs_cost = NULLIF(p->>'customs_cost','')::numeric,
                   other_costs = NULLIF(p->>'other_costs','')::numeric, notes = NULLIF(p->>'notes','')
             WHERE id = po.id RETURNING * INTO po;
        END IF;
        PERFORM public.klil_po_recalc_cost(po.id);
    EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'failed', 'detail', SQLERRM); END;
    RETURN jsonb_build_object('ok', TRUE, 'po_number', po.po_number, 'id', po.id);
END; $$;

CREATE OR REPLACE FUNCTION public.klil_po_set_status(p_token text, p_po text, p_status text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token); po public.purchase_orders; v_by text;
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    v_by := COALESCE(a.data->>'fullName', a.username);
    BEGIN
        IF p_status NOT IN ('טיוטה','נשלח לספק','אושר ע"י ספק','בדרך','בוטל') THEN RAISE EXCEPTION 'status not allowed'; END IF;
        SELECT * INTO po FROM public.purchase_orders WHERE po_number = p_po AND deleted_at IS NULL FOR UPDATE;
        IF po.id IS NULL THEN RAISE EXCEPTION 'po not found'; END IF;
        IF po.status IN ('התקבל','בוטל') THEN RAISE EXCEPTION 'po is closed (%)', po.status; END IF;
        IF jsonb_array_length(po.received_items) > 0 THEN RAISE EXCEPTION 'already partly received'; END IF;
        UPDATE public.purchase_orders SET status = p_status,
               status_history = status_history || jsonb_build_object('status', p_status, 'at', now(), 'by', v_by)
         WHERE id = po.id;
    EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'failed', 'detail', SQLERRM); END;
    RETURN jsonb_build_object('ok', TRUE, 'status', p_status);
END; $$;

-- קליטה: p_lines = [{i: מספר שורה בהזמנה, qty, weightKg}]; השרת בונה את הפריטים מהשורות של ההזמנה
CREATE OR REPLACE FUNCTION public.klil_po_receive(p_token text, p_po text, p_lines jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token); po public.purchase_orders;
        v_items jsonb := '[]'::jsonb; ln jsonb; it jsonb; v_i int; v_qty numeric; v_left numeric; r jsonb;
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    BEGIN
        SELECT * INTO po FROM public.purchase_orders WHERE po_number = p_po AND deleted_at IS NULL;
        IF po.id IS NULL THEN RAISE EXCEPTION 'po not found'; END IF;
        FOR ln IN SELECT * FROM jsonb_array_elements(COALESCE(p_lines, '[]'::jsonb)) LOOP
            v_i := (ln->>'i')::int; v_qty := COALESCE(NULLIF(ln->>'qty','')::numeric, 0);
            IF v_qty <= 0 THEN CONTINUE; END IF;
            it := po.items -> v_i;
            IF it IS NULL THEN RAISE EXCEPTION 'line % not found', v_i; END IF;
            SELECT (it->>'qty')::numeric - COALESCE(sum((x->>'qty')::numeric), 0) INTO v_left
              FROM jsonb_array_elements(po.received_items) x WHERE (x->>'line')::int = v_i;
            IF v_qty > v_left THEN RAISE EXCEPTION 'line % over received (left %)', v_i + 1, v_left; END IF;
            v_items := v_items || jsonb_build_object('line', v_i, 'itemId', it->>'itemId', 'cat', it->>'cat', 'desc', it->>'desc',
                        'qty', v_qty, 'weight', NULLIF(ln->>'weightKg','')::numeric,
                        'length', COALESCE(NULLIF(it->>'length','')::numeric, 6), 'color', COALESCE(it->>'color',''));
        END LOOP;
        IF jsonb_array_length(v_items) = 0 THEN RAISE EXCEPTION 'nothing to receive'; END IF;
        r := public.receive_purchase_order(p_po, v_items, COALESCE(a.data->>'fullName', a.username));
    EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'failed', 'detail', SQLERRM); END;
    RETURN jsonb_build_object('ok', TRUE) || r;
END; $$;

CREATE OR REPLACE FUNCTION public.klil_stock_reserve(p_token text, p_order text, p_profile text, p_length numeric, p_state text, p_color text, p_qty numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token); v_id bigint; v_ord text := upper(trim(p_order));
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM public.orders WHERE order_number = v_ord AND deleted_at IS NULL) THEN
            RAISE EXCEPTION 'order % not found', v_ord;
        END IF;
        v_id := public.reserve_stock(v_ord, p_profile, COALESCE(p_length, 6), p_state, COALESCE(p_color, ''), p_qty,
                                     COALESCE(a.data->>'fullName', a.username), 'ידני');
    EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'failed', 'detail', SQLERRM); END;
    RETURN jsonb_build_object('ok', TRUE, 'id', v_id);
END; $$;

CREATE OR REPLACE FUNCTION public.klil_stock_release(p_token text, p_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token);
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM public.stock_reservations WHERE id = p_id AND status = 'פעיל') THEN
            RAISE EXCEPTION 'reservation not active';
        END IF;
        PERFORM public.release_reservation(p_id, 'שוחרר', COALESCE(a.data->>'fullName', a.username));
    EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'failed', 'detail', SQLERRM); END;
    RETURN jsonb_build_object('ok', TRUE);
END; $$;


-- ---------- יציאה ללקוח (רישום פנימי של הוצאת מלאי, לא תעודת משלוח רשמית) ----------
CREATE OR REPLACE FUNCTION public.klil_order_shipments(p_token text, p_order text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token);
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    RETURN jsonb_build_object('ok', TRUE,
        'rows', COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.id DESC) FROM public.customer_shipments s
                           WHERE p_order IS NULL OR s.order_number = p_order), '[]'::jsonb));
END; $$;

-- p_lines = [{i: מספר שורה בהזמנה, qty, weightKg, color?}]; צבע ריק = גולמי
CREATE OR REPLACE FUNCTION public.klil_order_ship(p_token text, p_order text, p_lines jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token); o public.orders;
        v_items jsonb := '[]'::jsonb; ln jsonb; it jsonb; v_i int; v_qty numeric; v_shipped numeric; v_color text; v_w numeric; r text;
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    BEGIN
        SELECT * INTO o FROM public.orders WHERE order_number = upper(trim(p_order)) AND deleted_at IS NULL FOR UPDATE;
        IF o.id IS NULL THEN RAISE EXCEPTION 'order % not found', p_order; END IF;
        FOR ln IN SELECT * FROM jsonb_array_elements(COALESCE(p_lines, '[]'::jsonb)) LOOP
            v_i := (ln->>'i')::int; v_qty := COALESCE(NULLIF(ln->>'qty','')::numeric, 0);
            IF v_qty <= 0 THEN CONTINUE; END IF;
            it := o.items -> v_i;
            IF it IS NULL THEN RAISE EXCEPTION 'line % not found', v_i; END IF;
            SELECT COALESCE(sum((x->>'qty')::numeric), 0) INTO v_shipped
              FROM public.customer_shipments s, jsonb_array_elements(s.items) x
             WHERE s.order_number = o.order_number AND COALESCE(s.status, 'יצא') <> 'בוטל' AND (x->>'line')::int = v_i;
            IF v_shipped + v_qty > (it->>'qty')::numeric THEN
                RAISE EXCEPTION 'line % over ordered (ordered %, shipped %)', v_i + 1, it->>'qty', v_shipped;
            END IF;
            v_color := CASE WHEN ln ? 'color' THEN COALESCE(ln->>'color', '') ELSE COALESCE(NULLIF(it->>'color',''), o.default_color, '') END;
            IF v_color IN ('גולמי', 'ללא', 'ללא צבע') THEN v_color := ''; END IF;
            v_w := COALESCE(NULLIF(ln->>'weightKg','')::numeric,
                            CASE WHEN (it->>'qty')::numeric > 0 THEN round(NULLIF(it->>'weight','')::numeric * v_qty / (it->>'qty')::numeric, 3) END);
            v_items := v_items || jsonb_build_object('line', v_i, 'itemId', it->>'itemId', 'cat', it->>'cat', 'desc', it->>'desc',
                        'qty', v_qty, 'weight', v_w, 'length', COALESCE(NULLIF(it->>'length','')::numeric, 6), 'color', v_color);
        END LOOP;
        IF jsonb_array_length(v_items) = 0 THEN RAISE EXCEPTION 'nothing to ship'; END IF;
        r := public.ship_order(o.order_number, v_items, COALESCE(a.data->>'fullName', a.username));
    EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'failed', 'detail', SQLERRM); END;
    RETURN jsonb_build_object('ok', TRUE, 'shipment_number', r);
END; $$;

DO $$
DECLARE f text;
BEGIN
    FOREACH f IN ARRAY ARRAY[
        'klil_purchase_list(text)', 'klil_stock_available_list(text)', 'klil_order_purchase(text, text)',
        'klil_supplier_save(text, jsonb)', 'klil_po_save(text, jsonb)', 'klil_po_set_status(text, text, text)',
        'klil_po_receive(text, text, jsonb)', 'klil_stock_reserve(text, text, text, numeric, text, text, numeric)',
        'klil_stock_release(text, bigint)', 'klil_order_shipments(text, text)', 'klil_order_ship(text, text, jsonb)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC', f);
        EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO anon, authenticated', f);
    END LOOP;
END $$;
