-- =====================================================================
-- קליל גולן - הצעות מחיר והפיכה להזמנה
-- בטוח להרצה חוזרת. מוסיף פונקציות בלבד, לא משנה הרשאות של טבלאות קיימות.
--
-- * טבלת quotes כבר קיימת (QT-####). אין לה גישה ישירה מהדפדפן (RLS בלי מדיניות).
-- * הגישה רק דרך הפונקציות כאן, ורק למנהל מחובר (טוקן מנהל).
-- * "אשר והפוך להזמנה" יוצר הזמנה KG חדשה, מקשר את שתיהן, ונועל את ההצעה.
-- * מספר ההזמנה = המספר הגבוה ביותר הקיים + 1, כמו שהאתר עצמו מקצה מספרים,
--   כדי שלא תהיה התנגשות עם הזמנות שנפתחו באתר.
-- * מחיר השורה בהצעה ננעל בהזמנה (customUnitPrice), כדי שההזמנה לא תתומחר מחדש
--   לפי מחירון הלקוח אם הוא השתנה מאז ההצעה.
-- * בעתיד: תעודת משלוח וחשבונית יתווספו כמסמכים נפרדים שמקושרים להזמנה (לא כאן).
-- =====================================================================

-- סטטוסים: פתוחה / נשלחה / אושרה (הפכה להזמנה) / נדחתה / בוטלה
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS valid_until DATE;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS created_by TEXT DEFAULT '';

CREATE OR REPLACE FUNCTION public.klil_quote_admin(p_token TEXT) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
DECLARE a public.admin_users;
BEGIN
    a := public.klil_admin_from_token(p_token);
    RETURN a.username; -- NULL אם הטוקן לא של מנהל
END; $$;
REVOKE ALL ON FUNCTION public.klil_quote_admin(TEXT) FROM PUBLIC, anon, authenticated;

-- שורת הצעה -> שורת הזמנה בפורמט של האתר (unitPrice + מחיר נעול)
CREATE OR REPLACE FUNCTION public.klil_quote_items_for_order(p_items JSONB) RETURNS JSONB
LANGUAGE sql IMMUTABLE AS $$
    SELECT COALESCE(jsonb_agg(
        (it - 'price') || jsonb_build_object(
            'unitPrice', COALESCE(NULLIF(it->>'unitPrice', '')::numeric, NULLIF(it->>'price', '')::numeric, 0),
            'customUnitPrice', COALESCE(NULLIF(it->>'customUnitPrice', '')::numeric, NULLIF(it->>'unitPrice', '')::numeric, NULLIF(it->>'price', '')::numeric, 0)
        ) ORDER BY ord), '[]'::jsonb)
    FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb)) WITH ORDINALITY AS t(it, ord);
$$;

-- הליבה: הופך הצעה להזמנה. לא נגיש מהדפדפן ישירות.
CREATE OR REPLACE FUNCTION public.klil_quote_convert_core(p_quote TEXT, p_by TEXT) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q public.quotes; s BIGINT; n TEXT;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('klil_order_number'));
    SELECT * INTO q FROM public.quotes WHERE quote_number = p_quote AND deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'quote % not found', p_quote; END IF;
    IF q.order_number IS NOT NULL THEN RETURN q.order_number; END IF;
    IF q.status IN ('נדחתה', 'בוטלה') THEN RAISE EXCEPTION 'quote % is %', p_quote, q.status; END IF;
    IF jsonb_array_length(COALESCE(q.items, '[]'::jsonb)) = 0 THEN RAISE EXCEPTION 'quote % has no items', p_quote; END IF;

    SELECT COALESCE(MAX(COALESCE(o.order_seq, NULLIF(regexp_replace(o.order_number, '\D', '', 'g'), '')::bigint)), 1000) + 1
      INTO s FROM public.orders o;
    n := 'KG-' || s;

    INSERT INTO public.orders (id, order_number, order_seq, customer_username, business_name, delivery_location, default_color,
        order_notes, supplier_notes, items, total_units, total_weight, subtotal_before_vat, vat_amount, total_with_vat, status, revision)
    VALUES ((SELECT COALESCE(MAX(id), 0) + 1 FROM public.orders), n, s, q.customer_username, q.business_name,
        COALESCE(q.delivery_location, ''), COALESCE(NULLIF(q.default_color, ''), 'לבן'),
        COALESCE(q.notes, ''), 'מהצעת מחיר ' || q.quote_number,
        public.klil_quote_items_for_order(q.items), q.total_units, q.total_weight,
        q.subtotal_before_vat, q.vat_amount, q.total_with_vat, 'לא טופל', 1);
    PERFORM setval('public.order_number_seq', s, TRUE);

    UPDATE public.quotes SET order_number = n, status = 'אושרה', updated_at = NOW(),
        status_history = COALESCE(status_history, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('s', 'אושרה', 'at', NOW(), 'order', n, 'by', COALESCE(p_by, '')))
     WHERE id = q.id;
    RETURN n;
