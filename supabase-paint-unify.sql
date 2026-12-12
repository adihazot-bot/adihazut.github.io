-- אחידות: האתר והפונקציות של ה-SQL עוברים דרך אותה ליבה, ורישום הקליטה נשמר גם ב-received_items / received_weight
CREATE OR REPLACE FUNCTION public.klil_paint_receive_core(p_number TEXT, p_lines JSONB, p_by TEXT, p_by_name TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d public.paint_dispatches; sh public.paint_shops; it JSONB; k INT; rest NUMERIC; q NUMERIC; wact NUMERIC; wcat NUMERIC; wgiven BOOLEAN;
        v_items JSONB; got NUMERIC := 0; tot NUMERIC := 0; st TEXT; moved NUMERIC := 0; mkg NUMERIC := 0; rec JSONB := '[]'::jsonb;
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
            wgiven := wact IS NOT NULL AND wact > 0;
            IF NOT wgiven THEN wact := wcat; END IF;
            v_items := jsonb_set(v_items, ARRAY[k::text], it || jsonb_build_object(
                'received', COALESCE(NULLIF(it->>'received', '')::numeric, 0) + q,
                'receivedKg', ROUND(COALESCE(NULLIF(it->>'receivedKg', '')::numeric, 0) + wact, 3)));
            INSERT INTO public.stock_movements (admin_username, admin_name, mtype, profile_id, profile_desc, length_m,
                from_state, from_color, to_state, to_color, qty, weight_kg, ref, note)
            VALUES (COALESCE(p_by, ''), COALESCE(p_by_name, p_by, ''), 'from_painter', it->>'itemId',
                btrim(COALESCE(it->>'cat', '') || ' ' || COALESCE(it->>'desc', '')),
                COALESCE(NULLIF(it->>'length', '')::numeric, 6), 'painter', COALESCE(it->>'color', ''), 'painted', COALESCE(it->>'color', ''),
                q, ROUND(wact, 2), p_number,
                'התקבל ממצבעה ' || COALESCE(sh.name, '') || ' · הזמנה ' || COALESCE(d.order_number, '') || CASE WHEN wgiven THEN '' ELSE ' · משקל תיאורטי' END);
            rec := rec || jsonb_build_array(jsonb_build_object('line', k, 'itemId', it->>'itemId', 'qty', q,
                'weight', CASE WHEN wgiven THEN ROUND(wact, 3) END, 'color', it->>'color', 'at', NOW(), 'by', COALESCE(p_by, '')));
            moved := moved + q;
            IF wgiven THEN mkg := mkg + wact; END IF;
        END IF;
    END LOOP;
    IF moved = 0 THEN RAISE EXCEPTION 'nothing to receive for %', p_number; END IF;
    SELECT COALESCE(SUM(NULLIF(x->>'received', '')::numeric), 0), COALESCE(SUM(NULLIF(x->>'qty', '')::numeric), 0)
      INTO got, tot FROM jsonb_array_elements(v_items) x;
    st := CASE WHEN got >= tot THEN 'התקבל' ELSE 'התקבל חלקית' END;
    UPDATE public.paint_dispatches SET items = v_items, received_units = got, status = st, updated_at = NOW(),
        received_weight = COALESCE(received_weight, 0) + mkg,
        received_items = COALESCE(received_items, '[]'::jsonb) || rec,
        received_at = CASE WHEN st = 'התקבל' THEN NOW() ELSE received_at END,
        status_history = COALESCE(status_history, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('s', st, 'at', NOW(), 'units', got, 'by', COALESCE(p_by, '')))
     WHERE id = d.id;
    RETURN st;
END; $$;
REVOKE ALL ON FUNCTION public.klil_paint_receive_core(TEXT, JSONB, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- אותו תיאור פרופיל כמו בשאר המלאי (מק"ט ומידות)
CREATE OR REPLACE FUNCTION public.klil_paint_send_core(p_shop TEXT, p_order TEXT, p_lines JSONB, p_by TEXT, p_by_name TEXT, p_notes TEXT DEFAULT '')
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sh public.paint_shops; o public.orders; n TEXT; s INT; v_items JSONB := '[]'::jsonb; it JSONB; q NUMERIC;
        k INT; units NUMERIC := 0; kg NUMERIC := 0; w NUMERIC; len NUMERIC; col TEXT;
BEGIN
    SELECT * INTO sh FROM public.paint_shops WHERE (name = p_shop OR code = p_shop) AND COALESCE(active, TRUE) FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'paint shop % not found', p_shop; END IF;
    SELECT * INTO o FROM public.orders WHERE order_number = p_order AND deleted_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'order % not found', p_order; END IF;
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
        received_units, received_weight, received_items, status, notes, sent_at, status_history)
    VALUES (n, sh.id, s, o.order_number, o.business_name, v_items, units, ROUND(kg, 3), 0, 0, '[]'::jsonb, 'נשלח', COALESCE(p_notes, ''), NOW(),
        jsonb_build_array(jsonb_build_object('s', 'נשלח', 'at', NOW(), 'by', COALESCE(p_by, ''))));
    INSERT INTO public.stock_movements (admin_username, admin_name, mtype, profile_id, profile_desc, length_m,
        from_state, from_color, to_state, to_color, qty, weight_kg, ref, note)
    SELECT COALESCE(p_by, ''), COALESCE(p_by_name, p_by, ''), 'to_painter', x->>'itemId',
        btrim(COALESCE(x->>'cat', '') || ' ' || COALESCE(x->>'desc', '')), (x->>'length')::numeric,
        'raw', '', 'painter', COALESCE(x->>'color', ''), (x->>'qty')::numeric, ROUND((x->>'weight')::numeric, 2), n,
        'נשלח למצבעה ' || sh.name || ' · הזמנה ' || o.order_number
      FROM jsonb_array_elements(v_items) x;
    RETURN n;
END; $$;
REVOKE ALL ON FUNCTION public.klil_paint_send_core(TEXT, TEXT, JSONB, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- הפונקציות לשימוש מה-SQL שומרות על החתימה שלהן, ועוברות דרך אותה ליבה
CREATE OR REPLACE FUNCTION public.create_paint_dispatch(p_shop TEXT, p_order TEXT, p_by TEXT DEFAULT 'מערכת') RETURNS TEXT
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
    SELECT public.klil_paint_send_core(p_shop, p_order, NULL, p_by, p_by, '');
$$;
-- p_items: NULL = כל מה שנשאר, או [{"itemId","qty","weight"}]. שורות עם אותו פרופיל מתמלאות לפי הסדר.
CREATE OR REPLACE FUNCTION public.receive_paint_dispatch(p_number TEXT, p_items JSONB DEFAULT NULL, p_by TEXT DEFAULT 'מערכת') RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d public.paint_dispatches; x JSONB; k INT; left_ NUMERIC; rest NUMERIC; q NUMERIC; wt NUMERIC; lines JSONB := '[]'::jsonb; st TEXT; tq NUMERIC;
BEGIN
    IF p_items IS NULL THEN
        st := public.klil_paint_receive_core(p_number, NULL, p_by, p_by);
    ELSE
        SELECT * INTO d FROM public.paint_dispatches WHERE dispatch_number = p_number AND deleted_at IS NULL;
        IF NOT FOUND THEN RAISE EXCEPTION 'dispatch % not found', p_number; END IF;
        FOR x IN SELECT * FROM jsonb_array_elements(p_items) LOOP
            left_ := COALESCE(NULLIF(x->>'qty', '')::numeric, 0); tq := left_;
            wt := NULLIF(x->>'weight', '')::numeric;
            FOR k IN 0 .. jsonb_array_length(d.items) - 1 LOOP
                EXIT WHEN left_ <= 0;
                CONTINUE WHEN d.items->k->>'itemId' IS DISTINCT FROM x->>'itemId';
                SELECT COALESCE(SUM((l->>'qty')::numeric), 0) INTO rest FROM jsonb_array_elements(lines) l WHERE (l->>'i')::int = k;
                rest := COALESCE(NULLIF(d.items->k->>'qty', '')::numeric, 0) - COALESCE(NULLIF(d.items->k->>'received', '')::numeric, 0) - rest;
                q := LEAST(rest, left_);
                IF q > 0 THEN
                    lines := lines || jsonb_build_array(jsonb_build_object('i', k, 'qty', q, 'weightKg', CASE WHEN wt > 0 AND tq > 0 THEN ROUND(wt * q / tq, 3) END));
                    left_ := left_ - q;
                END IF;
            END LOOP;
        END LOOP;
        st := public.klil_paint_receive_core(p_number, lines, p_by, p_by);
    END IF;
    SELECT * INTO d FROM public.paint_dispatches WHERE dispatch_number = p_number;
    RETURN st || ' ' || d.received_units || '/' || COALESCE(d.total_units, 0);
END; $$;
REVOKE ALL ON FUNCTION public.create_paint_dispatch(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.receive_paint_dispatch(TEXT, JSONB, TEXT) FROM PUBLIC, anon, authenticated;
