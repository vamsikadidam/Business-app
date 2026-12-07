"use strict";
const app = document.querySelector("#app");
const language = document.querySelector("#language");
const notice = document.querySelector("#notice");
const searchToggle = document.querySelector("#search-toggle");
const searchForm = document.querySelector("#event-search-form");
const searchInput = document.querySelector("#event-search");
const storageKey = "ownbusiness-events-v1";
let storageError = false;
let state = { lang: 0, events: [] };
try {
  const stored = localStorage.getItem(storageKey);
  if (stored) state = JSON.parse(stored);
} catch {
  storageError = true;
}
let event = null;
let estimateMode = false;
let preview = null;
let previewRequest;
let privatePreview = null;
let estimateRequest;
let eventSearch = "";
let noticeTimer;
let eventPress;
let heldEvent;
const t = (key, lang = state.lang) => labels[key][lang];
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });
const rupees = (paise) => currency.format(paise / 100);
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);

function notify(key) {
  clearTimeout(noticeTimer);
  notice.textContent = t(key);
  notice.hidden = false;
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 4200);
}

function save() {
  try {
    if (storageError) throw new Error("Stored records could not be read.");
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    notify("saveError");
  }
}

function field(key, path, value, type = "text", wide = false) {
  const numeric = type === "integer" || type === "money";
  const attrs = numeric ? `inputmode="${type === "integer" ? "numeric" : "decimal"}" data-number="${type}" maxlength="11"` :
    type === "date" ? 'type="date"' : 'maxlength="100"';
  return `<label class="${wide ? "wide" : ""}">${t(key)}
    <input ${attrs} data-path="${path}" value="${escapeHtml(value)}"></label>`;
}

function button(key, action, className = "", index = "") {
  return `<button type="button" data-action="${action}" data-index="${index}" class="${className}">${t(key)}</button>`;
}

function line(key, id, className = "") {
  return `<div class="line ${className}"><span>${t(key)}</span><strong class="amount" id="${id}"></strong></div>`;
}

function eventCards() {
  const matches = Billing.orderEvents(state.events, eventSearch);
  if (!matches.length) return `<p class="muted stack">${t(state.events.length ? "noMatches" : "empty")}</p>`;
  return matches.map(({record, index}) => {
    const totals = Billing.calculate(record);
    return `<button class="event" type="button" data-action="open" data-index="${index}">
      ${escapeHtml(record.customer || t("draft"))}
      <small>${escapeHtml(record.date ? record.date.split("-").reverse().join("/") : "")}
      ${totals.paidInFull ? t("paidInFull") : rupees(totals.balance)}</small>
    </button>`;
  }).join("");
}

