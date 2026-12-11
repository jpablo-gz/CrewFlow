import { useState } from "react";
import { ArrowRight } from "lucide-react";
import {
  AgentIcon,
  Empty,
  Page,
  PageHeader,
  StatusPill,
} from "../components/ui.jsx";
import { AREAS } from "../../../src/catalog.mjs";
import {
  CATALOG,
  COLORS,
  byId,
  statusKey,
  STATUS_LABEL,
} from "../lib/agents.js";
import { href } from "../lib/router.js";
import { useGesturePreference, setGesturePreference } from "../lib/motionPreference.js";
import { agentStatus, agentTasks, timeAgo } from "../lib/store.js";

export default function Team({ state }) {
  const preference = useGesturePreference();
  return (
    <Page>
      <PageHeader
        title="Equipo"
        actions={<label className="gesturePreference">Gestos
          <select value={preference} onChange={e => setGesturePreference(e.target.value)}>
            <option value="system">Según el sistema</option>
            <option value="on">Activados</option>
            <option value="off">Desactivados</option>
          </select>
        </label>}
        sub="15 sub-agentes especializados en tareas específicas para ayudarte en tu negocio"
      />
      <div className="areaGroups">
        {AREAS.map((area) => (
          <section
            key={area}
            className="areaGroup"
            style={{ "--n": CATALOG.filter((a) => a.area === area).length }}
          >
            <h2 className="areaTitle">{area}</h2>
            <div className="agentGrid">
              {CATALOG.filter((a) => a.area === area).map((a) => {
                const status = agentStatus(a.id, state);
                return <a
                  key={a.id}
                  className="agentCard card"
                  style={{ "--agent-color": COLORS[a.id] }}
                  href={href(`/equipo/${a.id}`)}
                >
                  <AgentIcon id={a.id} size={68} alt="" hover working={status.k === "active"} />
                  <span className="acMain">
                    <b>{a.nombre}</b>
                    <span>{a.proposito}</span>
                  </span>
                  {status.k !== "idle" && <StatusPill k={status.k}>{status.label}</StatusPill>}
                </a>;
              })}
            </div>
          </section>
        ))}
      </div>
    </Page>
  );
}

export function AgentDetail({ id, state, ready, onRun }) {
  const [task, setTask] = useState("");
  const a = byId[id];
  if (!a)
    return (
      <Page>
        <Empty
          title="Este especialista no existe"
          agent="investigador_mercado"
          action={
            <a className="btn primary" href={href("/equipo")}>
              Ver equipo
            </a>
          }
        />
      </Page>
    );
  const tasks = agentTasks(id, state);
  return (
    <Page>
      <PageHeader
        back={{ to: "/equipo", label: "Equipo" }}
        title={
          <span className="titleWithIcon">
            <AgentIcon id={id} size={76} introduce replay hover working={agentStatus(id, state).k === "active"} />
            {a.nombre}
          </span>
        }
        sub={
          <>
            <span className="areaLabel">{a.area}</span>
          </>
        }
      />
      <p className="lead">{a.proposito}</p>
      <form
        className="card"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && task.trim()) onRun(task.trim());
        }}
      >
        <h2>Trabajar con este especialista</h2>
        <label className="formField">
          Tarea
          <textarea
            value={task}
            maxLength={2000}
            onChange={(e) => setTask(e.target.value)}
            placeholder="Describe un trabajo concreto para este agente"
          />
        </label>
        <button className="btn primary" disabled={!ready || !task.trim()}>
          Preparar tarea individual
        </button>
        {!ready && (
          <p className="muted">
            Configura la IA o espera a que termine la misión en curso.
          </p>
        )}
      </form>

      <details className="disclosure">
        <summary>Capacidades y alcance</summary>
        <div className="infoGrid">
          <section className="card">
            <h2>Capacidades</h2>
            <ul className="checks">
              {a.capacidades.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </section>
          <section className="card">
            <h2>Herramientas</h2>
            <ul className="checks">
              {a.herramientas.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </section>
          <section className="card">
            <h2>Entrega</h2>
            <p>{a.formato_resultado}</p>
          </section>
          <section className="card">
            <h2>Límites</h2>
            <ul className="checks warn">
              {a.limites.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </section>
        </div>
      </details>

      <section>
        <div className="secHead">
          <h2>Tareas</h2>
          <span className="muted">{tasks.length}</span>
        </div>
        {!tasks.length ? (
          <Empty title="Sin tareas todavía" agent={id}>
            Cuando el Contratista lo contrate para una misión, sus tareas
            aparecerán aquí.
          </Empty>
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
                  <a
                    className="muted tlMission"
                    href={href(`/misiones/${mission.id}`)}
                  >
                    Misión: {mission.need}
                  </a>
                  {deliverable && !deliverable.error && (
                    <a
                      className="tlDeliv"
                      href={href(`/entregables/${mission.id}/${id}`)}
                    >
                      <span>{deliverable.resumen}</span>{" "}
                      <ArrowRight size={14} />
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
