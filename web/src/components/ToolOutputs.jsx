// Lo que produjeron las herramientas de los agentes: archivos para descargar y
// acciones fuera de CrewFlow que solo se abren cuando el usuario las aprueba.
import { CalendarDays, Download, ExternalLink, File, FileImage, FileSpreadsheet, FileText, X } from "lucide-react";
import { AgentIcon, Recorte, StatusPill } from "./ui.jsx";
import { SHORT } from "../lib/agents.js";
import { missionActions, timeAgo } from "../lib/store.js";

const dataUrl = (f) => `data:${f.tipo || "application/octet-stream"};base64,${f.base64}`;
const kb = (f) => `${Math.max(1, Math.round((f.base64?.length || 0) * 0.75 / 1024))} KB`;
const iconOf = (tipo = "") =>
  tipo.startsWith("image/") ? FileImage
    : /csv|sheet|excel/.test(tipo) ? FileSpreadsheet
      : /calendar/.test(tipo) ? CalendarDays
        : /pdf|text|word/.test(tipo) ? FileText : File;
const safeUrl = (url) => /^https:\/\//i.test(url || "");

function vistaDe(f) {
  const v = f.vista;
  if (v?.tipo === "tabla")
    return (
      <div className="fileTable">
        <table>
          <thead><tr>{v.columnas?.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
          <tbody>{v.filas?.slice(0, 5).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    );
  if (v?.tipo === "lista") return <ul className="fileList">{v.items?.slice(0, 5).map((t, i) => <li key={i}>{t}</li>)}</ul>;
  const src = v?.tipo === "imagen" && safeUrl(v.url) ? v.url : f.tipo?.startsWith("image/") ? dataUrl(f) : null;
  return src ? <img className="fileThumb" src={src} alt="" loading="lazy" /> : null;
}

export function Archivos({ files, title = "Archivos" }) {
  if (!files?.length) return null;
  const todo = () => files.forEach((f) => {
    const a = document.createElement("a");
    a.href = dataUrl(f);
    a.download = f.nombre;
    a.click();
  });
  return (
    <section className="toolSection" aria-labelledby="archivos-title">
      <header className="toolSectionHead">
        <h2 id="archivos-title" className="missionSectionTitle">{title}</h2>
        {files.length > 1 && <button className="btn ghost sm" onClick={todo}><Download size={14} /> Descargar todo</button>}
      </header>
      <div className="fileGrid">
        {files.map((f) => {
          const Icon = iconOf(f.tipo);
          const vista = vistaDe(f);
          return (
            <article key={f.id} className="card fileCard">
              <header>
                <span className="fileIcon"><Icon size={20} /></span>
                <span className="fileName"><b>{f.nombre}</b><small>{kb(f)}</small></span>
              </header>
              {vista && <details><summary aria-label={`Vista previa de ${f.nombre}`}>Vista previa</summary>{vista}</details>}
              <a className="btn ghost sm" href={dataUrl(f)} download={f.nombre} aria-label={`Descargar ${f.nombre}`}><Download size={14} /> Descargar</a>
            </article>
          );
        })}
      </div>
    </section>
  );
}

const ESTADO = {
  pendiente: ["approval", "Pendiente de aprobar"],
  aprobada: ["active", "Aprobada"],
  hecha: ["done", "Hecha"],
  "falló": ["error", "Falló"],
  descartada: ["paused", "Descartada"],
};

export function FueraDeCrewFlow({ m, onApprove }) {
  const acciones = missionActions(m);
  if (!acciones.length) return null;
  return (
    <section className="toolSection" aria-labelledby="fuera-title">
      <h2 id="fuera-title" className="missionSectionTitle">Fuera de CrewFlow</h2>
      <div className="card actionList">
        {acciones.map((a) => {
          const [k, label] = ESTADO[a.estado] || ESTADO.pendiente;
          const marcar = (v) => onApprove(m.id, `accion-${a.id}`, v);
          return (
            <article key={a.id} className="actionRow">
              <AgentIcon id={a.agente_id} size={36} alt={SHORT[a.agente_id]} />
              <div className="actionText">
                <small><b>{a.servicio}</b> · {SHORT[a.agente_id]} · {timeAgo(a.at || m.createdAt)}</small>
                <strong>{a.titulo}</strong>
                {a.detalle && <p><Recorte>{a.detalle}</Recorte></p>}
              </div>
              <StatusPill k={k}>{label}</StatusPill>
              {a.estado === "pendiente" && (
                <span className="actionBtns">
                  <button className="btn primary sm" disabled={!safeUrl(a.url)}
                    onClick={() => { window.open(a.url, "_blank", "noopener"); marcar("hecha"); }}>
                    <ExternalLink size={14} /> Aprobar y abrir
                  </button>
                  <button className="btn ghost sm" onClick={() => marcar("descartada")}><X size={14} /> Descartar</button>
                </span>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
