import { getSessionProfile, onAuthStateChange, signIn, signOut } from "./src/auth.js";
import { deleteReservation, listReservations, saveReservation } from "./src/data.js";
import { attachClients, saveClients } from "./clients.js";

const zones = {
  ultra: { name: "Ultra", price: "150 €", quotaMin: 150, min: 15, max: 17, color: "#d32f2f", p: [[228,317],[202,339],[255,339],[228,364]] },
  royal: { name: "Royal", price: "100–110 €", quotaMin: 100, min: 15, max: 17, color: "#7b1fc4", p: [[313,482],[313,505],[313,528]] },
  mini: { name: "Mini Royal", price: "100–110 €", quotaMin: 100, min: 10, max: 12, color: "#f5e000", p: [[311,311]] },
  piste: { name: "Piste / Estrade", price: "100–110 €", quotaMin: 100, min: 12, max: 14, color: "#2f5bd8", p: [[394,327],[394,353],[394,380],[425,465],[406,483],[388,501]] },
  vip: { name: "VIP", price: "70 €", quotaMin: 70, min: 10, max: 12, color: "#000000", p: [[132,295],[132,337],[132,378],[132,421]] },
  rotonde: { name: "Rotonde", price: "60 €", quotaMin: 60, min: 10, max: 12, color: "#6fbd45", p: [[158,489],[173,541],[224,556],[468,489],[457,543],[406,556]] },
  carre: { name: "Carré", price: "40 €", min: null, max: 40, color: "#f0964a", p: [[351,160],[383,160],[331,189],[331,226],[279,606],[313,606],[348,606]] }
};
let tableNumber = 0;
const tables = Object.values(zones).flatMap((z) => z.p.map(([x, y], i) => ({
  id: `T${String(++tableNumber).padStart(2, "0")}`,
  label: z.p.length > 1 ? `${z.name} ${i + 1}` : z.name,
  short: String(i + 1), zone: z, seats: z.max,
  x: (x - 90) / 4.4, y: (y - 20) / 6.05
})));
const walls = "M412 31H465C500 33 519 55 520 90V310H499V448L486 463C500 530 470 572 430 572C410 570 400 560 395 560L371 590V618H258V580L240 560C200 585 145 565 140 510C139 490 145 475 158 463L143 449H101V270H311V141H412V31M412 141V175H453M492 175H520M282 293V340C280 370 260 392 234 396M282 330H338V296M371 311H417V393H371ZM198 433L213 418L284 488L269 503ZM284 535V464H344V535M344 492L360 506L429 436L413 419";

// Carte bouteilles (prix en €, service inclus)
const menu = `Grey Goose 70cl:280|Grey Goose 175cl:550|Grey Goose 300cl:1100|Ciroc Red Berry / Mango:300|Grey Goose Altius 70cl:600|Grey Goose Altius 175cl:1200|Patron Silver:350|Patron Reposado:450|Don Julio 1942 70cl:1100|Don Julio 1942 150cl:2400|Clase Azul Reposado 70cl:1100|Clase Azul Reposado 150cl:2200|Bacardi Blanco:250|Bacardi Anejo Cuatro:280|Bacardi Gran Reserva 8 años:300|Johnnie Walker Black Label:250|Jack Daniel’s:280|Chivas Regal 12 ans:300|Bombay Sapphire:250|Hendrick’s:300|Get 27:200|Moët & Chandon Brut 75cl:250|Moët & Chandon Brut 150cl:500|Laurent-Perrier Brut Casher:280|Veuve Clicquot:280|Perrier-Jouët Blanc de Blancs:380|Dom Pérignon 75cl:600|Dom Pérignon 150cl:1400|Dom Pérignon 300cl:7500|Dom Pérignon 600cl:28000|Armand de Brignac Gold 75cl:650|Armand de Brignac Gold 150cl:1300|Armand de Brignac Gold 300cl:5000|Veuve Clicquot Rosé:300|Armand de Brignac Rosé 75cl:1000|Armand de Brignac Rosé 150cl:2200|Armand de Brignac Rosé 300cl:12000|Dom Pérignon Rosé 75cl:1200|Dom Pérignon Rosé 150cl:2400|Pack 3 Moët & Chandon:700|Pack 4 Moët & Chandon:900|Pack 2 Dom Pérignon + magnum Grey Goose:1600|Pack magnum Armand de Brignac + magnum Grey Goose:1700|Shots (4cl) x10:50|Pack Red Bull x4:20|Pack Ginger Beer x4:20`
  .split("|").map((s) => { const [name, price] = s.split(":"); return { name, price: Number(price) }; }).sort((a, b) => b.price - a.price);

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
    reservations = await attachClients(await listReservations());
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
  $("#venue-dot").setAttribute("title", "Espace Supabase connecté");
  $("#venue-dot").classList.add("connected");
  const initials = profile.displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  $("#profile-avatar").textContent = initials || "OS";
  $("#top-avatar").textContent = initials || "OS";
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

