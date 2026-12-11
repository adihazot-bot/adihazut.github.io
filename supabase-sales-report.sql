-- =====================================================================
-- קליל גולן - שליפת הזמנות לניתוח מכירות לפי תקופה (מנהל בלבד)
-- בטוח להרצה חוזרת. רץ אחרי supabase-secure-orders-chat.sql.
--
-- * האתר טוען למכשיר רק את 2000 ההזמנות האחרונות. לניתוח של חצי שנה
--   ומעלה זה לא מספיק, אז לשונית "ניתוח מכירות" מושכת מכאן את כל
--   ההזמנות שנוצרו בתקופה שנבחרה, בלי מגבלה.
-- * מנהל מחובר בלבד. הזמנות מחוקות לא נכללות.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.klil_sales_orders(p_token TEXT, p_from TIMESTAMPTZ, p_to TIMESTAMPTZ)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE w JSONB := public.klil_who(p_token);
BEGIN
    IF w IS NULL OR w->>'kind' <> 'admin' THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'auth'); END IF;
    IF p_from IS NULL OR p_to IS NULL OR p_to <= p_from THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'range'); END IF;
    RETURN jsonb_build_object('ok', TRUE, 'rows', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
                   'order_number', o.order_number, 'customer_username', o.customer_username,
                   'business_name', o.business_name, 'default_color', o.default_color,
                   'items', o.items, 'status', o.status, 'delivered_date', o.delivered_date,
                   'created_at', o.created_at, 'updated_at', o.updated_at, 'revision', o.revision,
                   'status_history', o.status_history) ORDER BY o.created_at)
          FROM public.orders o
         WHERE o.deleted_at IS NULL AND o.created_at >= p_from AND o.created_at < p_to), '[]'::jsonb));
END; $$;

REVOKE ALL ON FUNCTION public.klil_sales_orders(TEXT, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.klil_sales_orders(TEXT, TIMESTAMPTZ, TIMESTAMPTZ) TO anon, authenticated;
