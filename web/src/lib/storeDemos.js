import { BusinessSchema } from "../../../src/business.mjs";
import { cobrarVenta, crearPedido, moverPedido, dia, salesKey } from "./sales.js";
import { accountStorage } from "./accountStorage.js";

const stores = {
  online: {
    nombre: "Pliegue Estudio", modalidad: "linea", tipo: "Papelería y diseño",
    ubicacion: "Guadalajara, Jalisco", oferta: "Papelería de autor con envíos nacionales.",
    objetivos: ["Aumentar pedidos de la tienda en línea", "Reducir el tiempo de preparación de envíos"],
    clientes: { perfil: "Personas que compran papelería de diseño para trabajar o regalar.", canales_actuales: ["Tienda en línea", "Instagram", "WhatsApp"] },
    proveedores: [{proveedor:"Papel del Valle",insumo:"Papel reciclado",precio:420,entrega:"Cada martes",minimo:2}],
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
    proveedores: [{proveedor:"Cooperativa del Sur",insumo:"Café tostado por kilo",precio:186,entrega:"Lunes y jueves",minimo:5}],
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
    operaciones: { horario: online ? "Despachos de lunes a viernes" : "Lunes a domingo, 8:00 a 19:00" },
    finanzas: { caja_disponible: online ? 18250 : 4850, comision_tarjeta_pct: 3.4,
      gastos_fijos_mes: online ? { taller: 4500, plataforma: 590 } : { renta: 7200, servicios: 1350 } },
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
  profile.productos=profile.productos.map((p,i)=>({...p,ventas_semana:soldLastWeek.get(p.id)||0,existencias:[3,18,24,12,8,31][i]}));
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
