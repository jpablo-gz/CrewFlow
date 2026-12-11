import { accountFetch } from "./accountStorage.js";
import { accountStorage } from "./accountStorage.js";
// Almacén de la sala del equipo: la junta en curso, el historial y la actividad de los agentes.
import { useSyncExternalStore } from "react";
import { businessIdentity } from "../../../src/business.mjs";
import { byId, SHORT } from "./agents.js";

export const MAX_AUTO = 5;
const MAX_JUNTAS = 20;
const MAX_ACTIVIDAD = 60;
const CLAVE = "crewflow.crew.v1.";

const esAgente = (id) => id === "contratista" || Object.hasOwn(byId, id);
export const nombreDe = (id) => (id === "contratista" ? "Contratista" : SHORT[id]);
const hoy = () => new Date().toLocaleDateString("sv");

// `trabajando`, `ultimo` y `abierta` viven solo en memoria: al recargar ya no son ciertos.
const vacio = { juntas: [], actividad: [], auto: true, autoHoy: { fecha: "", n: 0 }, enCurso: false, aviso: "", trabajando: [], ultimo: null, abierta: false };
let negocio = "";
let state = vacio;
let controller = null;
const listeners = new Set();

const esJunta = (j) =>
  typeof j?.id === "string" &&
  Array.isArray(j.agentes) && j.agentes.every(esAgente) &&
  Array.isArray(j.mensajes) && j.mensajes.every((m) => esAgente(m?.de) && (m.para === "todos" || esAgente(m.para)) && typeof m.texto === "string") &&
  (!j.acuerdo || (typeof j.acuerdo.resumen === "string" && Array.isArray(j.acuerdo.acciones) && j.acuerdo.acciones.every((a) => esAgente(a?.agente_id) && typeof a.titulo === "string" && typeof a.peticion === "string") &&
    Array.isArray(j.acuerdo.faltantes) && j.acuerdo.faltantes.every((f) => typeof f === "string")));

function cargar(id) {
  try {
    const s = JSON.parse(accountStorage.getItem(CLAVE + id)) ?? {};
    return {
      ...vacio,
      juntas: (Array.isArray(s.juntas) ? s.juntas : []).filter(esJunta).slice(0, MAX_JUNTAS)
        .map((j) => ({ ...j, estados: {}, error: j.fin ? "" : j.error || "La junta se interrumpió al cerrar la página." })),
      actividad: (Array.isArray(s.actividad) ? s.actividad : [])
        .filter((a) => esAgente(a?.agente_id) && typeof a.texto === "string" && Number.isFinite(a.at)).slice(0, MAX_ACTIVIDAD),
      auto: s.auto !== false,
      autoHoy: typeof s.autoHoy?.fecha === "string" && Number.isInteger(s.autoHoy.n) ? s.autoHoy : vacio.autoHoy,
    };
  } catch {
    return vacio;
  }
}

