import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env?.VITE_SUPABASE_URL?.trim();
const supabaseKey = import.meta.env?.VITE_SUPABASE_ANON_KEY?.trim();

export const supabaseConfigError = !supabaseUrl || !supabaseKey
  ? "La configuration Supabase est absente. Définissez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY au moment du build."
  : null;

export const supabase = supabaseConfigError
  ? null
  : createClient(supabaseUrl, supabaseKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true
      }
    });

export const workspaceId = "00000000-0000-4000-8000-000000000001";

export function throwIfError(error) {
  if (error) {
    const message = error.message || "Une erreur Supabase est survenue.";
    throw new Error(message);
  }
}
