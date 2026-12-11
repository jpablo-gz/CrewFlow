import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import CrewStage, { CrewLoading } from "../components/CrewStage.jsx";
import TeamTalk from "../components/TeamTalk.jsx";
import { AgentIcon, contributorsOf, Empty, Page } from "../components/ui.jsx";
import { ResultBody } from "../components/MissionViews.jsx";
import { byId, CATALOG, statusKey, STATUS_LABEL } from "../lib/agents.js";
import { agentBubble, consulted, effective, teamLevels } from "../lib/store.js";
import { href } from "../lib/router.js";
import { useGesturesEnabled } from "../lib/motionPreference.js";
const loadCanvas = () => import("../components/FlowCanvas.jsx");
const FlowCanvas = lazy(loadCanvas);

// Todas las mascotas esperan; al llegar el plan se ve a quién eligió el Contratista.
function useChoosing(m) {
  const waiting = !!m && !m.plan && ["preparing", "running"].includes(m.phase);
  const moving = useGesturesEnabled();
  const [shown, setShown] = useState(waiting);
  useEffect(() => {
    if (waiting) {
      setShown(true);
      void loadCanvas().catch(() => {});
      return;
    }
    const timer = setTimeout(() => setShown(false), moving ? 1500 : 0);
    return () => clearTimeout(timer);
  }, [waiting, moving]);
  return shown && (waiting || !!m?.plan);
}

function ChoosingStage({ m }) {
  return (
    <CrewStage
      className="choosing"
      label="El Contratista elige a tu equipo"
      lead={{ state: m.plan ? "done" : "active", says: m.plan ? "Este es tu equipo" : "Reviso tu negocio para elegir a tu equipo" }}
      cast={CATALOG.map(({ id }) => ({
        id,
        state: !m.plan ? "idle" : m.team.some((t) => t.agente_id === id) ? "chosen" : "away",
      }))}
      size={52}
    />
  );
}

export default function MissionDetail({ m, onRetry }) {
  const [selected, setSelected] = useState(null);
  const [hovered, setHovered] = useState(null);
  const choosing = useChoosing(m);
  const view = useMemo(() => m && { ...m, ...effective(m) }, [m]);
  if (!m)
    return (
      <Page>
        <Empty
          title="No encontramos esta misión"
          agent="investigador_mercado"
          action={
            <a className="btn primary" href={href("/misiones")}>
              Ver misiones
            </a>
          }
        />
      </Page>
    );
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
  // Filas del diagrama en escritorio y en celular (tres por fila): de ahí sale su alto.
  const perLevel = {};
  for (const l of Object.values(teamLevels(m.team))) perLevel[l] = (perLevel[l] || 0) + 1;
  const counts = Object.values(perLevel);
  const size = {
    "--rows": Math.max(1, ...counts),
    "--vrows": 2 + Math.max(1, counts.reduce((sum, n) => sum + Math.ceil(n / 3), 0)),
  };
  const working = m.team.filter((t) => view.estados[t.agente_id] === "Activo");
  return (
    <Page className="missionWorkspace">
      <section className="missionRequest" aria-labelledby="request-title">
        <h2 id="request-title" className="missionSectionTitle">Petición</h2>
        <p className="card missionPrompt">{m.need}</p>
      </section>
      <section className="missionProcess" aria-labelledby="diagram-title">
        <h2 id="diagram-title" className="missionSectionTitle">Diagrama</h2>
        <div className="missionDiagram" style={size}>
          <Suspense fallback={<CrewLoading>Cargando el diagrama…</CrewLoading>}>
            {choosing ? <ChoosingStage m={m} /> : <FlowCanvas
              mission={view}
              hasPlan={!!m.plan}
              selected={selected}
              onSelect={(next) => {
                setSelected(next === selected ? null : next);
                setHovered(null);
              }}
              onHover={setHovered}
            />}
          </Suspense>
        </div>
        <aside className="diagramSummary below" aria-live="polite">
          {id ? (
            <>
              {id !== "resultado" && <AgentIcon id={id} size={48} working={view.estados[id] === "Activo"} alt="" />}
              <div>
                <strong>{title}</strong> {task && <small>{STATUS_LABEL[statusKey(view.estados[id])]}</small>}
                <p>{summary}</p>
                {m.documentos?.[id]?.length > 0 && <small>{consulted(m.documentos[id])}</small>}
              </div>
              {selected && (
                <button
                  onClick={() => {
                    setSelected(null);
                    setHovered(null);
                  }}
                  className="iconButton"
                  aria-label="Cerrar resumen"
                >
                  <X size={15} />
                </button>
              )}
            </>
          ) : (
            <div>
              <p>Elige a un agente para ver qué hace.</p>
              {working.length > 0 && (
                <ul className="nowList">
                  {working.map((t) => (
                    <li key={t.agente_id}>
                      <AgentIcon id={t.agente_id} size={36} alt="" />
                      <span>{agentBubble(view, t.agente_id)?.text || t.mision}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </aside>
          {["error", "canceled"].includes(m.phase) && (
            <div className="diagramError" role="alert">
              <AgentIcon id="contratista" size={56} alt="" />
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
      </section>
      {view.contractor === "integrando" && m.phase === "running" && (
        <section className="card huddle" aria-label="El equipo se reúne">
          <CrewStage
            variant="row"
            gather
            label="El equipo se reúne con el Contratista"
            lead={{ state: "active", says: "Junto el trabajo de todos" }}
            cast={contributorsOf(m).map((t) => ({ id: t.agente_id, state: "done" }))}
          />
          <p role="status">El equipo se reúne con el Contratista para armar tu entregable.</p>
        </section>
      )}
      {m.final && m.phase === "done" && view.contractor === "listo" && (
        <section className="missionResult" aria-labelledby="final-deliverable-title">
          <h2 id="final-deliverable-title" className="missionSectionTitle">Entregable final</h2>
          <article className="card missionOutput">
            <CrewStage
              variant="row"
              className="celebrating"
              celebrate
              label="Especialistas participantes"
              lead={{ state: "done" }}
              cast={contributorsOf(m).map((t) => ({ id: t.agente_id, state: "done" }))}
              size={56}
            />
            <h3>{m.final.titulo}</h3>
            <ResultBody state={view} />
          </article>
        </section>
      )}
      <TeamTalk charla={m.charla} live={m.phase === "running"} />
    </Page>
  );
}
