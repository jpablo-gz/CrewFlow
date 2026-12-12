import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { simulationTask } from "../../../src/demo-content.mjs";
import AgentPopover from "../components/AgentPopover.jsx";
import CrewStage, { CrewLoading } from "../components/CrewStage.jsx";
import Escuchar from "../components/Escuchar.jsx";
import Lienzo from "../components/Lienzo.jsx";
import TeamTalk from "../components/TeamTalk.jsx";
import { AgentIcon, contributorsOf, Empty, Page, Recorte } from "../components/ui.jsx";
import { FinalCard } from "../components/MissionViews.jsx";
import { Archivos, FueraDeCrewFlow } from "../components/ToolOutputs.jsx";
import { byId, CATALOG } from "../lib/agents.js";
import { effective, isStopped, missionFiles, teamLevels, toolUses } from "../lib/store.js";
import { href } from "../lib/router.js";
const loadCanvas = () => import("../components/FlowCanvas.jsx");
const FlowCanvas = lazy(loadCanvas);

// Todas las mascotas esperan; al llegar el plan se ve a quién eligió el Contratista.
function useChoosing(m) {
  const waiting = !!m && !m.plan && ["preparing", "running"].includes(m.phase);
  const [shown, setShown] = useState(waiting);
  useEffect(() => {
    if (waiting) {
      setShown(true);
      void loadCanvas().catch(() => {});
      return;
    }
    const timer = setTimeout(() => setShown(false), 1500);
    return () => clearTimeout(timer);
  }, [waiting]);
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

export default function MissionDetail({ m, onApprove, onRetry, onLienzo }) {
  const [selected, setSelected] = useState(null);
  const closePopover = useCallback(() => setSelected(null), []);
  const choosing = useChoosing(m);
  const view = useMemo(() => m && { ...m, ...effective(m) }, [m]);
  const [how, setHow] = useState(false);
  const lista = !!m?.final && m.phase === "done" && m.contractor === "listo";
  // Si terminó mientras se miraba más abajo, la respuesta queda a la vista.
  const antes = useRef(lista);
  useEffect(() => {
    if (lista && !antes.current) window.scrollTo(0, 0);
    antes.current = lista;
  }, [lista]);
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
  const id = selected?.id;
  const task = m.team.find((entry) => entry.agente_id === id);
  const output = m.entregables[id];
  const title =
    id === "contratista"
      ? "Contratista"
      : id === "resultado"
        ? "Resultado integrado"
        : byId[id]?.nombre;
  // Filas del diagrama en escritorio y en celular (tres por fila): de ahí sale su alto.
  const perLevel = {};
  for (const l of Object.values(teamLevels(m.team))) perLevel[l] = (perLevel[l] || 0) + 1;
  const counts = Object.values(perLevel);
  const size = {
    "--rows": Math.max(1, ...counts),
    "--vrows": 2 + Math.max(1, counts.reduce((sum, n) => sum + Math.ceil(n / 3), 0)),
  };
  const proceso = (
    <>
      <section className="missionRequest" aria-labelledby="request-title">
        <h2 id="request-title" className="missionSectionTitle">Petición</h2>
        <p className="card missionPrompt">{m.need}</p>
      </section>
      <section className="missionProcess" aria-labelledby="diagram-title">
        <div className="diagramHead">
          <h2 id="diagram-title" className="missionSectionTitle">Diagrama</h2>
          {m.phase === "running" && <Escuchar m={m} />}
        </div>
        <div className="missionDiagram" style={size}>
          <Suspense fallback={<CrewLoading>Cargando el diagrama…</CrewLoading>}>
            {choosing ? <ChoosingStage m={m} /> : <FlowCanvas
              mission={view}
              hasPlan={!!m.plan}
              selected={id}
              onSelect={(next, point) => setSelected(next ? { id: next, ...point } : null)}
            />}
          </Suspense>
        </div>
        {selected && <AgentPopover anchor={selected} title={title} task={task && (m.modo === "demo" ? simulationTask(id, m.need) : task.mision)}
          summary={(task && m.modo === "demo" ? null : output?.resumen) || (id === "contratista" ? m.plan?.interpretacion : id === "resultado" ? m.final?.titulo : output ? "" : "El resultado aparecerá al terminar esta tarea.")}
          tools={toolUses(m, id)} onClose={closePopover} />}
      </section>
    </>
  );
  const charla = <TeamTalk charla={m.charla} live={m.phase === "running"} />;
  const salidas = (
    <>
      <Archivos files={missionFiles(m)} />
      <FueraDeCrewFlow m={m} onApprove={onApprove} />
    </>
  );
  // Al terminar (o detenerse) manda la respuesta; el proceso queda a un clic.
  if (lista || isStopped(m))
    return (
      <Page className="missionWorkspace">
        {lista ? (
          <section className="missionResult" aria-labelledby="final-title">
            <FinalCard m={m} onApprove={onApprove}>
              <Escuchar m={m} />
              <CrewStage
                variant="row"
                className="celebrating"
                celebrate
                label="Especialistas participantes"
                lead={{ state: "done" }}
                cast={contributorsOf(m).map((t) => ({ id: t.agente_id, state: "done" }))}
                size={40}
              />
            </FinalCard>
            <Lienzo m={m} onLienzo={onLienzo} />
          </section>
        ) : (
          <section className="diagramError" aria-labelledby="stopped-title">
            <AgentIcon id="contratista" size={56} alt="" />
            <div>
              <Recorte as="h2" id="stopped-title">{m.need}</Recorte>
              <p role="alert">
                <Recorte lines={3}>
                  {m.messages.filter((message) => message.role === "error").at(-1)
                    ?.text ||
                    "La misión se interrumpió. Los resultados recibidos se conservaron."}
                </Recorte>
              </p>
            </div>
            <button className="btn ghost sm" onClick={() => onRetry(m)}>
              Reintentar petición
            </button>
          </section>
        )}
        {salidas}
        <details className="disclosure teamHow" onToggle={(e) => { setSelected(null); setHow(e.currentTarget.open); }}>
          <summary>Cómo lo hizo el equipo</summary>
          {/* React Flow necesita un tamaño real: se monta al abrir. */}
          {how && <>{proceso}{charla}</>}
        </details>
      </Page>
    );
  return (
    <Page className="missionWorkspace">
      {proceso}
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
      {salidas}
      {charla}
    </Page>
  );
}
