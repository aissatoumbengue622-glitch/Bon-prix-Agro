"use strict";

const STORAGE_KEY = "bon-prix-agro-v1";
const REGIONS = [
  "Dakar", "Diourbel", "Fatick", "Kaffrine", "Kaolack", "Kédougou", "Kolda",
  "Louga", "Matam", "Saint-Louis", "Sédhiou", "Tambacounda", "Thiès", "Ziguinchor"
];
const CATEGORIES = [
  "Légumes", "Tubercules & Racines", "Condiments & Épices",
  "Fruits", "Céréales & Légumineuses", "Autre"
];
const PRODUCT_EMOJI = [
  [/oignon/i, "🧅"], [/tomate/i, "🍅"], [/chou|feuille/i, "🥬"],
  [/carotte/i, "🥕"], [/pomme de terre|patate|manioc/i, "🥔"],
  [/piment/i, "🌶️"], [/mangue/i, "🥭"], [/banane/i, "🍌"],
  [/orange/i, "🍊"], [/riz/i, "🍚"], [/mil|sorgho/i, "🌾"],
  [/ma[iï]s/i, "🌽"], [/arachide|ni[eé]b[eé]/i, "🥜"]
];

let state = loadState();
let installPrompt = null;
let toastTimeout;

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      records: Array.isArray(saved.records) ? saved.records.filter(isRecord) : [],
      cart: Array.isArray(saved.cart) ? saved.cart.filter((item) => item && typeof item.id === "string" && Number.isInteger(item.qty) && item.qty > 0) : []
    };
  } catch (error) {
    console.error("Impossible de lire les données locales.", error);
    return { records: [], cart: [] };
  }
}

function isRecord(item) {
  return item && typeof item.id === "string" &&
    typeof item.product === "string" && Number(item.price) > 0 &&
    typeof item.region === "string" && typeof item.market === "string";
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.error("Impossible d’enregistrer les données localement.", error);
    showToast("Enregistrement impossible. Libérez de l’espace ou exportez vos données.");
    return false;
  }
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function dateToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function formatPrice(value) {
  return Number(value).toLocaleString("fr-FR");
}

function formatDate(value) {
  if (!value) return "Date inconnue";
  const parts = value.split("-");
  if (parts.length !== 3) return escapeHTML(value);
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function iconFor(product) {
  const match = PRODUCT_EMOJI.find(([pattern]) => pattern.test(product));
  return match ? match[1] : "🧺";
}

function init() {
  const regionSelect = document.getElementById("region");
  const filter = document.getElementById("region-filter");
  for (const region of REGIONS) {
    regionSelect.add(new Option(region, region));
    filter.add(new Option(region, region));
  }
  const categoryFilter = document.getElementById("category-filter");
  for (const category of CATEGORIES) categoryFilter.add(new Option(category, category));
  document.getElementById("record-date").value = dateToday();
  bindEvents();
  render();
  updateConnectionStatus();
  window.addEventListener("online", updateConnectionStatus);
  window.addEventListener("offline", updateConnectionStatus);
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event;
    document.getElementById("install-button").hidden = false;
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    document.getElementById("install-button").hidden = true;
    showToast("Bon Prix Agro est installé.");
  });
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch((error) => {
        console.error("Enregistrement hors ligne impossible.", error);
      });
    });
  }
}

function bindEvents() {
  document.getElementById("entry-form").addEventListener("submit", saveEntry);
  document.getElementById("cancel-edit").addEventListener("click", resetForm);
  document.getElementById("search").addEventListener("input", renderRecords);
  ["region-filter", "category-filter", "type-filter"].forEach((id) => {
    document.getElementById(id).addEventListener("change", renderRecords);
  });
  document.getElementById("compare-product").addEventListener("change", renderComparison);
  document.getElementById("import-file").addEventListener("change", importFile);
  document.getElementById("install-button").addEventListener("click", installApp);
  document.body.addEventListener("click", handleAction);
  document.getElementById("cart-dialog").addEventListener("click", (event) => {
    if (event.target === event.currentTarget) event.currentTarget.close();
  });
}

