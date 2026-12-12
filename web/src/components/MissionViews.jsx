import { AgentIcon, Recorte } from "./ui.jsx";
// Vistas de detalle reutilizables: se usan en el panel del diagrama y en las páginas de Entregables.
import { useState } from "react";
import DataVisuals from "./DataVisuals.jsx";
import Md from "./Md.jsx";
import { X, ChevronDown, Check, RotateCcw, ExternalLink } from "lucide-react";
import {
  byId,
  COLORS,
  SHORT,
  statusKey,
  STATUS_LABEL,
} from "../lib/agents.js";
import { finalView } from "../lib/store.js";

export function Fold({ title, items, render = (x) => x, initialOpen = false }) {
  const [open, setOpen] = useState(initialOpen);
  if (!items?.length) return null;
  return (
    <div className={`fold ${open ? "open" : ""}`}>
      <button onClick={() => setOpen(!open)} aria-expanded={open}>
        {title} <span className="count">{items.length}</span>
        <ChevronDown size={14} />
      </button>
      {open && (
        <ul>
          {items.map((x, i) => (
            <li key={i}>{render(x)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const Source = (f) =>
  /^https?:\/\//.test(f.url) ? (
    <a href={f.url} target="_blank" rel="noopener noreferrer">
      {f.titulo} <ExternalLink size={11} /> <small>{f.fecha}</small>
    </a>
  ) : (
    <span>
      {f.titulo} <small>{f.fecha}</small>
    </span>
  );

// items: textos (clave prefix + i) o { key, text } de pendingApprovals.
export function Approvals({ items, approvals, onApprove, prefix, title = "Requiere tu aprobación" }) {
  if (!items?.length) return null;
  const rows = items.map((item, i) => ({ key: item.key ?? prefix + i, text: item.text ?? item }));
  const pending = rows.filter((r) => !approvals[r.key]);
  return (
    <div className="approvals">
      <div className="approvalsHead">
        <h4>{title}</h4>
        {pending.length > 1 && (
          <button className="btn ghost sm" onClick={() => pending.forEach((r) => onApprove(r.key, "ok"))} aria-label={`Aprobar todo: ${pending.length} decisiones`}>
            <Check size={14} /> Aprobar todo
          </button>
        )}
      </div>
      {rows.map(({ key, text: d }) => {
        const v = approvals[key];
        return (
          <div key={key} className={`approval ${v || ""}`}>
            <span><Recorte>{d}</Recorte></span>
            {v ? (
              <span className="verdict">
                {v === "ok" ? (
                  <>
                    <Check size={14} /> Aprobado
                  </>
                ) : (
                  <>
                    <RotateCcw size={13} /> Cambios
                  </>
                )}
              </span>
            ) : (
              <span className="btns">
                <button
                  className="yes"
                  onClick={() => onApprove(key, "ok")}
                  title="Aprobar"
                  aria-label={`Aprobar: ${d}`}
                >
                  <Check size={15} />
                </button>
                <button
                  className="no"
                  onClick={() => onApprove(key, "change")}
                  title="Pedir cambios"
                  aria-label={`Pedir cambios: ${d}`}
                >
                  <RotateCcw size={14} />
                </button>
              </span>
            )}
            {v && (
              <button
                className="btn ghost sm"
                onClick={() => onApprove(key, null)}
                aria-label={`Reabrir decisión: ${d}`}
              >
                Reabrir
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function AgentBody({ id, state, flat }) {
  const m = state.team.find((x) => x.agente_id === id);
  const d = state.entregables[id];
  const k = statusKey(state.estados[id]);
  const paused = state.plan?.no_contratados.find(
    (entry) => entry.agente_id === id,
  );
  const isWorking = k === "active" || k === "waiting";
  return (
    <>
      {m && <p className="mission">{m.mision}</p>}
      {m?.motivo && <p className="mission">{m.motivo}</p>}
      {k === "idle" && <p className="mission">{byId[id].proposito}</p>}
      {k === "paused" && (
        <p className="mission">
          {paused?.motivo || "No se necesita en esta misión."}
        </p>
      )}
      {k === "interrupted" && (
        <p className="mission">
          No se recibió un entregable antes de que se interrumpiera la misión.
        </p>
      )}
      {isWorking && !d && (
        <div className="skeleton">
          <i />
          <i />
          <i />
          <span>
            {k === "waiting"
              ? "Esperando resultados de " +
                (m?.depende_de || []).map((x) => SHORT[x]).join(" y ")
              : "Trabajando…"}
          </span>
        </div>
      )}
      {d && (
        <>
          <div className="summary">{d.resumen}</div>
          {d.entregable && (
            <details className="disclosure detailText">
              <summary>Ver entregable completo</summary>
              <Md>{d.entregable}</Md>
              {!d.error && <DataVisuals profile={state.profile} id={id} />}
            </details>
          )}
          <div className="folds">
            <Fold flat={flat} title="Supuestos" items={d.supuestos} />
            <Fold flat={flat} title="Datos usados" items={d.datos_usados} />
            <Fold
              flat={flat}
              title="Fuentes"
              items={d.fuentes}
              render={Source}
            />
            <Fold
              flat={flat}
              initialOpen
              title="Preguntas pendientes"
              items={d.preguntas_pendientes}
            />
          </div>
        </>
      )}
    </>
  );
}

export function ContractorBody({ state, flat }) {
  const p = state.plan;
  if (!p)
    return state.contractor === "interrumpido" ? (
      <p className="mission">
        La misión se interrumpió antes de formar el equipo.
      </p>
    ) : (
      <div className="skeleton">
        <i />
        <i />
        <span>Revisando tu negocio…</span>
      </div>
    );
  return (
    <>
      <p className="mission">{p.interpretacion}</p>
      <h4>Contratados</h4>
      <div className="pills">
        {state.team.map((m) => {
          return (
            <span
              key={m.agente_id}
              style={{ "--c": COLORS[m.agente_id] }}
              className={`pillA ${statusKey(state.estados[m.agente_id])}`}
            >
              <AgentIcon id={m.agente_id} size={24} working={state.estados[m.agente_id] === "Activo"} alt="" /> {SHORT[m.agente_id]}
            </span>
          );
        })}
      </div>
      <h4>En pausa</h4>
      <div className="paused">
        {p.no_contratados
          .filter((n) => !state.team.some((m) => m.agente_id === n.agente_id))
          .map((n) => {
            return (
              <div key={n.agente_id}>
                <AgentIcon id={n.agente_id} size={24} alt="" />
                <b>{SHORT[n.agente_id]}</b>
                <span>{n.motivo}</span>
              </div>
            );
          })}
      </div>
      <div className="folds">
        <Fold flat={flat} title="Supuestos" items={p.supuestos} />
      </div>
    </>
  );
}

// Respuesta en 5 segundos: conclusión, hasta 3 cifras, hasta 3 pasos y qué aprobar.
// El texto largo va en "Ver detalle", salvo que la pieza pedida sea el propio texto.
export function FinalCard({ m, onApprove, children }) {
  const f = m.final;
  const { cifras, acciones, avance } = finalView(f);
  const texto = <Md>{f.resultado_principal}</Md>;
  return (
    <article className="card missionOutput">
      <header className="finalHead">
        <div><Recorte as="h2" id="final-title">{f.titulo}</Recorte></div>
        {children}
      </header>
      {cifras.length > 0 && (
        <dl className="cifras">
          {cifras.map((c, i) => <div key={i}><dt>{c.etiqueta}</dt><dd>{c.valor}</dd></div>)}
        </dl>
      )}
      {avance && <p className="avance recorte">{avance}</p>}
      {f.es_pieza && texto}
      {acciones.length > 0 && (
        <ol className="steps" aria-label="Qué hacer">
          {acciones.map((a, i) => (
            <li key={i}><span className="n" aria-hidden="true">{i + 1}</span><span className="t"><Recorte>{a.accion}</Recorte></span><span className="w">{a.cuando}</span></li>
          ))}
        </ol>
      )}
      <Approvals items={f.decisiones_para_aprobar} approvals={m.approvals} onApprove={(k, v) => onApprove(m.id, k, v)} prefix="final-" />
      {!f.es_pieza && f.resultado_principal && <details className="disclosure detailText"><summary>Ver detalle</summary>{texto}</details>}
    </article>
  );
}

export function ResultBody({ state }) {
  const f = state.final;
  if (!f) return null;
  return <Md>{f.resultado_principal}</Md>;
}
