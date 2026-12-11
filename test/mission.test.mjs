import { test } from "node:test";
import assert from "node:assert/strict";
import { runMission } from "../src/contractor.mjs";
import { demoCall } from "../src/demo.mjs";
import { businessProfile } from "../src/profile.mjs";
import { productEconomics, paybackUnits } from "../src/finance.mjs";
import { demandForecast, metricsSnapshot } from "../src/analytics.mjs";
import { catalog, AREAS } from "../src/catalog.mjs";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { PlanSchema, DeliverableSchema, IntegrationSchema } from "../src/schemas.mjs";
import { startMission } from "../web/src/lib/mission.js";

async function run(need) {
  const events = [];
  const out = await runMission({ need, profile: businessProfile, llm: demoCall, emit: (t, d) => events.push([t, d]) });
  return { out, events };
}

test("cálculos financieros deterministas", () => {
  const b = productEconomics(businessProfile).find((e) => e.producto.startsWith("Brownie"));
  assert.equal(b.contribucion_unitaria, 37.08);
  assert.equal(paybackUnits(businessProfile, "brownie", 500).unidades_para_recuperar, 14);
});

test("los esquemas se convierten a formato de salida estructurada", () => {
  for (const s of [PlanSchema, DeliverableSchema, IntegrationSchema]) assert.ok(betaZodOutputFormat(s));
});

test("equipo a la medida: no activa a todos y deja agentes en pausa", async () => {
  const { out } = await run("Quiero aumentar las ventas de brownies esta semana. Tengo $500 y no quiero bajar el precio.");
  assert.ok(out.equipo.length >= 2 && out.equipo.length < 8);
  assert.equal(out.estados.creador_contenido, "En pausa");
  assert.ok(out.final.resultado_principal);
});

test("respeta dependencias: campañas termina después de oferta", async () => {
  const { events } = await run("Quiero aumentar las ventas de brownies esta semana con $500.");
  const order = events.filter(([t]) => t === "entregable").map(([, d]) => d.agente_id);
  assert.ok(order.includes("disenador_oferta"));
  assert.ok(order.includes("planificador_campanas"));
  assert.ok(order.indexOf("disenador_oferta") < order.indexOf("planificador_campanas"));
});

test("una dependencia lista desbloquea trabajo mientras otro agente sigue ocupado", async () => {
  const slow = Promise.withResolvers();
  const started = Promise.withResolvers();
  const need = "Quiero aumentar las ventas de brownies con $500.";
  const llm = async (options) => {
    if (options.context.agentId === "planificador_operaciones") await slow.promise;
    if (options.context.agentId === "disenador_oferta") started.resolve();
    return demoCall(options);
  };
  const mission = runMission({ need, profile: businessProfile, llm, emit: () => {} });
  // La oferta depende de Finanzas, pero puede empezar con Operaciones aún pendiente.
  let release;
  try {
    await Promise.race([
      started.promise,
      new Promise((_, reject) => { release = setTimeout(() => reject(new Error("La oferta quedó bloqueada por Operaciones")), 3000); }),
    ]);
  } finally {
    clearTimeout(release);
    slow.resolve();
    await mission;
  }
});

test("la demo responde sobre precios y competencia con propuestas distintas", async () => {
  const [precios, competencia] = await Promise.all([
    run("Necesito saber si mis precios cubren mis costos"),
    run("¿Qué está haciendo la competencia?"),
  ]);
  assert.match(precios.out.final.resultado_principal, /punto de equilibrio/i);
  assert.deepEqual(precios.out.equipo.map((m) => m.agente_id), ["analista_financiero"]);
  assert.match(competencia.out.final.titulo, /competencia/i);
  assert.match(competencia.out.final.resultado_principal, /no se consulta la web/i);
  assert.equal(competencia.out.estados.planificador_campanas, "En pausa");
});

