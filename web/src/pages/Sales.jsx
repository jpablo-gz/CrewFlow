import { useEffect, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { MotionConfig, motion } from "motion/react";
import { ClipboardList, Store } from "lucide-react";
import { Page, PageHeader } from "../components/ui.jsx";
import GesturePortrait from "../components/GesturePortrait.jsx";
import SellMode from "../components/SellMode.jsx";
import Orders from "../components/sales/Orders.jsx";
import Pos from "../components/sales/Pos.jsx";
import { ProductForm } from "../components/sales/common.jsx";
import { byId, COLORS } from "../lib/agents.js";
import { logActivity, openCrew } from "../lib/crew.js";
import { useGesturesEnabled } from "../lib/motionPreference.js";
import { loadProfile } from "../lib/profile.js";
import { alertasDeHoy, avisos, cambio, dinero, guardarAlertas, idProducto, loadSales, loQueSabe, METODOS, salesKey, saveSales, totales } from "../lib/sales.js";
import "../sales.css";

const VISTAS = { sucursal: ["pos"], linea: ["pedidos"], ambas: ["pos", "pedidos"] };
const NOMBRE = { pos: "Punto de venta", pedidos: "Pedidos" };
const ICONO = { pos: Store, pedidos: ClipboardList };

export default function Sales({ vista, profile, onSaveProfile, onAskTeam, onMeet }) {
  const enabled = useGesturesEnabled();
  const [preguntando, setPreguntando] = useState(false);
  const vistas = VISTAS[profile.modalidad];
  return (
    <MotionConfig reducedMotion={enabled ? "never" : "always"}>
      <Page className={`sales ${enabled ? "" : "svQuieto"}`}>
        {!vistas || preguntando ? (
          <Modalidad profile={profile} onSave={(modalidad) => { onSaveProfile({ ...profile, modalidad }); setPreguntando(false); }} />
        ) : (
          <Mostrador key={profile.id} vistas={vistas} inicial={vista} profile={profile} onSaveProfile={onSaveProfile} onAskTeam={onAskTeam} onMeet={onMeet} onCambiar={() => setPreguntando(true)} />
        )}
      </Page>
    </MotionConfig>
  );
}

function Modalidad({ profile, onSave }) {
  const [valor, setValor] = useState(profile.modalidad);
  const [mensaje, setMensaje] = useState("");
  const guardar = (e) => {
    e.preventDefault();
    try {
      onSave(valor);
      setMensaje(valor === "ninguna" ? "Listo. Cuando empieces a vender, elige aquí cómo." : "");
    } catch {
      setMensaje("No se pudo guardar. Revisa el almacenamiento del navegador.");
    }
  };
  return (
    <>
      <PageHeader title="Ventas" sub="Registra lo que vendes y tu equipo trabaja con datos reales." />
      <form className="card svModalidad" onSubmit={guardar}>
        <SellMode required value={valor} onChange={setValor} />
        <button className="btn primary" type="submit" disabled={!valor}>Continuar</button>
        <p role="status">{mensaje}</p>
      </form>
    </>
  );
}

function Mostrador({ vistas, inicial, profile, onSaveProfile, onAskTeam, onMeet, onCambiar }) {
  const [sales, setSales] = useState(() => loadSales(profile.id));
  const [danados] = useState(sales.danados);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => new Date());
  const [vista, setVista] = useState(vistas.includes(inicial) ? inicial : vistas[0]);
  const [producto, setProducto] = useState(null);
  const [ticket, setTicket] = useState(null);

  useEffect(() => {
    const sync = (e) => { if (e.key === null || e.key === salesKey(profile.id)) setSales(loadSales(profile.id)); };
    const reloj = setInterval(() => setNow(new Date()), 60000);
    window.addEventListener("storage", sync);
    return () => {
      clearInterval(reloj);
      window.removeEventListener("storage", sync);
    };
  }, [profile.id]);

  // Otra pestaña pudo cambiar existencias: se parte siempre de lo último guardado.
  const perfilActual = () => {
    const guardado = loadProfile();
    return guardado?.id === profile.id ? guardado : profile;
  };
  // `nota(r)` cuenta la operación en la Sala del equipo, sin datos del cliente.
  const apply = (operar, nota) => {
    const perfil = perfilActual();
    const previas = loadSales(profile.id);
    const r = operar(previas, perfil);
    try {
      saveSales(profile.id, r.sales);
    } catch {
      setError("No se pudo guardar: el navegador no tiene espacio o bloquea el almacenamiento. Nada cambió.");
      return null;
    }
    setSales(r.sales);
    if (nota && r.sales !== previas) logActivity({ ...nota(r), tipo: "listo" });
    setNow(new Date());
    setError("");
    if (r.profile !== perfil)
      try {
        onSaveProfile(r.profile);
      } catch {
        setError("Quedó registrado, pero no se actualizaron las existencias. Revísalas en tus productos.");
      }
    return r;
  };
  /** Devuelve el id del producto, o null si no se pudo guardar. */
  const saveProduct = (datos, id) => {
    const perfil = perfilActual();
    const clave = id ?? crypto.randomUUID();
    const productos = id === undefined
      ? [...perfil.productos, { ...datos, id: clave }]
      : perfil.productos.map((p) => (idProducto(p) === id ? { ...p, ...datos } : p));
    try {
      onSaveProfile({ ...perfil, productos });
      return clave;
    } catch {
      setError("No se pudo guardar el producto. Un negocio admite hasta 100.");
      return null;
    }
  };
  const imprimir = (venta) => {
    flushSync(() => setTicket(venta));
    window.addEventListener("afterprint", () => setTicket(null), { once: true });
    window.print();
  };

  const equipo = avisos(profile, sales, now);
  const sabe = loQueSabe(profile, sales, now);

  // Un aviso urgente reúne al equipo una sola vez por pedido o producto y día.
  useEffect(() => {
    if (!onMeet) return;
    const avisadas = alertasDeHoy(profile.id, now);
    const aviso = equipo.find((a) => a.urgentes?.some((clave) => !avisadas.includes(clave)));
    if (!aviso) return;
    guardarAlertas(profile.id, [...new Set([...avisadas, ...aviso.urgentes])], now);
    void onMeet({ tema: "alerta", detalle: aviso.texto, profile }).then((lanzada) => {
      // Juntas apagadas, tope alcanzado u otra en curso: se intenta más tarde.
      if (!lanzada) guardarAlertas(profile.id, avisadas, now);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sales, profile, now, !!onMeet]);
  const comunes = { profile, sales, now, apply, onEdit: setProducto, onSaveProduct: saveProduct };
  const cerrar = onMeet && ((detalle) => {
    openCrew();
    void onMeet({ tema: "cierre", manual: true, detalle, profile });
  });
  return (
    <>
      <PageHeader title={vistas.length > 1 ? "Ventas" : NOMBRE[vista]} actions={<button type="button" className="svLink" onClick={onCambiar}>Cambiar cómo vendo</button>} />
      {vistas.length > 1 && (
        <div className="segmented" role="group" aria-label="Vista de ventas">
          {vistas.map((v) => {
            const Icono = ICONO[v];
            return <button type="button" key={v} className={vista === v ? "on" : ""} aria-pressed={vista === v} onClick={() => setVista(v)}><Icono size={16} aria-hidden="true" /> {NOMBRE[v]}</button>;
          })}
        </div>
      )}
      {error && <p className="configNotice" role="alert">{error}</p>}
      {danados > 0 && <p className="configNotice" role="status">Encontramos registros de ventas dañados. Guardamos una copia y seguimos con los que se pueden leer.</p>}

      {equipo.length > 0 && (
        <section className="svEquipo" aria-label="Lo que ve tu equipo">
          {equipo.map((a) => (
            <motion.article key={a.agente} layout="position" className="svVe" style={{ "--c": COLORS[a.agente] }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
              <GesturePortrait key={a.texto} id={a.agente} size={72} introduce alt="" />
              <div>
                <small>{byId[a.agente].nombre}</small>
                <p>{a.texto}.</p>
                {onAskTeam && <button type="button" className="svLink" onClick={() => onAskTeam(a.peticion)} aria-label={`Pedir ayuda al equipo: ${a.texto}`}>Pedir ayuda al equipo</button>}
              </div>
            </motion.article>
          ))}
        </section>
      )}
      {sabe.hechos.length > 0 && (
        <p className="svSabe">
          <span>Tu equipo ya cuenta con: {sabe.hechos.join(" · ")}</span>
          {sabe.sinCosto.length > 0 && <button type="button" className="svLink" onClick={() => setProducto(sabe.sinCosto[0])}>Agregar costo</button>}
        </p>
      )}

      {vista === "pos" ? <Pos {...comunes} onPrint={imprimir} onClose={cerrar} /> : <Orders {...comunes} />}
      {producto && <ProductForm producto={producto} onClose={() => setProducto(null)} onSave={saveProduct} />}
      {ticket && createPortal(<TicketImpreso venta={ticket} profile={profile} />, document.body)}
    </>
  );
}

function TicketImpreso({ venta, profile }) {
  const { moneda } = profile;
  return (
    <div className="svImpreso">
      <h1>{profile.nombre}</h1>
      <p>{new Date(venta.fecha).toLocaleString("es-MX")}</p>
      <table>
        <tbody>
          {venta.items.map((i, n) => <tr key={n}><td>{i.cantidad}× {i.nombre}</td><td>{dinero(totales([i], moneda).total, moneda)}</td></tr>)}
          {venta.descuento > 0 && <tr><td>Descuento</td><td>−{dinero(venta.descuento, moneda)}</td></tr>}
          <tr className="total"><td>Total</td><td>{dinero(venta.total, moneda)}</td></tr>
          <tr><td>{METODOS[venta.metodo]}</td><td>{venta.recibido != null && dinero(venta.recibido, moneda)}</td></tr>
          {venta.recibido != null && <tr><td>Cambio</td><td>{dinero(cambio(venta.total, venta.recibido, moneda), moneda)}</td></tr>}
        </tbody>
      </table>
      <p>Gracias por tu compra</p>
      <small>Comprobante sin validez fiscal</small>
    </div>
  );
}
