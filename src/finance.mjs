// Cálculos financieros deterministas. Los agentes de Finanzas reciben estos
// resultados como datos visibles; no los calcula el modelo.

const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

export function productEconomics(profile) {
  const fee = profile.finanzas.comision_tarjeta_pct == null ? null : profile.finanzas.comision_tarjeta_pct / 100;
  return profile.productos.map((p) => {
    if ([p.precio, p.costo_ingredientes, p.empaque, fee].some((n) => n == null || !Number.isFinite(n))) {
      return { producto: p.nombre, precio: p.precio, costo_variable: null, contribucion_unitaria: null, margen_contribucion_pct: null, ventas_semana: p.ventas_semana, contribucion_semana: null, precio_minimo_margen_60pct: null, faltantes: 'Faltan precio, costo, empaque o comisión de cobro.' };
    }
    const costo_variable = p.costo_ingredientes + p.empaque + p.precio * fee;
    const contribucion = p.precio - costo_variable;
    return {
      producto: p.nombre,
      precio: p.precio,
      costo_variable: round(costo_variable),
      contribucion_unitaria: round(contribucion),
      margen_contribucion_pct: p.precio > 0 ? round((contribucion / p.precio) * 100, 1) : null,
      ventas_semana: p.ventas_semana,
      contribucion_semana: p.ventas_semana == null ? null : round(contribucion * p.ventas_semana),
      precio_minimo_margen_60pct: fee < 0.4 ? round((p.costo_ingredientes + p.empaque) / (1 - 0.6 - fee)) : null,
    };
  });
}

export function breakEven(profile) {
  const econ = productEconomics(profile);
  if (!profile.finanzas.gastos_fijos_mes || !econ.length || econ.some((e) => e.contribucion_semana == null || e.ventas_semana == null)) return { datos_insuficientes: true, motivo: 'Se necesitan gastos fijos y mezcla de ventas con costos completos.' };
  const fijos = Object.values(profile.finanzas.gastos_fijos_mes).reduce((a, b) => a + b, 0);
  const ventasSem = econ.reduce((a, e) => a + e.precio * e.ventas_semana, 0);
  const contribSem = econ.reduce((a, e) => a + e.contribucion_semana, 0);
  if (ventasSem <= 0 || contribSem <= 0) return { datos_insuficientes: true, motivo: 'No existe contribución positiva para calcular equilibrio.' };
  const margenPonderado = contribSem / ventasSem;
  return {
    gastos_fijos_mes: fijos,
    margen_contribucion_ponderado_pct: round(margenPonderado * 100, 1),
    ventas_equilibrio_mes: round(fijos / margenPonderado, 0),
    ventas_mes_promedio: profile.finanzas.ventas_mes_promedio,
    utilidad_operativa_estimada_mes: profile.finanzas.ventas_mes_promedio == null ? null : round(profile.finanzas.ventas_mes_promedio * margenPonderado - fijos, 0),
  };
}

// Unidades extra que deben venderse para recuperar una inversión.
export function paybackUnits(profile, productId, inversion) {
  const p = profile.productos.find((x) => x.id === productId);
  if (!p) return null;
  const e = productEconomics({ ...profile, productos: [p] })[0];
  if (e.contribucion_unitaria == null || e.contribucion_unitaria <= 0) return null;
  return { producto: p.nombre, inversion, contribucion_unitaria: e.contribucion_unitaria, unidades_para_recuperar: Math.ceil(inversion / e.contribucion_unitaria) };
}

// Proyección de caja semanal simple (4 semanas). gastosExtra: { [semana]: monto }
export function cashFlowProjection(profile, gastosExtra = {}) {
  if (breakEven(profile).datos_insuficientes || profile.finanzas.ventas_mes_promedio == null || profile.finanzas.caja_disponible == null) return [];
  const fijosSem = Object.values(profile.finanzas.gastos_fijos_mes).reduce((a, b) => a + b, 0) / 4.33;
  const econ = productEconomics(profile);
  const ingresoSem = profile.finanzas.ventas_mes_promedio / 4.33;
  const margen = econ.reduce((a, e) => a + e.contribucion_semana, 0) / econ.reduce((a, e) => a + e.precio * e.ventas_semana, 0);
  let caja = profile.finanzas.caja_disponible;
  return [1, 2, 3, 4].map((s) => {
    const gastoExtraSemana = gastosExtra[s] || 0;
    const neto = ingresoSem * margen - fijosSem - gastoExtraSemana;
    caja += neto;
    return { semana: s, ingresos: round(ingresoSem, 0), costos_variables: round(ingresoSem * (1 - margen), 0), gastos_fijos: round(fijosSem, 0), gasto_extra: gastoExtraSemana, flujo_neto: round(neto, 0), caja_final: round(caja, 0) };
  });
}

export function financeBrief(profile, presupuesto = 0) {
  return {
    economia_por_producto: productEconomics(profile),
    punto_de_equilibrio: breakEven(profile),
    recuperacion_inversion_por_producto: profile.productos.map((product) => paybackUnits(profile, product.id, presupuesto)),
    proyeccion_caja_4_semanas: cashFlowProjection(profile, presupuesto ? { 1: presupuesto } : {}),
  };
}

// Devuelve una propuesta de movimiento. Solo el usuario puede aplicarla al perfil.
export function inventoryMovement(items, index, change) {
  if (!Number.isFinite(change)) throw new Error('La cantidad debe ser numérica.');
  const item = items[index];
  if (!item || item.cantidad == null) throw new Error('Primero registra la existencia actual.');
  const quantity = item.cantidad + change;
  if (quantity < 0) throw new Error('La salida excede las existencias.');
  return items.map((entry, i) => i === index ? { ...entry, cantidad: quantity } : entry);
}
