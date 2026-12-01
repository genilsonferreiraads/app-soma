const storageKey = "app-soma:valores:v1";
const draftKey = "app-soma:rascunho";
const historyHash = "#valores";
const maxWholeDigits = 12;
const privacyDelay = 5000;
const privacyLockKey = "app-soma:privacidade";
const privacyPin = "2258";
const faceStorageKey = "app-soma:face-id";
const numberFormat = new Intl.NumberFormat("pt-BR");
const timeFormat = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const app = document.querySelector(".app");
const privacyScreen = document.querySelector("#privacy-screen");
const privacyActivate = document.querySelector("#privacy-activate");
const privacyClock = document.querySelector("#privacy-clock");
const privacyPad = document.querySelector("#privacy-pad");
const faceSettings = document.querySelector("#face-settings");
const faceManage = document.querySelector("#face-manage");
const faceUnlock = document.querySelector("#face-unlock");
const faceMessage = document.querySelector("#face-message");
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
const removalTitle = document.querySelector("#reset-title");
const removalDescription = document.querySelector("#reset-description");
const confirmRemoval = document.querySelector("#confirm-reset");
const entryMessage = document.querySelector("#entry-message");
const historyMessage = document.querySelector("#history-message");
const addButton = document.querySelector("[data-action=add]");
const addLabel = document.querySelector("#add-label");
const historyLink = document.querySelector(".history-link");
const backLink = document.querySelector(".back-link");

let draft = readDraft();
let entries = [];
let storageDay = localDay(new Date());
let dayTimer;
let saving = false;
let entryToDelete = null;
let savedTimer;
let privacyTimer;
let privacyClockTimer;
let lastActivity = Date.now();
let focusBeforePrivacy;
let privacyEntry = "";
let faceAuth;
let faceCredential = readFaceCredential();
let faceSetupPending = false;
let faceRequest;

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

function localDay(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return [date.getFullYear(), month, day].join("-");
}

function readStorage(now = new Date()) {
  const day = localDay(now);
  const saved = localStorage.getItem(storageKey);
  if (saved === null) return { day, entries: [], needsWrite: false };

  const data = JSON.parse(saved);
  const values = Array.isArray(data) ? data : data?.entries;
  if (!Array.isArray(values)) throw new Error("Formato de valores inválido.");

  const savedDay = data.day;
  if (typeof savedDay === "string" && savedDay !== day) {
    return { day, entries: [], needsWrite: true };
  }

  const restored = values.map((value, index) => {
    const previousTime = index === values.length - 1 ? data.lastSavedAt : null;
    const entry = typeof value === "string" ? { cents: value, savedAt: previousTime } : value;
    if (typeof entry?.cents !== "string" || !/^\d{1,14}$/.test(entry.cents)) {
      throw new Error("Formato de valores inválido.");
    }

    const { id, cents, savedAt } = entry;
    const validTime = typeof savedAt === "number" && !Number.isNaN(new Date(savedAt).getTime());
    const entryId = typeof id === "string" && id ? id : "legacy-" + day + "-" + index;
    return { id: entryId, cents, savedAt: validTime ? savedAt : null };
  });

  if (savedDay === day) {
    return { day, entries: restored, needsWrite: restored.some((entry, index) => entry.id !== values[index]?.id) };
  }

  const latestDated = restored.findLast((entry) => entry.savedAt !== null);
  const undatedDay = latestDated ? localDay(new Date(latestDated.savedAt)) : day;
  const todayEntries = restored.filter((entry) => {
    const entryDay = entry.savedAt === null ? undatedDay : localDay(new Date(entry.savedAt));
    return entryDay === day;
  });
  return { day, entries: todayEntries, needsWrite: true };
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
  element.removeAttribute("data-muted");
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
    const details = document.createElement("div");
    details.className = "entry-details";
    if (entry.savedAt !== null) {
      const time = document.createElement("time");
      time.dateTime = new Date(entry.savedAt).toISOString();
      time.textContent = timeFormat.format(entry.savedAt);
      details.append(time);
    }

    const value = document.createElement("span");
    value.className = "entry-value";
    value.textContent = formatCents(cents);
    details.append(value);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "entry-delete";
    remove.dataset.removeEntry = entry.id;
    remove.setAttribute("aria-label", "Apagar " + value.textContent);
    const icon = document.createElement("span");
    icon.className = "trash-icon";
    icon.setAttribute("aria-hidden", "true");
    remove.append(icon);

    item.append(details, remove);
    items.prepend(item);
  }
  entriesList.replaceChildren(items);
  showAmount(total, formatCents(sum));
  empty.hidden = entries.length > 0;
  reset.hidden = entries.length === 0;
}

