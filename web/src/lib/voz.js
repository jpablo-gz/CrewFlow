// Voz del Contratista con lo que ya trae el navegador: speechSynthesis para hablar y SpeechRecognition para oír.
import { confirmacion, mejorVoz, respuesta } from "./guion.js";

const synth = globalThis.speechSynthesis;
const Reconocimiento = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
export const puedeHablar = !!synth;
export const puedeOir = !!Reconocimiento;
synth?.getVoices(); // Las voces cargan aparte: se piden desde ahora.

let turno = 0; // Cambia al callar: lo que venía de un turno anterior se detiene.
let corta = null; // Termina la espera, la frase o la escucha en curso.
let ocupado = false; // Habla alguien que no cede el lugar (modo de voz o Escuchar).
let actual = null; // Chrome descarta la frase (y su onend) si nadie guarda la referencia.

export function callar() {
  turno++;
  ocupado = false;
  corta?.();
  synth?.cancel();
}
// Algunos navegadores siguen hablando después de recargar la página.
globalThis.addEventListener?.("pagehide", callar);

// Un paso que se puede cortar: resuelve null si lo cortan. `hacer` recibe fin(valor, error) y devuelve su limpieza.
const paso = (hacer) => new Promise((resolve, reject) => {
  let limpiar;
  let vivo = true;
  const fin = (valor, error) => {
    if (!vivo) return;
    vivo = false;
    corta = null;
    limpiar?.();
    if (error) reject(error);
    else resolve(valor);
  };
  corta = () => fin(null);
  limpiar = hacer(fin);
});

const pausa = (ms) => paso((fin) => {
  const reloj = setTimeout(fin, ms);
  return () => clearTimeout(reloj);
});

const voces = () => paso((fin) => {
  const lista = () => fin(synth.getVoices());
  const reloj = setTimeout(lista, synth.getVoices().length ? 0 : 1000);
  synth.addEventListener?.("voiceschanged", lista);
  return () => {
    clearTimeout(reloj);
    synth.removeEventListener?.("voiceschanged", lista);
  };
});

const pronunciar = (frase, voz, onInicio) => paso((fin) => {
  const u = (actual = new SpeechSynthesisUtterance(frase));
  if (voz) u.voice = voz;
  u.lang = voz?.lang || "es-MX";
  u.onstart = () => onInicio?.();
  u.onend = u.onerror = () => fin(true);
  // onend a veces nunca llega: también termina si ya no suena nada o si tarda demasiado.
  const inicio = Date.now();
  const reloj = setInterval(() => {
    const va = Date.now() - inicio;
    if (va > 5000 + frase.length * 110) {
      fin(true);
      synth.cancel();
    } else if (va > 1500 && !synth.speaking && !synth.pending) fin(true);
  }, 250);
  synth.speak(u);
  return () => {
    clearInterval(reloj);
    u.onstart = u.onend = u.onerror = null;
  };
});

// Dice las frases una por una (Chrome corta las largas). false si la callaron. Con `cede` no interrumpe a quien ya habla.
export async function decir(frases, { onInicio, cede = false } = {}) {
  if (cede && ocupado) return false;
  callar();
  if (!synth) return true;
  const mio = turno;
  ocupado = !cede;
  await pausa(100); // Chrome pierde una frase pegada a cancel().
  const voz = mio === turno && mejorVoz((await voces()) || []);
  for (const frase of frases) {
    if (mio !== turno) return false;
    await pronunciar(frase, voz, onInicio);
  }
  if (mio !== turno) return false;
  ocupado = false;
  return true;
}

// Escucha hasta `silencio` ms sin palabras nuevas. null si la cortan; firme: el navegador confirmó todo el texto.
const escuchar = ({ silencio, espera, onInicio, onFin, onTexto }) => paso((fin) => {
  const r = new Reconocimiento();
  r.lang = "es-MX";
  r.continuous = true;
  r.interimResults = true;
  let dicho = { texto: "", firme: false };
  let reloj;
  let cerrando = false;
  const cerrar = () => {
    cerrando = true;
    onFin?.();
    r.stop();
    reloj = setTimeout(() => fin(dicho), 2500); // onend puede no llegar.
  };
  const esperar = (ms) => {
    clearTimeout(reloj);
    reloj = setTimeout(cerrar, ms);
  };
  // El plazo corre desde onstart: antes, la persona puede estar dando permiso al micrófono.
  r.onstart = () => {
    onInicio?.();
    esperar(espera);
  };
  r.onresult = (e) => {
    const partes = Array.from(e.results);
    dicho = {
      texto: partes.map((p) => p[0].transcript).join(" ").replace(/\s+/g, " ").trim(),
      firme: partes.every((p) => p.isFinal),
    };
    if (dicho.texto) onTexto?.(dicho.texto);
    if (!cerrando) esperar(silencio);
  };
  r.onerror = (e) => {
    if (!["no-speech", "aborted"].includes(e.error)) fin(null, new Error(e.error));
  };
  r.onend = () => fin(dicho);
  r.start();
  return () => {
    clearTimeout(reloj);
    r.onstart = r.onresult = r.onerror = r.onend = null;
    r.abort();
  };
});

/**
 * La plática completa. Nunca escucha mientras habla.
 * true: dijo que sí · false: la cortaron o quedó esperando un clic (fase "espera").
 * onFase: hablando | escucho | pensando | confirma | espera · onConfirma: si ya hay algo que aceptar.
 */
export async function platicar({ onFase, onConfirma, onTexto }) {
  // La pausa deja que termine de sonar la bocina antes de abrir el micrófono.
  const preguntar = async (frases) =>
    (await decir(frases, { onInicio: () => onFase("hablando") })) && (await pausa(200)) !== null;
  const oir = (opciones) => escuchar({ onFin: () => onFase("pensando"), ...opciones });
  let pregunta = "¿Qué necesita tu negocio?";
  for (;;) {
    onConfirma(false);
    if (!(await preguntar([pregunta]))) return false;
    const pedido = await oir({ silencio: 2000, espera: 10000, onInicio: () => onFase("escucho"), onTexto });
    if (!pedido) return false;
    if (!pedido.texto) throw new Error("no-speech");
    onConfirma(true);
    let dijo = "";
    for (const frases of [confirmacion(pedido.texto), ["¿Le doy?"]]) {
      if (!(await preguntar(frases))) return false;
      const r = await oir({ silencio: 1000, espera: 6000, onInicio: () => onFase("confirma") });
      if (!r) return false;
      dijo = r.firme ? respuesta(r.texto) : "";
      if (dijo) break;
    }
    if (dijo === "si") return true;
    if (!dijo) {
      onFase("espera");
      return false;
    }
    pregunta = "Va, dímelo otra vez.";
  }
}

export const avisoDeVoz = (error) => ({
  "not-allowed": "No hay permiso para usar el micrófono. Actívalo en el navegador o escribe tu petición.",
  "service-not-allowed": "No hay permiso para usar el micrófono. Actívalo en el navegador o escribe tu petición.",
  "audio-capture": "No encontré un micrófono. Conéctalo o escribe tu petición.",
  "no-speech": "No te escuché. Toca Hablar otra vez o escribe tu petición.",
})[error.message] || "El reconocimiento de voz falló. Revisa tu conexión o escribe tu petición.";
