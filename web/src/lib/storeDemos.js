import { BusinessSchema } from "../../../src/business.mjs";
import { cobrarVenta, crearPedido, moverPedido, dia, salesKey } from "./sales.js";
import { accountStorage } from "./accountStorage.js";

const stores = {
  online: {
    nombre: "Pliegue Estudio", modalidad: "linea", tipo: "Papelería y diseño",
    ubicacion: "Guadalajara, Jalisco", oferta: "Papelería de autor con envíos nacionales.",
    objetivos: ["Aumentar pedidos de la tienda en línea", "Reducir el tiempo de preparación de envíos"],
    clientes: { perfil: "Personas que compran papelería de diseño para trabajar o regalar.", canales_actuales: ["Tienda en línea", "Instagram", "WhatsApp"] },
    // Precio por pieza = costo_ingredientes del producto.
    proveedores: [
      {proveedor:"Papel del Valle",insumo:"Papel reciclado y cubierta · Cuaderno Horizonte (pieza)",precio:82,entrega:"Cada martes",minimo:25},
      {proveedor:"Papel del Valle",insumo:"Interiores y pasta dura · Agenda sin fechas (pieza)",precio:145,entrega:"Cada martes",minimo:20},
      {proveedor:"Imprenta Occidente",insumo:"Impresión · Set de postales (set)",precio:34,entrega:"3 días hábiles",minimo:50},
      {proveedor:"Imprenta Occidente",insumo:"Impresión y engargolado · Planificador semanal (pieza)",precio:58,entrega:"3 días hábiles",minimo:30},
      {proveedor:"Taller Giclée Tapatío",insumo:"Impresión en papel algodón · Lámina botánica (pieza)",precio:74,entrega:"5 días hábiles",minimo:10},
      {proveedor:"Metales Tlaquepaque",insumo:"Separador de latón grabado (pieza)",precio:49,entrega:"Cada 2 semanas",minimo:40},
    ],
    capacidad_semanal: 90,
    unidad: "piezas",
    existencias: [4,14,20,9,12,2],
    productos: [
      ["Cuaderno Horizonte",245,82,16],["Agenda sin fechas",390,145,19],["Set de postales",120,34,8],
      ["Planificador semanal",175,58,11],["Lámina botánica",280,74,18],["Separadores de latón",145,49,7],
    ],
  },
  fisica: {
    nombre: "La Esquina a Granel", modalidad: "sucursal", tipo: "Abarrotes a granel",
    ubicacion: "Puebla, Puebla", oferta: "Alimentos de despensa en porciones listas para llevar.",
    objetivos: ["Evitar faltantes de los productos más vendidos", "Mejorar el margen de las ventas de mostrador"],
    clientes: { perfil: "Familias del barrio que reponen su despensa varias veces al mes.", canales_actuales: ["Mostrador", "Recomendación vecinal"] },
    // Precio por kilo, coherente con el costo de cada porción (café 250 g = 44 → 176/kg).
    proveedores: [
      {proveedor:"Cooperativa del Sur",insumo:"Café tostado para olla (kg)",precio:176,entrega:"Lunes y jueves",minimo:5},
      {proveedor:"Granola Artesanal Atlixco",insumo:"Granola con cacao (kg)",precio:84,entrega:"Cada miércoles",minimo:4},
      {proveedor:"Frutos Secos del Bajío",insumo:"Almendra natural (kg)",precio:172,entrega:"Martes",minimo:3},
      {proveedor:"Central de Abasto Puebla",insumo:"Arroz integral (kg)",precio:25,entrega:"Lunes a sábado",minimo:25},
      {proveedor:"Apiario Zacatlán",insumo:"Miel de azahar (kg)",precio:180,entrega:"Cada 15 días",minimo:4},
      {proveedor:"Central de Abasto Puebla",insumo:"Avena en hojuela (kg)",precio:30,entrega:"Lunes a sábado",minimo:10},
    ],
    capacidad_semanal: 320,
    unidad: "bolsas",
    existencias: [3,18,24,12,8,31],
    productos: [
      ["Café de olla · 250 g",95,44,3],["Granola con cacao · 500 g",89,42,3],["Almendra · 250 g",78,43,2],
      ["Arroz integral · 1 kg",52,25,2],["Miel de azahar · 350 g",115,63,7],["Avena · 500 g",38,15,2],
    ],
  },
};

