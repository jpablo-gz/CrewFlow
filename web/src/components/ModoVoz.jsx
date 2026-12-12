import { useEffect, useEffectEvent, useRef, useState } from "react";
import { AgentIcon } from "./ui.jsx";
import { avisoDeVoz, callar, platicar } from "../lib/voz.js";

const ESTADO = { pensando: "Pensando", hablando: "Hablando", escucho: "Te escucho", confirma: "¿Le doy?", espera: "¿Le doy?" };

// Modo de voz: se habla con el Contratista sin transcripción en pantalla. Solo un sí (o el botón) lanza la misión.
export default function ModoVoz({ onLanzar, onCerrar }) {
  const ref = useRef(null);
  const entendido = useRef("");
  const terminado = useRef(false);
  const [fase, setFase] = useState("pensando");
  const [confirma, setConfirma] = useState(false);

  const terminar = (lanzar, aviso = "") => {
    if (terminado.current) return;
    terminado.current = true;
    callar();
    if (lanzar) onLanzar(entendido.current);
    else onCerrar(entendido.current, aviso);
  };
  const alTerminar = useEffectEvent(terminar);

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    platicar({
      onFase: setFase,
      onConfirma: setConfirma,
      onTexto: (texto) => { entendido.current = texto.slice(0, 2000); },
    }).then((si) => si && alTerminar(true), (error) => alTerminar(false, avisoDeVoz(error)));
    return () => {
      callar();
      dialog.close();
    };
  }, []);

  return (
    <dialog ref={ref} className="modoVoz" aria-label="Hablar con el Contratista" onCancel={(e) => { e.preventDefault(); terminar(false); }}>
      <div className={`vozCara ${fase}`}><AgentIcon id="contratista" size={168} alt="" /></div>
      <p role="status">{ESTADO[fase]}</p>
      <footer>
        <button type="button" className="btn ghost" onClick={() => terminar(false)}>Cerrar</button>
        {confirma && <button type="button" className="btn primary" onClick={() => terminar(true)}>Sí, dale</button>}
      </footer>
    </dialog>
  );
}
