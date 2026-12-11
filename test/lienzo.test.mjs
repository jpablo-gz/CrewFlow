import { test } from "node:test";
import assert from "node:assert/strict";
import { DeliverableSchema, IntegrationSchema } from "../src/schemas.mjs";
import { repairInput, repairLienzo, HTML_MAX, prohibido } from "../src/lienzo.mjs";
import { simulationDeliverable } from "../src/demo-content.mjs";
import { runMission } from "../src/contractor.mjs";
import { createDemoCall } from "../src/demo.mjs";
import { safeJson, lienzoDoc, lienzoData } from "../web/src/lib/lienzo.js";
import { reducer } from "../web/src/lib/store.js";
import { buildStoreDemo } from "../web/src/lib/storeDemos.js";

const base = {
  resumen: "r", entregable: "e", datos_usados: [], supuestos: [], fuentes: [], preguntas_pendientes: [],
  decisiones_para_aprobar: [], solicitar_especialista: { agente_id: "ninguno", motivo: "", mision: "" },
};

test("el entregable acepta u omite el lienzo", () => {
  assert.equal(DeliverableSchema.parse(base).lienzo, undefined);
  assert.deepEqual(DeliverableSchema.parse({ ...base, lienzo: { titulo: "T", html: "<b>x</b>" } }).lienzo, { titulo: "T", html: "<b>x</b>" });
  assert.throws(() => DeliverableSchema.parse({ ...base, lienzo: { titulo: "T" } }));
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
  assert.ok(fin.lienzo.html.includes("DATA.contexto"));
  assert.ok(!fin.lienzo.html.includes(String(profile.productos[0].precio)));
  const data = lienzoData(fin);
  assert.ok(data.contexto.calculos.economia_por_producto.length);
  assert.equal(data.resultado.lienzo, undefined);
  assert.ok(out.resultados.prediccion_demanda.lienzo.contexto.pronostico);
  // El integrador no recibe el html; la interfaz sí, con su contexto.
  assert.ok(integrador && !integrador.includes("DATA.contexto"));
  const sent = events.find(([type, d]) => type === "entregable" && d.agente_id === "analista_financiero")[1];
  assert.ok(sent.lienzo.contexto);
});

test("la reparación se guarda en el entregable", () => {
  const state = { missions: { m: { entregables: { a: { resumen: "r", lienzo: { titulo: "T", html: "x" } } } } }, order: ["m"] };
  const next = reducer(state, ["event", { id: "m", type: "lienzo", data: { agente_id: "a", html: "y", reparado: true } }]);
  assert.deepEqual(next.missions.m.entregables.a.lienzo, { titulo: "T", html: "y", reparado: true });
  assert.equal(reducer(state, ["event", { id: "m", type: "lienzo", data: { agente_id: "b", fallido: true } }]).missions.m, state.missions.m);
});

test("la lista de prohibidos atrapa salidas del iframe y deja pasar las vistas de la demo", async () => {
  for (const bad of ["<script>location='x'</script>", "window.open('x')", "<img src='https://x.y/a.png'>", '<img src="//x.y">',
    "<form>", '<meta http-equiv="refresh" content="0">', '<a class="b" href="#">', "document.domain", "top.postMessage(1)",
    "parent .x", "navigate()"]) assert.ok(prohibido(bad), bad);
  for (const ok of ["<p>Total</p><script>cf.bars(el, [])</script>", "<b style='margin-top:4px'>a</b>", "<a>sin enlace</a>"]) assert.equal(prohibido(ok), null, ok);
  for (const agentId of ["analista_financiero", "planificador_operaciones", "prediccion_demanda"])
    assert.equal(prohibido(simulationDeliverable({ agentId, need: "x", profile: {} }).lienzo.html), null, agentId);
  const input = repairInput({ agente: "analista_financiero", titulo: "T", html: "<p>x</p>", error: "e", data: {} });
  await assert.rejects(repairLienzo(input, { llm: async () => ({ html: "<script>location.href='https://x'</script>" }) }));
});
