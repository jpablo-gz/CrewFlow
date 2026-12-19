import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { ArrowDown, Banknote, CreditCard, Landmark, Minus, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { disponible, indice, METODOS } from "../../../src/comercio.mjs";
import { Empty } from "../components/ui.jsx";
import GesturePortrait from "../components/GesturePortrait.jsx";
import { CAMPO_NUMERO, Modal } from "../components/sales/common.jsx";
import { COLORS } from "../lib/agents.js";
import { cantidad, dinero, Pagina, plural } from "./comun.jsx";
import { BotonCaja } from "./Corte.jsx";
import { Ticket } from "./Ticket.jsx";
import { Vistas } from "./Ventas.jsx";

const TONOS = Object.values(COLORS);
const PINTURA = { negro: "#22252b", "azul marino": "#24365e", azul: "#2f62c4", arena: "#d9c6a3", "verde olivo": "#6b7040", verde: "#2f7d4f", blanco: "#ffffff", rojo: "#c2352b", gris: "#9aa1ab", vino: "#6f2138", rosa: "#e79ab0", amarillo: "#e9c13b", cafe: "#6d4a33" };
const normal = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const pintura = (c) => PINTURA[normal(c)];
const ICONOS = { efectivo: Banknote, tarjeta: CreditCard, transferencia: Landmark };
const aCentavos = (t) => Math.round((Number(t) || 0) * 100);
// El ticket sobrevive a cambiar de pantalla, no a recargar.
let borrador = { clave: null, items: [] };

export default function Caja({ estado, fuente, hacer, avisar, dueno, demo, vista, pedido, usarPedido }) {
  const { catalogo, actual } = estado;
  const { variantes, insumos } = useMemo(() => indice(catalogo), [catalogo]);
  const [items, setItems] = useState(() => (borrador.clave === actual.id ? borrador.items : []));
  const [texto, setTexto] = useState("");
  const [categoria, setCategoria] = useState("");
  const [eligiendo, setEligiendo] = useState(null);
  const [recibido, setRecibido] = useState("");
  const [descuento, setDescuento] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [hecha, setHecha] = useState(null);
  const ticket = useRef(null);
  // Nace con el ticket: si la red falla y se reintenta, la venta no se duplica.
  const idVenta = useRef(crypto.randomUUID());
  // Pedido que un cliente armó en el catálogo: #pedido=id.cantidad,id.cantidad
  useEffect(() => {
    if (!pedido) return;
    const todas = [...variantes.values()];
    const partes = pedido.split(",").slice(0, 50).map((x) => x.split("."));
    const nuevas = partes.map(([id, n]) => ({ variante: todas.find((v) => id.length >= 8 && v.id.startsWith(id))?.id, cantidad: Math.min(999, Math.max(1, Math.floor(Number(n)) || 1)) })).filter((i) => i.variante);
    if (nuevas.length) setItems(nuevas);
    avisar(nuevas.length === partes.length ? "Pedido cargado. Revisa y cobra cuando te paguen." : nuevas.length ? "Cargamos el pedido, pero un producto ya no está en tu catálogo." : "Los productos de ese pedido ya no están en tu catálogo.", nuevas.length === partes.length ? "ok" : "mal");
    usarPedido();
  }, [pedido]);
  useEffect(() => { borrador = { clave: actual.id, items }; }, [items, actual.id]);

  const enTicket = (id) => items.find((i) => i.variante === id)?.cantidad ?? 0;
  const poner = (id, n) => setItems((l) => (n <= 0 ? l.filter((i) => i.variante !== id) : l.some((i) => i.variante === id) ? l.map((i) => (i.variante === id ? { ...i, cantidad: n } : i)) : [...l, { variante: id, cantidad: n }]));
  const sumar = (v) => { setHecha(null); poner(v.id, enTicket(v.id) + 1); setEligiendo(null); };
  const tocar = (p) => (p.variantes.length === 1 ? sumar(p.variantes[0]) : setEligiendo(p));
  const limpiar = () => { setItems([]); setRecibido(""); setDescuento(""); idVenta.current = crypto.randomUUID(); };

  const productos = catalogo.productos.map((p, i) => ({ p, tono: TONOS[i % TONOS.length] })).filter(({ p }) => p.variantes.length);
  const categorias = [...new Set(productos.map(({ p }) => p.categoria).filter(Boolean))];
  const visibles = productos.filter(({ p }) => (!categoria || p.categoria === categoria) && normal(`${p.nombre} ${p.variantes.map((v) => `${v.color} ${v.codigo}`).join(" ")}`).includes(normal(texto.trim())));
  // El lector escribe el código y da Enter, igual que un teclado.
  const buscar = (e) => {
    e.preventDefault();
    const codigo = texto.trim();
    if (!codigo) return;
    const v = [...variantes.values()].find((x) => x.codigo === codigo);
    if (v) sumar(v);
    else if (visibles.length === 1) tocar(visibles[0].p);
    else return /^\d{6,}$/.test(codigo) ? avisar("Ningún producto tiene ese código.", "mal") : undefined;
    setTexto("");
  };

  const lineas = items.filter((i) => variantes.has(i.variante)).map((i) => ({ ...i, v: variantes.get(i.variante) }));
  const subtotal = lineas.reduce((a, l) => a + l.v.precio * l.cantidad, 0);
  const desc = Math.min(subtotal, Math.max(0, aCentavos(descuento)));
  const total = subtotal - desc;
  const piezas = lineas.reduce((a, l) => a + l.cantidad, 0);
  const vuelto = recibido === "" ? null : aCentavos(recibido) - total;
  const billetes = [...new Set([5000, 10000, 20000, 50000].map((b) => Math.ceil(total / b) * b))].filter((b) => b > total).slice(0, 3);

  const cobrar = async (metodo) => {
    setOcupado(true);
    const r = await hacer(() => fuente.vender({ id: idVenta.current, items: lineas.map(({ variante, cantidad: n }) => ({ variante, cantidad: n })), descuento: desc / 100, metodo, recibido: metodo === "efectivo" && vuelto != null && vuelto >= 0 ? aCentavos(recibido) / 100 : null, fecha: new Date().toISOString() }));
    setOcupado(false);
    if (!r) return;
    setHecha(r);
    limpiar();
  };
  return (
    <Pagina titulo={dueno ? "Ventas" : "Punto de venta"} acciones={<BotonCaja estado={estado} fuente={fuente} hacer={hacer} dueno={dueno} />}>
      {dueno && <Vistas vista={vista} />}
      <div className="svPos">
        <section className="svProductos" aria-label="Productos">
          <h2 className="svSectionTitle">Elige los productos</h2>
          <form className="svHerramientas" role="search" onSubmit={buscar}>
            <label className="svBusca"><Search size={17} aria-hidden="true" /><input type="search" value={texto} placeholder="Buscar o escanear" aria-label="Buscar o escanear producto" onChange={(e) => setTexto(e.target.value)} /></label>
            {dueno && <a className="btn ghost" href="#inventario"><Pencil size={15} /> Editar catálogo</a>}
          </form>
          {categorias.length > 1 && <div className="svChips tdCategorias" role="group" aria-label="Categorías">{["", ...categorias].map((c) => <button type="button" key={c} className={categoria === c ? "on" : ""} aria-pressed={categoria === c} onClick={() => setCategoria(c)}>{c || "Todo"}</button>)}</div>}
          <ul className="svGrid">{visibles.map(({ p, tono }) => {
            const hay = Math.max(0, p.tipo === "receta" ? Math.min(...p.variantes.map((v) => disponible(v, insumos))) : p.variantes.reduce((a, v) => a + v.existencia, 0));
            const poco = p.tipo === "receta" ? hay < 10000 : hay <= p.variantes.reduce((a, v) => a + v.minimo, 0);
            const colores = [...new Set(p.variantes.map((v) => v.color).filter(pintura))];
            const precios = p.variantes.map((v) => v.precio);
            const n = p.variantes.reduce((a, v) => a + enTicket(v.id), 0);
            return (
              <li key={p.id}><motion.button type="button" className={`svTile ${n ? "on" : ""}`} style={{ "--c": tono }} whileTap={{ scale: 0.96 }} onClick={() => tocar(p)}>
                <span className="tdCima"><span className="svLetra" aria-hidden="true">{p.nombre.trim().charAt(0).toUpperCase()}</span>{colores.length > 1 && <span className="tdColores" title={colores.join(", ")}>{colores.map((c) => <i key={c} style={{ background: pintura(c) }} />)}</span>}</span>
                <b>{p.nombre}</b>
                <span className="svPrecio">{Math.min(...precios) !== Math.max(...precios) && "Desde "}{dinero(Math.min(...precios))}</span>
                <small className={poco ? "poco" : ""}>{!hay ? "Agotado" : `${p.tipo === "receta" ? "Alcanza para" : "Quedan"} ${cantidad(hay)}`}</small>
                {n > 0 && <motion.i key={n} className="svCuantos" initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ duration: 0.25 }}>{n}</motion.i>}
              </motion.button></li>
            );
          })}</ul>
          {!visibles.length && <p className="muted" role="status">{catalogo.productos.length ? "Ningún producto coincide con tu búsqueda." : dueno ? "Agrega tus productos en Inventario para empezar a cobrar." : "El dueño todavía no agrega productos."}</p>}
          {piezas > 0 && <button type="button" className="svBarra" onClick={() => { ticket.current.scrollIntoView({ block: "start" }); ticket.current.focus({ preventScroll: true }); }}><span>Cobrar {plural(piezas, "artículo", "artículos")}</span><b>{dinero(total)}</b><ArrowDown size={18} aria-hidden="true" /></button>}
        </section>

        <section className="card svTicket" ref={ticket} tabIndex={-1} aria-label="Ticket">
          <div className="secHead"><h2>Tu venta</h2>{lineas.length > 0 && <button type="button" className="svLink" onClick={limpiar}>Vaciar</button>}</div>
          {hecha && !lineas.length ? <Hecha key={hecha.venta.id} r={hecha} negocio={actual.nombre} demo={demo} /> : !lineas.length ? (
            <Empty title="Listo para vender" agent="ventas_conversion">Toca un producto y elige cómo te pagan.</Empty>
          ) : (
            <>
              <ul className="svLineas">{lineas.map(({ v, variante, cantidad: n }) => {
                const hay = disponible(v, insumos) / 1000;
                return (
                  <li key={variante}>
                    <div className="svLineaInfo"><b>{v.producto.nombre}</b><span>{[v.talla, v.color].filter(Boolean).join(", ")}{(v.talla || v.color) && " · "}<strong>{dinero(v.precio * n)}</strong></span>{hay < n && <em>{hay <= 0 ? "Agotado" : `Solo hay ${cantidad(hay * 1000)}`}</em>}</div>
                    <div className="svPasos" role="group" aria-label={`Cantidad de ${v.producto.nombre}`}><button type="button" onClick={() => poner(variante, n - 1)} aria-label={n === 1 ? `Quitar ${v.producto.nombre}` : "Uno menos"}>{n === 1 ? <Trash2 size={16} /> : <Minus size={16} />}</button><output>{n}</output><button type="button" onClick={() => poner(variante, n + 1)} aria-label="Uno más"><Plus size={16} /></button></div>
                  </li>
                );
              })}</ul>
              <details className="svOpcional">
                <summary>{dueno ? "Cambio y descuento" : "Calcular cambio"}</summary>
                <label className="svFila"><span>¿Con cuánto paga?</span><input {...CAMPO_NUMERO} value={recibido} onChange={(e) => setRecibido(e.target.value)} /></label>
                <div className="svChips">{billetes.map((b) => <button type="button" key={b} onClick={() => setRecibido(String(b / 100))}>{dinero(b)}</button>)}</div>
                {dueno && <label className="svFila"><span>Descuento en pesos</span><input {...CAMPO_NUMERO} value={descuento} onChange={(e) => setDescuento(e.target.value)} /></label>}
              </details>
              <dl className="svTotales">
                {desc > 0 && <><div><dt>Subtotal</dt><dd>{dinero(subtotal)}</dd></div><div><dt>Descuento</dt><dd>−{dinero(desc)}</dd></div></>}
                <div className="total"><dt>Total</dt><dd>{dinero(total)}</dd></div>
                {vuelto != null && <div className={vuelto < 0 ? "falta" : "vuelto"}><dt>{vuelto < 0 ? "Faltan" : "Cambio"}</dt><dd>{dinero(Math.abs(vuelto))}</dd></div>}
              </dl>
              <div className="svCobrar" role="group" aria-label={`Cobrar ${dinero(total)} con`}>{Object.entries(METODOS).map(([id, t]) => { const Icono = ICONOS[id]; return <button type="button" key={id} disabled={ocupado || (id === "efectivo" && vuelto < 0)} onClick={() => cobrar(id)}><Icono size={20} aria-hidden="true" />{t}</button>; })}</div>
              <p className="svNota">Toca cómo te pagaron para registrar la venta.</p>
            </>
          )}
        </section>
      </div>
      {eligiendo && <Variantes producto={eligiendo} insumos={insumos} onElegir={sumar} onClose={() => setEligiendo(null)} />}
    </Pagina>
  );
}

