import { Compass, ListChecks, ShoppingBag, Users, Store, FileText } from "lucide-react";
import { href } from "../lib/router.js";
import { AgentIcon } from "./ui.jsx";
import { byId } from "../lib/agents.js";
import { openCrew } from "../lib/crew.js";
import { storeDemo } from "../lib/accountStorage.js";

export const NAV = [
  { id: "", label: "Principal", icon: Compass },
  { id: "ventas", label: "Ventas", icon: ShoppingBag },
  { id: "misiones", label: "Misiones", icon: ListChecks },
  { id: "equipo", label: "Equipo", icon: Users },
  { id: "negocio", label: "Negocio", icon: Store },
  { id: "entregables", label: "Entregables", icon: FileText },
];

const Logo = () => (
  <a className="brand" href={href("/")} aria-label="CrewFlow, inicio">
    <img className="mark" src={`${import.meta.env.BASE_URL}crewflow-mascot.webp`} width="36" height="36" alt="" />
    CrewFlow
  </a>
);

export default function Shell({ section, badges, profile, mode, worker, accountAction, children }) {
  const modeLabel = mode?.modo === "claude" ? (storeDemo ? "Tienda de ejemplo · Claude" : `Claude · ${mode.modelo}`) : mode?.modo === "demo" ? "Modo demo" : mode ? "IA pendiente" : "Conectando…";
  const nav = NAV.filter((n) => n.id !== "ventas" || profile.modalidad !== "ninguna");
  const workerName = worker && (byId[worker.id]?.nombre || "Contratista");
  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Navegación principal">
        <Logo />
        {accountAction}
        <nav>
          {nav.map((n) => (
            <a key={n.id} href={href("/" + n.id)} className={`navItem ${section === n.id ? "on" : ""}`} aria-current={section === n.id ? "page" : undefined}>
              <n.icon size={18} strokeWidth={1.9} />
              <span>{n.label}</span>
              {badges[n.id] ? <b className={`badge k-${badges[n.id].k}`}>{badges[n.id].n}</b> : null}
            </a>
          ))}
        </nav>
        {worker && (
          <button type="button" className="workerNow" onClick={() => openCrew()} aria-label={`${workerName} está trabajando. Abrir la sala del equipo`}>
            <AgentIcon id={worker.id} size={36} working alt="" />
            <span><b>{workerName}</b><small>Trabajando ahora</small></span>
          </button>
        )}
        <a className="bizCard" href={href("/negocio")}>
          <Store size={22} />
          <span><b>{profile.nombre || "Tu negocio"}</b><small title={mode?.modo === "demo" ? "Resultados simulados, sin IA ni consultas externas" : undefined}><i className={`live ${mode?.modo === "claude" ? "on" : ""}`} />{modeLabel}</small></span>
        </a>
      </aside>

      <header className="mobileTop">
        <Logo />
        {accountAction}
        {worker && (
          <button type="button" className="workerNow" onClick={() => openCrew()} aria-label={`${workerName} está trabajando. Abrir la sala del equipo`}>
            <AgentIcon id={worker.id} size={34} working alt="" />
          </button>
        )}
        <span className="modeChip"><i className={`live ${mode?.modo === "claude" ? "on" : ""}`} />{mode?.modo === "claude" ? "Claude" : mode?.modo === "demo" ? "Demo" : "IA pendiente"}</span>
      </header>

      <main className="main" id="main">{children}</main>

      <nav className="tabbar" aria-label="Navegación principal">
        {nav.map((n) => (
          <a key={n.id} href={href("/" + n.id)} className={section === n.id ? "on" : ""} aria-current={section === n.id ? "page" : undefined}>
            <span className="ti"><n.icon size={20} strokeWidth={1.9} />{badges[n.id] ? <b className={`dotBadge k-${badges[n.id].k}`} /> : null}</span>
            {n.label}
          </a>
        ))}
      </nav>
    </div>
  );
}
