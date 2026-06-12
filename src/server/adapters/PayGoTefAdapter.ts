import { PayGoSetupRequest, PayGoSetupResult, StartPaymentRequest, TefEvent, TefSaleResult } from "../../shared/paymentTypes.js";

export interface PayGoRuntimeEvent {
  paymentId?: string;
  type: TefEvent["type"];
  message: string;
}

export interface PayGoTefAdapter {
  configure(): Promise<void>;
  onEvent?(listener: (event: PayGoRuntimeEvent) => void): () => void;
  installPdc(request: PayGoSetupRequest): Promise<PayGoSetupResult>;
  runAdmin(request: PayGoSetupRequest): Promise<PayGoSetupResult>;
  startSale(request: StartPaymentRequest, paymentId: string): Promise<TefSaleResult>;
  confirm(paymentId: string, paygoTransactionId: string): Promise<void>;
  undo(paymentId: string, paygoTransactionId: string): Promise<void>;
}
