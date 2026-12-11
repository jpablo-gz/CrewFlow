import { test } from "node:test";
import { teamLevels } from "../web/src/lib/store.js";
import { alertasDeHoy, guardarAlertas } from "../web/src/lib/sales.js";
import assert from "node:assert/strict";
import { BusinessSchema, emptyBusiness } from "../src/business.mjs";
import {
  describeChanges,
  fileProblem,
  groupConflicts,
  mergeAll,
  mergeExtraction,
  resolveConflict,
} from "../web/src/lib/intake.js";
import { agentBubble, emptyMission, reducer } from "../web/src/lib/store.js";

const detectado = (extra = {}) => ({
  nombre: null, tipo: null, etapa: null, oferta: null, clientes_perfil: null,
  objetivo: null, moneda: null, ubicacion: null, productos: [], inventario: [],
  historial_semanal: [], proveedores: [], comentarios_clientes: [], ...extra,
});
const producto = (nombre, extra = {}) => ({
  nombre, precio: null, costo_ingredientes: null, empaque: null, ventas_semana: null, ...extra,
});

test("la lectura llena lo vacío, anota el archivo y no toca el perfil original", () => {
  const base = emptyBusiness();
  const { profile, origenes, conflictos } = mergeExtraction(base, detectado({
    nombre: "  Café Sol ", clientes_perfil: "Oficinistas", objetivo: "Vender más",
    comentarios_clientes: ["Muy rico", "muy  rico", null],
  }), "menu.pdf");
  assert.equal(profile.nombre, "Café Sol");
  assert.equal(profile.clientes.perfil, "Oficinistas");
  assert.deepEqual(profile.objetivos, ["Vender más"]);
  assert.deepEqual(profile.clientes.comentarios_frecuentes, ["Muy rico"]);
  assert.equal(origenes.nombre, "menu.pdf");
  assert.equal(origenes["clientes.perfil"], "menu.pdf");
  assert.deepEqual(conflictos, []);
  assert.equal(base.nombre, "");
});

test("no pisa datos existentes: los distintos quedan como conflicto que el usuario resuelve", () => {
  const base = { ...emptyBusiness(), nombre: "Café Sol", tipo: "comercio" };
  const { profile, conflictos } = mergeExtraction(base, detectado({ nombre: "Café Luna", tipo: "Comercio" }), "a.xlsx");
  assert.equal(profile.nombre, "Café Sol");
  assert.equal(conflictos.length, 1);
  assert.equal(conflictos[0].nuevo, "Café Luna");
  assert.equal(conflictos[0].fuente, "a.xlsx");
  assert.equal(resolveConflict(profile, conflictos[0], "Café Luna").nombre, "Café Luna");
});

test("los productos se emparejan por nombre, completan números y respetan el cero", () => {
  const base = BusinessSchema.parse({ productos: [{ id: "1", nombre: "Café Americano", precio: 30, empaque: 0 }] });
  const { profile, conflictos } = mergeExtraction(base, detectado({ productos: [
    producto("cafe  americano", { precio: 35, costo_ingredientes: 9, empaque: 2 }),
    producto("Pan", { precio: 20 }),
    producto(""),
  ] }), "precios.csv");
  assert.equal(profile.productos.length, 2);
  assert.deepEqual([profile.productos[0].id, profile.productos[0].precio, profile.productos[0].costo_ingredientes], ["1", 30, 9]);
  assert.equal(profile.productos[0].empaque, 0);
  assert.ok(profile.productos[1].id);
  assert.deepEqual(conflictos.map((c) => c.columna), ["precio", "empaque"]);
  assert.equal(resolveConflict(profile, conflictos[0], 35).productos[0].precio, 35);
});

test("la modalidad detectada se acepta solo si es conocida y las existencias se conservan", () => {
  const base = BusinessSchema.parse({ productos: [{ id: "1", nombre: "Pan", existencias: 12 }] });
  const leida = mergeExtraction(base, detectado({ modalidad: "ambas", productos: [producto("Pan"), producto("Té", { existencias: 4 })] }), "a");
  assert.equal(leida.profile.modalidad, "ambas");
  assert.equal(leida.origenes.modalidad, "a");
  assert.deepEqual(leida.profile.productos.map((p) => p.existencias), [12, 4]);
  assert.equal(mergeExtraction(base, detectado({ modalidad: "toString" }), "a").profile.modalidad, "");
});

test("semanas sin duplicar y en orden; proveedores por insumo; valores inválidos fuera", () => {
  const base = BusinessSchema.parse({ historial_semanal: [{ semana: "2026-03-09", ventas: 100, unidades: null }] });
  const { profile } = mergeExtraction(base, detectado({
    historial_semanal: [
      { semana: "2026-03-09", ventas: 100, unidades: 8 },
      { semana: "2026-03-02", ventas: -5, unidades: NaN },
    ],
    proveedores: [
      { proveedor: "Lala", insumo: "Leche", precio: 20, entrega: "2 días", minimo: null },
      { proveedor: "Lala", insumo: "Crema", precio: 40, entrega: null, minimo: 3 },
    ],
    moneda: "pesos mexicanos de México",
  }), "ventas.xlsx");
  assert.deepEqual(profile.historial_semanal, [
    { semana: "2026-03-02", ventas: null, unidades: null },
    { semana: "2026-03-09", ventas: 100, unidades: 8 },
  ]);
  assert.equal(profile.proveedores.length, 2);
  BusinessSchema.parse(profile);
});

