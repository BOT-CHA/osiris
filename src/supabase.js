import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env?.VITE_SUPABASE_URL?.trim();
const supabaseKey = import.meta.env?.VITE_SUPABASE_ANON_KEY?.trim();

function fetchWithTimeout(input, init = {}) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12000);
  const originalSignal = init.signal;
  const abortFromOriginal = () => controller.abort(originalSignal.reason);
  if (originalSignal?.aborted) abortFromOriginal();
  else originalSignal?.addEventListener("abort", abortFromOriginal, { once: true });

  return fetch(input, { ...init, signal: controller.signal }).finally(() => {
    window.clearTimeout(timeout);
    originalSignal?.removeEventListener("abort", abortFromOriginal);
  });
}

export const supabaseConfigError = !supabaseUrl || !supabaseKey
  ? "La configuration Supabase est absente. Définissez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY au moment du build."
  : null;

export const supabase = supabaseConfigError
  ? null
  : createClient(supabaseUrl, supabaseKey, {
      global: { fetch: fetchWithTimeout },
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