function set(cambios) {
  state = { ...state, ...cambios };
  if (negocio)
    try {
      const { juntas, actividad, auto, autoHoy } = state;
      accountStorage.setItem(CLAVE + negocio, JSON.stringify({ juntas, actividad, auto, autoHoy }));
    } catch { /* Sin espacio: la sala sigue funcionando en esta pestaña. */ }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useCrew = () => useSyncExternalStore(subscribe, getCrew);
export function getCrew() {
  return state;
}

/** Cambia al historial de este negocio. Lo hecho antes de que el negocio exista se conserva. */
export function setCrewBusiness(profile) {
  const id = profile ? profile.id || businessIdentity(profile) : "";
  if (id === negocio) return;
  cancelJunta();
  const previa = negocio ? [] : state.actividad;
  negocio = id;
  const cargado = cargar(id);
  state = { ...cargado, actividad: [...previa, ...cargado.actividad].slice(0, MAX_ACTIVIDAD) };
  set({});
}

export const autoUsadas = ({ autoHoy }) => (autoHoy.fecha === hoy() ? autoHoy.n : 0);
export const setAuto = (auto) => set({ auto });
export const openCrew = (abierta = true) => set({ abierta });

/**
 * Registra lo que hizo un agente. `tipo`: "trabajando" lo marca como ocupado, "nota" no
 * cambia su estado y cualquier otro lo libera; "fin" libera a todos (la misión terminó,
 * falló o se canceló).
 */
export function logActivity({ agente_id, texto, tipo = "listo" }) {
  if (!esAgente(agente_id)) return;
  const otros = state.trabajando.filter((id) => id !== agente_id);
  const entrada = { id: crypto.randomUUID(), agente_id, texto: String(texto ?? "").trim().slice(0, 240), tipo, at: Date.now() };
  set({
    trabajando: tipo === "fin" ? [] : tipo === "nota" ? state.trabajando : tipo === "trabajando" ? [...otros, agente_id] : otros,
    ...(entrada.texto && { actividad: [entrada, ...state.actividad].slice(0, MAX_ACTIVIDAD), ultimo: entrada }),
  });
}

function recibir(tipo, d, { auto, detalle }) {
  if (tipo === "junta") {
    const n = autoUsadas(state);
    return set({
      juntas: [{ ...d, detalle, at: Date.now(), mensajes: [], estados: {}, llamadas: 0 }, ...state.juntas].slice(0, MAX_JUNTAS),
      ...(auto && { autoHoy: { fecha: hoy(), n: n + 1 } }),
    });
  }
  const [junta, ...resto] = state.juntas;
  const poner = (cambios) => set({ juntas: [{ ...junta, ...cambios }, ...resto] });
  if (tipo === "agente")
    poner({
      estados: { ...junta.estados, [d.agente_id]: d.estado },
      llamadas: junta.llamadas + (d.estado === "pensando" && !junta.simulado ? 1 : 0),
    });
  else if (tipo === "mensaje") {
    poner({ mensajes: [...junta.mensajes, d] });
    if (d.ronda === 1) logActivity({ agente_id: d.de, texto: d.texto, tipo: "junta" });
    else set({ ultimo: { id: d.id, agente_id: d.de, texto: d.texto } });
  } else if (tipo === "acuerdo") {
    poner({ acuerdo: d });
    logActivity({ agente_id: "contratista", texto: `Acuerdo del equipo: ${d.resumen}`, tipo: "junta" });
  } else if (tipo === "fin") set({ enCurso: false, juntas: [{ ...junta, fin: true, llamadas: d.llamadas, ms: d.ms }, ...resto] });
  else if (tipo === "error") throw new Error(d.mensaje);
}

// Mismo formato SSE que lib/mission.js, que no expone su lector.
async function leer(body, onEvent) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    const bloques = (buf + value).split("\n\n");
    buf = bloques.pop();
    for (const bloque of bloques) {
      const tipo = bloque.match(/^event: (.*)$/m)?.[1];
      const datos = bloque.match(/^data: (.*)$/m)?.[1];
      if (tipo && datos) onEvent(tipo, JSON.parse(datos));
    }
  }
}

/**
 * Convoca al equipo. Se considera automática, y por eso sujeta al interruptor y al tope
 * diario, salvo que el usuario la pida (`manual`). Devuelve si se lanzó.
 */
export async function startJunta({ tema, detalle = "", profile, agentes, manual = false }) {
  setCrewBusiness(profile);
  if (controller || (!manual && (!state.auto || autoUsadas(state) >= MAX_AUTO))) return false;
  const actual = new AbortController();
  controller = actual;
  set({ enCurso: true, aviso: "" });
  let abierta = false;
  try {
    const res = await accountFetch("api/junta", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tema, detalle: detalle.slice(0, 2000), profile, agentes }),
      signal: actual.signal,
    }).catch((err) => {
      throw actual.signal.aborted ? err : new Error("No hay conexión con el servidor, así que el equipo no pudo reunirse.");
    });
    const sse = res.headers.get("content-type")?.includes("text/event-stream");
    if (res.status === 404 || (res.ok && !sse)) throw new Error("La sala del equipo todavía no está disponible en este servidor.");
    if (!res.ok) throw new Error((await res.text()).slice(0, 200) || "El servidor no pudo convocar al equipo.");
    await leer(res.body, (tipo, d) => {
      if (actual.signal.aborted) return;
      recibir(tipo, d, { auto: !manual, detalle });
      abierta ||= tipo === "junta";
    });
    if (!actual.signal.aborted && !(abierta && state.juntas[0].fin)) throw new Error("La conexión se cerró antes de terminar la junta.");
  } catch (err) {
    if (actual.signal.aborted) return true; // cancelJunta() ya dejó todo en orden.
    actual.abort();
    const error = err.message || "La junta no pudo terminar.";
    const [junta, ...resto] = state.juntas;
    set(abierta ? { juntas: [{ ...junta, error }, ...resto] } : { aviso: error });
  } finally {
    if (controller === actual) {
      controller = null;
      set({ enCurso: false });
    }
  }
  return true;
}

export function cancelJunta() {
  if (!controller) return;
  controller.abort();
  controller = null;
  const [junta, ...resto] = state.juntas;
  const cortada = junta && !junta.fin && !junta.error;
  set({ enCurso: false, ...(cortada && { juntas: [{ ...junta, error: "Junta cancelada." }, ...resto] }) });
}
