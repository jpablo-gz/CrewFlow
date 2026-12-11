import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Minus, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { AgentIcon } from "../ui.jsx";
import { COLORS } from "../../lib/agents.js";
import { dinero, idProducto, POCAS } from "../../lib/sales.js";
import { normalizedIdentity } from "../../../../src/business.mjs";

const TONOS = Object.values(COLORS);
const numero = (v) => (v === "" ? null : Number(v));
export const CAMPO_NUMERO = { type: "number", min: 0, step: "any", inputMode: "decimal" };

export function Modal({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="svModal" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="svIcon" onClick={onClose} aria-label="Cerrar"><X size={18} /></button>
      </header>
      {children}
    </dialog>
  );
}

/** Pregunta antes de hacer algo que no se puede deshacer. */
export function ConfirmButton({ question, onConfirm, children, ...props }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className="svLink danger" onClick={() => setAsking(true)} {...props}>{children}</button>;
  return (
    <span className="svConfirm" role="group" aria-label={question}>
      <span>{question}</span>
      <button type="button" className="svLink danger" onClick={() => { setAsking(false); onConfirm(); }}>Sí</button>
      <button type="button" className="svLink" autoFocus onClick={() => setAsking(false)}>No</button>
    </span>
  );
}

/** Partidas de un ticket o pedido. Los productos toman nombre y precio del perfil; las ventas libres traen los suyos. */
export function useLineas(productos) {
  const [lineas, setLineas] = useState([]);
  const items = lineas.map((l) => {
    const p = productos.find((x) => idProducto(x) === l.id);
    return { ...l, nombre: p?.nombre ?? l.nombre, precio: p?.precio ?? l.precio, existencias: p?.existencias };
  });
  const cambiar = (key, delta) =>
    setLineas((ls) => ls.map((l) => (l.key === key ? { ...l, cantidad: Math.min(9999, l.cantidad + delta) } : l)).filter((l) => l.cantidad > 0));
  const agregar = ({ id, key = id, nombre, precio }) =>
    setLineas((ls) =>
      ls.some((l) => l.key === key)
        ? ls.map((l) => (l.key === key ? { ...l, cantidad: Math.min(9999, l.cantidad + 1) } : l))
        : [...ls, { key, id, nombre, precio, cantidad: 1 }],
    );
  return { items, agregar, cambiar, vaciar: () => setLineas([]) };
}

