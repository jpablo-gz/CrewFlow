// Planes y acceso. Precios en pesos al mes, IVA incluido.
// `puntos` es lo mismo que `incluye`, en lista para la portada: si cambias uno, cambia el otro.
export const PLANES = {
  basico: { nombre: "Básico", precio: 299, incluye: "Caja sin internet, corte, inventario, importación, propuestas y preguntas al equipo.", puntos: ["Caja sin internet", "Corte de caja", "Inventario", "Importación", "Propuestas del equipo", "Preguntas al equipo"] },
  plus: { nombre: "Con más IA", precio: 599, incluye: "Cinco veces más preguntas, y lectura de fotos y notas dictadas.", puntos: ["Todo lo del plan Básico", "Cinco veces más preguntas", "Lectura de fotos", "Notas dictadas"] },
};
const DIA = 86400000;
export const GRACIA = 3 * DIA;
// Si el aviso de pago se retrasa, el negocio no se queda sin caja.
const ESPERA_PAGO = 5 * DIA;

/**
 * Qué puede hacer un negocio hoy. Sin cobro configurado nadie queda bloqueado.
 * Vencido solo deja consultar y descargar: los datos siguen siendo del negocio.
 */
export function acceso(negocio, suscripcion, { cobro, cortesia = false, ahora = Date.now() }) {
  if (cortesia) return { estado: "cortesia", plan: "plus", activo: true };
  if (suscripcion?.estado === "authorized" && Date.parse(suscripcion.hasta) + ESPERA_PAGO > ahora) return { estado: "pagado", plan: suscripcion.plan, activo: true, hasta: suscripcion.hasta };
  // Cancelar no quita los días ya pagados.
  if (suscripcion?.estado === "canceled" && Date.parse(suscripcion.hasta) > ahora) return { estado: "cancelado", plan: suscripcion.plan, activo: true, hasta: suscripcion.hasta };
  const fin = Date.parse(negocio.prueba_hasta);
  // Lo cobrado sin internet antes de esta fecha entra aunque llegue después.
  const limite = new Date(Math.max(fin + GRACIA, Date.parse(suscripcion?.hasta) || 0)).toISOString();
  if (!cobro || fin > ahora) return { estado: "prueba", plan: "prueba", activo: true, hasta: negocio.prueba_hasta, dias: Math.max(0, Math.ceil((fin - ahora) / DIA)), limite };
  return { estado: fin + GRACIA > ahora ? "gracia" : "vencido", plan: "prueba", activo: fin + GRACIA > ahora, hasta: negocio.prueba_hasta, dias: 0, limite };
}
