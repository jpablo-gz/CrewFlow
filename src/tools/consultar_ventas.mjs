// Consulta las ventas que CrewFlow ya tiene del negocio: resumen de 7 días (punto de venta)
// e historial semanal. El servidor no recibe ventas sueltas ni datos de clientes.
import { z } from "zod";

const csv = (filas) => filas.map((f) => f.map((v) => (/[",\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : (v ?? ""))).join(",")).join("\n");

function tabla(consulta, p) {
  const v = p.ventas_recientes;
  switch (consulta) {
    case "resumen": {
      const filas = [
        ["Ventas de hoy", v?.hoy?.total],
        ["Ventas últimos 7 días", v?.ultimos_7_dias?.total],
        ["Tickets últimos 7 días", v?.ultimos_7_dias?.ventas],
        ["Ticket promedio", v?.ultimos_7_dias?.ticket_promedio],
        ["Pedidos abiertos", v?.pedidos_abiertos],
        ["Pedidos atrasados", v?.pedidos_atrasados],
        ["Ventas última semana registrada", p.historial_semanal.at(-1)?.ventas],
      ].filter(([, x]) => x != null);
      return filas.length && { titulo: "Resumen de ventas", columnas: ["Indicador", "Valor"], filas };
    }
    case "por_producto":
      if (v?.mas_vendidos?.length)
        return { titulo: "Ventas por producto (7 días)", columnas: ["Producto", "Unidades", "Total"], filas: v.mas_vendidos.map((r) => [r.producto, r.unidades, r.total]) };
      return p.productos.some((x) => x.ventas_semana != null) && { titulo: "Unidades por semana por producto", columnas: ["Producto", "Unidades por semana", "Precio"], filas: p.productos.map((x) => [x.nombre, x.ventas_semana, x.precio]) };
    case "por_semana":
      return p.historial_semanal.length > 0 && { titulo: "Ventas por semana", columnas: ["Semana", "Ventas", "Unidades"], filas: p.historial_semanal.slice(-52).map((w) => [w.semana, w.ventas, w.unidades]) };
    case "por_metodo":
    case "por_canal":
      return v?.[consulta]?.length > 0 && { titulo: consulta === "por_metodo" ? "Ventas por método de pago (7 días)" : "Ventas por canal (7 días)", columnas: [consulta === "por_metodo" ? "Método" : "Canal", "Total", "Ventas"], filas: v[consulta].map((r) => [r.nombre, r.total, r.ventas]) };
    default:
      return null;
  }
}

export default {
  name: "consultar_ventas",
  agentes: ["analista_financiero", "planificador_presupuesto", "planificador_operaciones", "prediccion_demanda", "ventas_conversion", "metricas_negocio", "proveedores_compras"],
  descripcion: "Consulta las ventas registradas del negocio: resumen, por producto, por semana, por método de pago o por canal. No hay ventas por día de la semana ni por hora. Usa exportar=true solo si el usuario necesita la tabla como archivo.",
  input: z.object({
    consulta: z.enum(["resumen", "por_producto", "por_semana", "por_metodo", "por_canal", "por_dia_semana", "por_hora"]),
    exportar: z.boolean().default(false).describe("Adjunta la tabla como archivo CSV."),
  }),
  disponible: () => true,
  async run({ consulta, exportar }, { profile }) {
    if (consulta === "por_dia_semana" || consulta === "por_hora")
      return { resumen: "CrewFlow solo recibe el resumen de los últimos 7 días y el historial semanal; no hay ventas por día de la semana ni por hora." };
    const t = tabla(consulta, profile ?? {});
    if (!t) return { resumen: "El negocio todavía no tiene ventas registradas para esta consulta." };
    const resumen = `${t.titulo} (${t.columnas.join(" · ")}): ${t.filas.map((f) => f.join(" · ")).join("; ")}`.slice(0, 300);
    if (!exportar) return { resumen };
    return {
      resumen,
      archivo: {
        nombre: `${t.titulo.replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/ /g, "-").toLowerCase()}.csv`,
        tipo: "text/csv",
        base64: Buffer.from("\uFEFF" + csv([t.columnas, ...t.filas])).toString("base64"),
        vista: { tipo: "tabla", columnas: t.columnas, filas: t.filas.slice(0, 8) },
      },
    };
  },
};
