import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Camera, Download, FileUp } from "lucide-react";
import { indice, nombreVariante } from "../../../src/comercio.mjs";
import { analizar, armarVentas, CAMPOS, compararProductos, faltan, leerProductos, leerVentas, MAX_FILAS, METODOS_TODOS, ordenFechas, reconocer } from "../../../src/importar.mjs";
import { ConfirmButton } from "../components/sales/common.jsx";
import GesturePortrait from "../components/GesturePortrait.jsx";
import { archivosEjemplo } from "./demo.js";
import { reducirFoto } from "./datos.js";
import { leerArchivo } from "./lector.js";
import { cantidad, dinero, diaLargo, Pagina, plural, Segmentos } from "./comun.jsx";

const PLANTILLAS = {
  ventas: "Fecha,Folio,Producto,Talla,Color,Cantidad,Precio,Total,Forma de pago\n",
  productos: "Producto,Categoría,Talla,Color,Código,Precio,Costo,Existencias,Mínimo\n",
};
const celda = (v) => (v == null ? "" : v instanceof Date ? v.toISOString().slice(0, 16).replace("T", " ") : String(v));

export default function Importar({ estado, fuente, hacer, demo, ir, verPeriodo }) {
  const [archivo, setArchivo] = useState(null); // { nombre, tablas, datos, mapa, orden }
  const [error, setError] = useState("");
  const [leyendo, setLeyendo] = useState(false);
  const [lista, setLista] = useState(null);

  const abrir = async (f) => {
    setError("");
    setLeyendo(true);
    try {
      const tablas = await leerArchivo(f);
      const datos = analizar(tablas);
      if (!datos.filas.length) throw new Error("El archivo tiene encabezados, pero ninguna fila con datos.");
      if (datos.filas.length > MAX_FILAS) throw new Error(`El archivo trae ${datos.filas.length.toLocaleString("es-MX")} filas. Expórtalo en partes de hasta ${MAX_FILAS.toLocaleString("es-MX")}, por ejemplo mes por mes.`);
      setArchivo({ nombre: f.name, tablas, datos });
    } catch (e) {
      setError(e.message);
    } finally {
      setLeyendo(false);
    }
  };
  /** Foto o dictado: la IA solo lo pasa a una tabla; se revisa igual que un archivo. */
  const leerNotas = async (nombre, pedir) => {
    setError("");
    setLeyendo(true);
    try {
      const d = new Date();
      const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const { filas } = await fuente.leerNotas({ ...(await pedir()), hoy });
      // Lo dictado lleva la hora: dos ventas iguales el mismo día son dos ventas. Una foto repetida sí se reconoce.
      const hora = nombre === "Ventas dictadas" ? ` ${d.toTimeString().slice(0, 8)}` : "";
      const tablas = [{ nombre: "", filas: filas.map((f, i) => (i && f[0] === hoy ? [hoy + hora, ...f.slice(1)] : f)) }];
      setArchivo({ nombre, tablas, datos: analizar(tablas, "ventas") });
    } catch (e) {
      setError(e.message);
    } finally {
      setLeyendo(false);
    }
  };
  const cerrar = () => { setArchivo(null); setLista(null); scrollTo(0, 0); };
  const terminar = (r) => { setArchivo(null); setLista(r); scrollTo(0, 0); };
  const deshacer = async (id) => { if (await hacer(() => fuente.deshacer(id), "Importación deshecha. Todo volvió a como estaba.")) setLista(null); };
  return (
    <Pagina titulo="Importar" sub="Trae tus ventas o productos desde Excel u otro punto de venta." acciones={archivo && <button type="button" className="btn ghost" onClick={cerrar}><ArrowLeft size={16} />Elegir otro archivo</button>}>
      {archivo ? <Revision key={archivo.nombre} archivo={archivo} estado={estado} fuente={fuente} hacer={hacer} onListo={terminar} /> : (
        <>
          {lista ? (
            <section className="card tdListo" role="status">
              <GesturePortrait id="planificador_operaciones" size={104} introduce alt="" />
              <div><h2>{lista.titulo}</h2><p>{lista.detalle}</p>
                <div className="svChips"><button type="button" className="btn primary" onClick={() => (lista.desde ? verPeriodo(lista.desde, lista.hasta) : ir("inventario"))}>{lista.desde ? "Ver estas ventas" : "Ver inventario"}</button><button type="button" className="btn ghost" onClick={() => setLista(null)}>Importar otro archivo</button></div>
              </div>
            </section>
          ) : <Elegir abrir={abrir} leyendo={leyendo} error={error} demo={demo} estado={estado} leerNotas={leerNotas} />}
          {estado.importaciones.length > 0 && (
            <section className="card">
              <h2>Archivos importados</h2>
              <ul className="tdLista">{estado.importaciones.map((i) => (
                <li key={i.id} className={i.deshecha ? "deshecha" : ""}><div><b>{i.archivo || "Archivo sin nombre"}</b><span>{i.tipo === "ventas" ? `${plural(i.cuantos, "venta", "ventas")}, ${dinero(i.total)}` : plural(i.cuantos, "producto", "productos")}, {diaLargo(i.fecha)}</span></div>{i.deshecha ? <span className="status">Deshecha</span> : <ConfirmButton question="¿Deshacer?" onConfirm={() => deshacer(i.id)}>Deshacer</ConfirmButton>}</li>
              ))}</ul>
            </section>
          )}
        </>
      )}
    </Pagina>
  );
}

