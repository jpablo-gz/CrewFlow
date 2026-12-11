import { deliverableText, download } from "../lib/export.js";
import { useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { AgentIcon, AgentTag, Empty, Page, PageHeader, StatusPill } from "../components/ui.jsx";
import { AgentBody, Approvals, ResultBody } from "../components/MissionViews.jsx";
import { byId, COLORS, statusKey, STATUS_LABEL } from "../lib/agents.js";
import { href } from "../lib/router.js";
import { allDeliverables, effective, pendingApprovals, timeAgo } from "../lib/store.js";

const FILTERS = [
  { id: "todos", label: "Todos" },
  { id: "propuesta", label: "Propuestas" },
  { id: "especialista", label: "De especialistas" },
  { id: "aprobar", label: "Por aprobar" },
];

export default function Deliverables({ state }) {
  const [filter, setFilter] = useState("todos");
  const all = allDeliverables(state);
  const pendingKeys = (m) => new Set(pendingApprovals(m).map((p) => p.source));
  const list = all.filter((d) => filter === "todos" || (filter === "aprobar" ? pendingKeys(d.mission).has(d.key) : d.kind === filter));
  const groups = [];
  for (const d of list) {
    const g = groups.at(-1);
    g?.mission.id === d.mission.id ? g.items.push(d) : groups.push({ mission: d.mission, items: [d] });
  }

  return (
    <Page>
      <PageHeader title="Entregables" sub="Resultados de tus misiones, listos para abrir y revisar." />
      {!all.length ? (
        <Empty title="Todavía no hay entregables" action={<a className="btn primary" href={href("/")}>Encargar una misión</a>}>Cuando un especialista termine su trabajo, lo encontrarás aquí.</Empty>
      ) : (
        <>
          <div className="segmented" role="tablist" aria-label="Filtrar entregables">
            {FILTERS.map((f) => (
              <button key={f.id} role="tab" aria-selected={filter === f.id} className={filter === f.id ? "on" : ""} onClick={() => setFilter(f.id)}>{f.label}</button>
            ))}
          </div>
          {!groups.length && <p className="muted">No hay entregables en este filtro.</p>}
          {groups.map((g) => {
            const pk = pendingKeys(g.mission);
            return (
              <section key={g.mission.id} className="delivGroup">
                <div className="secHead">
                  <a className="groupTitle" href={href(`/misiones/${g.mission.id}`)}>{g.mission.need}</a>
                  <span className="muted">{timeAgo(g.mission.createdAt)}</span>
                </div>
                <div className="delivGrid">
                  {g.items.map((d) => (
                    <a key={d.key} className={`delivCard card ${d.kind === "propuesta" ? "featured" : ""}`} href={href(`/entregables/${g.mission.id}/${d.key}`)}>
                      {d.kind === "propuesta" ? <span className="dcTag"><Sparkles size={14} /> Propuesta integrada</span> : <AgentTag id={d.key} small full={byId[d.key].nombre} />}
                      {d.kind === "propuesta" ? <h3>{d.title}</h3> : <p>{d.summary}</p>}
                      <span className="more">{pk.has(d.key) && <StatusPill k="approval">Por aprobar</StatusPill>}<span>Abrir <ArrowRight size={14} /></span></span>
                    </a>
                  ))}
                </div>
              </section>
            );
          })}
        </>
      )}
    </Page>
  );
}

export function DeliverableDetail({ m, dkey, onApprove }) {
  const [copyStatus,setCopyStatus] = useState('');
  const missing = <Page><Empty title="No encontramos este entregable" action={<a className="btn primary" href={href("/entregables")}>Ver entregables</a>} /></Page>;
  if (!m) return missing;
  const isResult = dkey === "resultado";
  if (isResult ? !m.final : !m.entregables[dkey]) return missing;
  const view = { ...m, ...effective(m) };
  const approve = (k, v) => onApprove(m.id, k, v);
  const k = isResult ? "done" : statusKey(view.estados[dkey]);

  return (
    <Page className="readPage">
      <PageHeader
        back={{ to: "/entregables", label: "Entregables" }}
        title={isResult
          ? <span className="titleWithIcon"><span className="agentIcon" style={{ "--c": COLORS.contratista, width: 48, height: 48 }}><Sparkles size={22} /></span>{m.final.titulo}</span>
          : <span className="titleWithIcon"><AgentIcon id={dkey} size={48} />{byId[dkey].nombre}</span>}
        sub={<>
          <span className="areaLabel">{isResult ? "Propuesta integrada por el Contratista" : byId[dkey].area}</span>
          <StatusPill k={k}>{isResult ? "Lista para revisar" : STATUS_LABEL[k]}</StatusPill>
          <a className="inlineLink" href={href(`/misiones/${m.id}`)}>Ver misión →</a>
        </>}
      />
      {m.modo === "demo" && <p className="configNotice">Demostración con datos ficticios.</p>}
      <div className="formActions"><button className="btn primary" onClick={() => download(`crewflow-${m.id}-${dkey}.md`,deliverableText(m,dkey),'text/markdown;charset=utf-8')}>Exportar Markdown</button><button className="btn ghost" onClick={async () => {try {await navigator.clipboard.writeText(deliverableText(m,dkey)); setCopyStatus('Copiado.');} catch {setCopyStatus('No se pudo copiar. Usa Exportar Markdown.');}}}>Copiar</button><span role="status">{copyStatus}</span></div>
      <article className="card reader">
        {isResult
          ? <ResultBody state={view} approvals={m.approvals} onApprove={approve} flat />
          : <>
              <AgentBody id={dkey} state={view} flat />
              <Approvals items={m.entregables[dkey].decisiones_para_aprobar} approvals={m.approvals} onApprove={approve} prefix={dkey + "-"} />
            </>}
      </article>
    </Page>
  );
}