test("el presupuesto de campaña conserva centavos y permite $0", async () => {
  const [conGasto, sinGasto] = await Promise.all([
    run("Quiero aumentar ventas con $120.35 para invertir."),
    run("Quiero aumentar ventas con $0."),
  ]);
  const budgetTable = conGasto.out.final.resultado_principal;
  const amounts = [...budgetTable.matchAll(/^\| (?:Anuncio local|Material de mostrador|Degustación) \| \$(\d+\.\d{2}) \|$/gm)];
  assert.equal(amounts.length, 3);
  assert.equal(amounts.reduce((sum, [, amount]) => sum + Number(amount.replace(".", "")), 0), 12035);
  assert.equal(sinGasto.out.plan.presupuesto, 0);
  assert.match(sinGasto.out.final.resultado_principal, /canales orgánicos/);
  assert.ok(sinGasto.out.final.decisiones_para_aprobar.every((entry) => !entry.includes("gasto")));
});

test("cancelar la misión evita que arranquen agentes e integración", async () => {
  const controller = new AbortController();
  const calls = [];
  const mission = runMission({
    need: "Quiero aumentar ventas",
    profile: businessProfile,
    signal: controller.signal,
    llm: (options) => { calls.push(options.schema); return demoCall(options); },
    emit: (event) => { if (event === "plan") controller.abort(); },
  });
  await assert.rejects(mission, { name: "AbortError" });
  assert.deepEqual(calls, [PlanSchema]);
});

test("un flujo SSE incompleto no se presenta como misión terminada", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(
    'event: contratista\r\ndata: {"fase":"analizando"}\r\n\r\n',
    { headers: { "content-type": "text/event-stream" } },
  ));
  const events = [];
  await assert.rejects(startMission("Precios", (event) => events.push(event), "server"), /antes de completar/);
  assert.deepEqual(events, ["contratista"]);
});

test("refuerzo: el creador se activa solo cuando el resultado lo pide", async () => {
  const { events, out } = await run("Quiero aumentar las ventas de brownies con $500 y necesito materiales listos para usar.");
  assert.ok(events.some(([t, d]) => t === "refuerzo" && d.agente_id === "creador_contenido"));
  assert.equal(out.estados.creador_contenido, "Completado");
});

test("catálogo: 15 especialistas, cada uno con área válida y su porción del perfil", () => {
  assert.equal(catalog.length, 15);
  for (const a of catalog) {
    assert.ok(AREAS.includes(a.area), a.id);
    assert.equal(typeof a.contexto(businessProfile, { presupuesto: 500 }), "object");
  }
});

test("pronóstico y métricas: horizonte, rango, supuestos y confianza deterministas", () => {
  const f = demandForecast(businessProfile, { horizonte: 4 });
  assert.equal(f.semanas.length, 4);
  assert.ok(["baja", "media"].includes(f.confianza)); // con 8 semanas nunca es "alta"
  assert.ok(f.supuestos.length >= 2);
  for (const w of f.semanas) assert.ok(w.ventas_rango[0] <= w.ventas_esperadas && w.ventas_esperadas <= w.ventas_rango[1]);
  const m = metricsSnapshot(businessProfile);
  assert.equal(m.indicadores.find((i) => /agotado/.test(i.nombre)).direccion, "empeora");
});

test("la demo contrata al especialista adecuado para cada petición nueva", async () => {
  const cases = {
    "¿Cuánto voy a vender las próximas semanas?": "prediccion_demanda",
    "Quiero que mis clientes regresen más seguido": "fidelizacion",
    "Muchos preguntan pero pocos compran; quiero mejorar la conversión": "ventas_conversion",
    "Quiero probar un producto nuevo para llevar": "desarrollo_producto",
    "¿A qué proveedor le compro el chocolate?": "proveedores_compras",
    "Quiero revisar el proceso de la vitrina": "procesos_calidad",
    "¿Qué cambió en mis indicadores?": "metricas_negocio",
  };
  for (const [need, id] of Object.entries(cases)) {
    const { out } = await run(need);
    assert.deepEqual(out.equipo.map((m) => m.agente_id), [id], need);
    assert.ok(out.final.titulo.length > 0);
  }
});
