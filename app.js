import { getSessionProfile, onAuthStateChange, signIn, signOut } from "./src/auth.js";
import { deleteReservation, listReservations, saveReservation } from "./src/data.js";

const tables = [
  { id: "T01", seats: 8, zone: "Espace VIP", x: 21, y: 29 },
  { id: "T02", seats: 6, zone: "Espace VIP", x: 39, y: 24 },
  { id: "T03", seats: 8, zone: "Espace VIP", x: 61, y: 24 },
  { id: "T04", seats: 10, zone: "Espace VIP", x: 80, y: 29 },
  { id: "T05", seats: 6, zone: "Salle principale", x: 20, y: 51 },
  { id: "T06", seats: 8, zone: "Salle principale", x: 38, y: 43 },
  { id: "T07", seats: 8, zone: "Salle principale", x: 62, y: 43 },
  { id: "T08", seats: 6, zone: "Salle principale", x: 80, y: 51 },
  { id: "T09", seats: 6, zone: "Salle principale", x: 27, y: 74 },
  { id: "T10", seats: 8, zone: "Salle principale", x: 45, y: 76 },
  { id: "T11", seats: 8, zone: "Salle principale", x: 66, y: 76 },
  { id: "T12", seats: 10, zone: "Salle principale", x: 83, y: 73 }
];
const bottles = [
  { name: "Grey Goose", category: "Vodka", price: 220 },
  { name: "Belvedere", category: "Vodka", price: 250 },
  { name: "Don Julio 1942", category: "Tequila", price: 390 },
  { name: "Dom Pérignon", category: "Champagne", price: 480 },
  { name: "Armand de Brignac", category: "Champagne", price: 650 },
  { name: "Cristal", category: "Champagne", price: 720 }
];

const $ = (selector) => document.querySelector(selector);
let reservations = [];
let selectedDate = nextServiceDate();
let dateOffset = 0;
let selectedTable = null;
let currentUser = null;
let refreshInProgress = false;
let signingOut = false;

async function refreshReservations() {
  if (!currentUser || refreshInProgress) return;
  refreshInProgress = true;
  try {
    reservations = await listReservations();
    render();
    $("#app-error").hidden = true;
  } finally {
    refreshInProgress = false;
  }
}

function showApp(profile) {
  currentUser = profile;
  $("#app-shell").hidden = false;
  $("#auth-gate").hidden = true;
  $("#profile-name").textContent = profile.displayName;
  $("#profile-role").textContent = profile.role === "admin" ? "Administrateur" : "RP";
  $("#team-count").textContent = String(profile.memberCount).padStart(2, "0");
  $("#venue-dot").setAttribute("title", "Espace Supabase connecté");
  $("#venue-dot").classList.add("connected");
  const initials = profile.displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  $("#profile-avatar").textContent = initials || "MN";
  $("#top-avatar").textContent = initials || "MN";
  $("#auth-loading").hidden = true;
  $("#login-form").hidden = true;
  $("#app-error").hidden = true;
}

function showLogin(errorMessage = "") {
  currentUser = null;
  $("#app-shell").hidden = true;
  $("#auth-gate").hidden = false;
  $("#auth-loading").hidden = true;
  $("#login-form").hidden = false;
  $("#auth-error").textContent = errorMessage;
  $("#auth-error").hidden = !errorMessage;
}

async function initializeAuth() {
  onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT" || event === "USER_DELETED") {
      currentUser = null;
      reservations = [];
      showLogin(signingOut ? "" : "Votre session a été fermée ou a expiré. Veuillez vous reconnecter.");
    } else if (event === "TOKEN_REFRESHED" && !session) {
      showLogin("Votre session a expiré. Veuillez vous reconnecter.");
    }
  });
  try {
    const profile = await getSessionProfile();
    if (profile) {
      showApp(profile);
      await refreshReservations().catch((error) => showAppError(`Impossible de charger les réservations : ${error.message}`));
    } else {
      showLogin();
    }
  } catch (error) {
    showLogin(error.message);
  }
}

