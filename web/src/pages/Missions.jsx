import { Plus } from "lucide-react";
import { AgentIcon, Empty, Page, PageHeader, ProgressBar, StatusPill } from "../components/ui.jsx";
import { href } from "../lib/router.js";
import { MISSION_STATUS, pendingApprovals, progress, timeAgo } from "../lib/store.js";

export default function Missions({ missions, onExport }) {
  const newBtn = <a className="btn primary" href={href("/")}><Plus size={16} /> Nueva misión</a>;
  return (
    <Page>
      <PageHeader title="Misiones" sub="Todo lo que le has encargado al Contratista." actions={<>{onExport && <button className="btn ghost" onClick={onExport}>Exportar copia de datos</button>}{newBtn}</>} />
      {!missions.length ? (
        <Empty title="Aún no hay misiones" action={newBtn}>Describe un reto de tu negocio en Principal y aparecerá aquí.</Empty>
      ) : (
        <ul className="missionList">
          {missions.map((m) => {
            const st = MISSION_STATUS[m.phase];
            const pend = pendingApprovals(m).length;
            return (
              <li key={m.id}>
                <a className="missionRow card" href={href(`/misiones/${m.id}`)}>
                  <div className="mrMain">
                    <span className="mrNeed">{m.need}</span>
                    <span className="mrMeta">
                      <StatusPill k={st.k}>{st.label}</StatusPill>
                      {pend > 0 && <StatusPill k="approval">{pend} por aprobar</StatusPill>}
                      <span className="muted">{timeAgo(m.createdAt)}</span>
                    </span>
                  </div>
                  <div className="mrSide">
                    <span className="team">{!m.team.length && <AgentIcon id="contratista" size={26} working={st.k === "active"} />}{m.team.map((t) => <AgentIcon key={t.agente_id} id={t.agente_id} size={26} working={m.phase === "running" && m.estados[t.agente_id] === "Activo"} />)}</span>
                    <ProgressBar value={progress(m)} k={st.k} />
                  </div>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