function render() {
  document.documentElement.lang = state.lang ? "en" : "te";
  document.querySelector("#brand-portrait").alt = t("venkateswara");
  language.textContent = state.lang ? "తెలుగు" : "English";
  if (searchToggle) {
    searchToggle.hidden = Boolean(event);
    searchToggle.setAttribute("aria-label", t("searchEvents"));
    searchInput.setAttribute("aria-label", t("searchEvents"));
    searchInput.placeholder = t("searchEvents");
    if (event) {
      searchToggle.setAttribute("aria-expanded", "false");
      searchForm.hidden = true;
    } else if (eventSearch) {
      searchToggle.setAttribute("aria-expanded", "true");
      searchForm.hidden = false;
    }
  }
  if (estimateMode) {
    renderEstimate();
    return;
  }
  if (!event) {
    app.innerHTML = `<div class="bar"><h1>${t("events")}</h1><div class="actions">
      ${button("newEvent", "new", "primary")}${button("openEstimate", "newEstimate")}
      </div></div>
      <p class="muted stack">${t("saved")}</p>
      <div id="event-list">${eventCards()}</div>
      <dialog class="event-menu" aria-labelledby="event-menu-title">
        <h2 id="event-menu-title">${t("eventActions")}</h2>
        <p id="event-menu-customer"></p>
        <div class="actions" id="event-menu-actions">
          ${button("editName", "editEventName")}
          ${button("deleteEvent", "deleteFromHome", "danger")}
          ${button("cancel", "cancelEventMenu")}
        </div>
        <form id="event-rename" hidden>
          <label>${t("customer")}<input name="customer" maxlength="100" required></label>
          <div class="actions stack">
            <button class="primary" type="submit">${t("saveName")}</button>
            ${button("cancel", "cancelEventMenu")}
          </div>
        </form>
      </dialog>`;
    if (storageError) notify("saveError");
    return;
  }

  app.innerHTML = `<div class="bar">${button("back", "back")}<span class="muted">${t("saved")}</span></div>
    <section><h1>${t("details")}</h1><div class="grid">
      ${field("customer", "customer", event.customer, "text", true)}
      ${field("date", "date", event.date, "date", true)}
      <label class="wide">${t("eventType")}
        <select data-path="eventType">
          ${["standard", "marriage", "reception", "housewarming"].map((type) =>
            `<option value="${type}" ${(event.eventType || "standard") === type ? "selected" : ""}>${t(type)}</option>`).join("")}
        </select>
      </label>
    </div></section>
    <section><h2>${t("rentals")}</h2>
      ${event.rentals.map((row, i) => `<div class="row"><div class="grid">
        ${field("item", `rentals.${i}.name`, row.name, "text", true)}
        ${field("quantity", `rentals.${i}.quantity`, row.quantity, "integer")}
        ${field("unitPrice", `rentals.${i}.rate`, row.rate, "money")}
        </div><div class="line"><strong class="amount" id="rental-${i}"></strong>${button("remove", "removeRental", "", i)}</div></div>`).join("")}
      ${button("addRental", "addRental")}
    </section>
    <section><h2>${t("catering")}</h2><div class="grid">
      ${field("guests", "catering.guests", event.catering.guests, "integer")}
      ${field("platePrice", "catering.rate", event.catering.rate, "money")}
      </div><p class="amount stack" id="catering-amount"></p>
    </section>
    <section><h2>${t("billing")}</h2><div class="grid">
      ${field("transport", "transport", event.transport, "money", true)}
      ${field("discount", "discount", event.discount, "money")}
      ${field("advance", "advance", event.advance, "money")}
      ${field("finalPayment", "finalPayment", event.finalPayment ?? "", "money", true)}
      </div><div class="stack">
      ${line("subtotal", "subtotal")}${line("total", "total")}${line("received", "received")}${line("balance", "balance", "due")}
      <p id="payment-status" class="muted" hidden>${t("paidInFull")}</p>
      </div>
      <div class="stack">${button("recordFullPayment", "recordFullPayment")}</div>
      <div class="grid stack">
      <label class="wide">${t("billLanguage")}<select data-path="billLang">
        <option value="0" ${event.billLang === 0 ? "selected" : ""}>తెలుగు</option>
        <option value="1" ${event.billLang === 1 ? "selected" : ""}>English</option>
      </select></label></div>
      <label class="disclosure stack">
        <input type="checkbox" data-path="showExpenses" ${event.showExpenses === true ? "checked" : ""}>
        <span>${t("showExpenses")}<small>${t("disclosureHint")}</small></span>
      </label>
      <div class="stack">${button("preview", "preview", "primary")}</div>
      <div id="preview" hidden>
        <img alt="${t("billing")}"><div class="actions">
        ${button("share", "share", "primary")}${button("saveImage", "saveImage")}
        </div>
      </div>
    </section>
    <section><h2>${t("expenses")}</h2><p class="muted">${t("privateHint")}</p>
      ${expenseRows("expense")}
      ${button("addExpense", "addExpense")}
      <div class="stack">${line("expenseTotal", "expenses")}${line("afterExpenses", "profit")}</div>
      ${button("openEstimate", "linkedEstimate", "stack")}
    </section>
    ${button("deleteEvent", "delete", "danger")}`;
  updateAmounts();
}

function expenseRows(label) {
  return event.expenses.map((row, i) => `<div class="row"><div class="grid">
    ${field(label, `expenses.${i}.name`, row.name, "text", true)}
    ${field("amount", `expenses.${i}.amount`, row.amount, "money", true)}
    </div><div class="line">${button("remove", "removeExpense", "", i)}</div></div>`).join("");
}

function blankEstimate() {
  return { customer: "", date: "", expenses: [{ name: "", amount: "" }], catering: { guests: "" } };
}

