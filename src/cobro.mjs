// Suscripciones con Mercado Pago. Sin las tres variables no se cobra ni se bloquea a nadie.
// https://www.mercadopago.com.mx/developers/es/docs/subscriptions/integration-configuration/subscription-no-associated-plan/pending-payments
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { q, lote } from "./db.mjs";
import { acceso, PLANES } from "./planes.mjs";
import { ReglaError } from "./comercio.mjs";

export const cobroListo = () => Boolean(process.env.MERCADOPAGO_TOKEN && process.env.MERCADOPAGO_SECRETO && process.env.CREWFLOW_URL);
const cortesias = () => new Set((process.env.CREWFLOW_CORTESIA ?? "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean));
const ESTADOS = { pending: "pending", authorized: "authorized", paused: "paused", canceled: "canceled", cancelled: "canceled" };
const MES = 30 * 86400000;

async function mp(method, ruta, body) {
  let r;
  try {
    r = await fetch(`https://api.mercadopago.com${ruta}`, { method, headers: { authorization: `Bearer ${process.env.MERCADOPAGO_TOKEN}`, "content-type": "application/json" }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(10000) });
  } catch {
    throw new ReglaError("Mercado Pago no respondió. Intenta de nuevo en un momento.", 502);
  }
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error(`[cobro] ${method} ${ruta.split("/")[1]} ${r.status} ${datos.message ?? ""}`);
    throw new ReglaError("Mercado Pago no aceptó la solicitud. Revisa el correo e intenta de nuevo.", 502);
  }
  return datos;
}

/** La suscripción que vale: la pagada, si hay; si no, la última. */
export async function suscripcionDe(negocio) {
  const filas = (await q("SELECT id,plan,estado,hasta,creada FROM suscripciones WHERE negocio=? ORDER BY creada DESC", negocio)).rows;
  return filas.find((s) => s.estado === "authorized") ?? filas.find((s) => s.estado === "canceled" && s.hasta) ?? null;
}

async function guardar(id, remota) {
  const fila = (await q("SELECT negocio,plan,estado,hasta FROM suscripciones WHERE id=?", id)).rows[0];
  if (!fila) return null;
  const estado = ESTADOS[remota.status] ?? fila.estado;
  // Al cancelar, Mercado Pago deja de dar la próxima fecha: se conserva lo ya pagado.
  const hasta = estado === "authorized" ? new Date(remota.next_payment_date ?? Date.now() + MES).toISOString() : fila.hasta;
  await lote([
    ["UPDATE suscripciones SET estado=?,hasta=? WHERE id=?", estado, hasta, id],
    // El plan del negocio fija el tope de IA.
    ["UPDATE negocios SET plan=? WHERE id=?", estado === "authorized" ? fila.plan : (await otraActiva(fila.negocio, id)) ?? (estado === "canceled" && Date.parse(hasta) > Date.now() ? fila.plan : "prueba"), fila.negocio],
  ]);
  return { ...fila, estado, hasta };
}
const otraActiva = async (negocio, id) => (await q("SELECT plan FROM suscripciones WHERE negocio=? AND id<>? AND estado='authorized'", negocio, id)).rows[0]?.plan;

/** Acceso actual. Si ya pasó la fecha de pago y no llegó el aviso, se pregunta a Mercado Pago. */
export async function accesoDe(negocio) {
  let s = await suscripcionDe(negocio.id);
  if (cobroListo() && s?.estado === "authorized" && Date.parse(s.hasta) < Date.now()) {
    try {
      const r = await guardar(s.id, await mp("GET", `/preapproval/${s.id}`));
      s = { ...s, ...r };
    } catch { /* Se usa lo guardado: hay días de espera. */ }
  }
  const correo = (await q("SELECT a.email FROM negocios n JOIN accounts a ON a.id=n.cuenta WHERE n.id=?", negocio.id)).rows[0]?.email;
  return { ...acceso(negocio, s, { cobro: cobroListo(), cortesia: cortesias().has(correo) }), cobro: cobroListo() };
}

const SuscribirSchema = z.object({ plan: z.enum(Object.keys(PLANES)), correo: z.email().max(254) });
export async function suscribir(negocio, cuerpo) {
  if (!cobroListo()) throw new ReglaError("El cobro todavía no está activo.", 503);
  const { plan, correo } = SuscribirSchema.parse(cuerpo);
  const actual = await suscripcionDe(negocio.id);
  const { nombre, precio } = PLANES[plan];
  const reason = `CrewFlow ${nombre}: ${negocio.nombre}`.slice(0, 120);
  if (actual?.estado === "authorized") {
    if (actual.plan === plan) throw new ReglaError("Ya tienes ese plan.", 409);
    const r = await mp("PUT", `/preapproval/${actual.id}`, { reason, auto_recurring: { transaction_amount: precio, currency_id: "MXN" } });
    await q("UPDATE suscripciones SET plan=? WHERE id=?", plan, actual.id);
    await guardar(actual.id, r);
    return { cambiado: true };
  }
  // El primer cobro llega cuando termina la prueba o lo que ya se había pagado.
  const inicio = Math.max(Date.parse(negocio.prueba_hasta), Date.parse(actual?.hasta) || 0);
  const r = await mp("POST", "/preapproval", {
    reason, external_reference: `${negocio.id}:${plan}`, payer_email: correo, status: "pending",
    back_url: `${process.env.CREWFLOW_URL.replace(/\/$/, "")}/tienda.html#negocio`,
    auto_recurring: { frequency: 1, frequency_type: "months", transaction_amount: precio, currency_id: "MXN", ...(inicio > Date.now() + 3600000 && { start_date: new Date(inicio).toISOString() }) },
  });
  if (!r.id || !/^https:\/\/www\.mercadopago\.com/.test(r.init_point ?? "")) throw new ReglaError("Mercado Pago no devolvió la página de pago. Intenta de nuevo.", 502);
  await q("INSERT INTO suscripciones VALUES(?,?,?,?,?,?)", r.id, negocio.id, plan, "pending", null, new Date().toISOString());
  return { pagar: r.init_point };
}
export async function cancelar(negocio) {
  const s = await suscripcionDe(negocio.id);
  if (s?.estado !== "authorized") throw new ReglaError("No hay una suscripción activa.", 409);
  await mp("PUT", `/preapproval/${s.id}`, { status: "canceled" });
  await guardar(s.id, { status: "canceled" });
}
/** Al volver del pago: revisa las suscripciones pendientes sin esperar el aviso. */
export async function actualizar(negocio) {
  if (!cobroListo()) return;
  const filas = (await q("SELECT id FROM suscripciones WHERE negocio=? AND estado IN ('pending','authorized') ORDER BY creada DESC LIMIT 3", negocio.id)).rows;
  for (const { id } of filas) await confirmar(id);
}
async function confirmar(id) {
  const fila = await guardar(id, await mp("GET", `/preapproval/${encodeURIComponent(id)}`));
  if (fila?.estado !== "authorized") return;
  // Si alguien pagó dos veces, se queda la más reciente.
  const otras = (await q("SELECT id FROM suscripciones WHERE negocio=? AND id<>? AND estado='authorized'", fila.negocio, id)).rows;
  for (const o of otras) {
    await mp("PUT", `/preapproval/${o.id}`, { status: "canceled" });
    await q("UPDATE suscripciones SET estado='canceled' WHERE id=?", o.id);
  }
}

/** Firma de Mercado Pago: HMAC de id, request-id y ts con la clave secreta de la aplicación. */
export function firmaValida(headers, id) {
  const partes = Object.fromEntries(String(headers["x-signature"] ?? "").split(",").map((p) => p.trim().split("=")));
  const rid = headers["x-request-id"];
  if (!partes.ts || !/^[0-9a-f]{64}$/i.test(partes.v1 ?? "")) return false;
  const manifiesto = `id:${id.toLowerCase()};${rid ? `request-id:${rid};` : ""}ts:${partes.ts};`;
  return timingSafeEqual(createHmac("sha256", process.env.MERCADOPAGO_SECRETO).update(manifiesto).digest(), Buffer.from(partes.v1, "hex"));
}
/** El aviso solo dice que algo cambió: el estado se pide a Mercado Pago, nunca se toma del aviso. */
export async function avisoCobro(req, res, url) {
  req.resume();
  const fin = (status) => { res.writeHead(status); res.end(); };
  const id = url.searchParams.get("data.id") ?? "";
  if (!cobroListo()) return fin(503);
  if (!id || !firmaValida(req.headers, id)) return fin(401);
  if ((await q("SELECT id FROM suscripciones WHERE id=?", id)).rows.length) {
    try { await confirmar(id); } catch (err) { console.error(err); return fin(502); }
  }
  fin(200);
}
