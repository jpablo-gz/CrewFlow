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
    recurrencia: {
      ventas_de_clientes_frecuentes_pct: 45,
      nota: "Estimación del personal: clientes que vienen 2 o más veces por semana",
      programa_lealtad: "Ninguno",
      clientes_que_no_vuelven: "Sin registro; no se pide contacto en caja",
    },
    comentarios_frecuentes: [
      "El brownie es muy bueno pero no siempre hay",
      "Faltan opciones para llevar en la tarde",
      "Wifi lento",
    ],
  },
  ventas: {
    recorrido: [
      { paso: "Descubre", canal: "Instagram o pasa por la calle" },
      { paso: "Pregunta", canal: "Mensaje directo de Instagram o WhatsApp", dato: "unas 35 consultas por semana; respuesta en ~3 horas" },
      { paso: "Pide", canal: "WhatsApp para llevar o mostrador", dato: "unos 15 pedidos por WhatsApp por semana" },
      { paso: "Paga", canal: "Efectivo o tarjeta en mostrador", dato: "no hay pago anticipado ni pedidos en línea" },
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
  // Ventas totales por semana (MXN) y brownies vendidos; la última fila es la semana más reciente.
  historial_semanal: [
    { semana: "S-8", ventas: 46800, brownies: 58, dias_brownie_agotado: 1 },
    { semana: "S-7", ventas: 47900, brownies: 61, dias_brownie_agotado: 2 },
    { semana: "S-6", ventas: 48600, brownies: 64, dias_brownie_agotado: 2 },
    { semana: "S-5", ventas: 49300, brownies: 66, dias_brownie_agotado: 3 },
    { semana: "S-4", ventas: 48100, brownies: 63, dias_brownie_agotado: 2 },
    { semana: "S-3", ventas: 50200, brownies: 69, dias_brownie_agotado: 3 },
    { semana: "S-2", ventas: 51000, brownies: 72, dias_brownie_agotado: 3 },
    { semana: "S-1", ventas: 50480, brownies: 70, dias_brownie_agotado: 3 },
  ],
  temporada: "Diciembre: más pedidos para llevar y para compartir; en la segunda quincena baja la afluencia de oficinistas.",
  proveedores: [
    { insumo: "Chocolate semiamargo", proveedor: "Distribuidora Cacao Centro", precio: "$240/kg", entrega: "2 días", minimo: "2 kg" },
    { insumo: "Chocolate semiamargo", proveedor: "Mayorista Repostería Roma", precio: "$215/kg", entrega: "4 días", minimo: "5 kg" },
    { insumo: "Mantequilla", proveedor: "Lácteos del Valle", precio: "$180/kg", entrega: "1 día", minimo: "2 kg" },
    { insumo: "Café en grano", proveedor: "Tostador local", precio: "$420/kg", entrega: "Semanal (martes)", minimo: "6 kg" },
    { insumo: "Vasos para llevar", proveedor: "Empaques MX", precio: "$1.10/pza", entrega: "3 días", minimo: "1,000 pzas" },
  ],
  procesos: [
    { proceso: "Horneado", detalle: "La dueña hornea de 7:00 a 11:00, en lotes de 24 brownies" },
    { proceso: "Reposición de vitrina", detalle: "Sin horario fijo; el brownie se agota después de las 16:00 unos 3 días por semana" },
    { proceso: "Atención en hora pico", detalle: "8:00–10:00 y 13:30–15:00; espera promedio de 6 minutos con un solo barista en caja" },
    { proceso: "Pedidos a proveedores", detalle: "Por WhatsApp cuando alguien nota un faltante; no hay inventario mínimo" },
    { proceso: "Cierre de caja", detalle: "Manual en libreta, unos 25 minutos al día" },
  ],
  competidores_conocidos: ["Cafetería de cadena a 2 cuadras", "Panadería artesanal en la misma calle"],
};