function renderEstimate() {
  const linked = event !== state.privateEstimate;
  app.innerHTML = `<div class="bar">${button("back", "back")}<span class="muted">${t("saved")}</span></div>
    <section><h1>${t("estimate")}</h1>
      <p class="muted">${t("estimatePrivate")}${linked && event.customer ? " · " + escapeHtml(event.customer) : ""}</p>
      ${expenseRows("expenseCategory")}
      ${button("addExpense", "addExpense")}
      <div class="stack">${line("expenseTotal", "estimate-total")}</div>
      <p class="muted">${t("estimateHint")}</p>
      <div class="grid">
        ${field("guests", "catering.guests", event.catering.guests, "integer", true)}
        ${linked ? field("estimateCost", "estimateCost", event.estimateCost ?? "", "money") : ""}
        ${field("estimateMarkup", "estimateMarkup", event.estimateMarkup ?? "", "money", !linked)}
      </div>
      <div class="stack">
        ${linked ? line("estimateBase", "estimate-base") : ""}${line("estimateTarget", "estimate-target")}${line("estimateRate", "estimate-rate", "due")}
      </div>
      <div class="actions">${button("previewEstimate", "previewEstimate", "primary")}${linked ? button("applyEstimate", "applyEstimate") : ""}</div>
      <div id="estimate-preview" hidden>
        <img alt="${t("estimate")}">
        <div class="actions">
          ${button("saveEstimate", "saveEstimate")}
          ${linked ? "" : button("clearEstimate", "clearEstimate")}
        </div>
      </div>
    </section>`;
  updateAmounts();
}

function cancelEventPress() {
  if (!eventPress) return;
  clearTimeout(eventPress.timer);
  eventPress = null;
}

function openEventMenu(card) {
  const menu = app.querySelector(".event-menu");
  const record = state.events[Number(card.dataset.index)];
  if (!card.isConnected || !menu || menu.open || !record) return;
  const form = menu.querySelector("form");
  menu.dataset.index = card.dataset.index;
  menu.querySelector("#event-menu-customer").textContent = record.customer || t("draft");
  menu.querySelector("#event-menu-actions").hidden = false;
  form.hidden = true;
  form.elements.customer.value = record.customer;
  form.elements.customer.setCustomValidity("");
  menu.showModal();
}

app.addEventListener("pointerdown", (pointer) => {
  heldEvent = null;
  cancelEventPress();
  const card = pointer.target.closest(".event[data-action='open']");
  if (!card || !pointer.isPrimary || pointer.button !== 0) return;
  const { pointerId, clientX, clientY } = pointer;
  const timer = setTimeout(() => {
    heldEvent = card;
    openEventMenu(card);
    cancelEventPress();
  }, 550);
  eventPress = { pointerId, clientX, clientY, timer };
});

window.addEventListener("pointermove", (pointer) => {
  if (eventPress && pointer.pointerId === eventPress.pointerId &&
      Math.hypot(pointer.clientX - eventPress.clientX, pointer.clientY - eventPress.clientY) > 10) {
    cancelEventPress();
  }
});
for (const type of ["pointerup", "pointercancel"]) {
  window.addEventListener(type, (pointer) => {
    if (pointer.pointerId === eventPress?.pointerId) cancelEventPress();
  });
}

app.addEventListener("contextmenu", (context) => {
  const card = context.target.closest(".event[data-action='open']");
  if (!card) return;
  context.preventDefault();
  cancelEventPress();
  openEventMenu(card);
});

app.addEventListener("submit", (submit) => {
  const form = submit.target;
  if (form.id !== "event-rename") return;
  submit.preventDefault();
  const customer = form.elements.customer.value.trim();
  if (!customer) {
    form.elements.customer.setCustomValidity(t("customerRequired"));
    form.elements.customer.reportValidity();
    return;
  }
  const menu = form.closest("dialog");
  const index = Number(menu.dataset.index);
  state.events[index].customer = customer;
  menu.close();
  save();
  render();
  app.querySelector(`.event[data-index="${index}"]`)?.focus();
});

