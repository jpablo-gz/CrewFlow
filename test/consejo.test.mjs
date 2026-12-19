import test from "node:test";
import assert from "node:assert/strict";
import { resumirTurno, turnoDe } from "../src/caja.mjs";
import { cifrasSinRespaldo, hechos, periodo, propuestas, responder, resumenAyer } from "../src/consejo.mjs";
import { armarPedido, calcularVenta, recibirPedido, sugerirCompras } from "../src/comercio.mjs";
import { acceso } from "../src/planes.mjs";
import { preguntar, leerVentas } from "../src/equipo.mjs";

const zona = "America/Mexico_City";
const ahora = Date.parse("2026-12-18T20:00:00Z"); // viernes 14:00 en México
const op = { zona, ahora };
const DIA = 86400000;
const variante = (id, precio, costo, existencia, extra = {}) => ({ id, talla: "", color: "", codigo: "", precio, costo, existencia, minimo: 0, ...extra });
const catalogo = { insumos: [], productos: [
  { id: "g", nombre: "Gorra", categoria: "", tipo: "simple", variantes: [variante("g1", 35000, 14000, 40000)] },
  { id: "c", nombre: "Chamarra", categoria: "", tipo: "simple", variantes: [variante("c1", 90000, 70000, 6000)] },
  { id: "s", nombre: "Sudadera", categoria: "", tipo: "simple", variantes: [variante("s1", 60000, 20000, 50000)] },
] };
const venta = (id, n, hace, v = catalogo.productos.find((p) => p.id === id).variantes[0]) => ({ id: `${id}${hace}${n}`, fecha: new Date(ahora - hace * DIA).toISOString(), metodo: "efectivo", total: v.precio * n, costo: v.costo * n, devuelta: null, lineas: [{ variante: v.id, nombre: id, cantidad: n * 1000, precio: v.precio, costo: v.costo, importe: v.precio * n }] });
const estado = () => ({ actual: { nombre: "Norte" }, catalogo, ventas: [venta("g", 2, 0), venta("g", 1, 1), venta("c", 1, 2), venta("g", 5, 8), venta("s", 1, 20)], avisos: { compras: [], dias: 28 }, decisiones: [] });

