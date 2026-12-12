import { test } from "node:test";
import assert from "node:assert/strict";
import { breve, confirmacion, explicacion, lineaDeVoz, mejorVoz, paraHablar, respuesta } from "../web/src/lib/guion.js";

// Navegador de mentiras: la voz termina al instante y cada escucha recibe la siguiente respuesta.
const dicho = [];
let respuestas = [];
let hablando = false;
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
globalThis.speechSynthesis = {
  getVoices: () => [{ name: "Prueba", lang: "es-MX" }],
  speak(u) {
    dicho.push(u.text);
    hablando = true;
    setTimeout(() => { u.onstart?.(); hablando = false; u.onend?.(); }, 5);
  },
  cancel() { hablando = false; },
};
globalThis.SpeechRecognition = class {
  start() {
    assert.equal(hablando, false, "no escucha mientras habla");
    const r = respuestas.shift() ?? "";
    setTimeout(() => {
      this.onstart?.();
      if (r.error) this.onerror?.({ error: r.error });
      else if (r) this.onresult?.({ results: [Object.assign([{ transcript: r.parcial || r }], { isFinal: !r.parcial })] });
      this.onend?.();
    }, 5);
  }
  stop() {}
  abort() {}
};
const { callar, decir, platicar } = await import("../web/src/lib/voz.js");

async function conversa(...lista) {
  respuestas = lista;
  dicho.length = 0;
  const visto = { fases: [], texto: "" };
  visto.lanza = await platicar({ onFase: (f) => visto.fases.push(f), onConfirma: (c) => { visto.confirma = c; }, onTexto: (t) => { visto.texto = t; } });
  return visto;
}

test("solo un sí claro lanza la misión", () => {
  for (const si of ["sí", "Si.", "Dale", "va", "¡Órale!", "orale pues", "adelante", "claro", "claro que sí", "Sí, dale, por favor", "va que va"])
    assert.equal(respuesta(si), "si", si);
  for (const no of ["no", "No.", "no le des", "todavía no", "sí, pero no", "claro que no", "no, dale después", "mejor no", "espérate", "va, no"])
    assert.equal(respuesta(no), "no", no);
  for (const nada of ["", "   ", "¿Le doy?", "si me alcanza el dinero", "qué va", "vamos a ver", "sí pero cambia el precio", "a ver si sale", "ya"])
    assert.equal(respuesta(nada), "", nada);
});

test("elige la mejor voz en español disponible", () => {
  const v = (name, lang) => ({ name, lang });
  const ingles = v("Microsoft Aria Online (Natural)", "en-US");
  const espana = v("Google español", "es-ES");
  const eu = v("Google español de Estados Unidos", "es-US");
  const sabina = v("Microsoft Sabina", "es-MX");
  const dalia = v("Microsoft Dalia Online (Natural) - Spanish (Mexico)", "es_MX");
  assert.equal(mejorVoz([ingles, espana, eu, sabina, dalia]), dalia);
  assert.equal(mejorVoz([ingles, espana, eu, sabina]), sabina);
  assert.equal(mejorVoz([ingles, espana, eu]), eu);
  assert.equal(mejorVoz([ingles, v("Helena", "es-ES"), espana]), espana);
  assert.equal(mejorVoz([ingles, v("Estonio", "est")]), null);
});

test("el texto para hablar no lleva markdown, emojis ni enlaces y lee montos", () => {
  const casos = {
    "## **Sube** el [combo](https://a.mx) 🚀 a `$1,890`": "Sube el combo a 1,890 pesos",
    "Margen de 43 % y 12.5%": "Margen de 43 por ciento y 12.5 por ciento",
    "$500 pesos, $20 MXN, US$30 y $40 USD": "500 pesos, 20 pesos, 30 dólares y 40 dólares",
    "$80–$100 o $3 mil o $2 millones": "80 a 100 pesos o 3 mil pesos o 2 millones de pesos",
    "Cuesta $1, o $1,200.00.": "Cuesta 1 peso, o 1,200 pesos.",
    "- uno\n- dos": "uno\ndos",
    "Mira https://crewflow.mx/a?b=1 hoy": "Mira hoy",
  };
  for (const [entra, sale] of Object.entries(casos)) assert.equal(paraHablar(entra), sale);
  assert.equal(paraHablar(undefined), "");
  assert.equal(paraHablar({ a: 1 }), "");
});

