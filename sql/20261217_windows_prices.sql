-- מחירון חלונות ודלתות (17.12.2026). שתי פונקציות חדשות בלבד; לא משנות שום פונקציה קיימת.
-- המחירון נשמר בתוך price_control_state.state תחת windowsBase (בסיסי לכולם) ו-windowsEdits (לפי שורת לקוח).
-- חזרה אחורה: ראו בסוף הקובץ.

CREATE OR REPLACE FUNCTION public.klil_windows_prices_admin_put(p_token text, p_base jsonb DEFAULT NULL, p_row text DEFAULT NULL, p_prices jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE a public.admin_users; cur jsonb; we jsonb; k text; v jsonb;
BEGIN
    a := public.klil_admin_from_token(p_token);
    IF a.id IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'auth'); END IF;
    IF p_base IS NOT NULL AND jsonb_typeof(p_base) <> 'object' THEN RETURN jsonb_build_object('ok', false, 'reason', 'bad_input'); END IF;
    IF p_prices IS NOT NULL AND jsonb_typeof(p_prices) <> 'object' THEN RETURN jsonb_build_object('ok', false, 'reason', 'bad_input'); END IF;
    FOR k, v IN SELECT * FROM jsonb_each(COALESCE(p_base, '{}'::jsonb) || COALESCE(p_prices, '{}'::jsonb)) LOOP
        IF jsonb_typeof(v) NOT IN ('number', 'null') THEN RETURN jsonb_build_object('ok', false, 'reason', 'bad_input', 'key', k); END IF;
    END LOOP;
    SELECT state INTO cur FROM public.price_control_state WHERE id = 1 FOR UPDATE;
    cur := COALESCE(cur, '{}'::jsonb);
    IF p_base IS NOT NULL THEN
        INSERT INTO public.price_control_history (row_key, old_prices, new_prices, changed_by)
        VALUES ('__windows_base', cur->'windowsBase', p_base, a.username);
        cur := cur || jsonb_build_object('windowsBase', p_base);
    END IF;
    IF COALESCE(p_row, '') <> '' THEN
        we := COALESCE(cur->'windowsEdits', '{}'::jsonb);
        INSERT INTO public.price_control_history (row_key, old_prices, new_prices, changed_by)
        VALUES ('windows:' || p_row, we->p_row, p_prices, a.username);
        IF p_prices IS NULL OR p_prices = '{}'::jsonb THEN we := we - p_row;
        ELSE we := jsonb_set(we, ARRAY[p_row], p_prices, true); END IF;
        cur := cur || jsonb_build_object('windowsEdits', we);
    END IF;
    cur := cur || jsonb_build_object('windowsUpdatedAt', to_jsonb(clock_timestamp()));
    UPDATE public.price_control_state SET state = cur, updated_at = clock_timestamp(), updated_by = a.username WHERE id = 1;
    RETURN jsonb_build_object('ok', true, 'base', COALESCE(cur->'windowsBase', '{}'::jsonb), 'edits', COALESCE(cur->'windowsEdits', '{}'::jsonb));
END $function$;

CREATE OR REPLACE FUNCTION public.klil_windows_prices_mine(p_token text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE c public.customers; t uuid; rk text; s jsonb;
BEGIN
    BEGIN t := p_token::uuid; EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok', false, 'reason', 'auth'); END;
    SELECT cu.* INTO c FROM public.customer_sessions ss JOIN public.customers cu ON cu.id = ss.customer_id
     WHERE ss.token = t AND ss.expires_at > NOW() AND cu.deleted_at IS NULL;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'auth'); END IF;
    rk := NULLIF(c.data->>'priceListRow', '');
    IF rk IS NULL AND c.id >= 1000 AND c.id < 2000 THEN rk := (c.id - 1000)::text; END IF;
    SELECT state INTO s FROM public.price_control_state WHERE id = 1;
    RETURN jsonb_build_object('ok', true, 'row', rk,
        'base', COALESCE(s->'windowsBase', '{}'::jsonb),
        'mine', COALESCE(CASE WHEN rk IS NULL THEN NULL ELSE s->'windowsEdits'->rk END, '{}'::jsonb));
END $function$;

REVOKE ALL ON FUNCTION public.klil_windows_prices_admin_put(text, jsonb, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.klil_windows_prices_mine(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.klil_windows_prices_admin_put(text, jsonb, text, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.klil_windows_prices_mine(text) TO anon, authenticated;

-- חזרה אחורה (down):
-- DROP FUNCTION IF EXISTS public.klil_windows_prices_admin_put(text, jsonb, text, jsonb);
-- DROP FUNCTION IF EXISTS public.klil_windows_prices_mine(text);
-- UPDATE public.price_control_state SET state = state - 'windowsBase' - 'windowsEdits' - 'windowsUpdatedAt' WHERE id = 1;
