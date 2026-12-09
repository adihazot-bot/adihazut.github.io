// הגדרות חיבור ל-Supabase - קליל גולן
const SUPABASE_URL = "https://ovmtaeqstvrmmecyskka.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_uhvTTuo8SDtM0YK2i7oZBw_pcvmnknQ";
const STORAGE_BASE_URL = "https://ovmtaeqstvrmmecyskka.supabase.co/storage/v1/object/public/product-images/";

window.SUPABASE_URL = SUPABASE_URL;
window.SUPABASE_ANON_KEY = SUPABASE_ANON_KEY;
window.STORAGE_BASE_URL = STORAGE_BASE_URL;

if (typeof window.supabase !== 'undefined' && typeof window.supabase.createClient === 'function') {
    try {
        window.supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
            auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
            realtime: { params: { eventsPerSecond: 20 } }
        });
    } catch (e) {
        console.warn('Supabase client init warning:', e);
    }
}

if (!window.supabaseClient) { console.error('[Klil] ספריית Supabase לא נטענה - אין סנכרון ענן!'); }
