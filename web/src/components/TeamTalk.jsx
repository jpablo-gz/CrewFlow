// "Conversación del equipo": lo que los agentes se dijeron, en orden de llegada.
import { useEffect, useRef } from "react";
import { ArrowRight } from "lucide-react";
import { AgentIcon } from "./ui.jsx";
import { byId } from "../lib/agents.js";

const nameOf = (id) => byId[id]?.nombre || "Contratista";
const known = (id) => (byId[id] ? id : "contratista");
const ACCION = {
  plan: "formó el equipo",
  documentos: "revisó tus archivos",
  refuerzo: "pidió refuerzo a",
  entrega: "entregó su trabajo",
  correccion: "entregó la corrección",
  error: "no pudo terminar",
  cierre: "cerró el trabajo",
};
const REVISION = { aprueba: "aprobó el trabajo de", pide_cambio: "pidió un cambio a" };

export default function TeamTalk({ charla, live }) {
  const list = useRef(null);
  const total = charla?.length || 0;
  useEffect(() => {
    if (live && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [total, live]);
  if (!total) return null;
  return (
    <details className="card teamTalk" open>
      <summary>Conversación del equipo <span className="muted">{total}</span></summary>
      <ol ref={list} role="log" aria-label="Conversación del equipo" tabIndex={0}>
        {charla.map((c, i) => (
          <li key={i} className={c.tipo === "error" ? "err" : c.veredicto === "pide_cambio" ? "warn" : c.veredicto || c.tipo === "cierre" ? "ok" : ""}>
            <span className="talkFaces">
              <AgentIcon id={known(c.de)} size={34} alt="" />
              {c.para && <><ArrowRight size={12} aria-hidden="true" /><AgentIcon id={known(c.para)} size={34} alt="" /></>}
            </span>
            <span className="talkText">
              <small><b>{nameOf(c.de)}</b> {c.tipo === "revision" ? REVISION[c.veredicto] || "revisó el trabajo de" : ACCION[c.tipo]} {c.para && <b>{nameOf(c.para)}</b>}</small>
              <span>{c.texto}</span>
            </span>
          </li>
        ))}
      </ol>
    </details>
  );
}
