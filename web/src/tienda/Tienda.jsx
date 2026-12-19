import { useCallback, useEffect, useRef, useState } from "react";
import { Boxes, Check, ClipboardList, Compass, ShoppingBag, SlidersHorizontal, LogOut, Store, Users, WifiOff } from "lucide-react";
import GesturePortrait from "../components/GesturePortrait.jsx";
import { Modal } from "../components/sales/common.jsx";
import Hoy from "./Hoy.jsx";
import Caja from "./Caja.jsx";
import Inventario from "./Inventario.jsx";
import Ventas from "./Ventas.jsx";
import Equipo from "./Equipo.jsx";
import Importar from "./Importar.jsx";
import Ajustes from "./Ajustes.jsx";
import { EQUIPO, plural, Segmentos } from "./comun.jsx";

// Ventas reúne punto de venta e historial.
const VISTAS = { principal: Hoy, ventas: Caja, historial: Ventas, inventario: Inventario, equipo: Equipo, negocio: Ajustes, importar: Importar };
const MENU_DUENO = [["principal", "Principal", Compass], ["ventas", "Ventas", ShoppingBag], ["inventario", "Inventario", Boxes], ["equipo", "Equipo", Users], ["negocio", "Negocio", Store]];
const MENU_CAJERO = [["ventas", "Punto de venta", Store], ["historial", "Mis ventas", ClipboardList]];
const ETAPAS = [
  [1, "Base segura", "Ventas e inventario en el servidor, recetas y variantes, dueño y cajeros, devoluciones, topes de IA y recuperación por correo."],
  [2, "Importación", "Excel, CSV o el archivo de otro punto de venta, con revisión y opción de deshacer."],
  [3, "Caja completa", "Corte con entradas y salidas, y venta sin internet que se envía sola."],
  [4, "IA útil", "Propuestas de compra, precio y rebaja, y preguntas con tus palabras.", "Falta la clave de IA"],
  [5, "Planes y cobro", "Prueba gratis, dos planes y captura por foto o dictado.", "Falta Mercado Pago"],
  [6, "WhatsApp", "Catálogo para recibir pedidos, tickets y compras. Contestar solo a clientes depende de Meta.", "Falta Meta"],
];

const leerPedido = () => /^#pedido=([\w.,-]{10,2000})$/.exec(location.hash)?.[1] ?? null;

