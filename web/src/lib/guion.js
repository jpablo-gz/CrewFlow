// Lo que dice y entiende el Contratista en voz alta. Solo texto, sin navegador: se prueba en Node.
import { SHORT } from "./agents.js";

const plano = (t) => String(t ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const palabras = (t) => t.split(/\s+/).filter(Boolean);
const lista = (v) => (Array.isArray(v) ? v : []);

const SI = new Set("si sip simon dale va vas orale adelante claro sale ok okay okey hazlo andale arranca supuesto".split(" "));
const CORTESIA = new Set("por favor gracias pues contratista".split(" "));
const NO = new Set("no nel nop nunca jamas tampoco todavia espera esperame esperate cancela mal".split(" "));

// Un "si" lanza una misión que cuesta dinero: toda la frase debe ser afirmativa, si no, se vuelve a preguntar.
export function respuesta(texto) {
  const dicho = plano(texto).replace(/claro que si\b/g, "claro").replace(/\bva que va\b/g, "va").match(/[a-z0-9]+/g) || [];
  if (dicho.some((p) => NO.has(p))) return "no";
  return dicho.some((p) => SI.has(p)) && dicho.every((p) => SI.has(p) || CORTESIA.has(p)) ? "si" : "";
}

// es-MX natural o en línea, otra es-MX, es-US/es-419, cualquier español.
export function mejorVoz(voces) {
  const puntos = (v) => {
    const lang = v.lang.replace("_", "-").toLowerCase();
    const region = lang === "es-mx" ? 6 : ["es-us", "es-419"].includes(lang) ? 4 : /^es\b/.test(lang) ? 2 : 0;
    return region && region + /natural|online|google/i.test(v.name);
  };
  return [...voces].filter(puntos).sort((a, b) => puntos(b) - puntos(a))[0] || null;
}

const N = String.raw`\d+(?:,\d{3})*(?:\.\d+)?`;
const monto = (a, b, escala, divisa) => {
  const moneda = /usd|d[oó]lar/i.test(divisa || "") ? "dólar" : "peso";
  const n = (x) => x.replace(/\.00$/, "");
  const uno = !b && !escala && n(a) === "1";
  return `${n(a)}${b ? ` a ${n(b)}` : ""}${escala ? ` ${escala}${/^mill/i.test(escala) ? " de" : ""}` : ""} ${moneda}${uno ? "" : moneda === "peso" ? "s" : "es"}`;
};

// Quita lo que no se pronuncia (markdown, enlaces, emojis) y lee los montos como en México.
export function paraHablar(texto) {
  return (typeof texto === "string" ? texto : "")
    .replace(/```[\s\S]*?(```|$)/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(https?:\/\/|www\.)\S+/gi, " ")
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}‍️⃣]/gu, " ")
    .replace(/^\s*([-*+•>]|#+|\d+[.)])\s+/gm, "")
    .replace(/[*_`~#|]+/g, " ")
    .replace(new RegExp(String.raw`(?:MXN?\s?|USD?\s?)?\$\s?(${N})(?:\s*[-–—]\s*\$?\s?(${N}))?(?:\s+(mil(?:l[oó]n(?:es)?)?)\b)?(?:\s*(?:de\s+)?(MXN|USD|M\.N\.|pesos|d[oó]lares)(?!\p{L}))?`, "giu"),
      (todo, a, b, escala, divisa) => monto(a, b, escala, divisa || (/^USD?/i.test(todo) ? "USD" : "")))
    .replace(/(\d)\s?%/g, "$1 por ciento")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/[^\S\n]+/g, " ")
    .trim();
}

const COLGANTE = /[\s,;:«(–—-]+(?:(?:a|al|ante|con|cada|de|del|desde|e|el|en|entre|hasta|la|las|lo|los|más|mi|o|para|por|que|se|según|sin|sobre|su|sus|tu|tus|u|un|una|y|mil|mill[oó]n(?:es)?|\d[\d,.]*)(?=$|\s))?$/iu;

// Las frases completas que caben; si no cabe ni la primera, corta en una pausa natural o en una palabra.
export function breve(texto, max) {
  const limpio = paraHablar(texto);
  const oraciones = [...new Intl.Segmenter("es", { granularity: "sentence" }).segment(limpio)].map((s) => s.segment.trim()).filter(Boolean);
  let sale = "";
  for (const o of oraciones) {
    if (palabras(`${sale} ${o}`).length > max) break;
    sale = `${sale} ${o}`.trim();
  }
  if (!sale && oraciones.length) {
    sale = palabras(oraciones[0]).slice(0, max).join(" ");
    const pausa = Math.max(...[", ", "; ", ": ", " «", " ("].map((p) => sale.lastIndexOf(p)));
    if (palabras(sale.slice(0, Math.max(pausa, 0))).length >= 3) sale = sale.slice(0, pausa);
    while (COLGANTE.test(sale)) sale = sale.replace(COLGANTE, "");
  }
  return sale.replace(/[«»"“”]/g, "").replace(/[\s.,;:…]+$/, "");
}

const oracion = (t) => (/[?!]$/.test(t) ? t : `${t}.`);
const minuscula = (t) => (/^\p{Lu}\p{Ll}/u.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
const MAX = 95; // ~40 segundos

// Explica una misión en voz alta: una frase por elemento, sin pasar de MAX palabras.
export function explicacion(m) {
  if (["error", "canceled"].includes(m?.phase)) return ["La misión se interrumpió antes de terminar."];
  const contar = (frases) => palabras(frases.join(" ")).length;

  if (m?.final) {
    const titulo = breve(m.final.titulo, 16);
    const inicio = [titulo ? oracion(titulo) : "Tu entregable está listo."];
    const acciones = lista(m.final.acciones)
      .filter((a) => paraHablar(a?.accion))
      .sort((a, b) => (a.prioridad ?? 99) - (b.prioridad ?? 99))
      .slice(0, 3);
    const decisiones = lista(m.final.decisiones_para_aprobar)
      .filter((d, i) => paraHablar(d) && !m.approvals?.[`final-${i}`])
      .slice(0, 3);
    // Cada paso gasta hasta 2 palabras de enlace; "Necesito que apruebes", 3.
    const cupo = Math.floor((MAX - contar(inicio) - 3) / Math.max(acciones.length + decisiones.length, 1)) - 2;
    const pasos = acciones.map((a, i) => {
      const enlace = i === 0 ? "Primero" : i === 2 ? "Por último" : "Después";
      const accion = breve(a.accion, Math.min(cupo, 14));
      const cuando = paraHablar(a.cuando);
      const cabe = /\p{L}/u.test(cuando) && palabras(`${accion} ${cuando}`).length <= Math.min(cupo, 18);
      return oracion(`${enlace}, ${minuscula(accion)}${cabe ? `, ${minuscula(cuando).replace(/\.$/, "")}` : ""}`);
    });
    return [...inicio, ...pasos, ...decisiones.map((d, i) =>
      oracion(`${i ? "También" : "Necesito que apruebes"}: ${minuscula(breve(d, Math.min(cupo, 14)))}`))];
  }

  const entendido = breve(m?.plan?.interpretacion, 18);
  const recibes = breve(m?.plan?.resultado_esperado, 14);
  const inicio = ["Esto es lo que vamos a hacer.", ...(entendido ? [oracion(entendido)] : [])];
  const fin = recibes ? [oracion(`Al final recibes: ${minuscula(recibes)}`)] : [];
  const resto = MAX - contar([...inicio, ...fin]);
  // "Finanzas va a" ocupa 3 palabras; con menos de 4 para la tarea ya no se entiende.
  const equipo = lista(m?.plan?.equipo).filter((t) => SHORT[t?.agente_id] && paraHablar(t.mision)).slice(0, Math.floor(resto / 7));
  const cupo = Math.min(Math.floor(resto / Math.max(equipo.length, 1)) - 3, 12);
  return [...inicio, ...equipo.map((t) => {
    const tarea = minuscula(breve(t.mision, cupo));
    return oracion(`${SHORT[t.agente_id]}${/^\p{L}+[aei]r(?:l[aeo]s?)?(?!\p{L})/u.test(tarea) ? " va a " : ": "}${tarea}`);
  }), ...fin];
}

// Avisos de una misión iniciada por voz; "" si el evento no se anuncia.
export function lineaDeVoz(type, d) {
  if (type === "plan") {
    const equipo = lista(d?.equipo).map((t) => SHORT[t?.agente_id]).filter(Boolean);
    return equipo.length ? `Ya armé tu equipo: ${new Intl.ListFormat("es", { type: "conjunction" }).format(equipo)}.` : "";
  }
  if (type === "final") {
    const titulo = paraHablar(d?.titulo).replace(/\s+/g, " ");
    return `Listo. ${titulo.length > 190 ? titulo.slice(0, 190).replace(/\s+\S*$/, "") : titulo}`.trim();
  }
  return type === "error" ? "Se interrumpió la misión." : "";
}

// Como no hay transcripción en pantalla, se confirma en voz alta lo que se entendió.
export const confirmacion = (need) =>
  [`Entendí: ${palabras(paraHablar(need)).slice(0, 20).join(" ").replace(/[\s.,;:…]+$/, "")}.`, "¿Le doy?"];
