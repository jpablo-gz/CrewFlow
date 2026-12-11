import { useEffect, useReducer, useRef, useState } from "react";
import Shell from "./components/Shell.jsx";
import Home from "./pages/Home.jsx";
import Missions from "./pages/Missions.jsx";
import MissionDetail from "./pages/MissionDetail.jsx";
import Team, { AgentDetail } from "./pages/Team.jsx";
import Business from "./pages/Business.jsx";
import Deliverables, { DeliverableDetail } from "./pages/Deliverables.jsx";
import { detectMode, startMission, businessProfile } from "./lib/mission.js";
import { navigate, useRoute } from "./lib/router.js";
import { agentStatus, loadState, pendingApprovals, reducer, saveState } from "./lib/store.js";
import { CATALOG } from "./lib/agents.js";

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, loadState);
  const [mode, setMode] = useState(null);
  const request = useRef(null); // { id, controller } de la misión en curso
  const route = useRoute();

  useEffect(() => {
    let active = true;
    detectMode().then((result) => { if (active) setMode(result); });
    return () => { active = false; request.current?.controller.abort(); };
  }, []);
  useEffect(() => { saveState(state); }, [state]);

  const missions = state.order.map((id) => state.missions[id]);
  const running = missions.find((m) => m.phase === "running") || null;

  const start = async (need) => {
    if (request.current || !mode) return;
    const id = "m" + Date.now().toString(36);
    const controller = new AbortController();
    request.current = { id, controller };
    dispatch(["create", { id, need }]);
    navigate(`/misiones/${id}`);
    const emit = (type, data) => { if (!controller.signal.aborted) dispatch(["event", { id, type, data }]); };
    try {
      await startMission(need, emit, mode.transport, controller.signal);
      emit("done", {});
    } catch (e) {
      emit("error", { mensaje: e.message || "No se pudo conectar." });
    } finally {
      if (request.current?.id === id) request.current = null;
    }
  };

  const cancel = (id) => {
    if (request.current?.id !== id) return;
    request.current.controller.abort();
    request.current = null;
    dispatch(["event", { id, type: "cancel", data: {} }]);
  };

  const approve = (id, key, value) => dispatch(["approve", { id, key, value }]);

  const pending = missions.reduce((n, m) => n + pendingApprovals(m).length, 0);
  const working = CATALOG.filter((a) => agentStatus(a.id, state).k === "active").length;
  const badges = {
    misiones: running ? { n: 1, k: "active" } : null,
    equipo: working ? { n: working, k: "active" } : null,
    entregables: pending ? { n: pending, k: "approval" } : null,
  };

  const [section = "", a, b] = route;
  const home = <Home running={running} recent={missions.filter((m) => m !== running).slice(0, 3)} ready={!!mode} onStart={start} onCancel={cancel} />;
  let page;
  if (section === "misiones") page = a ? <MissionDetail key={a} m={state.missions[a]} onCancel={cancel} onApprove={approve} /> : <Missions missions={missions} />;
  else if (section === "equipo") page = a ? <AgentDetail key={a} id={a} state={state} /> : <Team state={state} />;
  else if (section === "negocio") page = <Business profile={businessProfile} missions={missions} />;
  else if (section === "entregables") page = a ? <DeliverableDetail key={a + b} m={state.missions[a]} dkey={b} onApprove={approve} /> : <Deliverables state={state} />;
  else page = home;

  return (
    <Shell section={["misiones", "equipo", "negocio", "entregables"].includes(section) ? section : ""} badges={badges} profile={businessProfile} mode={mode}>
      {page}
    </Shell>
  );
}