$("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("#login-submit");
  const error = $("#auth-error");
  button.disabled = true;
  button.textContent = "Connexion…";
  error.hidden = true;
  try {
    const { profile } = await signIn($("#login-email").value, $("#login-password").value);
    $("#login-password").value = "";
    showApp(profile);
    await refreshReservations().catch((loadError) => showAppError(`Connexion réussie, mais chargement des réservations impossible : ${loadError.message}`));
  } catch (loginError) {
    const message = loginError.message || "";
    error.textContent = /invalid login credentials/i.test(message)
      ? "Adresse e-mail ou mot de passe incorrect."
      : /email not confirmed/i.test(message)
        ? "Cette adresse e-mail n’a pas encore été confirmée. Contactez l’administrateur."
        : /fetch|network|failed to|timeout|abort|signal is aborted/i.test(message)
          ? "Connexion au service impossible. Vérifiez votre réseau puis réessayez."
          : message;
    error.hidden = false;
  } finally {
    button.disabled = false;
    button.innerHTML = 'Se connecter <span>→</span>';
  }
});
window.loginHandlerReady = true;

$("#sign-out").addEventListener("click", async () => {
  const button = $("#sign-out");
  button.disabled = true;
  signingOut = true;
  try {
    await signOut();
    showLogin();
  } catch (error) {
    showAppError(`Déconnexion impossible : ${error.message}`);
  } finally {
    signingOut = false;
    button.disabled = false;
  }
});

function showSaveStatus(message) {
  const status = $("#save-status");
  status.textContent = message;
  status.hidden = !message;
  if (message) window.setTimeout(() => { status.hidden = true; }, 4000);
}

function friendlyDatabaseError(error) {
  if (error.code === "23505") return "Cette table est déjà réservée pour cette date par un membre de l’équipe.";
  if (error.code === "42501") return "Votre compte n’a pas les droits nécessaires pour cette opération.";
  if (error.code === "PGRST116") return "Cette réservation a été supprimée ou n’est plus accessible.";
  return error.message || "Une erreur est survenue pendant l’enregistrement.";
}

function showAppError(message) {
  $("#app-error").textContent = message;
  $("#app-error").hidden = false;
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function nextServiceDate() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  while (date.getDay() !== 5 && date.getDay() !== 6) date.setDate(date.getDate() + 1);
  return date;
}

function serviceDates() {
  const first = nextServiceDate();
  if (first.getDay() === 6) {
    const dates = [first];
    for (let week = 0; week < 5; week++) {
      const friday = new Date(first);
      friday.setDate(first.getDate() + 6 + week * 7);
      dates.push(friday);
      const saturday = new Date(friday);
      saturday.setDate(friday.getDate() + 1);
      dates.push(saturday);
    }
    return dates;
  }
  const start = new Date(first);
  const dates = [];
  for (let week = 0; week < 5; week++) {
    const friday = new Date(start);
    friday.setDate(start.getDate() + week * 7);
    dates.push(friday);
    const saturday = new Date(friday);
    saturday.setDate(friday.getDate() + 1);
    dates.push(saturday);
  }
  return dates;
}

function currentReservations() {
  return reservations.filter((reservation) => reservation.date === dateKey(selectedDate));
}

function euro(value) {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(value) + " €";
}

function renderDates() {
  const dates = serviceDates().slice(dateOffset, dateOffset + 6);
  $("#date-strip").innerHTML = dates.map((date) => {
    const active = dateKey(date) === dateKey(selectedDate);
    const day = date.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");
    const number = date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" }).replace(".", "");
    return `<button class="date-option${active ? " active" : ""}" role="tab" aria-selected="${active}" data-date="${dateKey(date)}"><span>${day}</span><span>${number}</span></button>`;
  }).join("");
  $("#date-strip").querySelectorAll(".date-option").forEach((button) => {
    button.addEventListener("click", () => {
      selectedDate = new Date(`${button.dataset.date}T00:00:00`);
      selectedTable = null;
      resetPanel();
      refreshReservations().catch((error) => showAppError(`Impossible de charger les réservations : ${error.message}`));
    });
  });
}

function renderFloorplan() {
  const booked = new Map(currentReservations().map((item) => [item.tableId, item]));
  $("#floorplan").innerHTML = tables.map((table) => {
    const reservation = booked.get(table.id);
    const selected = selectedTable?.id === table.id;
    return `<button class="table-marker${reservation ? " booked" : ""}${selected ? " selected" : ""}" style="left:${table.x}%;top:${table.y}%" data-table="${table.id}" aria-label="Table ${table.id.slice(1)}, ${reservation ? `réservée par ${escapeHtml(reservation.client)}` : "disponible"}, ${table.seats} places" title="${reservation ? escapeHtml(reservation.client) : "Disponible"}">${table.id}<small>${table.seats} pl.</small></button>`;
  }).join("");
  $("#floorplan").querySelectorAll(".table-marker").forEach((button) => button.addEventListener("click", () => selectTable(button.dataset.table)));
}

