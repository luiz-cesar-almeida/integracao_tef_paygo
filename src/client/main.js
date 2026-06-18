const form = document.querySelector("#payment-form");
const setupForm = document.querySelector("#setup-form");
const submit = document.querySelector("#submit");
const adminPdc = document.querySelector("#admin-pdc");
const statusBox = document.querySelector("#status");
const receipt = document.querySelector("#receipt");
const customerReceipt = document.querySelector("#customer-receipt");
const merchantReceipt = document.querySelector("#merchant-receipt");
const customerReceiptTab = document.querySelector("#customer-receipt-tab");
const merchantReceiptTab = document.querySelector("#merchant-receipt-tab");
const eventsList = document.querySelector("#events");
const pendingActions = document.querySelector("#pending-actions");
const confirmPending = document.querySelector("#confirm-pending");
const undoPending = document.querySelector("#undo-pending");
const pixQrPanel = document.querySelector("#pix-qrcode-panel");
const pixQrImage = document.querySelector("#pix-qrcode-image");
const pixQrPayload = document.querySelector("#pix-qrcode-payload");
const pixQrContinue = document.querySelector("#pix-qrcode-continue");
const pixQrCancel = document.querySelector("#pix-qrcode-cancel");
const saleConfirmationModal = document.querySelector("#sale-confirmation-modal");
const saleConfirmationForm = document.querySelector("#sale-confirmation-form");
const saleConfirmationPrompt = document.querySelector("#sale-confirmation-prompt");
const saleConfirm = document.querySelector("#sale-confirm");
const saleUndo = document.querySelector("#sale-undo");
const interactionModal = document.querySelector("#interaction-modal");
const interactionForm = document.querySelector("#interaction-form");
const interactionTitle = document.querySelector("#interaction-title");
const interactionPrompt = document.querySelector("#interaction-prompt");
const interactionField = document.querySelector("#interaction-field");
const interactionSubmit = document.querySelector("#interaction-submit");
const interactionCancel = document.querySelector("#interaction-cancel");
const transactionsBody = document.querySelector("#transactions-body");
const refreshTransactions = document.querySelector("#refresh-transactions");

let lastEventCount = 0;
let currentPayment = null;
let currentEventPaymentId = null;
let activeInteraction = null;

connectEventStream();
if (eventsList) {
  loadEvents();
}
if (form) {
  loadPendingPayment();
}
if (transactionsBody) {
  loadTransactions();
}

if (form) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    submit.disabled = true;
    clearReceipts();
    hidePixQrCode();
    setStatus("processing", "Enviando para o PayGo TEF...");

    const payload = {
      saleId: document.querySelector("#saleId").value.trim(),
      amountInCents: parseAmount(document.querySelector("#amount").value)
    };

    try {
      const response = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const payment = await response.json();
      if (!response.ok) {
        throw new Error(payment.error || "Erro ao iniciar pagamento");
      }

      renderPayment(payment);
    } catch (error) {
      setStatus("error", error.message);
    } finally {
      submit.disabled = false;
      if (!window.EventSource) {
        await loadEvents();
      }
    }
  });
}

if (setupForm) {
  setupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
  });
}

if (adminPdc) {
  adminPdc.addEventListener("click", async () => {
    await runSetup("/api/paygo/admin", "Abrindo operacao administrativa...");
  });
}

if (confirmPending) {
  confirmPending.addEventListener("click", async () => {
    if (!currentPayment) return;
    await resolvePending("confirm", "Confirmando pendencia no PayGo...");
  });
}

if (undoPending) {
  undoPending.addEventListener("click", async () => {
    if (!currentPayment) return;
    await resolvePending("undo", "Desfazendo pendencia no PayGo...");
  });
}

if (pixQrContinue) {
  pixQrContinue.addEventListener("click", async () => {
    if (activeInteraction?.alias !== "QRCODE") return;
    await submitInteractionValue("continue");
  });
}

if (pixQrCancel) {
  pixQrCancel.addEventListener("click", async () => {
    if (activeInteraction?.alias !== "QRCODE") return;
    await submitInteractionValue("__CANCEL__");
    hidePixQrCode();
  });
}

