import { test } from "node:test";
import assert from "node:assert/strict";
import { BusinessSchema } from "../src/business.mjs";
import { byId } from "../src/catalog.mjs";
import {
  anularVenta, atrasado, avisos, billetes, cambio, cobrarVenta, corteDelDia, crearPedido, dinero, enlaceWhatsApp,
  faltantes, loadSales, loQueSabe, marcarPagado, moverPedido, salesKey, saveSales, sumar, totales, withSales,
} from "../web/src/lib/sales.js";
import { buildStoreDemo } from "../web/src/lib/storeDemos.js";

const vacias = () => ({ ventas: [], pedidos: [] });
const perfil = (extra = {}) =>
  BusinessSchema.parse({
    id: "n1", nombre: "Panadería", tipo: "Alimentos", etapa: "Inicio", moneda: "MXN",
    productos: [
      { id: "pan", nombre: "Pan", precio: 10, existencias: 5 },
      { id: "cafe", nombre: "Café", precio: 25.5 },
    ],
    ...extra,
  });
const pan = (cantidad = 1, precio = 10) => ({ id: "pan", nombre: "Pan", precio, cantidad });
const hay = (p) => p.productos[0].existencias;
// Sábado 12 de diciembre de 2026, hora local.
const ahora = new Date(2026, 11, 12, 13, 0);
const a = (mes, d, h = 12) => new Date(2026, mes - 1, d, h);
const vender = (ventas, p = perfil()) => ventas.reduce((s, [fecha, items, metodo = "efectivo"]) => cobrarVenta(s, p, { items, metodo }, fecha).sales, vacias());

test("dinero: suma exacta, descuento, cambio y monedas sin decimales", () => {
  assert.equal(sumar([0.1, 0.2], "MXN"), 0.3);
  assert.equal(totales([{ precio: 0.1, cantidad: 3 }], "MXN").total, 0.3);
  assert.equal(totales([{ precio: 1.005, cantidad: 1 }], "MXN").total, 1.01);
  assert.deepEqual(totales([pan(3)], "MXN", { descuento: 10, pct: true }), { subtotal: 30, descuento: 3, total: 27 });
  assert.equal(totales([pan(1)], "MXN", { descuento: 99 }).total, 0);
  assert.equal(totales([pan(1)], "MXN", { descuento: -5 }).total, 10);
  assert.equal(totales([pan(1)], "MXN", { envio: "35.50" }).total, 45.5);
  assert.equal(cambio(26.3, 50, "MXN"), 23.7);
  assert.equal(cambio(30, "20", "MXN"), -10);
  assert.equal(totales([pan(1, 333)], "JPY", { descuento: 10, pct: true }).descuento, 33);
  assert.ok(!dinero(1200, "JPY").includes("."));
  assert.equal(sumar([0.1, 0.2], "no-es-moneda"), 0.3);
  assert.deepEqual(billetes(87), [90, 100]);
});

test("cobrar baja existencias sin quedar negativas y anular devuelve lo descontado", () => {
  assert.equal(faltantes([pan(8)], perfil().productos).length, 1);
  const r = cobrarVenta(vacias(), perfil(), { items: [pan(8)], metodo: "tarjeta", recibido: 100 }, ahora);
  assert.equal(hay(r.profile), 0);
  assert.equal(r.venta.recibido, null);
  const n = anularVenta(r.sales, r.profile, r.venta.id, ahora);
  assert.equal(hay(n.profile), 5);
  assert.ok(n.sales.ventas[0].anulada);
  // Anular dos veces no devuelve dos veces.
  assert.equal(hay(anularVenta(n.sales, n.profile, r.venta.id, ahora).profile), 5);
  // Sin control de existencias el perfil no cambia.
  const p = perfil();
  assert.equal(cobrarVenta(vacias(), p, { items: [{ id: "cafe", nombre: "Café", precio: 25.5, cantidad: 1 }], metodo: "efectivo" }).profile, p);
  // Cambiar el precio después no altera el historial.
  p.productos[0].precio = 99;
  assert.equal(r.sales.ventas[0].total, 80);
});

