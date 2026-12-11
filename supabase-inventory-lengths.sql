-- =====================================================================
-- קליל גולן - מלאי לפי אורך + משקל נשמר בשרת
-- בטוח להרצה חוזרת. רץ אחרי supabase-inventory.sql.
--
-- * לכל תנועת מלאי יש אורך מוט (length_m). תנועות ישנות = 6 מ'.
-- * היתרה נספרת בנפרד לכל פרופיל + אורך + מצב + צבע.
-- * לכל פרופיל אפשר להגדיר אילו אורכים מחזיקים (stock_settings.lengths).
-- * משקל כל תנועה נשמר בשרת. אם לא הוזן משקל בפועל, השרת מחשב:
--   משקל מוט 6 מ' מהקטלוג × (אורך / 6) × כמות.
-- =====================================================================

ALTER TABLE public.stock_movements ADD COLUMN IF NOT EXISTS length_m NUMERIC NOT NULL DEFAULT 6;
DO $$ BEGIN
    ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_length_chk CHECK (length_m > 0 AND length_m <= 20);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.stock_settings ADD COLUMN IF NOT EXISTS lengths NUMERIC[] NOT NULL DEFAULT '{6}';

-- משקל מוט 6 מ' של פרופיל מהקטלוג שבשרת
CREATE OR REPLACE FUNCTION public.klil_profile_weight6(p_id TEXT) RETURNS NUMERIC
LANGUAGE sql STABLE SET search_path = public AS $$
    SELECT NULLIF(regexp_replace(COALESCE(c.data->>'weight', ''), '[^0-9.]', '', 'g'), '')::numeric
      FROM public.catalog_profiles c WHERE c.profile_id = p_id AND NOT COALESCE(c.deleted, FALSE) LIMIT 1;
$$;

-- השלמת משקל לתנועות קיימות שאין להן משקל (כולל מלאי הפתיחה)
UPDATE public.stock_movements m
   SET weight_kg = ROUND(public.klil_profile_weight6(m.profile_id) * m.length_m / 6 * m.qty, 2)
 WHERE m.weight_kg IS NULL AND public.klil_profile_weight6(m.profile_id) IS NOT NULL;

CREATE OR REPLACE FUNCTION public.klil_stock_json(m public.stock_movements) RETURNS JSONB
LANGUAGE sql IMMUTABLE AS $$
    SELECT jsonb_build_object(
        'id', m.id, 'createdAt', m.created_at, 'adminUsername', m.admin_username, 'adminName', m.admin_name,
        'mtype', m.mtype, 'profileId', m.profile_id, 'profileDesc', m.profile_desc, 'lengthM', m.length_m,
        'fromState', m.from_state, 'fromColor', m.from_color, 'toState', m.to_state, 'toColor', m.to_color,
        'qty', m.qty, 'weightKg', m.weight_kg, 'ref', m.ref, 'note', m.note,
        'cancelsId', m.cancels_id, 'canceledBy', m.canceled_by);
$$;

CREATE OR REPLACE FUNCTION public.klil_stock_list(p_token TEXT, p_after_id BIGINT DEFAULT 0) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
DECLARE a public.admin_users;
BEGIN
    a := public.klil_admin_from_token(p_token);
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    RETURN jsonb_build_object('ok', TRUE,
        'movements', COALESCE((SELECT jsonb_agg(public.klil_stock_json(m) ORDER BY m.id)
                               FROM public.stock_movements m WHERE m.id > COALESCE(p_after_id, 0)), '[]'::jsonb),
        'canceled', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', m.id, 'canceledBy', m.canceled_by))
                              FROM public.stock_movements m WHERE m.canceled_by IS NOT NULL), '[]'::jsonb),
        'settings', COALESCE((SELECT jsonb_object_agg(s.profile_id, s.min_qty) FROM public.stock_settings s), '{}'::jsonb),
        'lengths', COALESCE((SELECT jsonb_object_agg(s.profile_id, to_jsonb(s.lengths)) FROM public.stock_settings s), '{}'::jsonb));
END; $$;