if (saleConfirm) {
  saleConfirm.addEventListener("click", async () => {
    if (!currentPayment) return;
    await resolvePending("confirm", "Confirmando venda no PayGo...");
  });
}

if (saleUndo) {
  saleUndo.addEventListener("click", async () => {
    if (!currentPayment) return;
    await resolvePending("undo", "Desfazendo venda no PayGo...");
  });
}

if (saleConfirmationForm) {
  saleConfirmationForm.addEventListener("submit", (event) => {
    event.preventDefault();
  });
}

if (saleConfirmationModal) {
  saleConfirmationModal.addEventListener("cancel", (event) => {
    event.preventDefault();
  });
}

if (interactionForm) {
  interactionForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!activeInteraction) return;

    const control = interactionForm.elements.namedItem("interaction-value");
    const rawValue = control instanceof RadioNodeList ? control.value : control?.value || "";
    const value = normalizeInteractionValue(activeInteraction, rawValue);
    if (activeInteraction.required && !String(value).trim()) {
      control?.focus?.();
      return;
    }

    await submitInteractionValue(value);
  });

  interactionForm.addEventListener("cancel", (event) => {
    event.preventDefault();
  });
}

if (interactionCancel) {
  interactionCancel.addEventListener("click", async () => {
    if (!activeInteraction) return;
    await submitInteractionValue("__CANCEL__");
  });
}

if (refreshTransactions) {
  refreshTransactions.addEventListener("click", loadTransactions);
}

if (customerReceiptTab) {
  customerReceiptTab.addEventListener("click", () => showReceiptTab("customer"));
}

if (merchantReceiptTab) {
  merchantReceiptTab.addEventListener("click", () => showReceiptTab("merchant"));
}

if (!window.EventSource) {
  setInterval(loadEvents, 1000);
}

function parseAmount(value) {
  const normalized = value.replace(/\./g, "").replace(",", ".");
  return Math.round(Number(normalized) * 100);
}

function renderPayment(payment) {
  currentPayment = payment;
  const approved = payment.status === "CONFIRMADA";
  const undone = payment.status === "DESFEITA";
  const pending = payment.status === "PENDENTE_CONFIRMACAO";
  const awaitingSaleConfirmation = payment.status === "APROVADA_NAO_CONFIRMADA";
  const failed = ["NEGADA", "CANCELADA", "ERRO_COMUNICACAO", "TIMEOUT"].includes(payment.status);

  if (approved) {
    setStatus("success", `Confirmada - NSU ${payment.nsu} - Aut. ${payment.authorizationCode}`);
    hidePixQrCode();
  } else if (undone) {
    setStatus("error", payment.returnMessage || "Transacao desfeita no PayGo");
    hidePixQrCode();
  } else if (pending) {
    setStatus("processing", `Pendencia PayGo - NSU ${payment.nsu || "-"} - Aut. ${payment.authorizationCode || "-"}; confirme ou desfaça a pendencia retornada`);
  } else if (awaitingSaleConfirmation) {
    setStatus("processing", `Venda aprovada - NSU ${payment.nsu || "-"} - Aut. ${payment.authorizationCode || "-"}; confirme ou desfaca a venda`);
  } else if (failed) {
    setStatus("error", `${payment.status}: ${payment.returnMessage || "Transacao nao aprovada"}`);
    hidePixQrCode();
  } else {
    setStatus("processing", payment.status);
  }

  pendingActions?.classList.toggle("hidden", !pending);
  if (awaitingSaleConfirmation) {
    showSaleConfirmationModal(payment);
  } else {
    closeSaleConfirmationModal();
  }
  setReceipts(approved ? payment.customerReceipt || "" : "", approved ? payment.merchantReceipt || "" : "");
}

function setStatus(kind, text) {
  statusBox.className = `status ${kind}`;
  statusBox.textContent = text;
}