test("el turno cuenta el efectivo, las devoluciones y los movimientos del cajón", () => {
  const t = { id: "t", cuenta: "ana", abierta: "2026-12-18T10", cerrada: null, fondo: 50000 };
  const r = resumirTurno(t, [t], {
    ventas: [{ cuenta: "ana", fecha: "2026-12-18T11", metodo: "efectivo", total: 35000 }, { cuenta: "ana", fecha: "2026-12-18T12", metodo: "tarjeta", total: 20000 }, { cuenta: "ana", fecha: "2026-12-18T09", metodo: "efectivo", total: 99900 }],
    devoluciones: [{ cuenta: "ana", fecha: "2026-12-18T13", metodo: "efectivo", total: 10000 }, { cuenta: "ana", fecha: "2026-12-18T13", metodo: "tarjeta", total: 20000 }],
    efectivo: [{ turno: "t", tipo: "salida", monto: 5000 }, { turno: "t", tipo: "entrada", monto: 1000 }, { turno: "x", tipo: "salida", monto: 7000 }],
  });
  assert.deepEqual([r.esperado, r.ventas, r.tarjeta], [50000 + 35000 - 10000 - 5000 + 1000, 2, 20000]);
});
test("un cobro va al turno de quien cobró; si no abrió, al único abierto; con dos no se adivina", () => {
  const a = { id: "a", cuenta: "ana", abierta: "10", cerrada: null };
  const b = { id: "b", cuenta: "beto", abierta: "11", cerrada: "15" };
  assert.equal(turnoDe([a, b], "beto", "12").id, "b");
  assert.equal(turnoDe([a, b], "carla", "12"), undefined);
  assert.equal(turnoDe([a, b], "carla", "16").id, "a");
  assert.equal(turnoDe([a, b], "carla", "09"), undefined);
});
test("el día se cuenta con la hora de la tienda, no con la del servidor", () => {
  const e = estado();
  // 23:30 del 17 en México ya es 18 en UTC.
  e.ventas = [{ ...venta("g", 1, 0), fecha: "2026-12-18T05:30:00.000Z" }];
  assert.equal(periodo(e, 0, 0, op).n, 0);
  assert.equal(periodo(e, 1, 1, op).n, 1);
  assert.equal(periodo(e, 0, 0, { zona: "UTC", ahora }).n, 1);
  // El navegador no indica zona: usa la del dispositivo.
  assert.equal(periodo({ ...e, ventas: [venta("g", 1, 0)] }, 0, 0, { ahora }).n, 1);
});
test("las preguntas frecuentes se contestan sin IA y con el total exacto", () => {
  const r = responder("¿Cuánto vendí hoy?", estado(), op);
  assert.match(r.texto, /\$700 en 1 venta/);
  assert.match(responder("¿Qué se vendió más esta semana?", estado(), op).texto, /^Gorra: 3/);
  assert.match(responder("cuánto gané este mes", estado(), op).texto, /sobre ventas de \$4,300/);
  for (const p of ["¿Cómo puedo vender más?", "¿Cuánto vendí de gorras el martes?", "¿Qué me conviene comprar para Navidad?", "Haz un texto para vender más sudaderas"]) assert.equal(responder(p, estado(), op), null, p);
});
test("propuestas: sube lo de margen bajo, rebaja lo lento sin perder y respeta lo ya decidido", () => {
  const p = propuestas(estado(), op);
  const precio = p.find((x) => x.agente === "valeria");
  assert.equal(precio.producto.id, "c");
  assert.ok(precio.nuevo > 90000 && precio.nuevo <= 100000);
  const promo = p.find((x) => x.agente === "sofia");
  assert.equal(promo.producto.id, "s");
  assert.ok(promo.nuevo < 60000 && promo.nuevo > 20000 * 1.1);
  const e = estado();
  e.decisiones = [{ clave: "precio:c", decision: "descartada", fecha: new Date(ahora - 5 * DIA).toISOString() }];
  assert.equal(propuestas(e, op).some((x) => x.id === "precio:c"), false);
  e.avisos.dias = 5;
  assert.equal(propuestas(e, op).some((x) => x.nuevo), false, "con pocos días de ventas no se tocan precios");
});
test("el resumen de ayer compara con el mismo día de la semana pasada", () => {
  assert.match(resumenAyer(estado(), op), /^Ayer vendiste \$350 en 1 venta, 80% menos .* Gorra/);
  assert.equal(resumenAyer({ ...estado(), ventas: [] }, op), null);
});
test("los datos para la IA son cortos aunque la tienda sea grande", () => {
  const e = estado();
  e.catalogo = { insumos: [], productos: Array.from({ length: 800 }, (_, i) => ({ id: `p${i}`, nombre: `Producto ${i}`, categoria: "", tipo: "simple", variantes: [variante(`v${i}`, 1000 + i, 500, 1000)] })) };
  const t = hechos(e, "¿Cómo va el producto 412?", op);
  assert.match(t, /Producto 412\|/);
  assert.ok(t.length < 6000, `${t.length}`);
});
test("una cifra que no está en los datos se detecta", () => {
  assert.deepEqual(cifrasSinRespaldo("Vendiste $1,234.50 (12%) en 7 días con 3 productos", "total 1234.5 y 12%"), []);
  assert.deepEqual(cifrasSinRespaldo("Vendiste $1,235 y creciste 15%, unas 480 piezas", "total $1,200"), ["$1,235", "15%", "480"]);
});
test("si la IA inventa una cifra se le pide corregir, y si insiste no se muestra", async () => {
  const usuarios = [];
  const entrada = { pregunta: "¿Cómo voy?", zona, previas: [] };
  const buena = { agente: "valeria", respuesta: "Hoy llevas $700.", filas: [] };
  const mala = { ...buena, respuesta: "Llegarás a $9,999." };
  const llm = (cola) => async ({ user, model }) => { usuarios.push(user); assert.match(model, /haiku/); return cola.shift(); };
  assert.equal((await preguntar(estado(), entrada, { llm: llm([mala, buena]), ahora })).texto, "Hoy llevas $700.");
  assert.match(usuarios[1], /no están en DATOS: \$9,999/);
  const r = await preguntar(estado(), entrada, { llm: llm([mala, mala]), ahora });
  assert.doesNotMatch(r.texto, /9,999/);
});
test("una nota dictada se vuelve tabla y toma del catálogo el precio que falta", async () => {
  const fila = { fecha: null, producto: "gorra", talla: "", color: "", cantidad: 2, precio: null, total: null, pago: "efectivo" };
  const r = await leerVentas(catalogo, { texto: "dos gorras", hoy: "2026-12-18" }, { llm: async () => ({ filas: [fila, { ...fila, producto: "Pin", precio: 30 }] }) });
  assert.deepEqual(r.filas[1], ["2026-12-18", "Gorra", "", "", 2, 350, null, "efectivo"]);
  assert.equal(r.filas[2][5], 30);
  await assert.rejects(leerVentas(catalogo, { texto: "hola", hoy: "2026-12-18" }, { llm: async () => ({ filas: [] }) }), /No encontramos ventas/);
});
test("una venta sin internet conserva el precio cobrado y avisa del cambio; una normal lo ignora", () => {
  const e = { id: crypto.randomUUID(), items: [{ variante: "g1", cantidad: 2, precio: 300 }], descuento: 0, metodo: "efectivo", recibido: null };
  const r = calcularVenta(catalogo, e, { cobrado: true });
  assert.equal(r.venta.total, 60000);
  assert.deepEqual(r.cambiaron, [{ nombre: "Gorra", cobrado: 30000, catalogo: 35000 }]);
  assert.equal(calcularVenta(catalogo, e).venta.total, 70000);
});
test("lo pedido deja de sugerirse y al llegar entra solo lo recibido", () => {
  const bajo = { insumos: [], productos: [{ ...catalogo.productos[0], variantes: [variante("g1", 35000, 14000, 1000, { minimo: 5000 })] }] };
  assert.equal(sugerirCompras(bajo, [], 0).length, 1);
  assert.equal(sugerirCompras(bajo, [], 0, new Set(["g1"])).length, 0);
  const { lineas, total } = armarPedido(bajo, { lineas: [{ clase: "variante", articulo: "g1", cantidad: 10 }] });
  assert.deepEqual([total, lineas[0].nombre], [140000, "Gorra"]);
  assert.equal(recibirPedido(lineas, { lineas: [{ articulo: "g1", cantidad: 7 }] })[0].cantidad, 7000);
  assert.equal(recibirPedido(lineas, { lineas: [{ articulo: "g1", cantidad: 0 }] }).length, 0);
});
test("acceso: prueba, gracia, vencido, pagado, cancelado y sin cobro configurado", () => {
  const n = (dias) => ({ prueba_hasta: new Date(ahora + dias * DIA).toISOString() });
  const ver = (neg, s, o = {}) => { const a = acceso(neg, s, { cobro: true, ahora, ...o }); return [a.estado, a.activo]; };
  const s = (estado, dias) => ({ estado, plan: "basico", hasta: new Date(ahora + dias * DIA).toISOString() });
  assert.deepEqual(ver(n(2)), ["prueba", true]);
  assert.deepEqual(ver(n(-1)), ["gracia", true]);
  assert.deepEqual(ver(n(-4)), ["vencido", false]);
  assert.deepEqual(ver(n(-4), null, { cobro: false }), ["prueba", true]);
  assert.deepEqual(ver(n(-40), s("authorized", -2)), ["pagado", true]);
  assert.deepEqual(ver(n(-40), s("authorized", -9)), ["vencido", false]);
  assert.deepEqual(ver(n(-40), s("canceled", 3)), ["cancelado", true]);
  assert.deepEqual(ver(n(-40), s("canceled", -1)), ["vencido", false]);
  assert.deepEqual(ver(n(-40), null, { cortesia: true }), ["cortesia", true]);
  // Lo cobrado sin internet durante un plan ya pagado entra aunque llegue después de vencer.
  assert.equal(acceso(n(-40), s("canceled", -1), { cobro: true, ahora }).limite, new Date(ahora - DIA).toISOString());
});
