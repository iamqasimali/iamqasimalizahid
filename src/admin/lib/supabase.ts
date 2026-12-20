import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Both values are public by design: the anon (publishable) key only identifies the project.
// What protects the data is the sign-in plus the row-level security in supabase/migrations.
// Never put the service_role (secret) key here or in any VITE_ variable.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseConfigured = Boolean(url && key);

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url!, key!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: "iq-admin-auth",
      },
    })
  : null;

export const db = () => {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
};
