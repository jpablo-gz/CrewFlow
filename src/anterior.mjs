// API de la versión 2.0 (misiones, juntas, archivos y pedidos en línea). Ninguna pantalla la usa.
// Solo responde con CREWFLOW_ANTERIOR=1, que activan sus pruebas. Ver NEW.md, "Código de la versión 2.0".
import { accountRoute, limiter, clientIp } from "./accounts.mjs";
import { BusinessSchema, hasBusinessBasics } from "./business.mjs";
import { runMission } from "./contractor.mjs";
import { publicCatalog, AREAS, byId } from "./catalog.mjs";
import { structuredCall, Anthropic, MODEL, FAST_MODEL, AGENT_MODEL } from "./llm.mjs";
import { demoCall } from "./demo.mjs";
import { readFile, fileType, FileError, MAX_BYTES } from "./files.mjs";
import { juntaHandler } from "./junta.mjs";
import { repairInput, repairLienzo } from "./lienzo.mjs";
import { conUso, revisarTope, TopeError } from "./uso.mjs";
import { listFiles, saveFile, deleteFile, isFull, search } from "./library.mjs";

// Vercel corta los cuerpos de más de 4.5 MB antes de llegar a la función.
const UPLOAD_BYTES = process.env.VERCEL ? 4 * 1024 * 1024 : MAX_BYTES;
const guestAllowed = limiter(20, 3600000);
// Sin cuenta todo corre en demo: la IA real siempre se cobra a alguien.
const catalogResponse = (conIA, { CONFIGURED, mode }) => JSON.stringify({
  missionProtocol: "direct-v1",
  areas: AREAS,
  agentes: publicCatalog(),
  modo: CONFIGURED && !conIA ? "demo" : mode,
  modelo: conIA ? MODEL : null,
  archivos: conIA,
});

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

async function uploadFile(req, res, businessId, { CONFIGURED, readBody }) {
  if (!CONFIGURED)
    throw new FileError(503, "La lectura de archivos necesita IA real. Define ANTHROPIC_API_KEY en el servidor y reinicia CrewFlow.");
  if (businessId.startsWith("invitado:")) throw new FileError(401, "Crea una cuenta para que tu equipo lea archivos.");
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

async function handleFiles(req, res, url, owner, servidor) {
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
    if (req.method === "POST" && !id) return json(await uploadFile(req, res, businessId, servidor));
    if (req.method === "GET" && !id) return json({ files: await listFiles(businessId) });
    if (req.method === "DELETE" && id && (await deleteFile(businessId, id))) {
      res.writeHead(204);
      return res.end();
    }
    throw new FileError(404, "No encontrado");
  } catch (err) {
    if (res.destroyed) return;
    const provider = err instanceof Anthropic.APIError;
    if (!provider && !(err instanceof FileError) && !(err instanceof TopeError)) throw err;
    if (provider) console.error(err);
    req.resume();
    res.writeHead(provider ? 502 : err.status, { "content-type": "text/plain; charset=utf-8" });
    res.end(provider ? servidor.friendlyError(err) : err.message);
  }
}

/** `servidor`: lo que comparte server.mjs. Devuelve false si la ruta no es de esta API. */
export async function anterior(req, res, url, user, servidor) {
  const { CONFIGURED, DEMO, mode, readBody, friendlyError } = servidor;
  if (req.method === "GET" && url.pathname === "/api/catalog") {
    const body = catalogResponse(CONFIGURED && !!user, servidor);
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    return res.end(body);
  }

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
  const conIA = CONFIGURED && !!user;
  if (conIA && req.method === "POST") {
    try {
      await revisarTope(user.id);
    } catch (err) {
      if (!(err instanceof TopeError)) throw err;
      req.resume();
      res.writeHead(err.status, { "content-type": "text/plain; charset=utf-8" });
      return res.end(err.message);
    }
  }

  if (url.pathname === "/api/files" || url.pathname.startsWith("/api/files/"))
    return conIA ? conUso(user.id, "archivo", () => handleFiles(req, res, url, owner, servidor)) : handleFiles(req, res, url, owner, servidor);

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
    if (!conIA) {
      res.writeHead(503);
      return res.end("Reparar vistas necesita IA real.");
    }
    const controller = new AbortController();
    res.once("close", () => controller.abort());
    try {
      const html = await conUso(user.id, "lienzo", () => repairLienzo(input, { llm: structuredCall, model: FAST_MODEL, signal: controller.signal }));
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
      return conUso(user?.id, "junta", async () => juntaHandler(req, res, {
        body: await readBody(req),
        llm: conIA ? structuredCall : null,
        buscar: conIA ? (id,text) => search(owner + ":" + id,text) : null,
        friendlyError,
      }));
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
      emit("execution_mode", { modo: conIA ? mode : "demo", simulationVersion: conIA ? null : 2 });
      await conUso(user?.id, "mision", () => runMission({
        need: fullNeed,
        profile,
        approvedPlan: plan,
        solo: !!agentId,
        llm: conIA ? structuredCall : demoCall,
        emit,
        signal: controller.signal,
        // La demo no lee documentos: decir que los consultó sería falso.
        buscar: conIA && profile.id ? (text) => search(owner + ":" + profile.id, text) : undefined,
        modeloRevision: conIA ? FAST_MODEL : undefined,
        modeloLienzo: AGENT_MODEL,
        modeloAgentes: conIA ? AGENT_MODEL : undefined,
      }));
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

  return false;
}