function quotaPerClient(reservation) {
  const guests = Number(reservation?.guests) || 0;
  const budget = Number(reservation?.budget) || 0;
  return guests > 0 ? budget / guests : null;
}

function formatQuota(value) {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(value) + " €";
}

function quotaReference(zone) {
  return zone.quotaMin == null ? "Non défini" : `${zone.price} / pers.`;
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
  const liveClients = selectedTable ? readClients() : null;
  const liveBudget = liveClients?.reduce((sum, client) => sum + (client.budget || 0), 0) ?? 0;
  $("#floorplan").innerHTML = `<svg viewBox="90 20 440 605" aria-hidden="true"><path d="${walls}"/></svg>` + tables.map((t) => {
    const r = booked.get(t.id);
    const isEditingThisTable = selectedTable?.id === t.id && $("#booking-form") && !$("#booking-form").hidden;
    const quota = isEditingThisTable
      ? (liveClients.length ? liveBudget / liveClients.length : null)
      : (r ? quotaPerClient(r) : null);
    const hasReference = t.zone.quotaMin != null;
    const quotaClass = quota == null || !hasReference ? "" : quota >= t.zone.quotaMin ? " quota-good" : " quota-low";
    const quotaText = quota == null ? "" : `${formatQuota(quota)}`;
    const referenceText = hasReference ? ` · indicatif ${quotaReference(t.zone)}` : " · indicatif non défini";
    const label = `${t.label}, ${r ? `réservée · quota ${quotaText}/pers.${referenceText}` : "disponible"}`;
    return `<button class="table-marker${r ? " booked" : ""}${quotaClass}${selectedTable?.id === t.id ? " selected" : ""}" style="left:${t.x}%;top:${t.y}%;--zone:${t.zone.color}" data-table="${t.id}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${r ? quotaText : t.short}</button>`;
  }).join("");
  $("#floorplan").querySelectorAll(".table-marker").forEach((b) => b.addEventListener("click", () => selectTable(b.dataset.table)));
  $("#zone-legend").innerHTML = Object.values(zones).map((z) => `<span><i style="background:${z.color}"></i>${z.name} · ${z.price}${z.min ? ` · ${z.min}–${z.max} pers.` : ""}</span>`).join("");
}

function renderTopRp() {
  const scores = {};
  currentReservations().forEach((r) => { scores[r.rp] = (scores[r.rp] || 0) + Number(r.guests); });
  const ranking = Object.entries(scores).sort((x, y) => y[1] - x[1]);
  $("#top-rp").innerHTML = ranking.length ? ranking.map(([name, n]) => `<li><span>${escapeHtml(name)}</span><b>${n} client${n > 1 ? "s" : ""}</b></li>`).join("") : "<li>Aucun client</li>";
}

function renderStats() {
  const todayReservations = currentReservations();
  const guests = todayReservations.reduce((sum, item) => sum + Number(item.guests), 0);
  const budget = todayReservations.reduce((sum, item) => sum + Number(item.budget), 0);
  $("#reserved-count").textContent = todayReservations.length;
  $("#nav-count").textContent = todayReservations.length;
  $("#guest-count").textContent = guests;
  $("#budget-total").textContent = euro(budget);
  renderTopRp();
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
  $("#selected-table-number").textContent = selectedTable.short;
  $("#selected-table-name").textContent = selectedTable.label;
  $("#selected-table-capacity").textContent = `${selectedTable.zone.min ? `${selectedTable.zone.min}–${selectedTable.zone.max} personnes · ` : ""}repère ${selectedTable.zone.price}`;
  $("#selected-table-quota").textContent = selectedTable.zone.quotaMin == null ? "Quota indicatif non défini" : `Quota indicatif : ${quotaReference(selectedTable.zone)}`;
  $("#availability-pill").textContent = reservation ? "Réservée" : "Disponible";
  $("#availability-pill").classList.toggle("booked-pill", Boolean(reservation));
  $("#save-booking").innerHTML = reservation ? "Modifier la réservation <span>→</span>" : "Confirmer la table <span>→</span>";
  $("#cancel-booking").hidden = !reservation;
  $("#form-error").textContent = "";
  $("#booking-form").reset();
  $("#table-id").value = id;
  $("#editing-id").value = reservation?.id || "";
  $("#rp").value = reservation?.rp || "";
  $("#client-rows").innerHTML = "";
  (reservation?.clients || [{}]).forEach(addClientRow);
  updateBudget();
}

