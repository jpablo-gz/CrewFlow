import { lazy, Suspense, useState } from "react";
import { X } from "lucide-react";
import { Empty, Page } from "../components/ui.jsx";
import { ResultBody } from "../components/MissionViews.jsx";
import { byId, statusKey, STATUS_LABEL } from "../lib/agents.js";
import { effective } from "../lib/store.js";
import { href } from "../lib/router.js";
const FlowCanvas = lazy(() => import("../components/FlowCanvas.jsx"));

export default function MissionDetail({ m, onRetry }) {
  const [selected, setSelected] = useState(null);
  const [hovered, setHovered] = useState(null);
  if (!m)
    return (
      <Page>
        <Empty
          title="No encontramos esta misión"
          action={
            <a className="btn primary" href={href("/misiones")}>
              Ver misiones
            </a>
          }
        />
      </Page>
    );
  const view = { ...m, ...effective(m) };
  const id = hovered || selected;
  const task = m.team.find((entry) => entry.agente_id === id);
  const output = m.entregables[id];
  const title =
    id === "contratista"
      ? "Contratista"
      : id === "resultado"
        ? "Resultado integrado"
        : byId[id]?.nombre;
  const summary =
    id === "contratista"
      ? m.plan?.interpretacion ||
        "Revisando el negocio y eligiendo especialistas."
      : id === "resultado"
        ? m.final?.titulo || "El Contratista reunirá los resultados del equipo."
        : output?.resumen ||
          (view.estados[id] === "Activo"
            ? "Realizando la tarea asignada."
            : "La tarea comenzará cuando estén listos sus insumos.");
  return (
    <Page className="missionWorkspace">
      <section className="missionRequest" aria-labelledby="request-title">
        <h2 id="request-title" className="missionSectionTitle">Petición</h2>
        <p className="card missionPrompt">{m.need}</p>
      </section>
      <section className="missionProcess" aria-labelledby="diagram-title">
        <h2 id="diagram-title" className="missionSectionTitle">Diagrama</h2>
        <div className="missionDiagram">
          <Suspense fallback={<p role="status">Cargando el diagrama…</p>}>
            <FlowCanvas
              team={m.team}
              estados={view.estados}
              contractor={view.contractor}
              final={m.final}
              hasPlan={!!m.plan}
              selected={selected}
              onSelect={(next) => {
                setSelected(next === selected ? null : next);
                setHovered(null);
              }}
              onHover={setHovered}
            />
          </Suspense>
          {id && (
            <aside className="diagramSummary" aria-live="polite">
              <div>
                <strong>{title}</strong>
                <button
                  onClick={() => {
                    setSelected(null);
                    setHovered(null);
                  }}
                  aria-label="Cerrar resumen"
                >
                  <X size={15} />
                </button>
              </div>
              <p>{summary}</p>
              {task && <small>{STATUS_LABEL[statusKey(view.estados[id])]}</small>}
            </aside>
          )}
          {["error", "canceled"].includes(m.phase) && (
            <div className="diagramError" role="alert">
              <p>
                {m.messages.filter((message) => message.role === "error").at(-1)
                  ?.text ||
                  "La misión se interrumpió. Los resultados recibidos se conservaron."}
              </p>
              <button className="btn ghost sm" onClick={() => onRetry(m)}>
                Reintentar petición
              </button>
            </div>
          )}
        </div>
      </section>
      {m.final && m.phase === "done" && view.contractor === "listo" && (
        <section className="missionResult" aria-labelledby="final-deliverable-title">
          <h2 id="final-deliverable-title" className="missionSectionTitle">Entregable final</h2>
          <article className="card missionOutput">
            <h3>{m.final.titulo}</h3>
            <ResultBody state={view} />
          </article>
        </section>
      )}
    </Page>
  );
}
