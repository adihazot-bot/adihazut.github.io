-- =====================================================================
-- קליל גולן - תעודות שליחה למצבעה (GS-1001 / KL-1001 / BR-1001)
-- בטוח להרצה חוזרת. מוסיף פונקציות בלבד.
--
-- * הטבלאות paint_shops ו-paint_dispatches כבר קיימות (RLS בלי גישה ישירה מהדפדפן).
-- * האתר ניגש רק דרך פונקציות klil_paint_* שבודקות טוקן מנהל.
-- * שליחה למצבעה לא מורידה מלאי: היא מעבירה את הכמות במלאי מ"גולמי" ל"אצל הצבעי"
--   (תנועת to_painter עם אסמכתא = מספר התעודה).
-- * קליטה מהמצבעה מעבירה מ"אצל הצבעי" ל"צבוע" (תנועת from_painter), אפשר חלקית ולפי שורה,
--   ואפשר לרשום משקל בפועל אחרי צבע.
-- * המלאי יורד רק בניפוק ללקוח (כמו היום).
-- =====================================================================

-- ---------- ליבה: שליחה ----------
CREATE OR REPLACE FUNCTION public.klil_paint_send_core(p_shop TEXT, p_order TEXT, p_lines JSONB, p_by TEXT, p_by_name TEXT, p_notes TEXT DEFAULT '')
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sh public.paint_shops; o public.orders; n TEXT; s INT; v_items JSONB := '[]'::jsonb; it JSONB; q NUMERIC;
        k INT; units NUMERIC := 0; kg NUMERIC := 0; w NUMERIC; len NUMERIC; col TEXT;
BEGIN
    SELECT * INTO sh FROM public.paint_shops WHERE (name = p_shop OR code = p_shop) AND COALESCE(active, TRUE) FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'paint shop % not found', p_shop; END IF;
    SELECT * INTO o FROM public.orders WHERE order_number = p_order AND deleted_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'order % not found', p_order; END IF;

    -- אילו שורות נשלחות: כל ההזמנה, או רשימה [{i: מספר שורה בהזמנה, qty}]
    FOR k IN 0 .. COALESCE(jsonb_array_length(o.items), 0) - 1 LOOP
        it := o.items->k;
        IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' THEN
            q := COALESCE(NULLIF(it->>'qty', '')::numeric, 0);
        ELSE
            SELECT COALESCE(SUM(NULLIF(x->>'qty', '')::numeric), 0) INTO q FROM jsonb_array_elements(p_lines) x WHERE (x->>'i')::int = k;
        END IF;
        IF q <= 0 THEN CONTINUE; END IF;
        len := COALESCE(NULLIF(it->>'length', '')::numeric, 6);
        w := ROUND(COALESCE(public.klil_profile_weight6(it->>'itemId'), 0) * len / 6 * q, 3);
        IF w = 0 AND COALESCE(NULLIF(it->>'qty', '')::numeric, 0) > 0 THEN
            w := ROUND(COALESCE(NULLIF(it->>'weight', '')::numeric, 0) * q / (it->>'qty')::numeric, 3);
        END IF;
        col := COALESCE(NULLIF(btrim(it->>'color'), ''), NULLIF(btrim(o.default_color), ''), '');
        v_items := v_items || jsonb_build_array(it || jsonb_build_object('orderLine', k, 'qty', q, 'weight', w, 'color', col, 'length', len,
                                                                      'received', 0, 'receivedKg', 0));
        units := units + q; kg := kg + w;
    END LOOP;
    IF jsonb_array_length(v_items) = 0 THEN RAISE EXCEPTION 'nothing to send for %', p_order; END IF;

    s := sh.last_seq + 1;
    UPDATE public.paint_shops SET last_seq = s WHERE id = sh.id;
    n := sh.code || '-' || s;
    INSERT INTO public.paint_dispatches (dispatch_number, shop_id, shop_seq, order_number, customer_name, items, total_units, total_weight,
        received_units, status, notes, sent_at, status_history)
    VALUES (n, sh.id, s, o.order_number, o.business_name, v_items, units, ROUND(kg, 3), 0, 'נשלח', COALESCE(p_notes, ''), NOW(),
        jsonb_build_array(jsonb_build_object('s', 'נשלח', 'at', NOW(), 'by', COALESCE(p_by, ''))));

    -- מלאי: מגולמי לאצל הצבעי (לא יורד מהמלאי)
    INSERT INTO public.stock_movements (admin_username, admin_name, mtype, profile_id, profile_desc, length_m,
        from_state, from_color, to_state, to_color, qty, weight_kg, ref, note)
    SELECT COALESCE(p_by, ''), COALESCE(p_by_name, p_by, ''), 'to_painter', x->>'itemId', COALESCE(x->>'desc', ''), (x->>'length')::numeric,
        'raw', '', 'painter', COALESCE(x->>'color', ''), (x->>'qty')::numeric, ROUND((x->>'weight')::numeric, 2), n,
        'מצבעה ' || sh.name || ' · הזמנה ' || o.order_number
      FROM jsonb_array_elements(v_items) x;
    RETURN n;
