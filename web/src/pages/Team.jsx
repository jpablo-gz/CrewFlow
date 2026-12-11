import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { AgentIcon, Empty, Page, PageHeader, StatusPill } from "../components/ui.jsx";
import { AREAS } from "../../../src/catalog.mjs";
import { CATALOG, byId, statusKey, STATUS_LABEL } from "../lib/agents.js";
import { href } from "../lib/router.js";
import { agentStatus, agentTasks, timeAgo } from "../lib/store.js";

export default function Team({ state }) {
  const statuses = Object.fromEntries(CATALOG.map((a) => [a.id, agentStatus(a.id, state)]));
  const count = (k) => Object.values(statuses).filter((s) => s.k === k).length;
  const summary = [count("active") && `${count("active")} trabajando`, count("approval") && `${count("approval")} esperando aprobación`, count("paused") && `${count("paused")} en pausa`].filter(Boolean).join(" · ");
  return (
    <Page>
      <PageHeader title="Equipo" sub={summary || `${CATALOG.length} especialistas, organizados por área. El Contratista activa solo a quienes hacen falta.`} />
      <div className="areaGroups">
      {AREAS.map((area) => (
        <section key={area} className="areaGroup" style={{ "--n": CATALOG.filter((a) => a.area === area).length }}>
          <h2 className="areaTitle">{area}</h2>
          <div className="agentGrid">
            {CATALOG.filter((a) => a.area === area).map((a) => {
              const s = statuses[a.id];
              return (
                <a key={a.id} className="agentCard card" href={href(`/equipo/${a.id}`)}>
                  <AgentIcon id={a.id} size={44} />
                  <span className="acMain">
                    <b>{a.nombre}</b>
                    <span>{a.proposito}</span>
                  </span>
                  <StatusPill k={s.k}>{s.label}</StatusPill>
                </a>
              );
            })}
          </div>
        </section>
      ))}
      </div>
    </Page>
  );
}

export function AgentDetail({ id, state, ready, onRun }) {
  const [task,setTask] = useState('');
  const a = byId[id];
  if (!a) return <Page><Empty title="Este especialista no existe" action={<a className="btn primary" href={href("/equipo")}>Ver equipo</a>} /></Page>;
  const s = agentStatus(id, state);
  const tasks = agentTasks(id, state);
  return (
    <Page>
      <PageHeader
        back={{ to: "/equipo", label: "Equipo" }}
        title={<span className="titleWithIcon"><AgentIcon id={id} size={48} />{a.nombre}</span>}
        sub={<><span className="areaLabel">{a.area}</span><StatusPill k={s.k}>{s.label}</StatusPill>{s.mission && <a className="inlineLink" href={href(`/misiones/${s.mission}`)}>Ver misión →</a>}</>}
      />
      <p className="lead">{a.proposito}</p>
      <form className="card" onSubmit={(e) => {e.preventDefault(); if(ready && task.trim()) onRun(task.trim());}}><h2>Trabajar con este especialista</h2><label className="formField">Tarea de prueba<textarea value={task} maxLength={2000} onChange={(e) => setTask(e.target.value)} placeholder="Describe un trabajo concreto para este agente" /></label><button className="btn primary" disabled={!ready || !task.trim()}>Preparar tarea individual</button>{!ready && <p className="muted">Configura la IA o espera a que termine la misión en curso.</p>}</form>

      <div className="infoGrid">
        <section className="card"><h2>Capacidades</h2><ul className="checks">{a.capacidades.map((c) => <li key={c}>{c}</li>)}</ul></section>
        <section className="card"><h2>Herramientas</h2><ul className="checks">{a.herramientas.map((c) => <li key={c}>{c}</li>)}</ul></section>
        <section className="card"><h2>Entrega</h2><p>{a.formato_resultado}</p></section>
        <section className="card"><h2>Límites</h2><ul className="checks warn">{a.limites.map((c) => <li key={c}>{c}</li>)}</ul></section>
      </div>

      <section>
        <div className="secHead"><h2>Tareas</h2><span className="muted">{tasks.length}</span></div>
        {!tasks.length ? (
          <Empty title="Sin tareas todavía">Cuando el Contratista lo contrate para una misión, sus tareas aparecerán aquí.</Empty>
        ) : (
          <ul className="taskList">
            {tasks.map(({ mission, task, deliverable, estado }) => {
              const k = statusKey(estado);
              return (
                <li key={mission.id} className="card">
                  <div className="tlTop">
                    <StatusPill k={k}>{STATUS_LABEL[k]}</StatusPill>
                    <span className="muted">{timeAgo(mission.createdAt)}</span>
                  </div>
                  <b>{task.mision}</b>
                  <a className="muted tlMission" href={href(`/misiones/${mission.id}`)}>Misión: {mission.need}</a>
                  {deliverable && !deliverable.error && (
                    <a className="tlDeliv" href={href(`/entregables/${mission.id}/${id}`)}>
                      <span>{deliverable.resumen}</span> <ArrowRight size={14} />
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Page>
  );
}
