// Estado de la aplicación: varias misiones, cada una con su progreso, entregables
// y aprobaciones. Se guarda en el navegador para que el historial sobreviva a recargas.
import {
  businessIdentity,
  normalizedIdentity,
} from "../../../src/business.mjs";
import { SHORT } from "./agents.js";
import { refreshSimulation } from "../../../src/demo-content.mjs";

const KEY = "crewflow.missions.v1";
const msg = (role, text, extra = {}) => ({
  role,
  text,
  at: Date.now(),
  ...extra,
});

export const emptyMission = (id, need) => ({
  id,
  need,
  createdAt: Date.now(),
  phase: "preparing",
  contractor: "analizando",
  messages: [msg("user", need)],
  plan: null,
  team: [],
  estados: {},
  entregables: {},
  final: null,
  approvals: {},
});

// Eventos del Contratista sobre UNA misión (misma lógica que la versión anterior).
function missionReducer(s, type, d) {
  switch (type) {
    case "execution_mode":
      return { ...s, modo: d.modo, simulationVersion: d.simulationVersion };
    case "execute":
      return { ...s, phase: "running", contractor: "coordinando" };
    case "preparing":
      return { ...s, ...d, phase: "preparing", contractor: "analizando" };
    case "solicitud_refuerzo":
      return {
        ...s,
        messages: [
          ...s.messages,
          msg(
            "system",
            `Se necesita otro especialista: ${SHORT[d.agente_id]}. ${d.motivo} Puedes crear una revisión con ese agente.`,
          ),
        ],
      };
    case "contratista":
      return {
        ...s,
        contractor: d.fase === "analizando" && s.plan ? s.contractor : d.fase,
      };
    case "plan":
      return {
        ...s,
        phase: "running",
        plan: d,
        team: d.equipo,
        contractor: "coordinando",
        messages: [
          ...s.messages,
          msg("contratista", d.interpretacion),
          msg(
            "system",
            `Equipo: ${d.equipo.map((m) => SHORT[m.agente_id]).join(" · ")}`,
          ),
        ],
      };
    case "estado":
      return { ...s, estados: { ...s.estados, [d.agente_id]: d.estado } };
    case "refuerzo":
      return {
        ...s,
        team: [
          ...s.team,
          {
            agente_id: d.agente_id,
            mision: d.mision,
            depende_de: [d.solicitado_por],
            refuerzo: true,
            motivo: d.motivo,
          },
        ],
        messages: [
          ...s.messages,
          msg(
            "system",
            `${SHORT[d.solicitado_por]} pidió sumar a ${SHORT[d.agente_id]}`,
          ),
        ],
      };
    case "entregable":
      return {
        ...s,
        entregables: { ...s.entregables, [d.agente_id]: d },
        messages: [
          ...s.messages,
          msg("system", `${SHORT[d.agente_id]} entregó su trabajo`, {
            agent: d.agente_id,
          }),
        ],
      };
    case "final":
      return {
        ...s,
        final: d,
        finishedAt: Date.now(),
        messages: [
          ...s.messages,
          msg("contratista", d.titulo, { action: "resultado" }),
        ],
      };
    case "error":
      return {
        ...s,
        phase: "error",
        messages: [...s.messages, msg("error", d.mensaje)],
      };
    case "cancel":
      return {
        ...s,
        phase: "canceled",
        messages: [
          ...s.messages,
          msg(
            "system",
            "Misión cancelada. Puedes revisar los entregables recibidos.",
          ),
        ],
      };
    case "done":
      return s.phase === "running" ? { ...s, phase: "done" } : s;
    default:
      return s;
  }
}

export function reducer(state, action) {
  const [type, d] = action;
  if (type === "create")
    return {
      missions: {
        ...state.missions,
        [d.id]: {
          ...emptyMission(d.id, d.need),
          businessId: d.profile?.id,
          profile: d.profile,
          answers: d.answers || [],
          agentId: d.agentId,
          revisionOf: d.revisionOf,
          modo: d.modo,
          simulationVersion: d.simulationVersion,
        },
      },
      order: [d.id, ...state.order],
    };
  const m = state.missions[d?.id];
  if (!m) return state;
  const next =
    type === "approve"
      ? { ...m, approvals: { ...m.approvals, [d.key]: d.value } }
      : type === "remove"
        ? null
        : missionReducer(m, d.type, d.data);
  if (next === null) {
    const { [d.id]: _, ...rest } = state.missions;
    return { missions: rest, order: state.order.filter((x) => x !== d.id) };
  }
  return { ...state, missions: { ...state.missions, [d.id]: next } };
}

export function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (!raw?.order) throw new Error();
    // Retirar registros ficticios identificados por la versión anterior.
    raw.order = raw.order.filter((id) => {
      if (!raw.missions[id]) return false;
      if (!isLegacyExample(raw.missions[id])) return true;
      delete raw.missions[id];
      return false;
    });
    // Una misión que seguía en curso al cerrar la página ya no puede continuar.
    for (const id of raw.order) {
      raw.missions[id] = refreshSimulation(raw.missions[id]);
      const m = raw.missions[id];
      if (
        ["running", "preparing", "approval", "information"].includes(m?.phase)
      )
        raw.missions[id] = {
          ...m,
          phase: "canceled",
          messages: [
            ...m.messages,
            msg("system", "La misión se interrumpió al cerrar la página."),
          ],
        };
    }
    return raw;
  } catch {
    return { missions: {}, order: [] };
  }
}

