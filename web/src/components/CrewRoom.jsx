// Sala del equipo: el muelle siempre visible donde los agentes se reúnen, se responden y acuerdan.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { X } from "lucide-react";
import { hasBusinessBasics } from "../../../src/business.mjs";
import { CATALOG } from "../lib/agents.js";
import { autoUsadas, cancelJunta, MAX_AUTO, nombreDe, openCrew, setAuto, setCrewBusiness, startJunta, useCrew } from "../lib/crew.js";
import { withSales } from "../lib/sales.js";
import { useGesturesEnabled } from "../lib/motionPreference.js";
import { timeAgo } from "../lib/store.js";
import GesturePortrait from "./GesturePortrait.jsx";
import "../crewroom.css";

const TIPO = {
  hallazgo: { label: "Hallazgo", signo: "!" },
  pregunta: { label: "Pregunta", signo: "?" },
  respuesta: { label: "Respuesta", signo: "…" },
  acuerdo: { label: "De acuerdo", signo: "✓" },
  desacuerdo: { label: "En desacuerdo", signo: "≠" },
};
const EQUIPO = CATALOG.slice(0, 5).map((a) => a.id);
const ANCHO = 380;
const ALTO = 210;
const CENTRO = { x: 190, y: 96 };
// Media silla de desfase: así nadie queda justo encima del Contratista.
const silla = (i, n) => {
  const angulo = ((i + 0.5) / n) * 2 * Math.PI - Math.PI / 2;
  return { x: CENTRO.x + 145 * Math.cos(angulo), y: CENTRO.y + 68 * Math.sin(angulo) };
};
const pct = (valor, total) => `${(valor / total) * 100}%`;
const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

function Mesa({ agentes, estados, mensaje, vuela }) {
  const sillas = Object.fromEntries(agentes.map((id, i) => [id, silla(i, agentes.length)]));
  const de = mensaje && sillas[mensaje.de];
  const para = mensaje && (sillas[mensaje.para] || CENTRO);
  return (
    <div className="salaMesa" aria-hidden="true">
      <svg viewBox={`0 0 ${ANCHO} ${ALTO}`}>
        <ellipse cx={CENTRO.x} cy={CENTRO.y + 6} rx="118" ry="52" />
        {de && (
          <motion.line key={mensaje.id} className={mensaje.tipo} x1={de.x} y1={de.y} x2={para.x} y2={para.y}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }} />
        )}
      </svg>
      {["contratista", ...agentes].map((id) => {
        const { x, y } = sillas[id] || CENTRO;
        const rol = mensaje?.de === id ? `habla ${mensaje.tipo}` : mensaje?.para === id ? `escucha ${mensaje.tipo}` : "";
        return (
          <span key={id} className={`salaSilla ${estados[id] || ""} ${rol}`} style={{ left: pct(x, ANCHO), top: pct(y, ALTO) }}>
            <GesturePortrait id={id} size={id === "contratista" ? 60 : 46} alt="" working={estados[id] === "pensando"} />
            {estados[id] === "pensando" && <span className="salaPiensa"><i /><i /><i /></span>}
            {id !== "contratista" && <small>{nombreDe(id)}</small>}
          </span>
        );
      })}
      {de && vuela && (
        <motion.div key={mensaje.id} className="salaVuelo" initial={{ x: "0%", y: "0%", opacity: 1 }}
          animate={{ x: pct(para.x - de.x, ANCHO), y: pct(para.y - de.y, ALTO), opacity: [1, 1, 0] }}
          transition={{ duration: 0.6, ease: "easeInOut" }}>
          <b className={mensaje.tipo} style={{ left: pct(de.x, ANCHO), top: pct(de.y, ALTO) }}>{TIPO[mensaje.tipo]?.signo}</b>
        </motion.div>
      )}
    </div>
  );
}

// Los agentes responden casi a la vez: en vivo, los mensajes se muestran de uno en uno.
function useRitmo(junta, live) {
  const total = junta?.mensajes.length ?? 0;
  const [visto, setVisto] = useState({ id: junta?.id, n: total });
  const n = !live ? total : visto.id === junta.id ? visto.n : 0;
  useEffect(() => {
    if (!live || n >= total) return;
    const timer = setTimeout(() => setVisto({ id: junta.id, n: n + 1 }), n ? 800 : 0);
    return () => clearTimeout(timer);
  }, [junta?.id, live, n, total]);
  return n;
}