END; $$;
REVOKE ALL ON FUNCTION public.klil_quote_convert_core(TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- הפונקציה הישנה (לשימוש פנימי מה-SQL) עוברת לאותה ליבה, כדי שתקבל מספר נכון
CREATE OR REPLACE FUNCTION public.convert_quote_to_order(p_quote TEXT) RETURNS TEXT
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
    SELECT public.klil_quote_convert_core(p_quote, 'sql');
$$;
REVOKE ALL ON FUNCTION public.convert_quote_to_order(TEXT) FROM PUBLIC, anon, authenticated;

-- ---------- פונקציות לאתר (מנהל בלבד) ----------
CREATE OR REPLACE FUNCTION public.klil_quotes_list(p_token TEXT) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
DECLARE who TEXT := public.klil_quote_admin(p_token);
BEGIN
    IF who IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    RETURN jsonb_build_object('ok', TRUE, 'rows', COALESCE((
        SELECT jsonb_agg(to_jsonb(q) ORDER BY q.id DESC) FROM public.quotes q WHERE q.deleted_at IS NULL), '[]'::jsonb));
END; $$;

CREATE OR REPLACE FUNCTION public.klil_quotes_save(p_token TEXT, p JSONB) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE who TEXT := public.klil_quote_admin(p_token); cur public.quotes; res public.quotes;
        num TEXT := NULLIF(btrim(COALESCE(p->>'quote_number', '')), '');
BEGIN
    IF who IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    IF jsonb_typeof(p->'items') IS DISTINCT FROM 'array' THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'bad_input'); END IF;
    IF num IS NOT NULL THEN
        SELECT * INTO cur FROM public.quotes WHERE quote_number = num AND deleted_at IS NULL FOR UPDATE;
        IF NOT FOUND THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'not_found'); END IF;
        IF cur.order_number IS NOT NULL OR cur.status = 'אושרה' THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'locked'); END IF;
        UPDATE public.quotes SET
            customer_username = COALESCE(p->>'customer_username', customer_username),
            business_name = COALESCE(p->>'business_name', business_name),
            delivery_location = COALESCE(p->>'delivery_location', delivery_location),
            default_color = COALESCE(p->>'default_color', default_color),
            notes = COALESCE(p->>'notes', notes),
            valid_until = CASE WHEN p ? 'valid_until' THEN NULLIF(p->>'valid_until', '')::date ELSE valid_until END,
            items = p->'items',
            total_units = COALESCE((p->>'total_units')::numeric, 0),
            total_weight = COALESCE((p->>'total_weight')::numeric, 0),
            subtotal_before_vat = (p->>'subtotal_before_vat')::numeric,
            vat_amount = (p->>'vat_amount')::numeric,
            total_with_vat = (p->>'total_with_vat')::numeric,
            updated_at = NOW()
         WHERE id = cur.id RETURNING * INTO res;
    ELSE
        INSERT INTO public.quotes (customer_username, business_name, delivery_location, default_color, notes, valid_until, items,
            total_units, total_weight, subtotal_before_vat, vat_amount, total_with_vat, status, status_history, created_by)
        VALUES (COALESCE(p->>'customer_username', ''), COALESCE(p->>'business_name', ''), COALESCE(p->>'delivery_location', ''),
            COALESCE(p->>'default_color', ''), COALESCE(p->>'notes', ''), NULLIF(p->>'valid_until', '')::date, p->'items',
            COALESCE((p->>'total_units')::numeric, 0), COALESCE((p->>'total_weight')::numeric, 0),
            (p->>'subtotal_before_vat')::numeric, (p->>'vat_amount')::numeric, (p->>'total_with_vat')::numeric,
            'פתוחה', jsonb_build_array(jsonb_build_object('s', 'פתוחה', 'at', NOW(), 'by', who)), who)
        RETURNING * INTO res;
    END IF;
    RETURN jsonb_build_object('ok', TRUE, 'row', to_jsonb(res));
END; $$;

-- שינוי סטטוס: נשלחה / נדחתה / בוטלה / פתוחה, או מחיקה רכה (רק להצעה שלא הפכה להזמנה)
CREATE OR REPLACE FUNCTION public.klil_quotes_set_status(p_token TEXT, p_quote TEXT, p_status TEXT) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE who TEXT := public.klil_quote_admin(p_token); cur public.quotes; res public.quotes;
BEGIN
    IF who IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    IF p_status NOT IN ('פתוחה', 'נשלחה', 'נדחתה', 'בוטלה', 'מחק') THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'bad_input'); END IF;
    SELECT * INTO cur FROM public.quotes WHERE quote_number = p_quote AND deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'not_found'); END IF;
    IF cur.order_number IS NOT NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'locked'); END IF;
    UPDATE public.quotes SET
        status = CASE WHEN p_status = 'מחק' THEN status ELSE p_status END,
        deleted_at = CASE WHEN p_status = 'מחק' THEN NOW() ELSE deleted_at END,
        updated_at = NOW(),
        status_history = COALESCE(status_history, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('s', p_status, 'at', NOW(), 'by', who))
     WHERE id = cur.id RETURNING * INTO res;
    RETURN jsonb_build_object('ok', TRUE, 'row', to_jsonb(res));
END; $$;

CREATE OR REPLACE FUNCTION public.klil_quotes_convert(p_token TEXT, p_quote TEXT) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE who TEXT := public.klil_quote_admin(p_token); n TEXT;
BEGIN
    IF who IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    BEGIN
        n := public.klil_quote_convert_core(p_quote, who);
    EXCEPTION WHEN OTHERS THEN
        RETURN jsonb_build_object('ok', FALSE, 'reason', 'failed', 'detail', SQLERRM);
    END;
    RETURN jsonb_build_object('ok', TRUE, 'order_number', n);
END; $$;

GRANT EXECUTE ON FUNCTION public.klil_quotes_list(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.klil_quotes_save(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.klil_quotes_set_status(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.klil_quotes_convert(TEXT, TEXT) TO anon, authenticated;
