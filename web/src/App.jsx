import { lazy, Suspense, useCallback, useEffect, useReducer, useRef, useState } from "react";
import { AnimatePresence, MotionConfig } from "motion/react";
import { download } from "./lib/export.js";
import Shell from "./components/Shell.jsx";
import { Celebration, CrewLoading } from "./components/CrewStage.jsx";
import CrewRoom from "./components/CrewRoom.jsx";
import { lineaDeVoz } from "./lib/guion.js";
import { callar, decir } from "./lib/voz.js";
import { logActivity, nombreDe, startJunta } from "./lib/crew.js";
import { withSales } from "./lib/sales.js";
import Home from "./pages/Home.jsx";
import Missions from "./pages/Missions.jsx";
import MissionDetail from "./pages/MissionDetail.jsx";
import Team, { AgentDetail } from "./pages/Team.jsx";
import Deliverables from "./pages/Deliverables.jsx";
import { detectMode, startMission } from "./lib/mission.js";
import { navigate, useRoute } from "./lib/router.js";
import {
  agentStatus,
  businessState,
  consulted,
  loadState,
  pendingApprovals,
  reducer,
  saveState,
} from "./lib/store.js";
import { loadProfile, saveProfile, emptyBusiness } from "./lib/profile.js";
import { businessIdentity, hasBusinessBasics } from "../../src/business.mjs";
import { CATALOG } from "./lib/agents.js";

const Business = lazy(() => import("./pages/Business.jsx"));
const Intake = lazy(() => import("./pages/Intake.jsx"));
const Sales = lazy(() => import("./pages/Sales.jsx"));

// Cuenta en la Sala del equipo lo que pasa en la misión.
function logMission(type, d) {
  const log = (agente_id, texto, tipo) => logActivity({ agente_id, texto, tipo });
  if (type === "estado") {
    if (d.estado === "Activo") log(d.agente_id, d.nota || "Empezó su parte de la misión.", "trabajando");
    else if (d.estado === "Completado") log(d.agente_id, d.nota || "Terminó su parte de la misión.", "listo");
    else if (d.estado === "Con error") log(d.agente_id, d.nota || "No pudo terminar su parte.", "error");
    else if (d.estado === "Esperando información") log(d.agente_id, "", "listo");
  } else if (type === "contratista" && d.fase !== "listo") log("contratista", d.mensaje, "trabajando");
  // "nota": revisar o consultar no significa que el agente dejó de trabajar.
  else if (type === "revision") log(d.de, `A ${nombreDe(d.para)}: ${d.texto}`, "nota");
  else if (type === "documentos") log(d.agente_id, consulted(d.fuentes), "nota");
  else if (type === "final") log("contratista", `Entregable listo: ${d.titulo}`, "listo");
  else if (type === "done") log("contratista", "", "fin");
  else if (type === "error") log("contratista", d.mensaje, "fin");
  else if (type === "cancel") log("contratista", "La misión se canceló.", "fin");
}

