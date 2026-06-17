import { EventEmitter } from "node:events";
import { PayGoTefAdapter } from "../adapters/PayGoTefAdapter.js";
import { PaymentRepository } from "../repositories/PaymentRepository.js";
import { AsyncLock } from "./AsyncLock.js";
import { PaymentRecord, StartPaymentRequest, TefEvent, TefInteractionResponse } from "../../shared/paymentTypes.js";

export class PayGoTefService {
  private pinpadLock = new AsyncLock();
  private events = new EventEmitter();

  constructor(
    private readonly repository: PaymentRepository,
    private readonly adapter: PayGoTefAdapter
  ) {
    this.adapter.onEvent?.((event) => {
      if (!event.paymentId) return;
      this.emit(event.paymentId, event.type, event.message, event.interaction);
    });
  }

  async startPayment(request: StartPaymentRequest): Promise<PaymentRecord> {
    this.validate(request);

    return this.pinpadLock.runExclusive(async () => {
      const payment = this.repository.create(request);
      this.emit(payment.id, "INFO", "Pagamento criado");

      try {
        this.repository.update(payment.id, { status: "ENVIADA_AO_TEF" });
        this.emit(payment.id, "INFO", "Enviando transacao ao PayGo TEF");

        this.repository.update(payment.id, { status: "AGUARDANDO_PINPAD" });
        this.emit(payment.id, "PINPAD", "Aguardando cartao/senha no Gertec PPC 930");

        const result = await this.adapter.startSale(request, payment.id);

        if (!result.approved && result.pendingConfirmation) {
          this.emit(payment.id, "INFO", "PayGo informou transacao pendente de confirmacao");
          return this.repository.update(payment.id, {
            status: "PENDENTE_CONFIRMACAO",
            nsu: result.nsu,
            authorizationCode: result.authorizationCode,
            brand: result.brand,
            acquirer: result.acquirer,
            paygoTransactionId: result.paygoTransactionId,
            customerReceipt: result.customerReceipt,
            merchantReceipt: result.merchantReceipt,
            returnMessage: result.message
          });
        }

        if (!result.approved) {
          this.emit(payment.id, "DENIED", result.message);
          return this.repository.update(payment.id, {
            status: result.status,
            returnMessage: result.message
          });
        }

        const approved = this.repository.update(payment.id, {
          status: "APROVADA_NAO_CONFIRMADA",
          nsu: result.nsu,
          authorizationCode: result.authorizationCode,
          brand: result.brand,
          acquirer: result.acquirer,
          paygoTransactionId: result.paygoTransactionId,
          customerReceipt: result.customerReceipt,
          merchantReceipt: result.merchantReceipt,
          returnMessage: result.message
        });

        this.emit(payment.id, "APPROVED", "Aprovada. Salvando venda antes de confirmar.");

        try {
          await this.persistSale(approved);
          await this.adapter.confirm(payment.id, result.paygoTransactionId);
          this.emit(payment.id, "CONFIRMED", "Transacao confirmada no PayGo");
          return this.repository.update(payment.id, {
            status: "CONFIRMADA",
            confirmedAt: new Date().toISOString()
          });
        } catch (error) {
          await this.adapter.undo(payment.id, result.paygoTransactionId);
          this.emit(payment.id, "UNDONE", "Falha ao finalizar venda. Transacao desfeita.");
          return this.repository.update(payment.id, {
            status: "DESFEITA",
            returnMessage: error instanceof Error ? error.message : "Falha ao persistir venda"
          });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Erro de comunicacao TEF";
        this.emit(payment.id, "ERROR", message);
        return this.repository.update(payment.id, {
          status: "ERRO_COMUNICACAO",
          returnMessage: message
        });
      }
    });
  }

  async confirmPending(paymentId: string): Promise<PaymentRecord> {
    return this.pinpadLock.runExclusive(async () => {
      const payment = this.requirePendingPayment(paymentId);
      this.emit(payment.id, "INFO", "Confirmando pendencia no PayGo");
      await this.adapter.confirm(payment.id, payment.paygoTransactionId!);
      this.emit(payment.id, "CONFIRMED", "Pendencia confirmada no PayGo");
      return this.repository.update(payment.id, {
        status: "CONFIRMADA",
        confirmedAt: new Date().toISOString(),
        returnMessage: "Pendencia confirmada no PayGo"
      });
    });
  }

  async undoPending(paymentId: string): Promise<PaymentRecord> {
    return this.pinpadLock.runExclusive(async () => {
      const payment = this.requirePendingPayment(paymentId);
      this.emit(payment.id, "INFO", "Desfazendo pendencia no PayGo");
      await this.adapter.undo(payment.id, payment.paygoTransactionId!);
      this.emit(payment.id, "UNDONE", "Pendencia desfeita no PayGo");
      return this.repository.update(payment.id, {
        status: "DESFEITA",
        returnMessage: "Pendencia desfeita no PayGo"
      });
    });
  }

  onEvent(listener: (event: TefEvent) => void): () => void {
    this.events.on("tef-event", listener);
    return () => this.events.off("tef-event", listener);
  }

  private validate(request: StartPaymentRequest): void {
    if (!request.saleId.trim()) {
      throw new Error("Informe o identificador da venda");
    }

    if (!Number.isInteger(request.amountInCents) || request.amountInCents <= 0) {
      throw new Error("Informe um valor em centavos maior que zero");
    }

    if (request.method === "CREDITO" && request.installments && request.installments < 1) {
      throw new Error("Credito exige ao menos uma parcela");
    }
  }

  async submitInteractionResponse(response: TefInteractionResponse): Promise<void> {
    if (!this.adapter.submitInteractionResponse) {
      throw new Error("Adapter PayGo nao suporta respostas interativas");
    }

    await this.adapter.submitInteractionResponse(response);
  }

  private async persistSale(payment: PaymentRecord): Promise<void> {
    // Troque por uma transacao real no banco:
    // 1. salvar venda
    // 2. salvar pagamento TEF aprovado
    // 3. confirmar apenas depois do commit
    if (payment.saleId === "FALHA_BANCO") {
      throw new Error("Simulacao de falha ao salvar venda");
    }
  }

  private requirePendingPayment(paymentId: string): PaymentRecord {
    const payment = this.repository.get(paymentId);
    if (!payment) {
      throw new Error("Pagamento nao encontrado");
    }

    if (payment.status !== "PENDENTE_CONFIRMACAO" || !payment.paygoTransactionId) {
      throw new Error("Pagamento nao possui pendencia de confirmacao");
    }

    return payment;
  }

  private emit(paymentId: string, type: TefEvent["type"], message: string, interaction?: TefEvent["interaction"]): void {
    this.events.emit("tef-event", {
      paymentId,
      type,
      message,
      at: new Date().toISOString(),
      interaction
    } satisfies TefEvent);
  }
}
