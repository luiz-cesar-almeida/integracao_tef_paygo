export type PaymentMethod = "DEBITO" | "CREDITO" | "PIX_TEF";

export type PaymentStatus =
  | "CRIADA"
  | "ENVIADA_AO_TEF"
  | "AGUARDANDO_PINPAD"
  | "APROVADA_NAO_CONFIRMADA"
  | "PENDENTE_CONFIRMACAO"
  | "CONFIRMADA"
  | "NEGADA"
  | "CANCELADA"
  | "DESFEITA"
  | "ERRO_COMUNICACAO"
  | "TIMEOUT";

export type TefEventType =
  | "INFO"
  | "PINPAD"
  | "INPUT"
  | "QRCODE"
  | "APPROVED"
  | "DENIED"
  | "ERROR"
  | "CONFIRMED"
  | "UNDONE";

export interface StartPaymentRequest {
  saleId: string;
  amountInCents: number;
  method?: PaymentMethod;
  installments?: number;
  paygoMenuChoice?: string;
  captureValues?: Record<string, string>;
  operatorId?: string;
}

export interface PayGoSetupRequest {
  cpfCnpj: string;
  pontoDeCaptura: string;
  ambiente: string;
  senhaTecnica?: string;
  pinpadPort?: string;
  usePinpad?: boolean;
}

export interface PayGoSetupResult {
  ok: boolean;
  status: "ok" | "error";
  message: string;
  function?: string;
  ret?: number;
  details?: string;
}

export interface PaymentRecord {
  id: string;
  saleId: string;
  amountInCents: number;
  method?: PaymentMethod;
  installments?: number;
  paygoMenuChoice?: string;
  captureValues?: Record<string, string>;
  status: PaymentStatus;
  nsu?: string;
  authorizationCode?: string;
  brand?: string;
  acquirer?: string;
  paygoRequestNumber?: string;
  paygoLocalReference?: string;
  paygoExternalReference?: string;
  paygoTransactionId?: string;
  customerReceipt?: string;
  merchantReceipt?: string;
  returnMessage?: string;
  createdAt: string;
  updatedAt: string;
  confirmedAt?: string;
}

export interface TefApprovedResult {
  approved: true;
  nsu: string;
  authorizationCode: string;
  brand: string;
  acquirer: string;
  paygoRequestNumber?: string;
  paygoLocalReference?: string;
  paygoExternalReference?: string;
  paygoTransactionId: string;
  customerReceipt: string;
  merchantReceipt: string;
  message: string;
  requiresConfirmation?: boolean;
}

export interface TefPendingConfirmationResult {
  approved: false;
  pendingConfirmation: true;
  status: "PENDENTE_CONFIRMACAO";
  nsu: string;
  authorizationCode: string;
  brand: string;
  acquirer: string;
  paygoRequestNumber?: string;
  paygoLocalReference?: string;
  paygoExternalReference?: string;
  paygoTransactionId: string;
  customerReceipt: string;
  merchantReceipt: string;
  message: string;
}

export interface TefDeniedResult {
  approved: false;
  pendingConfirmation?: false;
  status: Extract<PaymentStatus, "NEGADA" | "CANCELADA" | "ERRO_COMUNICACAO" | "TIMEOUT">;
  message: string;
  customerReceipt?: string;
  merchantReceipt?: string;
}

export type TefSaleResult = TefApprovedResult | TefPendingConfirmationResult | TefDeniedResult;

export interface TefEvent {
  paymentId: string;
  type: TefEventType;
  message: string;
  at: string;
  interaction?: TefInteractionRequest;
}

export interface TefInteractionOption {
  label: string;
  value: string;
}

export interface TefInteractionRequest {
  id: string;
  kind: "menu" | "input";
  title: string;
  prompt: string;
  identifier?: string;
  alias?: string;
  options?: TefInteractionOption[];
  inputType?: "text" | "password" | "number";
  minLength?: number;
  maxLength?: number;
  required?: boolean;
  initialValue?: string;
}

export interface TefInteractionResponse {
  interactionId: string;
  value: string;
}