function addClientRow(client = {}) {
  const row = document.createElement("div");
  row.className = "client-row";
  row.innerHTML = `<input class="c-insta" placeholder="Insta client" aria-label="Instagram du client" maxlength="40" value="${escapeHtml(client.instagram || "")}"><input class="c-budget" type="number" min="0" step="any" placeholder="Budget €" aria-label="Budget du client" value="${escapeHtml(client.budget ?? "")}"><button type="button" aria-label="Retirer ce client">×</button>`;
  row.querySelector("button").addEventListener("click", () => { row.remove(); updateBudget(); });
  $("#client-rows").append(row);
}

function readClients() {
  return [...document.querySelectorAll(".client-row")].map((row) => ({
    instagram: row.querySelector(".c-insta").value.trim().replace(/^@/, ""),
    budget: row.querySelector(".c-budget").value === "" ? null : Number(row.querySelector(".c-budget").value)
  })).filter((c) => c.instagram || c.budget !== null);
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

function suggestions(total) {
  const build = (first) => {
    const items = [first];
    let rest = total - first.price;
    while (items.length < 8) {
      const next = menu.find((b) => b.price <= rest && b.price >= 200);
      if (!next) break;
      items.push(next);
      rest -= next.price;
    }
    return { items, rest };
  };
  const seen = new Set();
  return menu.filter((b) => b.price <= total && b.price >= 200).map(build)
    .sort((x, y) => x.rest - y.rest || x.items.length - y.items.length)
    .filter(({ items }) => !seen.has(items[0].name.split(" ")[0]) && seen.add(items[0].name.split(" ")[0]))
    .slice(0, 3);
}

function updateBudget() {
  const clients = readClients();
  const total = clients.reduce((sum, c) => sum + (c.budget || 0), 0);
  $("#group-count").textContent = `${clients.length} client${clients.length > 1 ? "s" : ""} · total table`;
  $("#group-total").textContent = euro(total);
  if (selectedTable) {
    const liveQuota = clients.length ? total / clients.length : null;
    const reference = selectedTable.zone.quotaMin;
    const quotaElement = $("#selected-table-quota");
    if (liveQuota == null) {
      quotaElement.textContent = `Quota indicatif : ${quotaReference(selectedTable.zone)} · quota réel en attente`;
      quotaElement.classList.remove("quota-good", "quota-low");
    } else {
      quotaElement.textContent = `Quota : ${formatQuota(liveQuota)} / pers. · indicatif : ${quotaReference(selectedTable.zone)}`;
      quotaElement.classList.toggle("quota-good", reference != null && liveQuota >= reference);
      quotaElement.classList.toggle("quota-low", reference != null && liveQuota < reference);
    }
  }
  $("#group-list").innerHTML = clients.map((c) => `<li><span>@${escapeHtml(c.instagram || "?")}</span><b>${euro(c.budget || 0)}</b></li>`).join("");
  const max = selectedTable?.seats ?? 0;
  $("#seats-message").textContent = clients.length > max ? `Capacité conseillée dépassée (${max})` : `${max - clients.length} place(s) restante(s)`;
  $("#seats-message").classList.toggle("warning", clients.length > max);
  const options = suggestions(total);
  $("#bottle-list").innerHTML = options.length ? options.map(({ items, rest }) => `<div class="bottle-option"><span>${items.map((b) => b.name).join(" + ")}<em>reste ${euro(rest)}</em></span><strong>${euro(total - rest)}</strong></div>`).join("") : `<div class="no-bottles">Il faut au moins 200 € pour une bouteille.</div>`;
  // Recalculer aussi le quota affiché directement sur le plan, sans attendre l'enregistrement.
  renderFloorplan();
}

$("#booking-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const id = $("#table-id").value;
  const editingId = $("#editing-id").value;
  const table = tables.find((item) => item.id === id);
  const clients = readClients();
  const guests = clients.length;
  const budget = clients.reduce((sum, c) => sum + (c.budget || 0), 0);
  const error = $("#form-error");
  if (!$("#rp").value || !guests || clients.some((c) => !c.instagram || !(c.budget >= 0) || c.budget === null)) {
    error.textContent = "Choisissez un RP, puis renseignez l’Insta et le budget de chaque client.";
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
    client: `Groupe ${clients[0].instagram}`.slice(0, 70),
    instagram: clients[0].instagram,
    guests,
    budget
  };
  const saveButton = $("#save-booking");
  saveButton.disabled = true;
  try {
    const saved = await saveReservation(reservation, currentUser.id);
    $("#editing-id").value = saved.id;
    await saveClients(saved.id, clients);
    const persistedReservation = { ...reservation, id: saved.id, clients };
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

$("#client-rows").addEventListener("input", updateBudget);
$("#add-client").addEventListener("click", () => { addClientRow(); updateBudget(); });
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
