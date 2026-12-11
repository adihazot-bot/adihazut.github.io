-- =====================================================================
-- קליל גולן — בדיקה אוטומטית של כל השרשרת (הזמנה → צבע → מלאי → אספקה)
--
-- איך מריצים: מעתיקים את כל הקובץ ל-SQL Editor ב-Supabase ומריצים.
-- הבדיקה רצה בתוך טרנזקציה ובסוף עושה ROLLBACK: שום דבר לא נשמר,
-- לא לקוח הבדיקה, לא ההזמנה ולא תנועות המלאי. הנתונים האמיתיים לא נפגעים.
-- התוצאה: טבלה עם שורה לכל בדיקה (✅ / ❌) ופירוט.
-- =====================================================================
BEGIN;

CREATE TEMP TABLE t_results (n SERIAL, step TEXT, ok BOOLEAN, detail TEXT) ON COMMIT DROP;

DO $test$
DECLARE
    adm_token TEXT; cust_token TEXT; cust2_token TEXT; cust_id BIGINT; cust2_id BIGINT; adm_id BIGINT;
    num TEXT := 'TEST-' || to_char(NOW(), 'YYMMDDHH24MISS');
    P1 TEXT := '101'; L1 NUMERIC := 7;  C1 TEXT := 'RAL 9006'; Q1 NUMERIC := 10;   -- קורה הקפית 120 L, 7 מ'
    P2 TEXT := '102'; L2 NUMERIC := 6;  Q2 NUMERIC := 5;                            -- קורה 120T, 6 מ', גולמי
    r JSONB; o public.orders; w6 NUMERIC; mv public.stock_movements; first_id BIGINT;
    raw_before NUMERIC; raw2_before NUMERIC; v NUMERIC; hist TEXT;

