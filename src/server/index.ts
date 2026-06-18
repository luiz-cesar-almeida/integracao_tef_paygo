import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
//import { MockPayGoTefAdapter } from "./adapters/MockPayGoTefAdapter.js";
import { PaymentRepository } from "./repositories/PaymentRepository.js";
import { PayGoTefService } from "./services/PayGoTefService.js";
import { PayGoSetupRequest, StartPaymentRequest, TefEvent, TefInteractionResponse } from "../shared/paymentTypes.js";
import { RealPayGoTefAdapter } from "./adapters/RealPayGoTefAdapter.js";
import { toString as qrToString } from "qrcode";

const port = Number(process.env.PORT || 5177);
const publicDir = fileURLToPath(new URL("../client", import.meta.url));
const repository = new PaymentRepository();
const payGoAdapter = new RealPayGoTefAdapter();
const tefService = new PayGoTefService(repository, payGoAdapter);
const eventHistory: TefEvent[] = [];

tefService.onEvent((event) => {
  eventHistory.push(event);
  if (eventHistory.length > 200) {
    eventHistory.shift();
  }
});

await payGoAdapter.configure();

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host}`);

    if (req.method === "POST" && url.pathname === "/api/payments") {
      const body = await readJson<StartPaymentRequest>(req);
      const payment = await tefService.startPayment(body);
      return sendJson(res, 201, payment);
    }

    if (req.method === "POST" && url.pathname === "/api/interactions/respond") {
      const body = await readJson<TefInteractionResponse>(req);
      await tefService.submitInteractionResponse(body);
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "POST" && url.pathname === "/api/paygo/install") {
      const body = await readJson<PayGoSetupRequest>(req);
      validateSetup(body);
      const result = await payGoAdapter.installPdc(body);
      return sendJson(res, result.ok ? 200 : 400, result);
    }

    if (req.method === "POST" && url.pathname === "/api/paygo/admin") {
      const body = await readJson<PayGoSetupRequest>(req);
      validateSetup(body);
      const result = await payGoAdapter.runAdmin(body);
      return sendJson(res, result.ok ? 200 : 400, result);
    }

    if (req.method === "GET" && url.pathname === "/api/payments") {
      return sendJson(res, 200, repository.list());
    }

    if (req.method === "GET" && url.pathname === "/api/qrcode") {
      const data = url.searchParams.get("data") || "";
      if (!data.trim()) {
        return sendJson(res, 400, { error: "Informe o payload do QR Code" });
      }

      const svg = await qrToString(data, {
        type: "svg",
        margin: 2,
        width: 280,
        errorCorrectionLevel: "M"
      });
      res.writeHead(200, {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "no-store"
      });
      res.end(svg);
      return;
    }

    if (req.method === "GET" && url.pathname.startsWith("/api/payments/")) {
      const id = url.pathname.split("/").at(-1) || "";
      const payment = repository.get(id);
      return payment ? sendJson(res, 200, payment) : sendJson(res, 404, { error: "Nao encontrado" });
    }

    if (req.method === "POST" && url.pathname.match(/^\/api\/payments\/[^/]+\/confirm$/)) {
      const id = url.pathname.split("/").at(-2) || "";
      const payment = await tefService.confirmPending(id);
      return sendJson(res, 200, payment);
    }

    if (req.method === "POST" && url.pathname.match(/^\/api\/payments\/[^/]+\/undo$/)) {
      const id = url.pathname.split("/").at(-2) || "";
      const payment = await tefService.undoPending(id);
      return sendJson(res, 200, payment);
    }

    if (req.method === "GET" && url.pathname === "/api/events") {
      return sendJson(res, 200, getLastOperationEvents());
    }

    if (req.method === "GET" && url.pathname === "/api/events/stream") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive"
      });
      res.write(": connected\n\n");

      const off = tefService.onEvent((event) => {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      });

      req.on("close", off);
      return;
    }

    return serveStatic(url.pathname, res);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro interno";
    return sendJson(res, 500, { error: message });
  }
});

server.listen(port, () => {
  console.log(`PayGo TEF pinpad demo: http://localhost:${port}`);
});

async function readJson<T>(req: http.IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as T;
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function validateSetup(request: PayGoSetupRequest): void {
  if (!request.cpfCnpj?.trim() || !request.pontoDeCaptura?.trim() || !request.ambiente?.trim()) {
    throw new Error("Informe CNPJ, Ponto de Captura e Ambiente");
  }
}

function getLastOperationEvents(): TefEvent[] {
  const lastEvent = eventHistory.at(-1);
  if (!lastEvent) {
    return [];
  }

  return eventHistory.filter((event) => event.paymentId === lastEvent.paymentId);
}

async function serveStatic(pathname: string, res: http.ServerResponse): Promise<void> {
  const pageMap: Record<string, string> = {
    "/": "index.html",
    "/venda": "index.html",
    "/configuracao": "configuracao.html",
    "/transacoes": "transacoes.html"
  };
  const filePath = pageMap[pathname] ? join(publicDir, pageMap[pathname]) : join(publicDir, pathname);
  const ext = extname(filePath);
  const contentTypes: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8"
  };

  try {
    const file = await readFile(filePath);
    res.writeHead(200, { "Content-Type": contentTypes[ext] || "application/octet-stream" });
    res.end(file);
  } catch {
    sendJson(res, 404, { error: "Arquivo nao encontrado" });
  }
}
