import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Copy } from "lucide-react";
import GesturePortrait from "../components/GesturePortrait.jsx";
import { COLORS } from "../lib/agents.js";
import { PREGUNTAS, responder } from "../../../src/consejo.mjs";
import { EQUIPO, Pagina, Pregunta } from "./comun.jsx";

// La conversación sobrevive a cambiar de pantalla: una respuesta de la IA no se paga dos veces.
let memoria = { clave: null, chat: [] };
let atendida = null;

export default function Equipo({ estado, fuente, pregunta, avisar, demo }) {
  const [chat, setChat] = useState(() => (memoria.clave === estado.actual.id ? memoria.chat : []));
  const [pensando, setPensando] = useState("");
  const fin = useRef(null);
  useEffect(() => { memoria = { clave: estado.actual.id, chat }; }, [chat, estado.actual.id]);
  useEffect(() => { if (chat.length || pensando) fin.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [chat, pensando]);
  const preguntar = async (p) => {
    if (pensando) return;
    // Lo frecuente se contesta aquí, con una cuenta: sin espera y sin gastar IA.
    const directa = responder(p, estado);
    if (directa) return setChat((c) => [...c, { p, r: directa }]);
    setPensando(p);
    try {
      const r = await fuente.preguntar(p, chat.slice(-2).map((x) => ({ p: x.p, r: x.r.texto })));
      setChat((c) => [...c, { p, r }]);
    } catch (e) {
      setChat((c) => [...c, { p, r: { agente: "bruno", texto: e.message, filas: [] } }]);
    } finally {
      setPensando("");
    }
  };
  useEffect(() => { if (pregunta && pregunta.id !== atendida) { atendida = pregunta.id; void preguntar(pregunta.texto); } }, [pregunta]);
  const copiar = (t) => navigator.clipboard.writeText(t).then(() => avisar("Texto copiado."), () => avisar("No se pudo copiar.", "mal"));
  const quedan = PREGUNTAS.filter((p) => !chat.some((c) => c.p === p));
  return (
    <Pagina titulo="Equipo" sub="Cuatro especialistas que conocen tus ventas y tu inventario.">
      <div className="agentGrid tdAgentes" style={{ "--n": 4 }}>{Object.entries(EQUIPO).map(([id, e]) => (
        <article key={id} className="agentCard card" style={{ "--agent-color": COLORS[e.retrato] }}><GesturePortrait id={e.retrato} size={68} hover alt="" /><span className="acMain"><b>{e.nombre}</b><small>{e.area}</small><span>{e.hace}</span></span></article>
      ))}</div>
      <section className="card tdChat">
        <h2>Pregúntale al equipo</h2>
        {(chat.length > 0 || pensando) && <ol aria-live="polite">{chat.map(({ p, r }, i) => (
          <motion.li key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
            <p className="yo">{p}</p>
            <div className="respuesta"><GesturePortrait id={EQUIPO[r.agente].retrato} size={44} introduce alt="" /><div><b>{EQUIPO[r.agente].nombre}</b><p className="tdTexto">{r.texto}</p>{r.filas.length > 0 && <ul className="svTop">{r.filas.map(([a, b], n) => <li key={n}><span>{a}</span><b>{b}</b></li>)}</ul>}{r.fuente && <small className="muted">{r.fuente}</small>}{r.ia && <button type="button" className="svLink" onClick={() => copiar(r.texto)}><Copy size={14} /> Copiar</button>}</div></div>
          </motion.li>
        ))}{pensando && <li><p className="yo">{pensando}</p><div className="respuesta" role="status"><GesturePortrait id="analista_financiero" size={44} working alt="" /><div><p className="muted">Revisando tus datos…</p></div></div></li>}</ol>}
        {quedan.length > 0 && <div className="svChips">{quedan.map((p) => <button type="button" key={p} disabled={!!pensando} onClick={() => preguntar(p)}>{p}</button>)}</div>}
        <Pregunta onEnviar={preguntar} placeholder="pregunta a tu equipo" />
        <div ref={fin} />
        <p className="svNota">{estado.ia.activa ? "Usan solo los datos de tu tienda. Nunca ven nombres ni teléfonos de clientes." : demo ? "En la demo no hay IA: las preguntas sugeridas se calculan con los datos de esta tienda." : "Las preguntas sugeridas ya funcionan. Las abiertas se activan al conectar la clave de IA en el servidor."}</p>
      </section>
    </Pagina>
  );
}
