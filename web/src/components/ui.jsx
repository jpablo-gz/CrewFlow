import { Check } from "lucide-react";
import { COLORS, ICONS, SHORT } from "../lib/agents.js";
import { href } from "../lib/router.js";

export function AgentTag({ id, small, full, name }) {
  const Icon = ICONS[id];
  return (
    <span
      className={`agentTag ${small ? "sm" : ""}`}
      style={{ "--c": COLORS[id] }}
    >
      <span className="ai">
        <Icon size={small ? 12 : 15} strokeWidth={2} />
      </span>
      {name ?? (full ? full : SHORT[id])}
    </span>
  );
}

export function AgentIcon({ id, size = 40 }) {
  if (id === "contratista")
    return (
      <img
        className="contractorAvatar"
        src={`${import.meta.env.BASE_URL}crewflow-mascot.webp`}
        width={size}
        height={size}
        alt="Contratista"
      />
    );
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

export function Empty({ title, children, action }) {
  return (
    <div className="empty">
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
