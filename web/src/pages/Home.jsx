import { useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, ClipboardList, Mic, Paperclip, Square, Store } from "lucide-react";
import Background from "../components/Background.jsx";
import CrewStage from "../components/CrewStage.jsx";
import FileDialog, { FileInput, NO_FILES } from "../components/FileReading.jsx";
import ModoVoz from "../components/ModoVoz.jsx";
import { AgentIcon, ProgressBar, StatusPill } from "../components/ui.jsx";
import { statusKey } from "../lib/agents.js";
import { href } from "../lib/router.js";
import { MISSION_STATUS, progress, timeAgo } from "../lib/store.js";
import { puedeOir } from "../lib/voz.js";
import "../voz.css";

export default function Home({
  profile,
  onProfile,
  running,
  recent,
  ready,
  onStart,
  onCancel,
  mode,
}) {
  const [text, setText] = useState("");
  const [picked, setPicked] = useState(null);
  const [notice, setNotice] = useState("");
  const [voz, setVoz] = useState(false);
  const [avisoVoz, setAvisoVoz] = useState("");
  const inputRef = useRef(null);
  const homeRef = useRef(null);
  const introRef = useRef(null);
  const composerRef = useRef(null);
  const measureRef = useRef(null);

  useLayoutEffect(() => {
    const home = homeRef.current;
    const intro = introRef.current;
    const composer = composerRef.current;
    let topInset = 0;
    let fadeDistance = 1;

    const updateScroll = () => {
      const distance = Math.max(
        0,
        -home.getBoundingClientRect().top + topInset,
      );
      home.style.setProperty(
        "--intro-opacity",
        Math.max(0, 1 - distance / fadeDistance),
      );
      composer.classList.toggle(
        "isDocked",
        composer.getBoundingClientRect().top <= topInset + 17,
      );
    };
    const measure = () => {
      topInset =
        document.querySelector(".mobileTop")?.getBoundingClientRect().height ||
        0;
      const bottomInset =
        document.querySelector(".tabbar")?.getBoundingClientRect().height || 0;
      const available = window.innerHeight - topInset - bottomInset;
      const groupHeight = intro.offsetHeight + composer.offsetHeight;
      const space = Math.max(24, (available - groupHeight) / 2);
      home.style.setProperty("--home-start-space", `${space}px`);
      home.style.setProperty("--home-end-space", `${space + bottomInset}px`);
      home.style.setProperty("--home-top-inset", `${topInset}px`);
      home.style.setProperty("--composer-height", `${composer.offsetHeight}px`);
      home.style.setProperty(
        "--home-main-bottom",
        getComputedStyle(home.parentElement).paddingBottom,
      );
      fadeDistance = Math.max(1, space + intro.offsetHeight * 0.7);
      updateScroll();
    };
    // Update only CSS values so scrolling never re-renders the input.
    const onScroll = updateScroll;
    measureRef.current = measure;
    const observer = new ResizeObserver(measure);
    observer.observe(intro);
    observer.observe(composer);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", measure);
      measureRef.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
    measureRef.current?.();
  }, [text, mode?.modo]);
  const blocked = !!running;
  const canStart = ready && !blocked;
  const canSend = canStart && text.trim().length > 0;

  const send = (need, porVoz) => {
    if (!canStart || !need.trim()) return;
    onStart(need.trim(), porVoz);
    setText("");
  };
  const submit = (e) => {
    e?.preventDefault();
    send(text);
  };

  return (
    <div className="page home" ref={homeRef}>
      <div className="homeBackdrop">
        <Background />
      </div>
      <div className="homeIntro" ref={introRef}>
        <img className="homeLogo" src={`${import.meta.env.BASE_URL}crewflow-mascot.webp`} width="84" height="64" alt="CrewFlow" />
        <h1>
          ¿Qué necesita tu negocio <span>hoy</span>?
        </h1>
        {["sucursal", "linea", "ambas"].includes(profile?.modalidad) && (
          <div className="homeSales">
            {profile.modalidad !== "linea" && <a className="btn ghost sm" href={href("/ventas/pos")}><Store size={16} /> Abrir punto de venta</a>}
            {profile.modalidad !== "sucursal" && <a className="btn ghost sm" href={href("/ventas/pedidos")}><ClipboardList size={16} /> Ver pedidos</a>}
          </div>
        )}
      </div>
      <div className="homeComposer" ref={composerRef}>
        <form className="missionForm" onSubmit={submit}>
          <label htmlFor="need" className="srOnly">
            Describe el problema a resolver sobre tu negocio
          </label>
          {mode?.archivos ? (
            <label className="attachButton" title="Adjuntar archivos">
              <FileInput onFiles={setPicked} aria-label="Adjuntar archivos" />
              <Paperclip size={20} aria-hidden="true" />
            </label>
          ) : (
            <button
              type="button"
              className="attachButton"
              aria-label="Adjuntar archivos"
              title="Adjuntar archivos"
              disabled={!mode}
              onClick={() => setNotice(NO_FILES)}
            >
              <Paperclip size={20} aria-hidden="true" />
            </button>
          )}
          {puedeOir && (
            <button
              type="button"
              className="attachButton micButton"
              aria-label="Hablar"
              aria-haspopup="dialog"
              title="Hablar con el Contratista"
              disabled={!canStart}
              onClick={() => { setAvisoVoz(""); setVoz(true); }}
            >
              <Mic size={20} aria-hidden="true" />
              <span>Hablar</span>
            </button>
          )}
          <textarea
            id="need"
            ref={inputRef}
            rows={1}
            maxLength={2000}
            value={text}
            placeholder="describe el problema a resolver sobre tu negocio"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                submit();
              }
            }}
            disabled={blocked}
          />
          <button
            className="btn primary missionSend"
            type="submit"
            disabled={!canSend}
          >
            enviar
          </button>
        </form>
        {notice && (
          <p className="homeSetup" role="status">
            {notice}. <a href={href("/negocio")}>Llenar los datos a mano</a>
          </p>
        )}
        {avisoVoz && <p className="homeSetup" role="status">{avisoVoz}</p>}
        {mode?.modo === "pending" && (
          <p className="homeSetup" role="status">{mode.message}</p>
        )}
      </div>

      <section className="homeSecondary">
        {running && (
          <div className="activeMission card">
            <div className="amTop">
              <StatusPill k="active">En curso</StatusPill>
              <span className="muted">{timeAgo(running.createdAt)}</span>
            </div>
            <a className="amNeed" href={href(`/misiones/${running.id}`)}>
              {running.need}
            </a>
            <ProgressBar value={progress(running)} />
            <CrewStage
              variant="row"
              size={52}
              label="Equipo de la misión en curso"
              lead={{ state: "active", says: running.plan ? undefined : "Estoy eligiendo a tu equipo" }}
              cast={running.team.map((t) => ({ id: t.agente_id, state: statusKey(running.estados[t.agente_id]) }))}
            />
            <div className="amFoot">
              <button
                className="btn ghost sm"
                onClick={() => onCancel(running.id)}
              >
                <Square size={11} fill="currentColor" /> Cancelar
              </button>
              <a
                className="btn primary sm"
                href={href(`/misiones/${running.id}`)}
              >
                Ver misión <ArrowRight size={14} />
              </a>
            </div>
          </div>
        )}
        <div className="recent">
          <div className="secHead">
            <h2>Recientes</h2>
            <a href={href("/misiones")}>Ver todas</a>
          </div>
          {!recent.length && (
            <p className="muted recentEmpty">
              <AgentIcon id="contratista" size={48} hover alt="" /> Tus misiones aparecerán aquí.
            </p>
          )}
          <ul>
            {recent.map((m) => (
              <li key={m.id}>
                <a href={href(`/misiones/${m.id}`)}>
                  <span className="rNeed">{m.need}</span>
                  <StatusPill k={MISSION_STATUS[m.phase].k}>
                    {MISSION_STATUS[m.phase].label}
                  </StatusPill>
                  <span className="muted rTime">{timeAgo(m.createdAt)}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>
      {voz && (
        <ModoVoz
          onLanzar={(need) => { setVoz(false); send(need, true); }}
          onCerrar={(need, aviso) => {
            setVoz(false);
            setAvisoVoz(aviso);
            setText((actual) => (actual.trim() ? actual : need));
          }}
        />
      )}
      {picked && (
        <FileDialog files={picked} profile={profile} onSave={onProfile} onClose={() => setPicked(null)} />
      )}
    </div>
  );
}
