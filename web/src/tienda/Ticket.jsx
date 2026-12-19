import { useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Printer, Send } from "lucide-react";
import { METODOS_TODOS } from "../../../src/importar.mjs";
import { cantidad, dinero, hora } from "./comun.jsx";

export const porWhatsApp = (texto) => `https://wa.me/?text=${encodeURIComponent(texto)}`;
/** Enviar o imprimir un ticket, recién cobrado o desde el historial. */
export function Ticket({ venta, negocio, demo }) {
  const [papel, setPapel] = useState(false);
  const texto = `${negocio}\n${venta.lineas.map((l) => `${cantidad(l.cantidad)} ${l.nombre}: ${dinero(l.importe)}`).join("\n")}${venta.descuento > 0 ? `\nDescuento: −${dinero(venta.descuento)}` : ""}\nTotal: ${dinero(venta.total)}\nGracias por tu compra.`;
  const imprimir = () => {
    flushSync(() => setPapel(true));
    addEventListener("afterprint", () => setPapel(false), { once: true });
    print();
  };
  return (
    <div className="svHechaBtns">
      <a className="btn ghost" href={porWhatsApp(texto)} target="_blank" rel="noreferrer"><Send size={16} /> WhatsApp</a>
      {!demo && <button type="button" className="btn ghost" onClick={imprimir}><Printer size={16} /> Imprimir</button>}
      {papel && createPortal(
        <div className="svImpreso"><h1>{negocio}</h1><p>{new Date(venta.fecha).toLocaleDateString("es-MX")}, {hora(venta.fecha)}</p><table><tbody>{venta.lineas.map((l, i) => <tr key={i}><td>{cantidad(l.cantidad)}× {l.nombre}</td><td>{dinero(l.importe)}</td></tr>)}{venta.descuento > 0 && <tr><td>Descuento</td><td>−{dinero(venta.descuento)}</td></tr>}<tr className="total"><td>Total</td><td>{dinero(venta.total)}</td></tr><tr><td>{METODOS_TODOS[venta.metodo]}</td><td /></tr></tbody></table><p>Gracias por tu compra</p><small>Comprobante sin validez fiscal</small></div>, document.body)}
    </div>
  );
}
