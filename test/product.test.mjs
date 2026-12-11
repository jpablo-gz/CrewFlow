import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyBusiness, BusinessSchema } from "../src/business.mjs";
import { catalog } from "../src/catalog.mjs";
import { prepareMission, runMission } from "../src/contractor.mjs";
import {
  IntakeSchema,
  PlanSchema,
  DeliverableSchema,
  IntegrationSchema,
} from "../src/schemas.mjs";
import {
  productEconomics,
  breakEven,
  cashFlowProjection,
  inventoryMovement,
} from "../src/finance.mjs";
import { demandForecast } from "../src/analytics.mjs";
import {
  rememberPreparation,
  consumePreparation,
} from "../src/preparations.mjs";
import { reducer, loadState, saveState } from "../web/src/lib/store.js";

const task = (agente_id, depende_de = []) => ({
  agente_id,
  depende_de,
  mision: "Preparar una propuesta",
  entregable_esperado: "Documento",
});
const plan = {
  interpretacion: "Mejorar la comunicación",
  resultado_esperado: "Campaña revisable",
  presupuesto: null,
  equipo: [
    task("investigador_clientes"),
    task("creador_contenido", ["investigador_clientes"]),
  ],
  no_contratados: [],
  supuestos: [],
};
const result = {
  resumen: "Resultado de prueba",
  entregable: "Documento de prueba",
  datos_usados: [],
  supuestos: [],
  fuentes: [],
  preguntas_pendientes: [],
  decisiones_para_aprobar: [],
  solicitar_especialista: { agente_id: "ninguno", motivo: "", mision: "" },
};
const final = {
  titulo: "Resultado integrado",
  resultado_principal: "Documento integrado",
  acciones: [],
  decisiones_para_aprobar: [],
  supuestos_y_faltantes: [],
  ajustes_de_coherencia: [],
};

test("un negocio vacío conserva datos desconocidos y los 15 contextos funcionan", () => {
  const profile = emptyBusiness();
  assert.equal(profile.finanzas.caja_disponible, null);
  assert.deepEqual(profile.productos, []);
  for (const agent of catalog)
    assert.doesNotThrow(
      () => JSON.stringify(agent.contexto(profile, plan)),
      agent.id,
    );
  assert.ok(breakEven(profile).datos_insuficientes);
  assert.deepEqual(cashFlowProjection(profile), []);
  profile.productos = [
    {
      id: "servicio",
      nombre: "Consulta",
      precio: 500,
      costo_ingredientes: null,
      empaque: null,
      ventas_semana: null,
    },
  ];
  assert.equal(productEconomics(profile)[0].contribucion_unitaria, null);
  assert.equal(
    BusinessSchema.safeParse({
      ...profile,
      finanzas: { comision_tarjeta_pct: 110 },
    }).success,
    false,
  );
});

test("preguntas indispensables se responden antes de crear el equipo", async () => {
  let calls = 0;
  const llm = async ({ schema, user }) => {
    calls++;
    if (schema === IntakeSchema)
      return {
        interpretacion: "Preparar una campaña",
        preguntas: JSON.parse(user).respuestas.length
          ? []
          : [{ id: "publico", pregunta: "¿A qué público quieres llegar?" }],
      };
    return plan;
  };
  const first = await prepareMission({
    need: "Una campaña",
    profile: emptyBusiness(),
    llm,
  });
  assert.equal(first.plan, undefined);
  assert.equal(calls, 1);
  const second = await prepareMission({
    need: "Una campaña",
    profile: emptyBusiness(),
    llm,
    answers: [
      { pregunta: "Público", respuesta: "Profesionales independientes" },
    ],
  });
  assert.equal(second.plan.equipo.length, 2);
  assert.equal(calls, 3);
});

test("la confirmación conserva snapshot, ajusta equipo y consume token una vez", () => {
  const profile = emptyBusiness();
  const token = rememberPreparation({ need: "Campaña", profile, plan });
  assert.throws(() => consumePreparation(token, ["desconocido"]), /Selecciona/);
  const prepared = consumePreparation(token, ["creador_contenido"]);
  assert.deepEqual(prepared.plan.equipo[0].depende_de, []);
  assert.equal(prepared.profile.nombre, "");
  assert.throws(
    () => consumePreparation(token, ["creador_contenido"]),
    /venció/,
  );
});

