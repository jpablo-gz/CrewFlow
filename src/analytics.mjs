// Cálculos deterministas de demanda e indicadores. Los agentes de Planeación y
// Análisis reciben estas cifras ya calculadas: el modelo las explica, no las inventa.
import { breakEven } from "./finance.mjs";

const round = (n, d = 0) => Math.round(n * 10 ** d) / 10 ** d;
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

// Recta de mínimos cuadrados sobre una serie semanal (x = 0..n-1).
function trend(ys) {
  const n = ys.length;
  const xm = (n - 1) / 2;
  const ym = mean(ys);
  let num = 0;
  let den = 0;
  ys.forEach((y, x) => { num += (x - xm) * (y - ym); den += (x - xm) ** 2; });
  const slope = den ? num / den : 0;
  const intercept = ym - slope * xm;
  const resid = ys.map((y, x) => y - (intercept + slope * x));
  const sd = Math.sqrt(resid.reduce((a, r) => a + r * r, 0) / Math.max(1, n - 2));
  return { slope, intercept, sd, n };
}

const confidence = (sd, level, n) => {
  const cv = sd / level;
  if (n < 6) return "baja";
  const nivel = cv < 0.03 ? "alta" : cv < 0.08 ? "media" : "baja";
  // Con menos de 12 semanas no se ve la estacionalidad: como máximo, confianza media.
  return nivel === "alta" && n < 12 ? "media" : nivel;
};

/**
 * Pronóstico semanal por tendencia lineal con rango (±1.5 desviaciones de los
 * residuos, que crece con el horizonte). La demanda de brownie se ajusta por
 * los días en que se agotó, porque esas ventas no se pudieron registrar.
 */
export function demandForecast(profile, { horizonte = 4, brownies_perdidos_por_dia_agotado = 4 } = {}) {
  const h = profile.historial_semanal || [];
  if (h.length < 3) return { horizonte_semanas: horizonte, semanas_historial: h.length, confianza: "baja", semanas: [], supuestos: ["Historial insuficiente: se necesitan al menos 3 semanas."] };
  if (h.some((w) => w.ventas == null || !Number.isFinite(w.ventas))) return { confianza: 'sin datos', semanas: [], supuestos: ['Completa las ventas de cada semana.'] };
  if (!h.every((w) => Number.isFinite(w.brownies))) {
    const model = trend(h.map((w) => w.ventas));
    return { horizonte_semanas: horizonte, semanas_historial: h.length, confianza: confidence(model.sd, mean(h.map((w) => w.ventas)), h.length), semanas: Array.from({length:horizonte}, (_,i) => ({semana:`S+${i+1}`, ventas_esperadas: Math.max(0, round(model.intercept + model.slope * (h.length + i))), ventas_rango: [Math.max(0, round(model.intercept + model.slope * (h.length + i) - 1.5 * model.sd * Math.sqrt(1+(i+1)/h.length))), Math.max(0, round(model.intercept + model.slope * (h.length + i) + 1.5 * model.sd * Math.sqrt(1+(i+1)/h.length)))]})), supuestos: ['Tendencia lineal basada en ventas registradas. Rango orientativo de residuos, sin ajuste estacional ni garantía de ventas.'] };
  }
  const ventas = trend(h.map((w) => w.ventas));
  const agotado = mean(h.slice(-4).map((w) => w.dias_brownie_agotado));
  const browniesDemanda = h.map((w) => w.brownies + w.dias_brownie_agotado * brownies_perdidos_por_dia_agotado);
  const brownies = trend(browniesDemanda);
  const capacidad = (profile.operaciones?.capacidad_horneado_brownies_dia || 0) * 6;
  const rinde = profile.operaciones?.inventario?.find((i) => i.rinde_brownies_por_kg)?.rinde_brownies_por_kg || 40;
  const semanas = Array.from({ length: horizonte }, (_, i) => {
    const x = h.length + i;
    const k = 1.5 * Math.sqrt(1 + (i + 1) / h.length);
    const v = ventas.intercept + ventas.slope * x;
    const b = brownies.intercept + brownies.slope * x;
    return {
      semana: `S+${i + 1}`,
      ventas_esperadas: round(v, -2),
      ventas_rango: [round(v - k * ventas.sd, -2), round(v + k * ventas.sd, -2)],
      demanda_brownies: Math.round(b),
      demanda_brownies_rango: [Math.round(b - k * brownies.sd), Math.round(b + k * brownies.sd)],
      chocolate_necesario_kg: round(b / rinde, 1),
      supera_capacidad: b > capacidad,
    };
  });
  return {
    horizonte_semanas: horizonte,
    semanas_historial: h.length,
    tendencia_ventas_semana: round(ventas.slope, 0),
    tendencia_brownies_semana: round(brownies.slope, 1),
    capacidad_brownies_semana: capacidad,
    dias_agotado_promedio: round(agotado, 1),
    confianza: confidence(ventas.sd, mean(h.map((w) => w.ventas)), h.length),
    semanas,
    supuestos: [
      `Tendencia lineal de las últimas ${h.length} semanas, sin efecto de campañas.`,
      `Cada día con brownie agotado se estiman ${brownies_perdidos_por_dia_agotado} brownies no vendidos.`,
      "El rango se amplía a medida que el pronóstico se aleja de la última semana registrada.",
    ],
  };
}

/** Última semana contra el promedio de las 4 anteriores; marca cambios mayores al umbral. */
export function metricsSnapshot(profile, umbralPct = 5) {
  const h = profile.historial_semanal || [];
  if (h.length < 2) return { indicadores: [], alertas: ["Historial insuficiente."] };
  const last = h.at(-1);
  const prev = h.slice(-5, -1);
  const be = breakEven(profile);
  const equilibrioSemana = round(be.ventas_equilibrio_mes / 4.33, 0);
  const metric = (nombre, actual, base, mejorSiSube = true) => {
    const cambio = base ? round(((actual - base) / base) * 100, 1) : 0;
    const relevante = Math.abs(cambio) >= umbralPct;
    return { nombre, actual: round(actual, 1), promedio_4_semanas: round(base, 1), cambio_pct: cambio, relevante, direccion: !relevante ? "estable" : (cambio > 0) === mejorSiSube ? "mejora" : "empeora" };
  };
  if (!h.every((w) => Number.isFinite(w.brownies))) return {semana:last.semana, indicadores: last.ventas == null || prev.some((w) => w.ventas == null) ? [] : [metric('Ventas de la semana',last.ventas,mean(prev.map((w) => w.ventas)))], umbral_pct:umbralPct};
  const indicadores = [
    metric("Ventas de la semana (MXN)", last.ventas, mean(prev.map((w) => w.ventas))),
    metric("Brownies vendidos", last.brownies, mean(prev.map((w) => w.brownies))),
    metric("Días con brownie agotado", last.dias_brownie_agotado, mean(prev.map((w) => w.dias_brownie_agotado)), false),
  ];
  return {
    semana: last.semana,
    indicadores,
    ventas_equilibrio_semana: equilibrioSemana,
    margen_sobre_equilibrio_pct: round(((last.ventas - equilibrioSemana) / equilibrioSemana) * 100, 1),
    umbral_pct: umbralPct,
  };
}
