// Servidor local de CrewFlow: sirve la interfaz y transmite el avance de cada misión (SSE).
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { runMission } from "./src/contractor.mjs";
import { publicCatalog, AREAS } from "./src/catalog.mjs";
import { businessProfile } from "./src/profile.mjs";
import { structuredCall, Anthropic, MODEL } from "./src/llm.mjs";
import { demoCall } from "./src/demo.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const DIST = path.join(here, "web", "dist");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json" };

const hasCredentials = () =>
  !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE) ||
  fs.existsSync(path.join(os.homedir(), ".config", "anthropic"));
const DEMO = process.env.CREWFLOW_DEMO === "1" || !hasCredentials();
const catalogResponse = JSON.stringify({ areas: AREAS, agentes: publicCatalog(), perfil: businessProfile, modo: DEMO ? "demo" : "claude", modelo: DEMO ? null : MODEL });

function friendlyError(err) {
  if (err instanceof Anthropic.AuthenticationError) return "Credenciales inválidas. Ejecuta `ant auth login` o define ANTHROPIC_API_KEY.";
  if (err instanceof Anthropic.RateLimitError) return "Límite de uso alcanzado. Intenta de nuevo en un momento.";
  if (err instanceof Anthropic.APIError) return `Error de la API (${err.status ?? "red"}): ${err.message}`;
  return err?.message || String(err);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 20000) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function handleRequest(req, res) {
  const url = new URL(req.url, "http://localhost");

  if (req.method === "GET" && !url.pathname.startsWith("/api/")) {
    let rel;
    try {
      rel = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname).replace(/^\/+/, "");
    } catch {
      res.writeHead(400); return res.end("Ruta inválida");
    }
    const file = path.resolve(DIST, rel);
    if (!file.startsWith(DIST + path.sep) || file.includes("\0")) {
      res.writeHead(404); return res.end("No encontrado");
    }
    const stat = await fs.promises.stat(file).catch((err) => {
      if (err.code !== "ENOENT" && err.code !== "ENOTDIR") throw err;
      return null;
    });
    if (!stat?.isFile()) {
      if (rel === "index.html") { res.writeHead(503); return res.end("Falta compilar la interfaz: npm run build"); }
      res.writeHead(404); return res.end("No encontrado");
    }
    const immutable = /^assets\/[^/]+-[\w-]{8}\.[\w]+$/.test(rel);
    res.writeHead(200, {
      "content-type": MIME[path.extname(file)] || "application/octet-stream",
      "cache-control": immutable ? "public, max-age=31536000, immutable" : "no-cache",
      "content-length": stat.size,
    });
    await pipeline(fs.createReadStream(file), res);
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/catalog") {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    return res.end(catalogResponse);
  }

  if (req.method === "POST" && url.pathname === "/api/mission") {
    const body = await readBody(req);
    if (body === null) {
      req.resume();
      res.writeHead(413); return res.end("La solicitud es demasiado grande.");
    }
    let input;
    try { input = JSON.parse(body); } catch {}
    const need = typeof input?.need === "string" ? input.need.trim() : "";
    if (!need) { res.writeHead(400); return res.end("Falta la necesidad"); }
    if (need.length > 2000) { res.writeHead(400); return res.end("La necesidad admite hasta 2000 caracteres."); }

    res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" });
    const controller = new AbortController();
    res.once("close", () => controller.abort());
    const emit = (event, data) => {
      if (!controller.signal.aborted) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    const heartbeat = setInterval(() => res.write(": keep-alive\n\n"), 15000);

    try {
      await runMission({ need, profile: businessProfile, llm: DEMO ? demoCall : structuredCall, emit, signal: controller.signal });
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

  res.writeHead(404); res.end("No encontrado");
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((err) => {
    if (res.destroyed) return;
    console.error(err);
    if (res.headersSent) return res.destroy();
    res.writeHead(500); res.end("Error del servidor");
  });
});

server.listen(PORT, () => {
  console.log(`CrewFlow listo en http://localhost:${PORT}  ·  modo: ${DEMO ? "demo (sin conexión)" : `Claude (${MODEL})`}`);
});
