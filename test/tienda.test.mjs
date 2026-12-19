import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomUUID } from "node:crypto";

process.env.CREWFLOW_AUTH_DB = ":memory:";
process.env.CREWFLOW_DB = ":memory:";
process.env.CREWFLOW_DEMO = "0";
process.env.ANTHROPIC_API_KEY = "solo-prueba";
process.env.CREWFLOW_TOPE_PRUEBA_USD = "0.01";
const { handler } = await import("../server.mjs");
const { q } = await import("../src/db.mjs");
const { conUso, costoDe, medidor, registrarUso, revisarTope } = await import("../src/uso.mjs");

const server = http.createServer(handler);
await new Promise((done) => server.listen(0, "127.0.0.1", done));
test.after(() => server.close());
const base = `http://127.0.0.1:${server.address().port}`;

async function cuenta(nombre) {
  const r = await fetch(`${base}/api/account/register`, { method: "POST", body: JSON.stringify({ name: nombre, email: `${randomUUID()}@example.test`, password: randomUUID() }) });
  const cookie = r.headers.get("set-cookie").split(";")[0];
  const { user } = await r.json();
  const api = async (method, ruta = "", body, negocio) => {
    const res = await fetch(`${base}/api/tienda${ruta && `/${ruta}`}${negocio ? `?negocio=${negocio}` : ""}`, { method, headers: { cookie }, body: body && JSON.stringify(body) });
    return { status: res.status, ...(await res.json()) };
  };
  return { user, cookie, api };
}
async function tienda() {
  const dueno = await cuenta("Dueña");
  const { negocio } = await dueno.api("POST", "crear", { nombre: "Gorras Norte" });
  const { id: carne } = await dueno.api("POST", "insumos", { nombre: "Carne", unidad: "kg", costo: 180, existencia: 1 });
  await dueno.api("POST", "productos", { nombre: "Gorra", tipo: "variantes", variantes: [
    { talla: "M", color: "Negro", codigo: "750100", precio: 350, costo: 140, existencia: 5, minimo: 2 },
    { talla: "M", color: "Azul", precio: 350, costo: 140, existencia: 5 },
  ] });
  await dueno.api("POST", "productos", { nombre: "Taco", tipo: "receta", variantes: [{ precio: 25, receta: [{ insumo: carne, cantidad: 0.08 }] }] });
  const estado = () => dueno.api("GET");
  const { catalogo } = await estado();
  const gorra = catalogo.productos.find((p) => p.nombre === "Gorra");
  const taco = catalogo.productos.find((p) => p.nombre === "Taco");
  return { dueno, negocio, carne, gorra, taco, estado };
}
const ticket = (variante, cantidad = 1, extra = {}) => ({ id: randomUUID(), items: [{ variante, cantidad }], metodo: "efectivo", ...extra });
const stock = (c, id) => [...c.insumos, ...c.productos.flatMap((p) => p.variantes)].find((x) => x.id === id).existencia;