function Elegir({ abrir, leyendo, error, demo, estado, leerNotas }) {
  const [dictado, setDictado] = useState("");
  const [encima, setEncima] = useState(false);
  const soltar = (e) => { e.preventDefault(); setEncima(false); const f = e.dataTransfer.files[0]; if (f) void abrir(f); };
  return (
    <>
    <section className="card">
      <label className={`tdSoltar ${encima ? "encima" : ""}`} onDragOver={(e) => { e.preventDefault(); setEncima(true); }} onDragLeave={() => setEncima(false)} onDrop={soltar}>
        <FileUp size={28} aria-hidden="true" />
        <b>{leyendo ? "Leyendo el archivo…" : "Elige o arrastra tu archivo"}</b>
        <span>Excel (.xlsx) o CSV. Reconocemos las columnas y revisas todo antes de guardar.</span>
        <input type="file" accept=".xlsx,.csv,.txt,.tsv,.xls" disabled={leyendo} onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) void abrir(f); }} />
      </label>
      {error && <p className="configNotice tdArriba" role="alert">{error}</p>}
      {demo ? (
        <div className="tdPlantillas"><span>Prueba con un ejemplo:</span>{archivosEjemplo(estado).map((f) => <button type="button" className="btn ghost" key={f.name} disabled={leyendo} onClick={() => abrir(f)}>{f.name}</button>)}</div>
      ) : (
        <div className="tdPlantillas"><span>¿Lo llevas en libreta? Usa una plantilla:</span>{Object.entries(PLANTILLAS).map(([t, csv]) => <a className="btn ghost" key={t} download={`plantilla-${t}.csv`} href={`data:text/csv;charset=utf-8,${encodeURIComponent(`\ufeff${csv}`)}`}><Download size={15} />{t === "ventas" ? "Ventas" : "Productos"}</a>)}</div>
      )}
    </section>
    <section className="card">
      <div className="secHead"><h2>¿Lo tienes en papel?</h2>{estado.ia.lectura && <label className="btn ghost tdFoto"><Camera size={16} />Tomar o elegir foto<input type="file" accept="image/*" disabled={leyendo} onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) void leerNotas(f.name || "Foto", async () => ({ imagen: await reducirFoto(f) })); }} /></label>}</div>
      {estado.ia.lectura ? (
        <form onSubmit={(e) => { e.preventDefault(); if (dictado.trim()) void leerNotas("Ventas dictadas", async () => ({ texto: dictado })); }}>
          <label className="formField"><span>Escribe o dicta tus ventas</span><textarea rows="3" maxLength="4000" value={dictado} onChange={(e) => setDictado(e.target.value)} placeholder="Dos gorras negras a 350 y un llavero a 69, en efectivo" /></label>
          <p className="svNota">En el celular, toca el micrófono del teclado para dictar. Revisas todo antes de guardar.</p>
          <button className="btn primary" disabled={leyendo || !dictado.trim()}>{leyendo ? "Leyendo…" : "Leer ventas"}</button>
        </form>
      ) : <p className="svNota tdSinMargen">{demo ? "Con la IA conectada, toma una foto de tu libreta o dicta tus ventas y CrewFlow las pasa a una tabla para que las revises." : estado.ia.activa ? "Con el plan con más IA puedes tomar una foto de tu libreta o dictar tus ventas." : "Tomar una foto de tu libreta o dictar tus ventas se activa al conectar la clave de IA en el servidor."}</p>}
    </section>
    </>
  );
}

