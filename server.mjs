// Servidor de CrewFlow: sirve la interfaz y la API de la tienda.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { accountRoute, currentUser } from "./src/accounts.mjs";
import { avisoCobro } from "./src/cobro.mjs";
import { structuredCall, Anthropic } from "./src/llm.mjs";
import { catalogoPublico, tiendaRoute } from "./src/tienda.mjs";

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
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
};

// Sin clave se puede probar el flujo; 1 fuerza demo y 0 lo deshabilita.
const DEMO = process.env.CREWFLOW_DEMO === "1" ||
  (!process.env.ANTHROPIC_API_KEY && process.env.CREWFLOW_DEMO !== "0");
const CONFIGURED = !DEMO && !!process.env.ANTHROPIC_API_KEY;
const mode = DEMO ? "demo" : CONFIGURED ? "claude" : "pending";
function friendlyError(err) {
  if (err instanceof Anthropic.AuthenticationError)
    return "La clave del proveedor no es válida. Revisa ANTHROPIC_API_KEY en el servidor.";
  if (err instanceof Anthropic.RateLimitError)
    return "Límite de uso alcanzado. Intenta de nuevo en un momento.";
  if (/usage limits|credit balance/i.test(err?.message))
    return "La IA llegó a su límite de uso. La caja y el inventario siguen funcionando igual.";
  if (err instanceof Anthropic.APIError)
    return `Error de la API (${err.status ?? "red"}): ${err.message}`;
  return err?.message || String(err);
}

async function readBody(req, limit = 250000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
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

  if (req.method === "POST" && url.pathname === "/api/cobro/mercadopago") return avisoCobro(req, res, url);
  const publico = /^\/api\/publico\/([\w-]{8,40})$/.exec(url.pathname);
  if (req.method === "GET" && publico) {
    const catalogo = await catalogoPublico(publico[1]);
    res.writeHead(catalogo ? 200 : 404, { "content-type": "application/json; charset=utf-8", "cache-control": catalogo ? "public, max-age=30" : "no-store" });
    return res.end(JSON.stringify(catalogo ?? { message: "Esta tienda no está recibiendo pedidos por ahora." }));
  }

  if (!["GET","HEAD"].includes(req.method) && req.headers.origin) {
    let host;
    try { host = new URL(req.headers.origin).host; } catch {}
    if (host !== req.headers.host) { res.writeHead(403); return res.end("Origen no permitido."); }
  }
  const user = await currentUser(req);
  // Otra pestaña pudo cambiar de cuenta: sin esto, una venta pendiente quedaría a nombre de quien entró después.
  if (req.headers["x-crew-account"] && req.headers["x-crew-account"] !== user?.id) {
    req.resume();
    res.writeHead(401, { "content-type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify({ message: "La sesión cambió. Vuelve a entrar con tu cuenta." }));
  }
  if (url.pathname === "/api/account" || url.pathname.startsWith("/api/account/"))
    return accountRoute(req,res,url.pathname,readBody,user);
  if (url.pathname === "/api/tienda" || url.pathname.startsWith("/api/tienda/"))
    return tiendaRoute(req, res, url, readBody, user, { activa: CONFIGURED, llm: structuredCall, explicar: (err) => /clave|límite/i.test(friendlyError(err)) ? friendlyError(err) : null });
  // La API de la versión 2.0 queda apagada: gasta IA y ninguna pantalla la llama.
  if (process.env.CREWFLOW_ANTERIOR === "1") {
    const { anterior } = await import("./src/anterior.mjs");
    if ((await anterior(req, res, url, user, { CONFIGURED, DEMO, mode, readBody, friendlyError })) !== false) return;
  }
  req.resume();
  res.writeHead(404);
  res.end("No encontrado");
}

// También es la función de Vercel (api/index.mjs).
export function handler(req, res) {
  handleRequest(req, res).catch((err) => {
    if (res.destroyed) return;
    console.error(err);
    if (res.headersSent) return res.destroy();
    res.writeHead(500);
    res.end("Error del servidor");
  });
}

if (import.meta.main)
  http.createServer(handler).listen(PORT, "127.0.0.1", () => {
    console.log(`CrewFlow listo en http://localhost:${PORT}  ·  modo: ${mode}`);
  });
