import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readAuthRedirect } from "./auth";

// Both values are public by design: the anon (publishable) key only identifies the project.
// What protects the data is the sign-in plus the row-level security in supabase/migrations.
// Never put the service_role (secret) key here or in any VITE_ variable.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseConfigured = Boolean(url && key);

// Read what a reset-email link brought back (a one-time code or an error) before anything else runs.
export const initialAuthRedirect =
  typeof window === "undefined"
    ? readAuthRedirect("", "")
    : readAuthRedirect(window.location.search, window.location.hash);

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url!, key!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // PKCE: a password-reset email comes back as /admin?code=…, which the client swaps for a
        // session in this browser only. It keeps tokens out of the address bar and leaves the
        // #/ page addresses free for the app's own pages.
        flowType: "pkce",
        detectSessionInUrl: true,
        storageKey: "iq-admin-auth",
      },
    })
  : null;

export const db = () => {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
};
