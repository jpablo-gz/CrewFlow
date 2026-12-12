import { memberFetch } from "./member-fetch.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { createDemoCall } from "../src/demo.mjs";
import { runMission } from "../src/contractor.mjs";
import { emptyBusiness } from "../src/business.mjs";
import { PlanSchema } from "../src/schemas.mjs";
import { simulationResult, simulationDeliverable, simulationTask } from "../src/demo-content.mjs";
import { reducer, saveState, loadState, businessState } from "../web/src/lib/store.js";

const profile = { ...emptyBusiness(), id: "demo-current", nombre: "Taller Horizonte", tipo: "Servicios", etapa: "Idea" };

test("demo selecciona equipos acotados y entrega resultados del negocio actual", async () => {
  const llm = createDemoCall({ delay: 0 });
  const manyTopics = await llm({ schema: PlanSchema, context: { need: "campaña, precio, caja, mercado, embudo, fidelidad, proceso, pronóstico, proveedor, producto nuevo, métricas, post", profile } });
  assert.ok(manyTopics.equipo.length <= 5);
  const events = [];
  const out = await runMission({ need: "Ayúdame a organizar mi negocio", profile, llm, emit: (type, data) => events.push([type, data]) });
  assert.equal(out.equipo.length, 3);
  assert.ok(out.equipo.some((t) => t.depende_de.length));
  assert.equal(out.final.titulo, "Plan de trabajo");
  assert.match(out.final.resultado_principal, /Prioriza/);
  assert.equal(out.final.acciones.length, 3);
  assert.deepEqual(out.final.cifras, []);
  assert.ok(!/demo|especialista|revisar el ejemplo/i.test(JSON.stringify(out.final)));
  assert.ok(!JSON.stringify(out).includes("Café Brújula"));
  for (const result of Object.values(out.resultados)) {
    assert.ok(!/demo/i.test(result.resumen));
    assert.deepEqual(result.fuentes, []);
  }
  const completed = events.filter(([type]) => type === "entregable").map(([, data]) => data.agente_id);
  assert.deepEqual(completed, ["investigador_clientes", "disenador_oferta", "planificador_operaciones"]);
  assert.equal(events.filter(([type]) => type === "final").length, 1);
});

test("cancelar el demo interrumpe la espera sin entregar un resultado final", async () => {
  const controller = new AbortController();
  const events = [];
  const execution = runMission({ need: "Mejora mi oferta", profile, signal: controller.signal, llm: createDemoCall({ delay: 100 }), emit: (type) => events.push(type) });
  controller.abort();
  await assert.rejects(execution, { name: "AbortError" });
  assert.ok(!events.includes("final"));
});

test("las simulaciones nuevas persisten y se aíslan por negocio", (t) => {
  const values = new Map();
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) } });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor);
    else delete globalThis.localStorage;
  });
  let state = reducer({ missions: {}, order: [] }, ["create", { id: "simulation", need: "Prueba", profile, modo: "demo", simulationVersion: 1 }]);
  state = reducer(state, ["event", { id: "simulation", type: "final", data: { titulo: "(Demo) Propuesta", resultado_principal: "Simulación" } }]);
  state = reducer(state, ["event", { id: "simulation", type: "done", data: {} }]);
  saveState(state);
  const restored = loadState();
  assert.ok(restored.missions.simulation.final);
  assert.equal(restored.missions.simulation.simulationVersion, 2);
  assert.equal(restored.missions.simulation.final.titulo, "Plan de trabajo");
  assert.deepEqual(businessState(restored, profile).order, ["simulation"]);
  assert.deepEqual(businessState(restored, { ...profile, id: "other" }).order, []);
});

