// Perfil de negocio de prueba para la demo. Datos ficticios.
export const businessProfile = {
  nombre: "Café Brújula",
  tipo: "Cafetería independiente",
  etapa: "Inicial (8 meses operando)",
  ubicacion: "Ciudad de México, colonia Roma Norte",
  moneda: "MXN",
  objetivos: ["Aumentar ventas de la tarde (15:00–19:00)", "Llegar a punto de equilibrio mensual estable"],
  restricciones: ["Presupuesto ajustado", "Equipo de 3 personas", "No bajar precios de productos estrella"],
  clientes: {
    perfil: "Oficinistas y freelancers de 25–40 años; estudiantes por la tarde",
    ticket_promedio: 95,
    clientes_dia: 120,
    canales_actuales: ["Instagram (2,300 seguidores)", "WhatsApp Business (lista de 410 contactos)", "Mostrador"],
    comentarios_frecuentes: [
      "El brownie es muy bueno pero no siempre hay",
      "Faltan opciones para llevar en la tarde",
      "Wifi lento",
    ],
  },
  productos: [
    { id: "brownie", nombre: "Brownie de chocolate", precio: 55, costo_ingredientes: 14, empaque: 2, ventas_semana: 70 },
    { id: "latte", nombre: "Latte", precio: 65, costo_ingredientes: 16, empaque: 3, ventas_semana: 380 },
    { id: "americano", nombre: "Americano", precio: 45, costo_ingredientes: 8, empaque: 3, ventas_semana: 300 },
    { id: "croissant", nombre: "Croissant", precio: 48, costo_ingredientes: 15, empaque: 2, ventas_semana: 110 },
    { id: "cookie", nombre: "Galleta de avena", precio: 35, costo_ingredientes: 7, empaque: 1, ventas_semana: 90 },
  ],
  finanzas: {
    gastos_fijos_mes: { renta: 28000, nomina: 42000, servicios: 6500, software_y_otros: 2500, mantenimiento_y_mermas: 35000 },
    caja_disponible: 38000,
    ventas_mes_promedio: 218000,
    comision_tarjeta_pct: 3.5,
  },
  operaciones: {
    horario: "Lun–Sáb 8:00–20:00",
    capacidad_horneado_brownies_dia: 24,
    inventario: [
      { insumo: "Chocolate semiamargo", existencia: "3 kg", consumo_semana: "2.5 kg", rinde_brownies_por_kg: 40 },
      { insumo: "Mantequilla", existencia: "4 kg", consumo_semana: "3 kg" },
      { insumo: "Café en grano", existencia: "18 kg", consumo_semana: "12 kg" },
      { insumo: "Vasos para llevar", existencia: "600 pzas", consumo_semana: "450 pzas" },
    ],
    personal: [
      { rol: "Barista", turnos: "2 por día" },
      { rol: "Repostera (dueña)", turnos: "Mañanas, horneado hasta 11:00" },
    ],
  },
  competidores_conocidos: ["Cafetería de cadena a 2 cuadras", "Panadería artesanal en la misma calle"],
};