END; $$;
REVOKE ALL ON FUNCTION public.klil_paint_send_core(TEXT, TEXT, JSONB, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- ---------- ליבה: קליטה ----------
-- p_lines: NULL = כל מה שנשאר, או [{i: מספר שורה בתעודה, qty, weightKg (משקל בפועל, לא חובה)}]
CREATE OR REPLACE FUNCTION public.klil_paint_receive_core(p_number TEXT, p_lines JSONB, p_by TEXT, p_by_name TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d public.paint_dispatches; sh public.paint_shops; it JSONB; k INT; rest NUMERIC; q NUMERIC; wact NUMERIC; wcat NUMERIC;
        v_items JSONB; got NUMERIC := 0; tot NUMERIC := 0; st TEXT; moved NUMERIC := 0;
BEGIN
    SELECT * INTO d FROM public.paint_dispatches WHERE dispatch_number = p_number AND deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'dispatch % not found', p_number; END IF;
    IF d.status = 'בוטל' THEN RAISE EXCEPTION 'dispatch % is cancelled', p_number; END IF;
    SELECT * INTO sh FROM public.paint_shops WHERE id = d.shop_id;
    v_items := d.items;
    FOR k IN 0 .. jsonb_array_length(v_items) - 1 LOOP
        it := v_items->k;
        rest := COALESCE(NULLIF(it->>'qty', '')::numeric, 0) - COALESCE(NULLIF(it->>'received', '')::numeric, 0);
        wact := NULL;
        IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' THEN
            q := rest;
        ELSE
            SELECT COALESCE(SUM(NULLIF(x->>'qty', '')::numeric), 0), SUM(NULLIF(x->>'weightKg', '')::numeric)
              INTO q, wact FROM jsonb_array_elements(p_lines) x WHERE (x->>'i')::int = k;
        END IF;
        q := LEAST(GREATEST(q, 0), rest);
        IF q > 0 THEN
            wcat := ROUND(COALESCE(NULLIF(it->>'weight', '')::numeric, 0) * q / NULLIF((it->>'qty')::numeric, 0), 3);
            IF wact IS NULL OR wact <= 0 THEN wact := wcat; END IF;
            v_items := jsonb_set(v_items, ARRAY[k::text], it || jsonb_build_object(
                'received', COALESCE(NULLIF(it->>'received', '')::numeric, 0) + q,
                'receivedKg', ROUND(COALESCE(NULLIF(it->>'receivedKg', '')::numeric, 0) + wact, 3)));
            -- מלאי: מאצל הצבעי לצבוע, עם המשקל בפועל
            INSERT INTO public.stock_movements (admin_username, admin_name, mtype, profile_id, profile_desc, length_m,
                from_state, from_color, to_state, to_color, qty, weight_kg, ref, note)
            VALUES (COALESCE(p_by, ''), COALESCE(p_by_name, p_by, ''), 'from_painter', it->>'itemId', COALESCE(it->>'desc', ''),
                COALESCE(NULLIF(it->>'length', '')::numeric, 6), 'painter', COALESCE(it->>'color', ''), 'painted', COALESCE(it->>'color', ''),
                q, ROUND(wact, 2), p_number, 'קליטה ממצבעה ' || COALESCE(sh.name, '') || ' · הזמנה ' || COALESCE(d.order_number, ''));
            moved := moved + q;
        END IF;
    END LOOP;
    IF moved = 0 THEN RAISE EXCEPTION 'nothing to receive for %', p_number; END IF;
    SELECT COALESCE(SUM(NULLIF(x->>'received', '')::numeric), 0), COALESCE(SUM(NULLIF(x->>'qty', '')::numeric), 0)
      INTO got, tot FROM jsonb_array_elements(v_items) x;
    st := CASE WHEN got >= tot THEN 'התקבל' ELSE 'התקבל חלקית' END;
    UPDATE public.paint_dispatches SET items = v_items, received_units = got, status = st, updated_at = NOW(),
        received_at = CASE WHEN st = 'התקבל' THEN NOW() ELSE received_at END,
        status_history = COALESCE(status_history, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('s', st, 'at', NOW(), 'units', moved, 'by', COALESCE(p_by, '')))
     WHERE id = d.id;
    RETURN st;
END; $$;
REVOKE ALL ON FUNCTION public.klil_paint_receive_core(TEXT, JSONB, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- ---------- ליבה: ביטול (רק לפני שנקלט משהו) ----------
CREATE OR REPLACE FUNCTION public.klil_paint_cancel_core(p_number TEXT, p_by TEXT, p_by_name TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d public.paint_dispatches; m public.stock_movements; new_id BIGINT;
BEGIN
    SELECT * INTO d FROM public.paint_dispatches WHERE dispatch_number = p_number AND deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'dispatch % not found', p_number; END IF;
    IF d.status = 'בוטל' THEN RETURN 'בוטל'; END IF;
    IF COALESCE(d.received_units, 0) > 0 THEN RAISE EXCEPTION 'dispatch % already partly received', p_number; END IF;
    FOR m IN SELECT * FROM public.stock_movements WHERE ref = p_number AND mtype = 'to_painter' AND canceled_by IS NULL FOR UPDATE LOOP
        INSERT INTO public.stock_movements (admin_username, admin_name, mtype, profile_id, profile_desc, length_m,
            from_state, from_color, to_state, to_color, qty, weight_kg, ref, note, cancels_id)
        VALUES (COALESCE(p_by, ''), COALESCE(p_by_name, p_by, ''), 'cancel', m.profile_id, m.profile_desc, m.length_m,
            m.to_state, m.to_color, m.from_state, m.from_color, m.qty, m.weight_kg, m.ref, 'ביטול תעודת מצבעה', m.id)
        RETURNING id INTO new_id;
        UPDATE public.stock_movements SET canceled_by = new_id WHERE id = m.id;
    END LOOP;
    UPDATE public.paint_dispatches SET status = 'בוטל', updated_at = NOW(),
        status_history = COALESCE(status_history, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('s', 'בוטל', 'at', NOW(), 'by', COALESCE(p_by, '')))
     WHERE id = d.id;
    RETURN 'בוטל';
END; $$;
REVOKE ALL ON FUNCTION public.klil_paint_cancel_core(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- הפונקציות הפנימיות הקודמות (לשימוש מה-SQL) עוברות לאותה ליבה, כדי שגם הן יזיזו מלאי
CREATE OR REPLACE FUNCTION public.create_paint_dispatch(p_shop TEXT, p_order TEXT) RETURNS TEXT
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
    SELECT public.klil_paint_send_core(p_shop, p_order, NULL, 'sql', 'sql', '');
$$;
CREATE OR REPLACE FUNCTION public.receive_paint_dispatch(p_number TEXT, p_units NUMERIC DEFAULT NULL) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d public.paint_dispatches; lines JSONB := '[]'::jsonb; left_ NUMERIC := p_units; k INT; rest NUMERIC; q NUMERIC;
BEGIN
    IF p_units IS NULL THEN RETURN public.klil_paint_receive_core(p_number, NULL, 'sql', 'sql'); END IF;
    SELECT * INTO d FROM public.paint_dispatches WHERE dispatch_number = p_number AND deleted_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'dispatch % not found', p_number; END IF;
    FOR k IN 0 .. jsonb_array_length(d.items) - 1 LOOP
        rest := COALESCE(NULLIF(d.items->k->>'qty', '')::numeric, 0) - COALESCE(NULLIF(d.items->k->>'received', '')::numeric, 0);
        q := LEAST(rest, left_);
        IF q > 0 THEN lines := lines || jsonb_build_array(jsonb_build_object('i', k, 'qty', q)); left_ := left_ - q; END IF;
    END LOOP;
    RETURN public.klil_paint_receive_core(p_number, lines, 'sql', 'sql');
END; $$;
REVOKE ALL ON FUNCTION public.create_paint_dispatch(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.receive_paint_dispatch(TEXT, NUMERIC) FROM PUBLIC, anon, authenticated;

-- ---------- פונקציות לאתר (מנהל בלבד) ----------
CREATE OR REPLACE FUNCTION public.klil_paint_list(p_token TEXT, p_order TEXT DEFAULT NULL) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token);
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    RETURN jsonb_build_object('ok', TRUE,
        'shops', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id, 'name', name, 'code', code) ORDER BY id) FROM public.paint_shops WHERE COALESCE(active, TRUE)), '[]'::jsonb),
        'rows', COALESCE((SELECT jsonb_agg(to_jsonb(d) || jsonb_build_object('shop_name', s.name, 'shop_code', s.code) ORDER BY d.id DESC)
                            FROM public.paint_dispatches d JOIN public.paint_shops s ON s.id = d.shop_id
                           WHERE d.deleted_at IS NULL AND (p_order IS NULL OR d.order_number = p_order)), '[]'::jsonb));
END; $$;

CREATE OR REPLACE FUNCTION public.klil_paint_send(p_token TEXT, p_shop TEXT, p_order TEXT, p_lines JSONB DEFAULT NULL, p_notes TEXT DEFAULT '') RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token); n TEXT;
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    BEGIN
        n := public.klil_paint_send_core(p_shop, p_order, p_lines, a.username, COALESCE(a.data->>'fullName', a.username), p_notes);
    EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'failed', 'detail', SQLERRM); END;
    RETURN jsonb_build_object('ok', TRUE, 'dispatch_number', n);
END; $$;

CREATE OR REPLACE FUNCTION public.klil_paint_receive(p_token TEXT, p_number TEXT, p_lines JSONB DEFAULT NULL) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token); r TEXT;
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    BEGIN
        r := public.klil_paint_receive_core(p_number, p_lines, a.username, COALESCE(a.data->>'fullName', a.username));
    EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'failed', 'detail', SQLERRM); END;
    RETURN jsonb_build_object('ok', TRUE, 'status', r);
END; $$;

CREATE OR REPLACE FUNCTION public.klil_paint_cancel(p_token TEXT, p_number TEXT) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users := public.klil_admin_from_token(p_token); r TEXT;
BEGIN
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    BEGIN
        r := public.klil_paint_cancel_core(p_number, a.username, COALESCE(a.data->>'fullName', a.username));
    EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'failed', 'detail', SQLERRM); END;
    RETURN jsonb_build_object('ok', TRUE, 'status', r);
END; $$;

GRANT EXECUTE ON FUNCTION public.klil_paint_list(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.klil_paint_send(TEXT, TEXT, TEXT, JSONB, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.klil_paint_receive(TEXT, TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.klil_paint_cancel(TEXT, TEXT) TO anon, authenticated;
