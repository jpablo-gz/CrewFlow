import { lazy, Suspense, useEffect, useReducer, useRef, useState } from "react";
import { download } from "./lib/export.js";
import Shell from "./components/Shell.jsx";
import Home from "./pages/Home.jsx";
import Missions from "./pages/Missions.jsx";
import MissionDetail from "./pages/MissionDetail.jsx";
import Team, { AgentDetail } from "./pages/Team.jsx";
import Deliverables, { DeliverableDetail } from "./pages/Deliverables.jsx";
import { detectMode, startMission } from "./lib/mission.js";
import { navigate, useRoute } from "./lib/router.js";
import {
  agentStatus,
  businessState,
  loadState,
  pendingApprovals,
  reducer,
  saveState,
} from "./lib/store.js";
import { loadProfile, saveProfile, emptyBusiness } from "./lib/profile.js";
import { businessIdentity, hasBusinessBasics } from "../../src/business.mjs";
import { CATALOG } from "./lib/agents.js";

const Business = lazy(() => import("./pages/Business.jsx"));

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, loadState);
  const [profile, setProfile] = useState(loadProfile);
  const [storageError, setStorageError] = useState("");
  const [mode, setMode] = useState(null);
  const request = useRef(null); // { id, controller } de la misión en curso
  const route = useRoute();

  useEffect(() => {
    let active = true;
    detectMode().then((result) => {
      if (active) setMode(result);
    });
    return () => {
      active = false;
      request.current?.controller.abort();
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

  const emitFor = (id, controller) => (type, data) => {
    if (!controller.signal.aborted) dispatch(["event", { id, type, data }]);
  };
  const start = (need, agentId, previous) => {
    if (request.current || !["claude", "demo"].includes(mode?.modo)) return;
    const id = crypto.randomUUID();
    const m = {
      id,
      need,
      modo: mode.modo,
      simulationVersion: mode.modo === "demo" ? 2 : null,
      profile: structuredClone(profile || emptyBusiness()),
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
              }).slice(0, 14000),
            },
          ]
        : [],
    };
    dispatch(["create", m]);
    navigate(`/misiones/${id}`);
    void execute(m);
  };
  const execute = async (m) => {
    if (request.current || !["claude", "demo"].includes(mode?.modo)) return;
    const controller = new AbortController();
    request.current = { id: m.id, controller };
    const emit = emitFor(m.id, controller);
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

  const [section = "", a, b] = route;
  const home = (
    <Home
      running={running}
      recent={missions.filter((m) => m !== running).slice(0, 3)}
      ready={["claude", "demo"].includes(mode?.modo)}
      mode={mode}
      onStart={start}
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
        ready={["claude", "demo"].includes(mode?.modo) && !running}
        onRun={(need) => start(need, a)}
      />
    ) : (
      <Team state={activeState} />
    );
  else if (section === "negocio")
    page = (
      <Business
        key={profile?.id || "new"}
        profile={profile}
        onSave={updateProfile}
      />
    );
  else if (section === "entregables")
    page = a ? (
      <DeliverableDetail
        key={a + b}
        m={activeState.missions[a]}
        dkey={b}
        onApprove={approve}
      />
    ) : (
      <Deliverables state={activeState} />
    );
  else page = home;

  return (
    <Shell
      section={
        ["misiones", "equipo", "negocio", "entregables"].includes(section)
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
        fallback={
          <p role="status" className="configNotice">
            Abriendo el perfil…
          </p>
        }
      >
        {!hasBusinessBasics(profile) ? (
          <Business
            onboarding
            profile={profile}
            onSave={(value) => {
              updateProfile(value);
              navigate("/");
            }}
          />
        ) : (
          page
        )}
      </Suspense>
    </Shell>
  );
}