test("breve corta en frases completas o en una pausa, nunca a media palabra ni en el aire", () => {
  assert.equal(breve("Primera frase corta. Segunda que ya no cabe aquí.", 5), "Primera frase corta");
  assert.equal(breve("Revisar precios, costos y margen para «Quiero vender más pan».", 7), "Revisar precios, costos y margen");
  assert.equal(breve("Subir el precio del combo a $1,890 desde hoy", 7), "Subir el precio del combo");
});

test("las misiones por voz anuncian plan, final y error", () => {
  assert.equal(lineaDeVoz("plan", { equipo: ["analista_financiero", "disenador_oferta", "planificador_operaciones"].map((agente_id) => ({ agente_id })) }),
    "Ya armé tu equipo: Finanzas, Oferta y Operaciones.");
  assert.equal(lineaDeVoz("final", { titulo: "**Combo** a $175" }), "Listo. Combo a 175 pesos");
  const larga = lineaDeVoz("final", { titulo: "palabra ".repeat(80) });
  assert.ok(larga.length <= 200 && larga.endsWith(" palabra"));
  assert.equal(lineaDeVoz("error", {}), "Se interrumpió la misión.");
  assert.equal(lineaDeVoz("estado", {}), "");
});

test("confirma en voz alta hasta 20 palabras de lo que entendió", () => {
  assert.deepEqual(confirmacion("quiero vender más pan."), ["Entendí: quiero vender más pan.", "¿Le doy?"]);
  assert.equal(confirmacion("uno ".repeat(50))[0].split(" ").length, 21);
});

const PLAN = {
  interpretacion: "Quieres vender más este fin de semana con $3,000.",
  resultado_esperado: "Un plan de promoción listo para publicar.",
  equipo: [
    { agente_id: "analista_financiero", mision: "Calcular el margen de tus combos." },
    { agente_id: "planificador_campanas", mision: "Plan de WhatsApp para clientes frecuentes" },
  ],
};
const total = (frases) => frases.join(" ").split(/\s+/).length;

test("explica el plan mientras la misión trabaja", () => {
  assert.deepEqual(explicacion({ phase: "running", plan: PLAN }), [
    "Esto es lo que vamos a hacer.",
    "Quieres vender más este fin de semana con 3,000 pesos.",
    "Finanzas va a calcular el margen de tus combos.",
    "Campañas: plan de WhatsApp para clientes frecuentes.",
    "Al final recibes: un plan de promoción listo para publicar.",
  ]);
});

test("explica la conclusión, los pasos en orden y lo que falta aprobar", () => {
  const final = {
    titulo: "Vende el combo a $175 y ganas 43 %",
    acciones: [
      { prioridad: 3, accion: "Mide las ventas", cuando: "El lunes" },
      { prioridad: 1, accion: "Arma 20 combos", cuando: "Hoy" },
      { prioridad: 2, accion: "Publica la promoción", cuando: "" },
      { prioridad: 4, accion: "Nunca se dice", cuando: "Después" },
    ],
    decisiones_para_aprobar: ["Vender el combo a $175", "Gastar $500 en anuncios"],
  };
  assert.deepEqual(explicacion({ phase: "done", plan: PLAN, final, approvals: { "final-0": "si" } }), [
    "Vende el combo a 175 pesos y ganas 43 por ciento.",
    "Primero, arma 20 combos, hoy.",
    "Después, publica la promoción.",
    "Por último, mide las ventas, el lunes.",
    "Necesito que apruebes: gastar 500 pesos en anuncios.",
  ]);
  assert.ok(!explicacion({ phase: "done", plan: PLAN, final: { titulo: "Listo" } }).join(" ").includes("apruebes"));
});

test("una misión con error o cancelada se explica en una frase", () => {
  for (const phase of ["error", "canceled"])
    assert.deepEqual(explicacion({ phase, plan: PLAN }), ["La misión se interrumpió antes de terminar."]);
});

