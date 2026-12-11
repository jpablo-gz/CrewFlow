// Escenario del equipo: el Contratista al centro y los especialistas alrededor
// (ring) o reunidos en fila (row). Solo muestra el estado que recibe.
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Check, FileText } from "lucide-react";
import { AgentIcon } from "./ui.jsx";
import { CATALOG, portraitUrl, SHORT } from "../lib/agents.js";
import { useGesturesEnabled } from "../lib/motionPreference.js";

const CENTER = { x: 50, y: 48 };
// Media casilla de desfase: así nadie queda justo encima del Contratista.
const SLOTS = Object.fromEntries(
  CATALOG.map(({ id }, i) => {
    const angle = ((i + 0.5) / CATALOG.length) * 2 * Math.PI - Math.PI / 2;
    return [id, { x: 50 + 41 * Math.cos(angle), y: 47 + 36 * Math.sin(angle) }];
  }),
);
const slotOf = (id) => SLOTS[id] || CENTER;
const nameOf = (id) => SHORT[id] || "Contratista";

// state: idle | active | waiting | done | chosen | error | interrupted | away
const LOOK = {
  idle: { opacity: 0.45, scale: 1 },
  waiting: { opacity: 0.8, scale: 1 },
  chosen: { opacity: 1, scale: 1.18 },
  away: { opacity: 0.12, scale: 0.9 },
};

function Bubble({ id, className = "", children }) {
  return (
    <motion.p className={`stageBubble ${className}`} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.25 }}>
      {id && <AgentIcon id={id} size={28} alt="" />}
      <span>{id && <b>{nameOf(id)}</b>} {children}</span>
    </motion.p>
  );
}

function Actor({ id, state = "idle", says, size, slot, order = 0, gather, celebrate, speaking }) {
  return (
    <div
      className={`stageActor ${state} ${id === "contratista" ? "lead" : ""} ${speaking ? "speaking" : ""}`}
      style={slot && { left: `${slot.x}%`, top: `${slot.y}%` }}
    >
      <motion.span
        className="stageFigure"
        initial={gather ? { x: order % 2 ? 36 : -36, opacity: 0 } : false}
        animate={{ x: 0, ...(LOOK[state] || { opacity: 1, scale: 1 }) }}
        transition={{ duration: 0.45, delay: gather ? order * 0.08 : 0, ease: [0.22, 1, 0.36, 1] }}
      >
        <motion.span
          className="stageFigure"
          animate={celebrate ? { y: [0, -14, 0, -7, 0] } : { y: 0 }}
          transition={{ duration: 0.6, delay: celebrate ? 0.4 + order * 0.07 : 0 }}
        >
          <AgentIcon id={id} size={size} alt="" working={state === "active"} introduce={state === "chosen" || celebrate} />
        </motion.span>
        {state === "done" && !celebrate && <i className="stageMark ok" aria-hidden="true"><Check size={10} strokeWidth={3.5} /></i>}
        {(state === "error" || state === "interrupted") && <i className="stageMark err" aria-hidden="true">!</i>}
      </motion.span>
      <b>{nameOf(id)}</b>
      {says && !slot && <Bubble key={says}>{says}</Bubble>}
    </div>
  );
}

export default function CrewStage({ variant = "ring", lead, cast, flights = [], label, gather, celebrate, size = 64, className = "" }) {
  const moving = useGesturesEnabled();
  const ring = variant === "ring";
  // En el escenario habla uno a la vez, junto al Contratista: así los globos nunca se enciman.
  const speakers = ring ? cast.filter((c) => c.says) : [];
  const [turn, setTurn] = useState(0);
  const rotating = moving && speakers.length > 1;
  useEffect(() => {
    if (!rotating) return;
    const timer = setInterval(() => setTurn((t) => t + 1), 2600);
    return () => clearInterval(timer);
  }, [rotating]);
  const speaker = speakers[(speakers.length - 1 + turn) % speakers.length];
  const actor = (entry, order) => (
    <Actor key={entry.id} {...entry} order={order} size={size} slot={ring ? slotOf(entry.id) : null} speaking={entry.id === speaker?.id} gather={gather} celebrate={celebrate} />
  );
  // En fila, el Contratista queda en medio de su equipo.
  const half = Math.ceil(cast.length / 2);
  const crew = lead ? [...cast.slice(0, half), { ...lead, id: "contratista" }, ...cast.slice(half)] : cast;
  return (
    <div className={`crewStage ${variant} ${className}`} role="group" aria-label={label}>
      {crew.map(actor)}
      {ring && lead?.says && (
        <>
          <Bubble key={lead.says} className="leadBubble">{lead.says}</Bubble>
          <p className="stageCaption" aria-hidden="true">{lead.says}</p>
        </>
      )}
      {speaker && <Bubble key={speaker.id + speaker.says} id={speaker.id} className="castBubble">{speaker.says}</Bubble>}
      {moving && flights.map(({ id, from, to, delay = 0 }) => {
        const a = slotOf(from), b = slotOf(to);
        return (
          <motion.span
            key={id}
            className="stageFlight"
            aria-hidden="true"
            initial={{ x: `${a.x}%`, y: `${a.y}%`, opacity: 0 }}
            animate={{ x: `${b.x}%`, y: `${b.y}%`, opacity: [0, 1, 1, 0] }}
            transition={{ duration: 0.6, delay, ease: "easeInOut" }}
          >
            <i><FileText size={15} /></i>
          </motion.span>
        );
      })}
    </div>
  );
}

// Espera breve con una mascota en lugar de solo texto.
export function CrewLoading({ id = "contratista", children }) {
  return (
    <p role="status" className="crewLoading">
      <AgentIcon id={id} size={64} working alt="" />
      {children}
    </p>
  );
}

// Celebración al terminar la configuración: cubre la pantalla un segundo antes de mostrar Principal.
export function Celebration({ onDone }) {
  useEffect(() => {
    const timer = setTimeout(onDone, 1100);
    return () => clearTimeout(timer);
  }, [onDone]);
  return (
    <motion.div className="crewParty" role="status" exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
      {CATALOG.map(({ id }, i) => {
        const angle = (i / CATALOG.length) * 2 * Math.PI - Math.PI / 2;
        return (
          <span key={id} className="partySeat">
            <motion.img
              src={portraitUrl(id)}
              alt=""
              initial={{ x: "0vmin", y: "0vmin", scale: 0.2, rotate: -40 }}
              animate={{ x: `${Math.cos(angle) * 38}vmin`, y: `${Math.sin(angle) * 38}vmin`, scale: [0.2, 1.3, 1], rotate: [-40, 16, 0] }}
              transition={{ duration: 0.6, delay: i * 0.012, ease: [0.22, 1, 0.36, 1] }}
            />
          </span>
        );
      })}
      <motion.div className="partyCenter" initial={{ scale: 0.6 }} animate={{ scale: [0.6, 1.12, 1] }} transition={{ duration: 0.5 }}>
        <img src={`${import.meta.env.BASE_URL}crewflow-mascot.webp`} width="120" height="120" alt="" />
        <b>¡Tu equipo está listo!</b>
      </motion.div>
    </motion.div>
  );
}