function reportStorageError() {
  const message = "Não foi possível carregar os valores salvos.";
  showMessage(entryMessage, message, true);
  showMessage(historyMessage, message, true);
}

function restoreEntries() {
  try {
    const snapshot = readStorage();
    storageDay = snapshot.day;
    entries = snapshot.entries;
    renderHistory();
    showMessage(historyMessage, "");
    resetAddButton();
    showLastEntry();
    if (snapshot.needsWrite) {
      Promise.resolve(persistCurrentDay()).catch(reportStorageError);
    }
  } catch {
    reportStorageError();
  }
}

function scheduleDayBoundary() {
  window.clearTimeout(dayTimer);
  const now = new Date();
  if (localDay(now) !== storageDay) {
    if (resetDialog.open) resetDialog.close();
    restoreEntries();
  }

  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  dayTimer = window.setTimeout(scheduleDayBoundary, midnight - now);
}

function resetAddButton() {
  window.clearTimeout(savedTimer);
  delete addButton.dataset.saved;
  addLabel.textContent = "OK";
}

function showLastEntry() {
  const last = entries.at(-1);
  if (last === undefined) {
    showMessage(entryMessage, draft ? "" : "Zerado");
    entryMessage.toggleAttribute("data-muted", !draft);
    return;
  }

  const time = last.savedAt === null ? "" : " · " + timeFormat.format(last.savedAt);
  showMessage(entryMessage, formatCents(BigInt(last.cents)) + " último valor" + time);
  entryMessage.setAttribute("data-muted", "");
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

function withStorageLock(operation) {
  if (navigator.locks) return navigator.locks.request(storageKey, operation);
  return operation();
}

function saveDailyEntries(day, entriesForDay) {
  localStorage.setItem(storageKey, JSON.stringify({ day, entries: entriesForDay }));
}

function persistCurrentDay() {
  return withStorageLock(() => {
    const snapshot = readStorage();
    if (snapshot.needsWrite) saveDailyEntries(snapshot.day, snapshot.entries);
  });
}

function updateStorage(change) {
  return withStorageLock(() => {
    const savedAt = Date.now();
    const snapshot = readStorage(new Date(savedAt));
    const nextEntries = change(snapshot.entries, savedAt);
    saveDailyEntries(snapshot.day, nextEntries);
    storageDay = snapshot.day;
    entries = nextEntries;
  });
}

async function addDraft() {
  if (saving || !draft) return;

  const [whole, fraction = ""] = draft.split(",");
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  if (cents <= 0n) {
    showMessage(entryMessage, "não aceito", true);
    return;
  }

  saving = true;

  try {
    await updateStorage((current, savedAt) => [
      ...current,
      { id: crypto.getRandomValues(new Uint32Array(4)).join("-"), cents: cents.toString(), savedAt },
    ]);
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
  document.documentElement.toggleAttribute("data-history", showingHistory);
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

function showPrivacyClock(centered = false) {
  privacyClock.toggleAttribute("data-centered", centered);
  privacyClock.hidden = false;
  refreshPrivacyClock();
}

function hideForPrivacy() {
  if (!privacyScreen.hidden) return;
  focusBeforePrivacy = resetDialog.open ? backLink : document.activeElement;
  if (resetDialog.open) resetDialog.close();
  app.inert = true;
  document.documentElement.setAttribute("data-private", "");
  themeColor.content = "#000000";
  resetPrivacyPad();
  privacyScreen.hidden = false;
  showPrivacyClock();
  privacyActivate.focus({ preventScroll: true });
  persistPrivacyLock(true);
}

function schedulePrivacy() {
  window.clearTimeout(privacyTimer);
  if (faceSetupPending || faceRequest || (!privacyScreen.hidden && privacyPad.hidden)) return;

  const onIdle = privacyScreen.hidden ? hideForPrivacy : hideIdlePrivacyPad;
  const elapsed = Math.max(0, Date.now() - lastActivity);
  if (elapsed >= privacyDelay) onIdle();
  else privacyTimer = window.setTimeout(onIdle, privacyDelay - elapsed);
}

function recordActivity() {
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
  recordActivity();
}

function resetPrivacyPad() {
  faceRequest?.abort();
  faceRequest = null;
  faceUnlock.disabled = false;
  window.clearTimeout(privacyTimer);
  privacyEntry = "";
  privacyPad.hidden = true;
  privacyActivate.hidden = false;
}

function hideIdlePrivacyPad() {
  resetPrivacyPad();
  showPrivacyClock();
  privacyActivate.focus({ preventScroll: true });
}

function enterPrivacyDigit(digit) {
  showPrivacyPad();
  privacyEntry += digit;
  if (privacyEntry.length < privacyPin.length) {
    recordActivity();
    return;
  }

  if (privacyEntry === privacyPin) {
    unlockPrivacyScreen();
  } else {
    resetPrivacyPad();
    showPrivacyClock(true);
    privacyActivate.focus({ preventScroll: true });
  }
}

function unlockPrivacyScreen() {
  resetPrivacyPad();
  persistPrivacyLock(false);
  showApp();
}

function readFaceCredential() {
  try {
    const saved = JSON.parse(localStorage.getItem(faceStorageKey));
    const isBase64url = (value) => typeof value === "string" && /^[\w-]+$/.test(value);
    if (isBase64url(saved?.id) && isBase64url(saved.publicKey)) return saved;
  } catch {
    // The PIN remains available when the device credential cannot be read.
  }
  return null;
}

function restoreFaceCredential() {
  faceRequest?.abort();
  faceCredential = readFaceCredential();
  if (!faceAuth) return;

  faceSettings.hidden = false;
  faceManage.textContent = faceCredential ? "Desativar Face ID" : "Ativar Face ID";
  faceUnlock.hidden = !faceCredential;
  privacyActivate.setAttribute("aria-label", faceCredential ? "Desbloquear Soma" : "Digitar código");
}

async function prepareFaceId() {
  if (!window.isSecureContext || !/\biPhone\b/.test(navigator.userAgent) || !window.PublicKeyCredential) return;

  try {
    const auth = await import("./face-id.js");
    if (!(await auth.isAvailable())) return;
    faceAuth = auth;
    restoreFaceCredential();
  } catch {
    // The PIN remains available on unsupported browsers.
  }
}

faceManage.addEventListener("click", async () => {
  if (!faceAuth || faceSetupPending || !privacyScreen.hidden) return;

  faceMessage.hidden = true;
  faceSetupPending = true;
  faceManage.disabled = true;
  window.clearTimeout(privacyTimer);
  try {
    if (faceCredential) {
      localStorage.removeItem(faceStorageKey);
    } else {
      const credential = await faceAuth.register();
      if (!privacyScreen.hidden) return;
      localStorage.setItem(faceStorageKey, JSON.stringify(credential));
    }
    restoreFaceCredential();
  } catch (error) {
    if (error?.name !== "NotAllowedError" && error?.name !== "AbortError") {
      showMessage(faceMessage, "Não foi possível alterar o Face ID.", true);
      faceMessage.hidden = false;
    }
  } finally {
    faceSetupPending = false;
    faceManage.disabled = false;
    if (privacyScreen.hidden) recordActivity();
  }
});

async function unlockWithFaceId() {
  if (!faceAuth || !faceCredential || faceRequest || privacyScreen.hidden || privacyPad.hidden) return;

  const request = new AbortController();
  faceRequest = request;
  faceUnlock.disabled = true;
  window.clearTimeout(privacyTimer);
  try {
    const verified = await faceAuth.verify(faceCredential, request.signal);
    if (verified && faceRequest === request && !request.signal.aborted && !document.hidden) unlockPrivacyScreen();
  } catch {
    // Keep the keypad available if iOS cancels or rejects the verification.
  } finally {
    if (faceRequest === request) {
      faceUnlock.disabled = false;
      faceRequest = null;
      recordActivity();
    }
  }
}

privacyActivate.addEventListener("click", () => {
  showPrivacyPad();
  void unlockWithFaceId();
});
faceUnlock.addEventListener("click", unlockWithFaceId);
privacyPad.addEventListener("click", (event) => {
  const key = event.target.closest("[data-pin-digit]");
  if (key) enterPrivacyDigit(key.dataset.pinDigit);
});

function resumePrivacy() {
  if (!privacyScreen.hidden && privacyPad.hidden) refreshPrivacyClock();
  else if (privacyScreen.hidden && isPrivacyLocked()) hideForPrivacy();
  else schedulePrivacy();
}

for (const event of ["pointerdown", "keydown", "click", "wheel", "scroll"]) {
  window.addEventListener(event, () => {
    if (privacyScreen.hidden) recordActivity();
  }, { capture: true, passive: true });
}

function resumeApp() {
  resumePrivacy();
  scheduleDayBoundary();
}

function lockWhenLeaving() {
  if (faceCredential) hideForPrivacy();
}

window.addEventListener("pageshow", resumeApp);
window.addEventListener("pagehide", lockWhenLeaving);
window.addEventListener("blur", () => {
  if (navigator.standalone || window.matchMedia("(display-mode: standalone)").matches) {
    lockWhenLeaving();
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    resumeApp();
  } else {
    lockWhenLeaving();
    window.clearTimeout(privacyClockTimer);
  }
});

document.querySelector("#keypad").addEventListener("click", (event) => {
  const key = event.target.closest("button");
  if (!key) return;
  if (key.dataset.digit) typeDigit(key.dataset.digit);
  if (key.dataset.action === "backspace") backspace();
  if (key.dataset.action === "add") void addDraft();
});

window.addEventListener("gesturestart", (event) => event.preventDefault(), { passive: false });
window.addEventListener("wheel", (event) => {
  if (event.ctrlKey || event.metaKey) event.preventDefault();
}, { passive: false });

document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && ["+", "=", "-", "0"].includes(event.key)) {
    event.preventDefault();
    return;
  }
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
  if (event.key === faceStorageKey || event.key === null) restoreFaceCredential();
});