/** La API de la versión 2.0 está apagada; estas pruebas la encienden solo mientras corren. */
const conAnterior = (prueba) => { process.env.CREWFLOW_ANTERIOR = "1"; prueba.after(() => delete process.env.CREWFLOW_ANTERIOR); };
test("la API de la versión 2.0 está apagada por defecto", async () => {
  const c = await cuenta("Ana");
  assert.equal((await fetch(`${base}/api/mission`, { method: "POST", body: "{}", headers: { cookie: c.cookie ?? "" } })).status, 404);
  for (const r of ["catalog", "workspace", "files/?businessId=x"]) assert.equal((await fetch(`${base}/api/${r}`)).status, 404, r);
});
test("una venta descuenta existencias e insumos una sola vez, aunque se reenvíe", async () => {
  const { dueno, carne, gorra, taco, estado } = await tienda();
  const v = { ...ticket(gorra.variantes[0].id, 2, { recibido: 1000 }) };
  v.items.push({ variante: taco.variantes[0].id, cantidad: 3 });
  const r = await dueno.api("POST", "ventas", v);
  assert.equal(r.venta.total, 77500);
  const repetida = await dueno.api("POST", "ventas", v);
  assert.equal(repetida.repetida, true);
  const e = await estado();
  assert.equal(stock(e.catalogo, gorra.variantes[0].id), 3000);
  assert.equal(stock(e.catalogo, carne), 760);
  assert.equal(e.ventas.length, 1);
  assert.equal(e.ventas[0].lineas.length, 2);
});
test("ventas simultáneas no pierden existencias", async () => {
  const { dueno, gorra, estado } = await tienda();
  const id = gorra.variantes[1].id;
  await Promise.all(Array.from({ length: 8 }, () => dueno.api("POST", "ventas", ticket(id))));
  assert.equal(stock((await estado()).catalogo, id), -3000);
  const ultima = await dueno.api("POST", "ventas", ticket(id));
  assert.equal(ultima.faltantes.length, 1);
});
test("una devolución regresa lo vendido y no se repite", async () => {
  const { dueno, carne, taco, estado } = await tienda();
  const v = ticket(taco.variantes[0].id, 5);
  await dueno.api("POST", "ventas", v);
  // Cambiar la receta después no altera lo que se devuelve.
  await dueno.api("PUT", `productos/${taco.id}`, { nombre: "Taco", tipo: "receta", variantes: [{ id: taco.variantes[0].id, precio: 25, receta: [{ insumo: carne, cantidad: 0.2 }] }] });
  assert.equal((await dueno.api("POST", `ventas/${v.id}/devolver`, { motivo: "Frío" })).status, 200);
  assert.equal((await dueno.api("POST", `ventas/${v.id}/devolver`, {})).status, 409);
  const e = await estado();
  assert.equal(stock(e.catalogo, carne), 1000);
  assert.equal(e.ventas[0].motivo, "Frío");
});
test("otro negocio no puede ver ni usar nada ajeno", async () => {
  const a = await tienda();
  const b = await tienda();
  const ajena = a.gorra.variantes[0].id;
  assert.equal((await b.dueno.api("GET", "", undefined, a.negocio)).status, 403);
  assert.equal((await b.dueno.api("POST", "ventas", ticket(ajena), a.negocio)).status, 403);
  assert.equal((await b.dueno.api("POST", "ventas", ticket(ajena))).status, 409);
  assert.equal((await b.dueno.api("PUT", `productos/${a.gorra.id}`, { nombre: "X", tipo: "variantes", variantes: [{ precio: 1 }] })).status, 404);
  assert.equal((await b.dueno.api("POST", "productos", { nombre: "X", tipo: "receta", variantes: [{ precio: 1, receta: [{ insumo: a.carne, cantidad: 1 }] }] })).status, 400);
  assert.equal((await b.dueno.api("POST", "ajustes", { id: randomUUID(), tipo: "conteo", clase: "insumo", articulo: a.carne, cantidad: 0 })).status, 404);
  const v = ticket(ajena);
  await a.dueno.api("POST", "ventas", v);
  assert.equal((await b.dueno.api("POST", `ventas/${v.id}/devolver`, {})).status, 404);
  assert.equal((await fetch(`${base}/api/tienda`)).status, 401);
});
test("el cajero cobra, pero no ve costos ni hace cambios", async () => {
  const { dueno, negocio, gorra } = await tienda();
  const { codigo } = await dueno.api("POST", "invitaciones");
  const cajero = await cuenta("Cajero");
  assert.equal((await cajero.api("GET", "", undefined, negocio)).status, 403);
  assert.equal((await cajero.api("POST", "unirse", { codigo })).negocio, negocio);
  assert.equal((await (await cuenta("Otro")).api("POST", "unirse", { codigo })).status, 410);
  const id = gorra.variantes[0].id;
  assert.equal((await cajero.api("POST", "ventas", ticket(id))).status, 200);
  await dueno.api("POST", "ventas", ticket(id));
  const e = await cajero.api("GET");
  assert.equal(e.ventas.length, 1, "solo ve sus ventas");
  assert.doesNotMatch(JSON.stringify(e), /costo/);
  for (const [m, r, b] of [
    ["POST", "ventas", ticket(id, 1, { descuento: 10 })], ["POST", `ventas/${e.ventas[0].id}/devolver`, {}], ["POST", "invitaciones"], ["GET", "ajustes-cuenta"],
    ["POST", "ajustes", { id: randomUUID(), tipo: "compra", clase: "variante", articulo: id, cantidad: 5 }],
    ["PUT", `productos/${gorra.id}`, { nombre: "Gorra", tipo: "variantes", variantes: [{ precio: 1 }] }], ["DELETE", `productos/${gorra.id}`],
  ]) assert.equal((await cajero.api(m, r, b)).status, 403, `${m} ${r}`);
  await dueno.api("DELETE", `equipo/${cajero.user.id}`);
  assert.equal((await cajero.api("POST", "ventas", ticket(id), negocio)).status, 403);
  assert.equal((await dueno.api("DELETE", `equipo/${dueno.user.id}`)).status, 404);
});
test("editar variantes conserva existencias y no admite códigos repetidos", async () => {
  const { dueno, gorra, estado } = await tienda();
  const [negra] = gorra.variantes;
  const r = await dueno.api("PUT", `productos/${gorra.id}`, { nombre: "Gorra lisa", tipo: "variantes", variantes: [
    { id: negra.id, talla: "M", color: "Negro", codigo: "750100", precio: 399, costo: 140, existencia: 900 }, { talla: "G", color: "Negro", precio: 399, existencia: 4 },
  ] });
  assert.equal(r.status, 200);
  const p = (await estado()).catalogo.productos.find((x) => x.id === gorra.id);
  assert.deepEqual(p.variantes.map((v) => [v.talla, v.precio, v.existencia]), [["M", 39900, 5000], ["G", 39900, 4000]]);
  assert.equal((await dueno.api("POST", "productos", { nombre: "Otra", tipo: "simple", variantes: [{ precio: 1, codigo: "750100" }] })).status, 409);
});
test("copia el negocio de la versión anterior una sola vez", async (prueba) => {
  conAnterior(prueba);
  const dueno = await cuenta("Dueño");
  const id = randomUUID();
  const guardar = (key, value) => fetch(`${base}/api/workspace`, { method: "PUT", headers: { cookie: dueno.cookie, "x-crew-account": dueno.user.id }, body: JSON.stringify({ key, value: JSON.stringify(value), version: 0 }) });
  await guardar("crewflow.business.v1", { id, nombre: "La Esquina", tipo: "Abarrotes", etapa: "Operando", moneda: "MXN", productos: [{ id: "cafe", nombre: "Café", precio: 60, costo_ingredientes: 40, empaque: 4, existencias: 7 }] });
  await guardar(`crewflow.sales.v1.${id}`, { ventas: [{ id: "v1", fecha: new Date().toISOString(), items: [{ id: "cafe", nombre: "Café", precio: 60, cantidad: 2 }], total: 120, descuento: 0, metodo: "tarjeta" }], pedidos: [] });
  assert.deepEqual((await dueno.api("GET")).anterior, { nombre: "La Esquina", productos: 1, ventas: 1 });
  assert.equal((await dueno.api("POST", "copiar")).status, 200);
  assert.equal((await dueno.api("POST", "copiar")).status, 409);
  const e = await dueno.api("GET");
  assert.deepEqual([e.actual.nombre, e.ventas[0].total, e.catalogo.productos[0].variantes[0].existencia, e.catalogo.productos[0].variantes[0].costo], ["La Esquina", 12000, 7000, 4400]);
});
test("el consumo de IA se cobra a la cuenta y el tope detiene nuevas llamadas", async (prueba) => {
  conAnterior(prueba);
  const u = await cuenta("IA");
  assert.equal(costoDe("claude-haiku-5-5", { entrada: 1e5, salida: 1000 }), 10500);
  assert.equal(costoDe("claude-haiku-5-5", { entrada: 200000 }), 100000);
  assert.equal(costoDe("claude-sonnet-5-5", { entrada: 1e6, web: 1 }), 2010000);
  assert.ok(costoDe("modelo-nuevo", { entrada: 1e6 }) > 4e6);
  assert.equal(medidor(), undefined);
  await conUso(u.user.id, "mision", () => medidor().registrar("claude-sonnet-5-5", { entrada: 6000 }));
  await assert.rejects(revisarTope(u.user.id), /límite de este mes/);
  const mision = await fetch(`${base}/api/mission`, { method: "POST", headers: { cookie: u.cookie }, body: "{}" });
  assert.equal(mision.status, 402);
  await revisarTope((await cuenta("Otra")).user.id);
});
test("sin cuenta nunca se usa IA real", async (prueba) => {
  conAnterior(prueba);
  assert.equal((await (await fetch(`${base}/api/catalog`)).json()).modo, "demo");
  const r = await fetch(`${base}/api/mission`, { method: "POST", body: JSON.stringify({ need: "Vender más", profile: { nombre: "A", tipo: "Ropa", etapa: "Operando" } }) });
  assert.match(await r.text(), /"modo":"demo"/);
  assert.equal(Number((await q("SELECT COUNT(*) AS n FROM ia_uso WHERE tarea='mision' AND modelo<>'claude-sonnet-5-5'")).rows[0].n), 0);
});
test("el tope general pausa la IA de todos", async () => {
  await registrarUso("alguien", "mision", "claude-opus-5-5", { entrada: 1e7 });
  await assert.rejects(revisarTope((await cuenta("Nueva")).user.id), /en pausa/);
});
/* ---------- Importaciones ---------- */
const DIA_ISO = (d, h = 12) => new Date(Date.now() - d * 86400000 + h).toISOString();
const deArchivo = (lineas, extra = {}) => ({ id: randomUUID(), archivo: "ventas.csv", descontar: true, nuevos: [], ventas: lineas.map((l, n) => ({ clave: `s|${n}`, fecha: DIA_ISO(2, n), metodo: "efectivo", lineas: [{ nombre: "x", cantidad: 1000, importe: 10000, ...l }] })), ...extra });

