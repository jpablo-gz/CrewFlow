import { test } from "node:test";
import assert from "node:assert/strict";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { runMission } from "../src/contractor.mjs";
import { emptyBusiness } from "../src/business.mjs";
import { productEconomics, paybackUnits } from "../src/finance.mjs";
import { demandForecast, metricsSnapshot } from "../src/analytics.mjs";
import { catalog, AREAS } from "../src/catalog.mjs";
import {
  PlanSchema,
  DeliverableSchema,
  IntegrationSchema,
} from "../src/schemas.mjs";
import { detectMode, startMission } from "../web/src/lib/mission.js";

const assignment = (agente_id, depende_de = []) => ({
  agente_id,
  depende_de,
  mision: "Tarea de prueba automatizada",
  entregable_esperado: "Documento",
});
const plan = {
  interpretacion: "Revisar una propuesta",
  resultado_esperado: "Documento",
  presupuesto: 0,
  equipo: [
    assignment("analista_financiero"),
    assignment("planificador_operaciones"),
    assignment("disenador_oferta", ["analista_financiero"]),
    assignment("planificador_campanas", [
      "disenador_oferta",
      "planificador_operaciones",
    ]),
  ],
  no_contratados: [],
  supuestos: [],
};
const deliverable = {
  resumen: "Resultado controlado",
  entregable: "Documento controlado",
  datos_usados: [],
  supuestos: [],
  fuentes: [],
  preguntas_pendientes: [],
  decisiones_para_aprobar: [],
  solicitar_especialista: { agente_id: "ninguno", motivo: "", mision: "" },
};
const integration = {
  titulo: "Integración de prueba",
  resultado_principal: "Documento integrado",
  acciones: [],
  decisiones_para_aprobar: [],
  supuestos_y_faltantes: [],
  ajustes_de_coherencia: [],
};
const fixtureCall = async ({ schema }) =>
  schema === PlanSchema
    ? plan
    : schema === IntegrationSchema
      ? integration
      : deliverable;
const run = async (llm = fixtureCall) => {
  const events = [];
  const out = await runMission({
    need: "Revisar mi propuesta",
    profile: emptyBusiness(),
    llm,
    emit: (t, d) => events.push([t, d]),
  });
  return { out, events };
};

test("cálculos financieros con datos explícitos del perfil", () => {
  const profile = emptyBusiness();
  profile.finanzas.comision_tarjeta_pct = 0;
  profile.productos = [
    {
      id: "servicio",
      nombre: "Servicio",
      precio: 100,
      costo_ingredientes: 25,
      empaque: 5,
      ventas_semana: 10,
    },
  ];
  assert.equal(productEconomics(profile)[0].contribucion_unitaria, 70);
  assert.equal(
    paybackUnits(profile, "servicio", 500).unidades_para_recuperar,
    8,
  );
});

test("los esquemas se convierten al formato del proveedor", () => {
  for (const schema of [PlanSchema, DeliverableSchema, IntegrationSchema])
    assert.ok(zodOutputFormat(schema));
});

test("el equipo deja sin activar los especialistas ajenos a la misión", async () => {
  const { out } = await run();
  assert.equal(out.equipo.length, 4);
  assert.equal(out.estados.creador_contenido, "En pausa");
  assert.equal(out.final.resultado_principal, integration.resultado_principal);
});

test("campañas recibe el resultado de oferta antes de ejecutar", async () => {
  const { events } = await run();
  const order = events
    .filter(([type]) => type === "entregable")
    .map(([, data]) => data.agente_id);
  assert.ok(order.includes("disenador_oferta"));
  assert.ok(
    order.indexOf("disenador_oferta") < order.indexOf("planificador_campanas"),
  );
});

test("una dependencia lista desbloquea su tarea mientras otro agente sigue ocupado", async () => {
  const slow = Promise.withResolvers();
  const started = Promise.withResolvers();
  const mission = run(async (options) => {
    if (options.context.agentId === "planificador_operaciones")
      await slow.promise;
    if (options.context.agentId === "disenador_oferta") started.resolve();
    return fixtureCall(options);
  });
  let timer;
  try {
    await Promise.race([
      started.promise,
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Una tarea independiente bloqueó a Oferta")),
          1000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
    slow.resolve();
    await mission;
  }
});

test("cancelar evita que arranquen especialistas e integración", async () => {
  const controller = new AbortController();
  const calls = [];
  await assert.rejects(
    runMission({
      need: "Propuesta",
      profile: emptyBusiness(),
      signal: controller.signal,
      llm: async (options) => {
        calls.push(options.schema);
        return fixtureCall(options);
      },
      emit: (type) => {
        if (type === "plan") controller.abort();
      },
    }),
    { name: "AbortError" },
  );
  assert.deepEqual(calls, [PlanSchema]);
});

test("un flujo SSE incompleto no se presenta como misión terminada", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(
        'event: contratista\r\ndata: {"fase":"analizando"}\r\n\r\n',
        { headers: { "content-type": "text/event-stream" } },
      ),
  );
  await assert.rejects(
    startMission("Propuesta", () => {}, "server"),
    /antes de completar/,
  );
});

test("el envío se habilita solo con el protocolo actual y una IA configurada", async (t) => {
  let catalog;
  t.mock.method(globalThis, "fetch", async () => Response.json(catalog));
  for (catalog of [
    { modo: "demo", modelo: null },
    { modo: "claude", modelo: "test" },
    { missionProtocol: "direct-v1", modo: "desconocido" },
  ]) {
    const mode = await detectMode();
    assert.equal(mode.modo, "pending");
    assert.match(mode.message, /desactualizado/);
  }
  catalog = { missionProtocol: "direct-v1", modo: "pending", modelo: null };
  assert.match((await detectMode()).message, /ANTHROPIC_API_KEY/);
  catalog = { missionProtocol: "direct-v1", modo: "claude", modelo: "test" };
  assert.equal((await detectMode()).modo, "claude");
  catalog = { missionProtocol: "direct-v1", modo: "demo", modelo: null };
  assert.equal((await detectMode()).modo, "demo");
});

test("una publicación estática ofrece demo local sin llamar a la API de misiones", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("No encontrado", { status: 404 }));
  const mode = await detectMode();
  assert.equal(mode.modo, "demo");
  assert.equal(mode.transport, "demo");
});

test("la falta de conexión se distingue de la falta de configuración", async (t) => {
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("fetch failed"); });
  const mode = await detectMode();
  assert.equal(mode.modo, "pending");
  assert.match(mode.message, /conectar con el servidor/);
});

test("el catálogo conserva quince especialistas con contextos propios", () => {
  assert.equal(catalog.length, 15);
  for (const agent of catalog) {
    assert.ok(AREAS.includes(agent.area));
    assert.equal(
      typeof agent.contexto(emptyBusiness(), { presupuesto: 0 }),
      "object",
    );
  }
});

test("pronóstico y métricas utilizan únicamente las ventas registradas", () => {
  const profile = {
    ...emptyBusiness(),
    historial_semanal: [100, 120, 140, 160].map((ventas, i) => ({
      semana: String(i + 1),
      ventas,
    })),
  };
  const forecast = demandForecast(profile);
  assert.equal(forecast.semanas.length, 4);
  assert.equal(forecast.semanas[0].ventas_esperadas, 180);
  assert.equal(metricsSnapshot(profile).indicadores[0].actual, 160);
});
