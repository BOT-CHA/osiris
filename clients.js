// Lit et écrit la colonne "clients" avec la session Supabase déjà ouverte.
const url = `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/reservations`;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

function accessToken() {
  for (const name of Object.keys(localStorage)) {
    try {
      const value = JSON.parse(localStorage.getItem(name));
      if (value?.access_token && value?.refresh_token) return value.access_token;
    } catch { /* autre donnée */ }
  }
  throw new Error("Session introuvable, reconnectez-vous.");
}

async function request(query, options = {}) {
  const response = await fetch(url + query, {
    ...options,
    headers: { apikey: key, Authorization: `Bearer ${accessToken()}`, "Content-Type": "application/json", Prefer: "return=representation" }
  });
  if (!response.ok) throw new Error(`Liste des clients : erreur ${response.status}`);
  return response.json();
}

export async function attachClients(reservations) {
  const rows = await request("?select=id,clients");
  const byId = new Map(rows.map((row) => [row.id, row.clients]));
  return reservations.map((r) => {
    let clients = byId.get(r.id);
    if (!clients?.length) {
      const count = Number(r.guests) || 1;
      clients = Array.from({ length: count }, () => ({ instagram: r.instagram || r.client, budget: Math.round(Number(r.budget) / count * 100) / 100 }));
    }
    return { ...r, clients };
  });
}

export async function saveClients(id, clients) {
  const rows = await request(`?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ clients }) });
  if (!rows.length) throw new Error("La liste des clients n’a pas été enregistrée.");
}