test("misiones viejas o incompletas no rompen la explicación", () => {
  for (const m of [undefined, {}, { plan: {} }, { plan: { equipo: [null, {}, { agente_id: "nadie", mision: 3 }], interpretacion: 5 } },
    { final: {} }, { phase: "done", final: { titulo: null, acciones: [null, {}, "x", { accion: "Vende", cuando: 4 }], decisiones_para_aprobar: [null, {}, 7] } },
    { final: { acciones: "x", decisiones_para_aprobar: {} } }]) {
    const frases = explicacion(m);
    assert.ok(frases.length && frases.every((f) => /[.?!]$/.test(f) && !/undefined|null|object/.test(f)), JSON.stringify(frases));
  }
});

test("la explicación nunca pasa de 95 palabras", () => {
  const largo = "Analizar con mucho detalle todo lo que pasa en la tienda para poder decidir bien, sin prisa. ".repeat(6);
  const equipo = ["analista_financiero", "disenador_oferta", "planificador_operaciones", "planificador_campanas", "creador_contenido", "fidelizacion", "metricas_negocio"]
    .map((agente_id) => ({ agente_id, mision: largo }));
  const plan = { interpretacion: largo, resultado_esperado: largo, equipo };
  const final = { titulo: largo, acciones: Array(6).fill({ prioridad: 1, accion: largo, cuando: "Esta misma semana" }), decisiones_para_aprobar: Array(5).fill(largo) };
  for (const m of [{ phase: "running", plan }, { phase: "done", plan, final }]) {
    const frases = explicacion(m);
    assert.ok(total(frases) <= 95, `${total(frases)}: ${frases.join(" ")}`);
    assert.ok(frases.every((f) => !/\b(de|la|en|para|con|lo|que|y)\.$/.test(f)), frases.join(" "));
  }
  assert.match(explicacion({ phase: "running", plan }).at(-1), /^Al final recibes: /);
});

test("la plática lanza con un sí y confirma sin escuchar mientras habla", async () => {
  const v = await conversa("quiero vender más pan", "sí");
  assert.equal(v.lanza, true);
  assert.equal(v.texto, "quiero vender más pan");
  assert.deepEqual(dicho, ["¿Qué necesita tu negocio?", "Entendí: quiero vender más pan.", "¿Le doy?"]);
});

test("un no vuelve a preguntar y reemplaza la petición", async () => {
  const v = await conversa("vender pan", "no", "vender café", "dale");
  assert.equal(v.lanza, true);
  assert.equal(v.texto, "vender café");
  assert.ok(dicho.includes("Va, dímelo otra vez."));
});

test("silencio, dudas o un sí sin confirmar nunca lanzan: queda esperando", async () => {
  for (const r of [["", ""], ["a lo mejor", "quién sabe"], [{ parcial: "sí" }, { error: "no-speech" }]]) {
    const v = await conversa("vender pan", ...r);
    assert.equal(v.lanza, false);
    assert.equal(v.confirma, true);
    assert.equal(v.fases.at(-1), "espera");
    assert.equal(dicho.filter((d) => d === "¿Le doy?").length, 2);
  }
});

test("los errores del micrófono se avisan y callar corta sin lanzar", async () => {
  await assert.rejects(conversa({ error: "not-allowed" }), /not-allowed/);
  await assert.rejects(conversa(""), /no-speech/);
  const corte = conversa("vender pan", "sí");
  callar();
  assert.equal((await corte).lanza, false);
  assert.equal(dicho.length, 0);
});

test("un aviso automático no interrumpe a Escuchar, pero Escuchar sí al aviso", async () => {
  dicho.length = 0;
  const escuchar = decir(["Uno.", "Dos."]);
  assert.equal(await decir(["Aviso."], { cede: true }), false);
  assert.equal(await escuchar, true);
  const aviso = decir(["Aviso."], { cede: true });
  assert.equal(await decir(["Tres."]), true);
  assert.equal(await aviso, false);
  assert.deepEqual(dicho, ["Uno.", "Dos.", "Tres."]);
});
