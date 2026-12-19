import { useEffect, useMemo, useState } from "react";
import { ChevronDown, FileUp, Plus, X } from "lucide-react";
import { Empty } from "../components/ui.jsx";
import { costoVariante, disponible, indice, nombreVariante, TIPOS, UNIDADES } from "../../../src/comercio.mjs";
import { CAMPO_NUMERO, ConfirmButton, Modal as Ventana } from "../components/sales/common.jsx";
import { COLORS } from "../lib/agents.js";
import { cantidad, dinero, diaCorto, hora, Pagina, plural, Segmentos } from "./comun.jsx";

const TONOS = Object.values(COLORS);
const Modal = ({ titulo, ...p }) => <Ventana title={titulo} {...p} />;

const MOVIMIENTOS = { venta: "Venta", devolucion: "Devolución", compra: "Entrada", conteo: "Conteo", merma: "Merma", inicial: "Existencia inicial" };
const Nivel = ({ hay, minimo, unidad }) => <>{hay <= minimo && <span className={`status ${hay <= 0 ? "error" : "waiting"}`}>{hay <= 0 ? "Agotado" : "Bajo"}</span>}<strong>{cantidad(hay, unidad)}</strong></>;

export default function Inventario({ estado, fuente, hacer, demo }) {
  const { catalogo } = estado;
  const { insumos } = useMemo(() => indice(catalogo), [catalogo]);
  const [vista, setVista] = useState("productos");
  const [abierto, setAbierto] = useState(null);
  const [editando, setEditando] = useState(null); // { clase, valor }
  const [ajuste, setAjuste] = useState(null);
  const valor = catalogo.insumos.reduce((a, i) => a + (Math.max(0, i.existencia) * i.costo) / 1000, 0) + catalogo.productos.filter((p) => p.tipo !== "receta").flatMap((p) => p.variantes).reduce((a, v) => a + (Math.max(0, v.existencia) * v.costo) / 1000, 0);
  return (
    <Pagina titulo="Inventario" sub={`Vale ${dinero(Math.round(valor / 100) * 100)} a precio de costo.`} acciones={vista !== "movimientos" && <>{vista === "productos" && <a className="btn ghost" href="#importar"><FileUp size={16} />Importar</a>}<button type="button" className="btn primary" onClick={() => setEditando({ clase: vista === "insumos" ? "insumo" : "producto" })}><Plus size={16} />{vista === "insumos" ? "Nuevo insumo" : "Nuevo producto"}</button></>}>
      <Segmentos nombre="Qué ver" valor={vista} opciones={[["productos", "Productos"], ["insumos", "Insumos"], ["movimientos", "Movimientos"]]} onChange={setVista} />
      {vista === "productos" && (catalogo.productos.length ? (
        <section className="card"><ul className="tdLista tdInventario">{catalogo.productos.map((p, n) => {
          const receta = p.tipo === "receta";
          const hay = receta ? Math.min(...p.variantes.map((v) => disponible(v, insumos))) : p.variantes.reduce((a, v) => a + v.existencia, 0);
          const bajas = receta ? 0 : p.variantes.filter((v) => v.existencia <= v.minimo).length;
          const costo = costoVariante(p.variantes[0], insumos);
          const ver = abierto === p.id;
          return (
            <li key={p.id} style={{ "--c": TONOS[n % TONOS.length] }}>
              <button type="button" aria-expanded={ver} onClick={() => setAbierto(ver ? null : p.id)}>
                <span className="svLetra" aria-hidden="true">{p.nombre.trim().charAt(0).toUpperCase()}</span>
                <div><b>{p.nombre}</b><span>{dinero(p.variantes[0].precio)}{costo && p.variantes[0].precio ? `, margen ${Math.round((1 - costo / p.variantes[0].precio) * 100)}%` : costo ? "" : ", sin costo"}{p.variantes.length > 1 && `, ${plural(p.variantes.length, "opción", "opciones")}`}</span></div>
                {hay <= 0 ? <span className="status error">Agotado</span> : bajas > 0 && <span className="status waiting">{p.variantes.length > 1 ? plural(bajas, "baja", "bajas") : "Bajo"}</span>}
                <strong>{receta ? `Alcanza para ${cantidad(Math.max(0, hay))}` : cantidad(hay)}</strong>
                <ChevronDown size={18} aria-hidden="true" />
              </button>
              {ver && (
                <div className="tdDetalle">
                  {receta ? p.variantes.map((v) => (
                    <div key={v.id}><h3 className="sub">{v.talla || "Receta"}, cuesta {dinero(costoVariante(v, insumos))}</h3><ul className="tdLista">{v.receta.map((x) => { const i = insumos.get(x.insumo); return <li key={x.insumo}><div><b>{i?.nombre}</b><span>Usa {cantidad(x.cantidad, i?.unidad)}</span></div><strong>Hay {cantidad(i?.existencia ?? 0, i?.unidad)}</strong></li>; })}</ul></div>
                  )) : <ul className="tdLista">{p.variantes.map((v) => <li key={v.id}><div><b>{[v.talla, v.color].filter(Boolean).join(", ") || "En existencia"}</b></div><Nivel hay={v.existencia} minimo={v.minimo} /><button type="button" className="svLink" onClick={() => setAjuste({ clase: "variante", articulo: v.id, nombre: nombreVariante(p, v), existencia: v.existencia, unidad: "pieza" })}>Ajustar</button></li>)}</ul>}
                  <button type="button" className="btn ghost" onClick={() => setEditando({ clase: "producto", valor: p })}>Editar producto</button>
                </div>
              )}
            </li>
          );
        })}</ul></section>
      ) : <Empty title="Agrega tu primer producto" agent="planificador_operaciones">Si lo preparas tú, registra antes sus insumos.</Empty>)}
      {vista === "insumos" && (catalogo.insumos.length ? (
        <section className="card"><ul className="tdLista">{catalogo.insumos.map((i) => (
          <li key={i.id}><div><b>{i.nombre}</b><span>{dinero(i.costo)} por {i.unidad}</span></div><Nivel hay={i.existencia} minimo={i.minimo} unidad={i.unidad} /><span><button type="button" className="svLink" onClick={() => setAjuste({ clase: "insumo", articulo: i.id, nombre: i.nombre, existencia: i.existencia, unidad: i.unidad })}>Ajustar</button><button type="button" className="svLink" onClick={() => setEditando({ clase: "insumo", valor: i })}>Editar</button></span></li>
        ))}</ul></section>
      ) : <Empty title="Sin insumos" agent="planificador_operaciones">Sirven para productos que preparas, como comida. Si vendes artículos terminados, no los necesitas.</Empty>)}
      {vista === "movimientos" && <Movimientos fuente={fuente} estado={estado} insumos={insumos} />}
      {editando?.clase === "producto" && <FormProducto valor={editando.valor} insumos={catalogo.insumos} fuente={fuente} hacer={hacer} onClose={() => setEditando(null)} />}
      {editando?.clase === "insumo" && <FormInsumo valor={editando.valor} fuente={fuente} hacer={hacer} onClose={() => setEditando(null)} />}
      {ajuste && <Ajuste a={ajuste} fuente={fuente} hacer={hacer} onClose={() => setAjuste(null)} />}
    </Pagina>
  );
}

