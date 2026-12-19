// Turnos de caja, sin base de datos: los usan el servidor y la tienda de ejemplo.
import { z } from "zod";

const pesos = z.number().finite().min(0).max(10_000_000);
export const AbrirSchema = z.object({ id: z.uuid(), fondo: pesos });
export const EfectivoSchema = z.object({ id: z.uuid(), tipo: z.enum(["entrada", "salida"]), monto: pesos.positive(), motivo: z.string().trim().min(1).max(120) });
export const CerrarSchema = z.object({ contado: pesos, nota: z.string().trim().max(200).default("") });

/**
 * A qué turno pertenece un cobro: al de quien cobró; si no abrió el suyo, al único abierto a esa hora
 * (varias personas con un solo cajón). Con dos cajones abiertos no se adivina.
 * Se decide por la hora, así una venta hecha sin internet llega a su turno aunque entre después.
 */
export function turnoDe(turnos, cuenta, fecha) {
  const abiertos = turnos.filter((t) => t.abierta <= fecha && (!t.cerrada || fecha <= t.cerrada));
  return abiertos.find((t) => t.cuenta === cuenta) ?? (abiertos.length === 1 ? abiertos[0] : undefined);
}

/** ventas y devoluciones: [{ cuenta, fecha, metodo, total }]; efectivo: [{ turno, tipo, monto }]. Todo en centavos. */
export function resumirTurno(turno, turnos, { ventas, devoluciones, efectivo }) {
  const suyas = (l) => l.filter((x) => turnoDe(turnos, x.cuenta, x.fecha)?.id === turno.id);
  const suma = (l) => l.reduce((a, x) => a + x.total, 0);
  const cobradas = suyas(ventas);
  const por = (metodo) => suma(cobradas.filter((v) => v.metodo === metodo));
  const caja = (tipo) => efectivo.filter((m) => m.turno === turno.id && m.tipo === tipo).reduce((a, m) => a + m.monto, 0);
  const r = {
    ventas: cobradas.length,
    efectivo: por("efectivo"), tarjeta: por("tarjeta"), transferencia: por("transferencia"),
    devuelto: suma(suyas(devoluciones).filter((d) => d.metodo === "efectivo")),
    entradas: caja("entrada"), salidas: caja("salida"),
  };
  return { ...r, esperado: turno.fondo + r.efectivo - r.devuelto + r.entradas - r.salidas };
}
