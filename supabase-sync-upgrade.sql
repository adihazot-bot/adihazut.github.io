-- =====================================================================
-- קליל גולן - שדרוג סנכרון (להריץ פעם אחת ב-Supabase: SQL Editor -> New query -> Run)
-- בטוח להרצה חוזרת. האתר עובד גם בלי זה, אבל בלי הרצה הצ'אט יהיה איטי יותר.
-- =====================================================================

-- 1. עמודות לצ'אט: זמן עדכון משרת (לסנכרון דלתא מהיר) וזמן עריכה
ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS edited_at_ms BIGINT;
CREATE INDEX IF NOT EXISTS chat_messages_updated_at_idx ON public.chat_messages (updated_at);

-- 2. עמודות מע"מ להזמנות (כדי שסכומים יופיעו זהים בכל מכשיר)
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS subtotal_before_vat NUMERIC;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS vat_amount NUMERIC;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS total_with_vat NUMERIC;

-- 3. עדכון updated_at אוטומטי לפי שעון השרת (לא שעון המכשיר)
CREATE OR REPLACE FUNCTION public.klil_touch_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS klil_touch_chat ON public.chat_messages;
CREATE TRIGGER klil_touch_chat BEFORE INSERT OR UPDATE ON public.chat_messages
    FOR EACH ROW EXECUTE FUNCTION public.klil_touch_updated_at();

DROP TRIGGER IF EXISTS klil_touch_orders ON public.orders;
CREATE TRIGGER klil_touch_orders BEFORE INSERT OR UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.klil_touch_updated_at();

-- 4. הפעלת ריל-טיים (עדכון מיידי בין מכשירים) להזמנות ולצ'אט
ALTER TABLE public.orders REPLICA IDENTITY FULL;
ALTER TABLE public.chat_messages REPLICA IDENTITY FULL;
DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
