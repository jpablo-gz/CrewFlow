import { useState } from "react";
import { Check, Send, Store } from "lucide-react";
import Background from "../components/Background.jsx";
import GesturePortrait from "../components/GesturePortrait.jsx";
import { COLORS } from "../lib/agents.js";
import { PREGUNTAS, propuestas, resumenAyer } from "../../../src/consejo.mjs";
import { CAMPO_NUMERO, ConfirmButton, Modal } from "../components/sales/common.jsx";
import { porWhatsApp } from "./Ticket.jsx";
import { cantidad, diaLargo, dinero, EQUIPO, esHoy, plural, Pregunta } from "./comun.jsx";

const DIA = 86400000;
const suma = (ventas) => ventas.reduce((a, v) => a + v.total, 0);
const porDia = (ventas) => Array.from({ length: 14 }, (_, i) => {
  const d = new Date(Date.now() - (13 - i) * DIA);
  const suyas = ventas.filter((v) => !v.devuelta && new Date(v.fecha).toDateString() === d.toDateString());
  return { d, total: suma(suyas), n: suyas.length };
});

export default function Hoy({ estado, fuente, hacer, ir, preguntar, avisar }) {
  const vacio = !estado.catalogo.productos.length;
  return (
    <div className="page home sales tdHome">
      <div className="homeBackdrop"><Background /></div>
      <div className="homeIntro">
        <img className="homeLogo" src={`${import.meta.env.BASE_URL}crewflow-mascot.webp`} width="84" height="64" alt="CrewFlow" />
        <h1>¿Qué necesita tu negocio <span>hoy</span>?</h1>
        <div className="homeSales"><a className="btn ghost sm" href="#ventas"><Store size={16} /> Abrir punto de venta</a></div>
      </div>
      {!vacio && (
        <div className="homeComposer tdPregunta">
          <Pregunta onEnviar={preguntar} placeholder="pregunta a tu equipo" />
          <div className="svChips">{PREGUNTAS.slice(0, 3).map((p) => <button type="button" key={p} onClick={() => preguntar(p)}>{p}</button>)}</div>
        </div>
      )}
      <div className="tdSecciones">
        {vacio ? <Vacio ir={ir} /> : <Propuestas estado={estado} fuente={fuente} hacer={hacer} avisar={avisar} />}
        {estado.pedidos.length > 0 && <EnCamino estado={estado} fuente={fuente} hacer={hacer} />}
        <Dia ventas={estado.ventas} ayer={vacio ? null : resumenAyer(estado)} />
      </div>
    </div>
  );
}

function Dia({ ventas, ayer }) {
  const hoy = ventas.filter((v) => !v.devuelta && esHoy(v.fecha));
  const total = suma(hoy);
  const sinCosto = hoy.some((v) => v.lineas.some((l) => !l.costo));
  const ganancia = total - hoy.reduce((a, v) => a + v.costo, 0);
  const dias = porDia(ventas);
  const tope = Math.max(1, ...dias.map((d) => d.total));
  // Se compara con el mismo día de la semana pasada hasta esta hora.
  const pasado = new Date(Date.now() - 7 * DIA);
  const antes = suma(ventas.filter((v) => !v.devuelta && new Date(v.fecha).toDateString() === pasado.toDateString() && Date.parse(v.fecha) <= +pasado));
  const cambio = antes ? Math.round((total / antes - 1) * 100) : null;
  return (
    <section className="card">
      <div className="secHead"><h2>Cómo va el día</h2><a href="#historial">Ver ventas</a></div>
      <div className="svKpis">
        <div><span>Vendido hoy</span><b>{dinero(Math.round(total / 100) * 100)}</b></div>
        <div><span>Ganancia</span><b>{dinero(Math.round(ganancia / 100) * 100)}</b></div>
        <div><span>Ventas</span><b>{hoy.length}</b></div>
      </div>
      {cambio != null && <p className="tdCompara">{cambio === 0 ? "Vas igual que el" : `Vas ${Math.abs(cambio)}% ${cambio > 0 ? "arriba" : "abajo"} del`} {new Date().toLocaleDateString("es-MX", { weekday: "long" })} pasado a esta hora.</p>}
      <p className="svNota">{sinCosto ? "Hay productos sin costo: la ganancia real es menor." : "La ganancia no descuenta renta, sueldos ni comisiones."}</p>
      {ayer && <div className="tdAyer"><p>{ayer}</p><a className="svLink" href={porWhatsApp(ayer)} target="_blank" rel="noreferrer"><Send size={14} /> Compartir</a></div>}
      <figure className="tdBarras">
        <figcaption>Últimos 14 días</figcaption>
        <div>{dias.map(({ d, total: t, n }, i) => (
          <span key={i} className={i === 13 ? "hoy" : ""} title={`${d.toLocaleDateString("es-MX", { day: "numeric", month: "short" })}: ${dinero(t)} en ${plural(n, "venta", "ventas")}`}>
            <i style={{ "--h": Math.max(0.015, t / tope) }}>{(i === 13 || t === tope) && t > 0 && <b>{dinero(Math.round(t / 100) * 100)}</b>}</i>
            <small>{d.toLocaleDateString("es-MX", { weekday: "narrow" })}</small>
          </span>
        ))}</div>
      </figure>
    </section>
  );
}

