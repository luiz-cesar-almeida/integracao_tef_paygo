const form = document.querySelector("#payment-form");
const setupForm = document.querySelector("#setup-form");
const submit = document.querySelector("#submit");
const adminPdc = document.querySelector("#admin-pdc");
const statusBox = document.querySelector("#status");
const receipt = document.querySelector("#receipt");
const eventsList = document.querySelector("#events");
const pendingActions = document.querySelector("#pending-actions");
const confirmPending = document.querySelector("#confirm-pending");
const undoPending = document.querySelector("#undo-pending");

let lastEventCount = 0;
let currentPayment = null;

connectEventStream();
loadEvents();
loadPendingPayment();

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  submit.disabled = true;
  receipt.textContent = "";
  setStatus("processing", "Enviando para o PayGo TEF...");

  const payload = {
    saleId: document.querySelector("#saleId").value.trim(),
    amountInCents: parseAmount(document.querySelector("#amount").value),
    method: document.querySelector("#method").value,
    installments: Number(document.querySelector("#installments").value || 1),
    paygoMenuChoice: document.querySelector("#paygo-menu-choice").value,
    captureValues: parseCaptureValues(document.querySelector("#capture-values").value)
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

setupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  await runSetup("/api/paygo/install", "Instalando ponto de captura...");
});

adminPdc.addEventListener("click", async () => {
  await runSetup("/api/paygo/admin", "Abrindo operacao administrativa...");
});

confirmPending.addEventListener("click", async () => {
  if (!currentPayment) return;
  await resolvePending("confirm", "Confirmando pendencia no PayGo...");
});

undoPending.addEventListener("click", async () => {
  if (!currentPayment) return;
  await resolvePending("undo", "Desfazendo pendencia no PayGo...");
});

if (!window.EventSource) {
  setInterval(loadEvents, 1000);
}

function parseAmount(value) {
  const normalized = value.replace(/\./g, "").replace(",", ".");
  return Math.round(Number(normalized) * 100);
}

function parseCaptureValues(value) {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .reduce((values, line) => {
      const separator = line.indexOf("=");
      if (separator <= 0) {
        throw new Error(`Captura adicional invalida: ${line}`);
      }

      const key = line.slice(0, separator).trim();
      const fieldValue = line.slice(separator + 1).trim();
      if (key) {
        values[key] = fieldValue;
      }

      return values;
    }, {});
}

function renderPayment(payment) {
  currentPayment = payment;
  const approved = payment.status === "CONFIRMADA";
  const undone = payment.status === "DESFEITA";
  const pending = payment.status === "PENDENTE_CONFIRMACAO";
  const failed = ["NEGADA", "CANCELADA", "ERRO_COMUNICACAO", "TIMEOUT"].includes(payment.status);

  if (approved) {
    setStatus("success", `Confirmada - NSU ${payment.nsu} - Aut. ${payment.authorizationCode}`);
  } else if (undone) {
    setStatus("error", "Aprovada no TEF, mas desfeita por falha ao salvar a venda");
  } else if (pending) {
    setStatus("processing", `Pendente de confirmacao - NSU ${payment.nsu || "-"} - Aut. ${payment.authorizationCode || "-"}`);
  } else if (failed) {
    setStatus("error", `${payment.status}: ${payment.returnMessage || "Transacao nao aprovada"}`);
  } else {
    setStatus("processing", payment.status);
  }

  pendingActions.classList.toggle("hidden", !pending);
  receipt.textContent = payment.customerReceipt || "";
}

function setStatus(kind, text) {
  statusBox.className = `status ${kind}`;
  statusBox.textContent = text;
}

async function runSetup(url, waitingMessage) {
  const buttons = setupForm.querySelectorAll("button");
  buttons.forEach((button) => (button.disabled = true));
  receipt.textContent = "";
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
  } catch (error) {
    setStatus("error", error.message);
  } finally {
    buttons.forEach((button) => (button.disabled = false));
  }
}

async function resolvePending(action, waitingMessage) {
  const buttons = pendingActions.querySelectorAll("button");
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
    const pending = payments.find((payment) => payment.status === "PENDENTE_CONFIRMACAO");
    if (pending) {
      renderPayment(pending);
    }
  } catch {
  }
}

async function loadEvents() {
  const response = await fetch("/api/events");
  const events = await response.json();

  if (events.length === lastEventCount) {
    return;
  }

  lastEventCount = events.length;
  renderEvents(events);
}

function connectEventStream() {
  if (!window.EventSource) {
    return;
  }

  const source = new EventSource("/api/events/stream");
  source.onmessage = (message) => {
    const event = JSON.parse(message.data);
    lastEventCount += 1;
    prependEvent(event);
  };
}

function renderEvents(events) {
  eventsList.innerHTML = events
    .slice()
    .reverse()
    .map(renderEvent)
    .join("");
}

function prependEvent(event) {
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