function updateAmounts() {
  const set = (id, amount) => { document.getElementById(id).textContent = rupees(amount); };
  if (estimateMode) {
    const estimate = Billing.cateringEstimate(event);
    set("estimate-total", estimate.actual);
    if (event !== state.privateEstimate) set("estimate-base", estimate.cost);
    set("estimate-target", estimate.target);
    set("estimate-rate", estimate.rate);
    return;
  }
  const totals = Billing.calculate(event);
  totals.rentals.forEach((row, i) => set(`rental-${i}`, row.total));
  set("catering-amount", totals.catering.total);
  for (const key of ["subtotal", "total", "received", "balance", "expenses", "profit"]) set(key, totals[key]);
  document.querySelector("#payment-status").hidden = !totals.paidInFull;
  document.querySelector('[data-action="recordFullPayment"]').disabled = totals.balance <= 0;
  document.querySelector('[data-action="preview"]').textContent = t(totals.paidInFull ? "previewReceipt" : "preview");
}

function clearPreview() {
  previewRequest = null;
  preview = null;
  const panel = document.querySelector("#preview");
  if (panel) panel.hidden = true;
  estimateRequest = null;
  privatePreview = null;
  const estimatePanel = document.querySelector("#estimate-preview");
  if (estimatePanel) estimatePanel.hidden = true;
}

app.addEventListener("input", ({ target }) => {
  if (target.closest("#event-rename")) target.setCustomValidity("");
  if (!target.dataset.path) return;
  let value = target.value;
  if (target.dataset.number) {
    value = value.replace(",", ".");
    if (!Billing.validNumber(value, target.dataset.number === "integer")) {
      const parts = target.dataset.path.split(".");
      const old = parts.reduce((record, part) => record[part], event) ?? "";
      // Preserve the decimal separator while someone is still typing.
      if (/^\d{0,8}\.$/.test(value) && target.dataset.number === "money") {
        target.value = value;
        const key = parts.pop();
        parts.reduce((record, part) => record[part], event)[key] = value.slice(0, -1);
        clearPreview();
        save();
        updateAmounts();
        return;
      }
      target.value = old;
      notify("invalidNumber");
      return;
    }
    if (value !== target.value) target.value = value;
  }
  const parts = target.dataset.path.split(".");
  const key = parts.pop();
  const record = parts.reduce((parent, part) => parent[part], event || state);
  if (target.type === "checkbox") record[key] = target.checked;
  else record[key] = key === "billLang" ? Number(value) : value;
  clearPreview();
  save();
  if (event) updateAmounts();
});

searchToggle?.addEventListener("click", () => {
  searchForm.hidden = !searchForm.hidden;
  searchToggle.setAttribute("aria-expanded", String(!searchForm.hidden));
  if (searchForm.hidden) {
    searchInput.value = "";
    searchInput.dispatchEvent(new Event("input"));
  } else {
    searchInput.focus();
  }
});
searchInput?.addEventListener("input", () => {
  eventSearch = searchInput.value;
  app.querySelector("#event-list").innerHTML = eventCards();
});
searchForm?.addEventListener("submit", (submit) => submit.preventDefault());

language.addEventListener("click", () => {
  state.lang = 1 - state.lang;
  clearPreview();
  save();
  render();
});

async function generatePreview() {
  const totals = Billing.calculate(event);
  const error = Billing.billError(event, totals);
  if (error) return notify(error);
  const request = {};
  previewRequest = request;
  try {
    const stationery = new Image();
    stationery.src = billArtwork[event.eventType] || billArtwork.standard;
    await stationery.decode();
    if (previewRequest !== request) return;
    preview = billImage(Billing.customerBill(event, totals), (key) => t(key, event.billLang), rupees, stationery);
    if (!preview.startsWith("data:image/png;base64,")) throw new Error("PNG generation failed");
    const panel = document.querySelector("#preview");
    panel.querySelector("img").src = preview;
    panel.hidden = false;
  } catch {
    if (previewRequest !== request) return;
    clearPreview();
    notify("imageError");
  }
}

async function exportImage(share, png = preview, filename = "OwnBusiness-Bill.png") {
  if (!png) return notify("updatePreview");
  if (window.OBAndroid) {
    window.OBAndroid.exportPng(png.slice("data:image/png;base64,".length), share, Boolean(state.lang));
    return;
  }
  try {
    if (share && navigator.canShare) {
      const blob = await fetch(png).then((response) => response.blob());
      const file = new File([blob], filename, { type: "image/png" });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
    }
    const link = document.createElement("a");
    link.href = png;
    link.download = filename;
    link.click();
  } catch (error) {
    if (error.name !== "AbortError") notify("imageError");
  }
}

