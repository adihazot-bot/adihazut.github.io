// הגדרות חיבור ל-Supabase - קליל גולן
// הערה: מפתח anon (JWT) ולא sb_publishable, כי הספרייה שולחת אותו גם ב-Authorization והשרת דוחה מפתח מהסוג החדש (401).
const SUPABASE_URL = "https://ovmtaeqstvrmmecyskka.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im92bXRhZXFzdHZybW1lY3lza2thIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5NzM3MjksImV4cCI6MjExMTU0OTcyOX0.UJfktngfTDMFyMl-SUdtH_hRiUnJpiEdNnnm3hkJjfU";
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
