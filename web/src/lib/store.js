import { accountStorage } from "./accountStorage.js";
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

// Conversación del equipo: solo eventos reales, en orden de llegada.
const talk = (s, entry) => [...(s.charla || []), entry];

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
        charla: talk(s, {
          tipo: "plan",
          de: "contratista",
          texto: `Contraté a ${d.equipo.map((m) => SHORT[m.agente_id]).join(", ")}.`,
        }),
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
      return {
        ...s,
        estados: { ...s.estados, [d.agente_id]: d.estado },
        notas: { ...s.notas, [d.agente_id]: d.nota },
      };
    case "revision":
      return {
        ...s,
        charla: talk(s, {
          tipo: "revision",
          de: d.de,
          para: d.para,
          veredicto: d.veredicto,
          texto: d.texto,
        }),
      };
    case "documentos": {
      const previas = s.documentos?.[d.agente_id] || [];
      const nuevas = (d.fuentes || []).filter(
        (f) => !previas.some((p) => p.archivo === f.archivo && p.lugar === f.lugar),
      );
      if (!nuevas.length) return s;
      return {
        ...s,
        documentos: { ...s.documentos, [d.agente_id]: [...previas, ...nuevas] },
        charla: talk(s, { tipo: "documentos", de: d.agente_id, texto: consulted(nuevas) }),
      };
    }
    // Uso de una herramienta: "usando" abre una entrada y "lista"/"error" la completa.
    case "herramienta": {
      const charla = s.charla || [];
      const i = charla.findLastIndex((c) => c.tipo === "herramienta" && c.de === d.agente_id && c.nombre === d.nombre && c.estado === "usando");
      const entry = { tipo: "herramienta", de: d.agente_id, nombre: d.nombre, estado: d.estado, texto: d.resumen || "" };
      return { ...s, charla: d.estado !== "usando" && i >= 0 ? charla.with(i, entry) : [...charla, entry] };
    }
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
        charla: talk(s, {
          tipo: "refuerzo",
          de: d.solicitado_por,
          para: d.agente_id,
          texto: d.motivo,
        }),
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
        charla: talk(s, {
          tipo: d.error
            ? "error"
            : (s.charla || []).some((c) => c.para === d.agente_id && c.veredicto === "pide_cambio")
              ? "correccion"
              : "entrega",
          de: d.agente_id,
          texto: d.resumen,
        }),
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
        charla: talk(s, { tipo: "cierre", de: "contratista", texto: d.titulo }),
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
    // Resultado de reparar una vista del lienzo (html nuevo o fallo definitivo).
    case "lienzo": {
      const { agente_id, ...cambios } = d;
      const prev = s.entregables[agente_id];
      // Un html nuevo crea el bloque (llega aparte del entregable); un fallo solo marca uno existente.
      return prev && (prev.lienzo || cambios.html)
        ? { ...s, entregables: { ...s.entregables, [agente_id]: { ...prev, lienzo: { ...prev.lienzo, ...cambios } } } }
        : s;
    }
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
    const raw = JSON.parse(accountStorage.getItem(KEY));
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
  accountStorage.setItem(KEY, JSON.stringify(state));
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

const sameText = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// El resultado final ya reúne lo que pidieron los especialistas: lo suyo solo cuenta mientras no haya final.
// Una decisión repetida se cuenta y se muestra una vez.
export function pendingApprovals(m) {
  const seen = new Set();
  const items = [];
  const add = (list, source, prefix) =>
    (list || []).forEach((t, i) => {
      const n = sameText(t);
      if (seen.has(n)) return;
      seen.add(n);
      if (!m.approvals[prefix + i]) items.push({ key: prefix + i, text: t, source });
    });
  if (m.final) add(m.final.decisiones_para_aprobar, "resultado", "final-");
  else for (const [id, d] of Object.entries(m.entregables)) add(d.decisiones_para_aprobar, id, `${id}-`);
  return items;
}

export function progress(m) {
  if (m.phase === "done") return 1; // quien dejó preguntas pendientes también terminó
  const total = m.team.length + 1; // + integración del Contratista
  const done =
    Object.values(m.estados).filter((e) => e === "Completado").length +
    (m.final ? 1 : 0);
  return m.plan ? Math.min(1, done / total) : 0.04;
}

