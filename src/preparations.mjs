import { randomUUID } from "node:crypto";
import { byId, catalog } from "./catalog.mjs";
import { sanitizePlan } from "./contractor.mjs";
// Snapshots kept server-side, so edited client payloads cannot change the prepared context.
const preparations = new Map();
export function rememberPreparation(data) {
  for (const [key, value] of preparations)
    if (value.expires < Date.now()) preparations.delete(key);
  if (preparations.size >= 200)
    throw new Error(
      "Hay demasiadas preparaciones pendientes. Intenta más tarde.",
    );
  const token = randomUUID();
  preparations.set(token, { ...data, expires: Date.now() + 60 * 60 * 1000 });
  return token;
}
export function consumePreparation(token, selected) {
  const saved = preparations.get(token);
  if (!saved || saved.expires < Date.now())
    throw new Error("La preparación venció. Prepara de nuevo la misión.");
  if (
    !Array.isArray(selected) ||
    !selected.length ||
    selected.length >= catalog.length ||
    selected.some((id) => !Object.hasOwn(byId, id)) ||
    new Set(selected).size !== selected.length
  )
    throw new Error("Selecciona entre uno y catorce especialistas distintos.");
  if (saved.agentId && (selected.length !== 1 || selected[0] !== saved.agentId))
    throw new Error("Esta tarea es individual.");
  const equipo = selected.map(
    (id) =>
      saved.plan.equipo.find((m) => m.agente_id === id) || {
        agente_id: id,
        mision: saved.need,
        entregable_esperado: byId[id].formato_resultado,
        depende_de: [],
      },
  );
  const plan = sanitizePlan({ ...saved.plan, equipo });
  preparations.delete(token);
  return { ...saved, plan };
}