function renderStats() {
  const todayReservations = currentReservations();
  const guests = todayReservations.reduce((sum, item) => sum + Number(item.guests), 0);
  const budget = todayReservations.reduce((sum, item) => sum + Number(item.budget), 0);
  $("#reserved-count").textContent = todayReservations.length;
  $("#nav-count").textContent = todayReservations.length;
  $("#guest-count").textContent = guests;
  $("#budget-total").textContent = euro(budget);
  $("#available-count").textContent = tables.length - todayReservations.length;
  $("#reserved-caption").textContent = todayReservations.length === 1 ? "Pour cette soirée" : "Pour cette soirée";
  $("#floorplan").setAttribute("aria-label", `Plan de la salle, ${tables.length - todayReservations.length} tables disponibles sur ${tables.length}`);
}

function render() {
  renderDates();
  renderFloorplan();
  renderStats();
  $("#service-heading").textContent = `${selectedDate.toLocaleDateString("fr-FR", { weekday: "long" }).toUpperCase()} · 23H — 05H`;
}

function selectTable(id) {
  selectedTable = tables.find((table) => table.id === id);
  const reservation = currentReservations().find((item) => item.tableId === id);
  renderFloorplan();
  showPanel();
  $("#panel-empty").hidden = true;
  $("#booking-form").hidden = false;
  $("#table-id").value = id;
  $("#editing-id").value = reservation?.id || "";
  $("#selected-table-number").textContent = id;
  $("#selected-table-name").textContent = `Table ${id.slice(1)}`;
  $("#selected-table-capacity").textContent = `${selectedTable.seats} places · ${selectedTable.zone}`;
  $("#availability-pill").textContent = reservation ? "Réservée" : "Disponible";
  $("#availability-pill").classList.toggle("booked-pill", Boolean(reservation));
  $("#save-booking").innerHTML = reservation ? "Modifier la réservation <span>→</span>" : "Confirmer la table <span>→</span>";
  $("#cancel-booking").hidden = !reservation;
  $("#form-error").textContent = "";
  if (reservation) {
    $("#rp").value = reservation.rp;
    $("#client").value = reservation.client;
    $("#instagram").value = reservation.instagram || "";
    $("#guests").value = reservation.guests;
    $("#budget").value = reservation.budget;
  } else {
    $("#booking-form").reset();
    $("#table-id").value = id;
    $("#editing-id").value = "";
    $("#guests").value = Math.min(4, selectedTable.seats);
    $("#budget").value = 800;
  }
  updateBudget();
}

function showPanel() {
  $("#booking-panel").classList.add("panel-open");
}

