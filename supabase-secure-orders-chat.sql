-- =====================================================================
-- קליל גולן - הגנה על הזמנות וצ'אט
-- חלק 1 (בטוח, מוסיף בלבד): פונקציות שרת שבודקות מי מחובר.
--   מנהל: כל ההזמנות וכל הצ'אט. לקוח: רק ההזמנות והשיחה שלו.
--   לקוח משנה הזמנה רק כשהיא עדיין "לא טופל", ולא יכול לשנות סטטוס, תאריך אספקה או הערת ספק.
-- חלק 2 (בסוף הקובץ, מורץ רק אחרי שהאתר החדש עלה ונבדק): סגירת הגישה הישירה לטבלאות.
-- =====================================================================

-- מי מחובר: מנהל (לפי טוקן מנהל) או לקוח (לפי טוקן לקוח)
CREATE OR REPLACE FUNCTION public.klil_who(p_token TEXT) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
DECLARE a public.admin_users; c public.customers; t UUID;
BEGIN
    a := public.klil_admin_from_token(p_token);
    IF a.id IS NOT NULL THEN RETURN jsonb_build_object('kind', 'admin', 'username', a.username); END IF;
    BEGIN t := p_token::uuid; EXCEPTION WHEN OTHERS THEN RETURN NULL; END;
    SELECT cu.* INTO c FROM public.customer_sessions s JOIN public.customers cu ON cu.id = s.customer_id
     WHERE s.token = t AND s.expires_at > NOW() AND cu.deleted_at IS NULL
       AND COALESCE(cu.approved, FALSE) AND COALESCE(cu.active, TRUE);
    IF NOT FOUND THEN RETURN NULL; END IF;
    RETURN jsonb_build_object('kind', 'customer', 'username', c.username, 'business', c.business_name);