function handleAction(event) {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action, id } = button.dataset;
  if (action === "show-entry") {
    resetForm();
    document.getElementById("gestion").scrollIntoView({ behavior: "smooth" });
    document.getElementById("product").focus({ preventScroll: true });
  } else if (action === "clear-filters") {
    document.getElementById("search").value = "";
    document.getElementById("region-filter").value = "";
    document.getElementById("category-filter").value = "";
    document.getElementById("type-filter").value = "";
    renderRecords();
  } else if (action === "edit") {
    editRecord(id);
  } else if (action === "delete") {
    deleteRecord(id);
  } else if (action === "add-cart") {
    addToCart(id);
  } else if (action === "show-cart") {
    openCart();
  } else if (action === "close-dialog") {
    document.getElementById("cart-dialog").close();
  } else if (action === "cart-change") {
    changeCart(id, Number(button.dataset.delta));
  } else if (action === "export") {
    exportCSV();
  }
}

function saveEntry(event) {
  event.preventDefault();
  const id = document.getElementById("entry-id").value || `record-${crypto.randomUUID()}`;
  const previous = state.records.find((record) => record.id === id);
  const entry = {
    id,
    product: document.getElementById("product").value.trim(),
    category: document.getElementById("category").value,
    region: document.getElementById("region").value,
    department: document.getElementById("department").value.trim(),
    commune: document.getElementById("commune").value.trim(),
    market: document.getElementById("market").value.trim(),
    price: Number(document.getElementById("price").value),
    unit: document.getElementById("unit").value.trim(),
    type: document.getElementById("sale-type").value,
    date: document.getElementById("record-date").value,
    seller: document.getElementById("seller").value.trim(),
    createdAt: previous?.createdAt || Date.now()
  };
  if (!entry.product || !entry.department || !entry.commune || !entry.market || !entry.unit || !entry.date || !Number.isFinite(entry.price) || entry.price <= 0) {
    showToast("Vérifiez les champs obligatoires et le prix.");
    return;
  }
  state.records = [entry, ...state.records.filter((record) => record.id !== id)];
  persist();
  resetForm();
  render();
  showToast("Relevé enregistré sur cet appareil.");
}

function editRecord(id) {
  const record = state.records.find((item) => item.id === id);
  if (!record) return;
  document.getElementById("entry-id").value = record.id;
  document.getElementById("product").value = record.product;
  document.getElementById("category").value = record.category || "Autre";
  document.getElementById("region").value = record.region;
  document.getElementById("department").value = record.department || "";
  document.getElementById("commune").value = record.commune || "";
  document.getElementById("market").value = record.market;
  document.getElementById("price").value = record.price;
  document.getElementById("unit").value = record.unit || "kg";
  document.getElementById("sale-type").value = record.type || "Détail";
  document.getElementById("record-date").value = record.date || dateToday();
  document.getElementById("seller").value = record.seller || "";
  document.getElementById("cancel-edit").hidden = false;
  document.querySelector("#entry-form button[type=submit]").textContent = "Enregistrer les modifications";
  document.getElementById("gestion").scrollIntoView({ behavior: "smooth" });
  document.getElementById("product").focus({ preventScroll: true });
}

function resetForm() {
  const form = document.getElementById("entry-form");
  form.reset();
  document.getElementById("entry-id").value = "";
  document.getElementById("record-date").value = dateToday();
  document.getElementById("unit").value = "kg";
  document.getElementById("cancel-edit").hidden = true;
  document.querySelector("#entry-form button[type=submit]").textContent = "Enregistrer le relevé";
}

function deleteRecord(id) {
  if (!window.confirm("Supprimer ce relevé de cet appareil ?")) return;
  state.records = state.records.filter((record) => record.id !== id);
  state.cart = state.cart.filter((item) => item.id !== id);
  persist();
  render();
  showToast("Relevé supprimé.");
}