function Vacio({ ir }) {
  return (
    <section className="card">
      <h2>Empieza con tus productos</h2>
      <p className="svNota tdSinMargen">Agrégalos a mano o súbelos de un Excel. Después abre tu caja y empieza a cobrar.</p>
      <div className="svChips tdArriba"><button type="button" className="btn primary" onClick={() => ir("inventario")}>Agregar productos</button><button type="button" className="btn ghost" onClick={() => ir("importar")}>Importar de Excel</button></div>
    </section>
  );
}

function Propuestas({ estado, fuente, hacer, avisar }) {
  // Se calculan una vez: aprobar una no debe cambiar las demás mientras las lees.
  const [lista] = useState(() => propuestas(estado));
  const [hechas, setHechas] = useState({});
  const [abierta, setAbierta] = useState(null);
  const [ocupada, setOcupada] = useState(null);
  const marcar = (id, texto) => setHechas((h) => ({ ...h, [id]: texto }));
  const decidir = async (p, accion, texto, decision = "aprobada") => {
    setOcupada(p.id);
    if (await hacer(async () => { await accion?.(); await fuente.decidir(p.id, decision); })) marcar(p.id, texto);
    setOcupada(null);
  };
  const aprobar = (p) => {
    if (p.compras) return decidir(p, () => fuente.pedirCompra({ id: crypto.randomUUID(), lineas: p.compras.map((c) => ({ clase: c.clase, articulo: c.id, cantidad: c.comprar / 1000 })) }), "Aprobada. Está en Compras en camino.");
    if (p.texto) return setAbierta(abierta === p.id ? null : p.id);
    return decidir(p, () => fuente.precios(p.producto.variantes.map((v) => ({ variante: v.id, precio: p.nuevo / 100 }))), `Listo, ya se cobra a ${dinero(p.nuevo)}.`);
  };
  const copiar = (p) => navigator.clipboard.writeText(p.texto).then(() => { avisar("Texto copiado."); return decidir(p, null, "Texto copiado."); }, () => avisar("No se pudo copiar. Selecciona el texto.", "mal"));
  const pendientes = lista.filter((p) => !hechas[p.id]).length;
  if (!lista.length) return <section className="card"><h2>Nada por aprobar</h2><p className="svNota tdSinMargen">{estado.avisos.dias < 14 ? "Con dos semanas de ventas el equipo empezará a proponer compras, precios y rebajas." : "El equipo revisó tus ventas y no hay nada urgente."}</p></section>;
  return (
    <section aria-label="Propuestas del equipo">
      <div className="secHead"><h2>{pendientes ? `Por aprobar (${pendientes})` : "Todo revisado"}</h2></div>
      <div className="svEquipo tdPropuestas">{lista.map((p) => {
        const { nombre, area, retrato } = EQUIPO[p.agente];
        return (
          <article key={p.id} className={`svVe ${hechas[p.id] ? "hecha" : ""}`} style={{ "--c": COLORS[retrato] }}>
            <GesturePortrait id={retrato} size={72} introduce alt="" />
            <div>
              <small>{nombre}, {area.toLowerCase()}</small>
              <p>{p.titulo}</p>
              <span className="tdPorque">{p.porque}</span>
              {p.compras && <button type="button" className="svLink" aria-expanded={abierta === p.id} onClick={() => setAbierta(abierta === p.id ? null : p.id)}>{abierta === p.id ? "Ocultar lista" : "Ver lista"}</button>}
              {abierta === p.id && (p.texto ? <blockquote>{p.texto}</blockquote> : <ul className="tdCompra">{p.compras.map((c) => <li key={c.id}><span>{c.nombre}</span><span>{cantidad(c.comprar, c.unidad)}</span><span>{c.importe ? dinero(c.importe) : ""}</span></li>)}</ul>)}
            </div>
            <footer>{hechas[p.id] ? <span className="verdict"><Check size={15} />{hechas[p.id]}</span> : <>{p.texto && abierta === p.id ? <button type="button" className="btn primary" onClick={() => copiar(p)}>Copiar texto</button> : <button type="button" className="btn primary" disabled={ocupada === p.id} onClick={() => aprobar(p)}>{p.boton}</button>}<button type="button" className="btn ghost" disabled={ocupada === p.id} onClick={() => decidir(p, null, "Descartada.", "descartada")}>Ahora no</button></>}</footer>
          </article>
        );
      })}</div>
    </section>
  );
}