test("respeta los máximos del perfil y tolera una lectura incompleta", () => {
  const muchos = Array.from({ length: 130 }, (_, i) => producto(`P${i}`));
  const { profile } = mergeExtraction(null, { productos: muchos, oferta: "x".repeat(9000) }, "a.csv");
  assert.equal(profile.productos.length, 100);
  BusinessSchema.parse(profile);
  assert.doesNotThrow(() => mergeExtraction(undefined, null, "a"));
});

test("varios archivos: una sola pregunta por dato, con el archivo de cada valor", () => {
  const unido = mergeAll(null, [
    { nombre: "a", detectado: detectado({ nombre: "Uno" }) },
    { nombre: "b", detectado: detectado({ nombre: "Dos" }) },
    { nombre: "c", detectado: detectado({ nombre: "dos" }) },
  ]);
  const [grupo, ...otros] = groupConflicts(unido.conflictos);
  assert.equal(otros.length, 0);
  assert.deepEqual(grupo.opciones, [{ valor: "Uno", fuente: "a" }, { valor: "Dos", fuente: "b" }]);
});

test("el resumen cuenta filas nuevas y datos completados", () => {
  const base = BusinessSchema.parse({ productos: [{ id: "1", nombre: "Pan" }] });
  const unido = mergeAll(base, [{ nombre: "a", detectado: detectado({ productos: [producto("Pan", { precio: 5 }), producto("Té")] }) }]);
  assert.deepEqual(describeChanges(base, unido).map((c) => c.texto), ["1 nuevo: Té · 1 dato completado"]);
  assert.deepEqual(describeChanges(base, mergeAll(base, [])), []);
});

test("solo acepta archivos que el equipo puede leer", () => {
  assert.equal(fileProblem({ name: "ventas.XLSX", size: 10, type: "" }), "");
  assert.match(fileProblem({ name: "a.exe", size: 10, type: "" }), /No podemos leer/);
  assert.match(fileProblem({ name: "a.pdf", size: 11 * 1024 * 1024, type: "" }), /10 MB/);
  assert.match(fileProblem({ name: "a.txt", size: 0, type: "" }), /vacío/);
});

test("la misión recuerda los documentos consultados por cada agente", () => {
  const m = { ...emptyMission("m", "x"), documentos: undefined };
  const fuente = { archivo: "ventas.xlsx", lugar: "hoja Ventas" };
  let state = { missions: { m }, order: ["m"] };
  for (let i = 0; i < 2; i++)
    state = reducer(state, ["event", { id: "m", type: "documentos", data: { agente_id: "metricas_negocio", fuentes: [fuente] } }]);
  assert.deepEqual(state.missions.m.documentos, { metricas_negocio: [fuente] });
});

test("la conversación del equipo sigue el orden real y las revisiones se vuelven globos", () => {
  let state = { missions: { m: emptyMission("m", "x") }, order: ["m"] };
  const send = (type, data) => { state = reducer(state, ["event", { id: "m", type, data }]); };
  const equipo = ["disenador_oferta", "analista_financiero"].map((agente_id) => ({ agente_id, mision: "tarea", depende_de: [] }));
  send("plan", { interpretacion: "x", equipo, no_contratados: [] });
  send("estado", { agente_id: "disenador_oferta", estado: "Activo", nota: "tarea" });
  send("entregable", { agente_id: "disenador_oferta", resumen: "Combo a $10" });
  send("revision", { de: "analista_financiero", para: "disenador_oferta", veredicto: "pide_cambio", texto: "No deja margen" });
  send("estado", { agente_id: "disenador_oferta", estado: "Activo", nota: "Corrigiendo: precio" });
  const m = state.missions.m;
  assert.deepEqual(m.charla.map((c) => c.tipo), ["plan", "entrega", "revision"]);
  assert.deepEqual(agentBubble(m, "analista_financiero"), { text: "A Oferta: No deja margen", tone: "warn" });
  assert.deepEqual(agentBubble(m, "disenador_oferta"), { text: "Corrigiendo: precio", tone: "warn" });
  send("entregable", { agente_id: "disenador_oferta", resumen: "Combo a $40" });
  assert.equal(state.missions.m.charla.at(-1).tipo, "correccion");
  const vieja = { ...emptyMission("v", "x"), estados: { fidelizacion: "Completado" } };
  assert.equal(agentBubble(vieja, "fidelizacion"), null);
});

test("niveles del diagrama: dependencias, ciclos y faltantes no rompen", () => {
  const team = (deps) => Object.entries(deps).map(([agente_id, depende_de]) => ({ agente_id, depende_de }));
  assert.deepEqual(teamLevels(team({ a: [], b: ["a"], c: ["b", "x"] })), { a: 1, b: 2, c: 3 });
  assert.equal(Object.keys(teamLevels(team({ a: ["b"], b: ["a"] }))).length, 2);
});

test("alertas de ventas: se recuerdan solo durante el día", (t) => {
  const datos = new Map();
  const previo = globalThis.localStorage;
  globalThis.localStorage = { getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => datos.set(k, v) };
  t.after(() => { globalThis.localStorage = previo; });
  const hoy = new Date(2026, 5, 10, 9);
  guardarAlertas("n", ["existencias 1"], hoy);
  assert.deepEqual(alertasDeHoy("n", hoy), ["existencias 1"]);
  assert.deepEqual(alertasDeHoy("otro", hoy), []);
  assert.deepEqual(alertasDeHoy("n", new Date(2026, 5, 11, 9)), []);
});