function filteredRecords() {
  const query = document.getElementById("search").value.trim().toLocaleLowerCase("fr");
  const region = document.getElementById("region-filter").value;
  const category = document.getElementById("category-filter").value;
  const type = document.getElementById("type-filter").value;
  return state.records.filter((record) => {
    if (region && record.region !== region) return false;
    if (category && record.category !== category) return false;
    if (type && (record.type || "Détail") !== type) return false;
    const text = [record.product, record.region, record.department, record.commune, record.market, record.seller].join(" ").toLocaleLowerCase("fr");
    return !query || text.includes(query);
  }).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
}

function render() {
  renderRecords();
  renderStats();
  renderComparisonOptions();
  renderCartCount();
}

function renderRecords() {
  const records = filteredRecords();
  document.getElementById("results-count").textContent = `${records.length} résultat${records.length === 1 ? "" : "s"}`;
  const list = document.getElementById("price-list");
  if (!records.length) {
    const hasAny = state.records.length > 0;
    list.innerHTML = `<div class="empty"><strong>${hasAny ? "Aucun résultat pour ces filtres" : "Aucun relevé pour le moment"}</strong><p>${hasAny ? "Essayez d’effacer les filtres." : "Ajoutez un relevé réel ou importez vos données. Aucun prix fictif n’est préchargé."}</p></div>`;
    return;
  }
  list.innerHTML = records.map((record) => `
    <article class="price-card">
      <div>
        <div class="card-top">
          <span class="product-icon" aria-hidden="true">${iconFor(record.product)}</span>
          <div><span class="category-tag">${escapeHTML(record.category || "Autre")}</span><span class="type-tag">${escapeHTML(record.type || "Détail")}</span><h3>${escapeHTML(record.product)}</h3></div>
        </div>
        <p class="location">📍 ${escapeHTML(record.market)}</p>
        <p class="sub-location">${escapeHTML(record.region)} · ${escapeHTML(record.department || "")} · ${escapeHTML(record.commune || "")}</p>
        ${record.seller ? `<p class="seller">Vendeur : ${escapeHTML(record.seller)}</p>` : ""}
        <span class="record-date">Fixé le ${formatDate(record.date)}</span>
      </div>
      <div class="card-bottom">
        <div class="price-value">${formatPrice(record.price)} FCFA <small>/ ${escapeHTML(record.unit || "unité")}</small></div>
        <div class="card-actions">
          <button class="small-button" type="button" data-action="add-cart" data-id="${escapeHTML(record.id)}" aria-label="Ajouter ${escapeHTML(record.product)} au panier" title="Ajouter au panier">＋</button>
          <button class="small-button" type="button" data-action="edit" data-id="${escapeHTML(record.id)}" aria-label="Modifier ${escapeHTML(record.product)}" title="Modifier">✎</button>
          <button class="small-button" type="button" data-action="delete" data-id="${escapeHTML(record.id)}" aria-label="Supprimer ${escapeHTML(record.product)}" title="Supprimer">×</button>
        </div>
      </div>
    </article>`).join("");
}

function renderStats() {
  const products = new Set(state.records.map((record) => record.product.toLocaleLowerCase("fr")));
  const newest = state.records.reduce((date, record) => record.date && record.date > date ? record.date : date, "");
  document.getElementById("stat-count").textContent = state.records.length.toLocaleString("fr-FR");
  document.getElementById("stat-products").textContent = products.size.toLocaleString("fr-FR");
  document.getElementById("stat-updated").textContent = newest ? formatDate(newest) : "—";
}

function renderComparisonOptions() {
  const select = document.getElementById("compare-product");
  const current = select.value;
  const products = [...new Set(state.records.map((record) => record.product))].sort((a, b) => a.localeCompare(b, "fr"));
  select.innerHTML = `<option value="">${products.length ? "Choisir un produit…" : "Ajoutez des relevés pour comparer"}</option>` +
    products.map((product) => `<option value="${escapeHTML(product)}">${escapeHTML(product)}</option>`).join("");
  select.value = products.includes(current) ? current : "";
  renderComparison();
}

