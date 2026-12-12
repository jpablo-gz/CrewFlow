import { accountRoute, currentUser, limiter, clientIp } from "./src/accounts.mjs";
// Servidor local de CrewFlow: sirve la interfaz y transmite el avance de cada misión (SSE).
import http from "node:http";
import fs from "node:fs";
import { BusinessSchema, hasBusinessBasics } from "./src/business.mjs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { runMission } from "./src/contractor.mjs";
import { publicCatalog, AREAS, byId } from "./src/catalog.mjs";
import { structuredCall, Anthropic, MODEL, FAST_MODEL, AGENT_MODEL } from "./src/llm.mjs";
import { demoCall } from "./src/demo.mjs";
import { readFile, fileType, FileError, MAX_BYTES } from "./src/files.mjs";
import { juntaHandler } from "./src/junta.mjs";
import { repairInput, repairLienzo } from "./src/lienzo.mjs";
import { listFiles, saveFile, deleteFile, isFull, search } from "./src/library.mjs";

try {
  process.loadEnvFile();
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
// Vercel corta los cuerpos de más de 4.5 MB antes de llegar a la función.
const UPLOAD_BYTES = process.env.VERCEL ? 4 * 1024 * 1024 : MAX_BYTES;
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
};

// Sin clave se puede probar el flujo; 1 fuerza demo y 0 lo deshabilita.
const DEMO = process.env.CREWFLOW_DEMO === "1" ||
  (!process.env.ANTHROPIC_API_KEY && process.env.CREWFLOW_DEMO !== "0");
const CONFIGURED = !DEMO && !!process.env.ANTHROPIC_API_KEY;
const mode = DEMO ? "demo" : CONFIGURED ? "claude" : "pending";
const guestAllowed = limiter(20, 3600000);
const catalogResponse = JSON.stringify({
  missionProtocol: "direct-v1",
  areas: AREAS,
  agentes: publicCatalog(),
  modo: mode,
  modelo: CONFIGURED ? MODEL : null,
  archivos: CONFIGURED,
});

