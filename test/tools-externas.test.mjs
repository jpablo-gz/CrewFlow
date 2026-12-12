import { test } from "node:test";
import assert from "node:assert/strict";
import whatsapp from "../src/tools/whatsapp_mensaje.mjs";
import gmail from "../src/tools/gmail_borrador.mjs";
import calendar, { gcalDate } from "../src/tools/google_calendar_evento.mjs";
import meta from "../src/tools/meta_publicacion.mjs";
import higgsfield from "../src/tools/higgsfield_imagen.mjs";
import places from "../src/tools/google_places.mjs";
import { byId } from "../src/catalog.mjs";

const tools = [whatsapp, gmail, calendar, meta, higgsfield, places];
const texto = "¡Hola! Café & pan\nlínea 2 = 50% #oferta?";

test("contrato: agentes del catálogo y sin campos de datos personales de clientes", () => {
  for (const t of tools) {
    assert.ok(t.name && t.descripcion && t.input && typeof t.run === "function", t.name);
    for (const a of t.agentes) assert.ok(byId[a], `${t.name}: agente ${a}`);
    for (const campo of Object.keys(t.input.shape))
      assert.doesNotMatch(campo, /cliente|telefono|tel[eé]fono|phone|direcci|address|email|correo|^to$/i, `${t.name}.${campo}`);
  }
});