async function generateEstimate() {
  const estimate = Billing.cateringEstimate(event);
  if (!estimate.valid) return notify("estimateInvalid");
  const request = {};
  estimateRequest = request;
  try {
    const stationery = new Image();
    stationery.src = billArtwork.standard;
    await stationery.decode();
    if (estimateRequest !== request) return;
    privatePreview = billImage({customer: event.customer.trim(), date: event.date, internalEstimate: estimate}, t, rupees, stationery);
    if (!privatePreview.startsWith("data:image/png;base64,")) throw new Error("PNG generation failed");
    const panel = app.querySelector("#estimate-preview");
    panel.querySelector("img").src = privatePreview;
    panel.hidden = false;
  } catch {
    if (estimateRequest !== request) return;
    privatePreview = null;
    notify("imageError");
  }
}

app.addEventListener("click", ({ target }) => {
  const control = target.closest("button[data-action]");
  if (!control) return;
  const index = Number(control.dataset.index);
  switch (control.dataset.action) {
    case "preview": return generatePreview();
    case "previewEstimate": return generateEstimate();
    case "saveEstimate": return exportImage(false, privatePreview, "SVS-Private-Catering-Estimate.png");
    case "applyEstimate": {
      const estimate = Billing.cateringEstimate(event);
      if (!estimate.valid) return notify("estimateInvalid");
      event.catering.rate = String(estimate.rate / 100);
      clearPreview();
      save();
      updateAmounts();
      return notify("estimateApplied");
    }
    case "share": return exportImage(true);
    case "saveImage": return exportImage(false);
    case "recordFullPayment": {
      const totals = Billing.calculate(event);
      const error = Billing.billError({ ...event, showExpenses: false }, totals);
      if (error) return notify(error);
      if (totals.balance <= 0) return;
      event.finalPayment = ((totals.total - totals.advance) / 100).toFixed(2);
      break;
    }
    case "new":
      event = { customer: "", date: "", rentals: [], catering: { guests: "", rate: "" },
        transport: "", discount: "", advance: "", finalPayment: "", expenses: [], billLang: state.lang };
      state.events.unshift(event);
      break;
    case "newEstimate":
      state.privateEstimate ??= blankEstimate();
      event = state.privateEstimate;
      estimateMode = true;
      break;
    case "clearEstimate":
      if (!estimateMode || event !== state.privateEstimate) return;
      event = state.privateEstimate = blankEstimate();
      break;
    case "linkedEstimate":
      estimateMode = true;
      break;
    case "back":
      if (!estimateMode || event === state.privateEstimate) event = null;
      estimateMode = false;
      break;
    case "open":
      if (heldEvent === control || app.querySelector(".event-menu[open]")) {
        heldEvent = null;
        return;
      }
      event = state.events[index];
      break;
    case "editEventName": {
      const menu = control.closest("dialog");
      menu.querySelector("#event-menu-actions").hidden = true;
      const form = menu.querySelector("form");
      form.hidden = false;
      form.elements.customer.focus();
      form.elements.customer.select();
      return;
    }
    case "cancelEventMenu": return control.closest("dialog").close();
    case "deleteFromHome": {
      if (!confirm(t("confirmDelete"))) return;
      const menu = control.closest("dialog");
      state.events.splice(Number(menu.dataset.index), 1);
      menu.close();
      break;
    }
    case "delete":
      if (!confirm(t("confirmDelete"))) return;
      state.events.splice(state.events.indexOf(event), 1);
      event = null;
      break;
    case "addRental":
      if (event.rentals.length >= 40) return notify("rentalLimit");
      event.rentals.push({ name: "", quantity: "", rate: "" });
      break;
    case "removeRental": event.rentals.splice(index, 1); break;
    case "addExpense": event.expenses.push({ name: "", amount: "" }); break;
    case "removeExpense": event.expenses.splice(index, 1); break;
  }
  clearPreview();
  save();
  render();
  if (["back", "open", "new", "delete", "newEstimate", "linkedEstimate", "clearEstimate"].includes(control.dataset.action)) window.scrollTo(0, 0);
});

render();