function resetPanel() {
  $("#panel-empty").hidden = false;
  $("#panel-empty h3").textContent = "À vous de jouer";
  $("#panel-empty p").textContent = "Sélectionnez une table sur le plan pour consulter ses détails ou créer une réservation.";
  $("#booking-form").hidden = true;
  $("#booking-panel").classList.remove("panel-open");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function updateBudget() {
  const guests = Math.max(0, Number($("#guests").value) || 0);
  const budget = Math.max(0, Number($("#budget").value) || 0);
  const perPerson = guests ? budget / guests : 0;
  $("#budget-per-person").textContent = `${euro(perPerson)} / pers.`;
  const remaining = selectedTable ? selectedTable.seats - guests : 0;
  $("#seats-message").textContent = remaining >= 0 ? `${remaining} place${remaining === 1 ? "" : "s"} restante${remaining === 1 ? "" : "s"} sur cette table` : `Capacité dépassée de ${Math.abs(remaining)} place${remaining < -1 ? "s" : ""}`;
  $("#seats-message").classList.toggle("warning", remaining < 0);
  const options = bottles.filter((bottle) => bottle.price <= budget).sort((a, b) => b.price - a.price).slice(0, 3);
  $("#bottle-list").innerHTML = options.length ? options.map((bottle) => `<div class="bottle-option"><span>${bottle.name}<em>${bottle.category}</em></span><strong>${euro(bottle.price)}</strong></div>`).join("") : `<div class="no-bottles">Budget trop bas pour les bouteilles de la carte.</div>`;
}

$("#booking-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const id = $("#table-id").value;
  const editingId = $("#editing-id").value;
  const table = tables.find((item) => item.id === id);
  const guests = Number($("#guests").value);
  const budget = Number($("#budget").value);
  const error = $("#form-error");
  if (!$("#rp").value || !$("#client").value.trim()) {
    error.textContent = "Renseignez le RP et le nom du client pour continuer.";
    return;
  }
  if (!Number.isInteger(guests) || guests < 1 || guests > table.seats) {
    error.textContent = `Le nombre de clients doit être compris entre 1 et ${table.seats}.`;
    return;
  }
  if (!Number.isFinite(budget) || budget < 0) {
    error.textContent = "Le budget doit être un montant positif.";
    return;
  }
  const collision = reservations.find((item) => item.date === dateKey(selectedDate) && item.tableId === id && item.id !== editingId);
  if (collision) {
    error.textContent = "Cette table vient d’être réservée. Choisissez une autre table.";
    render();
    return;
  }
  const reservation = {
    ...(editingId ? { id: editingId } : {}),
    date: dateKey(selectedDate),
    tableId: id,
    rp: $("#rp").value,
    client: $("#client").value.trim(),
    instagram: $("#instagram").value.trim().replace(/^@/, ""),
    guests,
    budget
  };
  const saveButton = $("#save-booking");
  saveButton.disabled = true;
  try {
    const saved = await saveReservation(reservation, currentUser.id);
    const persistedReservation = { ...reservation, id: saved.id };
    reservations = editingId
      ? reservations.map((item) => item.id === editingId ? persistedReservation : item)
      : [...reservations, persistedReservation];
    render();
    selectTable(id);
    showSaveStatus("Réservation enregistrée dans Supabase.");
    await refreshReservations().catch((syncError) => showAppError(`Réservation enregistrée, mais actualisation impossible : ${syncError.message}`));
  } catch (saveError) {
    const message = friendlyDatabaseError(saveError);
    error.textContent = message;
    showAppError(`La réservation n’a pas pu être enregistrée : ${message}`);
    await refreshReservations().catch((refreshError) => showAppError(`Impossible de synchroniser les réservations : ${refreshError.message}`));
  } finally {
    saveButton.disabled = false;
  }
});

$("#cancel-booking").addEventListener("click", async () => {
  const id = $("#editing-id").value;
  if (!id) return;
  const cancelButton = $("#cancel-booking");
  cancelButton.disabled = true;
  try {
    await deleteReservation(id);
    selectedTable = null;
    await refreshReservations();
    resetPanel();
    showSaveStatus("Réservation supprimée de Supabase.");
  } catch (deleteError) {
    showAppError(`La réservation n’a pas pu être supprimée : ${friendlyDatabaseError(deleteError)}`);
  } finally {
    cancelButton.disabled = false;
  }
});

$("#guests").addEventListener("input", updateBudget);
$("#budget").addEventListener("input", updateBudget);
$("#new-booking").addEventListener("click", () => {
  const available = tables.find((table) => !currentReservations().some((item) => item.tableId === table.id));
  if (available) selectTable(available.id);
  else {
    showPanel();
    $("#panel-empty").hidden = false;
    $("#booking-form").hidden = true;
    $("#panel-empty h3").textContent = "Toutes les tables sont prises";
    $("#panel-empty p").textContent = "Essayez une autre date pour créer une nouvelle réservation.";
  }
});
$("#date-prev").addEventListener("click", () => { dateOffset = Math.max(0, dateOffset - 2); renderDates(); });
$("#date-next").addEventListener("click", () => { dateOffset = Math.min(4, dateOffset + 2); renderDates(); });
$("#today-button").addEventListener("click", () => {
  selectedDate = nextServiceDate();
  dateOffset = 0;
  selectedTable = null;
  resetPanel();
  refreshReservations().catch((error) => showAppError(`Impossible de charger les réservations : ${error.message}`));
});
$("#close-panel").addEventListener("click", resetPanel);

render();
initializeAuth().catch((error) => showLogin(error.message));
window.setInterval(() => {
  if (currentUser) refreshReservations().catch((error) => showAppError(`Synchronisation impossible : ${error.message}`));
}, 15000);
