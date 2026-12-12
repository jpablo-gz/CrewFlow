import { test } from "node:test";
import assert from "node:assert/strict";
import { DeliverableSchema, IntegrationSchema, PlanSchema } from "../src/schemas.mjs";
import { repairInput, repairLienzo, HTML_MAX, prohibido, LienzoSchema, LIENZO_REGLAS, formaDe, kpisDe, seriesDe } from "../src/lienzo.mjs";
import { demoLienzos } from "../src/demo-content.mjs";
import { emptyBusiness } from "../src/business.mjs";
import { runMission } from "../src/contractor.mjs";
import { createDemoCall } from "../src/demo.mjs";
import { safeJson, lienzoDoc, lienzoData } from "../web/src/lib/lienzo.js";
import { reducer } from "../web/src/lib/store.js";
import { buildStoreDemo } from "../web/src/lib/storeDemos.js";

const base = {
  resumen: "r", entregable: "e", datos_usados: [], supuestos: [], fuentes: [], preguntas_pendientes: [],
  decisiones_para_aprobar: [], solicitar_especialista: { agente_id: "ninguno", motivo: "", mision: "" },
};

test("el entregable del especialista ya no pide lienzo", () => {
  assert.equal(DeliverableSchema.shape.lienzo, undefined);
  assert.equal(DeliverableSchema.parse({ ...base, lienzo: { titulo: "T", html: "<b>x</b>" } }).lienzo, undefined);
});