CREATE OR REPLACE FUNCTION public.klil_stock_add(p_token TEXT, p JSONB) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users; r JSONB; ids BIGINT[] := '{}'; new_id BIGINT; dup TEXT; len NUMERIC; w NUMERIC;
BEGIN
    a := public.klil_admin_from_token(p_token);
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    IF jsonb_typeof(p) <> 'array' OR jsonb_array_length(p) = 0 THEN
        RETURN jsonb_build_object('ok', FALSE, 'reason', 'empty');
    END IF;

    SELECT x->>'ref' INTO dup FROM jsonb_array_elements(p) x
     WHERE x->>'mtype' = 'issue' AND COALESCE(x->>'ref', '') <> ''
       AND EXISTS (SELECT 1 FROM public.stock_movements m
                    WHERE m.mtype = 'issue' AND m.ref = x->>'ref' AND m.canceled_by IS NULL)
     LIMIT 1;
    IF dup IS NOT NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'already_issued', 'ref', dup); END IF;

    FOR r IN SELECT * FROM jsonb_array_elements(p) LOOP
        IF r->>'mtype' = 'cancel' THEN RAISE EXCEPTION 'cancel only via klil_stock_cancel'; END IF;
        len := COALESCE(NULLIF(r->>'lengthM', '')::numeric, 6);
        w := NULLIF(r->>'weightKg', '')::numeric;
        IF w IS NULL THEN
            w := ROUND(public.klil_profile_weight6(r->>'profileId') * len / 6 * (r->>'qty')::numeric, 2);
        END IF;
        INSERT INTO public.stock_movements (admin_username, admin_name, mtype, profile_id, profile_desc, length_m,
            from_state, from_color, to_state, to_color, qty, weight_kg, ref, note)
        VALUES (a.username, COALESCE(a.data->>'fullName', a.username), r->>'mtype', r->>'profileId', COALESCE(r->>'profileDesc', ''), len,
            NULLIF(r->>'fromState', ''), COALESCE(r->>'fromColor', ''), NULLIF(r->>'toState', ''), COALESCE(r->>'toColor', ''),
            (r->>'qty')::numeric, w, COALESCE(r->>'ref', ''), COALESCE(r->>'note', ''))
        RETURNING id INTO new_id;
        ids := ids || new_id;
    END LOOP;

    RETURN jsonb_build_object('ok', TRUE, 'movements',
        (SELECT jsonb_agg(public.klil_stock_json(m) ORDER BY m.id) FROM public.stock_movements m WHERE m.id = ANY(ids)));
END; $$;

CREATE OR REPLACE FUNCTION public.klil_stock_cancel(p_token TEXT, p_id BIGINT, p_note TEXT DEFAULT '') RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users; m public.stock_movements; new_id BIGINT;
BEGIN
    a := public.klil_admin_from_token(p_token);
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    SELECT * INTO m FROM public.stock_movements WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'not_found'); END IF;
    IF m.mtype = 'cancel' OR m.canceled_by IS NOT NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'already_canceled'); END IF;

    INSERT INTO public.stock_movements (admin_username, admin_name, mtype, profile_id, profile_desc, length_m,
        from_state, from_color, to_state, to_color, qty, weight_kg, ref, note, cancels_id)
    VALUES (a.username, COALESCE(a.data->>'fullName', a.username), 'cancel', m.profile_id, m.profile_desc, m.length_m,
        m.to_state, m.to_color, m.from_state, m.from_color, m.qty, m.weight_kg, m.ref, COALESCE(p_note, ''), m.id)
    RETURNING id INTO new_id;
    UPDATE public.stock_movements SET canceled_by = new_id WHERE id = m.id;

    RETURN jsonb_build_object('ok', TRUE, 'movement',
        (SELECT public.klil_stock_json(x) FROM public.stock_movements x WHERE x.id = new_id));
END; $$;

-- אילו אורכים מחזיקים לכל פרופיל. p = {"<profileId>": [6, 7], ...}
CREATE OR REPLACE FUNCTION public.klil_stock_set_lengths(p_token TEXT, p JSONB) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.admin_users; k TEXT; v JSONB; arr NUMERIC[];
BEGIN
    a := public.klil_admin_from_token(p_token);
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    FOR k, v IN SELECT * FROM jsonb_each(p) LOOP
        IF jsonb_typeof(v) <> 'array' THEN CONTINUE; END IF;
        SELECT COALESCE(array_agg(DISTINCT x ORDER BY x), '{6}') INTO arr
          FROM (SELECT (e #>> '{}')::numeric x FROM jsonb_array_elements(v) e) t WHERE x > 0 AND x <= 20;
        INSERT INTO public.stock_settings (profile_id, lengths, updated_at, updated_by)
        VALUES (k, arr, NOW(), a.username)
        ON CONFLICT (profile_id) DO UPDATE SET lengths = EXCLUDED.lengths, updated_at = NOW(), updated_by = EXCLUDED.updated_by;
    END LOOP;
    RETURN jsonb_build_object('ok', TRUE);
END; $$;

REVOKE ALL ON FUNCTION public.klil_stock_set_lengths(TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.klil_stock_set_lengths(TEXT, JSONB) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.klil_profile_weight6(TEXT) FROM PUBLIC, anon, authenticated;