END; $$;
REVOKE ALL ON FUNCTION public.klil_who(TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.klil_order_unhandled(s TEXT) RETURNS BOOLEAN
LANGUAGE sql IMMUTABLE AS $$
    SELECT COALESCE(btrim(s), '') = '' OR btrim(s) = 'חדשה' OR s LIKE '%לא טופל%' OR s LIKE '%התקבלה%' OR s LIKE '%עודכנה%';
$$;

CREATE OR REPLACE FUNCTION public.klil_order_mine(o public.orders, w JSONB) RETURNS BOOLEAN
LANGUAGE sql IMMUTABLE AS $$
    SELECT w->>'kind' = 'admin'
        OR lower(COALESCE(o.customer_username, '')) = lower(COALESCE(w->>'username', '-'))
        OR (COALESCE(w->>'business', '') <> '' AND o.business_name = w->>'business');
$$;

CREATE OR REPLACE FUNCTION public.klil_order_sig(o public.orders) RETURNS JSONB
LANGUAGE sql IMMUTABLE AS $$
    SELECT jsonb_build_object('order_number', o.order_number, 'revision', o.revision, 'status', o.status,
        'updated_at', o.updated_at, 'deleted_at', o.deleted_at, 'delivered_date', o.delivered_date);
$$;

-- ---------- הזמנות ----------
CREATE OR REPLACE FUNCTION public.klil_orders_sigs(p_token TEXT) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
DECLARE w JSONB := public.klil_who(p_token);
BEGIN
    IF w IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    RETURN jsonb_build_object('ok', TRUE, 'rows', COALESCE((
        SELECT jsonb_agg(public.klil_order_sig(o) ORDER BY o.id DESC)
          FROM (SELECT * FROM public.orders o WHERE public.klil_order_mine(o, w) ORDER BY o.id DESC LIMIT 2000) o), '[]'::jsonb));
END; $$;

CREATE OR REPLACE FUNCTION public.klil_orders_get(p_token TEXT, p_numbers JSONB) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
DECLARE w JSONB := public.klil_who(p_token);
BEGIN
    IF w IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    RETURN jsonb_build_object('ok', TRUE, 'rows', COALESCE((
        SELECT jsonb_agg(to_jsonb(o)) FROM public.orders o
         WHERE o.order_number IN (SELECT jsonb_array_elements_text(p_numbers)) AND public.klil_order_mine(o, w)), '[]'::jsonb));
END; $$;

-- הזמנה מלאה (חדשה או קיימת)
CREATE OR REPLACE FUNCTION public.klil_orders_upsert(p_token TEXT, p JSONB) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE w JSONB := public.klil_who(p_token); cur public.orders; isadm BOOLEAN; res public.orders; num TEXT := NULLIF(btrim(p->>'order_number'), '');
BEGIN
    IF w IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    IF num IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'bad_input'); END IF;
    isadm := w->>'kind' = 'admin';
    SELECT * INTO cur FROM public.orders WHERE order_number = num FOR UPDATE;
    IF FOUND THEN
        IF NOT public.klil_order_mine(cur, w) THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'forbidden'); END IF;
        IF NOT isadm AND NOT public.klil_order_unhandled(cur.status) THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'locked'); END IF;
        UPDATE public.orders SET
            customer_username = CASE WHEN isadm THEN COALESCE(p->>'customer_username', customer_username) ELSE customer_username END,
            business_name = CASE WHEN isadm THEN COALESCE(p->>'business_name', business_name) ELSE business_name END,
            delivery_location = COALESCE(p->>'delivery_location', delivery_location),
            client_label = COALESCE(p->>'client_label', client_label),
            default_color = COALESCE(p->>'default_color', default_color),
            order_notes = COALESCE(p->>'order_notes', order_notes),
            supplier_notes = CASE WHEN isadm THEN COALESCE(p->>'supplier_notes', supplier_notes) ELSE supplier_notes END,
            delivered_date = CASE WHEN isadm THEN COALESCE(p->>'delivered_date', delivered_date) ELSE delivered_date END,
            items = CASE WHEN jsonb_typeof(p->'items') = 'array' THEN p->'items' ELSE items END,
            total_units = COALESCE((p->>'total_units')::numeric, total_units),
            total_weight = COALESCE((p->>'total_weight')::numeric, total_weight),
            status = CASE WHEN isadm THEN COALESCE(p->>'status', status) ELSE status END,
            revision = COALESCE((p->>'revision')::int, revision),
            subtotal_before_vat = CASE WHEN p ? 'subtotal_before_vat' THEN (p->>'subtotal_before_vat')::numeric ELSE subtotal_before_vat END,
            vat_amount = CASE WHEN p ? 'vat_amount' THEN (p->>'vat_amount')::numeric ELSE vat_amount END,
            total_with_vat = CASE WHEN p ? 'total_with_vat' THEN (p->>'total_with_vat')::numeric ELSE total_with_vat END,
            deleted_at = CASE WHEN isadm AND p ? 'deleted_at' THEN (p->>'deleted_at')::timestamptz ELSE deleted_at END
         WHERE order_number = num RETURNING * INTO res;
    ELSE
        INSERT INTO public.orders (order_number, order_seq, customer_username, business_name, delivery_location, client_label,
            default_color, order_notes, supplier_notes, delivered_date, items, total_units, total_weight, status, revision,
            subtotal_before_vat, vat_amount, total_with_vat)
        VALUES (num, NULLIF(p->>'order_seq', '')::bigint,
            CASE WHEN isadm THEN COALESCE(p->>'customer_username', '') ELSE w->>'username' END,
            CASE WHEN isadm THEN COALESCE(p->>'business_name', '') ELSE COALESCE(w->>'business', p->>'business_name', '') END,
            COALESCE(p->>'delivery_location', ''), COALESCE(p->>'client_label', ''), COALESCE(p->>'default_color', 'לבן'),
            COALESCE(p->>'order_notes', ''), CASE WHEN isadm THEN COALESCE(p->>'supplier_notes', '') ELSE '' END,
            CASE WHEN isadm THEN COALESCE(p->>'delivered_date', '') ELSE '' END,
            CASE WHEN jsonb_typeof(p->'items') = 'array' THEN p->'items' ELSE '[]'::jsonb END,
            COALESCE((p->>'total_units')::numeric, 0), COALESCE((p->>'total_weight')::numeric, 0),
            CASE WHEN isadm THEN COALESCE(p->>'status', 'לא טופל') ELSE 'לא טופל' END,
            COALESCE((p->>'revision')::int, 1),
            (p->>'subtotal_before_vat')::numeric, (p->>'vat_amount')::numeric, (p->>'total_with_vat')::numeric)
        RETURNING * INTO res;
    END IF;
    RETURN jsonb_build_object('ok', TRUE, 'row', public.klil_order_sig(res));
END; $$;

