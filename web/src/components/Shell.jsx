import { Compass, ListChecks, Users, Store, FileText } from "lucide-react";
import { href } from "../lib/router.js";

export const NAV = [
  { id: "", label: "Principal", icon: Compass },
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

export default function Shell({ section, badges, profile, mode, children }) {
  const modeLabel = mode?.modo === "claude" ? `Claude · ${mode.modelo}` : mode?.modo === "demo" ? "Modo demo" : mode ? "IA pendiente" : "Conectando…";
  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Navegación principal">
        <Logo />
        <nav>
          {NAV.map((n) => (
            <a key={n.id} href={href("/" + n.id)} className={`navItem ${section === n.id ? "on" : ""}`} aria-current={section === n.id ? "page" : undefined}>
              <n.icon size={18} strokeWidth={1.9} />
              <span>{n.label}</span>
              {badges[n.id] ? <b className={`badge k-${badges[n.id].k}`}>{badges[n.id].n}</b> : null}
            </a>
          ))}
        </nav>
        <a className="bizCard" href={href("/negocio")}>
          <Store size={22} />
          <span><b>{profile.nombre || "Tu negocio"}</b><small title={mode?.modo === "demo" ? "Resultados simulados, sin IA ni consultas externas" : undefined}><i className={`live ${mode?.modo === "claude" ? "on" : ""}`} />{modeLabel}</small></span>
        </a>
      </aside>

      <header className="mobileTop">
        <Logo />
        <span className="modeChip"><i className={`live ${mode?.modo === "claude" ? "on" : ""}`} />{mode?.modo === "claude" ? "Claude" : mode?.modo === "demo" ? "Demo" : "IA pendiente"}</span>
      </header>

      <main className="main" id="main">{children}</main>

      <nav className="tabbar" aria-label="Navegación principal">
        {NAV.map((n) => (
          <a key={n.id} href={href("/" + n.id)} className={section === n.id ? "on" : ""} aria-current={section === n.id ? "page" : undefined}>
            <span className="ti"><n.icon size={20} strokeWidth={1.9} />{badges[n.id] ? <b className={`dotBadge k-${badges[n.id].k}`} /> : null}</span>
            {n.label}
          </a>
        ))}
      </nav>
    </div>
  );
}
