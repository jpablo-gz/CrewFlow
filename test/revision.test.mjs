import { test } from "node:test";
import assert from "node:assert/strict";
import { runMission } from "../src/contractor.mjs";
import { emptyBusiness } from "../src/business.mjs";
import { PlanSchema, DeliverableSchema, RevisionSchema, IntegrationSchema } from "../src/schemas.mjs";

const tarea = (agente_id, depende_de = []) => ({ agente_id, depende_de, mision: "Tarea", entregable_esperado: "Documento" });
const entregable = (resumen, solicita = "ninguno") => ({
  resumen, entregable: resumen, datos_usados: [], supuestos: [], fuentes: [], preguntas_pendientes: [],
  decisiones_para_aprobar: [], solicitar_especialista: { agente_id: solicita, motivo: "m", mision: "Refuerzo" },
});
const final = { titulo: "t", resultado_principal: "r", acciones: [], decisiones_para_aprobar: [], supuestos_y_faltantes: [], ajustes_de_coherencia: [] };
const EQUIPO = [tarea("analista_financiero"), tarea("disenador_oferta", ["analista_financiero"])];
const plan = (equipo) => ({ interpretacion: "i", resultado_esperado: "r", presupuesto: null, equipo, no_contratados: [], supuestos: [] });
const aprueba = { veredicto: "aprueba", texto: "Bien." };
const pide = { veredicto: "pide_cambio", texto: "El margen es 30 %, no 40 %." + "x".repeat(300) };

async function run({ equipo = EQUIPO, revision = async () => aprueba, trabajo = async (o) => entregable(`original ${o.context.agentId}`), ...options } = {}) {
  const events = [];
  const calls = [];
  const out = await runMission({
    need: "Mejorar mi oferta", profile: emptyBusiness(), modeloRevision: "rapido",
    emit: (type, data) => events.push([type, data]),
    llm: async (o) => {
      calls.push(o);
      if (o.schema === PlanSchema) return plan(equipo);
      if (o.schema === IntegrationSchema) return final;
      return o.schema === RevisionSchema ? revision(o) : trabajo(o);
    },
    ...options,
  });
  const of = (type) => events.filter(([t]) => t === type).map(([, d]) => d);
  return { out, events, calls, of };
}
const silenciar = async (fn) => {
  const original = console.error;
  console.error = () => {};
  try { return await fn(); } finally { console.error = original; }
};
const corrige = async (o) => entregable(`${/pide este cambio/.test(o.user) ? "corregido" : "original"} ${o.context.agentId}`);

test("el siguiente del equipo revisa en anillo y aprobar conserva el entregable", async () => {
  const { calls, of } = await run();
  assert.deepEqual(of("revision"), [
    { de: "disenador_oferta", para: "analista_financiero", veredicto: "aprueba", texto: "Bien." },
    { de: "analista_financiero", para: "disenador_oferta", veredicto: "aprueba", texto: "Bien." },
  ]);
  assert.ok(calls.filter((c) => c.schema === RevisionSchema).every((c) => c.model === "rapido"));
  assert.ok(calls.filter((c) => c.schema === DeliverableSchema).every((c) => !c.model));
  assert.equal(calls.length, 8); // plan, 2 especialistas, 2 revisiones, integración y 2 lienzos
});

test("pedir un cambio produce una sola corrección y quienes dependen reciben la versión final", async () => {
  const { out, events, calls, of } = await run({ revision: async () => pide, trabajo: corrige });
  assert.deepEqual(of("entregable").map((d) => d.resumen), ["corregido analista_financiero", "corregido disenador_oferta"]);
  assert.equal(of("revision").length, 2);
  assert.ok(of("revision").every((r) => r.texto.length === 200));
  assert.equal(out.resultados.analista_financiero.resumen, "corregido analista_financiero");
  const nota = of("estado").find((e) => e.nota?.startsWith("Corrigiendo: El margen"));
  assert.deepEqual([nota.agente_id, nota.estado], ["analista_financiero", "Activo"]);

  const oferta = calls.filter((c) => c.schema === DeliverableSchema && c.context.agentId === "disenador_oferta");
  assert.ok(oferta.every((c) => c.user.includes("corregido analista_financiero") && !c.user.includes("original analista_financiero")));
  assert.match(oferta[1].user, /original disenador_oferta[^]*El margen es 30 %/);
  const index = (type, id) => events.findIndex(([t, d]) => t === type && d.agente_id === id && (type !== "estado" || d.estado === "Activo"));
  assert.ok(index("entregable", "analista_financiero") < index("estado", "disenador_oferta"));
});

test("si falla la revisión o la corrección se conserva el entregable original", async () => {
  const revisorRoto = await silenciar(() => run({ revision: async () => { throw new Error("sin cupo"); } }));
  assert.equal(revisorRoto.of("revision").length, 0);
  const correccionRota = await silenciar(() => run({
    revision: async () => pide,
    trabajo: async (o) => { if (/pide este cambio/.test(o.user)) throw new Error("cortado"); return corrige(o); },
  }));
  for (const { out, of } of [revisorRoto, correccionRota]) {
    assert.deepEqual(of("entregable").map((d) => d.resumen), ["original analista_financiero", "original disenador_oferta"]);
    assert.equal(out.estados.analista_financiero, "Completado");
    assert.equal(of("final").length, 1);
  }
});

test("los refuerzos se revisan; los errores, el trabajo individual y la demo no", async () => {
  const refuerzo = await run({
    trabajo: async (o) => entregable("x", o.context.agentId === "disenador_oferta" ? "creador_contenido" : "ninguno"),
  });
  assert.ok(refuerzo.of("revision").some((r) => r.para === "creador_contenido" && r.de === "analista_financiero"));

  const error = await run({
    trabajo: async (o) => { if (o.context.agentId === "analista_financiero") throw new Error("falló"); return entregable("ok"); },
  });
  assert.deepEqual(error.of("revision").map((r) => r.para), ["disenador_oferta"]);

  for (const options of [
    { approvedPlan: plan([tarea("analista_financiero")]), solo: true },
    { equipo: [tarea("analista_financiero")] },
    { modeloRevision: undefined },
  ])
    assert.ok((await run(options)).calls.every((c) => c.schema !== RevisionSchema));
});

test("cancelar durante la revisión detiene la misión sin emitir el entregable", async () => {
  const controller = new AbortController();
  const events = [];
  await assert.rejects(run({
    signal: controller.signal,
    emit: (type) => events.push(type),
    revision: async () => { controller.abort(); throw new Error("cancelado"); },
  }), { name: "AbortError" });
  assert.ok(!events.includes("entregable"));
});

test("una corrección sin archivos conserva los anteriores; con archivos, los reemplaza", async () => {
  const con = (regenera) => run({
    revision: async () => pide,
    trabajo: async (o) => {
      const corrige = /pide este cambio/.test(o.user);
      if (!corrige || regenera) o.onTool({ nombre: "hoja_calculo", estado: "listo", resumen: "", archivo: { nombre: corrige ? "v2.xlsx" : "v1.xlsx" } });
      return entregable("x");
    },
  });
  for (const [regenera, nombre] of [[false, "v1.xlsx"], [true, "v2.xlsx"]])
    assert.deepEqual((await con(regenera)).of("entregable")[0].archivos.map((a) => a.nombre), [nombre]);
});
