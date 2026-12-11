// Vistas de detalle reutilizables: se usan en el panel del diagrama y en las páginas de Entregables.
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import DataVisuals from "./DataVisuals.jsx";
import Md from "./Md.jsx";
import { X, ChevronDown, Check, RotateCcw, ExternalLink } from "lucide-react";
import {
  byId,
  COLORS,
  ICONS,
  SHORT,
  statusKey,
  STATUS_LABEL,
} from "../lib/agents.js";

const ease = [0.22, 1, 0.36, 1];

export function Fold({ title, items, render = (x) => x, initialOpen = false }) {
  const [open, setOpen] = useState(initialOpen);
  if (!items?.length) return null;
  return (
    <div className={`fold ${open ? "open" : ""}`}>
      <button onClick={() => setOpen(!open)} aria-expanded={open}>
        {title} <span className="count">{items.length}</span>
        <ChevronDown size={14} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease }}
          >
            {items.map((x, i) => (
              <li key={i}>{render(x)}</li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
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

export function Approvals({ items, approvals, onApprove, prefix }) {
  if (!items?.length) return null;
  return (
    <div className="approvals">
      <h4>Requiere tu aprobación</h4>
      {items.map((d, i) => {
        const key = prefix + i;
        const v = approvals[key];
        return (
          <motion.div layout key={key} className={`approval ${v || ""}`}>
            <span>{d}</span>
            {v ? (
              <motion.span
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="verdict"
              >
                {v === "ok" ? (
                  <>
                    <Check size={14} /> Aprobado
                  </>
                ) : (
                  <>
                    <RotateCcw size={13} /> Cambios
                  </>
                )}
              </motion.span>
            ) : (
              <span className="btns">
                <button
                  className="yes"
                  onClick={() => onApprove(key, "ok")}
                  aria-label={`Aprobar: ${d}`}
                >
                  <Check size={15} />
                </button>
                <button
                  className="no"
                  onClick={() => onApprove(key, "change")}
                  aria-label={`Marcar para cambios: ${d}`}
                >
                  <RotateCcw size={14} />
                </button>
              </span>
            )}
            {v && (
              <button
                className="btn ghost sm"
                onClick={() => onApprove(key, null)}
              >
                Reabrir decisión
              </button>
            )}
          </motion.div>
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
          const I = ICONS[m.agente_id];
          return (
            <span
              key={m.agente_id}
              style={{ "--c": COLORS[m.agente_id] }}
              className={`pillA ${statusKey(state.estados[m.agente_id])}`}
            >
              <I size={13} /> {SHORT[m.agente_id]}
            </span>
          );
        })}
      </div>
      <h4>En pausa</h4>
      <div className="paused">
        {p.no_contratados
          .filter((n) => !state.team.some((m) => m.agente_id === n.agente_id))
          .map((n) => {
            const I = ICONS[n.agente_id];
            return (
              <div key={n.agente_id}>
                <I size={13} />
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

export function ResultBody({ state, approvals, onApprove, flat }) {
  const [showAllActions, setShowAllActions] = useState(false);
  const f = state.final;
  if (!f)
    return state.contractor === "interrumpido" ? (
      <p className="mission">
        La misión se interrumpió antes de obtener una propuesta.
      </p>
    ) : (
      <div className="skeleton">
        <i />
        <i />
        <i />
        <span>La propuesta aparecerá cuando el equipo termine.</span>
      </div>
    );
  return (
    <>
      <Md className="md lead">{f.resultado_principal.split(/\n\s*\n/)[0]}</Md>
      {f.resultado_principal.split(/\n\s*\n/).length > 1 && (
        <details className="disclosure detailText">
          <summary>Ver propuesta completa</summary>
          <Md>{f.resultado_principal}</Md>
        </details>
      )}
      <h4>Siguientes pasos</h4>
      <ol className="steps">
        {[...f.acciones]
          .sort((a, b) => a.prioridad - b.prioridad)
          .slice(0, showAllActions ? undefined : 3)
          .map((a, i) => (
            <motion.li
              key={i}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.05 * i, ease }}
            >
              <span className="n">{a.prioridad}</span>
              <span className="t">{a.accion}</span>
              <span className="w">
                {a.cuando} · {a.responsable}
              </span>
            </motion.li>
          ))}
      </ol>
      {f.acciones.length > 3 && (
        <button
          className="btn ghost sm"
          onClick={() => setShowAllActions(!showAllActions)}
        >
          {showAllActions
            ? "Ver menos acciones"
            : `Ver ${f.acciones.length - 3} acciones más`}
        </button>
      )}
      <Approvals
        items={f.decisiones_para_aprobar}
        approvals={approvals}
        onApprove={onApprove}
        prefix="final-"
      />
      <div className="folds">
        <Fold
          flat={flat}
          title="Supuestos y faltantes"
          items={f.supuestos_y_faltantes}
        />
        <Fold
          flat={flat}
          title="Ajustes entre especialistas"
          items={f.ajustes_de_coherencia}
        />
      </div>
    </>
  );
}
