import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { ArrowDown, Banknote, CreditCard, Landmark, Printer, Users } from "lucide-react";
import { Empty } from "../ui.jsx";
import GesturePortrait from "../GesturePortrait.jsx";
import { anularVenta, billetes, cambio, cobrarVenta, corteDelDia, dinero, faltantes, listaItems, METODOS, textoCorte, totales } from "../../lib/sales.js";
import { CAMPO_NUMERO, ConfirmButton, Lineas, ProductGrid, useLineas, VentaLibre } from "./common.jsx";

const ICONOS = { efectivo: Banknote, tarjeta: CreditCard, transferencia: Landmark };

function Hecha({ venta, moneda, onPrint, onAnular }) {
  const ref = useRef(null);
  useEffect(() => ref.current.focus({ preventScroll: true }), []);
  const vuelto = venta.recibido == null ? 0 : cambio(venta.total, venta.recibido, moneda);
  return (
    <motion.div ref={ref} tabIndex={-1} className="svHecha" role="status" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
      <GesturePortrait id="ventas_conversion" size={116} introduce alt="" />
      <b>Venta registrada</b>
      <strong>{dinero(venta.total, moneda)}</strong>
      <span className="muted">{METODOS[venta.metodo]}</span>
      {vuelto > 0 && <p className="svVuelto">Cambio <b>{dinero(vuelto, moneda)}</b></p>}
      <div className="svHechaBtns">
        <button type="button" className="btn ghost" onClick={onPrint}><Printer size={16} /> Imprimir</button>
        <ConfirmButton question="¿Anular?" onConfirm={onAnular}>Anular</ConfirmButton>
      </div>
    </motion.div>
  );
}

export default function Pos({ profile, sales, now, apply, onEdit, onSaveProduct, onPrint, onClose }) {
  const { moneda, productos } = profile;
  const { items, agregar, cambiar, vaciar } = useLineas(productos);
  const [hecha, setHecha] = useState(null);
  const [descuento, setDescuento] = useState("");
  const [pct, setPct] = useState(true);
  const [recibido, setRecibido] = useState("");
  const ticket = useRef(null);
  const t = totales(items, moneda, { descuento, pct });
  const vuelto = recibido === "" ? null : cambio(t.total, recibido, moneda);
  const piezas = items.reduce((a, i) => a + i.cantidad, 0);

  const limpiar = () => {
    vaciar();
    setDescuento("");
    setRecibido("");
  };
  const poner = (item) => {
    setHecha(null);
    agregar(item);
  };
  const cobrar = (metodo) => {
    const r = apply((s, p) => cobrarVenta(s, p, { items, descuento: t.descuento, metodo, recibido: vuelto != null && vuelto >= 0 ? Number(recibido) : null }),
      ({ venta }) => ({ agente_id: "ventas_conversion", texto: `Venta de ${dinero(venta.total, moneda)}: ${listaItems(venta.items)}` }));
    if (!r) return;
    setHecha(r.venta);
    limpiar();
  };
  const anular = (id) => {
    const nota = () => ({ agente_id: "ventas_conversion", texto: "Se anuló una venta" });
    if (apply((s, p) => anularVenta(s, p, id), nota) && hecha?.id === id) setHecha(null);
  };

  return (
    <>
      <div className="svPos">
        <section className="svProductos" aria-label="Productos">
          <h2 className="svSectionTitle">Elige los productos</h2>
          <ProductGrid productos={productos} moneda={moneda} items={items} onPick={poner} onEdit={onEdit} />
          <VentaLibre onAdd={poner} onSaveProduct={onSaveProduct} />
          {piezas > 0 && (
            <button type="button" className="svBarra" onClick={() => { ticket.current.scrollIntoView({ block: "start" }); ticket.current.focus({ preventScroll: true }); }}>
              <span>Cobrar {piezas} {piezas === 1 ? "artículo" : "artículos"}</span><b>{dinero(t.total, moneda)}</b><ArrowDown size={18} aria-hidden="true" />
            </button>
          )}
        </section>

        <section className="card svTicket" ref={ticket} tabIndex={-1} aria-label="Ticket">
          <div className="secHead">
            <h2>Tu venta</h2>
            {items.length > 0 && <button type="button" className="svLink" onClick={limpiar}>Vaciar</button>}
          </div>
          {hecha && !items.length ? (
            <Hecha key={hecha.id} venta={hecha} moneda={moneda} onPrint={() => onPrint(hecha)} onAnular={() => anular(hecha.id)} />
          ) : !items.length ? (
            <Empty title="Listo para vender" agent="ventas_conversion">
              {productos.length ? "Toca un producto y elige cómo te pagan." : "Escribe un precio en Venta rápida y elige cómo te pagan."}
            </Empty>
          ) : (
            <>
              <Lineas items={items} cambiar={cambiar} moneda={moneda} />
              <details className="svOpcional">
                <summary>Cambio y descuento</summary>
                <label className="svFila">
                  <span>¿Con cuánto paga?</span>
                  <input {...CAMPO_NUMERO} value={recibido} onChange={(e) => setRecibido(e.target.value)} />
                </label>
                <div className="svChips">
                  {billetes(t.total).map((n) => <button type="button" key={n} onClick={() => setRecibido(String(n))}>{dinero(n, moneda)}</button>)}
                </div>
                <div className="svFila">
                  <label htmlFor="sv-descuento">Descuento</label>
                  <span className="svDescuento">
                    <input id="sv-descuento" {...CAMPO_NUMERO} value={descuento} onChange={(e) => setDescuento(e.target.value)} />
                    <select value={pct ? "pct" : "monto"} aria-label="Tipo de descuento" onChange={(e) => setPct(e.target.value === "pct")}>
                      <option value="pct">%</option>
                      <option value="monto">$</option>
                    </select>
                  </span>
                </div>
              </details>
              <dl className="svTotales">
                {t.descuento > 0 && (
                  <>
                    <div><dt>Subtotal</dt><dd>{dinero(t.subtotal, moneda)}</dd></div>
                    <div><dt>Descuento</dt><dd>−{dinero(t.descuento, moneda)}</dd></div>
                  </>
                )}
                <div className="total"><dt>Total</dt><dd>{dinero(t.total, moneda)}</dd></div>
                {vuelto != null && <div className={vuelto < 0 ? "falta" : "vuelto"}><dt>{vuelto < 0 ? "Faltan" : "Cambio"}</dt><dd>{dinero(Math.abs(vuelto), moneda)}</dd></div>}
              </dl>
              {faltantes(items, productos).length > 0 && <p className="svAlerta" role="status">No alcanzan las existencias. Si cobras, quedarán en cero.</p>}
              <h3 className="sub">Registrar cobro</h3>
              <div className="svCobrar" role="group" aria-label={`Cobrar ${dinero(t.total, moneda)} con`}>
                {Object.entries(METODOS).map(([id, label]) => {
                  const Icono = ICONOS[id];
                  return <button type="button" key={id} onClick={() => cobrar(id)}><Icono size={20} aria-hidden="true" />{label}</button>;
                })}
              </div>
              <p className="svNota">Registra el método; el cobro se hace en tu terminal.</p>
            </>
          )}
        </section>
      </div>
      <Corte sales={sales} moneda={moneda} now={now} onAnular={anular} onPrint={onPrint} onClose={onClose} />
    </>
  );
}