BEGIN
    -- ---------- הכנה: מנהל, לקוח בדיקה ולקוח זר (הכול יבוטל בסוף) ----------
    SELECT id INTO adm_id FROM public.admin_users WHERE deleted_at IS NULL AND active AND approved ORDER BY is_master DESC, id LIMIT 1;
    INSERT INTO public.admin_sessions (admin_id) VALUES (adm_id) RETURNING token::text INTO adm_token;
    INSERT INTO public.customers (username, password, business_name, approved, active)
        VALUES ('test_flow_cust', 'x', 'לקוח בדיקה אוטומטית', TRUE, TRUE) RETURNING id INTO cust_id;
    INSERT INTO public.customer_sessions (customer_id) VALUES (cust_id) RETURNING token::text INTO cust_token;
    INSERT INTO public.customers (username, password, business_name, approved, active)
        VALUES ('test_flow_other', 'x', 'לקוח זר', TRUE, TRUE) RETURNING id INTO cust2_id;
    INSERT INTO public.customer_sessions (customer_id) VALUES (cust2_id) RETURNING token::text INTO cust2_token;
    INSERT INTO t_results (step, ok, detail) VALUES ('0. הכנה: מנהל ולקוחות בדיקה', adm_id IS NOT NULL, 'מנהל #' || COALESCE(adm_id::text, 'לא נמצא'));

    -- מלאי פתיחה לפני הבדיקה
    SELECT COALESCE(SUM(CASE WHEN to_state = 'raw' THEN qty WHEN from_state = 'raw' THEN -qty ELSE 0 END), 0) INTO raw_before
      FROM public.stock_movements WHERE profile_id = P1 AND length_m = L1;
    SELECT COALESCE(SUM(CASE WHEN to_state = 'raw' THEN qty WHEN from_state = 'raw' THEN -qty ELSE 0 END), 0) INTO raw2_before
      FROM public.stock_movements WHERE profile_id = P2 AND length_m = L2;
    w6 := public.klil_profile_weight6(P1);
    INSERT INTO t_results (step, ok, detail) VALUES ('0. יש מלאי גולמי לפרופיל ' || P1 || ' באורך ' || L1 || ' מ׳', raw_before >= Q1,
        raw_before || ' מוטות, משקל 6 מ׳ בקטלוג: ' || COALESCE(w6::text, 'חסר'));

    -- ---------- 1. לקוח שולח הזמנה ----------
    r := public.klil_orders_upsert(cust_token, jsonb_build_object(
        'order_number', num, 'default_color', C1, 'status', 'סופק',  -- לקוח מנסה לקבוע סטטוס: צריך להתעלם
        'items', jsonb_build_array(
            jsonb_build_object('itemId', P1, 'desc', 'קורה הקפית 120 L', 'qty', Q1, 'length', L1, 'color', C1, 'weight', round(w6 * L1 / 6 * Q1, 2)),
            jsonb_build_object('itemId', P2, 'desc', 'קורה 120T', 'qty', Q2, 'length', L2, 'color', 'מילפיניש', 'weight', round(public.klil_profile_weight6(P2) * Q2, 2))),
        'total_units', Q1 + Q2));
    SELECT * INTO o FROM public.orders WHERE order_number = num;
    INSERT INTO t_results (step, ok, detail) VALUES ('1. לקוח שולח הזמנה', (r->>'ok')::boolean AND o.id IS NOT NULL, num || ' · ' || COALESCE(r->>'reason', 'נשמרה'));
    INSERT INTO t_results (step, ok, detail) VALUES ('1. ההזמנה נרשמה על שם הלקוח', o.customer_username = 'test_flow_cust' AND o.business_name = 'לקוח בדיקה אוטומטית', o.customer_username || ' / ' || o.business_name);
    INSERT INTO t_results (step, ok, detail) VALUES ('1. לקוח לא יכול לקבוע סטטוס בעצמו', o.status = 'לא טופל', 'סטטוס: ' || o.status);
    INSERT INTO t_results (step, ok, detail) VALUES ('1. נפתחה היסטוריית סטטוסים', jsonb_array_length(o.status_history) = 1, o.status_history::text);

    -- ---------- 2. הרשאות ----------
    r := public.klil_orders_get(cust2_token, jsonb_build_array(num));
    INSERT INTO t_results (step, ok, detail) VALUES ('2. לקוח אחר לא רואה את ההזמנה', jsonb_array_length(r->'rows') = 0, (jsonb_array_length(r->'rows'))::text || ' שורות');
    r := public.klil_orders_update(cust_token, num, jsonb_build_object('status', 'סופק'));
    INSERT INTO t_results (step, ok, detail) VALUES ('2. לקוח לא יכול לשנות סטטוס', r->>'reason' = 'forbidden', COALESCE(r->>'reason', 'עבר!'));
    r := public.klil_stock_list(cust_token, 0);
    INSERT INTO t_results (step, ok, detail) VALUES ('2. לקוח לא נכנס למלאי', r->>'reason' = 'auth', COALESCE(r->>'reason', 'נכנס!'));

    -- ---------- 3. מנהל מתחיל לטפל ----------
    r := public.klil_orders_update(adm_token, num, jsonb_build_object('status', 'בטיפול'));
    r := public.klil_orders_upsert(cust_token, jsonb_build_object('order_number', num, 'order_notes', 'שינוי אחרי נעילה'));
    INSERT INTO t_results (step, ok, detail) VALUES ('3. הזמנה בטיפול ננעלת ללקוח', r->>'reason' = 'locked', COALESCE(r->>'reason', 'לא ננעלה!'));

    -- ---------- 4. שליחה לצבע ----------
    r := public.klil_stock_add(adm_token, jsonb_build_array(jsonb_build_object(
        'mtype', 'to_painter', 'profileId', P1, 'profileDesc', 'בדיקה', 'lengthM', L1, 'qty', Q1,
        'fromState', 'raw', 'toState', 'painter', 'toColor', C1, 'ref', num)));
    SELECT * INTO mv FROM public.stock_movements WHERE ref = num AND mtype = 'to_painter';
    INSERT INTO t_results (step, ok, detail) VALUES ('4. נרשמה שליחה לצבע', (r->>'ok')::boolean AND mv.id IS NOT NULL, COALESCE(r->>'reason', 'תנועה #' || mv.id));
    INSERT INTO t_results (step, ok, detail) VALUES ('4. האורך נשמר בתנועה', mv.length_m = L1, mv.length_m || ' מ׳');
    INSERT INTO t_results (step, ok, detail) VALUES ('4. המשקל חושב בשרת לפי האורך', abs(mv.weight_kg - round(w6 * L1 / 6 * Q1, 2)) < 0.01,
        mv.weight_kg || ' ק״ג (צפוי ' || round(w6 * L1 / 6 * Q1, 2) || ')');
    SELECT COALESCE(SUM(CASE WHEN to_state = 'raw' THEN qty WHEN from_state = 'raw' THEN -qty ELSE 0 END), 0) INTO v
      FROM public.stock_movements WHERE profile_id = P1 AND length_m = L1;
    INSERT INTO t_results (step, ok, detail) VALUES ('4. המלאי הגולמי ירד', v = raw_before - Q1, raw_before || ' → ' || v);
    SELECT COALESCE(SUM(CASE WHEN to_state = 'painter' AND to_color = C1 THEN qty WHEN from_state = 'painter' AND from_color = C1 THEN -qty ELSE 0 END), 0) INTO v
      FROM public.stock_movements WHERE profile_id = P1 AND length_m = L1 AND ref = num;
    INSERT INTO t_results (step, ok, detail) VALUES ('4. "אצל הצבעי" עלה', v = Q1, v || ' מוטות ב-' || C1);
    r := public.klil_orders_update(adm_token, num, jsonb_build_object('status', 'נשלח לצבע'));

    -- ---------- 5. חזרה מהצבע (משקל בפועל +3%) ----------
    r := public.klil_stock_add(adm_token, jsonb_build_array(jsonb_build_object(
        'mtype', 'from_painter', 'profileId', P1, 'profileDesc', 'בדיקה', 'lengthM', L1, 'qty', Q1,
        'fromState', 'painter', 'fromColor', C1, 'toState', 'painted', 'toColor', C1, 'ref', num,
        'weightKg', round(w6 * L1 / 6 * Q1 * 1.03, 2))));
    SELECT * INTO mv FROM public.stock_movements WHERE ref = num AND mtype = 'from_painter';
    INSERT INTO t_results (step, ok, detail) VALUES ('5. נרשמה חזרה מהצבע', (r->>'ok')::boolean, COALESCE(r->>'reason', 'תנועה #' || mv.id));
    INSERT INTO t_results (step, ok, detail) VALUES ('5. נשמר המשקל שנשקל בפועל', abs(mv.weight_kg - round(w6 * L1 / 6 * Q1 * 1.03, 2)) < 0.01, mv.weight_kg || ' ק״ג');
    SELECT COALESCE(SUM(CASE WHEN to_state = 'painted' AND to_color = C1 THEN qty WHEN from_state = 'painted' AND from_color = C1 THEN -qty ELSE 0 END), 0) INTO v
      FROM public.stock_movements WHERE profile_id = P1 AND length_m = L1 AND ref = num;
    INSERT INTO t_results (step, ok, detail) VALUES ('5. המלאי הצבוע עלה, אצל הצבעי התאפס', v = Q1
        AND (SELECT COALESCE(SUM(CASE WHEN to_state = 'painter' THEN qty WHEN from_state = 'painter' THEN -qty ELSE 0 END), 0)
               FROM public.stock_movements WHERE ref = num) = 0, 'צבוע ' || v);
    r := public.klil_orders_update(adm_token, num, jsonb_build_object('status', 'מוכן לאספקה'));

    -- ---------- 6. ניפוק ללקוח ----------
    r := public.klil_stock_add(adm_token, jsonb_build_array(
        jsonb_build_object('mtype', 'issue', 'profileId', P1, 'lengthM', L1, 'qty', Q1, 'fromState', 'painted', 'fromColor', C1, 'ref', num),
        jsonb_build_object('mtype', 'issue', 'profileId', P2, 'lengthM', L2, 'qty', Q2, 'fromState', 'raw', 'fromColor', '', 'ref', num)));
    INSERT INTO t_results (step, ok, detail) VALUES ('6. ניפוק לפי הזמנה', (r->>'ok')::boolean, COALESCE(r->>'reason', jsonb_array_length(r->'movements') || ' שורות'));
    SELECT COALESCE(SUM(CASE WHEN to_state = 'painted' THEN qty WHEN from_state = 'painted' THEN -qty ELSE 0 END), 0) INTO v
      FROM public.stock_movements WHERE ref = num AND profile_id = P1;
    INSERT INTO t_results (step, ok, detail) VALUES ('6. הצבוע ירד חזרה ל-0', v = 0, v::text);
    SELECT COALESCE(SUM(CASE WHEN to_state = 'raw' THEN qty WHEN from_state = 'raw' THEN -qty ELSE 0 END), 0) INTO v
      FROM public.stock_movements WHERE profile_id = P2 AND length_m = L2;
    INSERT INTO t_results (step, ok, detail) VALUES ('6. הגולמי של הפרופיל השני ירד', v = raw2_before - Q2, raw2_before || ' → ' || v);
    r := public.klil_stock_add(adm_token, jsonb_build_array(
        jsonb_build_object('mtype', 'issue', 'profileId', P1, 'lengthM', L1, 'qty', 1, 'fromState', 'painted', 'fromColor', C1, 'ref', num)));
    INSERT INTO t_results (step, ok, detail) VALUES ('6. אי אפשר לנפק אותה הזמנה פעמיים', r->>'reason' = 'already_issued', COALESCE(r->>'reason', 'נופקה שוב!'));

    -- ---------- 7. ביטול תנועה ----------
    SELECT id INTO first_id FROM public.stock_movements WHERE ref = num AND mtype = 'issue' AND profile_id = P2;
    r := public.klil_stock_cancel(adm_token, first_id, 'בדיקה');
    SELECT COALESCE(SUM(CASE WHEN to_state = 'raw' THEN qty WHEN from_state = 'raw' THEN -qty ELSE 0 END), 0) INTO v
      FROM public.stock_movements WHERE profile_id = P2 AND length_m = L2;
    INSERT INTO t_results (step, ok, detail) VALUES ('7. ביטול מחזיר את המלאי', (r->>'ok')::boolean AND v = raw2_before, 'גולמי ' || v);
    r := public.klil_stock_cancel(adm_token, first_id, 'שוב');
    INSERT INTO t_results (step, ok, detail) VALUES ('7. אי אפשר לבטל פעמיים', r->>'reason' = 'already_canceled', COALESCE(r->>'reason', 'בוטל שוב!'));
    INSERT INTO t_results (step, ok, detail) VALUES ('7. התנועה המקורית לא נמחקה', EXISTS (SELECT 1 FROM public.stock_movements WHERE id = first_id AND canceled_by IS NOT NULL), 'תנועה #' || first_id);

    -- ---------- 8. אספקה וזמנים ----------
    r := public.klil_orders_update(adm_token, num, jsonb_build_object('status', 'סופק', 'delivered_date', to_char(NOW(), 'YYYY-MM-DD')));
    SELECT * INTO o FROM public.orders WHERE order_number = num;
    SELECT string_agg(e->>'s', ' → ' ORDER BY ord) INTO hist FROM jsonb_array_elements(o.status_history) WITH ORDINALITY x(e, ord);
    INSERT INTO t_results (step, ok, detail) VALUES ('8. כל מעברי הסטטוס נרשמו עם שעה', jsonb_array_length(o.status_history) = 5
        AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(o.status_history) e WHERE e->>'at' IS NULL), hist);
    UPDATE public.orders SET status_history = '[]'::jsonb WHERE order_number = num;
    SELECT * INTO o FROM public.orders WHERE order_number = num;
    INSERT INTO t_results (step, ok, detail) VALUES ('8. אי אפשר למחוק את היסטוריית הסטטוסים', jsonb_array_length(o.status_history) = 5, jsonb_array_length(o.status_history) || ' מעברים');

    -- ---------- 9. נתונים שניתוח המכירות צריך ----------
    INSERT INTO t_results (step, ok, detail) VALUES ('9. לכל שורה בהזמנה יש פרופיל, כמות, אורך, צבע ומשקל',
        NOT EXISTS (SELECT 1 FROM jsonb_array_elements(o.items) it
                     WHERE COALESCE(it->>'itemId', '') = '' OR COALESCE((it->>'qty')::numeric, 0) <= 0
                        OR COALESCE((it->>'length')::numeric, 0) <= 0 OR COALESCE(it->>'color', '') = '' OR COALESCE((it->>'weight')::numeric, 0) <= 0),
        jsonb_array_length(o.items) || ' שורות');

    -- ---------- 10. בריאות המלאי האמיתי (לא קשור להזמנת הבדיקה) ----------
    SELECT count(*) INTO v FROM (
        SELECT pid, len, st, c, SUM(q) b FROM (
            SELECT profile_id pid, length_m len, to_state st, CASE WHEN to_state = 'raw' THEN '' ELSE to_color END c, qty q
              FROM public.stock_movements WHERE to_state IS NOT NULL AND ref <> num
            UNION ALL
            SELECT profile_id, length_m, from_state, CASE WHEN from_state = 'raw' THEN '' ELSE from_color END, -qty
              FROM public.stock_movements WHERE from_state IS NOT NULL AND ref <> num) u
         GROUP BY 1, 2, 3, 4) x WHERE b < 0;
    INSERT INTO t_results (step, ok, detail) VALUES ('10. אין יתרות מינוס במלאי', v = 0, v || ' יתרות במינוס');
    SELECT count(*) INTO v FROM public.stock_movements WHERE weight_kg IS NULL;
    INSERT INTO t_results (step, ok, detail) VALUES ('10. לכל תנועת מלאי יש משקל', v = 0, v || ' תנועות בלי משקל');
    SELECT count(*) INTO v FROM public.stock_movements m
     WHERE m.length_m <> 6 AND NOT EXISTS (SELECT 1 FROM public.stock_settings s WHERE s.profile_id = m.profile_id AND m.length_m = ANY(s.lengths));
    INSERT INTO t_results (step, ok, detail) VALUES ('10. כל אורך במלאי מוגדר לפרופיל', v = 0, v || ' תנועות באורך לא מוגדר');
    SELECT count(*) INTO v FROM public.stock_movements m
     WHERE NOT EXISTS (SELECT 1 FROM public.catalog_profiles c WHERE c.profile_id = m.profile_id AND NOT COALESCE(c.deleted, FALSE));
    INSERT INTO t_results (step, ok, detail) VALUES ('10. כל פרופיל במלאי קיים בקטלוג', v = 0, v || ' תנועות של פרופיל שלא בקטלוג');
EXCEPTION WHEN OTHERS THEN
    INSERT INTO t_results (step, ok, detail) VALUES ('💥 הבדיקה נעצרה בשגיאה', FALSE, SQLERRM);
END;
$test$;

SELECT n AS "#", CASE WHEN ok THEN '✅' ELSE '❌' END AS "תוצאה", step AS "בדיקה", detail AS "פירוט" FROM t_results ORDER BY n;

ROLLBACK;