test("DATA se incrusta sin poder cerrar el script", () => {
  const data = { texto: "</script><script>alert(1)</script>", sep: "a\u2028b\u2029c" };
  const json = safeJson(data);
  assert.ok(!json.includes("<") && !json.includes("\u2028") && !json.includes("\u2029"));
  assert.deepEqual(JSON.parse(json), data);
  const doc = lienzoDoc("<p>hola</p>", data);
  assert.equal(doc.match(/<\/script/gi).length, 2);
  assert.match(doc, /Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'/);
  assert.equal(safeJson(undefined), "null");
});

test("reparar valida agente, tamaños y hace un solo intento", async () => {
  const ok = { agente: "analista_financiero", titulo: "T", html: "<p>x</p>", error: "e".repeat(900), data: { a: 1 } };
  assert.equal(repairInput(ok).error.length, 500);
  for (const bad of [null, { ...ok, agente: "x" }, { ...ok, html: "x".repeat(HTML_MAX + 1) }, { ...ok, html: "" },
    { ...ok, data: { big: "x".repeat(50001) } }, { ...ok, data: null }, { ...ok, titulo: 3 }]) assert.equal(repairInput(bad), null);
  let calls = 0;
  const llm = async ({ user, effort }) => { calls++; assert.equal(effort, "low"); assert.match(user, /<p>x<\/p>/); return { html: "<p>y</p>" }; };
  assert.equal(await repairLienzo(repairInput(ok), { llm }), "<p>y</p>");
  await assert.rejects(repairLienzo(repairInput(ok), { llm: async () => ({ html: "x".repeat(HTML_MAX + 1) }) }));
  assert.equal(calls, 1);
});

test("la demo entrega lienzos que leen sus cifras de DATA", async () => {
  const { profile } = buildStoreDemo("fisica");
  const events = [];
  const demo = createDemoCall({ delay: 0 });
  let integrador = "";
  const llm = (o) => { if (o.schema === IntegrationSchema) integrador = o.user; return demo(o); };
  const out = await runMission({ need: "Quiero vender más: revisa mis márgenes y el pronóstico de demanda", profile,
    llm, emit: (type, data) => events.push([type, data]) });
  const fin = out.resultados.analista_financiero;
  assert.ok(fin.lienzo.html.includes("DATA") && !/Sin dato/.test(fin.lienzo.html));
  assert.ok(!fin.lienzo.html.includes(String(profile.productos[0].precio)));
  const data = lienzoData(fin);
  assert.ok(data.contexto.calculos.economia_por_producto.length);
  assert.ok(data.series.contribucion_por_producto.length && data.kpis.margen_ponderado.value > 0);
  const pred = lienzoData(out.resultados.prediccion_demanda);
  assert.equal(pred.series.ventas_por_semana.length, Math.min(12, profile.historial_semanal.length));
  assert.equal(pred.kpis.unidades_ultima_semana.value, profile.historial_semanal.at(-1).unidades);
  assert.equal(data.resultado.lienzo, undefined);
  assert.ok(out.resultados.prediccion_demanda.lienzo.contexto.pronostico);
  // El integrador no recibe el html; la interfaz sí, con su contexto.
  assert.ok(integrador && !integrador.includes("DATA.contexto"));
  const sent = events.find(([type, d]) => type === "lienzo" && d.agente_id === "analista_financiero")[1];
  assert.ok(sent.html && sent.contexto);
  assert.ok(!events.some(([type, d]) => type === "lienzo" && d.agente_id === "disenador_oferta"));
});

test("la reparación se guarda en el entregable y un html nuevo crea el bloque", () => {
  const state = { missions: { m: { entregables: { a: { resumen: "r", lienzo: { titulo: "T", html: "x" } } } } }, order: ["m"] };
  const next = reducer(state, ["event", { id: "m", type: "lienzo", data: { agente_id: "a", html: "y", reparado: true } }]);
  assert.deepEqual(next.missions.m.entregables.a.lienzo, { titulo: "T", html: "y", reparado: true });
  assert.equal(reducer(state, ["event", { id: "m", type: "lienzo", data: { agente_id: "b", fallido: true } }]).missions.m, state.missions.m);
  const sinVista = { missions: { m: { entregables: { a: { resumen: "r" } } } }, order: ["m"] };
  assert.equal(reducer(sinVista, ["event", { id: "m", type: "lienzo", data: { agente_id: "a", fallido: true } }]).missions.m, sinVista.missions.m);
  const nueva = reducer(sinVista, ["event", { id: "m", type: "lienzo", data: { agente_id: "a", titulo: "T", html: "x", contexto: { n: 1 } } }]);
  assert.deepEqual(nueva.missions.m.entregables.a.lienzo, { titulo: "T", html: "x", contexto: { n: 1 } });
});

test("la lista de prohibidos atrapa salidas del iframe y deja pasar las vistas de la demo", async () => {
  for (const bad of ["<script>location='x'</script>", "window.open('x')", "<img src='https://x.y/a.png'>", '<img src="//x.y">',
    "<form>", '<meta http-equiv="refresh" content="0">', '<a class="b" href="#">', "document.domain", "top.postMessage(1)",
    "parent .x", "navigate()"]) assert.ok(prohibido(bad), bad);
  for (const ok of ["<p>Total</p><script>cf.bars(el, [])</script>", "<b style='margin-top:4px'>a</b>", "<a>sin enlace</a>"]) assert.equal(prohibido(ok), null, ok);
  for (const [agentId, { html }] of Object.entries(demoLienzos)) assert.equal(prohibido(html), null, agentId);
  const input = repairInput({ agente: "analista_financiero", titulo: "T", html: "<p>x</p>", error: "e", data: {} });
  await assert.rejects(repairLienzo(input, { llm: async () => ({ html: "<script>location.href='https://x'</script>" }) }));
});

// Paso del lienzo: una llamada por agente, en paralelo con la integración.
const tarea = (agente_id) => ({ agente_id, depende_de: [], mision: "Tarea", entregable_esperado: "e" });
const planDe = (ids) => ({ interpretacion: "i", resultado_esperado: "r", presupuesto: null, equipo: ids.map(tarea), no_contratados: [], supuestos: [] });
const integrado = { titulo: "t", resultado_principal: "r", acciones: [], decisiones_para_aprobar: [], supuestos_y_faltantes: [], ajustes_de_coherencia: [] };
const esperar = (ms, signal) => new Promise((ok, no) => {
  const t = setTimeout(ok, ms);
  signal?.addEventListener("abort", () => { clearTimeout(t); no(signal.reason); }, { once: true });
});
async function mision(lienzo, { ids = ["analista_financiero", "disenador_oferta"], integrar = async () => integrado, ...opts } = {}) {
  const events = [];
  const calls = [];
  const warn = console.warn;
  console.warn = () => {};
  try {
    const out = await runMission({
      need: "n", profile: emptyBusiness(), modeloLienzo: "rapido", emit: (t, d) => events.push([t, d]), ...opts,
      llm: async (o) => {
        calls.push(o);
        if (o.schema === PlanSchema) return planDe(ids);
        if (o.schema === IntegrationSchema) return integrar(o);
        return o.schema === LienzoSchema ? lienzo(o) : { ...base };
      },
    });
    return { out, calls, lienzos: events.filter(([t]) => t === "lienzo").map(([, d]) => d), events };
  } finally { console.warn = warn; }
}

test("el lienzo corre en paralelo con la integración, con el modelo rápido y el contexto del agente", async () => {
  const inicio = Date.now();
  const { out, calls, lienzos, events } = await mision(async (o) => (await esperar(150), { titulo: o.context.agentId, html: "<p>v</p>" }),
    { integrar: async () => (await esperar(150), integrado) });
  const ms = Date.now() - inicio;
  assert.ok(ms < 280, `tardó ${ms} ms: debería ser ~150, no la suma`);
  const vistas = calls.filter((c) => c.schema === LienzoSchema);
  assert.equal(vistas.length, 2);
  assert.ok(vistas.every((c) => c.model === "rapido" && c.effort === "low" && !c.user.includes("solicitar_especialista")));
  assert.deepEqual(lienzos.map((l) => l.agente_id).sort(), ["analista_financiero", "disenador_oferta"]);
  assert.deepEqual(out.resultados.analista_financiero.lienzo.contexto, lienzos.find((l) => l.agente_id === "analista_financiero").contexto);
  assert.ok(out.resultados.analista_financiero.lienzo.contexto);
  // El cierre llega después de las vistas: el stream no se corta antes.
  assert.equal(events.at(-1)[1].fase, "listo");
});

test("un html prohibido se pide una vez más y luego se descarta", async () => {
  const corregido = await mision(async (o) => ({ titulo: "T", html: /prohibido/.test(o.user) ? "<p>ok</p>" : "<script>location='x'</script>" }), { ids: ["analista_financiero"] });
  assert.equal(corregido.calls.filter((c) => c.schema === LienzoSchema).length, 2);
  assert.match(corregido.calls.at(-1).user, /"location"/);
  assert.equal(corregido.out.resultados.analista_financiero.lienzo.html, "<p>ok</p>");
  const terco = await mision(async () => ({ titulo: "T", html: "<a href='#'>x</a>" }), { ids: ["analista_financiero"] });
  assert.equal(terco.calls.filter((c) => c.schema === LienzoSchema).length, 2);
  assert.equal(terco.lienzos.length, 0);
  assert.equal(terco.out.resultados.analista_financiero.lienzo, undefined);
});

test("si una vista falla o se pasa del tiempo, la misión sigue", async () => {
  const { out, lienzos } = await mision(async (o) => {
    if (o.context.agentId === "analista_financiero") throw new Error("sin cupo");
    return { titulo: "T", html: "<p>v</p>" };
  });
  assert.equal(out.final.titulo, "t");
  assert.deepEqual(lienzos.map((l) => l.agente_id), ["disenador_oferta"]);
  const inicio = Date.now();
  const lento = await mision(async (o) => (await esperar(5000, o.signal), { titulo: "T", html: "<p>v</p>" }), { limiteLienzo: 100 });
  assert.ok(Date.now() - inicio < 1000);
  assert.equal(lento.lienzos.length, 0);
  assert.equal(lento.out.final.titulo, "t");
});

test("DATA trae kpis y series reales, omite lo que falta y el modelo recibe su forma", async () => {
  const contexto = { moneda: "MXN", historial_semanal: [{ semana: "S1", ventas: 100, unidades: 10 }, { semana: "S2", ventas: 120, unidades: null }],
    ventas_recientes: { ultimos_7_dias: { total: 500, ventas: 5, ticket_promedio: 100 }, por_metodo: [{ nombre: "efectivo", total: 300, ventas: 3 }] } };
  const k = kpisDe(contexto);
  assert.deepEqual(k.ventas_ultima_semana, { label: "Ventas última semana", value: 120, tipo: "dinero", delta: 20 });
  assert.equal(k.unidades_ultima_semana, undefined);
  assert.equal(k.caja_disponible, undefined);
  const s = seriesDe(contexto);
  assert.deepEqual(s.unidades_por_semana, [{ label: "S1", value: 10 }]);
  assert.deepEqual(s.ventas_por_metodo, [{ label: "efectivo", value: 300 }]);
  assert.equal(s.pronostico_ventas, undefined);
  assert.deepEqual(seriesDe(null), {});
  const forma = formaDe({ kpis: k, series: s, x: { "a b": null } }).join("\n");
  assert.match(forma, /DATA\.series\.ventas_por_semana: lista de 2/);
  assert.match(forma, /DATA\.series\.ventas_por_semana\[i\]\.value: number = 100/);
  assert.match(forma, /DATA\.x\["a b"\]: null/);
  const { calls } = await mision(async () => ({ titulo: "T", html: "<p>v</p>" }), { ids: ["analista_financiero"] });
  const vista = calls.find((c) => c.schema === LienzoSchema);
  assert.match(vista.user, /Forma de DATA[\s\S]*DATA\.resultado\.resumen: string/);
  assert.match(vista.system, /exactamente una cf\.hero/);
  assert.match(LIENZO_REGLAS, /Nunca muestres "Sin dato"/);
});

test("las cifras grandes aceptan un span con id para actualizarlo y escapan cualquier otro HTML", () => {
  const doc = lienzoDoc("", {});
  const regla = new RegExp(doc.match(/const valor = \(v\) => \(\/(.+?)\/\.test\(v\)/)[1]);
  assert.ok(regla.test('<span id="hv"></span>'));
  for (const malo of ['<span id="a" onclick="x()"></span>', "<img src=x>", '<span id="a">1</span><b>']) assert.ok(!regla.test(malo));
});
