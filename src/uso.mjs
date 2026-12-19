// Consumo de IA por cuenta: registra cada llamada, calcula su costo y aplica topes mensuales.
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { q } from "./db.mjs";

// USD por millón de tokens: entrada, escritura de caché, lectura de caché y salida.
// platform.claude.com/docs/en/about-claude/pricing, revisado el 17 de diciembre de 2026.
const PRECIOS = [
  [/^claude-haiku-5-5/, [0.1, 0.125, 0.01, 0.5]],
  [/^claude-sonnet-5-5/, [2, 2.5, 0.1, 10]],
  [/^claude-opus-5-5/, [4, 5, 0.2, 20]],
];
// Un modelo que no está en la tabla se cuenta caro: es mejor detenerse antes que gastar de más.
const DESCONOCIDO = [10, 12.5, 1, 50];
const BUSQUEDA = 0.01;

/** Costo en millonésimas de dólar. */
export function costoDe(modelo, { entrada = 0, cache_w = 0, cache_r = 0, salida = 0, web = 0 }) {
  let p = PRECIOS.find(([re]) => re.test(modelo))?.[1] ?? DESCONOCIDO;
  // Haiku 5.5 cuesta cinco veces más cuando la petición pasa de 100 mil tokens.
  if (/^claude-haiku-5-5/.test(modelo) && entrada + cache_w + cache_r > 100000) p = p.map((x) => x * 5);
  return Math.ceil(entrada * p[0] + cache_w * p[1] + cache_r * p[2] + salida * p[3] + web * BUSQUEDA * 1e6);
}

const usd = (nombre, porDefecto) => {
  const n = Number(process.env[nombre] || porDefecto);
  return Math.round((Number.isFinite(n) && n >= 0 ? n : porDefecto) * 1e6);
};
const topes = () => ({
  prueba: usd("CREWFLOW_TOPE_PRUEBA_USD", 1),
  basico: usd("CREWFLOW_TOPE_BASICO_USD", 1),
  plus: usd("CREWFLOW_TOPE_PLUS_USD", 5),
  todos: usd("CREWFLOW_TOPE_TOTAL_USD", 25),
});
// El mes se cuenta en UTC, igual para todos los servidores.
const mesActual = () => new Date().toISOString().slice(0, 7);

export class TopeError extends Error {
  constructor(message) {
    super(message);
    this.status = 402;
  }
}

export async function usoDelMes(cuenta) {
  const mes = mesActual();
  const [propio, total, plan] = await Promise.all([
    q("SELECT COALESCE(SUM(costo),0) AS n, COUNT(*) AS llamadas FROM ia_uso WHERE mes=? AND cuenta=?", mes, cuenta),
    q("SELECT COALESCE(SUM(costo),0) AS n FROM ia_uso WHERE mes=?", mes),
    q("SELECT plan FROM negocios WHERE cuenta=?", cuenta),
  ]);
  const t = topes();
  // Con varios negocios vale el plan más alto.
  const nombre = ["plus", "basico"].find((p) => plan.rows.some((r) => r.plan === p)) ?? "prueba";
  return { mes, plan: nombre, gastado: Number(propio.rows[0].n), llamadas: Number(propio.rows[0].llamadas), tope: t[nombre], gastadoTotal: Number(total.rows[0].n), topeTotal: t.todos };
}
// shortcut: varias llamadas simultáneas pueden rebasar el tope por lo que cueste esa tanda.
export async function revisarTope(cuenta) {
  const u = await usoDelMes(cuenta);
  if (u.gastado >= u.tope) throw new TopeError("Tu equipo de IA llegó al límite de este mes. La caja y el inventario siguen funcionando igual.");
  if (u.gastadoTotal >= u.topeTotal) throw new TopeError("La IA de CrewFlow está en pausa por ahora. La caja y el inventario siguen funcionando igual.");
}
export const registrarUso = (cuenta, tarea, modelo, t) =>
  q("INSERT INTO ia_uso VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", randomUUID(), cuenta, mesActual(), new Date().toISOString(), tarea, modelo, t.entrada ?? 0, t.cache_w ?? 0, t.cache_r ?? 0, t.salida ?? 0, t.web ?? 0, costoDe(modelo, t));

const contexto = new AsyncLocalStorage();
/** Todo lo que llame a la IA dentro de `fn` se cobra a esa cuenta. */
export const conUso = (cuenta, tarea, fn) => contexto.run({ cuenta, tarea }, fn);
export function medidor() {
  const c = contexto.getStore();
  return c && { revisar: () => revisarTope(c.cuenta), registrar: (modelo, t) => registrarUso(c.cuenta, c.tarea, modelo, t) };
}
