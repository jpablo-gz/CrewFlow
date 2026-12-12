import { useEffect, useRef, useState } from "react";
import { Square, Volume2 } from "lucide-react";
import { explicacion } from "../lib/guion.js";
import { callar, decir, puedeHablar } from "../lib/voz.js";

// Explica en voz alta qué se va a hacer en la misión `m` o en qué terminó.
export default function Escuchar({ m }) {
  const [hablando, setHablando] = useState(false);
  const mio = useRef(false);
  useEffect(() => () => { if (mio.current) callar(); }, []);
  if (!puedeHablar || !m?.plan) return null;

  const alternar = async () => {
    if (mio.current) return callar();
    mio.current = true;
    setHablando(true);
    await decir(explicacion(m));
    mio.current = false;
    setHablando(false);
  };
  return (
    <button type="button" className="btn ghost sm" onClick={alternar}>
      {hablando ? <Square size={11} fill="currentColor" aria-hidden="true" /> : <Volume2 size={15} aria-hidden="true" />}
      {hablando ? "Detener" : "Escuchar"}
    </button>
  );
}
