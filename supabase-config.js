// הגדרות חיבור ל-Supabase - קליל גולן
const SUPABASE_URL = "https://qcuvyojflktthqjxsrim.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFjdXZ5b2pmbGt0dGhxanhzcmltIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDI4MjkwNzYsImV4cCI6MjA1ODQwNTA3Nn0.placeholder";
const STORAGE_BASE_URL = "https://qcuvyojflktthqjxsrim.supabase.co/storage/v1/object/public/product-images/";

window.SUPABASE_URL = SUPABASE_URL;
window.STORAGE_BASE_URL = STORAGE_BASE_URL;

if (typeof window.supabase !== 'undefined' && typeof window.supabase.createClient === 'function') {
    try {
        window.supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    } catch (e) {
        console.warn('Supabase client init warning:', e);
    }
}