function Movimientos({ fuente, estado, insumos }) {
  const [lista, setLista] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { fuente.movimientos().then((r) => setLista(r.movimientos)).catch((e) => setError(e.message)); }, [estado]);
  const { variantes } = indice(estado.catalogo);
  if (error) return <p className="configNotice" role="alert">{error}</p>;
  if (!lista) return <p className="muted" role="status">Cargando movimientos…</p>;
  if (!lista.length) return <p className="muted">Aquí verás cada entrada y salida, con quién la hizo.</p>;
  return <section className="card"><ul className="tdLista">{lista.slice(0, 60).map((m) => {
    const v = m.clase === "variante" && variantes.get(m.articulo);
    const i = m.clase === "insumo" && insumos.get(m.articulo);
    return <li key={m.id}><div><b>{v ? nombreVariante(v.producto, v) : i ? i.nombre : "Artículo retirado"}</b><span>{MOVIMIENTOS[m.tipo]}, {diaCorto(m.fecha).toLowerCase()} a las {hora(m.fecha)}{m.quien && `, ${m.quien}`}{m.motivo && `. ${m.motivo}`}</span></div><strong className={m.cantidad > 0 ? "entra" : ""}>{m.cantidad > 0 ? "+" : "−"}{cantidad(Math.abs(m.cantidad), i?.unidad)}</strong></li>;
  })}</ul></section>;
}

