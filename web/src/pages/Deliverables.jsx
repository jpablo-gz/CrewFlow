import { ArrowRight } from "lucide-react";
import { Empty, Page, PageHeader } from "../components/ui.jsx";
import { href } from "../lib/router.js";
import { allDeliverables } from "../lib/store.js";

export default function Deliverables({ state }) {
  const list = allDeliverables(state);
  return (
    <Page>
      <PageHeader title="Entregables" />
      {!list.length ? (
        <Empty title="Todavía no hay entregables" action={<a className="btn primary" href={href("/")}>Encargar una misión</a>}>
          Aquí aparecerán los resultados finales de tus peticiones.
        </Empty>
      ) : (
        <div className="delivGrid">
          {list.map((d) => (
            <a key={d.mission.id} className="delivCard card featured" href={href(`/entregables/${d.mission.id}/resultado`)}>
              <h3>{d.title}</h3>
              <p>{d.mission.need}</p>
              <span className="more"><span>Abrir <ArrowRight size={14} /></span></span>
            </a>
          ))}
        </div>
      )}
    </Page>
  );
}