export function buildStoreDemo(kind, now = new Date()) {
  const store = stores[kind];
  const online = kind === "online";
  let profile = BusinessSchema.parse({
    ...store, id: crypto.randomUUID(), etapa: "En crecimiento", moneda: "MXN",
    recursos: online ? "Taller de impresión, tienda en línea y mesa de empaque." : "Local de barrio, báscula y terminal de tarjeta.",
    operaciones: { horario: online ? "Despachos de lunes a viernes" : "Lunes a domingo, 8:00 a 19:00", capacidad_semanal: store.capacidad_semanal },
    finanzas: { caja_disponible: online ? 18250 : 4850, comision_tarjeta_pct: 3.4,
      gastos_fijos_mes: online ? { renta_taller: 4500, plataforma: 590, servicios: 820 } : { renta: 7200, servicios: 1350, ayudante_medio_tiempo: 4200 } },
    productos: store.productos.map(([nombre,precio,costo_ingredientes,empaque],i)=>({
      id: kind + "-" + i,nombre,precio,costo_ingredientes,empaque,existencias: 250,
    })),
  });
  let sales = { ventas: [], pedidos: [] };
  const weekly = Array.from({length:6},()=>({ventas:0,unidades:0}));
  const soldLastWeek = new Map();
  const count = online ? 52 : 168;
  for(let i=0;i<count;i++) {
    const age = Math.floor((count-1-i)*42/count);
    const date = new Date(now);
    date.setDate(date.getDate()-age);
    date.setHours(9+i%9, i*11%60,0,0);
    if(date>now) date.setTime(now.getTime()-Math.min(count-i,now.getHours()*60+now.getMinutes())*60000);
    const product = profile.productos[(i+Math.floor(i/9))%profile.productos.length];
    const items = [{id:product.id,nombre:product.nombre,precio:product.precio,cantidad:1+(i%3)}];
    let revenue;
    if(online) {
      const open = i>=count-6;
      const promised = new Date(date);
      promised.setDate(promised.getDate()+2);
      const created = crearPedido(sales,profile,{
        items, cliente:"Cliente de muestra "+(i%23+1), telefono:"", canal:["Tienda en línea","Instagram","WhatsApp"][i%3],
        entrega:"envio", direccion:"Zona de reparto "+(i%5+1)+" · dirección ficticia",
        envio:i%4===0?0:65, prometido:dia(promised), notas:"Pedido de demostración.", pagado:!open || i%3!==0,
      },date);
      ({sales,profile}=moverPedido(created.sales,created.profile,created.pedido.id,
        open ? ["nuevo","preparando","listo"][i%3] : "entregado",date));
      if(open) continue;
      revenue=created.pedido.total;
    } else {
      const metodo=["efectivo","tarjeta","efectivo","transferencia"][i%4];
      const total=product.precio*items[0].cantidad;
      const result=cobrarVenta(sales,profile,{items,metodo,recibido:metodo==="efectivo"?Math.ceil(total/50)*50:null},date);
      ({sales,profile}=result);
      revenue=result.venta.total;
    }
    const units=items[0].cantidad;
    const bucket=weekly[5-Math.floor(age/7)];
    bucket.ventas+=revenue; bucket.unidades+=units;
    if(age<7) soldLastWeek.set(product.id,(soldLastWeek.get(product.id)||0)+units);
  }
  // Dos productos quedan por debajo de una semana de venta para que las misiones tengan qué resolver.
  profile.productos=profile.productos.map((p,i)=>({...p,ventas_semana:soldLastWeek.get(p.id)||0,existencias:store.existencias[i]}));
  profile.operaciones={...profile.operaciones,inventario:profile.productos.map((p)=>({
    insumo:p.nombre,cantidad:p.existencias,unidad:store.unidad,consumo_semana:p.ventas_semana,
  }))};
  profile.historial_semanal=weekly.map((w,i)=>{
    const start=new Date(now); start.setDate(now.getDate()-41+7*i);
    return {semana:dia(start),...w};
  });
  return {profile,sales};
}

export function seedStoreDemo(kind) {
  if(accountStorage.getItem("crewflow.business.v1")) return;
  const {profile,sales}=buildStoreDemo(kind);
  accountStorage.setItem(salesKey(profile.id),JSON.stringify(sales));
  accountStorage.setItem("crewflow.business.v1",JSON.stringify(profile));
}

// Tres misiones reales ya terminadas. Entran una sola vez y sustituyen las pruebas guardadas en este navegador.
export async function seedMuestras(kind) {
  if(accountStorage.getItem("crewflow.muestras.v1")) return;
  try {
    const muestras=await (await fetch(`muestras/${kind}.json`)).json();
    const {id}=JSON.parse(accountStorage.getItem("crewflow.business.v1"));
    for(const m of Object.values(muestras.missions)) m.businessId=id;
    accountStorage.setItem("crewflow.missions.v1",JSON.stringify(muestras));
    accountStorage.setItem("crewflow.muestras.v1","1");
  } catch(err) { console.warn("Sin misiones de muestra:",err.message); }
}
