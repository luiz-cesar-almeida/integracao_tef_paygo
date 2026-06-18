import { EventEmitter } from "node:events";
import { PayGoRuntimeEvent, PayGoTefAdapter } from "./PayGoTefAdapter.js";
import { PayGoSetupRequest, PayGoSetupResult, StartPaymentRequest, TefEvent, TefInteractionResponse, TefSaleResult } from "../../shared/paymentTypes.js";
import { existsSync } from "node:fs";
import { ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { dirname, sep, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { formatPayGoReturnCode } from "../paygoReturnCodes.js";

const DEFAULT_PAYGO_DLLS = [
  "C:\\Program Files (x86)\\PayGo\\PGWebLib\\x64\\PGWebLib.dll",
  "C:\\Program Files (x86)\\PayGo\\PGWebLib\\PGWebLib.dll"
];

interface BridgeSaleResponse {
  ok: boolean;
  status: "approved" | "denied" | "pendingConfirmation" | "error";
  ret?: number;
  message?: string;
  function?: string;
  data?: {
    authCode?: string;
    brand?: string;
    acquirer?: string;
    customerReceipt?: string;
    merchantReceipt?: string;
    cnfReq?: string;
    reqNum?: string;
    locRef?: string;
    extRef?: string;
    virtMerch?: string;
    authSyst?: string;
    pendingDetails?: string;
  };
}

interface HostResponse<T> {
  id: string;
  payload: T;
  error?: string;
  event?: {
    type?: TefEvent["type"];
    message?: string;
    interaction?: TefEvent["interaction"];
  };
}

interface PendingHostRequest<T> {
  resolve: (value: T) => void;
  reject: (error: Error) => void;
  timeout: NodeJS.Timeout;
  paymentId?: string;
}

export class RealPayGoTefAdapter implements PayGoTefAdapter {
  private dllPath?: string;
  private workingDir?: string;
  private bridgePath = resolve(dirname(fileURLToPath(import.meta.url)), "../../../scripts/paygo-bridge.ps1");
  private host?: ChildProcessWithoutNullStreams;
  private hostBuffer = "";
  private hostRequestId = 0;
  private hostReady?: Promise<void>;
  private pendingHostRequests = new Map<string, PendingHostRequest<unknown>>();
  private events = new EventEmitter();

  async configure(): Promise<void> {
    this.dllPath = process.env.PAYGO_DLL_PATH || DEFAULT_PAYGO_DLLS.find((path) => existsSync(path));
    this.workingDir = process.env.PAYGO_WORKING_DIR || (this.dllPath ? dirname(this.dllPath) : undefined);

    if (!this.dllPath) {
      throw new Error(
        [
          "PGWebLib.dll nao encontrada.",
          "Instale o PayGo TEF ou defina PAYGO_DLL_PATH com o caminho da DLL.",
          "Exemplo: PAYGO_DLL_PATH=C:\\Program Files (x86)\\PayGo\\PGWebLib\\x64\\PGWebLib.dll"
        ].join(" ")
      );
    }

    if (!existsSync(this.bridgePath)) {
      throw new Error(`Bridge PayGo nao encontrado em ${this.bridgePath}`);
    }

    if (!this.workingDir || !existsSync(this.workingDir)) {
      throw new Error(
        [
          "Diretorio de trabalho PayGo nao encontrado.",
          "Defina PAYGO_WORKING_DIR apontando para a pasta que contem Data e Log.",
          "Exemplo: PAYGO_WORKING_DIR=C:\\Program Files (x86)\\PayGo\\PGWebLib\\x64"
        ].join(" ")
      );
    }

    await this.ensureHost();
  }

  onEvent(listener: (event: PayGoRuntimeEvent) => void): () => void {
    this.events.on("paygo-event", listener);
    return () => this.events.off("paygo-event", listener);
  }

  async installPdc(request: PayGoSetupRequest): Promise<PayGoSetupResult> {
    return this.runSetup("install", request);
  }

  async runAdmin(request: PayGoSetupRequest): Promise<PayGoSetupResult> {
    return this.runSetup("admin", request);
  }

  async startSale(request: StartPaymentRequest, paymentId: string): Promise<TefSaleResult> {
    const result = await this.runBridge<BridgeSaleResponse>(
      {
        action: "sale",
        saleId: request.saleId,
        amountInCents: request.amountInCents,
        method: request.method,
        installments: request.installments,
        paygoMenuChoice: request.paygoMenuChoice || "",
        captureValuesBase64: this.encodeCaptureValues(request.captureValues)
      },
      { paymentId }
    );

    if (result.status === "pendingConfirmation") {
      const confirmationToken = Buffer.from(JSON.stringify(result.data ?? {}), "utf8").toString("base64");

      return {
        approved: false,
        pendingConfirmation: true,
        status: "PENDENTE_CONFIRMACAO",
        nsu: result.data?.reqNum || result.data?.extRef || paymentId,
        authorizationCode: result.data?.authCode || "",
        brand: result.data?.brand || request.method || "TEF",
        acquirer: result.data?.acquirer || "PayGo",
        paygoRequestNumber: result.data?.reqNum || "",
        paygoLocalReference: result.data?.locRef || "",
        paygoExternalReference: result.data?.extRef || "",
        paygoTransactionId: `PGWEB:${confirmationToken}`,
        customerReceipt: result.data?.pendingDetails || result.data?.customerReceipt || "",
        merchantReceipt: result.data?.merchantReceipt || "",
        message: result.message || "Existe transacao pendente de confirmacao no PayGo"
      };
    }

    if (!result.ok || result.status !== "approved") {
      if (this.isHostCommunicationError(result.ret)) {
        this.stopHost();
      }

      return {
        approved: false,
        status: this.mapDeniedStatus(result),
        message: this.formatBridgeMessage(result),
        customerReceipt: result.data?.pendingDetails || result.data?.customerReceipt || "",
        merchantReceipt: result.data?.merchantReceipt || ""
      };
    }

    const confirmationToken = Buffer.from(JSON.stringify(result.data ?? {}), "utf8").toString("base64");

    return {
      approved: true,
      nsu: result.data?.reqNum || result.data?.extRef || paymentId,
      authorizationCode: result.data?.authCode || "",
      brand: result.data?.brand || request.method || "TEF",
      acquirer: result.data?.acquirer || "PayGo",
      paygoRequestNumber: result.data?.reqNum || "",
      paygoLocalReference: result.data?.locRef || "",
      paygoExternalReference: result.data?.extRef || "",
      paygoTransactionId: `PGWEB:${confirmationToken}`,
      customerReceipt: result.data?.customerReceipt || "",
      merchantReceipt: result.data?.merchantReceipt || "",
      message: result.message || "Transacao aprovada no PayGo",
      requiresConfirmation: result.data?.cnfReq === "1"
    };
  }

  async confirm(paymentId: string, paygoTransactionId: string): Promise<void> {
    await this.confirmation("confirm", paymentId, paygoTransactionId);
  }

  async undo(paymentId: string, paygoTransactionId: string, options?: { reason?: "dispensingFailure" }): Promise<void> {
    await this.confirmation("undo", paymentId, paygoTransactionId, options);
  }

  async submitInteractionResponse(response: TefInteractionResponse): Promise<void> {
    await this.ensureHost();

    if (!this.host || !this.host.stdin.writable) {
      throw new Error("PayGo host indisponivel para responder solicitacao");
    }

    this.host.stdin.write(`${JSON.stringify({ action: "interaction-response", ...response })}\n`, "utf8");
  }

  private async confirmation(action: "confirm" | "undo", paymentId: string, paygoTransactionId: string, options?: { reason?: "dispensingFailure" }): Promise<void> {
    const token = this.extractConfirmationToken(paygoTransactionId);
    const result = await this.runBridge<BridgeSaleResponse>(
      {
        action,
        confirmationJsonBase64: token,
        undoReason: action === "undo" ? options?.reason || "" : ""
      },
      { paymentId }
    );

    if (!result.ok) {
      if (this.isHostCommunicationError(result.ret)) {
        this.stopHost();
      }

      throw new Error(this.formatBridgeMessage(result));
    }
  }

  private async runSetup(action: "install" | "admin", request: PayGoSetupRequest): Promise<PayGoSetupResult> {
    const result = await this.runBridge<PayGoSetupResult>(
      {
        action,
        cpfCnpj: request.cpfCnpj,
        pontoDeCaptura: request.pontoDeCaptura,
        ambiente: request.ambiente,
        senhaTecnica: request.senhaTecnica || "",
        usePinpad: request.usePinpad === false ? "0" : "1",
        pinpadPort: request.pinpadPort || ""
      },
      { paymentId: `paygo-${action}` }
    );

    if (!result.ok) {
      return {
        ...result,
        message: this.formatSetupMessage(result)
      };
    }

    return result;
  }

  private async runBridge<T>(payload: Record<string, unknown>, context: { paymentId?: string } = {}): Promise<T> {
    await this.ensureHost();

    if (!this.host || !this.host.stdin.writable) {
      this.hostReady = undefined;
      await this.ensureHost();
    }

    const id = String(++this.hostRequestId);
    const timeoutMs = Number(process.env.PAYGO_BRIDGE_TIMEOUT_MS || 600000);

    return new Promise<T>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingHostRequests.delete(id);
        reject(new Error(`Timeout aguardando resposta do PayGo host (${timeoutMs}ms)`));
        this.stopHost();
      }, timeoutMs);

      this.pendingHostRequests.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timeout,
        paymentId: context.paymentId
      });

      this.host!.stdin.write(`${JSON.stringify({ id, ...payload })}\n`, "utf8", (error) => {
        if (!error) return;
        clearTimeout(timeout);
        this.pendingHostRequests.delete(id);
        this.stopHost();
        reject(error);
      });
    });
  }

  private requiredDllPath(): string {
    if (!this.dllPath) {
      throw new Error("RealPayGoTefAdapter.configure() ainda nao foi executado");
    }

    return this.dllPath;
  }

  private encodeCaptureValues(values: Record<string, string> | undefined): string {
    if (!values || Object.keys(values).length === 0) {
      return "";
    }

    return Buffer.from(
      Object.entries(values)
        .map(([key, value]) => `${key}=${value}`)
        .join("\n"),
      "utf8"
    ).toString("base64");
  }

  private requiredWorkingDir(): string {
    if (!this.workingDir) {
      throw new Error("RealPayGoTefAdapter.configure() ainda nao foi executado");
    }

    return this.workingDir.endsWith(sep) ? this.workingDir : `${this.workingDir}${sep}`;
  }

  private async ensureHost(): Promise<void> {
    if (this.hostReady) {
      return this.hostReady;
    }

    this.hostReady = new Promise<void>((resolveReady, rejectReady) => {
      const host = spawn(
        "powershell.exe",
        [
          "-NoProfile",
          "-ExecutionPolicy",
          "Bypass",
          "-File",
          this.bridgePath,
          "-Action",
          "host",
          "-DllPath",
          this.requiredDllPath(),
          "-WorkingDir",
          this.requiredWorkingDir()
        ],
        {
          windowsHide: true
        }
      );

      this.host = host;
      let readySettled = false;

      const rejectReadyOnce = (error: Error) => {
        if (readySettled) return;
        readySettled = true;
        this.hostReady = undefined;
        rejectReady(error);
      };

      host.stdout.setEncoding("utf8");
      host.stdout.on("data", (chunk: string) => {
        this.hostBuffer += chunk;
        const lines = this.hostBuffer.split(/\r?\n/);
        this.hostBuffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          this.handleHostLine(
            trimmed,
            () => {
              if (!readySettled) {
                readySettled = true;
                resolveReady();
              }
            },
            rejectReadyOnce
          );
        }
      });

      host.stderr.setEncoding("utf8");
      host.stderr.on("data", (chunk: string) => {
        const message = chunk.trim();
        if (message) {
          rejectReadyOnce(new Error(message));
        }
      });

      host.on("error", rejectReadyOnce);
      host.on("exit", (code, signal) => {
        const error = new Error(`PayGo host encerrado code=${code ?? ""} signal=${signal ?? ""}`.trim());
        this.host = undefined;
        this.hostReady = undefined;
        this.hostBuffer = "";
        this.rejectPendingHostRequests(error);
        rejectReadyOnce(error);
      });
    });

    return this.hostReady;
  }

  private stopHost(): void {
    const host = this.host;
    this.host = undefined;
    this.hostReady = undefined;
    this.hostBuffer = "";

    if (host && !host.killed) {
      host.kill();
    }
  }

  private handleHostLine(line: string, markReady: () => void, rejectReady: (error: Error) => void): void {
    let response: HostResponse<unknown>;
    try {
      response = JSON.parse(line) as HostResponse<unknown>;
    } catch {
      return;
    }

    if (response.id === "__ready") {
      const payload = response.payload as { ok?: boolean } | undefined;
      if (response.error || payload?.ok === false) {
        rejectReady(new Error(response.error || "PayGo host nao inicializou"));
        return;
      }
      markReady();
      return;
    }

    const pending = this.pendingHostRequests.get(response.id);
    if (!pending) {
      return;
    }

    if (response.event) {
      this.events.emit("paygo-event", {
        paymentId: pending.paymentId,
        type: response.event.type || "PINPAD",
        message: response.event.message || "",
        interaction: response.event.interaction
      } satisfies PayGoRuntimeEvent);
      return;
    }

    clearTimeout(pending.timeout);
    this.pendingHostRequests.delete(response.id);

    if (response.error) {
      pending.reject(new Error(response.error));
      return;
    }

    pending.resolve(response.payload);
  }

  private rejectPendingHostRequests(error: Error): void {
    for (const pending of this.pendingHostRequests.values()) {
      clearTimeout(pending.timeout);
      pending.reject(error);
    }

    this.pendingHostRequests.clear();
  }

  private extractConfirmationToken(paygoTransactionId: string): string {
    if (!paygoTransactionId.startsWith("PGWEB:")) {
      throw new Error("Identificador PayGo invalido para confirmacao/desfazimento");
    }

    return paygoTransactionId.slice("PGWEB:".length);
  }

  private mapDeniedStatus(result: BridgeSaleResponse): TefSaleResult extends infer _ ? "NEGADA" | "CANCELADA" | "ERRO_COMUNICACAO" | "TIMEOUT" : never {
    if (result.ret === -2491) return "CANCELADA";
    if (result.ret === -2490) return "TIMEOUT";
    if (result.ret && result.ret < 0) return "ERRO_COMUNICACAO";
    return "NEGADA";
  }

  private isHostCommunicationError(ret: number | undefined): boolean {
    return ret === -2582 || ret === -2583 || ret === -2584 || ret === -2585 || ret === -2586 || ret === -2587;
  }

  private formatBridgeMessage(result: BridgeSaleResponse): string {
    if (result.ret === -2491) {
      return [
        result.message || "Operacao cancelada na PayGo",
        formatPayGoReturnCode(result.ret),
        result.function ? `funcao=${result.function}` : ""
      ]
        .filter(Boolean)
        .join(" ");
    }

    if (result.ret === -2582) {
      return [
        "QUEDA DE CONEXAO com o host PayGo.",
        "A transacao nao retornou autorizacao; tente novamente.",
        "Se repetir, verifique internet/firewall/Warsaw e estabilidade do endpoint pos-transac-sb.tpgweb.io:31735.",
        formatPayGoReturnCode(result.ret),
        result.function ? `funcao=${result.function}` : "",
      ]
        .filter(Boolean)
        .join(" ");
    }

    if (result.ret === -2498) {
      return [
        "Ponto de Captura nao instalado/habilitado para PGWebLib.",
        "Confirme com a PayGo se o PDC esta como AppPGWebLib e com pinpad habilitado.",
        formatPayGoReturnCode(result.ret),
        result.function ? `funcao=${result.function}` : "",
      ]
        .filter(Boolean)
        .join(" ");
    }

    const parts = [
      result.message || "Transacao nao aprovada pelo PayGo",
      formatPayGoReturnCode(result.ret),
      result.function ? `funcao=${result.function}` : ""
    ].filter(Boolean);

    return parts.join(" ");
  }

  private formatSetupMessage(result: PayGoSetupResult): string {
    const parts = [
      result.message || "Operacao PayGo falhou",
      formatPayGoReturnCode(result.ret),
      result.function ? `funcao=${result.function}` : ""
    ].filter(Boolean);

    return parts.join(" ");
  }
}
