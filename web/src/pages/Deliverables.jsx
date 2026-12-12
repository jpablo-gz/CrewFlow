import { ArrowRight } from "lucide-react";
import { ContributorPortraits, Empty, Page, PageHeader } from "../components/ui.jsx";
import { Approvals } from "../components/MissionViews.jsx";
import { Archivos } from "../components/ToolOutputs.jsx";
import { href } from "../lib/router.js";
import { allDeliverables, missionFiles, pendingApprovals } from "../lib/store.js";

export default function Deliverables({ state, onApprove }) {
  const list = allDeliverables(state);
  const pending = state.order.map((id) => state.missions[id]).map((m) => [m, pendingApprovals(m)]).filter(([, items]) => items.length);
  return (
    <Page>
      <PageHeader title="Entregables" />
      {pending.length > 0 && (
        <section className="approvalGroups" aria-labelledby="por-aprobar">
          <h2 id="por-aprobar" className="missionSectionTitle">Por aprobar</h2>
          {pending.map(([m, items]) => (
            <div key={m.id} className="card">
              <Approvals items={items} approvals={m.approvals} onApprove={(k, v) => onApprove(m.id, k, v)}
                title={<a className="groupTitle" href={href(`/misiones/${m.id}`)}>{m.final?.titulo || m.need}</a>} />
            </div>
          ))}
        </section>
      )}
      {!list.length ? (
        <Empty title="Todavía no hay entregables" agent="creador_contenido" action={<a className="btn primary" href={href("/")}>Encargar una misión</a>}>
          Aquí aparecerán los resultados finales de tus peticiones.
        </Empty>
      ) : (
        <div className="delivGrid">
          {list.map((d) => (
            <a key={d.mission.id} className="delivCard card featured" href={href(`/entregables/${d.mission.id}/resultado`)}>
              <ContributorPortraits mission={d.mission} />
              <h3>{d.title}</h3>
              <p>{d.mission.need}</p>
              <span className="more"><span>Abrir <ArrowRight size={14} /></span></span>
            </a>
          ))}
        </div>
      )}
      <Archivos files={state.order.flatMap((id) => missionFiles(state.missions[id]))} />
    </Page>
  );
}