test("importar ventas: descuenta, no duplica y se deshace por completo", async () => {
  const { dueno, carne, gorra, taco, estado } = await tienda();
  const negra = gorra.variantes[0].id;
  const cuerpo = deArchivo([{ variante: negra, cantidad: 2000 }, { variante: taco.variantes[0].id, cantidad: 5000 }, {}, { nuevo: 0 }], { nuevos: [{ nombre: "Pulsera", codigo: "750100", precio: 9000 }] });
  assert.equal((await dueno.api("POST", "importar/ventas", cuerpo)).status, 200);
  assert.equal((await dueno.api("POST", "importar/ventas", cuerpo)).repetida, true);
  let e = await estado();
  assert.equal(e.ventas.length, 4);
  assert.equal(stock(e.catalogo, negra), 3000);
  assert.equal(stock(e.catalogo, carne), 600);
  const pulsera = e.catalogo.productos.find((p) => p.nombre === "Pulsera").variantes[0];
  assert.deepEqual([pulsera.existencia, pulsera.codigo], [0, ""], "no hereda un código que ya usa otro producto");
  assert.equal((await dueno.api("POST", "importar/ventas", { ...cuerpo, id: randomUUID() })).status, 409, "otro archivo con las mismas ventas");
  const rev = await dueno.api("POST", "importar/revisar", { claves: ["s|0", "s|99"], desde: DIA_ISO(3), hasta: DIA_ISO(0) });
  assert.deepEqual([rev.repetidas, rev.enCaja], [["s|0"], 0]);
  // Lo que pasa después se respeta: una venta en caja y la devolución de una importada.
  await dueno.api("POST", "ventas", ticket(negra));
  const importada = e.ventas.find((v) => v.lineas[0].variante === taco.variantes[0].id);
  assert.equal((await dueno.api("POST", `ventas/${importada.id}/devolver`, {})).status, 200);
  assert.equal((await dueno.api("POST", `importar/${cuerpo.id}/deshacer`)).status, 200);
  assert.equal((await dueno.api("POST", `importar/${cuerpo.id}/deshacer`)).status, 409);
  e = await estado();
  assert.equal(e.ventas.length, 1);
  assert.equal(stock(e.catalogo, negra), 4000);
  assert.equal(stock(e.catalogo, carne), 1000);
  assert.ok(!e.catalogo.productos.some((p) => p.nombre === "Pulsera"));
  assert.ok(e.importaciones[0].deshecha);
  assert.equal((await dueno.api("POST", "importar/ventas", { ...cuerpo, id: randomUUID() })).status, 200, "deshecha, se puede volver a subir");
});
test("el historial cuenta en ventas y en el ritmo de compra, sin mover existencias", async () => {
  const { dueno, gorra, estado } = await tienda();
  const id = gorra.variantes[0].id;
  const cuerpo = deArchivo([{ variante: id, cantidad: 3000 }], { descontar: false });
  cuerpo.ventas[0].fecha = DIA_ISO(20);
  await dueno.api("POST", "importar/ventas", cuerpo);
  let e = await estado();
  assert.equal(stock(e.catalogo, id), 5000);
  assert.equal(e.ventas[0].total, 10000);
  assert.ok(e.avisos.dias >= 19);
  assert.ok(!(await dueno.api("GET", "movimientos")).movimientos.some((m) => m.tipo === "venta" || m.tipo === "historial"));
  assert.equal((await dueno.api("POST", `ventas/${e.ventas[0].id}/devolver`, {})).status, 200);
  assert.equal(stock((await estado()).catalogo, id), 5000, "devolver historial tampoco mueve existencias");
  const r = await fetch(`${base}/api/tienda/ventas?desde=${DIA_ISO(30)}&hasta=${DIA_ISO(10)}`, { headers: { cookie: dueno.cookie } });
  assert.equal((await r.json()).ventas.length, 1);
});
test("importar productos: crea, actualiza, agrega tallas y deshace respetando cambios posteriores", async () => {
  const { dueno, gorra, estado } = await tienda();
  const fila = (x) => ({ n: 1, nombre: "Gorra", categoria: "", talla: "", color: "", codigo: "", precio: null, costo: null, existencia: null, minimo: null, ...x });
  const cuerpo = { id: randomUUID(), archivo: "p.xlsx", filas: [
    fila({ talla: "M", color: "Negro", precio: 39900, existencia: 9000 }), fila({ talla: "M", color: "Azul", precio: 38000 }), fila({ talla: "G", color: "Rojo", precio: 35000, existencia: 2000 }),
    fila({ nombre: "Calceta", precio: 5000, existencia: 8000, codigo: "9" }),
  ] };
  assert.equal((await dueno.api("POST", "importar/productos", cuerpo)).status, 200);
  let e = await estado();
  const g = () => e.catalogo.productos.find((p) => p.id === gorra.id).variantes;
  assert.deepEqual(g().map((v) => [v.color, v.precio, v.existencia]), [["Negro", 39900, 9000], ["Azul", 38000, 5000], ["Rojo", 35000, 2000]]);
  await dueno.api("POST", "ventas", ticket(g()[0].id));
  await dueno.api("PUT", `productos/${gorra.id}`, { nombre: "Gorra", tipo: "variantes", variantes: g().map((v) => ({ id: v.id, talla: v.talla, color: v.color, codigo: v.codigo, costo: v.costo / 100, precio: v.color === "Azul" ? 500 : v.precio / 100 })) });
  assert.equal((await dueno.api("POST", `importar/${cuerpo.id}/deshacer`)).status, 200);
  e = await estado();
  assert.deepEqual(g().map((v) => [v.color, v.precio, v.existencia]), [["Negro", 35000, 4000], ["Azul", 50000, 5000]]);
  assert.ok(!e.catalogo.productos.some((p) => p.nombre === "Calceta"));
});
test("nadie importa ni deshace en un negocio ajeno, ni el cajero en el suyo", async () => {
  const a = await tienda();
  const b = await tienda();
  const id = a.gorra.variantes[0].id;
  const cuerpo = deArchivo([{ variante: id }]);
  assert.equal((await b.dueno.api("POST", "importar/ventas", cuerpo)).status, 409);
  assert.equal((await b.dueno.api("POST", "importar/ventas", cuerpo, a.negocio)).status, 403);
  await a.dueno.api("POST", "importar/ventas", cuerpo);
  assert.equal((await b.dueno.api("POST", `importar/${cuerpo.id}/deshacer`)).status, 404);
  const { codigo } = await a.dueno.api("POST", "invitaciones");
  const cajero = await cuenta("Cajero");
  await cajero.api("POST", "unirse", { codigo });
  for (const r of ["importar/ventas", "importar/productos", "importar/revisar", `importar/${cuerpo.id}/deshacer`]) assert.equal((await cajero.api("POST", r, cuerpo)).status, 403);
  assert.equal((await cajero.api("GET", "ventas")).status, 403);
});
test("5,000 ventas entran y salen en una sola operación", async () => {
  const { dueno, gorra, estado } = await tienda();
  const id = gorra.variantes[1].id;
  const cuerpo = deArchivo(Array.from({ length: 5000 }, () => ({ variante: id })));
  assert.equal((await dueno.api("POST", "importar/ventas", cuerpo)).status, 200);
  let e = await estado();
  assert.equal(stock(e.catalogo, id), 5000 - 5000000);
  assert.deepEqual([e.ventas.length, e.recortadas], [3000, true]);
  await dueno.api("POST", `importar/${cuerpo.id}/deshacer`);
  assert.equal(stock((await estado()).catalogo, id), 5000);
});

