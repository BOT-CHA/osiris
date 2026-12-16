import { supabase, supabaseConfigError, throwIfError, workspaceId } from "./supabase.js";

function withTimeout(promise, milliseconds, message) {
  let timeout;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timeout = window.setTimeout(() => reject(new Error(message)), milliseconds);
    })
  ]).finally(() => window.clearTimeout(timeout));
}

export function requireSupabase() {
  if (supabaseConfigError) throw new Error(supabaseConfigError);
  return supabase;
}

export async function getCurrentProfile(user) {
  const client = requireSupabase();
  const [
    { data: profile, error: profileError },
    { data: membership, error: membershipError },
    { count: memberCount, error: memberCountError }
  ] = await withTimeout(
    Promise.all([
      client.from("profiles").select("id, username, display_name, avatar_url").eq("id", user.id).maybeSingle(),
      client.from("workspace_members").select("role").eq("workspace_id", workspaceId).eq("user_id", user.id).maybeSingle(),
      client.from("workspace_members").select("user_id", { count: "exact", head: true }).eq("workspace_id", workspaceId)
    ]),
    12000,
    "Le chargement du profil prend trop de temps. Vérifiez votre connexion."
  );
  throwIfError(profileError);
  throwIfError(membershipError);
  throwIfError(memberCountError);
  if (!membership) {
    await client.auth.signOut();
    throw new Error("Ce compte n’a pas encore accès à l’espace Maison Noire. Demandez à l’administrateur de l’ajouter.");
  }
  return {
    id: user.id,
    email: user.email || "",
    displayName: profile?.display_name || user.email || "Membre de l’équipe",
    username: profile?.username || "",
    avatarUrl: profile?.avatar_url || "",
    role: membership.role,
    memberCount: memberCount || 0
  };
}

export async function signIn(email, password) {
  const client = requireSupabase();
  const { data, error } = await withTimeout(
    client.auth.signInWithPassword({ email: email.trim(), password }),
    12000,
    "La connexion prend trop de temps. Vérifiez votre réseau puis réessayez."
  );
  throwIfError(error);
  if (!data.user) throw new Error("La connexion n’a pas renvoyé de compte utilisateur.");
  try {
    const profile = await getCurrentProfile(data.user);
    return { session: data.session, profile };
  } catch (error) {
    await client.auth.signOut();
    throw error;
  }
}

export async function signOut() {
  const client = requireSupabase();
  const { error } = await client.auth.signOut();
  throwIfError(error);
}

export async function getSessionProfile() {
  const client = requireSupabase();
  const { data, error } = await withTimeout(
    client.auth.getSession(),
    8000,
    "La vérification de session prend trop de temps. Connectez-vous à nouveau."
  );
  throwIfError(error);
  if (!data.session?.user) return null;
  return getCurrentProfile(data.session.user);
}

export function onAuthStateChange(callback) {
  const client = requireSupabase();
  return client.auth.onAuthStateChange((event, session) => callback(event, session));
}