function Mensaje({ m }) {
  return (
    <motion.li className={`salaMensaje ${m.tipo}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
      <GesturePortrait id={m.de} size={38} alt="" />
      <div>
        <p className="salaQuien">
          <b>{nombreDe(m.de)}</b>
          <span>{m.para === "todos" ? "a todos" : <>a <b>{nombreDe(m.para)}</b></>}</span>
          <em>{TIPO[m.tipo]?.label}</em>
        </p>
        <p className="salaTexto">{m.texto}</p>
      </div>
    </motion.li>
  );
}

function Acuerdo({ junta, ready, onAskTeam }) {
  const { resumen, acciones, faltantes } = junta.acuerdo;
  return (
    <motion.section className="salaAcuerdo" aria-label="Acuerdo del equipo" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
      <h3><GesturePortrait id="contratista" size={34} alt="" introduce /> Acuerdo del equipo</h3>
      <p>{resumen}</p>
      {acciones.length > 0 && (
        <ul>
          {acciones.map((a, i) => (
            <li key={i}>
              <GesturePortrait id={a.agente_id} size={34} alt="" />
              <div>
                <b>{a.titulo}</b>
                <small>{a.peticion}</small>
                <button className="btn primary sm" disabled={!ready} onClick={() => onAskTeam(a.peticion, a.agente_id)} aria-label={`Que lo haga el equipo: ${a.titulo}`}>
                  Que lo haga el equipo
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {faltantes.length > 0 && <p className="salaFaltantes"><b>Nos falta:</b> {faltantes.join(" · ")}</p>}
    </motion.section>
  );
}

function Panel({ crew, profile, ready, animado, onAskTeam, onClose }) {
  const { juntas, actividad, enCurso, aviso, auto } = crew;
  const [vista, setVista] = useState("junta");
  const [elegida, setElegida] = useState(null);
  const [tema, setTema] = useState("");
  const panel = useRef(null);
  const hilo = useRef(null);
  const ultima = juntas[0];
  const live = enCurso && !!ultima && !ultima.fin && !ultima.error;
  const convocando = enCurso && !live;
  const junta = convocando ? null : (!enCurso && juntas.find((j) => j.id === elegida)) || ultima;
  const n = useRitmo(junta, live);
  const mensajes = junta?.mensajes.slice(0, n) ?? [];
  const completa = junta && n >= junta.mensajes.length;

  useEffect(() => panel.current.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (live || junta?.acuerdo) hilo.current?.scrollTo({ top: hilo.current.scrollHeight, behavior: animado ? "smooth" : "auto" });
  }, [n, live, junta?.acuerdo]);

  const convocar = (event) => {
    event.preventDefault();
    const detalle = tema.trim();
    setElegida(null);
    setVista("junta");
    setTema("");
    void startJunta({ tema: detalle ? "alerta" : "bienvenida", detalle, profile: withSales(profile), manual: true });
  };

  return (
    <motion.aside ref={panel} id="salaPanel" className="salaPanel" role="dialog" aria-label="Sala del equipo" tabIndex={-1}
      initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
      <header>
        <div>
          <h2>Sala del equipo</h2>
          <p>
            {convocando ? "Convocando al equipo…" : junta
              ? `${cuantos(junta.agentes.length, "agente", "agentes")} · ${cuantos(mensajes.length, "mensaje", "mensajes")} · ${junta.simulado ? "simulación, sin IA" : cuantos(junta.llamadas, "llamada a IA", "llamadas a IA")}`
              : `${CATALOG.length} agentes disponibles`}
          </p>
        </div>
        <button className="close" onClick={onClose} aria-label="Cerrar la sala del equipo"><X size={16} /></button>
      </header>

      <div className="salaVistas">
        <div className="segmented" role="group" aria-label="Vista">
          <button className={vista === "junta" ? "on" : ""} aria-pressed={vista === "junta"} onClick={() => setVista("junta")}>Junta</button>
          <button className={vista === "actividad" ? "on" : ""} aria-pressed={vista === "actividad"} onClick={() => setVista("actividad")}>Actividad</button>
        </div>
        {vista === "junta" && !enCurso && juntas.length > 1 && (
          <select aria-label="Juntas anteriores" value={junta.id} onChange={(e) => setElegida(e.target.value)}>
            {juntas.map((j) => <option key={j.id} value={j.id}>{timeAgo(j.at)} · {j.motivo}</option>)}
          </select>
        )}
      </div>

      {vista === "junta" ? (
        <>
          <Mesa agentes={junta?.agentes ?? EQUIPO} estados={live ? junta.estados : {}} mensaje={live ? mensajes.at(-1) : null} vuela={animado} />
          <div className="salaHilo" ref={hilo} tabIndex={0} role="region" aria-label="Conversación de la junta">
            {junta && <p className="salaMotivo">{junta.motivo}{junta.detalle ? `: ${junta.detalle}` : ""}</p>}
            {junta?.simulado && <p className="salaAviso">Junta simulada, sin IA: solo revisa qué datos hay en tu perfil.</p>}
            {!junta && !convocando && <p className="salaVacio">Convoca una junta: varios agentes revisarán tu negocio a la vez, se responderán y te propondrán qué hacer.</p>}
            <ol>{mensajes.map((m) => <Mensaje key={m.id} m={m} />)}</ol>
            {live && completa && <p className="salaPensando">{junta.estados.contratista === "pensando" ? "El Contratista está cerrando el acuerdo…" : "El equipo está pensando…"}</p>}
            {completa && junta.acuerdo && <Acuerdo junta={junta} ready={ready} onAskTeam={onAskTeam} />}
            {completa && junta.error && <p className="salaAviso">{junta.error}</p>}
          </div>
        </>
      ) : (
        <div className="salaHilo" tabIndex={0} role="region" aria-label="Actividad de los agentes">
          {!actividad.length && <p className="salaVacio">Aquí verás lo que va haciendo cada agente.</p>}
          <ol>
            {actividad.map((a) => (
              <li key={a.id} className="salaMensaje">
                <GesturePortrait id={a.agente_id} size={34} alt="" />
                <div>
                  <p className="salaQuien"><b>{nombreDe(a.agente_id)}</b><span>{timeAgo(a.at)}</span></p>
                  <p>{a.texto}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      <footer>
        {aviso && <p className="salaAviso">{aviso}</p>}
        <form onSubmit={convocar}>
          <input value={tema} onChange={(e) => setTema(e.target.value)} maxLength={500} aria-label="Tema de la junta (opcional)" placeholder="¿Qué quieres que revisen?" />
          {enCurso
            ? <button type="button" className="btn ghost sm" onClick={cancelJunta}>Detener</button>
            : <button className="btn primary sm" disabled={!ready || !hasBusinessBasics(profile)}>Convocar junta</button>}
        </form>
        <label className="salaAuto">
          <input type="checkbox" role="switch" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
          <span>Juntas automáticas</span>
          <small>{autoUsadas(crew)} de {MAX_AUTO} hoy</small>
        </label>
      </footer>
    </motion.aside>
  );
}

export default function CrewRoom({ profile, ready, onAskTeam }) {
  const crew = useCrew();
  const animado = useGesturesEnabled();
  const [globo, setGlobo] = useState(null);
  const muelle = useRef(null);
  const estuvoAbierta = useRef(false);
  const { juntas, enCurso, trabajando, ultimo, aviso, abierta: open } = crew;
  const setOpen = openCrew;

  useEffect(() => setCrewBusiness(profile), [profile]);

  useEffect(() => {
    if (!ultimo) return;
    setGlobo(ultimo);
    const timer = setTimeout(() => setGlobo(null), 4500);
    return () => clearTimeout(timer);
  }, [ultimo]);

  useEffect(() => {
    if (!open) {
      if (estuvoAbierta.current) muelle.current?.focus({ preventScroll: true });
      return;
    }
    estuvoAbierta.current = true;
    const escape = (event) => { if (event.key === "Escape") setOpen(false); };
    // En el celular la hoja tapa la página a la que se acaba de navegar.
    const navegar = () => { if (window.matchMedia("(max-width: 720px)").matches) setOpen(false); };
    document.addEventListener("keydown", escape);
    window.addEventListener("hashchange", navegar);
    return () => {
      document.removeEventListener("keydown", escape);
      window.removeEventListener("hashchange", navegar);
    };
  }, [open]);

  const enJunta = enCurso && juntas[0] && !juntas[0].fin && !juntas[0].error ? juntas[0].agentes : [];
  const estado = enJunta.length ? `${cuantos(enJunta.length, "agente", "agentes")} en junta`
    : enCurso ? "Convocando al equipo…"
    : trabajando.length ? `${trabajando.length} trabajando`
    : "Equipo disponible";
  const ocupados = enJunta.length ? enJunta : trabajando;
  const caras = (ocupados.length ? ocupados : ["contratista", ...EQUIPO]).slice(0, 3);

  return (
    <MotionConfig reducedMotion={animado ? "never" : "always"}>
      <div className={`sala ${animado ? "" : "quieta"}`}>
        <p className="srOnly" role="status">{estado}. {aviso || (!enCurso && juntas[0]?.acuerdo ? "El equipo llegó a un acuerdo." : "")}</p>
        {!open && (
          <button ref={muelle} className={`salaMuelle ${ocupados.length || enCurso ? "activo" : ""}`} onClick={() => setOpen(true)} aria-expanded={false} aria-haspopup="dialog">
            <span className="salaCaras">{caras.map((id) => <GesturePortrait key={id} id={id} size={36} alt="" working={ocupados.includes(id)} />)}</span>
            <span className="salaEstado"><span className="srOnly">Abrir la sala del equipo: </span>{estado}</span>
          </button>
        )}
        <AnimatePresence>
          {!open && globo && (
            <motion.button key="globo" className="salaBurbuja" tabIndex={-1} aria-hidden="true" onClick={() => setOpen(true)}
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} transition={{ duration: 0.25 }}>
              <GesturePortrait id={globo.agente_id} size={32} alt="" />
              <span><b>{nombreDe(globo.agente_id)}</b> {globo.texto}</span>
            </motion.button>
          )}
          {open && (
            <Panel key="panel" crew={crew} profile={profile} ready={ready} animado={animado} onClose={() => setOpen(false)}
              onAskTeam={(peticion, agente_id) => { setOpen(false); onAskTeam(peticion, agente_id); }} />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
