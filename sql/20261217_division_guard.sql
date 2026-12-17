-- תחום אחד בכל הצעה והזמנה, ופרופיל שכבר בשימוש לא מחליף תחום (יורם 17.12)
-- Down:
--   DROP TRIGGER IF EXISTS klil_orders_division_guard ON public.orders;
--   DROP TRIGGER IF EXISTS klil_quotes_division_guard ON public.quotes;
--   DROP TRIGGER IF EXISTS klil_catalog_profiles_div_lock ON public.catalog_profiles;
--   DROP FUNCTION IF EXISTS public.klil_division_guard();
--   DROP FUNCTION IF EXISTS public.klil_catalog_profiles_div_lock();
--   DROP FUNCTION IF EXISTS public.klil_items_divisions(jsonb);

CREATE OR REPLACE FUNCTION public.klil_items_divisions(p_items jsonb)
RETURNS text[] LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT COALESCE(array_agg(DISTINCT d ORDER BY d), '{}'::text[]) FROM (
    -- הקטלוג קובע (בלי תחום = פרגולות); התחום שנשמר בשורה רק כשהפרופיל לא בקטלוג
    SELECT CASE WHEN COALESCE(
                  (SELECT COALESCE(NULLIF(c.data->>'division',''),'pergola') FROM catalog_profiles c WHERE c.profile_id = i->>'itemId' LIMIT 1),
                  NULLIF(i->>'division',''), 'pergola') = 'windows' THEN 'windows' ELSE 'pergola' END AS d
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_items)='array' THEN p_items ELSE '[]'::jsonb END) i
    WHERE COALESCE(i->>'itemId','') <> ''
  ) x;
$$;

CREATE OR REPLACE FUNCTION public.klil_division_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.items IS NOT DISTINCT FROM OLD.items THEN RETURN NEW; END IF;
  IF array_length(public.klil_items_divisions(NEW.items), 1) > 1 THEN
    RAISE EXCEPTION 'mixed_divisions: אי אפשר לערבב פרגולות וחלונות במסמך אחד';
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS klil_orders_division_guard ON public.orders;
CREATE TRIGGER klil_orders_division_guard BEFORE INSERT OR UPDATE OF items ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.klil_division_guard();
DROP TRIGGER IF EXISTS klil_quotes_division_guard ON public.quotes;
CREATE TRIGGER klil_quotes_division_guard BEFORE INSERT OR UPDATE OF items ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.klil_division_guard();

CREATE OR REPLACE FUNCTION public.klil_catalog_profiles_div_lock()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF COALESCE(current_setting('klil.allow_profile_change', TRUE), '') = 'on' THEN RETURN NEW; END IF;
  IF COALESCE(NULLIF(NEW.data->>'division',''),'pergola') IS DISTINCT FROM COALESCE(NULLIF(OLD.data->>'division',''),'pergola')
     AND public.klil_profile_is_linked(OLD.profile_id) THEN
    RAISE EXCEPTION 'profile_locked: profile % is in orders or quotes; its division cannot change', OLD.profile_id;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS klil_catalog_profiles_div_lock ON public.catalog_profiles;
CREATE TRIGGER klil_catalog_profiles_div_lock BEFORE UPDATE ON public.catalog_profiles
  FOR EACH ROW EXECUTE FUNCTION public.klil_catalog_profiles_div_lock();

