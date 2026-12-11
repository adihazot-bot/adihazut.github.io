-- =====================================================================
-- קליל גולן - היסטוריית סטטוסים להזמנות (מעקב זמני אספקה)
-- בטוח להרצה חוזרת. רץ אחרי supabase-secure-orders-chat.sql.
--
-- * לכל הזמנה נשמרת רשימה של מעברי סטטוס עם השעה שבה קרו (status_history).
-- * השרת לבדו כותב את הרשימה (טריגר): הדפדפן לא יכול לשנות או למחוק אותה.
-- * מזה מחושב בניתוח המכירות: כמה זמן מהזמנה עד אספקה, כמה זמן אצל הצבעי וכו'.
-- =====================================================================

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS status_history JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE OR REPLACE FUNCTION public.klil_orders_status_history() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.status_history := jsonb_build_array(jsonb_build_object('s', COALESCE(NEW.status, ''), 'at', COALESCE(NEW.created_at, NOW())));
    ELSE
        NEW.status_history := COALESCE(OLD.status_history, '[]'::jsonb);
        IF COALESCE(NEW.status, '') IS DISTINCT FROM COALESCE(OLD.status, '') THEN
            NEW.status_history := NEW.status_history || jsonb_build_array(jsonb_build_object('s', COALESCE(NEW.status, ''), 'at', NOW()));
        END IF;
    END IF;
    RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS klil_orders_status_history_trg ON public.orders;
CREATE TRIGGER klil_orders_status_history_trg BEFORE INSERT OR UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.klil_orders_status_history();

-- הזמנות קיימות: נקודת התחלה = הסטטוס הנוכחי מרגע יצירת ההזמנה (אין היסטוריה מוקדמת יותר)
ALTER TABLE public.orders DISABLE TRIGGER klil_orders_status_history_trg;
UPDATE public.orders SET status_history = jsonb_build_array(jsonb_build_object('s', COALESCE(status, ''), 'at', created_at))
 WHERE status_history = '[]'::jsonb;
ALTER TABLE public.orders ENABLE TRIGGER klil_orders_status_history_trg;