function Revision({ archivo, estado, fuente, hacer, onListo }) {
  const [tipo, setTipo] = useState(archivo.datos.tipo);
  const [datos, setDatos] = useState(archivo.datos);
  const [mapa, setMapa] = useState(archivo.datos.mapa);
  const faltantes = faltan(tipo, mapa);
  const cambiarTipo = (t) => { const d = analizar(archivo.tablas, t); setTipo(t); setDatos(d); setMapa(d.mapa); };
  const ejemplo = (col) => celda(datos.filas.find((f) => celda(f.c[col]))?.c[col]).slice(0, 26);
  const comun = { archivo: archivo.nombre, datos: useMemo(() => ({ filas: datos.filas, mapa }), [datos, mapa]), estado, fuente, hacer, onListo };
  return (
    <>
      <section className="card">
        <div className="secHead"><h2>{archivo.nombre}</h2><Segmentos nombre="Qué contiene el archivo" valor={tipo} opciones={[["ventas", "Son ventas"], ["productos", "Son productos"]]} onChange={cambiarTipo} /></div>
        {faltantes.length > 0 && <p className="configNotice tdSinMargen" role="alert">{faltantes.includes("fecha") ? "No encontramos la fecha de cada venta. Elige la columna o exporta el reporte con detalle por venta." : `Elige qué columna tiene: ${faltantes.map((c) => CAMPOS[tipo][c][0].toLowerCase()).join(", ")}.`}</p>}
        <details className="svOpcional" key={tipo} open={faltantes.length > 0}>
          <summary>{plural(Object.keys(mapa).length, "columna reconocida", "columnas reconocidas")}. Revisar</summary>
          <div className="tdCampos tdColumnas">{Object.entries(CAMPOS[tipo]).map(([campo, [nombre, obligatorio]]) => (
            <label className="formField" key={campo}><span>{nombre}{obligatorio && " *"}</span>
              <select value={mapa[campo] ?? ""} onChange={(e) => setMapa(({ [campo]: _, ...m }) => (e.target.value === "" ? m : { ...Object.fromEntries(Object.entries(m).filter(([, c]) => c !== Number(e.target.value))), [campo]: Number(e.target.value) }))}><option value="">No viene</option>{datos.encabezado.map((h, i) => <option key={i} value={i}>{h || `Columna ${i + 1}`}</option>)}</select>
              <small className="muted">{mapa[campo] == null ? "\u00a0" : `Ej. ${ejemplo(mapa[campo]) || "vacío"}`}</small></label>
          ))}</div>
        </details>
      </section>
      {faltantes.length === 0 && (tipo === "ventas" ? <RevisarVentas {...comun} /> : <RevisarProductos {...comun} />)}
    </>
  );
}