function openRemovalDialog(entry) {
  if (saving || resetDialog.open) return;

  entryToDelete = entry?.id ?? null;
  removalTitle.textContent = entry ? "Apagar " + formatCents(BigInt(entry.cents)) + "?" : "Zerar total?";
  removalDescription.hidden = Boolean(entry);
  if (entry) resetDialog.removeAttribute("aria-describedby");
  else resetDialog.setAttribute("aria-describedby", removalDescription.id);
  confirmRemoval.textContent = entry ? "Apagar" : "Zerar total";
  resetDialog.showModal();
}

reset.addEventListener("click", () => openRemovalDialog());
entriesList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-entry]");
  if (!button) return;
  const entry = entries.find((item) => item.id === button.dataset.removeEntry);
  if (entry) openRemovalDialog(entry);
});

confirmRemoval.addEventListener("click", async () => {
  if (saving) return;
  const targetId = entryToDelete;
  let message = targetId ? "" : "Total zerado.";
  saving = true;
  try {
    await updateStorage((current) => {
      if (targetId === null) return [];
      const index = current.findIndex((entry) => entry.id === targetId);
      if (index === -1) return current;
      message = "Valor apagado.";
      return current.filter((_, position) => position !== index);
    });
    resetDialog.close();
    renderHistory();
    backLink.focus({ preventScroll: true });
    resetAddButton();
    showLastEntry();
    showMessage(historyMessage, message);
  } catch {
    resetDialog.close();
    showMessage(historyMessage, targetId ? "Não foi possível apagar. Tente novamente." : "Não foi possível zerar. Tente novamente.", true);
  } finally {
    saving = false;
  }
});

renderDraft();
const startsLocked = Boolean(faceCredential) || isPrivacyLocked();
if (startsLocked) {
  hideForPrivacy();
  window.requestAnimationFrame(() => window.setTimeout(restoreEntries, 0));
} else {
  restoreEntries();
}
renderScreen();
if (!startsLocked) showApp();
scheduleDayBoundary();
void prepareFaceId();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch((error) => {
    console.warn("Modo offline indisponível.", error);
  });
}
