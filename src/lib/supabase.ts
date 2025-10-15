import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Vite exposes env vars prefixed with VITE_ via import.meta.env
const SUPABASE_URL = String(import.meta.env.VITE_SUPABASE_URL || '');
const SUPABASE_ANON_KEY = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '');

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  // Do not throw at module import time — some environments (editors, static analysis) may not provide env vars.
  console.warn('VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY not set. Fill .env.local with your Supabase values.');
}

// Create the real client only when env vars are present. Otherwise expose a proxy that throws a clear error when used.
let supabase: SupabaseClient;
if (SUPABASE_URL && SUPABASE_ANON_KEY) {
  supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
} else {
  // Friendly runtime proxy that fails when someone actually tries to use Supabase without configuring env vars.
  const proxy = new Proxy({}, {
    get() {
      return () => {
        throw new Error('Supabase client not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local and restart the dev server.');
      };
    }
  }) as unknown as SupabaseClient;
  supabase = proxy;
}

export default supabase;

// Optional small helpers used by the app
export async function getProjects() {
  const { data, error } = await supabase.from('projects').select('*');
  if (error) throw error;
  return data;
}

export async function getProjectDetails(id: number | string) {
  // fetch project with related tables (tasks, evolutions, risks, slippages, progress_history)
  // PostgREST relationship syntax: use foreign key relations (tasks(*) etc.)
  const { data, error } = await supabase
    .from('projects')
    .select('*, tasks(*), risks(*), slippages(*), progress_history(*)')
    .eq('id', id)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}
