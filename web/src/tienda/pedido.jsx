// Catálogo público: el cliente arma su pedido y lo manda por WhatsApp. No guarda datos suyos.
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { Minus, Plus, Send } from "lucide-react";
import { COLORS } from "../lib/agents.js";
import { dinero, plural } from "./comun.jsx";
import "../styles.css";
import "../account.css";
import "../sales.css";
import "./tienda.css";

const TONOS = Object.values(COLORS);
const codigo = new URLSearchParams(location.search).get("t") ?? "";
const opcion = (v) => [v.talla, v.color].filter(Boolean).join(", ");

function Pedido() {
  const [tienda, setTienda] = useState(null);
  const [error, setError] = useState("");
  const [items, setItems] = useState({});
  useEffect(() => {
    fetch(`/api/publico/${encodeURIComponent(codigo)}`).then(async (r) => {
      const d = await r.json();
      if (!r.ok) throw new Error(d.message);
      document.title = `Pedido a ${d.nombre}`;
      setTienda(d);
    }).catch((e) => setError(e.message && !/fetch|JSON/i.test(e.message) ? e.message : "No pudimos abrir la tienda. Revisa tu conexión e intenta de nuevo."));
  }, []);
  if (error) return <main className="authPage"><section className="authCard"><h1>No disponible</h1><p role="alert">{error}</p></section></main>;
  if (!tienda) return <main className="authPage" role="status">Abriendo la tienda…</main>;
  const todas = tienda.productos.flatMap((p) => p.variantes.map((v) => ({ ...v, nombre: opcion(v) ? `${p.nombre} (${opcion(v)})` : p.nombre })));
  const elegidas = todas.filter((v) => items[v.id]);
  const total = elegidas.reduce((a, v) => a + v.precio * items[v.id], 0);
  const n = elegidas.reduce((a, v) => a + items[v.id], 0);
  const poner = (id, x) => setItems((m) => ({ ...m, [id]: Math.max(0, Math.min(99, x)) }));
  const texto = `Hola, quiero pedir en ${tienda.nombre}:\n${elegidas.map((v) => `• ${items[v.id]} ${v.nombre}: ${dinero(v.precio * items[v.id])}`).join("\n")}\nTotal: ${dinero(total)}\n\nPara la tienda: ${location.origin}/tienda.html#pedido=${elegidas.map((v) => `${v.id}.${items[v.id]}`).join(",")}`;
  const categorias = Map.groupBy(tienda.productos, (p) => p.categoria);
  return (
    <main className="sales tdPublico">
      <header><h1>{tienda.nombre}</h1><p>Elige lo que quieres y envía tu pedido por WhatsApp. La tienda te confirma entrega y pago.</p></header>
      {!tienda.productos.length && <p className="muted">Todavía no hay productos.</p>}
      {[...categorias].map(([c, productos]) => (
        <section className="card" key={c}>
          {(c || categorias.size > 1) && <h2>{c || "Otros"}</h2>}
          <ul className="tdLista">{productos.map((p) => {
            const tono = TONOS[tienda.productos.indexOf(p) % TONOS.length];
            return p.variantes.map((v, i) => (
              <li key={v.id} className={v.hay ? "" : "deshecha"} style={{ "--c": tono }}>
                <span className="svLetra" aria-hidden="true" style={{ visibility: i ? "hidden" : undefined }}>{p.nombre.trim().charAt(0).toUpperCase()}</span>
                <div><b>{i ? opcion(v) : [p.nombre, opcion(v)].filter(Boolean).join(", ")}</b><span>{dinero(v.precio)}</span></div>
                {!v.hay ? <span className="status">Agotado</span> : items[v.id] ? (
                  <div className="svPasos" role="group" aria-label={`Cantidad de ${p.nombre} ${opcion(v)}`}><button type="button" aria-label="Uno menos" onClick={() => poner(v.id, items[v.id] - 1)}><Minus size={16} /></button><output>{items[v.id]}</output><button type="button" aria-label="Uno más" onClick={() => poner(v.id, items[v.id] + 1)}><Plus size={16} /></button></div>
                ) : <button type="button" className="btn ghost sm" aria-label={`Agregar ${p.nombre} ${opcion(v)}`} onClick={() => poner(v.id, 1)}><Plus size={15} />Agregar</button>}
              </li>
            ));
          })}</ul>
        </section>
      ))}
      {n > 0 && <div className="tdEnviar"><a className="btn primary lg" href={`https://wa.me/${tienda.telefono}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer"><Send size={17} />Pedir {plural(n, "artículo", "artículos")}, {dinero(total)}</a></div>}
      <footer className="muted">Con CrewFlow</footer>
    </main>
  );
}
createRoot(document.getElementById("root")).render(<Pedido />);