function Ajuste({ a, fuente, hacer, onClose }) {
  const [id] = useState(() => crypto.randomUUID());
  const [tipo, setTipo] = useState("compra");
  const enviar = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    if (await hacer(() => fuente.ajustar({ id, tipo, clase: a.clase, articulo: a.articulo, cantidad: Number(d.cantidad), motivo: d.motivo }), "Inventario actualizado.")) onClose();
  };
  return (
    <Modal titulo={a.nombre} onClose={onClose}>
      <form className="svForm" onSubmit={enviar}>
        <p className="muted tdSinMargen">Hay {cantidad(a.existencia, a.unidad)} en el registro.</p>
        <Segmentos nombre="Tipo de ajuste" valor={tipo} opciones={[["compra", "Llegó"], ["conteo", "Conté"], ["merma", "Se perdió"]]} onChange={setTipo} />
        <label className="formField"><span>{{ compra: "¿Cuánto llegó?", conteo: "¿Cuánto hay en realidad?", merma: "¿Cuánto se perdió?" }[tipo]} ({a.unidad})</span><input name="cantidad" type="number" inputMode="decimal" min="0" step={a.unidad === "pieza" ? 1 : 0.001} required autoFocus /></label>
        <label className="formField"><span>Nota opcional</span><input name="motivo" maxLength="200" /></label>
        <div className="svPie"><button className="btn primary lg">Guardar</button></div>
      </form>
    </Modal>
  );
}

const CampoPesos = (p) => <input {...CAMPO_NUMERO} step="0.01" {...p} />;
function FormInsumo({ valor, fuente, hacer, onClose }) {
  const enviar = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    if (await hacer(() => fuente.guardarInsumo({ nombre: d.nombre, unidad: d.unidad, costo: Number(d.costo), minimo: Number(d.minimo), existencia: Number(d.existencia ?? 0) }, valor?.id), "Insumo guardado.")) onClose();
  };
  return (
    <Modal titulo={valor ? "Editar insumo" : "Nuevo insumo"} onClose={onClose}>
      <form className="svForm" onSubmit={enviar}>
        <label className="formField"><span>Nombre</span><input name="nombre" required maxLength="120" defaultValue={valor?.nombre} /></label>
        <div className="svDos">
          <label className="formField"><span>Unidad</span><select name="unidad" defaultValue={valor?.unidad ?? "pieza"}>{UNIDADES.map((u) => <option key={u}>{u}</option>)}</select></label>
          <label className="formField"><span>Costo por unidad</span><CampoPesos name="costo" required defaultValue={valor ? valor.costo / 100 : ""} /></label>
          {!valor && <label className="formField"><span>Cuánto hay</span><CampoPesos name="existencia" step="0.001" defaultValue="0" /></label>}
          <label className="formField"><span>Avisar al llegar a</span><CampoPesos name="minimo" step="0.001" defaultValue={valor ? valor.minimo / 1000 : 0} /></label>
        </div>
        <div className="svPie"><button className="btn primary lg">Guardar</button></div>
      </form>
    </Modal>
  );
}

