import { requireSupabase } from "./auth.js";
import { throwIfError, workspaceId } from "./supabase.js";

export function mapReservation(row) {
  return {
    id: row.id,
    date: row.service_date,
    tableId: row.table_id,
    rp: row.rp,
    client: row.client,
    instagram: row.instagram,
    guests: row.guests,
    budget: Number(row.budget)
  };
}

export function reservationPayload(reservation) {
  return {
    service_date: reservation.date,
    table_id: reservation.tableId,
    rp: reservation.rp,
    client: reservation.client,
    instagram: reservation.instagram || "",
    guests: Number(reservation.guests),
    budget: Number(reservation.budget)
  };
}

export async function listReservations() {
  const client = requireSupabase();
  const { data, error } = await client
    .from("reservations")
    .select("id, service_date, table_id, rp, client, instagram, guests, budget")
    .eq("workspace_id", workspaceId)
    .order("service_date")
    .order("table_id");
  throwIfError(error);
  return data.map(mapReservation);
}

export async function saveReservation(reservation, userId) {
  const client = requireSupabase();
  const payload = reservationPayload(reservation);
  const result = reservation.id
    ? await client.from("reservations").update(payload).eq("id", reservation.id).select("id").single()
    : await client.from("reservations").insert({ ...payload, workspace_id: workspaceId, created_by: userId }).select("id").single();
  throwIfError(result.error);
  return result.data;
}

export async function deleteReservation(id) {
  const client = requireSupabase();
  const { data, error } = await client.from("reservations").delete().eq("id", id).select("id").maybeSingle();
  throwIfError(error);
  if (!data) throw new Error("Cette réservation a déjà été supprimée ou vous n’y avez plus accès.");
}

export async function loadUserSettings(userId) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("user_settings")
    .select("settings")
    .eq("user_id", userId)
    .maybeSingle();
  throwIfError(error);
  return data?.settings ?? {};
}

export async function saveUserSettings(userId, settings) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("user_settings")
    .upsert({ user_id: userId, settings }, { onConflict: "user_id" })
    .select("settings")
    .single();
  throwIfError(error);
  return data.settings;
}

export async function listUserData(userId, dataType) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("app_data")
    .select("id, data_type, data, created_at, updated_at")
    .eq("user_id", userId)
    .eq("data_type", dataType)
    .order("updated_at", { ascending: false });
  throwIfError(error);
  return data;
}

export async function saveUserData(userId, dataType, value) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("app_data")
    .insert({ user_id: userId, data_type: dataType, data: value })
    .select("id, data_type, data, created_at, updated_at")
    .single();
  throwIfError(error);
  return data;
}