export function Lineas({ items, cambiar, moneda }) {
  return (
    <ul className="svLineas">
      <AnimatePresence initial={false}>
        {items.map((i) => (
          <motion.li key={i.key} layout="position" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} transition={{ duration: 0.22 }}>
            <div className="svLineaInfo">
              <b>{i.nombre}</b>
              <span>{dinero(i.precio, moneda)} por unidad · <strong>{dinero(i.precio * i.cantidad, moneda)}</strong></span>
              {i.existencias != null && i.existencias < i.cantidad && <em>{i.existencias === 0 ? "Agotado" : `Solo hay ${i.existencias}`}</em>}
            </div>
            <div className="svPasos" role="group" aria-label={`Cantidad de ${i.nombre}`}>
              <button type="button" onClick={() => cambiar(i.key, -1)} aria-label={i.cantidad === 1 ? `Quitar ${i.nombre}` : `Uno menos de ${i.nombre}`}>
                {i.cantidad === 1 ? <Trash2 size={16} /> : <Minus size={16} />}
              </button>
              <output>{i.cantidad}</output>
              <button type="button" onClick={() => cambiar(i.key, 1)} aria-label={`Uno más de ${i.nombre}`}><Plus size={16} /></button>
              {i.cantidad > 1 && <button type="button" className="quitar" onClick={() => cambiar(i.key, -i.cantidad)} aria-label={`Quitar ${i.nombre}`}><Trash2 size={15} /></button>}
            </div>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

export function ProductGrid({ productos, moneda, items, onPick, onEdit }) {
  const [busca, setBusca] = useState("");
  const [editando, setEditando] = useState(false);
  const visibles = productos
    .map((p, i) => ({ p, tono: TONOS[i % TONOS.length] }))
    .filter(({ p }) => normalizedIdentity(p.nombre).includes(normalizedIdentity(busca)));
  const tocar = (p) => (editando || p.precio == null ? onEdit(p) : onPick({ id: idProducto(p), nombre: p.nombre, precio: p.precio }));
  return (
    <div className="svCatalogo">
      <div className="svHerramientas">
        {productos.length > 0 && (
          <label className="svBusca">
            <Search size={17} aria-hidden="true" />
            <input type="search" value={busca} placeholder="Buscar producto" aria-label="Buscar producto" onChange={(e) => setBusca(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                if (busca && visibles[0]) { tocar(visibles[0].p); setBusca(""); }
              }} />
          </label>
        )}
        <button type="button" className="btn ghost" onClick={() => onEdit({})}><Plus size={16} /> Nuevo producto</button>
        {productos.length > 0 && (
          <button type="button" className={`btn ghost ${editando ? "on" : ""}`} aria-pressed={editando} onClick={() => setEditando(!editando)}>
            <Pencil size={15} /> {editando ? "Terminar edición" : "Editar catálogo"}
          </button>
        )}
      </div>
      {editando && <p className="svNota">Toca un producto para cambiar su precio, costo o existencias.</p>}
      <ul className="svGrid">
        {visibles.map(({ p, tono }) => {
          const id = idProducto(p);
          const cuantos = items.reduce((a, i) => a + (i.id === id ? i.cantidad : 0), 0);
          return (
            <li key={id}>
              <motion.button type="button" className={`svTile ${cuantos ? "on" : ""}`} style={{ "--c": tono }} whileTap={{ scale: 0.96 }} transition={{ duration: 0.2 }} onClick={() => tocar(p)}
                aria-label={`${editando ? "Editar" : "Agregar"} ${p.nombre}${p.precio == null ? ", sin precio" : `, ${dinero(p.precio, moneda)}`}${p.existencias == null ? "" : `, quedan ${p.existencias}`}${cuantos ? `, ${cuantos} agregados` : ""}`}>
                <span className="svLetra" aria-hidden="true">{editando ? <Pencil size={18} /> : p.nombre.trim().charAt(0).toUpperCase() || "?"}</span>
                <b>{p.nombre || "Sin nombre"}</b>
                <span className="svPrecio">{p.precio == null ? "Poner precio" : dinero(p.precio, moneda)}</span>
                {p.existencias != null && (
                  <small className={p.existencias <= POCAS ? "poco" : ""}>{p.existencias === 0 ? "Agotado" : `${p.existencias === 1 ? "Queda" : "Quedan"} ${p.existencias}`}</small>
                )}
                {cuantos > 0 && <motion.i key={cuantos} className="svCuantos" initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ duration: 0.25 }} aria-hidden="true">{cuantos}</motion.i>}
              </motion.button>
            </li>
          );
        })}
      </ul>
      {busca && !visibles.length && <p className="muted" role="status">Ningún producto coincide con «{busca}».</p>}
    </div>
  );
}

/** Venta con nombre y precio libres: funciona sin ningún producto dado de alta. */
export function VentaLibre({ onAdd, onSaveProduct }) {
  const [nombre, setNombre] = useState("");
  const [precio, setPrecio] = useState(null);
  const [guardar, setGuardar] = useState(false);
  const inicio = useRef(null);
  const listo = precio != null && precio >= 0 && (!guardar || nombre.trim());
  // Sin <form> propio: también vive dentro del formulario de pedido.
  const agregar = () => {
    if (!listo) return;
    const titulo = nombre.trim() || "Venta rápida";
    const id = guardar ? onSaveProduct({ nombre: titulo, precio }) : null;
    onAdd(id ? { id, nombre: titulo, precio } : { id: `libre:${titulo}`, key: `libre:${titulo}|${precio}`, nombre: titulo, precio });
    setNombre("");
    setPrecio(null);
    setGuardar(false);
    inicio.current?.focus();
  };
  const alEnter = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    agregar();
  };
  return (
    <div className="svLibre" role="group" aria-label="Venta rápida">
      <input ref={inicio} value={nombre} maxLength={200} placeholder={guardar ? "Nombre del producto" : "Venta rápida (opcional: qué es)"} aria-label={guardar ? "Nombre del producto" : "Qué vendes, opcional"} onChange={(e) => setNombre(e.target.value)} onKeyDown={alEnter} />
      <input className="svLibrePrecio" {...CAMPO_NUMERO} value={precio ?? ""} placeholder="Precio" aria-label="Precio" onChange={(e) => setPrecio(numero(e.target.value))} onKeyDown={alEnter} />
      <button type="button" className="btn ghost" onClick={agregar} disabled={!listo}><Plus size={16} /> Agregar</button>
      <label className="svCheck"><input type="checkbox" checked={guardar} onChange={(e) => setGuardar(e.target.checked)} /> Guardar como producto</label>
    </div>
  );
}

export function ProductForm({ producto, onSave, onClose }) {
  const nuevo = producto.nombre === undefined;
  const [form, setForm] = useState({ nombre: "", precio: null, costo_ingredientes: null, empaque: null, existencias: null, ...producto });
  const [error, setError] = useState("");
  const campo = (key, label, props) => (
    <label className="formField">
      <span>{label}</span>
      <input value={form[key] ?? ""} onChange={(e) => setForm({ ...form, [key]: props.type === "number" ? numero(e.target.value) : e.target.value })} {...props} />
    </label>
  );
  const guardar = (e) => {
    e.preventDefault();
    const { nombre, precio, costo_ingredientes, empaque, existencias } = form;
    if (onSave({ nombre: nombre.trim(), precio, costo_ingredientes, empaque, existencias }, nuevo ? undefined : idProducto(producto)) === null)
      setError("No se pudo guardar. Revisa los datos; un negocio admite hasta 100 productos.");
    else onClose();
  };
  return (
    <Modal title={nuevo ? "Nuevo producto" : "Editar producto"} onClose={onClose}>
      <form className="svForm" onSubmit={guardar}>
        {campo("nombre", "Nombre", { type: "text", required: true, pattern: ".*\\S.*", maxLength: 200 })}
        <div className="svDos">
          {campo("precio", "Precio", { ...CAMPO_NUMERO, required: true })}
          {campo("existencias", "Existencias", { ...CAMPO_NUMERO, placeholder: "Sin control" })}
        </div>
        <div className="svCosto">
          <AgentIcon id="analista_financiero" size={56} alt="" />
          <p>Con el costo, el Analista financiero calcula tu ganancia.</p>
          <div className="svDos">
            {campo("costo_ingredientes", "Costo", { ...CAMPO_NUMERO, placeholder: "Opcional" })}
            {campo("empaque", "Empaque", { ...CAMPO_NUMERO, placeholder: "Opcional" })}
          </div>
        </div>
        {error && <p className="svAlerta" role="alert">{error}</p>}
        <div className="svPie">
          <button className="btn primary lg" type="submit">Guardar</button>
        </div>
      </form>
    </Modal>
  );
}