test("venta libre: funciona sin productos", () => {
  const p = perfil({ productos: [] });
  const r = cobrarVenta(vacias(), p, { items: [{ id: "libre:Taco", nombre: "Taco", precio: 18, cantidad: 2 }], metodo: "efectivo" }, ahora);
  assert.equal(r.venta.total, 36);
  assert.equal(withSales(p, r.sales, ahora).ventas_recientes.mas_vendidos[0].producto, "Taco");
  assert.deepEqual(loQueSabe(p, r.sales, ahora).hechos, ["1 venta registrada"]);
});

const datosPedido = { cliente: "Ana López", telefono: "55 1234 5678", canal: "WhatsApp", entrega: "envio", direccion: "Calle Secreta 5", envio: 30, prometido: "2026-12-11", notas: "timbre roto", pagado: false };

test("pedido: aparta al crear, cuenta al entregar y devuelve al cancelar", () => {
  const c = crearPedido(vacias(), perfil(), { ...datosPedido, items: [pan(2)] }, a(12, 10));
  assert.equal(c.pedido.total, 50);
  assert.equal(c.pedido.folio, 1);
  assert.equal(hay(c.profile), 3);
  assert.ok(atrasado(c.pedido, ahora));
  assert.ok(!atrasado({ ...c.pedido, prometido: "2026-12-12" }, ahora));
  assert.equal(withSales(c.profile, c.sales, ahora).ventas_recientes.ultimos_7_dias.ventas, 0);

  const e = moverPedido(c.sales, c.profile, c.pedido.id, "entregado", ahora);
  assert.equal(withSales(e.profile, e.sales, ahora).ventas_recientes.hoy.total, 50);
  assert.equal(hay(e.profile), 3);
  assert.equal(moverPedido(e.sales, e.profile, c.pedido.id, "cancelado").sales, e.sales);
  assert.equal(moverPedido(e.sales, e.profile, c.pedido.id, "listo").sales.pedidos[0].entregado, null);

  const x = moverPedido(c.sales, c.profile, c.pedido.id, "cancelado", ahora);
  assert.equal(hay(x.profile), 5);
  assert.equal(hay(moverPedido(x.sales, x.profile, c.pedido.id, "cancelado").profile), 5);
  assert.equal(moverPedido(x.sales, x.profile, c.pedido.id, "nuevo").sales, x.sales);
  assert.equal(marcarPagado(c.sales, c.profile, c.pedido.id, true).sales.pedidos[0].pagado, true);
});

test("WhatsApp: agrega lada y solo si hay teléfono", () => {
  const { pedido } = crearPedido(vacias(), perfil(), { ...datosPedido, items: [pan(2)] }, ahora);
  assert.match(enlaceWhatsApp(pedido, perfil()), /^https:\/\/wa\.me\/525512345678\?text=Hola%20Ana/);
  assert.match(enlaceWhatsApp({ ...pedido, telefono: "+34 612 345 678" }, perfil()), /wa\.me\/34612345678\?/);
  assert.equal(enlaceWhatsApp({ ...pedido, telefono: "" }, perfil()), null);
});

test("corte por día local: no mezcla ayer ni cuenta anuladas", () => {
  let s = vender([[new Date(2026, 11, 11, 23, 59), [pan(9)]], [new Date(2026, 11, 12, 0, 1), [pan(1)]], [ahora, [pan(2)], "tarjeta"], [ahora, [pan(4)]]]);
  s = anularVenta(s, perfil(), s.ventas[3].id, ahora).sales;
  const c = corteDelDia(s, "MXN", ahora);
  assert.equal(c.total, 30);
  assert.equal(c.ventas, 2);
  assert.equal(c.ticket_promedio, 15);
  assert.equal(c.lista.length, 3);
  assert.deepEqual(c.metodos.map((m) => [m.nombre, m.total]), [["tarjeta", 20], ["efectivo", 10]]);
  assert.equal(c.top[0].unidades, 3);
});

