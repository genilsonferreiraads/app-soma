const storageKey = "app-soma:valores:v1";
const draftKey = "app-soma:rascunho";
const historyHash = "#valores";
const maxWholeDigits = 12;
const privacyDelay = 5000;
const privacyLockKey = "app-soma:privacidade";
const privacyPin = "2258";
const numberFormat = new Intl.NumberFormat("pt-BR");
const timeFormat = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const app = document.querySelector(".app");
const privacyScreen = document.querySelector("#privacy-screen");
const privacyActivate = document.querySelector("#privacy-activate");
const privacyClock = document.querySelector("#privacy-clock");
const privacyPad = document.querySelector("#privacy-pad");
const themeColor = document.querySelector('meta[name="theme-color"]');
const defaultThemeColor = themeColor.content;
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
const historyLink = document.querySelector(".history-link");
const backLink = document.querySelector(".back-link");

let draft = readDraft();
let entries = [];
let saving = false;
let savedTimer;
let privacyTimer;
let privacyClockTimer;
let lastActivity = Date.now();
let focusBeforePrivacy;
let privacyEntry = "";

function readDraft() {
  try {
    const saved = sessionStorage.getItem(draftKey) ?? "";
    if (/^\d{1,12}(?:,\d{0,2})?$/.test(saved)) return saved;
  } catch {
    // The keypad still works when session storage is unavailable.
  }
  return "";
}

function persistDraft() {
  try {
    if (draft) sessionStorage.setItem(draftKey, draft);
    else sessionStorage.removeItem(draftKey);
  } catch {
    // The current draft remains in memory.
  }
}

function readStorage() {
  const saved = localStorage.getItem(storageKey);
  if (saved === null) return [];

  const data = JSON.parse(saved);
  const values = Array.isArray(data) ? data : data?.entries;
  if (!Array.isArray(values)) throw new Error("Formato de valores inválido.");

  return values.map((value, index) => {
    const previousTime = index === values.length - 1 ? data.lastSavedAt : null;
    const entry = typeof value === "string" ? { cents: value, savedAt: previousTime } : value;
    if (typeof entry?.cents !== "string" || !/^\d{1,14}$/.test(entry.cents)) {
      throw new Error("Formato de valores inválido.");
    }

    const { cents, savedAt } = entry;
    const validTime = typeof savedAt === "number" && !Number.isNaN(new Date(savedAt).getTime());
    return { cents, savedAt: validTime ? savedAt : null };
  });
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
  if (element.textContent !== message) element.textContent = message;
  element.toggleAttribute("data-error", isError);
  element.removeAttribute("data-last-entry");
}

function renderDraft() {
  const [whole, fraction] = draft.split(",");
  const value = whole ? numberFormat.format(BigInt(whole)) : "0";
  showAmount(amount, !draft ? "0,00" : fraction === undefined ? value : `${value},${fraction}`);
}

function renderHistory() {
  if (historyScreen.hidden) return;

  let sum = 0n;
  const items = document.createDocumentFragment();
  for (const entry of entries) {
    const cents = BigInt(entry.cents);
    sum += cents;
    const item = document.createElement("li");
    if (entry.savedAt !== null) {
      const time = document.createElement("time");
      time.dateTime = new Date(entry.savedAt).toISOString();
      time.textContent = timeFormat.format(entry.savedAt);
      item.append(time);
    }

    const value = document.createElement("span");
    value.className = "entry-value";
    value.textContent = formatCents(cents);
    item.append(value);
    items.prepend(item);
  }
  entriesList.replaceChildren(items);
  showAmount(total, formatCents(sum));
  empty.hidden = entries.length > 0;
  reset.hidden = entries.length === 0;
}