export function saveState(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

// ---------- Derivados ----------
export const isStopped = (m) => m.phase === "error" || m.phase === "canceled";

// Estados visibles: lo que quedó en curso al detenerse se muestra como interrumpido.
export function effective(m) {
  if (!isStopped(m)) return { estados: m.estados, contractor: m.contractor };
  return {
    estados: Object.fromEntries(
      Object.entries(m.estados).map(([id, e]) => [
        id,
        e === "Activo" || e === "Esperando información" ? "Interrumpido" : e,
      ]),
    ),
    contractor: "interrumpido",
  };
}

export const MISSION_STATUS = {
  preparing: { label: "Revisando contexto", k: "active" },
  running: { label: "En curso", k: "active" },
  done: { label: "Lista para revisar", k: "done" },
  canceled: { label: "Cancelada", k: "interrupted" },
  error: { label: "Con error", k: "error" },
};

export function pendingApprovals(m) {
  const items = [];
  (m.final?.decisiones_para_aprobar || []).forEach(
    (t, i) =>
      !m.approvals[`final-${i}`] &&
      items.push({ key: `final-${i}`, text: t, source: "resultado" }),
  );
  for (const [id, d] of Object.entries(m.entregables)) {
    (d.decisiones_para_aprobar || []).forEach(
      (t, i) =>
        !m.approvals[`${id}-${i}`] &&
        items.push({ key: `${id}-${i}`, text: t, source: id }),
    );
  }
  return items;
}

export function progress(m) {
  const total = m.team.length + 1; // + integración del Contratista
  const done =
    Object.values(m.estados).filter((e) => e === "Completado").length +
    (m.final ? 1 : 0);
  return m.plan ? Math.min(1, done / total) : 0.04;
}

// Estado global de un agente en el catálogo, a partir de todas las misiones.
export function agentStatus(id, state) {
  const missions = state.order.map((x) => state.missions[x]);
  const running = missions.find((m) => m.phase === "running");
  if (running) {
    const e = running.estados[id];
    if (e === "Activo")
      return { k: "active", label: "Trabajando", mission: running.id };
    if (e === "Esperando información")
      return {
        k: "waiting",
        label: "Esperando información",
        mission: running.id,
      };
  }
  const awaiting = missions.find((m) =>
    pendingApprovals(m).some((p) => p.source === id),
  );
  if (awaiting)
    return {
      k: "approval",
      label: "Esperando aprobación",
      mission: awaiting.id,
    };
  const needsInfo = missions.find(
    (m) =>
      m.estados[id] === "Esperando información" &&
      m.entregables[id]?.preguntas_pendientes?.length,
  );
  if (needsInfo)
    return {
      k: "waiting",
      label: "Necesita información",
      mission: needsInfo.id,
    };
  const completed = missions.find(
    (m) => m.estados[id] === "Completado" || m.estados[id] === "Con error",
  );
  if (completed)
    return {
      k: completed.estados[id] === "Con error" ? "error" : "done",
      label: completed.estados[id] === "Con error" ? "Error" : "Completado",
      mission: completed.id,
    };
  const latest = missions[0];
  if (latest && latest.estados[id] === "En pausa")
    return { k: "paused", label: "En pausa", mission: latest.id };
  return { k: "idle", label: "Disponible" };
}

// Todas las tareas que un agente recibió, en todas las misiones.
export function agentTasks(id, state) {
  return state.order.flatMap((mid) => {
    const m = state.missions[mid];
    const t = m.team.find((x) => x.agente_id === id);
    return t
      ? [
          {
            mission: m,
            task: t,
            deliverable: m.entregables[id],
            estado: effective(m).estados[id],
          },
        ]
      : [];
  });
}

// Un contenido se muestra una vez por petición; los registros originales se conservan.
export function allDeliverables(state) {
  const seen = new Set();
  return [...new Set(state.order)].flatMap((mid) => {
    const m = state.missions[mid];
    if (!m) return [];
    // Agrupa también pruebas idénticas, sin mezclar peticiones, perfiles o revisiones.
    const scope = m.modo === "demo" && !m.revisionOf
      ? JSON.stringify([m.profile, m.need]) : mid;
    const unique = (content) => {
      const key = JSON.stringify([scope, String(content || "").replace(/\s+/g, " ").trim()]);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    };
    const out = [];
    if (m.final && unique(m.final.resultado_principal))
      out.push({
        mission: m,
        key: "resultado",
        kind: "propuesta",
        title: m.final.titulo,
        summary: firstLine(m.final.resultado_principal),
      });
    for (const t of m.team) {
      const d = m.entregables[t.agente_id];
      if (d && !d.error && unique(d.entregable || d.resumen))
        out.push({
          mission: m,
          key: t.agente_id,
          kind: "especialista",
          title: SHORT[t.agente_id],
          summary: d.resumen,
        });
    }
    return out;
  });
}

const firstLine = (md) =>
  String(md || "")
    .replace(/[*_#>`]/g, "")
    .split("\n")
    .find((l) => l.trim())
    ?.trim() || "";

export const timeAgo = (t) => {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return "hace un momento";
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return new Date(t).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
  });
};

export function isLegacyExample(mission) {
  return (
    (mission?.modo === "demo" && !(mission?.simulationVersion >= 1)) ||
    (!mission?.businessId &&
      !mission?.profile?.id &&
      normalizedIdentity(mission?.profile?.nombre) === "cafe brujula")
  );
}
export function businessState(state, profile) {
  const identity = businessIdentity(profile);
  const order = state.order.filter((id) => {
    const mission = state.missions[id];
    if (!mission || isLegacyExample(mission) || !profile || !mission.profile)
      return false;
    if (businessIdentity(mission.profile) !== identity) return false;
    const businessId = mission.businessId || mission.profile.id;
    return !businessId || businessId === profile.id;
  });
  return {
    order,
    missions: Object.fromEntries(order.map((id) => [id, state.missions[id]])),
  };
}