/* ---------- Etapas 3 a 6 ---------- */
async function cajero(t) {
  const { codigo } = await t.dueno.api("POST", "invitaciones");
  const c = await cuenta("Beto");
  await c.api("POST", "unirse", { codigo });
  return c;
}
test("corte: el cajero cuenta a ciegas y la diferencia sale de sus ventas, entradas y salidas", async () => {
  const t = await tienda();
  const beto = await cajero(t);
  const id = randomUUID();
  assert.equal((await beto.api("POST", "turnos", { id, fondo: 500 })).status, 200);
  assert.equal((await beto.api("POST", "turnos", { id, fondo: 500 })).status, 200, "reintentar no falla");
  assert.equal((await beto.api("POST", "turnos", { id: randomUUID(), fondo: 1 })).status, 409);
  const v = ticket(t.gorra.variantes[0].id);
  await beto.api("POST", "ventas", v);
  await beto.api("POST", "ventas", ticket(t.gorra.variantes[0].id, 1, { metodo: "tarjeta" }));
  await t.dueno.api("POST", "ventas", ticket(t.gorra.variantes[1].id)); // sin caja propia: cae en la única abierta
  const e = { id: randomUUID(), tipo: "salida", monto: 100, motivo: "Garrafón" };
  await beto.api("POST", `turnos/${id}/efectivo`, e);
  await beto.api("POST", `turnos/${id}/efectivo`, e);
  await t.dueno.api("POST", `ventas/${v.id}/devolver`, {});
  const visto = (await beto.api("GET")).turnos[0];
  assert.equal(visto.resumen, undefined);
  assert.equal((await t.estado()).turnos[0].resumen.esperado, 50000 + 35000 - 10000);
  const otro = await cajero(t);
  assert.equal((await otro.api("POST", `turnos/${id}/cerrar`, { contado: 1 })).status, 404);
  const { turno } = await beto.api("POST", `turnos/${id}/cerrar`, { contado: 740 });
  assert.deepEqual([turno.esperado, turno.contado, turno.resumen.tarjeta], [75000, 74000, 35000]);
  assert.equal((await beto.api("POST", `turnos/${id}/efectivo`, { ...e, id: randomUUID() })).status, 409);
  assert.equal((await beto.api("GET", "turnos")).status, 403);
  assert.equal((await t.dueno.api("GET", "turnos")).turnos.length, 1);
});
test("sin internet: conserva hora y precio, entra en su turno, no se duplica y avisa al dueño", async () => {
  const t = await tienda();
  const v = t.gorra.variantes[0].id;
  const id = randomUUID();
  await t.dueno.api("POST", "turnos", { id, fondo: 0 });
  await q("UPDATE turnos SET abierta=? WHERE id=?", new Date(Date.now() - 60000).toISOString(), id);
  const hora = new Date(Date.now() - 30000).toISOString();
  await t.dueno.api("POST", `turnos/${id}/cerrar`, { contado: 0 });
  await t.dueno.api("POST", "precios", { cambios: [{ variante: v, precio: 399 }] });
  await t.dueno.api("DELETE", `productos/${t.taco.id}`);
  // El reloj del dispositivo va una hora adelantado.
  const adelanto = (iso) => new Date(Date.parse(iso) + 3600000).toISOString();
  const venta = { ...ticket(v), items: [{ variante: v, cantidad: 1, precio: 350 }, { variante: t.taco.variantes[0].id, cantidad: 2, precio: 25 }], sinConexion: true, fecha: adelanto(hora), enviada: adelanto(new Date().toISOString()) };
  const r = await t.dueno.api("POST", "ventas", venta);
  assert.equal(r.status, 200, r.message);
  assert.equal(r.venta.total, 40000);
  assert.ok(Math.abs(Date.parse(r.venta.fecha) - Date.parse(hora)) < 2000);
  assert.equal((await t.dueno.api("POST", "ventas", venta)).repetida, true);
  const e = await t.estado();
  assert.match(e.porRevisar[0].motivo, /Gorra \(M, Negro\) se cobró a \$350\.00 y el catálogo dice \$399\.00/);
  await t.dueno.api("POST", `ventas/${venta.id}/revisada`);
  assert.equal((await t.estado()).porRevisar.length, 0);
  const [corte] = (await t.dueno.api("GET", "turnos")).turnos;
  assert.deepEqual([corte.esperado, corte.resumen.esperado], [0, 40000], "el corte muestra lo que llegó después");
  // En línea, un precio enviado por el navegador no cuenta.
  const normal = await t.dueno.api("POST", "ventas", { ...ticket(v), items: [{ variante: v, cantidad: 1, precio: 1 }] });
  assert.equal(normal.venta.total, 39900);
});
test("un día completo sin conexión se sincroniza sin pérdidas ni duplicados", async () => {
  const t = await tienda();
  const v = t.gorra.variantes[0].id;
  const cola = Array.from({ length: 120 }, (_, i) => ({ id: randomUUID(), items: [{ variante: v, cantidad: 1, precio: 350 }], metodo: "efectivo", sinConexion: true, fecha: new Date(Date.now() - (120 - i) * 300000).toISOString(), enviada: new Date().toISOString() }));
  // Cada venta se envía dos veces, en desorden.
  for (const lista of [cola, cola.toReversed()]) await Promise.all(lista.map((x) => t.dueno.api("POST", "ventas", x)));
  const e = await t.estado();
  assert.equal(e.ventas.length, 120);
  assert.equal(e.ventas.reduce((a, x) => a + x.total, 0), 120 * 35000);
  assert.equal(stock(e.catalogo, v), 5000 - 120000);
});
test("aprobar una compra la pone en camino y al llegar entra una sola vez", async () => {
  const t = await tienda();
  const v = t.gorra.variantes[0].id;
  await t.dueno.api("POST", "ventas", ticket(v, 4));
  assert.equal((await t.estado()).avisos.compras.some((c) => c.id === v), true);
  const id = randomUUID();
  assert.equal((await t.dueno.api("POST", "pedidos", { id, lineas: [{ clase: "variante", articulo: v, cantidad: 10 }] })).status, 200);
  let e = await t.estado();
  assert.deepEqual([e.pedidos.length, e.avisos.compras.some((c) => c.id === v)], [1, false]);
  const r = await Promise.all([1, 2].map(() => t.dueno.api("POST", `pedidos/${id}/recibir`, { lineas: [{ articulo: v, cantidad: 8 }] })));
  assert.ok(r.some((x) => x.status === 200));
  e = await t.estado();
  assert.deepEqual([stock(e.catalogo, v), e.pedidos.length], [1000 + 8000, 0]);
  await t.dueno.api("POST", "decisiones", { clave: "precio:x", decision: "descartada" });
  await t.dueno.api("POST", "decisiones", { clave: "precio:x", decision: "aprobada" });
  assert.deepEqual((await t.estado()).decisiones.map((d) => d.decision), ["aprobada"]);
});
test("un cajero no llega a cortes ajenos, precios, pedidos, IA ni cobro", async () => {
  const t = await tienda();
  const beto = await cajero(t);
  for (const [m, r] of [["POST", "precios"], ["POST", "pedidos"], ["POST", "preguntar"], ["POST", "leer"], ["POST", "cobro"], ["PUT", "publico"], ["POST", "decisiones"], ["GET", "turnos"]]) assert.equal((await beto.api(m, r, m === "GET" ? undefined : {})).status, 403, r);
  const e = await beto.api("GET");
  assert.deepEqual([e.pedidos, e.porRevisar, e.publico, e.avisos], [[], [], null, null]);
});
test("el catálogo público solo muestra nombre, precio y si hay", async () => {
  const t = await tienda();
  const p = await t.dueno.api("PUT", "publico", { telefono: "+52 55 1234 5678", activo: true });
  const r = await (await fetch(`${base}/api/publico/${p.codigo}`)).json();
  assert.equal(r.telefono, "525512345678");
  const gorra = r.productos.find((x) => x.nombre === "Gorra");
  assert.deepEqual(Object.keys(gorra.variantes[0]).sort(), ["color", "hay", "id", "precio", "talla"]);
  assert.doesNotMatch(JSON.stringify(r), /costo|existencia|minimo/);
  const otra = await t.dueno.api("PUT", "publico", { telefono: "5512345678", activo: false });
  assert.equal(otra.codigo, p.codigo, "el enlace no cambia");
  assert.equal((await fetch(`${base}/api/publico/${p.codigo}`)).status, 404);
  assert.equal((await t.dueno.api("PUT", "publico", { telefono: "123", activo: true })).status, 400);
});

