import GesturePortrait from "./GesturePortrait.jsx";
import { Check } from "lucide-react";
import { byId, COLORS, ICONS, SHORT } from "../lib/agents.js";
import { href } from "../lib/router.js";

export function AgentTag({ id, small, full, name }) {
  return (
    <span
      className={`agentTag ${small ? "sm" : ""}`}
      style={{ "--c": COLORS[id] }}
    >
      <AgentIcon id={id} size={small ? 24 : 32} alt="" />
      {name ?? (full ? full : SHORT[id])}
    </span>
  );
}

export const contributorsOf = (mission) =>
  mission.team.filter(({ agente_id }) => byId[agente_id] && mission.entregables[agente_id] && !mission.entregables[agente_id].error);

export function ContributorPortraits({ mission }) {
  const contributors = contributorsOf(mission);
  return contributors.length > 0 && (
    <span className="team contributorPortraits" aria-label="Especialistas participantes">
      {contributors.map(({ agente_id }) => <AgentIcon key={agente_id} id={agente_id} size={32} />)}
    </span>
  );
}

export function AgentIcon({ id, size = 40, ...props }) {
  if (id === "contratista" || byId[id]) return <GesturePortrait id={id} size={size} {...props} />;
  const Icon = ICONS[id];
  return (
    <span
      className="agentIcon"
      style={{ "--c": COLORS[id], width: size, height: size }}
    >
      <Icon size={Math.round(size * 0.45)} strokeWidth={1.9} />
    </span>
  );
}

// Uso de una herramienta: "🔧 nombre · resumen".
export function ToolChip({ h }) {
  return (
    <span className={`toolChip ${h.estado}`} title={h.texto}>
      🔧 {h.nombre}{h.texto ? ` · ${h.texto.length > 140 ? h.texto.slice(0, 139) + "…" : h.texto}` : h.estado === "usando" ? " · usando…" : ""}
    </span>
  );
}

// k: active | waiting | approval | done | paused | interrupted | error | idle
export function StatusPill({ k, children }) {
  return (
    <span className={`status ${k}`}>
      {k === "done" ? <Check size={11} strokeWidth={3} /> : <i />}
      {children}
    </span>
  );
}

export function Page({ children, className = "" }) {
  return <div className={`page ${className}`}>{children}</div>;
}

export function PageHeader({ title, sub, back, actions }) {
  return (
    <header className="pageHead">
      <div>
        {back && (
          <a className="back" href={href(back.to)}>
            ← {back.label}
          </a>
        )}
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {actions && <div className="headActions">{actions}</div>}
    </header>
  );
}

export function Empty({ title, children, action, agent = "contratista" }) {
  return (
    <div className="empty">
      <AgentIcon id={agent} size={96} introduce alt="" />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function ProgressBar({ value, k = "active" }) {
  return (
    <div
      className={`bar ${k}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
    >
      <span style={{ width: `${Math.max(3, value * 100)}%` }} />
    </div>
  );
}
