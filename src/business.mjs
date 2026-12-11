import { z } from "zod";
const text = z.string().max(4000).default("");
const number = z.number().finite().nonnegative().nullable().default(null);
const list = z.array(z.string().max(2000)).max(100).default([]);
export const BusinessSchema = z.object({
  id: z.string().max(128).default(""),
  nombre: text,
  oferta: text,
  tipo: text,
  etapa: text,
  ubicacion: text,
  moneda: z.string().max(12).default(""),
  objetivos: list,
  restricciones: list,
  recursos: text,
  productos: z
    .array(
      z.object({
        id: text,
        nombre: text,
        precio: number,
        costo_ingredientes: number,
        empaque: number,
        ventas_semana: number,
      }),
    )
    .max(100)
    .default([]),
  clientes: z
    .object({
      perfil: text,
      canales_actuales: list,
      comentarios_frecuentes: list,
      ticket_promedio: number,
      clientes_dia: number,
      recurrencia: z
        .object({
          nota: text,
          programa_lealtad: text,
          clientes_que_no_vuelven: text,
          ventas_de_clientes_frecuentes_pct: number,
        })
        .prefault({}),
    })
    .prefault({}),
  finanzas: z
    .object({
      comision_tarjeta_pct: z.number().min(0).max(100).nullable().default(null),
      caja_disponible: number,
      ventas_mes_promedio: number,
      gastos_fijos_mes: z
        .record(z.string(), z.number().finite().nonnegative())
        .nullable()
        .default(null),
    })
    .prefault({}),
  operaciones: z
    .object({
      horario: text,
      capacidad_semanal: number,
      inventario: z
        .array(
          z.object({
            insumo: text,
            cantidad: number,
            unidad: text,
            consumo_semana: number,
          }),
        )
        .max(100)
        .default([]),
      personal: z.array(z.object({ rol: text, turnos: text })).default([]),
    })
    .prefault({}),
  historial_semanal: z
    .array(z.object({ semana: text, ventas: number, unidades: number }))
    .max(520)
    .default([]),
  ventas: z
    .object({
      recorrido: z
        .array(
          z.object({ paso: text, canal: text, cantidad: number, dato: text }),
        )
        .max(20)
        .default([]),
    })
    .prefault({}),
  proveedores: z
    .array(
      z.object({
        proveedor: text,
        insumo: text,
        precio: number,
        entrega: text,
        minimo: number,
      }),
    )
    .default([]),
  procesos: z.array(z.object({ proceso: text, detalle: text })).default([]),
  competidores_conocidos: list,
  temporada: text,
});
export const emptyBusiness = () => BusinessSchema.parse({});

export const normalizedIdentity = (value = "") =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
export const businessIdentity = (profile) =>
  profile
    ? `${normalizedIdentity(profile.nombre)}|${normalizedIdentity(profile.tipo)}`
    : "";
export const hasBusinessBasics = (profile) =>
  Boolean(
    profile?.nombre?.trim() && profile?.tipo?.trim() && profile?.etapa?.trim(),
  );
export function businessQuestions(profile) {
  const stage = normalizedIdentity(profile?.etapa);
  const sector = normalizedIdentity(profile?.tipo);
  return {
    ready: hasBusinessBasics(profile),
    idea: /idea|validaci/.test(stage),
    established: /crecimiento|consolid|madur|expansi/.test(stage),
    services:
      /servicio|educaci|tecnolog|salud|creativ|consult|arquitect|diseno/.test(
        sector,
      ),
  };
}