export default function Tienda({ fuente, inicial, demo }) {
  const [estado, setEstado] = useState(inicial);
  const [aviso, setAviso] = useState(null);
  const [opciones, setOpciones] = useState(false);
  const [pregunta, setPregunta] = useState(null);
  const [periodo, setPeriodo] = useState(null);
  const dueno = estado.actual.rol === "dueno";
  const menu = dueno ? MENU_DUENO : MENU_CAJERO;
  const permitidas = [...menu.map(([id]) => id), "historial", ...(dueno ? ["importar"] : [])];
  const leer = () => { const h = location.hash.slice(1); return permitidas.includes(h) ? h : menu[0][0]; };
  const [activa, setActiva] = useState(leer);
  const [pedido, setPedido] = useState(() => leerPedido());
  const reloj = useRef();
  useEffect(() => {
    const on = () => { const p = leerPedido(); if (p) { setPedido(p); history.replaceState(null, "", "#ventas"); } if (location.hash !== "#historial") setPeriodo(null); setActiva(leer()); scrollTo(0, 0); };
    if (leerPedido()) { history.replaceState(null, "", "#ventas"); }
    setActiva(leer());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, [dueno]);

  const avisar = useCallback((texto, tipo = "ok") => {
    clearTimeout(reloj.current);
    setAviso({ texto, tipo });
    reloj.current = setTimeout(() => setAviso(null), tipo === "ok" ? 4000 : 8000);
  }, []);
  // Cuando vuelve la conexión, las ventas guardadas se envían solas y la pantalla se pone al día.
  useEffect(() => fuente.escuchar?.((e, enviadas) => {
    setEstado(e);
    if (enviadas) avisar(`${plural(enviadas, "venta sincronizada", "ventas sincronizadas")}.`);
  }), [fuente]);
  const recargar = async () => setEstado(await fuente.cargar());
  /** Ejecuta un cambio, vuelve a leer la tienda y avisa. Devuelve null si falló. */
  const hacer = async (accion, mensaje) => {
    let r;
    try {
      r = (await accion()) ?? {};
    } catch (e) {
      avisar(e.message, "mal");
      return null;
    }
    try {
      await recargar();
    } catch {
      avisar("Se guardó, pero no pudimos actualizar la pantalla. Recarga la página.", "mal");
      return r;
    }
    if (mensaje) avisar(mensaje);
    return r;
  };
  const ir = (id) => { location.hash = id; };
  const preguntar = (texto) => { setPregunta({ texto, id: Date.now() }); ir("equipo"); };
  const verPeriodo = (desde, hasta) => { setPeriodo({ desde, hasta }); ir("historial"); };
  const Vista = VISTAS[activa];
  const seccion = dueno && ["historial", "importar"].includes(activa) ? "ventas" : activa;
  const inicio = `#${menu[0][0]}`;
  const marca = <a className="brand" href={inicio} aria-label="CrewFlow, inicio"><img className="mark" src={`${import.meta.env.BASE_URL}crewflow-mascot.webp`} width="36" height="36" alt="" />CrewFlow</a>;
  const salir = <button type="button" className="btn ghost sm tdSalir" onClick={() => fuente.salir().catch((e) => avisar(e.message, "mal"))}><LogOut size={15} />Salir</button>;
  const controles = demo && (
    <>
      <Segmentos nombre="Tipo de tienda" valor={demo.giro} opciones={[["ropa", "Ropa"], ["comida", "Comida"]]} onChange={demo.cambiar} />
      <Segmentos nombre="Quién la usa" valor={estado.actual.rol} opciones={[["dueno", "Dueño"], ["cajero", "Cajero"]]} onChange={(r) => { fuente.cambiarRol(r); void recargar(); }} />
      <Segmentos nombre="Conexión" valor={estado.enLinea ? "si" : "no"} opciones={[["si", "En línea"], ["no", "Sin internet"]]} onChange={(v) => {
        const { pendientes } = estado;
        fuente.conexion(v === "si");
        void recargar();
        if (v === "si" && pendientes) avisar(`${plural(pendientes, "venta sincronizada", "ventas sincronizadas")}.`);
      }} />
    </>
  );
  return (
    <>
      <div className="shell">
        <aside className="sidebar" aria-label="Navegación principal">
          {marca}
          <nav>{menu.map(([id, nombre, Icono]) => <a key={id} href={`#${id}`} className={`navItem ${seccion === id ? "on" : ""}`} aria-current={seccion === id ? "page" : undefined} title={nombre}><Icono size={18} strokeWidth={1.9} /><span>{nombre}</span></a>)}</nav>
          {demo && <section className="tdDemo" aria-label="Opciones de la demo"><b>Prueba la demo</b>{controles}<button type="button" className="svLink" onClick={() => setOpciones(true)}>Sobre esta demo</button>{demo.salida && <a className="svLink" href={demo.salida}>Salir de la demo</a>}</section>}
          {demo && <button type="button" className="navItem tdDemoMini" aria-label="Opciones de la demo" title="Opciones de la demo" onClick={() => setOpciones(true)}><SlidersHorizontal size={18} /></button>}
          {!demo && !dueno && salir}
          <a className="bizCard" href={dueno ? "#negocio" : inicio}><Store size={22} /><span><b>{estado.actual.nombre}</b><small><i className={`live ${estado.enLinea === false ? "" : "on"}`} />{estado.usuario.name}, {dueno ? "dueño" : "cajero"}</small></span></a>
        </aside>
        <header className="mobileTop">{marca}{demo ? <button type="button" className="btn ghost sm" onClick={() => setOpciones(true)}><SlidersHorizontal size={15} />Demo</button> : dueno ? <span className="modeChip"><i className={`live ${estado.enLinea === false ? "" : "on"}`} />{estado.actual.nombre}</span> : salir}</header>
        <main className="main" id="main">
          {estado.enLinea === false && <p className="configNotice tdRed" role="status"><WifiOff size={16} aria-hidden="true" />Sin internet. Puedes seguir cobrando{estado.pendientes > 0 ? `; ${plural(estado.pendientes, "venta espera", "ventas esperan")} para sincronizarse` : ""}.</p>}
          {estado.sesion === false && <p className="configNotice tdRed" role="alert">Tu sesión terminó.{estado.pendientes > 0 && ` ${plural(estado.pendientes, "venta sigue guardada", "ventas siguen guardadas")} en este dispositivo.`} <a href="./?vista=acceso">Entrar de nuevo</a></p>}
          {estado.negocios?.length > 1 && <label className="tdTienda"><Store size={16} aria-hidden="true" /><span>Tienda</span><select value={estado.actual.id} onChange={(e) => { fuente.elegir(e.target.value); location.hash = ""; location.reload(); }}>{estado.negocios.map((n) => <option key={n.id} value={n.id}>{n.nombre}{n.rol === "dueno" ? "" : " (cajero)"}</option>)}</select></label>}
          {dueno && <AvisoPlan acceso={estado.acceso} />}
          <Vista key={activa} estado={estado} fuente={fuente} hacer={hacer} avisar={avisar} dueno={dueno} ir={ir} demo={!!demo} pregunta={pregunta} preguntar={preguntar} pedido={pedido} usarPedido={() => setPedido(null)} periodo={periodo} verPeriodo={verPeriodo} vista={activa} />
        </main>
        <nav className="tabbar" aria-label="Navegación principal" style={{ gridTemplateColumns: `repeat(${menu.length}, 1fr)` }}>
          {menu.map(([id, nombre, Icono]) => <a key={id} href={`#${id}`} className={seccion === id ? "on" : ""} aria-current={seccion === id ? "page" : undefined}><span className="ti"><Icono size={20} strokeWidth={1.9} /></span>{nombre}</a>)}
        </nav>
      </div>
      {dueno && ["historial", "inventario", "negocio"].includes(activa) && (
        <div className="sala tdSala"><button type="button" className="salaMuelle" onClick={() => ir("equipo")}><span className="salaCaras">{["bruno", "sofia", "valeria"].map((id) => <GesturePortrait key={id} id={EQUIPO[id].retrato} size={34} alt="" />)}</span>Equipo disponible</button></div>
      )}
      <div className="tdAvisos" role="status" aria-live="polite">{aviso && <p className={aviso.tipo}>{aviso.texto}</p>}</div>
      {opciones && (
        <Modal title="Sobre esta demo" onClose={() => setOpciones(false)}>
          <div className="tdSobre">
            <div className="tdControles">{controles}</div>{demo.salida && <p><a href={demo.salida}>Salir de la demo</a></p>}
            <p>La tienda y sus datos son de ejemplo, y los cambios se pierden al recargar. Los cálculos usan las mismas reglas que una tienda real.</p>
            <ol>{ETAPAS.map(([n, t, d, falta]) => <li key={n}><div><b>{t}</b><p>{d}</p></div>{falta ? <span className="status waiting"><i />{falta}</span> : <span className="status done"><Check size={11} strokeWidth={3} />Listo</span>}</li>)}</ol>
          </div>
        </Modal>
      )}
    </>
  );
}

function AvisoPlan({ acceso }) {
  if (!acceso?.cobro || ["pagado", "cortesia"].includes(acceso.estado) || (acceso.estado === "prueba" && acceso.dias > 5)) return null;
  const fecha = new Date(acceso.estado === "gracia" ? acceso.limite : acceso.hasta).toLocaleDateString("es-MX", { day: "numeric", month: "long" });
  const texto = { prueba: acceso.dias === 1 ? "Tu prueba termina mañana." : `Tu prueba termina en ${acceso.dias} días.`, gracia: `Tu prueba terminó. Puedes seguir cobrando hasta el ${fecha}.`, vencido: "Tu prueba terminó. Puedes consultar y descargar todo; para volver a cobrar, elige un plan.", cancelado: `Cancelaste tu plan. Sigue activo hasta el ${fecha}.` }[acceso.estado];
  return <p className="configNotice tdRed" role="status">{texto} <a href="#negocio">Ver planes</a></p>;
}
