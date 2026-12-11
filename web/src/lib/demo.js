import { BusinessSchema, hasBusinessBasics } from "../../../src/business.mjs";
import { byId } from "../../../src/catalog.mjs";
import { runMission } from "../../../src/contractor.mjs";
import { demoCall } from "../../../src/demo.mjs";

// Usa el mismo coordinador que el servidor. No llama a servicios externos.
export async function runBrowserDemo(input, emit, signal) {
  signal?.throwIfAborted();
  const profile = BusinessSchema.parse(input.profile);
  const need = typeof input.need === "string" ? input.need.trim() : "";
  if (!hasBusinessBasics(profile) || !need || need.length > 2000 ||
      (input.agentId && !Object.hasOwn(byId, input.agentId))) {
    throw new Error("Revisa la petición y los datos del negocio.");
  }
  const agent = byId[input.agentId];
  const approvedPlan = agent ? {
    interpretacion: need,
    resultado_esperado: agent.formato_resultado,
    presupuesto: null,
    equipo: [{ agente_id: agent.id, mision: need, entregable_esperado: agent.formato_resultado, depende_de: [] }],
    no_contratados: [],
    supuestos: [],
  } : undefined;
  emit("execution_mode", { modo: "demo", simulationVersion: 2 });
  await runMission({ need, profile, approvedPlan, solo: !!agent, llm: demoCall, emit, signal });
}