function EnCamino({ estado, fuente, hacer }) {
  const [llega, setLlega] = useState(null);
  const texto = (p) => `Hola, necesito este pedido para ${estado.actual.nombre}:\n${p.lineas.map((l) => `• ${cantidad(l.cantidad, l.unidad)} ${l.nombre}`).join("\n")}\n¿Me confirmas precio y entrega?`;
  return (
    <section className="card">
      <h2>Compras en camino</h2>
      <ul className="tdLista">{estado.pedidos.map((p) => (
        <li key={p.id} className="tdCamino"><div><b>{p.lineas.length === 1 ? p.lineas[0].nombre : plural(p.lineas.length, "artículo", "artículos")}{p.total > 0 && `, ${dinero(p.total)}`}</b><span>Pedido el {diaLargo(p.fecha)}{p.lineas.length > 1 && `: ${p.lineas.slice(0, 3).map((l) => l.nombre).join(", ")}${p.lineas.length > 3 ? "…" : ""}`}</span></div>
          <span className="tdAcciones"><a className="btn ghost sm" href={porWhatsApp(texto(p))} target="_blank" rel="noreferrer"><Send size={15} />Enviar al proveedor</a><button type="button" className="btn primary sm" onClick={() => setLlega(p)}>Ya llegó</button><ConfirmButton question="¿Cancelar pedido?" onConfirm={() => hacer(() => fuente.cancelarCompra(p.id), "Pedido cancelado.")}>Cancelar</ConfirmButton></span></li>
      ))}</ul>
      {llega && (
        <Modal title="¿Qué llegó?" onClose={() => setLlega(null)}>
          <form className="svForm" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await hacer(() => fuente.recibirCompra(llega.id, llega.lineas.map((l) => ({ articulo: l.articulo, cantidad: Number(f.get(l.articulo)) || 0 }))), "Entrada registrada. Tu inventario está al día.")) setLlega(null); }}>
            <p className="muted tdSinMargen">Corrige lo que no llegó completo. Esto se suma a tu inventario.</p>
            {llega.lineas.map((l) => <label className="svFila tdLlega" key={l.articulo}><span>{l.nombre}{l.unidad !== "pieza" && ` (${l.unidad})`}</span><input {...CAMPO_NUMERO} name={l.articulo} defaultValue={l.cantidad / 1000} /></label>)}
            <div className="svPie"><button className="btn primary lg">Sumar al inventario</button></div>
          </form>
        </Modal>
      )}
    </section>
  );
}