export default function App({ accountAction }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadState);
  const [profile, setProfile] = useState(loadProfile);
  const [storageError, setStorageError] = useState("");
  const [mode, setMode] = useState(null);
  const request = useRef(null); // { id, controller } de la misión en curso
  const route = useRoute();
  const [party, setParty] = useState(false);
  const endParty = useCallback(() => setParty(false), []);

  useEffect(() => {
    let active = true;
    detectMode().then((result) => {
      if (active) setMode(result);
    });
    return () => {
      active = false;
      request.current?.controller.abort();
      callar();
    };
  }, []);
  useEffect(() => {
    try {
      saveState(state);
      setStorageError("");
    } catch {
      setStorageError(
        "No se pudo guardar el historial. Exporta una copia antes de cerrar la página.",
      );
    }
  }, [state]);

  const activeState = businessState(state, profile);
  const missions = activeState.order.map((id) => activeState.missions[id]);
  const running =
    missions.find((m) => ["running", "preparing"].includes(m.phase)) || null;

  const emitFor = (id, controller, porVoz) => (type, data) => {
    if (controller.signal.aborted) return;
    dispatch(["event", { id, type, data }]);
    logMission(type, data);
    const linea = porVoz && lineaDeVoz(type, data);
    if (linea) void decir([linea], { cede: true });
  };
  const start = (need, agentId, previous, porVoz) => {
    if (request.current || !["claude", "demo"].includes(mode?.modo)) return;
    const id = crypto.randomUUID();
    const m = {
      id,
      need,
      modo: mode.modo,
      simulationVersion: mode.modo === "demo" ? 2 : null,
      profile: withSales(profile || emptyBusiness()),
      agentId,
      revisionOf: previous?.id,
      answers: previous
        ? [
            {
              pregunta: "Propuesta anterior para revisar",
              respuesta: JSON.stringify({
                need: previous.need,
                final: previous.final,
                entregables: previous.entregables,
                decisiones: previous.approvals,
              }, (key, value) => key === "lienzo" || key === "base64" ? undefined : value).slice(0, 14000),
            },
          ]
        : [],
    };
    dispatch(["create", m]);
    navigate(`/misiones/${id}`);
    void execute(m, porVoz);
  };
  const execute = async (m, porVoz) => {
    if (request.current || !["claude", "demo"].includes(mode?.modo)) return;
    const controller = new AbortController();
    request.current = { id: m.id, controller };
    const emit = emitFor(m.id, controller, porVoz);
    emit("execute", {});
    try {
      await startMission(m.need, emit, mode.transport, controller.signal, {
        need: m.need,
        profile: m.profile,
        agentId: m.agentId,
        answers: m.answers,
      });
      emit("done", {});
    } catch (error) {
      emit("error", {
        mensaje: error.message || "No se pudo ejecutar la misión.",
      });
    } finally {
      if (request.current?.id === m.id) request.current = null;
    }
  };

  const cancel = (id) => {
    if (request.current?.id !== id) return;
    request.current.controller.abort();
    request.current = null;
    dispatch(["event", { id, type: "cancel", data: {} }]);
    logMission("cancel", {});
  };

  const updateProfile = (value) => {
    const next = saveProfile(value);
    if (
      request.current &&
      (next.id !== profile?.id ||
        businessIdentity(next) !== businessIdentity(profile))
    )
      cancel(request.current.id);
    setProfile(next);
    return next;
  };
  const ready = ["claude", "demo"].includes(mode?.modo);
  // La demo sin servidor no tiene quién convoque la junta.
  const meet = ready && mode.transport === "server"
    ? ({ profile: current, ...junta }) => startJunta({ ...junta, profile: withSales(current) })
    : undefined;
  const saveFromFiles = (value, detalle) => {
    const saved = updateProfile(value);
    void meet?.({ tema: "archivo", detalle, profile: saved });
  };

  const finishIntake = (value) => {
    const saved = updateProfile(value);
    void meet?.({ tema: "bienvenida", profile: saved });
    setParty(true);
    navigate("/");
  };

  const approve = (id, key, value) => dispatch(["approve", { id, key, value }]);

  const pending = missions.reduce((n, m) => n + pendingApprovals(m).length, 0);
  const working = CATALOG.filter(
    (a) => agentStatus(a.id, activeState).k === "active",
  ).length;
  const badges = {
    misiones: running ? { n: 1, k: "active" } : null,
    equipo: working ? { n: working, k: "active" } : null,
    entregables: pending ? { n: pending, k: "approval" } : null,
  };

  const [section = "", a] = route;
  const home = (
    <Home
      profile={profile}
      onProfile={saveFromFiles}
      running={running}
      recent={missions.filter((m) => m !== running).slice(0, 3)}
      ready={ready}
      mode={mode}
      onStart={(need, porVoz) => start(need, undefined, undefined, porVoz)}
      onCancel={cancel}
    />
  );
  let page;
  if (section === "misiones")
    page = a ? (
      <MissionDetail
        key={a}
        m={activeState.missions[a]}
        onApprove={approve}
        onRetry={(m) => start(m.need, m.agentId, m)}
        onLienzo={(data) => dispatch(["event", { id: a, type: "lienzo", data }])}
      />
    ) : (
      <Missions
        missions={missions}
        onExport={() =>
          download(
            "crewflow-respaldo.json",
            JSON.stringify({ profile, state: activeState }, null, 2),
            "application/json",
          )
        }
      />
    );
  else if (section === "equipo")
    page = a ? (
      <AgentDetail
        key={a}
        id={a}
        state={activeState}
        ready={ready && !running}
        onRun={(need) => start(need, a)}
      />
    ) : (
      <Team state={activeState} />
    );
  else if (section === "negocio")
    page = a === "nuevo" ? (
      <Intake key="nuevo" mode={mode} replaces={profile?.nombre} onSave={finishIntake} />
    ) : (
      <Business
        key={profile?.id || "new"}
        profile={profile}
        mode={mode}
        onSave={updateProfile}
        onFiles={saveFromFiles}
      />
    );
  else if (section === "ventas")
    page = (
      <Sales
        vista={a}
        profile={profile}
        onSaveProfile={updateProfile}
        onAskTeam={ready && !running ? (need) => start(need) : undefined}
        onMeet={meet}
      />
    );
  else if (section === "entregables")
    page = a ? (
      <MissionDetail
        key={a}
        m={activeState.missions[a]}
        onApprove={approve}
        onRetry={(m) => start(m.need, m.agentId, m)}
        onLienzo={(data) => dispatch(["event", { id: a, type: "lienzo", data }])}
      />
    ) : (
      <Deliverables state={activeState} onApprove={approve} />
    );
  else page = home;

  const worker = running && {
    id: Object.keys(running.estados).find((id) => running.estados[id] === "Activo") || "contratista",
  };

  return (
    <MotionConfig reducedMotion="never">
    <AnimatePresence>{party && <Celebration key="party" onDone={endParty} />}</AnimatePresence>
    <Shell
      accountAction={accountAction}
      worker={worker}
      section={
        ["ventas", "misiones", "equipo", "negocio", "entregables"].includes(section)
          ? section
          : ""
      }
      badges={badges}
      profile={profile || emptyBusiness()}
      mode={mode}
    >
      {storageError && (
        <p className="configNotice" role="alert">
          {storageError}
        </p>
      )}
      <Suspense
        fallback={<CrewLoading>Abriendo…</CrewLoading>}
      >
        {!hasBusinessBasics(profile) ? (
          <Intake key="inicio" profile={profile} mode={mode} onSave={finishIntake} />
        ) : (
          page
        )}
      </Suspense>
    </Shell>
    <CrewRoom
      profile={hasBusinessBasics(profile) ? profile : null}
      ready={ready && !running}
      onAskTeam={(need) => start(need)}
    />
    </MotionConfig>
  );
}
