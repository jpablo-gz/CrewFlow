import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { structuredCall } from "../src/llm.mjs";
import { runMission } from "../src/contractor.mjs";
import { createDemoCall } from "../src/demo.mjs";
import { emptyBusiness } from "../src/business.mjs";
import { PlanSchema, IntegrationSchema, RevisionSchema, DeliverableSchema } from "../src/schemas.mjs";
import { toolsFor, toolSchema } from "../src/tools/index.mjs";
import consultarVentas from "../src/tools/consultar_ventas.mjs";
import { reducer, missionFiles, missionActions, toolUses } from "../web/src/lib/store.js";

const Out = z.object({ total: z.number() });
const eco = {
  name: "eco",
  agentes: ["analista_financiero"],
  descripcion: "Devuelve el texto",
  input: z.object({ texto: z.string() }),
  disponible: () => true,
  async run({ texto }, ctx) {
    if (texto === "falla") throw new Error("se rompió");
    return { resumen: `eco ${texto} ${ctx.agentId}`, archivo: { nombre: "eco.txt", tipo: "text/plain", base64: "U0VDUkVUTzY0" } };
  },
};
const toolUse = (input, id = "t1") => ({ stop_reason: "tool_use", content: [{ type: "tool_use", id, name: "eco", input }] });
const final = { stop_reason: "end_turn", content: [{ type: "text", text: '{"total":7}' }] };
// Cliente falso: guarda una copia de cada petición y responde en orden.
const fakeClient = (responses) => {
  const calls = [];
  return { calls, messages: { create: async (params) => { calls.push(structuredClone({ ...params, output_config: { effort: params.output_config.effort } })); return typeof responses === "function" ? responses(params) : responses.shift(); } } };
};
const base = { system: "s", user: "u", schema: Out, tools: [eco], context: { agentId: "analista_financiero", profile: emptyBusiness() } };

test("tool_use → tool_result → respuesta final validada", async () => {
  const client = fakeClient([toolUse({ texto: "hola" }), final]);
  const events = [];
  const out = await structuredCall({ ...base, client, onTool: (e) => events.push(e) });
  assert.deepEqual(out, { total: 7 });
  assert.equal(client.calls.length, 2);
  assert.deepEqual(client.calls[0].tools, [toolSchema(eco)]);
  assert.equal(client.calls[0].tools[0].input_schema.type, "object");
  const result = client.calls[1].messages.at(-1).content[0];
  assert.equal(result.type, "tool_result");
  assert.equal(result.tool_use_id, "t1");
  assert.match(result.content, /^eco hola analista_financiero\nArchivo: eco\.txt$/);
  assert.ok(!JSON.stringify(client.calls).includes("U0VDUkVUTzY0"));
  assert.deepEqual(events.map((e) => e.estado), ["usando", "lista"]);
  assert.equal(events[1].archivo.nombre, "eco.txt");
});

test("tras 2 rondas de herramientas se fuerza la respuesta final", async () => {
  const client = fakeClient((p) => (p.tool_choice?.type === "none" ? final : toolUse({ texto: "otra vez" })));
  assert.deepEqual(await structuredCall({ ...base, client }), { total: 7 });
  assert.equal(client.calls.length, 3);
  assert.deepEqual(client.calls[2].tool_choice, { type: "none" });
  assert.ok(client.calls.slice(0, 2).every((c) => !c.tool_choice));
});

test("una herramienta que falla o recibe datos inválidos vuelve como is_error", async () => {
  const client = fakeClient([{ stop_reason: "tool_use", content: [
    { type: "tool_use", id: "a", name: "eco", input: { texto: "falla" } },
    { type: "tool_use", id: "b", name: "eco", input: { otro: 1 } },
    { type: "tool_use", id: "c", name: "no_existe", input: {} },
  ] }, final]);
  const events = [];
  assert.deepEqual(await structuredCall({ ...base, client, onTool: (e) => events.push(e) }), { total: 7 });
  const results = client.calls[1].messages.at(-1).content;
  assert.deepEqual(results.map((r) => [r.tool_use_id, r.is_error]), [["a", true], ["b", true], ["c", true]]);
  assert.match(results[0].content, /se rompió/);
  assert.equal(events.filter((e) => e.estado === "error").length, 3);
});