const vacia = () => ({ clave: crypto.randomUUID(), talla: "", color: "", codigo: "", precio: "", costo: "", existencia: "", minimo: "", receta: [{ insumo: "", cantidad: "" }] });
function FormProducto({ valor, insumos, fuente, hacer, onClose }) {
  const [tipo, setTipo] = useState(valor?.tipo ?? "simple");
  const [nombre, setNombre] = useState(valor?.nombre ?? "");
  const [categoria, setCategoria] = useState(valor?.categoria ?? "");
  const [filas, setFilas] = useState(() => valor?.variantes.map((v) => ({ ...v, clave: v.id, precio: v.precio / 100, costo: v.costo / 100, minimo: v.minimo / 1000, existencia: v.existencia / 1000, receta: v.receta?.map((r) => ({ insumo: r.insumo, cantidad: r.cantidad / 1000 })) })) ?? [vacia()]);
  const cambiar = (clave, datos) => setFilas((l) => l.map((f) => (f.clave === clave ? { ...f, ...datos } : f)));
  const visibles = tipo === "simple" ? filas.slice(0, 1) : filas;
  const n = (x) => Number(x) || 0;
  const enviar = async (e) => {
    e.preventDefault();
    const p = { nombre, categoria, tipo, variantes: visibles.map((f) => ({ ...(valor && f.id && { id: f.id }), talla: tipo === "simple" ? "" : f.talla, color: tipo === "variantes" ? f.color : "", codigo: f.codigo, precio: n(f.precio), costo: tipo === "receta" ? 0 : n(f.costo), minimo: n(f.minimo), existencia: Math.max(0, n(f.existencia)), ...(tipo === "receta" && { receta: f.receta.filter((r) => r.insumo && n(r.cantidad)).map((r) => ({ insumo: r.insumo, cantidad: n(r.cantidad) })) }) })) };
    if (await hacer(() => fuente.guardarProducto(p, valor?.id), "Producto guardado.")) onClose();
  };
  return (
    <Modal titulo={valor ? "Editar producto" : "Nuevo producto"} onClose={onClose}>
      <form className="svForm" onSubmit={enviar}>
        {!valor && <div className="svChips" role="radiogroup" aria-label="Tipo de producto">{Object.entries(TIPOS).map(([k, t]) => <label key={k} className={tipo === k ? "on" : ""}><input type="radio" name="tipo" checked={tipo === k} onChange={() => setTipo(k)} />{t}</label>)}</div>}
        <div className="svDos"><label className="formField"><span>Nombre</span><input value={nombre} onChange={(e) => setNombre(e.target.value)} required maxLength="120" /></label><label className="formField"><span>Categoría</span><input value={categoria} onChange={(e) => setCategoria(e.target.value)} maxLength="60" /></label></div>
        {tipo === "receta" && !insumos.length && <p className="svAlerta">Primero registra los insumos que usa este producto.</p>}
        {visibles.map((f, i) => (
          <fieldset className="tdOpcion" key={f.clave}>
            {tipo !== "simple" && visibles.length > 1 && <legend><span>{[f.talla, f.color].filter(Boolean).join(", ") || (tipo === "receta" ? `Tamaño ${i + 1}` : `Variante ${i + 1}`)}</span><button type="button" className="svIcon" aria-label="Quitar" onClick={() => setFilas((l) => l.filter((x) => x !== f))}><X size={16} /></button></legend>}
            <div className="tdCampos">
              {tipo !== "simple" && <label className="formField"><span>{tipo === "receta" ? "Tamaño (opcional)" : "Talla"}</span><input value={f.talla} onChange={(e) => cambiar(f.clave, { talla: e.target.value })} maxLength="40" /></label>}
              {tipo === "variantes" && <label className="formField"><span>Color</span><input value={f.color} onChange={(e) => cambiar(f.clave, { color: e.target.value })} maxLength="40" /></label>}
              <label className="formField"><span>Precio</span><CampoPesos value={f.precio} required onChange={(e) => cambiar(f.clave, { precio: e.target.value })} /></label>
              {tipo !== "receta" && <><label className="formField"><span>Costo</span><CampoPesos value={f.costo} onChange={(e) => cambiar(f.clave, { costo: e.target.value })} /></label>
                {!f.id && <label className="formField"><span>Cuánto hay</span><CampoPesos step="1" value={f.existencia} onChange={(e) => cambiar(f.clave, { existencia: e.target.value })} /></label>}
                <label className="formField"><span>Avisar al llegar a</span><CampoPesos step="1" value={f.minimo} onChange={(e) => cambiar(f.clave, { minimo: e.target.value })} /></label></>}
              <label className="formField"><span>Código de barras</span><input value={f.codigo} onChange={(e) => cambiar(f.clave, { codigo: e.target.value })} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} maxLength="64" /></label>
            </div>
            {tipo === "receta" && f.receta.map((r, k) => {
              const poner = (d) => cambiar(f.clave, { receta: f.receta.map((x, y) => (y === k ? { ...x, ...d } : x)) });
              return <div className="tdReceta" key={k}><select aria-label="Insumo" value={r.insumo} onChange={(e) => poner({ insumo: e.target.value })}><option value="">Elige un insumo</option>{insumos.map((x) => <option key={x.id} value={x.id}>{x.nombre} ({x.unidad})</option>)}</select><CampoPesos aria-label="Cantidad" step="0.001" placeholder="Cantidad" value={r.cantidad} onChange={(e) => poner({ cantidad: e.target.value })} /><button type="button" className="svIcon" aria-label="Quitar insumo" onClick={() => cambiar(f.clave, { receta: f.receta.filter((_, y) => y !== k) })}><X size={16} /></button></div>;
            })}
            {tipo === "receta" && <button type="button" className="svLink" onClick={() => cambiar(f.clave, { receta: [...f.receta, { insumo: "", cantidad: "" }] })}>Agregar insumo</button>}
          </fieldset>
        ))}
        {tipo !== "simple" && <button type="button" className="btn ghost" onClick={() => setFilas((l) => [...l, { ...vacia(), precio: l.at(-1)?.precio ?? "", costo: l.at(-1)?.costo ?? "", minimo: l.at(-1)?.minimo ?? "", receta: l.at(-1)?.receta?.map((r) => ({ ...r })) ?? vacia().receta }])}><Plus size={16} />{tipo === "receta" ? "Agregar tamaño" : "Agregar talla o color"}</button>}
        {valor && <div><ConfirmButton question="¿Retirar del catálogo?" onConfirm={async () => { if (await hacer(() => fuente.borrarProducto(valor.id), "Producto retirado. Sus ventas se conservan.")) onClose(); }}>Retirar producto</ConfirmButton></div>}
        <div className="svPie"><button className="btn primary lg">Guardar producto</button></div>
      </form>
    </Modal>
  );
}