function renderComparison() {
  const product = document.getElementById("compare-product").value;
  const matches = state.records.filter((record) => record.product === product).sort((a, b) => a.price - b.price);
  document.getElementById("comparison").innerHTML = matches.map((record, index) => `
    <div class="compare-item">
      <span class="category-tag">${index === 0 ? "Prix le plus bas" : escapeHTML(record.region)}</span>
      <strong>${formatPrice(record.price)} FCFA / ${escapeHTML(record.unit || "unité")}</strong>
      <p>${escapeHTML(record.market)} · ${escapeHTML(record.commune || "")}</p>
      <p>Relevé du ${formatDate(record.date)}</p>
    </div>`).join("");
}

function addToCart(id) {
  const record = state.records.find((item) => item.id === id);
  if (!record) return;
  const existing = state.cart.find((item) => item.id === id);
  if (existing) existing.qty += 1;
  else state.cart.push({ id, qty: 1 });
  persist();
  renderCartCount();
  showToast(`${record.product} ajouté au panier.`);
}

function renderCartCount() {
  document.getElementById("cart-count").textContent = state.cart.reduce((total, item) => total + item.qty, 0).toLocaleString("fr-FR");
}

function openCart() {
  const validItems = state.cart.map((item) => ({
    ...item, record: state.records.find((record) => record.id === item.id)
  })).filter((item) => item.record);
  state.cart = validItems.map(({ id, qty }) => ({ id, qty }));
  const items = document.getElementById("cart-items");
  const total = validItems.reduce((sum, item) => sum + item.record.price * item.qty, 0);
  items.innerHTML = validItems.length ? validItems.map(({ id, qty, record }) => `
    <div class="cart-row">
      <div><strong>${escapeHTML(record.product)}</strong><p>${qty} × ${formatPrice(record.price)} FCFA · ${escapeHTML(record.market)}</p></div>
      <div class="cart-qty"><button type="button" data-action="cart-change" data-id="${escapeHTML(id)}" data-delta="-1" aria-label="Diminuer">−</button><span>${qty}</span><button type="button" data-action="cart-change" data-id="${escapeHTML(id)}" data-delta="1" aria-label="Augmenter">+</button></div>
    </div>`).join("") : `<p class="small-note">Votre panier est vide. Ajoutez-y un relevé depuis la liste.</p>`;
  document.getElementById("cart-total").innerHTML = `<span>Total estimé</span><span>${formatPrice(total)} FCFA</span>`;
  const summary = validItems.map(({ qty, record }) => `${qty} × ${record.product} à ${record.market}`).join(", ");
  document.getElementById("whatsapp-order").href = `https://wa.me/?text=${encodeURIComponent(`Bonjour, voici mon panier estimé (${formatPrice(total)} FCFA) : ${summary}`)}`;
  document.getElementById("whatsapp-order").hidden = validItems.length === 0;
  renderCartCount();
  document.getElementById("cart-dialog").showModal();
}

function changeCart(id, delta) {
  const item = state.cart.find((entry) => entry.id === id);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) state.cart = state.cart.filter((entry) => entry.id !== id);
  persist();
  openCart();
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"' && quoted && text[i + 1] === '"') { cell += '"'; i += 1; }
    else if (char === '"') quoted = !quoted;
    else if ((char === "," || char === ";") && !quoted) { row.push(cell.trim()); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function normalizeHeader(value) {
  return String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
}

function importFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imported = file.name.toLowerCase().endsWith(".json")
        ? parseJSONRecords(String(reader.result))
        : parseCSVRecords(String(reader.result));
      if (!imported.length) throw new Error("Aucun relevé valide trouvé.");
      const knownIds = new Set(state.records.map((record) => record.id));
      for (const entry of imported) {
        if (knownIds.has(entry.id)) entry.id = `import-${crypto.randomUUID()}`;
        knownIds.add(entry.id);
      }
      state.records = [...imported, ...state.records];
      persist();
      render();
      showToast(`${imported.length} relevé(s) importé(s).`);
    } catch (error) {
      console.error("Import refusé.", error);
      showToast(error instanceof Error ? error.message : "Format de fichier invalide.");
    } finally {
      event.target.value = "";
    }
  };
  reader.onerror = () => showToast("Lecture du fichier impossible.");
  reader.readAsText(file);
}