test("sin herramientas la llamada no envía tools", async () => {
  const client = fakeClient([final]);
  await structuredCall({ system: "s", user: "u", schema: Out, client });
  assert.equal(client.calls[0].tools, undefined);
});

const plan = {
  interpretacion: "x", resultado_esperado: "x", presupuesto: null, supuestos: [], no_contratados: [],
  equipo: [
    { agente_id: "analista_financiero", mision: "m", entregable_esperado: "e", depende_de: [] },
    { agente_id: "planificador_campanas", mision: "m", entregable_esperado: "e", depende_de: ["analista_financiero"] },
  ],
};
const deliverable = { resumen: "r", entregable: "e", datos_usados: [], supuestos: [], fuentes: [], preguntas_pendientes: [], decisiones_para_aprobar: [], solicitar_especialista: { agente_id: "ninguno", motivo: "", mision: "" } };

test("archivos y acciones se recogen por agente y su contenido no llega a revisores, integrador ni lienzo", async () => {
  const calls = [];
  const llm = async (o) => {
    calls.push(o);
    if (o.schema === PlanSchema) return plan;
    if (o.schema === RevisionSchema) return { veredicto: "aprueba", texto: "ok" };
    if (o.schema === IntegrationSchema) return { titulo: "t", resultado_principal: "r", acciones: [], decisiones_para_aprobar: [], supuestos_y_faltantes: [], ajustes_de_coherencia: [] };
    if (o.schema === DeliverableSchema && o.context.agentId === "analista_financiero") {
      assert.ok(o.tools.some((t) => t.name === "consultar_ventas"));
      o.onTool({ nombre: "hoja_calculo", estado: "usando" });
      o.onTool({ nombre: "hoja_calculo", estado: "lista", resumen: "Hoja lista", archivo: { nombre: "margen.xlsx", tipo: "application/vnd.ms-excel", base64: "Q09OVEVOSURPU0VDUkVUTw==" } });
      o.onTool({ nombre: "whatsapp_mensaje", estado: "lista", resumen: "Borrador", accion: { servicio: "WhatsApp", titulo: "Aviso", detalle: "d", url: "https://wa.me/?text=x", estado: "pendiente" } });
    }
    if (o.schema === DeliverableSchema) return deliverable;
    return { titulo: "", html: "" };
  };
  const events = [];
  const out = await runMission({ need: "n", profile: emptyBusiness(), llm, emit: (t, d) => events.push([t, d]), modeloRevision: "rev" });
  const r = out.resultados.analista_financiero;
  assert.equal(r.archivos[0].nombre, "margen.xlsx");
  assert.equal(r.archivos[0].agente_id, "analista_financiero");
  assert.ok(r.archivos[0].id);
  assert.equal(r.acciones[0].servicio, "WhatsApp");
  assert.equal(r.acciones[0].estado, "pendiente");
  const tools = events.filter(([t]) => t === "herramienta").map(([, d]) => d);
  assert.deepEqual(tools[0], { agente_id: "analista_financiero", nombre: "hoja_calculo", estado: "usando", resumen: undefined });
  assert.equal(tools[1].resumen, "Hoja lista");
  assert.ok(!("archivo" in tools[1]));
  const integrator = calls.find((o) => o.schema === IntegrationSchema);
  assert.match(integrator.user, /margen\.xlsx/);
  assert.match(integrator.user, /WhatsApp: Aviso/);
  for (const o of calls.filter((o) => o.schema !== PlanSchema)) assert.ok(!o.user.includes("Q09OVEVOSURPU0VDUkVUTw=="), o.system.slice(0, 40));
  assert.ok(calls.some((o) => o.schema === RevisionSchema));
  // El entregable que va a la interfaz sí lleva el archivo para descargarlo.
  assert.equal(events.find(([t, d]) => t === "entregable" && d.agente_id === "analista_financiero")[1].archivos[0].base64, "Q09OVEVOSURPU0VDUkVUTw==");
});

