const storageKey = "app-soma:valores:v1";
const historyHash = "#valores";
const maxWholeDigits = 12;
const numberFormat = new Intl.NumberFormat("pt-BR");
const calculator = document.querySelector("#calculator");
const historyScreen = document.querySelector("#history");
const amount = document.querySelector("#amount");
const total = document.querySelector("#total");
const entriesList = document.querySelector("#entries");
const empty = document.querySelector("#empty");
const reset = document.querySelector("#reset");
const resetDialog = document.querySelector("#reset-dialog");
const entryMessage = document.querySelector("#entry-message");
const historyMessage = document.querySelector("#history-message");
const addButton = document.querySelector("[data-action=add]");
const addLabel = document.querySelector("#add-label");
const saveStatus = document.querySelector("#save-status");
const historyLink = document.querySelector(".history-link");
const backLink = document.querySelector(".back-link");

let draft = "";
let entries = [];
let saving = false;
let savedTimer;

function readEntries() {
  const saved = localStorage.getItem(storageKey);
  if (saved === null) return [];

  const values = JSON.parse(saved);
  if (!Array.isArray(values) || !values.every((value) => typeof value === "string" && /^\d{1,14}$/.test(value))) {
    throw new Error("Formato de valores inválido.");
  }
  return values;
}

function formatCents(cents) {
  const whole = numberFormat.format(cents / 100n);
  const fraction = (cents % 100n).toString().padStart(2, "0");
  return `${whole},${fraction}`;
}

function showAmount(element, value) {
  element.textContent = value;
  if (value.length <= 7) {
    delete element.dataset.size;
  } else {
    element.dataset.size = value.length <= 11 ? "medium" : "small";
  }
}

function showMessage(element, message, isError = false) {
  element.textContent = message;
  element.toggleAttribute("data-error", isError);
}

function renderDraft() {
  const [whole, fraction] = draft.split(",");
  const value = whole ? numberFormat.format(BigInt(whole)) : "0";
  showAmount(amount, !draft ? "0,00" : fraction === undefined ? value : `${value},${fraction}`);
}

function renderHistory() {
  let sum = 0n;
  const items = document.createDocumentFragment();
  for (const entry of entries) {
    const cents = BigInt(entry);
    sum += cents;
    const item = document.createElement("li");
    item.textContent = formatCents(cents);
    items.prepend(item);
  }
  entriesList.replaceChildren(items);
  showAmount(total, formatCents(sum));
  empty.hidden = entries.length > 0;
  reset.hidden = entries.length === 0;
}

function restoreEntries() {
  try {
    entries = readEntries();
    renderHistory();
  } catch {
    const message = "Não foi possível carregar os valores salvos.";
    showMessage(entryMessage, message, true);
    showMessage(historyMessage, message, true);
  }
}

function resetAddButton() {
  window.clearTimeout(savedTimer);
  delete addButton.dataset.saved;
  addLabel.textContent = "OK";
}

function confirmSave(cents) {
  addButton.dataset.saved = "";
  addLabel.textContent = "Salvo";
  saveStatus.textContent = `${formatCents(cents)} adicionado`;
  savedTimer = window.setTimeout(resetAddButton, 1500);
}

function typeDigit(digit) {
  if (saving) return;

  const [whole, fraction] = draft.split(",");
  if (digit === ",") {
    if (fraction !== undefined) return;
    draft = `${whole || "0"},`;
  } else if (fraction !== undefined) {
    if (fraction.length === 2) return;
    draft += digit;
  } else {
    if (whole.length >= maxWholeDigits) return;
    draft = whole === "0" ? digit : draft + digit;
  }
  resetAddButton();
  saveStatus.textContent = "";
  showMessage(entryMessage, "");
  renderDraft();
}

function backspace() {
  if (saving || !draft) return;
  draft = draft.slice(0, -1);
  showMessage(entryMessage, "");
  renderDraft();
}

function updateStorage(change) {
  const write = () => {
    const nextEntries = change(readEntries());
    localStorage.setItem(storageKey, JSON.stringify(nextEntries));
    entries = nextEntries;
  };

  if (navigator.locks) return navigator.locks.request(storageKey, write);
  return write();
}

async function addDraft() {
  if (saving || !draft) return;

  const [whole, fraction = ""] = draft.split(",");
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  saving = true;

  try {
    await updateStorage((current) => [...current, cents.toString()]);
    draft = "";
    renderDraft();
    renderHistory();
    showMessage(historyMessage, "");
    showMessage(entryMessage, "");
    confirmSave(cents);
  } catch {
    showMessage(entryMessage, "Não foi possível salvar. Tente novamente.", true);
  } finally {
    saving = false;
  }
}

function renderScreen(moveFocus = false) {
  const showingHistory = location.hash === historyHash;
  calculator.hidden = showingHistory;
  historyScreen.hidden = !showingHistory;

  if (moveFocus) {
    if (!showingHistory && resetDialog.open) resetDialog.close();
    window.scrollTo(0, 0);
    (showingHistory ? backLink : historyLink).focus({ preventScroll: true });
  }
}

document.querySelector("#keypad").addEventListener("click", (event) => {
  const key = event.target.closest("button");
  if (!key) return;
  if (key.dataset.digit) typeDigit(key.dataset.digit);
  if (key.dataset.action === "backspace") backspace();
  if (key.dataset.action === "add") void addDraft();
});

document.addEventListener("keydown", (event) => {
  if (calculator.hidden || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;

  const key = event.key;
  if (/^[0-9.,]$/.test(key)) {
    event.preventDefault();
    typeDigit(key === "." ? "," : key);
  } else if (key === "Backspace") {
    event.preventDefault();
    backspace();
  } else if (key === "Enter" && !event.target.closest("a")) {
    event.preventDefault();
    if (!event.repeat) void addDraft();
  }
});

historyLink.addEventListener("click", (event) => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  history.pushState({ fromCalculator: true }, "", historyHash);
  renderScreen(true);
});

backLink.addEventListener("click", (event) => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (history.state?.fromCalculator) {
    history.back();
  } else {
    history.replaceState(null, "", location.pathname + location.search);
    renderScreen(true);
  }
});

window.addEventListener("hashchange", () => renderScreen(true));
window.addEventListener("storage", (event) => {
  if (event.key === storageKey || event.key === null) restoreEntries();
});

reset.addEventListener("click", () => resetDialog.showModal());
document.querySelector("#confirm-reset").addEventListener("click", async () => {
  if (saving) return;
  saving = true;
  try {
    await updateStorage(() => []);
    resetDialog.close();
    renderHistory();
    backLink.focus({ preventScroll: true });
    resetAddButton();
    saveStatus.textContent = "";
    showMessage(entryMessage, "");
    showMessage(historyMessage, "Total zerado.");
  } catch {
    resetDialog.close();
    showMessage(historyMessage, "Não foi possível zerar. Tente novamente.", true);
  } finally {
    saving = false;
  }
});

restoreEntries();
renderScreen();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch((error) => {
    console.warn("Modo offline indisponível.", error);
  });
}