test("cada especialista tiene su propia invocación y un fallo no borra los demás", async () => {
  const calls = [],
    events = [];
  await runMission({
    need: "Preparar una campaña",
    profile: emptyBusiness(),
    approvedPlan: plan,
    emit: (t, d) => events.push([t, d]),
    llm: async (options) => {
      calls.push(options);
      if (options.context.agentId === "investigador_clientes")
        throw new Error("Proveedor no disponible");
      return options.schema === IntegrationSchema ? final : result;
    },
  });
  assert.equal(calls.filter((c) => c.schema === DeliverableSchema).length, 2);
  assert.equal(calls.filter((c) => c.schema === PlanSchema).length, 0);
  assert.match(
    calls.find((c) => c.context.agentId === "creador_contenido").system,
    /Creador de contenido/,
  );
  assert.ok(events.some(([t, d]) => t === "entregable" && d.error));
  assert.ok(
    events.some(
      ([t, d]) =>
        t === "entregable" && d.agente_id === "creador_contenido" && !d.error,
    ),
  );
  assert.ok(events.some(([t]) => t === "final"));
});

test("ejecución individual realiza una sola llamada de especialista", async () => {
  const calls = [];
  await runMission({
    need: "Texto",
    profile: emptyBusiness(),
    approvedPlan: { ...plan, equipo: [task("creador_contenido")] },
    solo: true,
    emit: () => {},
    llm: async (options) => {
      calls.push(options);
      return result;
    },
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].schema, DeliverableSchema);
});

test("inventario y pronóstico no fabrican insumos o pérdida de demanda", () => {
  const items = [{ insumo: "Tela", cantidad: 3, unidad: "metros" }];
  assert.equal(inventoryMovement(items, 0, -2)[0].cantidad, 1);
  assert.equal(items[0].cantidad, 3);
  assert.throws(() => inventoryMovement(items, 0, -4), /excede/);
  assert.deepEqual(demandForecast(emptyBusiness()).semanas, []);
  const f = demandForecast({
    ...emptyBusiness(),
    historial_semanal: [
      { semana: "1", ventas: 100 },
      { semana: "2", ventas: 120 },
      { semana: "3", ventas: 140 },
    ],
  });
  assert.equal(f.semanas[0].ventas_esperadas, 160);
  assert.equal(f.semanas[0].demanda_brownies, undefined);
});

test("historial recupera decisiones y entregables e interrumpe tareas al recargar", (t) => {
  const memory = new Map();
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "localStorage",
  );
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key) => memory.get(key),
      setItem: (key, value) => memory.set(key, value),
    },
  });
  try {
    let state = reducer({ missions: {}, order: [] }, [
      "create",
      { id: "m1", need: "Campaña", profile: emptyBusiness() },
    ]);
    state = reducer(state, ["event", { id: "m1", type: "execute", data: {} }]);
    state = reducer(state, [
      "event",
      {
        id: "m1",
        type: "entregable",
        data: { agente_id: "creador_contenido", ...result },
      },
    ]);
    state = reducer(state, [
      "approve",
      { id: "m1", key: "decision-1", value: "ok" },
    ]);
    state = reducer(state, ['create',{id:'legacy-example',need:'Registro ficticio',profile:emptyBusiness()}]);
    state.missions['legacy-example'].modo = 'demo';
    saveState(state);
    const restored = loadState();
    assert.deepEqual(restored.order,['m1']);
    assert.equal(restored.missions['legacy-example'],undefined);
    assert.equal(restored.missions.m1.phase, "canceled");
    assert.equal(restored.missions.m1.approvals["decision-1"], "ok");
    assert.equal(
      restored.missions.m1.entregables.creador_contenido.entregable,
      result.entregable,
    );
  } finally {
    if (descriptor)
      Object.defineProperty(globalThis, "localStorage", descriptor);
    else delete globalThis.localStorage;
  }
});