test("consultar_ventas responde con lo que existe y dice lo que falta", async () => {
  const profile = { ...emptyBusiness(), historial_semanal: [{ semana: "2026-11-02", ventas: 1200, unidades: 30 }, { semana: "2026-11-09", ventas: 1500, unidades: 41 }] };
  const hora = await consultarVentas.run({ consulta: "por_hora" }, { profile });
  assert.match(hora.resumen, /no hay ventas por día de la semana ni por hora/);
  const semanas = await consultarVentas.run(consultarVentas.input.parse({ consulta: "por_semana", exportar: true }), { profile });
  assert.match(semanas.resumen, /2026-11-09 · 1500 · 41/);
  assert.ok(semanas.resumen.length <= 300);
  assert.equal(semanas.archivo.tipo, "text/csv");
  assert.match(Buffer.from(semanas.archivo.base64, "base64").toString(), /Semana,Ventas,Unidades\n2026-11-02,1200,30/);
  assert.deepEqual(semanas.archivo.vista.columnas, ["Semana", "Ventas", "Unidades"]);
  assert.equal((await consultarVentas.run({ consulta: "por_canal" }, { profile })).archivo, undefined);
  assert.deepEqual(toolsFor("creador_contenido").map((t) => t.name).filter((n) => n === "consultar_ventas"), []);
});

test("la demo muestra el uso de herramientas, un archivo y una acción por aprobar", async () => {
  const profile = { ...emptyBusiness(), nombre: "Tienda", tipo: "Abarrotes", etapa: "Crecimiento", productos: [{ id: "a", nombre: "Café", precio: 50, costo_ingredientes: 20, empaque: 1, ventas_semana: 12, existencias: 4 }] };
  const events = [];
  const out = await runMission({ need: "Quiero vender más con una promo", profile, llm: createDemoCall({ delay: 0 }), emit: (t, d) => events.push([t, d]) });
  const usos = events.filter(([t]) => t === "herramienta").map(([, d]) => `${d.agente_id}:${d.nombre}:${d.estado}`);
  assert.ok(usos.includes("analista_financiero:consultar_ventas:lista"));
  assert.ok(usos.includes("planificador_campanas:whatsapp_mensaje:lista"));
  assert.equal(out.resultados.analista_financiero.archivos[0].tipo, "text/csv");
  assert.match(out.resultados.planificador_campanas.acciones[0].url, /^https:\/\/wa\.me\//);
});

test("el store registra herramientas en la conversación, archivos y el estado de cada acción", () => {
  let state = reducer({ missions: {}, order: [] }, ["create", { id: "m", need: "n", profile: emptyBusiness() }]);
  const ev = (type, data) => (state = reducer(state, ["event", { id: "m", type, data }]));
  ev("herramienta", { agente_id: "analista_financiero", nombre: "consultar_ventas", estado: "usando" });
  ev("herramienta", { agente_id: "analista_financiero", nombre: "consultar_ventas", estado: "lista", resumen: "Ventas por producto" });
  ev("herramienta", { agente_id: "analista_financiero", nombre: "hoja_calculo", estado: "error", resumen: "falló" });
  const m0 = state.missions.m;
  assert.deepEqual(toolUses(m0, "analista_financiero").map((c) => [c.nombre, c.estado, c.texto]), [["consultar_ventas", "lista", "Ventas por producto"], ["hoja_calculo", "error", "falló"]]);
  ev("entregable", { agente_id: "analista_financiero", ...deliverable,
    archivos: [{ id: "f1", nombre: "a.csv", tipo: "text/csv", base64: "YQ==", agente_id: "analista_financiero" }],
    acciones: [{ id: "x1", servicio: "WhatsApp", titulo: "Aviso", url: "https://wa.me/", estado: "pendiente", agente_id: "analista_financiero" }] });
  assert.equal(missionFiles(state.missions.m)[0].nombre, "a.csv");
  assert.equal(missionActions(state.missions.m)[0].estado, "pendiente");
  state = reducer(state, ["approve", { id: "m", key: "accion-x1", value: "hecha" }]);
  assert.equal(missionActions(state.missions.m)[0].estado, "hecha");
  assert.equal(JSON.parse(JSON.stringify(state)).missions.m.entregables.analista_financiero.archivos[0].base64, "YQ==");
});