async function runSetup(url, waitingMessage) {
  const buttons = setupForm.querySelectorAll("button");
  buttons.forEach((button) => (button.disabled = true));
  clearReceipts();
  setStatus("processing", waitingMessage);

  const payload = {
    cpfCnpj: document.querySelector("#setup-cnpj").value.trim(),
    pontoDeCaptura: document.querySelector("#setup-pdc").value.trim(),
    ambiente: document.querySelector("#setup-ambiente").value.trim(),
    senhaTecnica: document.querySelector("#setup-senha").value,
    pinpadPort: document.querySelector("#setup-pinpad-port").value.trim(),
    usePinpad: true
  };

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const result = await response.json();
    if (!response.ok || !result.ok) {
      throw new Error(result.message || result.error || "Operacao PayGo falhou");
    }

    setStatus("success", result.message || "Operacao PayGo concluida");
    showOperationResult(result);
  } catch (error) {
    setStatus("error", error.message);
    showOperationResult({ ok: false, status: "error", message: error.message });
  } finally {
    buttons.forEach((button) => (button.disabled = false));
  }
}

function showOperationResult(result) {
  if (!receipt) {
    return;
  }

  receipt.textContent = [
    result.message || "Operacao PayGo concluida",
    result.status ? `Status: ${result.status}` : "",
    result.ret !== undefined ? `Retorno: ${result.ret}` : "",
    result.function ? `Funcao: ${result.function}` : "",
    result.details || ""
  ]
    .filter(Boolean)
    .join("\n");
}

function clearReceipts() {
  if (receipt) {
    receipt.textContent = "";
  }

  setReceipts("", "");
}

function setReceipts(customerText, merchantText) {
  if (customerReceipt) {
    customerReceipt.textContent = customerText;
  }

  if (merchantReceipt) {
    merchantReceipt.textContent = merchantText;
  }

  if (merchantReceiptTab) {
    merchantReceiptTab.disabled = !merchantText;
  }

  showReceiptTab("customer");
}

function showReceiptTab(target) {
  if (!customerReceipt || !merchantReceipt || !customerReceiptTab || !merchantReceiptTab) {
    return;
  }

  const showMerchant = target === "merchant";
  customerReceipt.classList.toggle("hidden", showMerchant);
  merchantReceipt.classList.toggle("hidden", !showMerchant);
  customerReceiptTab.classList.toggle("active", !showMerchant);
  merchantReceiptTab.classList.toggle("active", showMerchant);
  customerReceiptTab.setAttribute("aria-selected", String(!showMerchant));
  merchantReceiptTab.setAttribute("aria-selected", String(showMerchant));
}