-- עדכון שדות בודדים (סטטוס, תאריך אספקה, הערת ספק, עריכת לקוח, מחיקה)
CREATE OR REPLACE FUNCTION public.klil_orders_update(p_token TEXT, p_order_number TEXT, p JSONB) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE w JSONB := public.klil_who(p_token); cur public.orders; res public.orders; isadm BOOLEAN;
BEGIN
    IF w IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    isadm := w->>'kind' = 'admin';
    SELECT * INTO cur FROM public.orders WHERE order_number = p_order_number FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok', TRUE, 'rows', '[]'::jsonb); END IF;
    IF NOT public.klil_order_mine(cur, w) THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'forbidden'); END IF;
    IF NOT isadm THEN
        IF NOT public.klil_order_unhandled(cur.status) THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'locked'); END IF;
        IF p ?| ARRAY['status', 'delivered_date', 'supplier_notes', 'customer_username', 'business_name'] THEN
            RETURN jsonb_build_object('ok', FALSE, 'reason', 'forbidden');
        END IF;
    END IF;
    UPDATE public.orders SET
        delivery_location = CASE WHEN p ? 'delivery_location' THEN p->>'delivery_location' ELSE delivery_location END,
        client_label = CASE WHEN p ? 'client_label' THEN p->>'client_label' ELSE client_label END,
        default_color = CASE WHEN p ? 'default_color' THEN p->>'default_color' ELSE default_color END,
        order_notes = CASE WHEN p ? 'order_notes' THEN p->>'order_notes' ELSE order_notes END,
        supplier_notes = CASE WHEN p ? 'supplier_notes' THEN p->>'supplier_notes' ELSE supplier_notes END,
        delivered_date = CASE WHEN p ? 'delivered_date' THEN p->>'delivered_date' ELSE delivered_date END,
        items = CASE WHEN jsonb_typeof(p->'items') = 'array' THEN p->'items' ELSE items END,
        total_units = CASE WHEN p ? 'total_units' THEN (p->>'total_units')::numeric ELSE total_units END,
        total_weight = CASE WHEN p ? 'total_weight' THEN (p->>'total_weight')::numeric ELSE total_weight END,
        status = CASE WHEN p ? 'status' THEN p->>'status' ELSE status END,
        revision = CASE WHEN p ? 'revision' THEN (p->>'revision')::int ELSE revision END,
        subtotal_before_vat = CASE WHEN p ? 'subtotal_before_vat' THEN (p->>'subtotal_before_vat')::numeric ELSE subtotal_before_vat END,
        vat_amount = CASE WHEN p ? 'vat_amount' THEN (p->>'vat_amount')::numeric ELSE vat_amount END,
        total_with_vat = CASE WHEN p ? 'total_with_vat' THEN (p->>'total_with_vat')::numeric ELSE total_with_vat END,
        deleted_at = CASE WHEN p ? 'deleted_at' THEN (p->>'deleted_at')::timestamptz ELSE deleted_at END
     WHERE order_number = p_order_number RETURNING * INTO res;
    RETURN jsonb_build_object('ok', TRUE, 'rows', jsonb_build_array(public.klil_order_sig(res)));
END; $$;

-- ---------- צ'אט ----------
CREATE OR REPLACE FUNCTION public.klil_chat_mine(m public.chat_messages, w JSONB) RETURNS BOOLEAN
LANGUAGE sql IMMUTABLE AS $$
    SELECT w->>'kind' = 'admin'
        OR lower(COALESCE(m.thread_username, '')) = lower(COALESCE(w->>'username', '-'))
        OR (COALESCE(w->>'business', '') <> '' AND lower(m.thread_username) = lower(w->>'business'));
$$;

-- p_after: שינויים אחרי זמן שרת. p_after_id: הודעות אחרי מזהה. אחרת: האחרונות (p_limit).
CREATE OR REPLACE FUNCTION public.klil_chat_list(p_token TEXT, p_after TIMESTAMPTZ DEFAULT NULL, p_after_id BIGINT DEFAULT 0, p_limit INT DEFAULT 400) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
DECLARE w JSONB := public.klil_who(p_token); lim INT := LEAST(GREATEST(COALESCE(p_limit, 400), 1), 500);
BEGIN
    IF w IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    IF p_after IS NOT NULL THEN
        RETURN jsonb_build_object('ok', TRUE, 'rows', COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.updated_at) FROM (
            SELECT * FROM public.chat_messages m WHERE m.updated_at > p_after AND public.klil_chat_mine(m, w) ORDER BY m.updated_at LIMIT lim) m), '[]'::jsonb));
    ELSIF COALESCE(p_after_id, 0) > 0 THEN
        RETURN jsonb_build_object('ok', TRUE, 'rows', COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.id) FROM (
            SELECT * FROM public.chat_messages m WHERE m.id > p_after_id AND public.klil_chat_mine(m, w) ORDER BY m.id LIMIT lim) m), '[]'::jsonb));
    END IF;
    RETURN jsonb_build_object('ok', TRUE, 'rows', COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.id) FROM (
        SELECT * FROM public.chat_messages m WHERE public.klil_chat_mine(m, w) ORDER BY m.id DESC LIMIT lim) m), '[]'::jsonb));
END; $$;

