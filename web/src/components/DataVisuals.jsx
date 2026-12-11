import { productEconomics } from "../../../src/finance.mjs";
import { demandForecast } from "../../../src/analytics.mjs";
export default function DataVisuals({ profile, id, actions }) {
  if (actions?.length)
    return (
      <figure className="dataVisual">
        <figcaption>Cronograma de la propuesta</figcaption>
        <ol className="timeline">
          {actions.map((a, i) => (
            <li key={i}>
              <strong>{a.cuando}</strong>
              <span>
                {a.accion} · {a.responsable}
              </span>
            </li>
          ))}
        </ol>
        <small>
          Periodo indicado en cada tarea · Fuente del plan integrado · Fechas
          sujetas a revisión
        </small>
      </figure>
    );
  if (!profile) return null;
  let rows = [],
    title = "",
    unit = profile.moneda || "Moneda sin especificar",
    period = "Datos registrados al iniciar la misión",
    note = "";
  if (id === "analista_financiero" || id === "fidelizacion") {
    title = "Contribución por producto o servicio";
    rows = productEconomics(profile)
      .filter((e) => Number.isFinite(e.contribucion_unitaria))
      .map((e) => ({ label: e.producto, value: e.contribucion_unitaria }));
    note = "Precio menos costo directo, empaque y comisión registrada.";
  } else if (id === "prediccion_demanda" || id === "metricas_negocio") {
    title = "Ventas semanales registradas";
    period = "Semanas del historial";
    rows = profile.historial_semanal
      .filter((e) => Number.isFinite(e.ventas))
      .map((e) => ({ label: e.semana, value: e.ventas }));
    note = "Valores observados proporcionados por el usuario.";
  } else if (id === "planificador_presupuesto") {
    title = "Proporción de gastos fijos registrados";
    period = "Mensual";
    rows = Object.entries(profile.finanzas.gastos_fijos_mes || {}).map(
      ([label, value]) => ({ label, value }),
    );
    note =
      "Distribución calculada exclusivamente a partir de gastos registrados.";
  } else if (["planificador_operaciones", "proveedores_compras"].includes(id)) {
    title = "Existencias registradas";
    unit = "Unidad de cada insumo";
    rows = profile.operaciones.inventario
      .filter((e) => Number.isFinite(e.cantidad))
      .map((e) => ({
        label: `${e.insumo} (${e.unidad || "unidad pendiente"})`,
        value: e.cantidad,
      }));
    note =
      "Las barras usan escalas individuales. Cada insumo conserva su unidad.";
  } else if (id === "ventas_conversion") {
    title = "Embudo de ventas registrado";
    unit = "Personas por etapa";
    period =
      profile.ventas.recorrido
        .map((r) => r.dato)
        .filter(Boolean)
        .join(" · ") || "Periodo sin especificar";
    rows = profile.ventas.recorrido
      .filter((e) => Number.isFinite(e.cantidad))
      .map((e) => ({ label: e.paso, value: e.cantidad }));
  } else return null;
  if (!rows.length)
    return (
      <p className="configNotice">
        Faltan datos para visualizar este análisis. Agrega costos, ventas o
        existencias en Negocio. El entregable puede describir los datos
        necesarios.
      </p>
    );
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  const isTime = id === "prediccion_demanda" || id === "metricas_negocio";
  const forecast = id === "prediccion_demanda" ? demandForecast(profile) : null;
  return (
    <figure className="dataVisual">
      <figcaption>{title}</figcaption>
      <p className="muted">
        {period} · {unit}
      </p>
      {id === "planificador_presupuesto" && total > 0 && (
        <div
          className="proportionBar"
          role="img"
          aria-label={rows
            .map((r) => `${r.label} ${((r.value / total) * 100).toFixed(1)}%`)
            .join(", ")}
        >
          {rows.map((r, i) => (
            <span
              key={i}
              style={{
                width: `${(r.value / total) * 100}%`,
                background: ["#2864dc", "#0d7490", "#8658b8", "#287a4b"][i % 4],
              }}
              title={`${r.label} ${((r.value / total) * 100).toFixed(1)}%`}
            />
          ))}
        </div>
      )}
      {isTime && rows.length > 1 && (
        <svg viewBox="0 0 600 150" role="img" aria-label={title}>
          <polyline
            fill="none"
            stroke="#2864dc"
            strokeWidth="3"
            points={rows
              .map(
                (r, i) =>
                  `${20 + (i * 560) / (rows.length - 1)},${130 - (r.value / max) * 110}`,
              )
              .join(" ")}
          />
          {rows.map((r, i) => (
            <circle
              key={i}
              cx={20 + (i * 560) / (rows.length - 1)}
              cy={130 - (r.value / max) * 110}
              r="4"
              fill="#2864dc"
            >
              <title>
                {r.label} · {r.value} {unit}
              </title>
            </circle>
          ))}
        </svg>
      )}
      <table className="table">
        <thead>
          <tr>
            <th>{isTime ? "Semana" : "Concepto"}</th>
            <th>Valor ({unit})</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td>{r.label}</td>
              <td>
                <span
                  className="dataBar"
                  style={{
                    width: `${(Math.abs(r.value) / (title === "Existencias registradas" ? Math.max(1, Math.abs(r.value)) : max)) * 75}%`,
                  }}
                />
                {r.value.toLocaleString("es-MX")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {forecast && (
        <>
          <h4>
            Escenario de demanda · próximas {forecast.horizonte_semanas || 4}{" "}
            semanas
          </h4>
          {forecast.semanas.length ? (
            <table className="table">
              <thead>
                <tr>
                  <th>Semana</th>
                  <th>Ventas estimadas ({unit})</th>
                  <th>Rango orientativo</th>
                </tr>
              </thead>
              <tbody>
                {forecast.semanas.map((w) => (
                  <tr key={w.semana}>
                    <td>{w.semana}</td>
                    <td>{w.ventas_esperadas}</td>
                    <td>{w.ventas_rango.join(" – ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p>
              Se requieren al menos tres semanas completas para estimar una
              tendencia.
            </p>
          )}
          <p>
            Confianza {forecast.confianza}. {forecast.supuestos.join(" ")}
          </p>
        </>
      )}
      <small>Fuente del perfil guardado con esta misión. {note}</small>
    </figure>
  );
}
