import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyBusiness,
  BusinessSchema,
  businessQuestions,
} from "../src/business.mjs";
import { catalog } from "../src/catalog.mjs";
import { runMission } from "../src/contractor.mjs";
import { LienzoSchema } from "../src/lienzo.mjs";
import {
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
  reducer,
  loadState,
  saveState,
  businessState,
  allDeliverables,
  pendingApprovals,
  finalView,
} from "../web/src/lib/store.js";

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

test("el resultado enseña como máximo 3 cifras y 3 pasos; sin cifras, un avance del texto", () => {
  const paso = (prioridad) => ({ prioridad, accion: `Paso ${prioridad}`, cuando: "Hoy", responsable: "Tú" });
  const largo = { ...final, cifras: ["$1", "", "$2", "$3", "$4"].map((valor) => ({ valor, etiqueta: "e" })), acciones: [4, 2, 1, 3].map(paso) };
  assert.deepEqual(finalView(largo).cifras.map((c) => c.valor), ["$1", "$2", "$3"]);
  assert.deepEqual(finalView(largo).acciones.map((a) => a.prioridad), [1, 2, 3]);
  assert.equal(finalView(largo).avance, "");
  // Misión guardada antes de que existiera `cifras`.
  const { acciones, ...vieja } = { ...final, resultado_principal: "## Resumen\n\n| a | b |\n|---|---|\n\n- **Sube** el [café](https://x.y) a $175\n- Otro punto" };
  assert.deepEqual(finalView(vieja), { cifras: [], acciones: [], avance: "Sube el café a $175" });
  assert.equal(finalView({ ...vieja, es_pieza: true }).avance, "");
});

test("entregables muestra solo resultados finales sin duplicados y conserva el trabajo individual", () => {
  const mission = {
    need: "Revisar margen", modo: "demo", profile: { ...emptyBusiness(), id: "business" },
    team: [task("analista_financiero"), task("analista_financiero"), task("planificador_operaciones")],
    final: { ...final, resultado_principal: "Margen de 150 por unidad" },
    entregables: {
      analista_financiero: { ...result, entregable: "Margen de 150 por unidad  " },
      planificador_operaciones: { ...result, entregable: "Asignar capacidad de producción" },
    },
  };
  const state = { order: ["new", "old", "new"], missions: { new: { ...mission, id: "new" }, old: { ...mission, id: "old" } } };
  const list = allDeliverables(state);
  assert.deepEqual(list.map((d) => d.key), ["resultado"]);
  assert.ok(list.every((d) => d.mission.id === "new"));
  assert.equal(Object.keys(state.missions).length, 2);
  assert.equal(Object.keys(state.missions.new.entregables).length, 2);
  assert.deepEqual(allDeliverables({ order: ["partial"], missions: { partial: { ...mission, final: null } } }), []);

  for (const variation of [
    { need: "Otra petición" },
    { profile: { ...mission.profile, id: "other-business" } },
    { revisionOf: "new" },
  ]) {
    const changed = { ...state, missions: { ...state.missions, old: { ...state.missions.old, ...variation } } };
    assert.equal(allDeliverables(changed).filter((d) => d.key === "resultado").length, 2);
  }
  const real = { ...state, missions: Object.fromEntries(Object.entries(state.missions).map(([id, m]) => [id, { ...m, modo: "claude" }])) };
  assert.equal(allDeliverables(real).filter((d) => d.key === "resultado").length, 2);
});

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

test("el Contratista elige y ejecuta el equipo sin confirmación", async () => {
  const calls = [];
  const events = [];
  const out = await runMission({
    need: "Preparar una campaña",
    profile: emptyBusiness(),
    emit: (type, data) => events.push([type, data]),
    llm: async (options) => {
      calls.push(options.schema);
      return options.schema === PlanSchema
        ? plan
        : options.schema === IntegrationSchema
          ? final
          : result;
    },
  });
  assert.equal(calls[0], PlanSchema);
  assert.equal(
    calls.filter((schema) => schema === DeliverableSchema).length,
    2,
  );
  assert.ok(out.final);
  assert.ok(!events.some(([type]) => type === "prepared"));
});

