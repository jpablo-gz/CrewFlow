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
  ys.forEach((y, x) => {
    num += (x - xm) * (y - ym);
    den += (x - xm) ** 2;
  });
  const slope = den ? num / den : 0;
  const intercept = ym - slope * xm;
  const resid = ys.map((y, x) => y - (intercept + slope * x));
  const sd = Math.sqrt(
    resid.reduce((a, r) => a + r * r, 0) / Math.max(1, n - 2),
  );
  return { slope, intercept, sd, n };
}

const confidence = (sd, level, n) => {
  const cv = sd / level;
  if (n < 6) return "baja";
  const nivel = cv < 0.03 ? "alta" : cv < 0.08 ? "media" : "baja";
  // Con menos de 12 semanas no se ve la estacionalidad: como máximo, confianza media.
  return nivel === "alta" && n < 12 ? "media" : nivel;
};

/** Pronóstico semanal sobre ventas registradas, con rango orientativo de residuos. */
export function demandForecast(profile, { horizonte = 4 } = {}) {
  const h = profile.historial_semanal || [];
  if (h.length < 3)
    return {
      horizonte_semanas: horizonte,
      semanas_historial: h.length,
      confianza: "baja",
      semanas: [],
      supuestos: ["Historial insuficiente: se necesitan al menos 3 semanas."],
    };
  if (h.some((w) => !Number.isFinite(w.ventas)))
    return {
      horizonte_semanas: horizonte,
      semanas_historial: h.length,
      confianza: "sin datos",
      semanas: [],
      supuestos: ["Completa las ventas de cada semana."],
    };
  const model = trend(h.map((w) => w.ventas));
  const semanas = Array.from({ length: horizonte }, (_, i) => {
    const value = model.intercept + model.slope * (h.length + i);
    const range = 1.5 * model.sd * Math.sqrt(1 + (i + 1) / h.length);
    return {
      semana: `S+${i + 1}`,
      ventas_esperadas: Math.max(0, round(value)),
      ventas_rango: [
        Math.max(0, round(value - range)),
        Math.max(0, round(value + range)),
      ],
    };
  });
  return {
    horizonte_semanas: horizonte,
    semanas_historial: h.length,
    confianza: confidence(model.sd, mean(h.map((w) => w.ventas)), h.length),
    semanas,
    supuestos: [
      "Tendencia lineal basada en ventas registradas. Rango orientativo de residuos, sin ajuste estacional ni garantía de ventas.",
    ],
  };
}

/** Última semana contra el promedio de las 4 anteriores; marca cambios mayores al umbral. */
export function metricsSnapshot(profile, umbralPct = 5) {
  const h = profile.historial_semanal || [];
  if (h.length < 2)
    return { indicadores: [], alertas: ["Historial insuficiente."] };
  const last = h.at(-1);
  const prev = h.slice(-5, -1);
  const be = breakEven(profile);
  const equilibrioSemana = round(be.ventas_equilibrio_mes / 4.33, 0);
  const metric = (nombre, actual, base, mejorSiSube = true) => {
    const cambio = base ? round(((actual - base) / base) * 100, 1) : 0;
    const relevante = Math.abs(cambio) >= umbralPct;
    return {
      nombre,
      actual: round(actual, 1),
      promedio_4_semanas: round(base, 1),
      cambio_pct: cambio,
      relevante,
      direccion: !relevante
        ? "estable"
        : cambio > 0 === mejorSiSube
          ? "mejora"
          : "empeora",
    };
  };
  const validSales = h.every((w) => Number.isFinite(w.ventas));
  return {
    semana: last.semana,
    indicadores: validSales
      ? [
          metric(
            "Ventas de la semana",
            last.ventas,
            mean(prev.map((w) => w.ventas)),
          ),
        ]
      : [],
    ventas_equilibrio_semana: be.datos_insuficientes ? null : equilibrioSemana,
    margen_sobre_equilibrio_pct:
      validSales && equilibrioSemana > 0
        ? round(((last.ventas - equilibrioSemana) / equilibrioSemana) * 100, 1)
        : null,
    umbral_pct: umbralPct,
  };
}