test("withSales: solo semanas completas, sin duplicar, y pasa BusinessSchema", () => {
  // Lunes 23 nov (completa), lunes 30 nov (completa), lunes 7 dic (en curso).
  const s = vender([[a(11, 23), [pan(1)]], [a(11, 29, 23), [pan(2)]], [a(12, 2), [pan(3)]], [a(12, 8), [pan(4)]], [ahora, [pan(5)]]]);
  const p = perfil();
  const w = withSales(p, s, ahora);
  assert.deepEqual(w.historial_semanal, [{ semana: "2026-11-23", ventas: 30, unidades: 3 }, { semana: "2026-11-30", ventas: 30, unidades: 3 }]);
  assert.equal(w.productos[0].ventas_semana, 9);
  assert.equal(w.ventas_recientes.ultimos_7_dias.total, 90);
  assert.equal(w.ventas_recientes.hoy.ventas, 1);
  assert.deepEqual(w.ventas_recientes.por_agotarse, [{ producto: "Pan", existencias: 5 }]);
  assert.deepEqual(BusinessSchema.parse(w), w);
  // El perfil guardado no cambia.
  assert.deepEqual(p, perfil());

  // Gana la semana existente, aunque empiece en domingo o use otro formato.
  for (const semana of ["2026-11-30", "2026-11-29", "30/11/2026"]) {
    const h = withSales(perfil({ historial_semanal: [{ semana, ventas: 999, unidades: 1 }] }), s, ahora).historial_semanal;
    assert.deepEqual(h.map((x) => x.ventas), [30, 999], semana);
  }
  // Si el registro empezó a media semana, esa semana no cuenta.
  assert.deepEqual(withSales(p, vender([[a(12, 2), [pan(3)]], [ahora, [pan(1)]]]), ahora).historial_semanal, []);
});

test("withSales: con menos de 7 días no toca ventas_semana; sin registros no agrega nada", () => {
  const p = perfil();
  p.productos[0].ventas_semana = 90;
  assert.equal(withSales(p, vender([[a(12, 9), [pan(1)]]]), ahora).productos[0].ventas_semana, 90);
  assert.equal(withSales(p, vacias(), ahora).ventas_recientes, null);
  assert.equal(withSales(null, vacias(), ahora).nombre, "");
});

test("sin datos personales: ni en el perfil de la misión ni en las peticiones", () => {
  let r = crearPedido(vacias(), perfil(), { ...datosPedido, items: [pan(2)] }, a(12, 10));
  r = crearPedido(r.sales, r.profile, { ...datosPedido, items: [pan(1)] }, a(12, 10));
  r = moverPedido(r.sales, r.profile, r.pedido.id, "entregado", ahora);
  const salida = JSON.stringify([withSales(r.profile, r.sales, ahora), avisos(r.profile, r.sales, ahora)]);
  for (const dato of ["Ana", "1234", "Secreta", "timbre"]) assert.ok(!salida.includes(dato), dato);
});

test("los especialistas reciben ventas_recientes solo si existen", () => {
  const con = withSales(perfil(), vender([[ahora, [pan(1)]]]), ahora);
  for (const id of ["metricas_negocio", "prediccion_demanda", "ventas_conversion", "planificador_operaciones", "analista_financiero"]) {
    assert.equal(byId[id].contexto(con, { presupuesto: null }).ventas_recientes.hoy.total, 10, id);
    assert.ok(!("ventas_recientes" in byId[id].contexto(perfil(), { presupuesto: null })), id);
  }
});

test("avisos: hechos reales, y silencio sin datos", () => {
  assert.deepEqual(avisos(perfil({ productos: [] }), vacias(), ahora), []);
  const s = vender([[a(12, 11, 10), [pan(10)]], [a(12, 11, 20), [pan(50)]], [a(12, 12, 9), [pan(12)]]]);
  const { sales } = crearPedido(s, perfil(), { ...datosPedido, items: [pan(1)] }, a(12, 10));
  assert.deepEqual(avisos(perfil(), sales, ahora).map((x) => x.texto), ["1 pedido atrasado", "Quedan 5 de Pan", "Hoy vas 20% arriba de ayer a esta hora"]);
  assert.deepEqual(loQueSabe(perfil(), sales, ahora).hechos, ["3 ventas registradas", "2 productos", "2 productos sin costo"]);
});