test("servidor sin clave ejecuta el demo completo por SSE sin proveedor", { timeout: 30000 }, async () => {
  const reservation = http.createServer();
  await new Promise((resolve) => reservation.listen(0, "127.0.0.1", resolve));
  const port = reservation.address().port;
  await new Promise((resolve) => reservation.close(resolve));
  const app = spawn(process.execPath, ["server.mjs"], {
    cwd: new URL("..", import.meta.url),
    env: { CREWFLOW_AUTH_DB: ":memory:", ...process.env, PORT: String(port), ANTHROPIC_API_KEY: "", CREWFLOW_DEMO: "", ANTHROPIC_BASE_URL: "http://127.0.0.1:1" },
    stdio: "ignore",
  });
  const base = `http://127.0.0.1:${port}`;
  try {
    let catalog;
    for (let i = 0; i < 300; i++) {
      try { catalog = await memberFetch(base + "/api/catalog").then((r) => r.json()); break; } catch {}
      await delay(50);
    }
    assert.equal(catalog?.modo, "demo");
    assert.equal(catalog.missionProtocol, "direct-v1");
    const res = await memberFetch(base + "/api/mission", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ need: "Ayúdame a organizar mi negocio", profile }) });
    const stream = await res.text();
    assert.equal(res.status, 200);
    assert.match(stream, /event: execution_mode\ndata: .*"modo":"demo"/);
    assert.equal((stream.match(/event: entregable\n/g) || []).length, 3);
    assert.match(stream, /event: final/);
    assert.match(stream, /Plan de trabajo/);
    assert.match(stream, /"simulationVersion":2/);
    assert.ok(!stream.includes("event: error"));
    const reparar = (body, f = memberFetch) => f(base + "/api/lienzo/reparar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const vista = { agente: "analista_financiero", titulo: "T", html: "<p>x</p>", error: "e", data: {} };
    // Sin cuenta (tiendas de ejemplo): mismo servidor, con un límite de 20 POST por IP y hora.
    const anon = await fetch(base + "/api/mission", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ need: "Ayúdame a organizar mi negocio", profile }) });
    assert.equal(anon.status, 200);
    assert.match(await anon.text(), /event: final/);
    assert.equal((await reparar(vista, fetch)).status, 503);
    assert.equal((await fetch(base + "/api/workspace")).status, 401);
    assert.equal((await fetch(base + "/api/workspace", { method: "PUT", body: "{}" })).status, 401);
    for (let i = 2; i < 20; i++) assert.equal((await reparar({}, fetch)).status, 400);
    assert.equal((await reparar(vista, fetch)).status, 429);
    assert.equal((await reparar({ ...vista, html: "x".repeat(20001) })).status, 400);
    assert.equal((await reparar(vista)).status, 503);
  } finally {
    app.kill();
    if (app.exitCode === null) await new Promise((resolve) => app.once("exit", resolve));
  }
});

test("el entregable financiero conserva cifras del perfil sin inventar un beneficio neto", () => {
  const business = { ...profile, moneda: "MXN", finanzas: { ...profile.finanzas, comision_tarjeta_pct: 0 }, productos: [{ id: "p", nombre: "Producto", precio: 300, costo_ingredientes: 150, empaque: 0, ventas_semana: null }] };
  const result = simulationResult({ need: "Revisa mi margen y envío", profile: business });
  assert.match(result.resultado_principal, /Producto.*150 MXN/);
  assert.match(result.resultado_principal, /antes de gastos fijos/);
  assert.match(result.resultado_principal, /no se consultaron precios actuales/);
  assert.deepEqual(result.cifras.map((c) => c.valor), ["$150", "50 %", "$300"]);
  assert.equal(result.es_pieza, false);
});

test("una solicitud de contenido recibe el texto, sin narrar el trabajo de los agentes", () => {
  const result = simulationResult({ need: "Escribe un post para redes", profile: { ...profile, oferta: "Asesoría para ordenar tus procesos" } });
  assert.match(result.resultado_principal, /Asesoría para ordenar tus procesos/);
  assert.equal(result.es_pieza, true);
  assert.ok(!/demo|investigador|siguientes pasos|petición:/i.test(result.resultado_principal));
});


test("el resumen del especialista identifica su trabajo en la petición actual", () => {
  const first = simulationDeliverable({ agentId: "analista_financiero", need: "Ajustar el precio de las galletas", profile });
  const second = simulationDeliverable({ agentId: "analista_financiero", need: "Revisar el costo de los envíos", profile });
  assert.notEqual(first.resumen, second.resumen);
  assert.match(first.resumen, /precio de las galletas/);
  assert.match(second.resumen, /costo de los envíos/);
  assert.equal(first.resumen, simulationTask("analista_financiero", "Ajustar el precio de las galletas"));
});