function Corte({ sales, moneda, now, onAnular, onPrint, onClose }) {
  const c = corteDelDia(sales, moneda, now);
  if (!c.lista.length) return null;
  return (
    <section className="card" aria-label="Corte del día">
      <div className="secHead">
        <h2>Corte del día</h2>
        <span className="muted">{now.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" })}</span>
      </div>
      <div className="svKpis">
        <div><span>Total</span><b>{dinero(c.total, moneda)}</b></div>
        <div><span>Ventas</span><b>{c.ventas}</b></div>
        <div><span>Ticket promedio</span><b>{dinero(c.ticket_promedio, moneda)}</b></div>
      </div>
      {c.ventas > 0 && (
        <div className="svDos">
          <div>
            <h3 className="sub">Por método</h3>
            <ul className="svBarras">
              {c.metodos.map((m) => (
                <li key={m.nombre}>
                  <span>{METODOS[m.nombre]}</span>
                  <b>{dinero(m.total, moneda)}</b>
                  <i style={{ transform: `scaleX(${c.total ? m.total / c.total : 0})` }} />
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="sub">Más vendidos</h3>
            <ol className="svTop">{c.top.map((p) => <li key={p.id}><span>{p.producto}</span><b>{p.unidades}</b></li>)}</ol>
          </div>
        </div>
      )}
      {onClose && c.ventas > 0 && (
        <button type="button" className="btn primary svCierre" onClick={() => onClose(textoCorte(c, moneda))}><Users size={16} /> Junta de cierre con el equipo</button>
      )}
      <h3 className="sub">Ventas de hoy</h3>
      <ul className="svVentas">
        {c.lista.map((v) => {
          const hora = new Date(v.fecha).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
          return (
            <li key={v.id} className={v.anulada ? "anulada" : ""}>
              <time dateTime={v.fecha}>{hora}</time>
              <span className="svQue">{listaItems(v.items)} <small>{METODOS[v.metodo]}</small></span>
              <b>{dinero(v.total, moneda)}</b>
              <span className="svAcciones">
                {v.anulada ? (
                  <em>Anulada</em>
                ) : (
                  <>
                    <button type="button" className="svIcon" onClick={() => onPrint(v)} aria-label={`Imprimir ticket de las ${hora}`}><Printer size={16} /></button>
                    <ConfirmButton question="¿Anular?" onConfirm={() => onAnular(v.id)} aria-label={`Anular venta de las ${hora}`}>Anular</ConfirmButton>
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