function parseJSONRecords(text) {
  const parsed = JSON.parse(text);
  if (!Array.isArray(parsed)) throw new Error("Le JSON doit contenir un tableau de relevés.");
  return parsed.map((item, index) => {
    const record = normalizeImportedRecord(item, index);
    return record;
  }).filter(Boolean);
}

function parseCSVRecords(text) {
  const rows = parseCSV(text);
  if (!rows.length) return [];
  let headers = rows[0].map(normalizeHeader);
  const hasHeader = headers.includes("produit") || headers.includes("product");
  if (hasHeader) rows.shift();
  else headers = ["produit", "categorie", "region", "departement", "commune", "marche", "prix", "unite", "type", "vendeur", "date"];
  return rows.map((row, index) => {
    const object = {};
    headers.forEach((header, i) => { object[header] = row[i] || ""; });
    return normalizeImportedRecord(object, index);
  }).filter(Boolean);
}

function normalizeImportedRecord(item, index) {
  if (!item || typeof item !== "object") return null;
  const get = (...names) => {
    for (const name of names) {
      const key = normalizeHeader(name);
      const found = Object.keys(item).find((candidate) => normalizeHeader(candidate) === key);
      if (found && String(item[found] ?? "").trim()) return String(item[found]).trim();
    }
    return "";
  };
  const product = get("produit", "product");
  const price = Number(get("prix", "price").replace(/\s/g, "").replace(",", "."));
  const region = get("region");
  const department = get("departement", "department");
  const commune = get("commune");
  const market = get("marche", "market");
  const unit = get("unite", "unit");
  const date = get("date", "date_releve", "dateReleve");
  if (!product || !REGIONS.includes(region) || !department || !commune || !market || !unit || !Number.isFinite(price) || price <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const category = get("categorie", "category");
  const type = get("type") || "Détail";
  return {
    id: `import-${crypto.randomUUID()}-${index}`,
    product, price, region, department, commune, market, unit, date,
    category: CATEGORIES.includes(category) ? category : "Autre",
    type: type === "Gros" ? "Gros" : "Détail",
    seller: get("vendeur", "seller"),
    createdAt: Date.now()
  };
}

function exportCSV() {
  if (!state.records.length) {
    showToast("Aucun relevé à exporter.");
    return;
  }
  const headers = ["Produit", "Categorie", "Region", "Departement", "Commune", "Marche", "Prix", "Unite", "Type", "Vendeur", "Date"];
  const rows = state.records.map((record) => [
    record.product, record.category, record.region, record.department, record.commune,
    record.market, record.price, record.unit, record.type, record.seller, record.date
  ]);
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "bon-prix-agro-releves.csv";
  link.click();
  URL.revokeObjectURL(url);
  showToast("Copie CSV téléchargée.");
}

function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function updateConnectionStatus() {
  const status = document.getElementById("connection-status");
  const offline = !navigator.onLine;
  status.classList.toggle("offline", offline);
  status.innerHTML = `<i></i> ${offline ? "Hors ligne" : "En ligne"}`;
}

function installApp() {
  if (!installPrompt) return;
  installPrompt.prompt();
  installPrompt.userChoice.finally(() => {
    installPrompt = null;
    document.getElementById("install-button").hidden = true;
  });
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove("show"), 3200);
}

document.addEventListener("DOMContentLoaded", init);