async function resolvePending(action, waitingMessage) {
  const buttons = document.querySelectorAll("#pending-actions button, #sale-confirmation-modal button");
  buttons.forEach((button) => (button.disabled = true));
  setStatus("processing", waitingMessage);

  try {
    const response = await fetch(`/api/payments/${currentPayment.id}/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" }
    });
    const payment = await response.json();
    if (!response.ok) {
      throw new Error(payment.error || "Falha ao resolver pendencia");
    }

    renderPayment(payment);
  } catch (error) {
    setStatus("error", error.message);
  } finally {
    buttons.forEach((button) => (button.disabled = false));
  }
}

async function loadPendingPayment() {
  try {
    const response = await fetch("/api/payments");
    const payments = await response.json();
    const pending = payments.find((payment) => ["PENDENTE_CONFIRMACAO", "APROVADA_NAO_CONFIRMADA"].includes(payment.status));
    if (pending) {
      renderPayment(pending);
    }
  } catch {
  }
}

async function loadTransactions() {
  if (!transactionsBody) {
    return;
  }

  transactionsBody.innerHTML = `<tr><td colspan="7">Carregando transacoes...</td></tr>`;

  try {
    const response = await fetch("/api/payments");
    const payments = await response.json();
    if (!response.ok) {
      throw new Error(payments.error || "Falha ao carregar transacoes");
    }

    renderTransactions(payments);
  } catch (error) {
    transactionsBody.innerHTML = `<tr><td colspan="8">${escapeHtml(error.message)}</td></tr>`;
  }
}

function renderTransactions(payments) {
  if (payments.length === 0) {
    transactionsBody.innerHTML = `<tr><td colspan="8">Nenhuma transacao registrada nesta sessao.</td></tr>`;
    return;
  }

  transactionsBody.innerHTML = payments
    .map((payment) => `
      <tr>
        <td>
          <strong>${escapeHtml(payment.saleId)}</strong>
          <span>${escapeHtml(payment.id)}</span>
        </td>
        <td>${formatCurrency(payment.amountInCents)}</td>
        <td><span class="status-pill ${statusClass(payment.status)}">${escapeHtml(payment.status)}</span></td>
        <td>${escapeHtml(payment.nsu || "-")}</td>
        <td>${renderPayGoReferences(payment)}</td>
        <td>${escapeHtml(payment.authorizationCode || "-")}</td>
        <td>${escapeHtml(payment.brand || payment.method || "-")}</td>
        <td>${formatDateTime(payment.updatedAt)}</td>
      </tr>
    `)
    .join("");
}

function renderPayGoReferences(payment) {
  return [
    payment.paygoRequestNumber ? `Req: ${escapeHtml(payment.paygoRequestNumber)}` : "",
    payment.paygoLocalReference ? `Local: ${escapeHtml(payment.paygoLocalReference)}` : "",
    payment.paygoExternalReference ? `Provedor: ${escapeHtml(payment.paygoExternalReference)}` : ""
  ]
    .filter(Boolean)
    .join("<br>") || "-";
}

function formatCurrency(amountInCents) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
  }).format(Number(amountInCents || 0) / 100);
}

function formatDateTime(value) {
  if (!value) return "-";
  return new Date(value).toLocaleString("pt-BR");
}

function statusClass(status) {
  if (status === "CONFIRMADA") return "ok";
  if (status === "PENDENTE_CONFIRMACAO" || status === "APROVADA_NAO_CONFIRMADA" || status === "ENVIADA_AO_TEF" || status === "AGUARDANDO_PINPAD") return "warn";
  return "bad";
}

function showSaleConfirmationModal(payment) {
  if (!saleConfirmationModal) {
    return;
  }

  if (saleConfirmationPrompt) {
    saleConfirmationPrompt.textContent = `Venda aprovada no PayGo. NSU ${payment.nsu || "-"} - Aut. ${payment.authorizationCode || "-"}. Confirme para efetivar ou desfaca a transacao.`;
  }

  if (!saleConfirmationModal.open) {
    saleConfirmationModal.showModal();
  }
}

function closeSaleConfirmationModal() {
  if (saleConfirmationModal?.open) {
    saleConfirmationModal.close();
  }
}

async function loadEvents() {
  const response = await fetch("/api/events");
  const events = await response.json();

  const latestPaymentId = events.at(-1)?.paymentId || null;
  if (events.length === lastEventCount && latestPaymentId === currentEventPaymentId) {
    return;
  }

  lastEventCount = events.length;
  currentEventPaymentId = latestPaymentId;
  renderEvents(events);
}

function connectEventStream() {
  if (!window.EventSource) {
    return;
  }

  const source = new EventSource("/api/events/stream");
  source.onmessage = (message) => {
    const event = JSON.parse(message.data);
    if (event.paymentId && event.paymentId !== currentEventPaymentId) {
      currentEventPaymentId = event.paymentId;
      lastEventCount = 0;
      renderEvents([]);
    }

    lastEventCount += 1;
    if (event.interaction) {
      showInteractionModal(event.interaction);
    }
    if (event.type === "QRCODE") {
      showPixQrCode(event.message);
    }
    prependEvent(event);
  };
}

function showInteractionModal(interaction) {
  if (!interactionModal || !interactionField) {
    return;
  }

  activeInteraction = normalizeInteraction(interaction);
  updatePixQrActions();
  if (activeInteraction.alias === "QRCODE") {
    if (interactionModal.open) {
      interactionModal.close();
    }
    return;
  }

  interactionSubmit.disabled = false;
  interactionCancel.disabled = false;
  interactionTitle.textContent = activeInteraction.title || "Parametro da operacao";
  interactionPrompt.textContent = activeInteraction.prompt || "";
  interactionField.innerHTML = renderInteractionField(activeInteraction);
  prepareInteractionInput(activeInteraction);

  if (!interactionModal.open) {
    interactionModal.showModal();
  }

  interactionField.querySelector("input, select")?.focus();
}

async function submitInteractionValue(value) {
  const submittedInteractionId = activeInteraction?.id;
  interactionSubmit.disabled = true;
  interactionCancel.disabled = true;

  try {
    const response = await fetch("/api/interactions/respond", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        interactionId: activeInteraction.id,
        value
      })
    });

    const result = await response.json();
    if (!response.ok || !result.ok) {
      throw new Error(result.error || "Falha ao enviar resposta para a PayGo");
    }

    if (activeInteraction?.id === submittedInteractionId) {
      if (interactionModal.open) {
        interactionModal.close();
      }
      activeInteraction = null;
      updatePixQrActions();
    }
    if (value === "__CANCEL__") {
      setStatus("processing", "Cancelando operacao PayGo...");
    }
  } catch (error) {
    setStatus("error", error.message);
  } finally {
    interactionSubmit.disabled = false;
    interactionCancel.disabled = false;
  }
}

function normalizeInteraction(interaction) {
  if (interaction.kind === "input" && interaction.identifier === "0x29") {
    return {
      ...interaction,
      kind: "menu",
      options: [
        { label: "Credito", value: "1" },
        { label: "Debito", value: "2" }
      ]
    };
  }

  if (interaction.kind === "input" && interaction.identifier === "0x3B") {
    return {
      ...interaction,
      kind: "menu",
      options: [
        { label: "A vista", value: "1" },
        { label: "Parcelado pelo estabelecimento", value: "4" },
        { label: "Parcelado pela administradora", value: "3" }
      ]
    };
  }

  if (interaction.kind === "input" && interaction.identifier === "0x3C") {
    return {
      ...interaction,
      inputType: "number",
      minLength: 1,
      maxLength: 2,
      initialValue: interaction.initialValue || "1"
    };
  }

  if (interaction.kind === "input" && interaction.identifier === "0x58") {
    return {
      ...interaction,
      title: "Referencia externa/NSU original",
      prompt: `${interaction.prompt || "Informe a referencia original da venda."} Para cancelamento REDE, use a Ref. provedor da venda original exibida na tela de Transacoes. Para DEMO, mantenha o preenchimento que ja funciona.`
    };
  }

  if (interaction.kind === "input" && ["0x25", "0x60"].includes(interaction.identifier)) {
    return {
      ...interaction,
      inputType: "text",
      inputMode: "decimal",
      placeholder: "0,00",
      currency: true
    };
  }

  if (interaction.kind === "input" && interaction.identifier === "0x57") {
    return {
      ...interaction,
      inputType: "date"
    };
  }

  if (interaction.kind === "input" && interaction.identifier === "0x73") {
    return {
      ...interaction,
      inputType: "time"
    };
  }

  if (interaction.kind === "input" && ["0xF5", "0xF6"].includes(interaction.identifier)) {
    return {
      ...interaction,
      inputType: "password"
    };
  }

  return interaction;
}

function normalizeInteractionValue(interaction, rawValue) {
  const value = String(rawValue || "").trim();

  if (["0x25", "0x60"].includes(interaction.identifier)) {
    return normalizeCurrencyToCents(value);
  }

  if (interaction.identifier === "0x57") {
    const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) return `${iso[3]}${iso[2]}${iso[1].slice(-2)}`;

    const br = value.match(/^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/);
    if (br) return `${br[1]}${br[2]}${br[3].slice(-2)}`;

    const digits = value.replace(/\D/g, "");
    if (digits.length === 8) return `${digits.slice(0, 4)}${digits.slice(-2)}`;
    return digits;
  }

  if (interaction.identifier === "0x73") {
    const time = value.match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
    if (time) return `${time[1]}${time[2]}${time[3] || "00"}`;
    return value.replace(/\D/g, "");
  }

  return value;
}

function normalizeCurrencyToCents(value) {
  const text = String(value || "").trim();
  if (!text) return "";

  const compact = text.replace(/\s/g, "");
  const normalized = compact.includes(",")
    ? compact.replace(/\./g, "").replace(",", ".")
    : compact;
  const amount = Number(normalized);
  if (Number.isFinite(amount)) {
    return String(Math.round(amount * 100));
  }

  return text.replace(/\D/g, "");
}

function renderInteractionField(interaction) {
  if (interaction.kind === "menu") {
    const options = interaction.options || [];
    return `<div class="choice-list">${options.map((option, index) => `
      <label class="choice-option ${isCommunicationOption(option) ? "recommended" : ""}">
        <input type="radio" name="interaction-value" value="${escapeHtml(option.value)}" ${index === 0 ? "checked" : ""} />
        <span>${escapeHtml(option.label || option.value)}</span>
      </label>
    `).join("")}</div>`;
  }

  const type = interaction.inputType || "text";
  const inputMode = interaction.inputMode ? ` inputmode="${escapeHtml(interaction.inputMode)}"` : "";
  const placeholder = interaction.placeholder ? ` placeholder="${escapeHtml(interaction.placeholder)}"` : "";
  const minLength = interaction.minLength ? ` minlength="${interaction.minLength}"` : "";
  const maxLength = interaction.maxLength ? ` maxlength="${interaction.maxLength}"` : "";
  const required = interaction.required ? " required" : "";
  const value = interaction.initialValue ? ` value="${escapeHtml(interaction.initialValue)}"` : "";
  return `<label>
    Valor
    <input name="interaction-value" type="${escapeHtml(type)}"${inputMode}${placeholder}${minLength}${maxLength}${required}${value} autocomplete="off" />
  </label>`;
}

function showPixQrCode(payload) {
  if (!pixQrPanel || !pixQrImage || !pixQrPayload) {
    return;
  }

  const text = String(payload || "").trim();
  pixQrPayload.value = text;
  pixQrImage.src = `/api/qrcode?data=${encodeURIComponent(text)}`;
  pixQrPanel.classList.remove("hidden");
  updatePixQrActions();
}

function hidePixQrCode() {
  pixQrPanel?.classList.add("hidden");
  if (pixQrImage) {
    pixQrImage.removeAttribute("src");
  }
  if (pixQrPayload) {
    pixQrPayload.value = "";
  }
}

function updatePixQrActions() {
  const enabled = activeInteraction?.alias === "QRCODE";
  if (pixQrContinue) {
    pixQrContinue.disabled = !enabled;
  }
  if (pixQrCancel) {
    pixQrCancel.disabled = !enabled;
  }
}

function prepareInteractionInput(interaction) {
  const input = interactionField?.querySelector("input[name='interaction-value']");
  if (!input || !interaction.currency) {
    return;
  }

  input.addEventListener("input", () => {
    input.value = input.value.replace(/[^\d.,]/g, "");
  });

  input.addEventListener("blur", () => {
    input.value = formatCurrencyInput(input.value);
  });
}

function formatCurrencyInput(value) {
  const cents = normalizeCurrencyToCents(value);
  if (!cents) return "";

  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Number(cents) / 100);
}

function isCommunicationOption(option) {
  const text = `${option.label || ""} ${option.value || ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();

  return text.includes("COMUNIC") || text.includes("COMUNICACAO") || text.includes("COMUNICA");
}

function renderEvents(events) {
  if (!eventsList) {
    return;
  }

  eventsList.innerHTML = events
    .slice()
    .reverse()
    .map(renderEvent)
    .join("");
}

function prependEvent(event) {
  if (!eventsList) {
    return;
  }

  eventsList.insertAdjacentHTML("afterbegin", renderEvent(event));
  while (eventsList.children.length > 200) {
    eventsList.lastElementChild?.remove();
  }
}

function renderEvent(event) {
  return `<li><strong>${escapeHtml(event.type)}</strong><span>${escapeHtml(event.message)}</span><time>${new Date(event.at).toLocaleTimeString()}</time></li>`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