/* Proveedores simulados: solo se interceptan sus dominios. */
const real = globalThis.fetch;
const simulado = {};
globalThis.fetch = (url, o) => {
  const host = new URL(url?.url ?? url).host;
  return simulado[host] ? simulado[host](String(url?.url ?? url), o) : real(url, o);
};
const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { "content-type": "application/json" } });
test("preguntar hace una sola llamada corta a Haiku, la cobra a la cuenta y respeta el tope", async () => {
  await q("DELETE FROM ia_uso WHERE mes<>''"); // Otras pruebas agotan el tope común.
  const t = await tienda();
  await t.dueno.api("POST", "ventas", ticket(t.gorra.variantes[0].id));
  const pedidos = [];
  simulado["api.anthropic.com"] = async (_, o) => {
    pedidos.push(JSON.parse(o.body));
    return json({ id: "m", type: "message", role: "assistant", model: "claude-haiku-5-5", stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ agente: "sofia", respuesta: "Hoy vendiste $350.", filas: [] }) }], usage: { input_tokens: 900, output_tokens: 60 } });
  };
  const r = await t.dueno.api("POST", "preguntar", { pregunta: "¿Cómo puedo vender más gorras?", zona: "America/Mexico_City" });
  assert.equal(r.texto, "Hoy vendiste $350.", r.message);
  assert.equal(pedidos.length, 1);
  assert.match(pedidos[0].model, /haiku/);
  assert.ok(JSON.stringify(pedidos[0]).length < 9000);
  assert.doesNotMatch(JSON.stringify(pedidos[0]), /example\.test|Dueña/, "no viajan datos de personas");
  assert.equal((await q("SELECT tarea FROM ia_uso WHERE cuenta=?", t.dueno.user.id)).rows[0].tarea, "pregunta");
  await registrarUso(t.dueno.user.id, "x", "claude-opus-5-5", { salida: 1e6 });
  assert.equal((await t.dueno.api("POST", "preguntar", { pregunta: "¿Cómo vendo más?" })).status, 402);
  assert.equal(pedidos.length, 1);
  delete simulado["api.anthropic.com"];
});
test("cobro: prueba vencida pausa sin borrar, pagar reactiva, el aviso exige firma y cancelar conserva lo pagado", async () => {
  Object.assign(process.env, { MERCADOPAGO_TOKEN: "t", MERCADOPAGO_SECRETO: "s", CREWFLOW_URL: "https://crew.example" });
  const t = await tienda();
  await t.dueno.api("PUT", "publico", { telefono: "5512345678", activo: true });
  const remotas = new Map();
  simulado["api.mercadopago.com"] = async (url, o) => {
    const id = url.split("/")[4];
    if (o.method === "POST") {
      const s = { ...JSON.parse(o.body), id: `PRE${remotas.size}`, init_point: "https://www.mercadopago.com.mx/subscriptions/checkout?preapproval_id=x" };
      remotas.set(s.id, s);
      return json(s);
    }
    if (o.method === "PUT") Object.assign(remotas.get(id), JSON.parse(o.body));
    return json(remotas.get(id));
  };
  assert.equal((await t.estado()).acceso.estado, "prueba");
  await q("UPDATE negocios SET prueba_hasta=? WHERE id=?", new Date(Date.now() - 10 * 86400000).toISOString(), t.negocio);
  const v = ticket(t.gorra.variantes[0].id);
  assert.equal((await t.dueno.api("POST", "ventas", v)).status, 402);
  assert.equal((await t.dueno.api("POST", "productos", { nombre: "X", tipo: "simple", variantes: [{ precio: 1 }] })).status, 402);
  const e = await t.estado();
  assert.deepEqual([e.acceso.activo, e.catalogo.productos.length], [false, 2], "consultar sigue disponible");
  // Una venta hecha sin internet antes de vencer sí entra.
  await q("UPDATE negocios SET prueba_hasta=? WHERE id=?", new Date(Date.now() - 3 * 86400000 - 60000).toISOString(), t.negocio);
  assert.equal((await t.dueno.api("POST", "ventas", { ...v, sinConexion: true, fecha: new Date(Date.now() - 120000).toISOString(), enviada: new Date().toISOString() })).status, 200);

  const { pagar } = await t.dueno.api("POST", "cobro", { plan: "plus", correo: "ana@example.test" });
  assert.match(pagar, /^https:\/\/www\.mercadopago\.com/);
  assert.deepEqual([remotas.get("PRE0").status, remotas.get("PRE0").auto_recurring.transaction_amount], ["pending", 599]);
  Object.assign(remotas.get("PRE0"), { status: "authorized", next_payment_date: new Date(Date.now() + 30 * 86400000).toISOString() });
  const { createHmac } = await import("node:crypto");
  const avisar = (firma) => fetch(`${base}/api/cobro/mercadopago?data.id=PRE0&type=subscription_preapproval`, { method: "POST", headers: { "x-request-id": "r", "x-signature": `ts=1,v1=${firma}` }, body: "{}" }).then((r) => r.status);
  assert.equal(await avisar("0".repeat(64)), 401);
  assert.equal((await t.estado()).acceso.activo, false);
  assert.equal(await avisar(createHmac("sha256", "s").update("id:pre0;request-id:r;ts:1;").digest("hex")), 200);
  const pagado = (await t.estado()).acceso;
  assert.deepEqual([pagado.estado, pagado.plan], ["pagado", "plus"]);
  assert.equal((await t.dueno.api("POST", "cobro", { plan: "basico", correo: "ana@example.test" })).cambiado, true);
  assert.equal(remotas.get("PRE0").auto_recurring.transaction_amount, 299);
  assert.equal((await t.estado()).acceso.plan, "basico");
  assert.equal((await t.dueno.api("POST", "leer", { texto: "x", hoy: "2026-12-18" })).status, 403);
  await t.dueno.api("POST", "cobro/cancelar");
  assert.equal(remotas.get("PRE0").status, "canceled");
  assert.deepEqual([(await t.estado()).acceso.estado, (await t.estado()).acceso.activo], ["cancelado", true]);
  for (const k of ["MERCADOPAGO_TOKEN", "MERCADOPAGO_SECRETO", "CREWFLOW_URL"]) delete process.env[k];
  delete simulado["api.mercadopago.com"];
});
test("un pedido recibido y cancelado a la vez se cierra una sola vez", async () => {
  const t = await tienda();
  const v = t.gorra.variantes[0].id;
  for (let i = 0; i < 5; i++) {
    const antes = stock((await t.estado()).catalogo, v);
    const id = randomUUID();
    await t.dueno.api("POST", "pedidos", { id, lineas: [{ clase: "variante", articulo: v, cantidad: 10 }] });
    const [llego, cancelo] = await Promise.all([t.dueno.api("POST", `pedidos/${id}/recibir`, { lineas: [{ articulo: v, cantidad: 10 }] }), t.dueno.api("POST", `pedidos/${id}/cancelar`)]);
    assert.deepEqual([llego.status, cancelo.status].sort(), [200, 409]);
    assert.equal(stock((await t.estado()).catalogo, v), antes + (llego.status === 200 ? 10000 : 0));
  }
  assert.deepEqual((await t.estado()).decisiones, []);
});
