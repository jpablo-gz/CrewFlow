import { useState } from "react";
import { copiar, enlace, ES_INSTAGRAM, SALUDO } from "../contacto.js";

/** Abre el chat con el mensaje. Es un enlace normal: el navegador no lo bloquea como ventana emergente. */
export default function BotonMensaje({ mensaje = SALUDO, className, children = "Mándanos mensaje" }) {
  const [copiado, setCopiado] = useState(null);
  return (
    <>
      <a className={className} href={enlace(mensaje)} target="_blank" rel="noreferrer" onClick={() => ES_INSTAGRAM && setCopiado({ mensaje, ok: copiar(mensaje) })}>{children}</a>
      <span className="avisoCopia" role="status">{copiado?.mensaje === mensaje && (copiado.ok ? "Mensaje copiado: solo pégalo en el chat" : <>No se pudo copiar. Selecciona este texto y pégalo en el chat: <b>{mensaje}</b></>)}</span>
    </>
  );
}
