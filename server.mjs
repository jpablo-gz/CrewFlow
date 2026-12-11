// Servidor local de CrewFlow: sirve la interfaz y transmite el avance de cada misión (SSE).
import http from "node:http";
import fs from "node:fs";
import { BusinessSchema } from "./src/business.mjs";
import {
  rememberPreparation,
  consumePreparation,
} from "./src/preparations.mjs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { runMission, prepareMission } from "./src/contractor.mjs";
import { publicCatalog, AREAS, byId } from "./src/catalog.mjs";
import { businessProfile } from "./src/profile.mjs";
import { structuredCall, Anthropic, MODEL } from "./src/llm.mjs";
import { demoCall } from "./src/demo.mjs";

try {
  process.loadEnvFile();
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const DIST = path.join(here, "web", "dist");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".json": "application/json",
};

const DEMO = process.env.CREWFLOW_DEMO === "1";
const CONFIGURED = !!process.env.ANTHROPIC_API_KEY;
const mode = DEMO ? "demo" : CONFIGURED ? "claude" : "pending";
const catalogResponse = JSON.stringify({
  areas: AREAS,
  agentes: publicCatalog(),
  modo: mode,
  modelo: CONFIGURED ? MODEL : null,
});

function friendlyError(err) {
  if (err instanceof Anthropic.AuthenticationError)
    return "La clave del proveedor no es válida. Revisa ANTHROPIC_API_KEY en el servidor.";
  if (err instanceof Anthropic.RateLimitError)
    return "Límite de uso alcanzado. Intenta de nuevo en un momento.";
  if (err instanceof Anthropic.APIError)
    return `Error de la API (${err.status ?? "red"}): ${err.message}`;
  return err?.message || String(err);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 250000) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function handleRequest(req, res) {
  const url = new URL(req.url, "http://localhost");

  if (req.method === "GET" && !url.pathname.startsWith("/api/")) {
    let rel;
    try {
      rel =
        url.pathname === "/"
          ? "index.html"
          : decodeURIComponent(url.pathname).replace(/^\/+/, "");
    } catch {
      res.writeHead(400);
      return res.end("Ruta inválida");
    }
    const file = path.resolve(DIST, rel);
    if (!file.startsWith(DIST + path.sep) || file.includes("\0")) {
      res.writeHead(404);
      return res.end("No encontrado");
    }
    const stat = await fs.promises.stat(file).catch((err) => {
      if (err.code !== "ENOENT" && err.code !== "ENOTDIR") throw err;
      return null;
    });
    if (!stat?.isFile()) {
      if (rel === "index.html") {
        res.writeHead(503);
        return res.end("Falta compilar la interfaz: npm run build");
      }
      res.writeHead(404);
      return res.end("No encontrado");
    }
    const immutable = /^assets\/[^/]+-[\w-]{8}\.[\w]+$/.test(rel);
    res.writeHead(200, {
      "content-type": MIME[path.extname(file)] || "application/octet-stream",
      "cache-control": immutable
        ? "public, max-age=31536000, immutable"
        : "no-cache",
      "content-length": stat.size,
    });
    await pipeline(fs.createReadStream(file), res);
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/catalog") {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    return res.end(catalogResponse);
  }

  if (
    req.method === "POST" &&
    ["/api/mission", "/api/prepare"].includes(url.pathname)
  ) {
    if (!CONFIGURED && !DEMO) {
      res.writeHead(503);
      return res.end(
        "Configuración pendiente. Define ANTHROPIC_API_KEY en el servidor y reinicia CrewFlow.",
      );
    }
    const body = await readBody(req);
    if (body === null) {
      req.resume();
      res.writeHead(413);
      return res.end("La solicitud es demasiado grande.");
    }
    let input;
    try {
      input = JSON.parse(body);
    } catch {
      res.writeHead(400);
      return res.end("Solicitud JSON inválida.");
    }
    let prepared;
    if (url.pathname === "/api/prepare") {
      const need = typeof input?.need === "string" ? input.need.trim() : "";
      const parsed = BusinessSchema.safeParse(input?.profile);
      const agentId = input?.agentId;
      if (
        !need ||
        need.length > 2000 ||
        !parsed.success ||
        (agentId && !Object.hasOwn(byId, agentId)) ||
        !Array.isArray(input.answers ?? [])
      ) {
        res.writeHead(400);
        return res.end("Revisa la misión y el perfil del negocio.");
      }
      const controller = new AbortController();
      res.once("close", () => controller.abort());
      try {
        const profile = DEMO ? businessProfile : parsed.data;
        const answers = input.answers ?? [];
        if (JSON.stringify(answers).length > 20000) {
          res.writeHead(400);
          return res.end("Las respuestas son demasiado extensas.");
        }
        const result = DEMO
          ? {
              preguntas: [],
              plan: await demoCall({
                schema: (await import("./src/schemas.mjs")).PlanSchema,
                context: { need, profile },
                signal: controller.signal,
              }),
            }
          : await prepareMission({
              need,
              profile,
              answers,
              agentId,
              llm: structuredCall,
              signal: controller.signal,
            });
        if (DEMO && agentId)
          result.plan = {
            ...result.plan,
            equipo: [
              {
                agente_id: agentId,
                mision: need,
                entregable_esperado: byId[agentId].formato_resultado,
                depende_de: [],
              },
            ],
          };
        const token = result.plan
          ? rememberPreparation({
              need,
              profile,
              answers,
              agentId,
              plan: result.plan,
            })
          : null;
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(
          JSON.stringify({ ...result, token, modo: mode, profile }),
        );
      } catch (err) {
        if (res.destroyed) return;
        res.writeHead(502);
        return res.end(friendlyError(err));
      }
    }
    try {
      prepared = consumePreparation(input?.token, input?.selected);
    } catch (err) {
      res.writeHead(400);
      return res.end(err.message);
    }
    const { profile, answers, plan, agentId } = prepared;
    const need = answers.length
      ? prepared.need +
        "\n\nAclaraciones del usuario: " +
        JSON.stringify(answers)
      : prepared.need;
    res.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      "x-accel-buffering": "no",
    });
    const controller = new AbortController();
    res.once("close", () => controller.abort());
    const emit = (event, data) => {
      if (!controller.signal.aborted)
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    const heartbeat = setInterval(() => res.write(": keep-alive\n\n"), 15000);

    try {
      await runMission({
        need,
        profile,
        approvedPlan: plan,
        solo: !!agentId,
        llm: DEMO ? demoCall : structuredCall,
        emit,
        signal: controller.signal,
      });
    } catch (err) {
      if (!controller.signal.aborted) {
        console.error(err);
        emit("error", { mensaje: friendlyError(err) });
      }
    } finally {
      clearInterval(heartbeat);
      res.end();
    }
    return;
  }

  res.writeHead(404);
  res.end("No encontrado");
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((err) => {
    if (res.destroyed) return;
    console.error(err);
    if (res.headersSent) return res.destroy();
    res.writeHead(500);
    res.end("Error del servidor");
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`CrewFlow listo en http://localhost:${PORT}  ·  modo: ${mode}`);
});
