import { PayGoTefAdapter } from "./PayGoTefAdapter.js";
import { PayGoSetupRequest, PayGoSetupResult, StartPaymentRequest, TefSaleResult } from "../../shared/paymentTypes.js";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class MockPayGoTefAdapter implements PayGoTefAdapter {
  async configure(): Promise<void> {
    await wait(150);
  }

  async installPdc(_request: PayGoSetupRequest): Promise<PayGoSetupResult> {
    await wait(500);
    return {
      ok: true,
      status: "ok",
      message: "Instalacao PayGo simulada"
    };
  }

  async runAdmin(_request: PayGoSetupRequest): Promise<PayGoSetupResult> {
    await wait(500);
    return {
      ok: true,
      status: "ok",
      message: "Menu administrativo PayGo simulado"
    };
  }

  async startSale(request: StartPaymentRequest, paymentId: string): Promise<TefSaleResult> {
    await wait(700);

    if (request.amountInCents <= 0) {
      return {
        approved: false,
        status: "ERRO_COMUNICACAO",
        message: "Valor invalido para transacao TEF"
      };
    }

    if (request.amountInCents === 999) {
      return {
        approved: false,
        status: "NEGADA",
        message: "Transacao negada no simulador"
      };
    }

    await wait(900);

    return {
      approved: true,
      nsu: Math.floor(100000 + Math.random() * 900000).toString(),
      authorizationCode: Math.floor(100000 + Math.random() * 900000).toString(),
      brand: request.method === "PIX_TEF" ? "PIX" : "VISA",
      acquirer: "HOMOLOGACAO",
      paygoTransactionId: `PG-${paymentId.slice(0, 8).toUpperCase()}`,
      customerReceipt: [
        "PAYGO TEF - VIA CLIENTE",
        `VENDA: ${request.saleId}`,
        `VALOR: BRL ${(request.amountInCents / 100).toFixed(2)}`,
        "TRANSACAO APROVADA"
      ].join("\n"),
      merchantReceipt: [
        "PAYGO TEF - VIA ESTABELECIMENTO",
        `VENDA: ${request.saleId}`,
        `NSU: SIMULADO`,
        "TRANSACAO APROVADA"
      ].join("\n"),
      message: "Transacao aprovada no simulador"
    };
  }

  async confirm(): Promise<void> {
    await wait(250);
  }

  async undo(): Promise<void> {
    await wait(250);
  }
}
