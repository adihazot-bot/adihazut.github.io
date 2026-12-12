-- עלות לפי שורה, דוח פערים וסגירה ידנית (מעטפות מנהל). 12.12.2026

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
        -- כל שורה: מחיר למוט (unit_price) או לק"ג (price_per_kg, לפי משקל תיאורטי בשורה). price ישן = למוט
        SELECT CASE WHEN bool_and(COALESCE(NULLIF(x->>'unit_price',''), NULLIF(x->>'price_per_kg',''), NULLIF(x->>'price','')) IS NOT NULL)
                    THEN round(sum(CASE WHEN NULLIF(x->>'price_per_kg','') IS NOT NULL
                                        THEN COALESCE(NULLIF(x->>'weight','')::numeric, 0) * (x->>'price_per_kg')::numeric
                                        ELSE (x->>'qty')::numeric * COALESCE(NULLIF(x->>'unit_price',''), x->>'price')::numeric END), 2) END
          INTO v_total FROM jsonb_array_elements(v_items) x;
        IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_items) x
                    WHERE NULLIF(x->>'price_per_kg','') IS NOT NULL AND COALESCE(NULLIF(x->>'weight','')::numeric, 0) <= 0) THEN
            RAISE EXCEPTION 'price per kg needs line weight';
        END IF;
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

CREATE OR REPLACE FUNCTION public.klil_po_receive(p_token text, p_po text, p_lines jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token); po public.purchase_orders;
        v_items jsonb := '[]'::jsonb; ln jsonb; it jsonb; v_i int; v_qty numeric; v_left numeric; r jsonb;
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    BEGIN
        SELECT * INTO po FROM public.purchase_orders WHERE po_number = p_po AND deleted_at IS NULL;
        IF po.id IS NULL THEN RAISE EXCEPTION 'po not found'; END IF;
        IF po.status IN ('התקבל', 'נסגר ידנית', 'בוטל') THEN RAISE EXCEPTION 'po is %', po.status; END IF;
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

CREATE OR REPLACE FUNCTION public.klil_po_gaps(p_token text, p_po text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token); po public.purchase_orders;
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    SELECT * INTO po FROM public.purchase_orders WHERE po_number = p_po AND deleted_at IS NULL;
    IF po.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'failed', 'detail', 'po not found'); END IF;
    RETURN jsonb_build_object('ok', TRUE, 'po', po.po_number, 'status', po.status,
        'rows', COALESCE((SELECT jsonb_agg(to_jsonb(g)) FROM public.po_receipt_gaps(p_po) g), '[]'::jsonb),
        'close_report', po.close_report, 'closed_at', po.closed_at, 'closed_by', po.closed_by, 'close_note', po.close_note,
        'cost_per_kg_ils', po.cost_per_kg_ils, 'cost_final', po.cost_final);
END; $$;

CREATE OR REPLACE FUNCTION public.klil_po_close(p_token text, p_po text, p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token); r jsonb;
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    BEGIN
        IF COALESCE(trim(p_note), '') = '' THEN RAISE EXCEPTION 'note required'; END IF;
        r := public.close_purchase_order(p_po, COALESCE(a.data->>'fullName', a.username), trim(p_note));
    EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'failed', 'detail', SQLERRM); END;
    RETURN jsonb_build_object('ok', TRUE) || r;
END; $$;

REVOKE ALL ON FUNCTION public.klil_po_gaps(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.klil_po_close(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.klil_po_gaps(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.klil_po_close(text, text, text) TO anon, authenticated;

-- העברת חוסרים להזמנת רכש חדשה (migration klil_po_carry_wrapper)
CREATE OR REPLACE FUNCTION public.klil_po_carry(p_token text, p_po text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token); r jsonb; v_total numeric;
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    BEGIN
        r := public.carry_shortages_to_new_po(p_po, COALESCE(a.data->>'fullName', a.username));
        SELECT CASE WHEN bool_and(COALESCE(NULLIF(x->>'unit_price',''), NULLIF(x->>'price_per_kg',''), NULLIF(x->>'price','')) IS NOT NULL)
                    THEN round(sum(CASE WHEN NULLIF(x->>'price_per_kg','') IS NOT NULL
                                        THEN COALESCE(NULLIF(x->>'weight','')::numeric, 0) * (x->>'price_per_kg')::numeric
                                        ELSE (x->>'qty')::numeric * COALESCE(NULLIF(x->>'unit_price',''), x->>'price')::numeric END), 2) END
          INTO v_total FROM public.purchase_orders p, jsonb_array_elements(p.items) x WHERE p.po_number = r->>'new_po';
        IF v_total IS NOT NULL THEN UPDATE public.purchase_orders SET total_amount = v_total WHERE po_number = r->>'new_po'; END IF;
    EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'failed', 'detail', SQLERRM); END;
    RETURN jsonb_build_object('ok', TRUE) || r;
END; $$;
REVOKE ALL ON FUNCTION public.klil_po_carry(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.klil_po_carry(text, text) TO anon, authenticated;
