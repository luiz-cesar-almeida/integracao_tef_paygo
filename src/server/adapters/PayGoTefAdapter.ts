import { PayGoSetupRequest, PayGoSetupResult, StartPaymentRequest, TefEvent, TefInteractionResponse, TefSaleResult } from "../../shared/paymentTypes.js";

export interface PayGoRuntimeEvent {
  paymentId?: string;
  type: TefEvent["type"];
  message: string;
  interaction?: TefEvent["interaction"];
}

export interface PayGoTefAdapter {
  configure(): Promise<void>;
  onEvent?(listener: (event: PayGoRuntimeEvent) => void): () => void;
  installPdc(request: PayGoSetupRequest): Promise<PayGoSetupResult>;
  runAdmin(request: PayGoSetupRequest): Promise<PayGoSetupResult>;
  startSale(request: StartPaymentRequest, paymentId: string): Promise<TefSaleResult>;
  confirm(paymentId: string, paygoTransactionId: string): Promise<void>;
  undo(paymentId: string, paygoTransactionId: string, options?: { reason?: "dispensingFailure" }): Promise<void>;
  submitInteractionResponse?(response: TefInteractionResponse): Promise<void>;
}
