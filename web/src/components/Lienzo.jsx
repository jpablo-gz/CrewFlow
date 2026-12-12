// Lienzo: cada especialista muestra su respuesta como una vista interactiva aislada.
import { useEffect, useMemo, useRef, useState } from "react";
import Md from "./Md.jsx";
import { AgentIcon, contributorsOf, Recorte } from "./ui.jsx";
import { SHORT } from "../lib/agents.js";
import { accountFetch } from "../lib/accountStorage.js";
import { lienzoData, lienzoDoc } from "../lib/lienzo.js";
import { prohibido } from "../../../src/lienzo.mjs";

// En móvil las tarjetas se apilan: un tablero de 6 tarjetas pasa de 1400 px.
const clamp = (h) => Math.min(3200, Math.max(120, Number(h) || 0));

// Los bloques siguen montados (conservan su reparación en curso y su alto); el iframe, solo el visible.
function Bloque({ id, d, demo, activo, onLienzo }) {
  const frame = useRef(null);
  // html cuya falla ya se atendió y cargas del iframe por html (una segunda = navegó fuera).
  const busy = useRef(null);
  const loads = useRef({});
  const [alto, setAlto] = useState(420);
  const [reparando, setReparando] = useState(false);
  const { lienzo } = d;
  const data = useMemo(() => lienzoData(d), [d]);
  const doc = useMemo(() => lienzoDoc(lienzo.html, data), [lienzo.html, data]);
  const regla = prohibido(lienzo.html);

  useEffect(() => {
    if (lienzo.fallido) return;
    const fallar = async (error) => {
      if (busy.current === lienzo.html) return;
      busy.current = lienzo.html;
      // Un solo intento de reparación por vista (la demo no tiene modelo); si falla, queda el texto.
      if (lienzo.reparado || demo) return onLienzo({ agente_id: id, fallido: true });
      setReparando(true);
      let html = null;
      try {
        const res = await accountFetch("api/lienzo/reparar", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ agente: id, titulo: lienzo.titulo, html: lienzo.html, error, data }),
        });
        if (res.ok) ({ html } = await res.json());
      } catch {}
      setReparando(false);
      onLienzo(html ? { agente_id: id, html, reparado: true } : { agente_id: id, fallido: true });
    };
    if (regla) return void fallar(`Usa "${regla}", que está prohibido en el lienzo. Quítalo sin perder la intención.`);
    const onMessage = (e) => {
      if (e.source !== frame.current?.contentWindow || !e.data || typeof e.data !== "object") return;
      if (e.data.type === "alto") setAlto(clamp(e.data.h));
      if (e.data.type === "error") fallar(String(e.data.message ?? ""));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [id, lienzo, data, demo, regla, onLienzo]);
  // Volver a la pestaña carga el iframe de nuevo: no es que la vista navegara fuera.
  useEffect(() => () => { loads.current = {}; }, [activo]);
  const onLoad = () => {
    const n = (loads.current[lienzo.html] ?? 0) + 1;
    loads.current = { [lienzo.html]: n };
    if (n > 1) onLienzo({ agente_id: id, fallido: true });
  };

  return (
    <div className="card lienzoBloque" role="tabpanel" id={`lienzo-${id}`} aria-labelledby={`lienzo-tab-${id}`} hidden={!activo}>
      <h3>{lienzo.titulo}</h3>
      {lienzo.fallido ? (
        <>
          <p className="lienzoNota">No se pudo mostrar esta vista; este es el resultado en texto.</p>
          <Recorte as="div" lines={8}><Md>{d.entregable || d.resumen}</Md></Recorte>
        </>
      ) : regla ? (
        <p className="lienzoNota" role="status">Corrigiendo la vista…</p>
      ) : (
        <>
          {activo && <iframe onLoad={onLoad} ref={frame} title={lienzo.titulo} sandbox="allow-scripts" srcDoc={doc} style={{ height: alto }} />}
          {reparando && <p className="lienzoNota" role="status">Corrigiendo la vista…</p>}
        </>
      )}
    </div>
  );
}

const PASO = { ArrowRight: 1, ArrowLeft: -1 };

export default function Lienzo({ m, onLienzo }) {
  const ids = contributorsOf(m).map((t) => t.agente_id).filter((id) => m.entregables[id].lienzo?.html);
  // Se fija la primera vista: las que lleguen después son pestañas nuevas y no cambian la elegida.
  const [sel, setSel] = useState(ids[0]);
  if (!ids.includes(sel) && sel !== ids[0]) setSel(ids[0]);
  if (!ids.length) return null;
  const onKeyDown = (e) => {
    const i = e.key === "Home" ? 0 : e.key === "End" ? ids.length - 1 : PASO[e.key] && (ids.indexOf(sel) + PASO[e.key] + ids.length) % ids.length;
    if (i === undefined) return;
    e.preventDefault();
    setSel(ids[i]);
    e.currentTarget.children[i].focus();
  };
  return (
    <section className="lienzo" aria-labelledby="lienzo-title">
      <h2 id="lienzo-title" className="missionSectionTitle">Lienzo del equipo</h2>
      <div className="lienzoTabs" role="tablist" aria-labelledby="lienzo-title" onKeyDown={onKeyDown}>
        {ids.map((id) => (
          <button key={id} type="button" role="tab" id={`lienzo-tab-${id}`} aria-controls={`lienzo-${id}`} aria-selected={id === sel}
            tabIndex={id === sel ? 0 : -1} onClick={() => setSel(id)}>
            <AgentIcon id={id} size={32} alt="" /> {SHORT[id]}
          </button>
        ))}
      </div>
      {ids.map((id) => <Bloque key={id} id={id} d={m.entregables[id]} demo={m.modo === "demo"} activo={id === sel} onLienzo={onLienzo} />)}
    </section>
  );
}
