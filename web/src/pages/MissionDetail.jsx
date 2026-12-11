import Preparation from "../components/Preparation.jsx";
import { lazy, Suspense, useState } from "react";
import {
  ArrowRight,
  Check,
  Compass,
  RotateCcw,
  Square,
  Sparkles,
} from "lucide-react";
import {
  AgentIcon,
  AgentTag,
  Empty,
  Page,
  PageHeader,
  ProgressBar,
  StatusPill,
} from "../components/ui.jsx";
import { byId, SHORT, statusKey, STATUS_LABEL } from "../lib/agents.js";
import { href } from "../lib/router.js";
import {
  MISSION_STATUS,
  effective,
  pendingApprovals,
  progress,
  timeAgo,
} from "../lib/store.js";

const FlowCanvas = lazy(() => import("../components/FlowCanvas.jsx"));
const Drawer = lazy(() => import("../components/Drawer.jsx"));

const PHASE = {
  analizando: "Armando el equipo…",
  coordinando: "Los especialistas están trabajando…",
  integrando: "Integrando resultados…",
};
const clock = (t) =>
  t
    ? new Date(t).toLocaleTimeString("es-MX", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

export default function MissionDetail({
  m,
  onCancel,
  onApprove,
  onPrepare,
  onExecute,
  onRevise,
  ready,
}) {
  const [selected, setSelected] = useState(null);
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

  const { estados, contractor } = effective(m);
  const st = MISSION_STATUS[m.phase];
  const running = ["running", "preparing"].includes(m.phase);
  const done = m.team.filter(
    (t) => estados[t.agente_id] === "Completado",
  ).length;
  const pend = pendingApprovals(m);
  const view = { ...m, estados, contractor };

  return (
    <Page className="missionPage">
      <PageHeader
        back={{ to: "/misiones", label: "Misiones" }}
        title={m.need}
        sub={
          <>
            <StatusPill k={st.k}>{st.label}</StatusPill>
            <span className="muted">Encargada {timeAgo(m.createdAt)}</span>
          </>
        }
        actions={
          <>
            {running && (
              <button className="btn ghost" onClick={() => onCancel(m.id)}>
                <Square size={12} fill="currentColor" /> Cancelar misión
              </button>
            )}
            {m.final && (
              <a
                className="btn primary"
                href={href(`/entregables/${m.id}/resultado`)}
              >
                Ver propuesta <ArrowRight size={15} />
              </a>
            )}
          </>
        }
      />

      {m.revisionOf && (
        <a className="inlineLink" href={href(`/misiones/${m.revisionOf}`)}>
          Consultar versión anterior
        </a>
      )}
      <Preparation
        key={m.phase + (m.token || "")}
        m={m}
        onPrepare={onPrepare}
        onExecute={onExecute}
        onRevise={onRevise}
        ready={ready}
      />
      {/* Progreso */}
      <section className="card progressCard">
        <div className="pcTop">
          <span className="who">
            <AgentIcon id="contratista" size={30} />
          </span>
          <p>
            {m.plan?.interpretacion ||
              (running
                ? PHASE[contractor] || "Revisando tu negocio…"
                : "La misión se detuvo antes de formar el equipo.")}
          </p>
        </div>
        <ProgressBar value={progress(m)} k={st.k} />
        <div className="pcStats">
          <span>
            <b>{done}</b>/{m.team.length || "–"} tareas
          </span>
          <span>
            <b>{Object.keys(m.entregables).length + (m.final ? 1 : 0)}</b>{" "}
            entregables
          </span>
          <span>
            <b>{pend.length}</b> por aprobar
          </span>
          {running && PHASE[contractor] && (
            <span className="live">{PHASE[contractor]}</span>
          )}
        </div>
      </section>

      {/* Flujo */}
      {m.team.length > 1 && (
        <details className="card diagramCard disclosure">
          <summary>Ver dependencias del equipo</summary>
          <div className="diagramBox">
            <Suspense
              fallback={
                <p role="status" className="muted">
                  Cargando el diagrama…
                </p>
              }
            >
              <FlowCanvas
                team={m.team}
                estados={estados}
                contractor={contractor}
                final={m.final}
                hasPlan={!!m.plan}
                selected={selected}
                onSelect={setSelected}
              />
            </Suspense>
          </div>
        </details>
      )}

      <div className="detailGrid">
        {/* Agentes asignados */}
        <section className="card">
          <div className="secHead">
            <h2>Agentes asignados</h2>
            <span className="muted">{m.team.length}</span>
          </div>
          {!m.team.length && (
            <p className="muted">
              {running
                ? "El Contratista está eligiendo al equipo…"
                : "Sin agentes asignados."}
            </p>
          )}
          <ul className="assignees">
            {m.team.map((t) => {
              const k = statusKey(estados[t.agente_id]);
              return (
                <li key={t.agente_id}>
                  <button onClick={() => setSelected(t.agente_id)}>
                    <AgentIcon id={t.agente_id} size={36} />
                    <span className="aMain">
                      <b>
                        {byId[t.agente_id].nombre}
                        {t.refuerzo && <em className="tagExtra">Refuerzo</em>}
                      </b>
                      <span>{t.mision}</span>
                      {t.depende_de?.length > 0 && (
                        <small>
                          Depende de{" "}
                          {t.depende_de.map((d) => SHORT[d]).join(" y ")}
                        </small>
                      )}
                    </span>
                    <StatusPill k={k}>{STATUS_LABEL[k]}</StatusPill>
                  </button>
                </li>
              );
            })}
          </ul>
          {m.plan?.no_contratados?.length > 0 && (
            <div className="pausedRow">
              <span className="muted">En pausa:</span>
              {m.plan.no_contratados
                .filter((n) => !m.team.some((t) => t.agente_id === n.agente_id))
                .map((n) => (
                  <span key={n.agente_id} title={n.motivo}>
                    <AgentTag id={n.agente_id} small />
                  </span>
                ))}
            </div>
          )}
        </section>

        {/* Actividad */}
        <details className="card disclosure">
          <summary>Ver actividad de la misión</summary>
          <ol className="activity" aria-live="polite">
            {m.messages.map((x, i) => (
              <li key={i} className={x.role}>
                <span className="aDot">
                  {x.role === "contratista" ? (
                    <AgentIcon id="contratista" size={24} />
                  ) : x.agent ? (
                    <AgentIcon id={x.agent} size={20} />
                  ) : null}
                </span>
                <span className="aText">
                  {x.role === "user" ? (
                    <>
                      <b>Tú</b> {x.text}
                    </>
                  ) : x.role === "contratista" ? (
                    <>
                      <b>Contratista</b> {x.text}
                    </>
                  ) : (
                    x.text
                  )}
                  {x.action && (
                    <a
                      className="inlineLink"
                      href={href(`/entregables/${m.id}/resultado`)}
                    >
                      Ver propuesta →
                    </a>
                  )}
                </span>
                <time>{clock(x.at)}</time>
              </li>
            ))}
            {running && PHASE[contractor] && (
              <li className="typing">
                <span className="aDot">
                  <span className="dots">
                    <i />
                    <i />
                    <i />
                  </span>
                </span>
                <span className="aText muted">{PHASE[contractor]}</span>
              </li>
            )}
          </ol>
        </details>
      </div>

      {/* Aprobaciones pendientes */}
      {pend.length > 0 && (
        <section className="card">
          <div className="secHead">
            <h2>Requiere tu aprobación</h2>
            <span className="muted">{pend.length}</span>
          </div>
          <div className="approvals">
            {pend.map((p) => (
              <div key={p.key} className="approval">
                <span>
                  {p.text}{" "}
                  <small className="muted">
                    · {p.source === "resultado" ? "Propuesta" : SHORT[p.source]}
                  </small>
                </span>
                <span className="btns">
                  <button
                    className="yes"
                    onClick={() => onApprove(m.id, p.key, "ok")}
                    aria-label={`Aprobar: ${p.text}`}
                  >
                    <Check size={15} />
                  </button>
                  <button
                    className="no"
                    onClick={() => onApprove(m.id, p.key, "change")}
                    aria-label={`Marcar para cambios: ${p.text}`}
                  >
                    <RotateCcw size={14} />
                  </button>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Entregables */}
      <section>
        <div className="secHead">
          <h2>Entregables</h2>
        </div>
        {!m.final && !Object.keys(m.entregables).length && (
          <p className="muted">
            Aparecerán aquí cuando cada especialista termine.
          </p>
        )}
        <div className="delivGrid">
          {m.final && (
            <a
              className="delivCard card featured"
              href={href(`/entregables/${m.id}/resultado`)}
            >
              <span className="dcTag">
                <Sparkles size={14} /> Propuesta integrada
              </span>
              <h3>{m.final.titulo}</h3>
              <span className="more">
                Abrir <ArrowRight size={14} />
              </span>
            </a>
          )}
          {m.team
            .filter((t) => m.entregables[t.agente_id])
            .map((t) => {
              const d = m.entregables[t.agente_id];
              return (
                <a
                  key={t.agente_id}
                  className={`delivCard card ${d.error ? "err" : ""}`}
                  href={href(`/entregables/${m.id}/${t.agente_id}`)}
                >
                  <AgentTag id={t.agente_id} small />
                  <p>{d.resumen}</p>
                  <span className="more">
                    Abrir <ArrowRight size={14} />
                  </span>
                </a>
              );
            })}
        </div>
      </section>

      {selected && (
        <Suspense fallback={null}>
          <Drawer
            id={selected}
            onClose={() => setSelected(null)}
            state={view}
            approvals={m.approvals}
            onApprove={(k, v) => onApprove(m.id, k, v)}
          />
        </Suspense>
      )}
    </Page>
  );
}