function friendlyError(err) {
  if (err instanceof Anthropic.AuthenticationError)
    return "La clave del proveedor no es válida. Revisa ANTHROPIC_API_KEY en el servidor.";
  if (err instanceof Anthropic.RateLimitError)
    return "Límite de uso alcanzado. Intenta de nuevo en un momento.";
  if (/usage limits|credit balance/i.test(err?.message))
    return "La IA llegó a su límite de uso. Tus misiones terminadas siguen disponibles.";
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

function fileName(req) {
  try {
    const name = decodeURIComponent(req.headers["x-file-name"] ?? "")
      .normalize("NFC")
      .replace(/^.*[\\/]/s, "")
      .replace(/\p{Cc}/gu, "")
      .trim();
    if (name && name.length <= 200) return name;
  } catch {}
  throw new FileError(400, "El nombre del archivo no es válido.");
}

async function checkRoom(businessId, nombre) {
  if (await isFull(businessId, nombre))
    throw new FileError(409, "Ya hay 10 archivos en este negocio. Elimina uno para subir otro.");
}

async function uploadFile(req, res, businessId) {
  if (!CONFIGURED)
    throw new FileError(503, "La lectura de archivos necesita IA real. Define ANTHROPIC_API_KEY en el servidor y reinicia CrewFlow.");
  const nombre = fileName(req);
  fileType(nombre);
  await checkRoom(businessId, nombre);
  const controller = new AbortController();
  res.once("close", () => controller.abort());
  const buffer = await readBody(req, UPLOAD_BYTES);
  if (!buffer) throw new FileError(413, `El archivo pesa más de ${UPLOAD_BYTES / 1024 / 1024} MB.`);
  const { tipo, detectado, hallazgos, fragmentos } = await readFile({
    nombre,
    buffer,
    signal: controller.signal,
  });
  controller.signal.throwIfAborted();
  // Otra subida simultánea pudo ocupar el último lugar mientras se leía este archivo.
  await checkRoom(businessId, nombre);
  const file = await saveFile(businessId, { nombre, tipo, tamano: buffer.length, fragmentos });
  return { file, detectado, hallazgos };
}

async function handleFiles(req, res, url, owner) {
  const id = url.pathname.slice("/api/files/".length);
  const rawId = url.searchParams.get("businessId") ?? "";
  const businessId = owner + ":" + rawId;
  const json = (value) => {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(value));
  };
  try {
    if (!/^[0-9a-f-]{36}$/i.test(rawId))
      throw new FileError(400, "El identificador del negocio no es válido.");
    if (req.method === "POST" && !id) return json(await uploadFile(req, res, businessId));
    if (req.method === "GET" && !id) return json({ files: await listFiles(businessId) });
    if (req.method === "DELETE" && id && (await deleteFile(businessId, id))) {
      res.writeHead(204);
      return res.end();
    }
    throw new FileError(404, "No encontrado");
  } catch (err) {
    if (res.destroyed) return;
    const provider = err instanceof Anthropic.APIError;
    if (!provider && !(err instanceof FileError)) throw err;
    if (provider) console.error(err);
    req.resume();
    res.writeHead(provider ? 502 : err.status, { "content-type": "text/plain; charset=utf-8" });
    res.end(provider ? friendlyError(err) : err.message);
  }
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

  if (!["GET","HEAD"].includes(req.method) && req.headers.origin) {
    let host;
    try { host = new URL(req.headers.origin).host; } catch {}
    if (host !== req.headers.host) { res.writeHead(403); return res.end("Origen no permitido."); }
  }
  const user = await currentUser(req);
  if (req.headers["x-crew-account"] && req.headers["x-crew-account"] !== user?.id) {
    res.writeHead(401); return res.end("La sesión cambió. Recarga la página.");
  }
  if (url.pathname === "/api/account" || url.pathname.startsWith("/api/account/"))
    return accountRoute(req,res,url.pathname,readBody,user);
  if (url.pathname === "/api/workspace") {
    if (!user) { res.writeHead(401); return res.end("Inicia sesión."); }
    return accountRoute(req,res,url.pathname,readBody,user);
  }
  // Las tiendas de ejemplo se usan sin cuenta: lo anónimo va a un espacio "invitado", separado por negocio.
  // shortcut: límite en memoria de cada instancia serverless, cámbialo por uno en la base si hay abuso real.
  if (!user && req.method === "POST" && !guestAllowed(clientIp(req))) {
    req.resume();
    res.writeHead(429);
    return res.end("Llegaste al límite de la tienda de ejemplo. Vuelve a intentarlo en una hora.");
  }
  const owner = user?.id ?? "invitado";

  if (url.pathname === "/api/files" || url.pathname.startsWith("/api/files/"))
    return handleFiles(req, res, url, owner);

  if (req.method === "POST" && url.pathname === "/api/lienzo/reparar") {
    const body = await readBody(req, 80000);
    let input = null;
    try { input = repairInput(JSON.parse(body)); } catch {}
    if (!input) {
      req.resume();
      res.writeHead(400);
      return res.end("Revisa la vista que quieres reparar.");
    }
    // La demo no llama al modelo: el cliente muestra el texto del agente.
    if (!CONFIGURED) {
      res.writeHead(503);
      return res.end("Reparar vistas necesita IA real.");
    }
    const controller = new AbortController();
    res.once("close", () => controller.abort());
    try {
      const html = await repairLienzo(input, { llm: structuredCall, model: FAST_MODEL, signal: controller.signal });
      res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify({ html }));
    } catch (err) {
      if (res.destroyed) return;
      console.error(err);
      res.writeHead(502);
      return res.end(friendlyError(err));
    }
  }

  if (req.method === "POST" && ["/api/mission", "/api/junta"].includes(url.pathname)) {
    if (!CONFIGURED && !DEMO) {
      res.writeHead(503);
      return res.end(
        "Configuración pendiente. Define ANTHROPIC_API_KEY en el servidor y reinicia CrewFlow.",
      );
    }
    if (url.pathname === "/api/junta")
      return juntaHandler(req, res, {
        body: await readBody(req),
        llm: DEMO ? null : structuredCall,
        buscar: CONFIGURED ? (id,text) => search(owner + ":" + id,text) : null,
        friendlyError,
      });
    const body = await readBody(req);
    if (body === null) {
      req.resume();
      res.writeHead(413);
      return res.end("La solicitud es demasiado grande.");
    }
    let input;
    try {
      input = JSON.parse(body.toString("utf8"));
    } catch {
      res.writeHead(400);
      return res.end("Solicitud JSON inválida.");
    }
    const need = typeof input?.need === "string" ? input.need.trim() : "";
    const parsed = BusinessSchema.safeParse(input?.profile);
    const agentId = input?.agentId;
    const answers = input?.answers ?? [];
    if (
      !need ||
      need.length > 2000 ||
      !parsed.success ||
      !hasBusinessBasics(parsed.data) ||
      (agentId && !Object.hasOwn(byId, agentId)) ||
      !Array.isArray(answers) ||
      JSON.stringify(answers).length > 20000
    ) {
      res.writeHead(400);
      return res.end("Revisa la petición y los datos del negocio.");
    }
    const profile = parsed.data;
    const fullNeed = answers.length
      ? need + "\nContexto de la revisión: " + JSON.stringify(answers)
      : need;
    const plan = agentId
      ? {
          interpretacion: need,
          resultado_esperado: byId[agentId].formato_resultado,
          presupuesto: null,
          equipo: [
            {
              agente_id: agentId,
              mision: need,
              entregable_esperado: byId[agentId].formato_resultado,
              depende_de: [],
            },
          ],
          no_contratados: [],
          supuestos: [],
        }
      : undefined;
    res.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      "x-accel-buffering": "no",
    });
    res.flushHeaders();
    const controller = new AbortController();
    res.once("close", () => controller.abort());
    const emit = (event, data) => {
      if (!controller.signal.aborted)
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    const heartbeat = setInterval(() => res.write(": keep-alive\n\n"), 15000);

    try {
      emit("execution_mode", { modo: mode, simulationVersion: DEMO ? 2 : null });
      await runMission({
        need: fullNeed,
        profile,
        approvedPlan: plan,
        solo: !!agentId,
        llm: DEMO ? demoCall : structuredCall,
        emit,
        signal: controller.signal,
        // La demo no lee documentos: decir que los consultó sería falso.
        buscar: CONFIGURED && profile.id ? (text) => search(owner + ":" + profile.id, text) : undefined,
        modeloRevision: CONFIGURED ? FAST_MODEL : undefined,
        modeloLienzo: AGENT_MODEL,
        modeloAgentes: CONFIGURED ? AGENT_MODEL : undefined,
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