const Omitidas = ({ filas }) => filas.length > 0 && (
  <details className="svOpcional"><summary>{plural(filas.length, "fila se omite", "filas se omiten")}. Ver por qué</summary>
    <ul className="tdLista">{filas.slice(0, 100).map((o) => <li key={o.n}><div><b>{o.motivo}</b><span>Fila {o.n}{o.texto && `: ${o.texto}`}</span></div></li>)}</ul>
    {filas.length > 100 && <p className="svNota">Y {(filas.length - 100).toLocaleString("es-MX")} más.</p>}
  </details>
);

function RevisarVentas({ archivo, datos, estado, fuente, hacer, onListo }) {
  // Se fija al abrir el archivo: si la tienda se actualiza a la mitad, la revisión no cambia bajo tus ojos.
  const [catalogo] = useState(estado.catalogo);
  const fechas = useMemo(() => ordenFechas(datos.filas.map((f) => f.c[datos.mapa.fecha])), [datos]);
  const [ordenElegido, setOrden] = useState(null);
  const orden = ordenElegido ?? fechas.orden;
  const leido = useMemo(() => leerVentas(datos, catalogo, { orden }), [datos, catalogo, orden]);
  const [revision, setRevision] = useState(null);
  const [decisiones, setDecisiones] = useState({});
  const [modo, setModo] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const id = useRef(crypto.randomUUID());
  const { ventas, omitidas, desconocidos } = leido;
  const [hasta, desde] = [ventas[0]?.fecha, ventas.at(-1)?.fecha];
  useEffect(() => {
    let vivo = true;
    setRevision(null);
    if (ventas.length) fuente.revisar(ventas.map((v) => v.clave), desde, hasta).then((r) => vivo && setRevision({ ...r, repetidas: new Set(r.repetidas) })).catch((e) => vivo && setRevision({ error: e.message }));
    return () => { vivo = false; };
  }, [leido]);

  const opciones = useMemo(() => [...indice(catalogo).variantes.values()].map((v) => [v.id, nombreVariante(v.producto, v)]).sort((a, b) => a[1].localeCompare(b[1])), [catalogo]);
  const nombres = new Map(opciones);
  if (!ventas.length) return <section className="card"><h2>No encontramos ventas para importar</h2><Omitidas filas={omitidas} /></section>;
  const repetidas = revision?.repetidas ?? new Set();
  const nuevas = ventas.filter((v) => !repetidas.has(v.clave));
  const total = nuevas.reduce((a, v) => a + v.total, 0);
  // Un archivo con más de ocho días suele ser historial, no las ventas recientes.
  const descontar = (modo ?? (Date.now() - Date.parse(desde) > 8 * 86400000 ? "historial" : "nuevas")) === "nuevas";
  const importar = async () => {
    setOcupado(true);
    const cuerpo = { id: id.current, archivo, descontar, ...armarVentas(leido, decisiones, repetidas) };
    const r = await hacer(() => fuente.importarVentas(cuerpo));
    setOcupado(false);
    if (r) onListo({ titulo: `${plural(nuevas.length, "venta importada", "ventas importadas")} por ${dinero(total)}`, detalle: descontar ? "Ya se descontaron del inventario. Si algo no cuadra, puedes deshacerlo aquí abajo." : "Entraron como historial, sin mover tu inventario. Si algo no cuadra, puedes deshacerlo aquí abajo.", desde: nuevas.at(-1).fecha, hasta: nuevas[0].fecha });
  };
  return (
    <>
      {fechas.duda && (
        <section className="card tdDuda"><div><h2>¿Cómo vienen las fechas?</h2><p>«{celda(datos.filas.find((f) => /\d/.test(celda(f.c[datos.mapa.fecha])))?.c[datos.mapa.fecha])}» puede leerse de dos formas. La primera venta quedaría el {diaLargo(desde)}.</p></div><Segmentos nombre="Orden de las fechas" valor={orden} opciones={[["dma", "Día/mes"], ["mda", "Mes/día"]]} onChange={setOrden} /></section>
      )}
      {desconocidos.length > 0 && (
        <section className="card">
          <div className="secHead"><h2>{plural(desconocidos.length, "producto no está", "productos no están")} en tu catálogo</h2><button type="button" className="btn ghost" onClick={() => setDecisiones(Object.fromEntries(desconocidos.map((d) => [d.id, "crear"])))}>Crear {desconocidos.length === 1 ? "el producto" : "todos"}</button></div>
          <p className="svNota">Sus ventas cuentan en tus totales de cualquier forma. Elige si quieres crearlos o unirlos a uno que ya tienes.</p>
          <ul className="tdLista tdDecidir">{desconocidos.slice(0, 200).map((d) => (
            <li key={d.id}><div><b>{d.nombre}</b><span>{plural(d.veces, "vez", "veces")}, {dinero(d.precio)}</span></div>
              <select aria-label={`Qué hacer con ${d.nombre}`} value={decisiones[d.id] ?? "registrar"} onChange={(e) => setDecisiones((x) => ({ ...x, [d.id]: e.target.value }))}>
                <option value="registrar">Solo registrar la venta</option><option value="crear">Crear producto</option>
                {d.parecida && <optgroup label="Se parece a"><option value={d.parecida}>{nombres.get(d.parecida)}</option></optgroup>}
                <optgroup label="Es este producto">{opciones.filter(([v]) => v !== d.parecida).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</optgroup>
              </select></li>
          ))}</ul>
        </section>
      )}
      <section className="card">
        <h2>¿Qué son estas ventas?</h2>
        <div className="tdModos" role="radiogroup" aria-label="Efecto en el inventario">{[["nuevas", "Ventas recientes", "Se descuentan del inventario. Úsalo si sigues cobrando en otro sistema."], ["historial", "Historial", "Solo para tus reportes y compras sugeridas. El inventario no se mueve."]].map(([k, t, d]) => (
          <label key={k} className={(k === "nuevas") === descontar ? "on" : ""}><input type="radio" name="modo" checked={(k === "nuevas") === descontar} onChange={() => setModo(k)} /><b>{t}</b><span>{d}</span></label>
        ))}</div>
      </section>
      <section className="card">
        <div className="secHead"><h2>Revisa antes de guardar</h2><span className="muted">{diaLargo(desde) === diaLargo(hasta) ? diaLargo(desde) : `Del ${diaLargo(desde)} al ${diaLargo(hasta)}`}</span></div>
        <div className="svKpis"><div><span>Por importar</span><b>{nuevas.length.toLocaleString("es-MX")}</b></div><div><span>Total</span><b>{dinero(total)}</b></div><div><span>Ya importadas</span><b>{revision ? repetidas.size.toLocaleString("es-MX") : "…"}</b></div></div>
        {revision?.error && <p className="configNotice" role="alert">{revision.error}</p>}
        {revision?.enCaja > 0 && <p className="svAlerta">En esas fechas ya cobraste {plural(revision.enCaja, "venta", "ventas")} en CrewFlow. Revisa que el archivo no traiga las mismas.</p>}
        <ul className="tdLista">{nuevas.slice(0, 12).map((v) => <li key={v.clave}><div><b>{v.lineas.map((l) => `${cantidad(l.cantidad)}× ${l.nombre}`).join(", ")}</b><span>{diaLargo(v.fecha)}, {METODOS_TODOS[v.metodo].toLowerCase()}{v.folio && `, folio ${v.folio}`}</span></div>{v.lineas.some((l) => !l.variante) && <span className="status waiting">Sin catálogo</span>}<strong>{dinero(v.total)}</strong></li>)}</ul>
        {nuevas.length > 12 && <p className="svNota">Y {(nuevas.length - 12).toLocaleString("es-MX")} más.</p>}
        <Omitidas filas={omitidas} />
        <div className="tdGuardar"><button type="button" className="btn primary lg" disabled={ocupado || !revision || !!revision.error || !nuevas.length} onClick={importar}>{ocupado ? "Guardando…" : !revision ? "Buscando repetidas…" : nuevas.length ? `Importar ${plural(nuevas.length, "venta", "ventas")}` : "Todo ya estaba importado"}</button></div>
      </section>
    </>
  );
}

const CAMBIO = { precio: ["Precio", dinero], costo: ["Costo", dinero], existencia: ["Hay", cantidad], minimo: ["Mínimo", cantidad], codigo: ["Código", (x) => x || "sin código"] };
function RevisarProductos({ archivo, datos, estado, fuente, hacer, onListo }) {
  const [catalogo] = useState(estado.catalogo);
  const [ocupado, setOcupado] = useState(false);
  const id = useRef(crypto.randomUUID());
  const leido = useMemo(() => leerProductos(datos), [datos]);
  const r = useMemo(() => compararProductos(leido.filas, catalogo), [leido, catalogo]);
  const nuevos = [...r.nuevos.flatMap((p) => p.variantes.map((v) => ({ nombre: nombreVariante(p, v), ...v }))), ...r.agregadas.map((a) => ({ ...a.variante, nombre: a.nombre }))];
  const omitidas = [...leido.omitidas, ...r.omitidas].sort((a, b) => a.n - b.n);
  const cuantos = r.nuevos.length + r.agregadas.length + r.cambios.length;
  const importar = async () => {
    setOcupado(true);
    const ok = await hacer(() => fuente.importarProductos({ id: id.current, archivo, filas: leido.filas }));
    setOcupado(false);
    if (ok) onListo({ titulo: "Tu catálogo está al día", detalle: `${plural(nuevos.length, "artículo nuevo", "artículos nuevos")} y ${plural(r.cambios.length, "actualizado", "actualizados")}. Si algo no cuadra, puedes deshacerlo aquí abajo.` });
  };
  return (
    <section className="card">
      <div className="secHead"><h2>Revisa antes de guardar</h2></div>
      <div className="svKpis"><div><span>Nuevos</span><b>{nuevos.length.toLocaleString("es-MX")}</b></div><div><span>Cambian</span><b>{r.cambios.length.toLocaleString("es-MX")}</b></div><div><span>Sin cambios</span><b>{r.iguales.toLocaleString("es-MX")}</b></div></div>
      {r.cambios.length > 0 && <><h3 className="sub">Cambian</h3><ul className="tdLista">{r.cambios.slice(0, 60).map((c) => <li key={c.variante}><div><b>{c.nombre}</b><span>{Object.keys(c.despues).map((k) => `${CAMBIO[k][0]}: ${CAMBIO[k][1](c.antes[k])} → ${CAMBIO[k][1](c.despues[k])}`).join(" · ")}</span></div></li>)}</ul>{r.cambios.length > 60 && <p className="svNota">Y {r.cambios.length - 60} más.</p>}</>}
      {nuevos.length > 0 && <><h3 className="sub">Nuevos</h3><ul className="tdLista">{nuevos.slice(0, 60).map((v, i) => <li key={i}><div><b>{v.nombre}</b><span>{v.costo ? `Costo ${dinero(v.costo)}` : "Sin costo"}, hay {cantidad(v.existencia)}</span></div><strong>{dinero(v.precio)}</strong></li>)}</ul>{nuevos.length > 60 && <p className="svNota">Y {nuevos.length - 60} más.</p>}</>}
      <Omitidas filas={omitidas} />
      <div className="tdGuardar"><button type="button" className="btn primary lg" disabled={ocupado || !cuantos} onClick={importar}>{ocupado ? "Guardando…" : cuantos ? "Guardar en mi catálogo" : "No hay nada que cambiar"}</button></div>
    </section>
  );
}