function restoreEntries() {
  try {
    entries = readStorage();
    renderHistory();
    showMessage(historyMessage, "");
    resetAddButton();
    showLastEntry();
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

function showLastEntry() {
  const last = entries.at(-1);
  if (last === undefined) {
    showMessage(entryMessage, "");
    return;
  }

  const time = last.savedAt === null ? "" : " · " + timeFormat.format(last.savedAt);
  showMessage(entryMessage, formatCents(BigInt(last.cents)) + " último valor" + time);
  entryMessage.setAttribute("data-last-entry", "");
}

function confirmSave(cents) {
  addButton.dataset.saved = "";
  addLabel.textContent = "Salvo";
  showMessage(entryMessage, `${formatCents(cents)} adicionado`);
  savedTimer = window.setTimeout(() => {
    resetAddButton();
    if (!entryMessage.hasAttribute("data-error")) showLastEntry();
  }, 1500);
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
  showLastEntry();
  persistDraft();
  renderDraft();
}

function backspace() {
  if (saving || !draft) return;
  draft = draft.slice(0, -1);
  showLastEntry();
  persistDraft();
  renderDraft();
}

function updateStorage(change) {
  const write = () => {
    const nextEntries = change(readStorage());
    localStorage.setItem(storageKey, JSON.stringify({ entries: nextEntries }));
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
    await updateStorage((current) => [...current, { cents: cents.toString(), savedAt: Date.now() }]);
    draft = "";
    persistDraft();
    renderDraft();
    renderHistory();
    showMessage(historyMessage, "");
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
  if (showingHistory) renderHistory();

  if (moveFocus) {
    if (!showingHistory && resetDialog.open) resetDialog.close();
    window.scrollTo(0, 0);
    (showingHistory ? backLink : historyLink).focus({ preventScroll: true });
  }
}

function isPrivacyLocked() {
  try {
    return localStorage.getItem(privacyLockKey) === "locked";
  } catch {
    return false;
  }
}

function persistPrivacyLock(locked) {
  try {
    if (locked) localStorage.setItem(privacyLockKey, "locked");
    else localStorage.removeItem(privacyLockKey);
  } catch {
    // Privacy still applies in the active page.
  }
}

function refreshPrivacyClock() {
  window.clearTimeout(privacyClockTimer);
  if (privacyClock.hidden || document.hidden) return;

  const now = new Date();
  privacyClock.textContent = timeFormat.format(now);
  privacyClock.dateTime = now.toISOString();
  privacyClockTimer = window.setTimeout(refreshPrivacyClock, 60000 - now.getTime() % 60000);
}

function hideForPrivacy() {
  if (!privacyScreen.hidden) return;
  window.clearTimeout(privacyTimer);
  focusBeforePrivacy = resetDialog.open ? reset : document.activeElement;
  if (resetDialog.open) resetDialog.close();
  app.inert = true;
  document.documentElement.setAttribute("data-private", "");
  themeColor.content = "#000000";
  resetPrivacyPad();
  privacyClock.hidden = false;
  privacyScreen.hidden = false;
  refreshPrivacyClock();
  privacyActivate.focus({ preventScroll: true });
  persistPrivacyLock(true);
}

function schedulePrivacy() {
  window.clearTimeout(privacyTimer);
  if (!privacyScreen.hidden) return;

  const elapsed = Math.max(0, Date.now() - lastActivity);
  if (elapsed >= privacyDelay) hideForPrivacy();
  else privacyTimer = window.setTimeout(hideForPrivacy, privacyDelay - elapsed);
}

function recordActivity() {
  if (!privacyScreen.hidden) return;
  lastActivity = Date.now();
  schedulePrivacy();
}

function showApp() {
  privacyScreen.hidden = true;
  app.inert = false;
  document.documentElement.removeAttribute("data-private");
  themeColor.content = defaultThemeColor;
  if (app.contains(focusBeforePrivacy) && !focusBeforePrivacy.closest("[hidden]")) {
    focusBeforePrivacy.focus({ preventScroll: true });
  }
  recordActivity();
}

function showPrivacyPad() {
  if (!privacyPad.hidden) return;
  privacyActivate.hidden = true;
  privacyClock.hidden = true;
  window.clearTimeout(privacyClockTimer);
  privacyPad.hidden = false;
  privacyPad.focus({ preventScroll: true });
}

function resetPrivacyPad() {
  privacyEntry = "";
  privacyPad.hidden = true;
  privacyActivate.hidden = false;
}

function enterPrivacyDigit(digit) {
  showPrivacyPad();
  privacyEntry += digit;
  if (privacyEntry.length < privacyPin.length) return;

  const matches = privacyEntry === privacyPin;
  resetPrivacyPad();
  if (!matches) {
    privacyActivate.focus({ preventScroll: true });
    return;
  }
  persistPrivacyLock(false);
  showApp();
}

privacyActivate.addEventListener("click", showPrivacyPad);
privacyPad.addEventListener("click", (event) => {
  const key = event.target.closest("[data-pin-digit]");
  if (key) enterPrivacyDigit(key.dataset.pinDigit);
});

function resumePrivacy() {
  if (!privacyScreen.hidden) refreshPrivacyClock();
  else if (isPrivacyLocked()) hideForPrivacy();
  else schedulePrivacy();
}

for (const event of ["pointerdown", "keydown", "click", "wheel", "scroll"]) {
  window.addEventListener(event, recordActivity, { capture: true, passive: true });
}

window.addEventListener("pageshow", resumePrivacy);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") resumePrivacy();
  else window.clearTimeout(privacyClockTimer);
});

document.querySelector("#keypad").addEventListener("click", (event) => {
  const key = event.target.closest("button");
  if (!key) return;
  if (key.dataset.digit) typeDigit(key.dataset.digit);
  if (key.dataset.action === "backspace") backspace();
  if (key.dataset.action === "add") void addDraft();
});

document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;

  const key = event.key;
  if (!privacyScreen.hidden) {
    if (/^\d$/.test(key)) {
      event.preventDefault();
      enterPrivacyDigit(key);
    }
    return;
  }

  if (calculator.hidden) return;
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
  if (event.key === privacyLockKey && event.newValue === "locked") hideForPrivacy();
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
    showMessage(entryMessage, "");
    showMessage(historyMessage, "Total zerado.");
  } catch {
    resetDialog.close();
    showMessage(historyMessage, "Não foi possível zerar. Tente novamente.", true);
  } finally {
    saving = false;
  }
});

renderDraft();
restoreEntries();
renderScreen();
if (isPrivacyLocked()) hideForPrivacy();
else showApp();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch((error) => {
    console.warn("Modo offline indisponível.", error);
  });
}