// Nivel de cada agente en el diagrama: uno más que sus dependencias.
export function teamLevels(team) {
  const level = {};
  const get = (id, seen = new Set()) => {
    if (level[id] != null) return level[id];
    if (seen.has(id)) return 1;
    seen.add(id);
    const deps = (team.find((x) => x.agente_id === id)?.depende_de || []).filter(
      (d) => team.some((t) => t.agente_id === d),
    );
    return (level[id] = deps.length
      ? 1 + Math.max(...deps.map((d) => get(d, seen)))
      : 1);
  };
  team.forEach((m) => get(m.agente_id));
  return level;
}

// Archivos y acciones externas que produjeron las herramientas de los agentes.
export const missionFiles = (m) => Object.values(m?.entregables || {}).flatMap((d) => d.archivos || []).map((f) => ({ ...f, negocio: m.profile?.nombre }));
export const missionActions = (m) =>
  Object.values(m?.entregables || {}).flatMap((d) => d.acciones || [])
    .map((a) => ({ ...a, estado: m.approvals?.[`accion-${a.id}`] || a.estado }));
export const toolUses = (m, id) => (m?.charla || []).filter((c) => c.tipo === "herramienta" && c.de === id);

// "Consultó ventas.xlsx, hoja Ventas"
export const consulted = (fuentes) =>
  fuentes?.length
    ? `Consultó ${fuentes.map((f) => [f.archivo, f.lugar].filter(Boolean).join(", ")).join("; ")}`
    : "";

// Revisiones vigentes: la última palabra de cada revisor, hasta que diga otra cosa.
// Si el revisor sigue con su propia tarea, su comentario cede el globo pronto.
export function currentReviews(m) {
  if (m.contractor === "listo") return [];
  const last = new Map();
  (m.charla || []).forEach((entry, i) => last.set(entry.de, { ...entry, i }));
  return [...last.values()].filter(
    (entry) =>
      entry.tipo === "revision" &&
      (m.estados[entry.de] !== "Activo" || entry.i >= m.charla.length - 2),
  );
}

// Globo de un agente en el diagrama: { text, tone } o null.
export function agentBubble(m, id) {
  const estado = m.estados[id];
  const nota = m.notas?.[id];
  if (estado === "Con error")
    return { text: m.entregables[id]?.resumen || nota || "No pude terminar mi tarea.", tone: "err" };
  const review = currentReviews(m).find((r) => r.de === id);
  if (review)
    return {
      text: `A ${SHORT[review.para] || "Contratista"}: ${review.texto}`,
      tone: review.veredicto === "pide_cambio" ? "warn" : "ok",
    };
  if (estado === "Activo" && nota?.startsWith("Corrigiendo"))
    return { text: nota, tone: "warn" };
  const docs = consulted(m.documentos?.[id]);
  if (docs && estado && estado !== "En pausa") return { text: docs, tone: "" };
  const task = m.team.find((t) => t.agente_id === id)?.mision;
  return estado === "Activo" && task ? { text: nota || task, tone: "" } : null;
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

// Solo resultados finales. El trabajo individual permanece en cada misión.
export function allDeliverables(state) {
  const seen = new Set();
  return [...new Set(state.order)].flatMap((mid) => {
    const m = state.missions[mid];
    if (!m?.final) return [];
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
    return out;
  });
}

// Primera línea con contenido: sin encabezados, tablas ni marcas de Markdown.
const firstLine = (md) =>
  String(md || "")
    .split("\n")
    .find((l) => l.trim() && !/^\s*(#|\||-{3,})/.test(l))
    ?.replace(/^\s*([-*•]|\d+[.)])\s+/, "")
    .replace(/\[(.+?)\]\(.+?\)/g, "$1")
    .replace(/[*_>`]/g, "")
    .trim() || "";

// Lo que se ve del resultado sin abrir el detalle. Los topes valen también cuando el
// modelo se pasa; las misiones sin `cifras` muestran un avance del texto.
export function finalView(f) {
  const cifras = (f.cifras || []).filter((c) => c?.valor).slice(0, 3);
  return {
    cifras,
    acciones: (f.acciones || []).filter((a) => a?.accion).sort((a, b) => a.prioridad - b.prioridad).slice(0, 3),
    avance: cifras.length || f.es_pieza ? "" : firstLine(f.resultado_principal),
  };
}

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
