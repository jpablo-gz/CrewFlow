import { z } from "zod";
import { slug } from "./hoja_calculo.mjs";

const celda = z.union([z.string().max(1000), z.number(), z.boolean(), z.null()]);
const input = z.object({
  nombre: z.string().min(1).max(60).describe("Nombre del archivo/tabla, p. ej. 'Clientes por segmento'"),
  columnas: z.array(z.string().min(1).max(60)).min(1).max(30),
  filas: z.array(z.array(celda).max(30)).min(1).max(2000).describe("Cada fila en el mismo orden que columnas; sin datos personales de clientes"),
});

// Comillas si hace falta; prefijo ' en texto que Excel ejecutaría como fórmula.
export const campo = (v) => {
  if (v == null) return "";
  if (typeof v !== "string") return String(v);
  const s = /^[=+@\t\r]|^-(?![\d.])/.test(v) ? `'${v}` : v;
  return /[",\r\n]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export default {
  name: "tabla_csv",
  agentes: ["metricas_negocio", "ventas_conversion", "investigador_clientes", "fidelizacion"],
  descripcion:
    "Genera un archivo CSV (abre en Excel o Google Sheets con acentos correctos) a partir de columnas y filas que tú defines. Úsala para entregar listas, tablas de métricas, segmentos o seguimientos que el dueño quiera filtrar u ordenar.",
  input,
  disponible: () => true,
  async run(raw) {
    const inp = input.parse(raw ?? {});
    const n = inp.columnas.length;
    const filas = inp.filas.map((f) => Array.from({ length: n }, (_, i) => f[i] ?? null));
    const csv = "﻿" + [inp.columnas, ...filas].map((f) => f.map(campo).join(",")).join("\r\n") + "\r\n";
    const base64 = Buffer.from(csv, "utf8").toString("base64");
    if (base64.length > 400_000) throw new Error("La tabla es demasiado grande; resume o divide las filas.");
    return {
      resumen: `CSV "${inp.nombre}": ${filas.length} filas × ${n} columnas (${inp.columnas.slice(0, 6).join(", ")}${n > 6 ? "…" : ""}).`.slice(0, 300),
      archivo: { nombre: `${slug(inp.nombre)}.csv`, tipo: "text/csv", base64, vista: { tipo: "tabla", columnas: inp.columnas, filas: filas.slice(0, 12) } },
    };
  },
};