test("whatsapp: texto codificado con acentos, saltos y &", async () => {
  const { accion } = await whatsapp.run(whatsapp.input.parse({ texto, cupon: "GRANEL10" }));
  assert.equal(accion.estado, "pendiente");
  const u = new URL(accion.url);
  assert.equal(u.origin + u.pathname, "https://wa.me/");
  assert.equal(u.searchParams.get("text"), `${texto}\n\nCupón: GRANEL10`);
  assert.doesNotMatch(accion.url.split("?text=")[1], /[ \n&#]/);
});

test("gmail: usa el correo del proveedor del perfil y codifica todo", async () => {
  const profile = { proveedores: [{ proveedor: "Granos del Bajío", insumo: "avena", entrega: "pedidos@granos.mx, martes" }] };
  const { accion } = await gmail.run(gmail.input.parse({ proveedor: "granos del bajio", asunto: "Pedido & cotización", cuerpo: texto }), { profile });
  const u = new URL(accion.url);
  assert.equal(u.hostname, "mail.google.com");
  assert.equal(u.searchParams.get("to"), "pedidos@granos.mx");
  assert.equal(u.searchParams.get("su"), "Pedido & cotización");
  assert.equal(u.searchParams.get("body"), texto);
  assert.match(accion.detalle, /Archivos/);
  const sin = await gmail.run(gmail.input.parse({ proveedor: "Otro", asunto: "x", cuerpo: "y" }), { profile });
  assert.equal(new URL(sin.accion.url).searchParams.get("to"), "");
});

test("calendar: fechas AAAAMMDDTHHMMSS, zona y recurrencia semanal", async () => {
  assert.equal(gcalDate("2026-12-15T09:00"), "20261215T090000");
  assert.equal(gcalDate("2026-12-15T09:30:15"), "20261215T093015");
  const { accion } = await calendar.run(calendar.input.parse({ titulo: "Pedir avena & café", inicio: "2026-12-15T09:00", fin: "2026-12-15T10:30", detalles: texto, semanal: true }));
  const u = new URL(accion.url);
  assert.equal(u.searchParams.get("action"), "TEMPLATE");
  assert.equal(u.searchParams.get("text"), "Pedir avena & café");
  assert.equal(u.searchParams.get("dates"), "20261215T090000/20261215T103000");
  assert.equal(u.searchParams.get("details"), texto);
  assert.equal(u.searchParams.get("ctz"), "America/Mexico_City");
  assert.equal(u.searchParams.get("recur"), "RRULE:FREQ=WEEKLY");
  assert.throws(() => calendar.input.parse({ titulo: "x", inicio: "15/12/2026", fin: "2026-12-15T10:00" }));
});

test("meta: texto completo en detalle y enlace al composer", async () => {
  const { accion } = await meta.run(meta.input.parse({ red: "instagram", texto, hashtags: "#granel", fecha_sugerida: "2026-12-18 19:00" }));
  assert.equal(accion.url, "https://business.facebook.com/latest/composer");
  assert.match(accion.detalle, /línea 2 = 50%[\s\S]*#granel[\s\S]*2026-12-18 19:00/);
});

const conEnv = async (vars, fn) => {
  const prev = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  for (const [k, v] of Object.entries(vars)) v == null ? delete process.env[k] : (process.env[k] = v);
  try { return await fn(); } finally {
    for (const [k, v] of Object.entries(prev)) v == null ? delete process.env[k] : (process.env[k] = v);
  }
};
const conFetch = async (impl, fn) => {
  const original = globalThis.fetch;
  globalThis.fetch = impl;
  try { return await fn(); } finally { globalThis.fetch = original; }
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

test("las herramientas con llave solo están disponibles con su variable de entorno", async () => {
  await conEnv({ HIGGSFIELD_API_KEY: null, HIGGSFIELD_API_SECRET: null, GOOGLE_MAPS_API_KEY: null }, () => {
    assert.equal(higgsfield.disponible(), false);
    assert.equal(places.disponible(), false);
  });
  await conEnv({ HIGGSFIELD_API_KEY: "id", HIGGSFIELD_API_SECRET: null }, () => assert.equal(higgsfield.disponible(), false));
  await conEnv({ HIGGSFIELD_API_KEY: "id", HIGGSFIELD_API_SECRET: "s", GOOGLE_MAPS_API_KEY: "k" }, () => {
    assert.equal(higgsfield.disponible(), true);
    assert.equal(places.disponible(), true);
  });
});

test("higgsfield: envía, consulta estado y descarga la imagen", async () => {
  const llamadas = [];
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  const fake = async (url, opts = {}) => {
    llamadas.push({ url: String(url), opts });
    if (opts.method === "POST") return json({ status: "queued", request_id: "r1", status_url: "https://api.higgsfield.ai/requests/r1/status" });
    if (String(url).endsWith("/status")) return json({ status: "completed", images: [{ url: "https://cdn.example/img.png" }] });
    return new Response(png, { headers: { "content-type": "image/png" } });
  };
  const out = await conEnv({ HIGGSFIELD_API_KEY: "id", HIGGSFIELD_API_SECRET: "sec" }, () =>
    conFetch(fake, () => higgsfield.run(higgsfield.input.parse({ prompt: "frascos de vidrio con granos", formato: "9:16" }), {})));
  assert.equal(llamadas[0].opts.headers.Authorization, "Key id:sec");
  assert.equal(JSON.parse(llamadas[0].opts.body).aspect_ratio, "9:16");
  assert.equal(out.archivo.tipo, "image/png");
  assert.equal(Buffer.from(out.archivo.base64, "base64").toString("hex"), png.toString("hex"));
  assert.equal(out.archivo.vista.url, "https://cdn.example/img.png");
});

test("higgsfield: imagen pesada solo deja la URL; nsfw no genera archivo", async () => {
  let estado = "completed";
  const fake = async (url, opts = {}) => {
    if (opts.method === "POST") return json({ status: "queued", request_id: "r2" });
    if (String(url).includes("/requests/r2/status")) return json({ status: estado, images: [{ url: "https://cdn.example/big.jpg" }] });
    return new Response(Buffer.alloc(500 * 1024), { headers: { "content-type": "image/jpeg" } });
  };
  await conEnv({ HIGGSFIELD_API_KEY: "id", HIGGSFIELD_API_SECRET: "sec" }, () => conFetch(fake, async () => {
    const big = await higgsfield.run({ prompt: "pan dulce", formato: "1:1" }, {});
    assert.equal(big.archivo.base64, undefined);
    assert.equal(big.archivo.tipo, "image/jpeg");
    assert.match(big.resumen, /caducar/);
    estado = "nsfw";
    const malo = await higgsfield.run({ prompt: "pan dulce", formato: "1:1" }, {});
    assert.equal(malo.archivo, undefined);
    assert.match(malo.resumen, /nsfw/);
  }));
});

test("higgsfield: respeta la cancelación de la misión mientras espera", async () => {
  const ac = new AbortController();
  const fake = async (url, opts = {}) => {
    if (opts.method === "POST") { setTimeout(() => ac.abort(), 30); return json({ status: "queued", request_id: "r3" }); }
    return json({ status: "in_progress" });
  };
  const t0 = Date.now();
  await conEnv({ HIGGSFIELD_API_KEY: "id", HIGGSFIELD_API_SECRET: "sec" }, () =>
    conFetch(fake, () => assert.rejects(higgsfield.run({ prompt: "pan dulce", formato: "1:1" }, { signal: ac.signal }))));
  assert.ok(Date.now() - t0 < 1500);
});

test("google_places: consulta con la ubicación del perfil y arma tabla + CSV", async () => {
  let pedido;
  const fake = async (url, opts) => {
    pedido = { url: String(url), opts };
    return json({ places: [
      { displayName: { text: "Granel, Café & Más" }, rating: 4.6, userRatingCount: 120, priceLevel: "PRICE_LEVEL_MODERATE", formattedAddress: "Av. Juárez 1, Puebla", googleMapsUri: "https://maps.google.com/?cid=1" },
      { displayName: { text: "La Báscula" }, formattedAddress: "Centro" },
    ] });
  };
  const out = await conEnv({ GOOGLE_MAPS_API_KEY: "k" }, () =>
    conFetch(fake, () => places.run(places.input.parse({ consulta: "tienda a granel" }), { profile: { ubicacion: "Puebla, Pue." } })));
  assert.equal(pedido.url, "https://places.googleapis.com/v1/places:searchText");
  assert.equal(pedido.opts.headers["X-Goog-Api-Key"], "k");
  assert.match(pedido.opts.headers["X-Goog-FieldMask"], /places\.displayName.*places\.googleMapsUri.*places\.location/);
  assert.equal(JSON.parse(pedido.opts.body).textQuery, "tienda a granel en Puebla, Pue.");
  assert.deepEqual(out.archivo.vista.filas[0].slice(0, 4), ["Granel, Café & Más", 4.6, 120, "$$"]);
  assert.deepEqual(out.archivo.vista.filas[1].slice(0, 4), ["La Báscula", "", 0, ""]);
  const csv = Buffer.from(out.archivo.base64, "base64").toString();
  assert.match(csv, /^\ufeffNombre,Calificación/);
  assert.match(csv, /"Granel, Café & Más",4.6,120,\$\$/);
  assert.ok(out.resumen.length <= 300);
});

test("google_places: error HTTP y cancelación", async () => {
  await conEnv({ GOOGLE_MAPS_API_KEY: "k" }, async () => {
    const err = await conFetch(async () => json({ error: {} }, 403), () => places.run({ consulta: "café" }, {}));
    assert.match(err.resumen, /403/);
    const ac = new AbortController();
    ac.abort();
    await conFetch((url, opts) => { opts.signal.throwIfAborted(); }, () => assert.rejects(places.run({ consulta: "café" }, { signal: ac.signal })));
  });
});