CREATE OR REPLACE FUNCTION public.klil_chat_upsert(p_token TEXT, p JSONB) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE w JSONB := public.klil_who(p_token); cur public.chat_messages; isadm BOOLEAN; mid BIGINT;
BEGIN
    IF w IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    mid := NULLIF(p->>'id', '')::bigint;
    IF mid IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'bad_input'); END IF;
    isadm := w->>'kind' = 'admin';
    SELECT * INTO cur FROM public.chat_messages WHERE id = mid FOR UPDATE;
    IF FOUND THEN
        IF NOT public.klil_chat_mine(cur, w) THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'forbidden'); END IF;
        IF isadm OR cur.sender_role = 'customer' THEN
            -- עריכה / מחיקה של הודעה שלי (מנהל: כל הודעה)
            UPDATE public.chat_messages SET
                text_content = COALESCE(p->>'text_content', text_content),
                edited_at_ms = CASE WHEN p ? 'edited_at_ms' THEN NULLIF(p->>'edited_at_ms', '')::bigint ELSE edited_at_ms END,
                deleted_at = CASE WHEN p ? 'deleted_at' AND p->>'deleted_at' IS NOT NULL THEN (p->>'deleted_at')::timestamptz ELSE deleted_at END,
                read_by_admin = read_by_admin OR (isadm AND COALESCE((p->>'read_by_admin')::boolean, FALSE)),
                read_by_customer = read_by_customer OR COALESCE((p->>'read_by_customer')::boolean, FALSE)
             WHERE id = mid;
        ELSE
            -- לקוח על הודעה של המנהל: רק סימון "נקרא"
            UPDATE public.chat_messages SET read_by_customer = read_by_customer OR COALESCE((p->>'read_by_customer')::boolean, FALSE) WHERE id = mid;
        END IF;
    ELSE
        IF NOT isadm AND lower(COALESCE(p->>'thread_username', '')) <> lower(w->>'username') THEN
            RETURN jsonb_build_object('ok', FALSE, 'reason', 'forbidden');
        END IF;
        INSERT INTO public.chat_messages (id, thread_username, business_name, sender_role, sender_name, message_type, text_content,
            order_number, reply_to_id, reply_to_preview, read_by_admin, read_by_customer, timestamp_display, edited_at_ms, deleted_at)
        VALUES (mid, COALESCE(p->>'thread_username', ''), COALESCE(p->>'business_name', ''),
            CASE WHEN isadm THEN COALESCE(p->>'sender_role', 'admin') ELSE 'customer' END,
            COALESCE(p->>'sender_name', ''), COALESCE(p->>'message_type', 'text'), COALESCE(p->>'text_content', ''),
            COALESCE(p->>'order_number', ''), NULLIF(p->>'reply_to_id', '')::bigint, COALESCE(p->>'reply_to_preview', ''),
            COALESCE((p->>'read_by_admin')::boolean, FALSE), COALESCE((p->>'read_by_customer')::boolean, FALSE),
            COALESCE(p->>'timestamp_display', ''), NULLIF(p->>'edited_at_ms', '')::bigint,
            NULLIF(p->>'deleted_at', '')::timestamptz);
    END IF;
    RETURN jsonb_build_object('ok', TRUE);
END; $$;

CREATE OR REPLACE FUNCTION public.klil_chat_mark_read(p_token TEXT, p_thread TEXT) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE w JSONB := public.klil_who(p_token);
BEGIN
    IF w IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    IF w->>'kind' = 'admin' THEN
        UPDATE public.chat_messages SET read_by_admin = TRUE WHERE thread_username = p_thread AND sender_role = 'customer' AND NOT read_by_admin;
    ELSE
        UPDATE public.chat_messages m SET read_by_customer = TRUE
         WHERE m.thread_username = p_thread AND m.sender_role = 'admin' AND NOT m.read_by_customer AND public.klil_chat_mine(m, w);
    END IF;
    RETURN jsonb_build_object('ok', TRUE);
END; $$;

REVOKE ALL ON FUNCTION public.klil_orders_sigs(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.klil_orders_get(TEXT, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.klil_orders_upsert(TEXT, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.klil_orders_update(TEXT, TEXT, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.klil_chat_list(TEXT, TIMESTAMPTZ, BIGINT, INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.klil_chat_upsert(TEXT, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.klil_chat_mark_read(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.klil_orders_sigs(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.klil_orders_get(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.klil_orders_upsert(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.klil_orders_update(TEXT, TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.klil_chat_list(TEXT, TIMESTAMPTZ, BIGINT, INT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.klil_chat_upsert(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.klil_chat_mark_read(TEXT, TEXT) TO anon, authenticated;

-- =====================================================================
-- חלק 2: סגירת הגישה הישירה. להריץ רק אחרי שהאתר החדש באוויר ונבדק!
-- =====================================================================
-- DROP POLICY IF EXISTS "Allow anon access to orders" ON public.orders;
-- DROP POLICY IF EXISTS "Allow anon access to chat_messages" ON public.chat_messages;
-- REVOKE ALL ON public.orders FROM anon, authenticated;
-- REVOKE ALL ON public.chat_messages FROM anon, authenticated;
