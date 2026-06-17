import { PaymentRecord, PaymentStatus, StartPaymentRequest } from "../../shared/paymentTypes.js";

export class PaymentRepository {
  private records = new Map<string, PaymentRecord>();

  create(request: StartPaymentRequest): PaymentRecord {
    const now = new Date().toISOString();
    const record: PaymentRecord = {
      id: crypto.randomUUID(),
      saleId: request.saleId,
      amountInCents: request.amountInCents,
      method: request.method,
      installments: request.installments || 1,
      paygoMenuChoice: request.paygoMenuChoice,
      captureValues: request.captureValues,
      status: "CRIADA",
      createdAt: now,
      updatedAt: now
    };

    this.records.set(record.id, record);
    return record;
  }

  get(id: string): PaymentRecord | undefined {
    return this.records.get(id);
  }

  list(): PaymentRecord[] {
    return [...this.records.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  update(id: string, patch: Partial<PaymentRecord> & { status?: PaymentStatus }): PaymentRecord {
    const current = this.records.get(id);
    if (!current) {
      throw new Error(`Pagamento ${id} nao encontrado`);
    }

    const updated: PaymentRecord = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString()
    };

    this.records.set(id, updated);
    return updated;
  }
}
