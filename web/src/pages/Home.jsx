import { useRef, useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, Square } from "lucide-react";
import Background from "../components/Background.jsx";
import { AgentIcon, ProgressBar, StatusPill, ease } from "../components/ui.jsx";
import { href } from "../lib/router.js";
import { MISSION_STATUS, progress, timeAgo } from "../lib/store.js";

const EXAMPLES = [
  { label: "Aumentar ventas", text: "Quiero aumentar las ventas de mi negocio. Ayúdame a definir una prueba para esta semana." },
  { label: "Campaña con materiales listos", text: "Necesito una campaña para mis productos o servicios, con publicaciones listas para revisar." },
  { label: "¿Mis precios cubren costos?", text: "Necesito saber si mis precios cubren mis costos." },
  { label: "Pronóstico y compras", text: "¿Cuánto voy a vender las próximas semanas y qué insumos necesito comprar?" },
  { label: "Que mis clientes regresen", text: "Quiero que mis clientes regresen más seguido y recuperar a los que dejaron de venir." },
  { label: "Competencia y oportunidades", text: "¿Qué está haciendo la competencia cerca de mí y qué oportunidad tengo en las tardes?" },
];

export default function Home({ running, recent, ready, onStart, onCancel, mode }) {
  const [text, setText] = useState("");
  const ref = useRef();
  const blocked = !!running;
  const canSend = ready && !blocked && text.trim().length > 0;

  const submit = (e) => {
    e?.preventDefault();
    if (!canSend) return;
    onStart(text.trim());
    setText("");
  };

  return (
    <div className="page home">
      <section className="homeHero">
        <Background />
        <motion.div className="homeInner" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease }}>
          <img className="contractorPortrait" src={`${import.meta.env.BASE_URL}crewflow-mascot.png`} width="72" height="72" alt="Contratista de CrewFlow" />
          <span className="kicker">Contratista</span>
          {mode?.modo === 'pending' && <div className="configNotice" role="status"><b>Configuración de IA pendiente</b><p>Configura ANTHROPIC_API_KEY en el archivo .env del servidor y reinicia CrewFlow. El administrador del servidor puede consultar README.md.</p></div>}
          {mode?.modo === 'demo' && <p className="configNotice">Modo demo opcional. Las respuestas usan ejemplos ficticios de Café Brújula.</p>}
          <h1>¿Qué necesita tu negocio <em>hoy</em>?</h1>
          <p className="lede">Describe el reto. El Contratista arma el equipo, coordina el trabajo y te entrega un plan para revisar.</p>

          <form className="missionForm" onSubmit={submit}>
            <label htmlFor="need" className="srOnly">Describe qué necesita tu negocio</label>
            <textarea
              id="need"
              ref={ref}
              rows={4}
              maxLength={2000}
              value={text}
              placeholder="Describe el trabajo que necesitas, el resultado esperado y los límites que conoces."
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); }
              }}
              disabled={blocked}
            />
            <div className="formFoot">
              <span className="hint">{blocked ? "Hay una misión en curso. Espera a que termine o cancélala." : "Enter para encargar · Shift + Enter para otra línea"}</span>
              <button className="btn primary lg" type="submit" disabled={!canSend}>
                Encargar misión <ArrowRight size={17} />
              </button>
            </div>
          </form>

          <div className="examples" aria-label="Ejemplos de solicitudes">
            <span className="exLabel">Prueba con</span>
            {EXAMPLES.map((x) => (
              <button key={x.label} type="button" className="chip" onClick={() => { setText(x.text); ref.current?.focus(); }} disabled={blocked}>{x.label}</button>
            ))}
          </div>
        </motion.div>
      </section>

      {(running || recent.length > 0) && (
        <section className="homeSecondary">
          {running && (
            <div className="activeMission card">
              <div className="amTop">
                <StatusPill k="active">En curso</StatusPill>
                <span className="muted">{timeAgo(running.createdAt)}</span>
              </div>
              <a className="amNeed" href={href(`/misiones/${running.id}`)}>{running.need}</a>
              <ProgressBar value={progress(running)} />
              <div className="amFoot">
                <span className="team">{running.team.map((t) => <AgentIcon key={t.agente_id} id={t.agente_id} size={26} />)}</span>
                <button className="btn ghost sm" onClick={() => onCancel(running.id)}><Square size={11} fill="currentColor" /> Cancelar</button>
                <a className="btn primary sm" href={href(`/misiones/${running.id}`)}>Ver misión <ArrowRight size={14} /></a>
              </div>
            </div>
          )}
          {recent.length > 0 && (
            <div className="recent">
              <div className="secHead"><h2>Recientes</h2><a href={href("/misiones")}>Ver todas</a></div>
              <ul>
                {recent.map((m) => (
                  <li key={m.id}>
                    <a href={href(`/misiones/${m.id}`)}>
                      <span className="rNeed">{m.need}</span>
                      <StatusPill k={MISSION_STATUS[m.phase].k}>{MISSION_STATUS[m.phase].label}</StatusPill>
                      <span className="muted rTime">{timeAgo(m.createdAt)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