test("el cuestionario depende de etapa y sector", () => {
  assert.equal(businessQuestions(emptyBusiness()).ready, false);
  const base = {
    ...emptyBusiness(),
    nombre: "Estudio",
    tipo: "Servicios creativos",
    etapa: "Idea",
  };
  assert.deepEqual(businessQuestions(base), {
    ready: true,
    idea: true,
    established: false,
    services: true,
  });
  assert.equal(
    businessQuestions({ ...base, etapa: "En crecimiento" }).established,
    true,
  );
  assert.equal(
    businessQuestions({ ...base, tipo: "Comercio" }).services,
    false,
  );
});

test("cada negocio consulta únicamente su propio historial, incluso registros antiguos sin identificador", () => {
  const actual = {
    ...emptyBusiness(),
    id: "business-b",
    nombre: "Estudio",
    tipo: "Servicios creativos",
    etapa: "Idea",
  };
  const same = { id: "same", businessId: "business-b", profile: actual };
  const cafe = {
    id: "coffee",
    profile: { nombre: "Café Brújula", tipo: "Cafetería" },
  };
  const another = {
    id: "other",
    businessId: "business-a",
    profile: { ...actual, id: "business-a" },
  };
  const legacy = {
    id: "legacy",
    profile: { nombre: "Estudio", tipo: "Servicios creativos" },
  };
  const state = {
    order: ["coffee", "same", "other", "legacy"],
    missions: { coffee: cafe, same, other: another, legacy },
  };
  assert.deepEqual(businessState(state, actual).order, ["same", "legacy"]);
  assert.ok(state.missions.coffee);
  assert.deepEqual(
    businessState(state, { ...actual, nombre: "Otro proyecto" }).order,
    [],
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
  assert.deepEqual(calls.map((c) => c.schema), [DeliverableSchema, LienzoSchema]);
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
    state = reducer(state, [
      "create",
      {
        id: "legacy-example",
        need: "Registro ficticio",
        profile: emptyBusiness(),
      },
    ]);
    state.missions["legacy-example"].modo = "demo";
    saveState(state);
    const restored = loadState();
    assert.deepEqual(restored.order, ["m1"]);
    assert.equal(restored.missions["legacy-example"], undefined);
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

test("el Contratista incorpora refuerzos automáticamente durante la ejecución", async () => {
  const events = [];
  const out = await runMission({
    need: "Analizar la campaña y sus costos",
    profile: emptyBusiness(),
    emit: (type, data) => events.push([type, data]),
    llm: async (options) => {
      if (options.schema === PlanSchema) return plan;
      if (options.schema === IntegrationSchema) return final;
      if (options.context.agentId === "investigador_clientes")
        return {
          ...result,
          solicitar_especialista: {
            agente_id: "analista_financiero",
            motivo: "Validar costos",
            mision: "Verificar los costos disponibles",
          },
        };
      return result;
    },
  });
  assert.equal(out.estados.analista_financiero, "Completado");
  assert.ok(
    events.some(
      ([type, data]) =>
        type === "refuerzo" && data.agente_id === "analista_financiero",
    ),
  );
  assert.equal(out.equipo.length, 3);
});

test("con resultado final solo cuentan sus decisiones; sin él, las de los especialistas sin repetir", () => {
  let state = reducer({ missions: {}, order: [] }, ["create", { id: "m", need: "n", profile: emptyBusiness() }]);
  const keys = () => pendingApprovals(state.missions.m).map((p) => p.key);
  state.missions.m.entregables = {
    proveedores_compras: { decisiones_para_aprobar: ["comprar 5 KG de cafe", "Pedir a la cooperativa"] },
    analista_financiero: { decisiones_para_aprobar: ["Comprar 5 kg  de café.", "Subir precio"] },
  };
  assert.deepEqual(keys(), ["proveedores_compras-0", "proveedores_compras-1", "analista_financiero-1"]);
  state.missions.m.final = { decisiones_para_aprobar: ["Comprar 5 kg de café", "Subir precio", "subir  precio!"] };
  assert.deepEqual(keys(), ["final-0", "final-1"]);
  // "Aprobar todo": un approve por clave, seguidos.
  for (const key of keys()) state = reducer(state, ["approve", { id: "m", key, value: "ok" }]);
  assert.deepEqual(keys(), []);
  state.missions.m.final = { decisiones_para_aprobar: [] };
  assert.deepEqual(keys(), []);
});