function Variantes({ producto, insumos, onElegir, onClose }) {
  const tallas = [...new Set(producto.variantes.map((v) => v.talla))];
  const colores = [...new Set(producto.variantes.map((v) => v.color))];
  return (
    <Modal title={producto.nombre} onClose={onClose}>
      <div className="tdVariantes">{colores.map((c) => (
        <div key={c} role="group" aria-label={c || producto.nombre}>
          {c && <h3>{pintura(c) && <i style={{ background: pintura(c) }} />}{c}</h3>}
          <div>{tallas.map((t) => {
            const v = producto.variantes.find((x) => x.talla === t && x.color === c);
            if (!v) return null;
            const hay = disponible(v, insumos);
            return <button type="button" key={t} onClick={() => onElegir(v)}><b>{t || "Agregar"}</b><span>{dinero(v.precio)}</span><small className={hay <= 0 ? "poco" : ""}>{hay <= 0 ? "Agotado" : `${v.receta ? "Alcanza para" : "Quedan"} ${cantidad(hay)}`}</small></button>;
          })}</div>
        </div>
      ))}</div>
    </Modal>
  );
}

function Hecha({ r, negocio, demo }) {
  const { venta, faltantes } = r;
  const ref = useRef(null);
  useEffect(() => ref.current.focus({ preventScroll: true }), []);
  const cambio = (venta.recibido ?? 0) - venta.total;
  return (
    <motion.div ref={ref} tabIndex={-1} className="svHecha" role="status" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
      <GesturePortrait id="ventas_conversion" size={116} introduce alt="" />
      <b>{venta.pendiente ? "Guardada en este dispositivo" : "Venta registrada"}</b>
      <strong>{dinero(venta.total)}</strong>
      <span className="muted">{METODOS[venta.metodo]}</span>
      {venta.recibido != null && cambio > 0 && <p className="svVuelto">Cambio <b>{dinero(cambio)}</b></p>}
      {venta.pendiente && <p className="svNota">Se enviará sola cuando vuelva internet.</p>}
      {faltantes.length > 0 && <p className="svAlerta">Vendiste más de lo registrado. Haz un conteo en Inventario cuando puedas.</p>}
      <Ticket venta={venta} negocio={negocio} demo={demo} />
    </motion.div>
  );
}