test("localStorage: ida y vuelta, datos dañados con respaldo y error al guardar", (t) => {
  const datos = new Map();
  const previo = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const poner = (value) => Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value });
  t.after(() => (previo ? Object.defineProperty(globalThis, "localStorage", previo) : delete globalThis.localStorage));
  poner({ getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => datos.set(k, v) });

  const s = crearPedido(vender([[ahora, [pan(2)]]]), perfil(), { ...datosPedido, items: [pan(1)] }, ahora).sales;
  saveSales("n1", s);
  assert.deepEqual(loadSales("n1"), { ...s, danados: 0 });
  assert.deepEqual(loadSales("otro"), { ventas: [], pedidos: [], danados: 0 });

  for (const malo of ["{roto", "null", "[]", '{"ventas":{},"pedidos":[]}']) {
    datos.set(salesKey("n1"), malo);
    assert.deepEqual(loadSales("n1"), { ventas: [], pedidos: [], danados: 1 }, malo);
    assert.equal(datos.get(`${salesKey("n1")}.respaldo`), malo);
  }
  datos.set(salesKey("n1"), JSON.stringify({ ventas: [...s.ventas, { id: "x", total: "mucho" }], pedidos: s.pedidos }));
  assert.equal(loadSales("n1").ventas.length, 1);
  assert.equal(loadSales("n1").danados, 1);

  poner({ getItem: () => { throw new Error("bloqueado"); }, setItem: () => { throw new Error("lleno"); } });
  assert.equal(loadSales("n1").ventas.length, 0);
  assert.throws(() => saveSales("n1", s));
});

test("las tiendas de demostración tienen existencias y proveedor para cada producto", () => {
  for (const kind of ["fisica", "online"]) {
    const { profile } = buildStoreDemo(kind);
    const { productos, operaciones, proveedores, finanzas } = profile;
    assert.equal(proveedores.length, productos.length);
    assert.ok(operaciones.capacidad_semanal > 0 && finanzas.caja_disponible > 0 && finanzas.gastos_fijos_mes.servicios > 0);
    productos.forEach((p, i) => {
      assert.ok(p.existencias > 0, p.nombre);
      assert.deepEqual(operaciones.inventario[i], { insumo: p.nombre, cantidad: p.existencias, unidad: operaciones.inventario[i].unidad, consumo_semana: p.ventas_semana });
      assert.ok(proveedores[i].proveedor && proveedores[i].precio > 0 && proveedores[i].minimo > 0, p.nombre);
    });
    // Uno o dos productos con menos de una semana de venta.
    const bajos = productos.filter((p) => p.existencias <= p.ventas_semana).length;
    assert.ok(bajos >= 1 && bajos <= 2, kind + ": " + bajos);
  }
});

test("las tiendas de ejemplo traen 3 misiones terminadas, sin repetir el sembrado", async () => {
  const { seedMuestras } = await import("../web/src/lib/storeDemos.js");
  const { progress } = await import("../web/src/lib/store.js");
  const { readFileSync } = await import("node:fs");
  const antes = { localStorage: globalThis.localStorage, fetch: globalThis.fetch };
  for (const kind of ["fisica", "online"]) {
    const datos = new Map([["crewflow.business.v1", JSON.stringify({ id: "tienda" })], ["crewflow.missions.v1", "prueba vieja"]]);
    Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: { getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => datos.set(k, v) } });
    globalThis.fetch = async () => { throw new Error("sin red"); };
    const warn = console.warn; console.warn = () => {};
    await seedMuestras(kind); console.warn = warn;
    assert.equal(datos.get("crewflow.missions.v1"), "prueba vieja");
    globalThis.fetch = async (url) => ({ json: async () => JSON.parse(readFileSync(new URL(`../web/public/${url}`, import.meta.url))) });
    await seedMuestras(kind);
    const { missions, order } = JSON.parse(datos.get("crewflow.missions.v1"));
    assert.equal(order.length, 3);
    for (const id of order) assert.ok(missions[id].final && missions[id].businessId === "tienda" && progress(missions[id]) === 1);
    datos.set("crewflow.missions.v1", "misión nueva");
    await seedMuestras(kind);
    assert.equal(datos.get("crewflow.missions.v1"), "misión nueva");
  }
  Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: antes.localStorage }); globalThis.fetch = antes.fetch;
});
