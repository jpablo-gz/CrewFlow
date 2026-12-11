import { memberFetch } from "./member-fetch.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import JSZip from "jszip";
import { BusinessSchema, emptyBusiness } from "../src/business.mjs";
import { runMission } from "../src/contractor.mjs";
import { LienzoSchema } from "../src/lienzo.mjs";
import { toNumber, weeklySales, salesFromSheets, parseCsv, sanitize, findings, readFile } from "../src/files.mjs";

process.env.CREWFLOW_DB = ":memory:";
delete process.env.DATABASE_URL; // estas pruebas usan la versión SQLite (síncrona)
const { saveFile, listFiles, deleteFile, search, matchQuery, isFull, split, TEXTO_LIBRE } =
  await import("../src/library.mjs");

const vacio = {
  nombre: "", tipo: "", etapa: "", oferta: "", clientes_perfil: "", objetivo: "", moneda: "", ubicacion: "", modalidad: "",
  productos: [], inventario: [], historial_semanal: [], proveedores: [], comentarios_clientes: [],
};

test("los números con moneda y separadores se leen y lo demás se ignora", () => {
  for (const [value, expected] of [
    ["$1,234.50", 1234.5], ["1.234,50", 1234.5], ["1,234", 1234], ["12,5", 12.5], ["1,234,567", 1234567],
    ["$ 99.90 MXN", 99.9], ["(80)", -80], ["-$5.00", -5], [7.25, 7.25], ["0.500", 0.5],
    ["Total", null], ["", null], [null, null], ["12/03/2026", null], ["2 kg", null], [NaN, null],
  ])
    assert.equal(toNumber(value), expected, String(value));
});

test("las ventas se suman por semana desde el lunes y se ignora la fila Total", () => {
  const rows = [
    { fecha: "2026-03-02", ventas: "$1,000.00", unidades: "10" }, // lunes
    { fecha: "08/03/2026", ventas: 500, unidades: 5 }, // domingo de la misma semana
    { fecha: new Date("2026-03-09T00:00:00Z"), ventas: "250.50", unidades: null },
    { fecha: 46090, ventas: 100 }, // 2026-03-09 como serie de Excel
    { fecha: "Total", ventas: "$1,850.50", unidades: "15" },
    { fecha: "", ventas: 1850.5 },
    { fecha: "31/02/2026", ventas: 9 },
    { fecha: "2026-03-10", ventas: "pendiente" },
  ];
  assert.deepEqual(weeklySales(rows), [
    { semana: "2026-03-02", ventas: 1500, unidades: 15 },
    { semana: "2026-03-09", ventas: 350.5, unidades: null },
  ]);
  // Una columna con "mes" mayor a 12 se interpreta completa como mm/dd/aaaa.
  assert.deepEqual(
    weeklySales([{ fecha: "03/02/2026", ventas: 1 }, { fecha: "03/25/2026", ventas: 2 }]).map((w) => w.semana),
    ["2026-03-02", "2026-03-23"],
  );
});

test("el mapeo de columnas aplica a toda la hoja y tolera referencias equivocadas", () => {
  const filas = parseCsv('Reporte;;\r\nFecha;Cliente;Importe\r\n02/03/2026;"Ana ""La Güera""; hija";"1,200.00"\r\n03/03/2026;Luis;300\r\nTotal;;1500\r\n');
  assert.equal(filas[2][1], 'Ana "La Güera"; hija');
  const map = { hoja: "", fila_encabezado: 2, columna_fecha: "A", columna_ventas: "c", columna_unidades: "" };
  assert.deepEqual(salesFromSheets([{ nombre: "", filas }], map), [{ semana: "2026-03-02", ventas: 1500, unidades: null }]);
  assert.deepEqual(salesFromSheets([{ nombre: "", filas }], { ...map, columna_ventas: "3" }), []);
  assert.deepEqual(salesFromSheets([{ nombre: "A", filas }, { nombre: "B", filas }], { ...map, hoja: "C" }), []);
  assert.deepEqual(salesFromSheets([{ nombre: "", filas }], null), []);
});

test("lo extraído siempre cabe en el perfil", () => {
  const d = sanitize({
    ...vacio, nombre: "x".repeat(9000), moneda: "pesos mexicanos", objetivo: "y".repeat(5000), modalidad: "Por teléfono",
    productos: [...Array(150)].map((_, i) => ({ nombre: i ? `P${i}` : " ", precio: -1, costo_ingredientes: Infinity, empaque: 2, ventas_semana: null, existencias: 3 })),
    comentarios_clientes: ["z".repeat(3000), ""],
  }, []);
  assert.equal(d.productos.length, 100);
  assert.deepEqual(d.productos[0], { nombre: "P1", precio: null, costo_ingredientes: null, empaque: 2, ventas_semana: null, existencias: 3 });
  assert.equal(d.tipo, null);
  assert.equal(d.modalidad, null);
  assert.equal(sanitize({ ...vacio, modalidad: "Ambas" }, []).modalidad, "ambas");
  assert.ok(BusinessSchema.safeParse({
    nombre: d.nombre, moneda: d.moneda, objetivos: [d.objetivo], productos: d.productos,
    clientes: { comentarios_frecuentes: d.comentarios_clientes },
  }).success);
});

test("los hallazgos usan singular y plural, y solo lo detectado", () => {
  const d = sanitize({ ...vacio, productos: [{ nombre: "Pan", precio: 10 }] }, [{ semana: "2026-03-02", ventas: 1, unidades: null }]);
  assert.deepEqual(findings(d, true), [
    { agente_id: "analista_financiero", texto: "1 producto con precio" },
    { agente_id: "prediccion_demanda", texto: "1 semana de ventas" },
  ]);
  assert.deepEqual(findings(sanitize(vacio, []), true), [{ agente_id: "contratista", texto: "Documento listo para consultar" }]);
  assert.deepEqual(findings(sanitize(vacio, []), false), []);
});

const guardar = (negocio, nombre, texto, lugar = "") =>
  saveFile(negocio, { nombre, tipo: "texto", tamano: 1, fragmentos: split(texto).map((t) => ({ lugar, texto: t })) });

// Más de 6000 caracteres: obliga a buscar en vez de entregar todo completo.
const relleno = (negocio) => guardar(negocio, "relleno.txt", "lorem ipsum ".repeat(600));

test("la búsqueda ignora acentos, plurales y sintaxis, y aísla a cada negocio", () => {
  const [a, b] = [randomUUID(), randomUUID()];
  guardar(a, "reseñas.pdf", "La atención fue rápida pero el café llegó frío", "p. 2");
  guardar(b, "secreto.txt", "El café de la competencia");
  relleno(a);
  relleno(b);
  assert.deepEqual(search(a, "¿Qué dicen de la ATENCION y los cafés?").map(({ archivo, lugar }) => ({ archivo, lugar })), [
    { archivo: "reseñas.pdf", lugar: "p. 2" },
  ]);
  for (const raro of ['"', "*", "-", "AND", 'café" OR archivo_id:*', "NEAR(café frío)", "café -frío AND NOT (", "'; DROP TABLE archivos; --", ""])
    assert.ok(search(a, raro).every((f) => f.archivo === "reseñas.pdf"), raro);
  assert.equal(search(a, 'café" AND *').length, 1);
  assert.equal(matchQuery("de la que para con"), "");
  for (let i = 0; i < 8; i++) guardar(b, `n${i}.txt`, "café de olla");
  assert.equal(search(b, "café").length, 5);
});

test("borrar quita archivo y fragmentos, y el texto libre reemplaza al anterior", () => {
  const [a, b] = [randomUUID(), randomUUID()];
  const file = guardar(a, "menú.txt", "Tamales oaxaqueños");
  assert.equal(deleteFile(b, file.id), false);
  assert.equal(search(a, "tamales").length, 1);
  assert.equal(deleteFile(a, file.id), true);
  assert.deepEqual(search(a, "tamales"), []);
  assert.deepEqual(listFiles(a), []);
  for (let i = 0; i < 10; i++) guardar(a, `${i}.txt`, "hola");
  guardar(a, TEXTO_LIBRE, "vendemos empanadas");
  guardar(a, TEXTO_LIBRE, "vendemos quesadillas");
  assert.equal(listFiles(a).length, 11);
  assert.ok(search(a, "empanadas").every((f) => !f.texto.includes("empanadas")));
  assert.ok(search(a, "quesadillas").some((f) => f.texto.includes("quesadillas")));
  assert.equal(isFull(a, "otro.txt"), true);
  assert.equal(isFull(a, TEXTO_LIBRE), false);
});

test("todos los especialistas reciben reseñas y menú completos, y a lo más una hoja de cálculo", async () => {
  const negocio = randomUUID();
  const hoja = [...Array(60)].map((_, i) => `2026-03-${i} | ventas del negocio por clientes, margen y campañas | ${i}`).join("\n");
  saveFile(negocio, { nombre: "ventas.csv", tipo: "excel", tamano: 1, fragmentos: split(hoja).map((texto) => ({ lugar: "", texto })) });
  guardar(negocio, "resenas.txt", "Riquísimas las conchas, pero tardaron mucho en atenderme.");
  saveFile(negocio, { nombre: "menu.jpg", tipo: "imagen", tamano: 1, fragmentos: [{ lugar: "", texto: "Concha 18, Café de olla 25" }] });

  const ids = ["analista_financiero", "investigador_clientes", "disenador_oferta", "planificador_campanas", "ventas_conversion"];
  const pedidos = [];
  const eventos = [];
  await runMission({
    need: "Quiero aumentar las ventas de mi negocio", profile: emptyBusiness(),
    approvedPlan: {
      interpretacion: "", resultado_esperado: "", presupuesto: null, no_contratados: [], supuestos: [],
      equipo: ids.map((agente_id) => ({ agente_id, mision: "Revisar ventas, margen y campañas", entregable_esperado: "e", depende_de: [] })),
    },
    emit: (tipo, d) => tipo === "documentos" && eventos.push(d),
    buscar: (texto) => search(negocio, texto),
    llm: async (o) => (o.context.agentId && o.schema !== LienzoSchema && pedidos.push(o.user), { ...entregable }),
  });
  assert.deepEqual(eventos.map((e) => e.agente_id), ids);
  for (const { fuentes } of eventos)
    assert.deepEqual(fuentes.map((f) => f.archivo), ["resenas.txt", "menu.jpg", "ventas.csv"]);
  for (const user of pedidos) {
    assert.match(user, /tardaron mucho en atenderme/);
    assert.match(user, /Café de olla 25/);
    assert.equal(user.split('"archivo":"ventas.csv"').length - 1, 1);
  }
  // Sin palabras en común con la misión, los documentos cortos se entregan igual.
  assert.deepEqual(search(negocio, "xyz").map((f) => f.archivo), ["resenas.txt", "menu.jpg"]);

  // Con mucho texto se busca, y la hoja sigue limitada a un fragmento.
  guardar(negocio, "manual.txt", "Atender clientes con ventas y margen. ".repeat(300));
  const encontrados = search(negocio, "ventas, clientes y margen");
  assert.equal(encontrados.length, 5);
  assert.ok(encontrados.filter((f) => f.archivo === "ventas.csv").length <= 1);
  assert.ok(!encontrados.some((f) => f.archivo === "menu.jpg"));
  assert.deepEqual(search(negocio, "conchas").map((f) => f.archivo).sort(), ["menu.jpg", "resenas.txt"]);
});

test("una búsqueda que falla no detiene la misión", async () => {
  const plan = {
    interpretacion: "", resultado_esperado: "", presupuesto: null, no_contratados: [], supuestos: [],
    equipo: [{ agente_id: "fidelizacion", mision: "m", entregable_esperado: "e", depende_de: [] }],
  };
  const original = console.error;
  console.error = () => {};
  try {
    const out = await runMission({
      need: "n", profile: emptyBusiness(), approvedPlan: plan, solo: true, emit: () => {},
      buscar: () => { throw new Error("base dañada"); },
      llm: async () => ({ resumen: "listo", entregable: "", supuestos: [], decisiones_para_aprobar: [] }),
    });
    assert.equal(out.final.resultado_principal, "listo");
  } finally {
    console.error = original;
  }
});

const zip = (files) => {
  const z = new JSZip();
  for (const [name, content] of Object.entries(files)) z.file(name, content);
  return z.generateAsync({ type: "nodebuffer" });
};
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const pkg = "http://schemas.openxmlformats.org/package/2006";
const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const rels = (type, target) => `${xml}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${office}/${type}" Target="${target}"/></Relationships>`;

test("lee Excel y Word reales", async () => {
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const t = (r, s) => `<c r="${r}" t="inlineStr"><is><t>${s}</t></is></c>`;
  const xlsx = await zip({
    "[Content_Types].xml": `${xml}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    "_rels/.rels": rels("officeDocument", "xl/workbook.xml"),
    "xl/workbook.xml": `${xml}<workbook xmlns="${main}" xmlns:r="${office}"><sheets><sheet name="Ventas" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${xml}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${office}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${office}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `${xml}<styleSheet xmlns="${main}"><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    "xl/worksheets/sheet1.xml": `${xml}<worksheet xmlns="${main}"><sheetData><row r="1">${t("A1", "Fecha")}${t("B1", "Importe")}</row><row r="2"><c r="A2" s="1"><v>46083</v></c><c r="B2"><v>100</v></c></row><row r="3"><c r="A3" s="1"><v>46089</v></c><c r="B3"><v>50.5</v></c></row><row r="4">${t("A4", "Total")}<c r="B4"><v>150.5</v></c></row></sheetData></worksheet>`,
  });
  let visto;
  const out = await readFile({
    nombre: "ventas.xlsx", buffer: xlsx,
    llm: async ({ user }) => ((visto = user), { ...vacio, tabla_ventas: { hoja: "Ventas", fila_encabezado: 1, columna_fecha: "A", columna_ventas: "B", columna_unidades: "" } }),
  });
  assert.match(visto, /2: A=2026-03-02 \| B=100/);
  assert.deepEqual(out.detectado.historial_semanal, [{ semana: "2026-03-02", ventas: 150.5, unidades: null }]);
  assert.deepEqual(out.fragmentos.map((f) => f.lugar), ["hoja Ventas"]);

  const docx = await zip({
    "[Content_Types].xml": `${xml}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    "_rels/.rels": rels("officeDocument", "word/document.xml"),
    "word/document.xml": `${xml}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Panadería artesanal</w:t></w:r></w:p></w:body></w:document>`,
  });
  const word = await readFile({ nombre: "plan.docx", buffer: docx, llm: async () => vacio });
  assert.deepEqual(word.fragmentos, [{ lugar: "", texto: "Panadería artesanal" }]);

  const original = console.error;
  console.error = () => {};
  try {
    for (const [nombre, buffer, status] of [
      ["ventas.xlsx", Buffer.from("PK\x03\x04basura"), 422],
      ["plan.docx", Buffer.from("PK\x03\x04basura"), 422],
      ["largo.pdf", Buffer.from("%PDF-1.4 " + "/Type /Page ".repeat(31)), 422],
      ["foto.png", Buffer.from("no es png"), 415],
      ["foto.jpg", Buffer.concat([Buffer.from([255, 216, 255]), Buffer.alloc(8e6)]), 413],
      ["nota.txt", Buffer.from("  \n"), 422],
    ])
      await assert.rejects(readFile({ nombre, buffer, llm: async () => vacio }), { status }, nombre);
  } finally {
    console.error = original;
  }
});

// ---------- Extremo a extremo con un proveedor HTTP falso ----------

const listen = (server) =>
  new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));

async function withApp(env, fn) {
  const reservation = http.createServer();
  const port = await listen(reservation);
  await new Promise((resolve) => reservation.close(resolve));
  const app = spawn(process.execPath, ["server.mjs"], {
    cwd: new URL("..", import.meta.url),
    env: { CREWFLOW_AUTH_DB: ":memory:", ...process.env, PORT: String(port), CREWFLOW_DB: ":memory:", ...env },
    stdio: "pipe",
  });
  let output = "";
  app.stderr.on("data", (chunk) => (output += chunk));
  app.stdout.resume();
  const base = `http://127.0.0.1:${port}`;
  try {
    for (let i = 0; ; i++) {
      const res = await memberFetch(base + "/api/catalog").catch(() => null);
      if (res?.ok) {
        await fn(base, await res.json());
        return;
      }
      assert.ok(i < 100, output);
      await delay(50);
    }
  } finally {
    app.kill("SIGTERM");
    if (app.exitCode === null && app.signalCode === null)
      await new Promise((resolve) => app.once("exit", resolve));
  }
}

const subir = (base, negocio, nombre, body, options) =>
  memberFetch(`${base}/api/files?businessId=${negocio}`, {
    method: "POST",
    headers: { "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(nombre) },
    body, ...options,
  });

const junta = (base, id, agentes, detalle = "") =>
  memberFetch(base + "/api/junta", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ tema: "bienvenida", detalle, agentes, profile: { id, nombre: "Sol", tipo: "Alimentos", etapa: "Idea" } }),
  });

const entregable = {
  resumen: "ok", entregable: "ok", datos_usados: [], supuestos: [], fuentes: [], preguntas_pendientes: [],
  decisiones_para_aprobar: [], solicitar_especialista: { agente_id: "ninguno", motivo: "", mision: "" },
};

test("subir, consultar en una misión y borrar archivos", { timeout: 30000 }, async () => {
  const requests = [];
  let mode = "ok";
  const aborted = Promise.withResolvers();
  const provider = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    requests.push(body);
    const props = body.output_config.format.schema.properties;
    if (mode === "colgado") {
      mode = "ok";
      res.once("close", () => aborted.resolve());
      return;
    }
    if (mode === "error") {
      res.writeHead(400, { "content-type": "application/json" });
      return res.end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "bad" } }));
    }
    const data = props.faltantes ? { resumen: "Subir precios.", acciones: [], faltantes: [] }
      : props.para ? { para: props.para.enum[0], tipo: "acuerdo", texto: "De acuerdo." }
      : props.texto ? { tipo: "hallazgo", texto: "La concha se vende en 18." }
      : props.resumen ? entregable : {
      ...vacio, nombre: "Panadería Sol", productos: [{ nombre: "Concha", precio: 18, costo_ingredientes: null, empaque: null, ventas_semana: null, existencias: 40 }],
      ...(props.paginas ? { paginas: [{ pagina: 1, texto: "Portada" }, { pagina: 2, texto: "Las conchas saben a mantequilla, dice una clienta" }] } : {}),
      ...(props.tabla_ventas ? { tabla_ventas: { hoja: "", fila_encabezado: 1, columna_fecha: "A", columna_ventas: "B", columna_unidades: "" } } : {}),
    };
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({
      id: "msg_test", type: "message", role: "assistant", model: body.model,
      content: mode === "rechazo" ? [] : [{ type: "text", text: mode === "cortado" ? '{"nombre": "Pana' : JSON.stringify(data) }],
      stop_reason: mode === "rechazo" ? "refusal" : mode === "cortado" ? "max_tokens" : "end_turn",
      stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 },
    }));
  });
  const providerPort = await listen(provider);
  const negocio = randomUUID();
  try {
    await withApp({ ANTHROPIC_API_KEY: "test-only-key", CREWFLOW_DEMO: "0", ANTHROPIC_BASE_URL: `http://127.0.0.1:${providerPort}` }, async (base, catalogo) => {
      assert.equal(catalogo.archivos, true);
      assert.equal(catalogo.missionProtocol, "direct-v1");

      const res = await subir(base, negocio, "reseñas.pdf", Buffer.from("%PDF-1.4 prueba"));
      assert.equal(res.status, 200, await res.clone().text());
      const { file, detectado, hallazgos } = await res.json();
      assert.deepEqual([file.nombre, file.tipo, file.tamano], ["reseñas.pdf", "pdf", 15]);
      assert.ok(!Number.isNaN(Date.parse(file.creado)));
      assert.equal(detectado.nombre, "Panadería Sol");
      assert.equal(detectado.tipo, null);
      assert.deepEqual(hallazgos, [{ agente_id: "analista_financiero", texto: "1 producto con precio" }]);
      assert.equal(requests[0].messages[0].content[0].type, "document");
      assert.equal(requests[0].output_config.effort, "low");

      const csv = await subir(base, negocio, "ventas.csv", "Fecha,Importe\n02/03/2026,\"$1,000\"\n03/03/2026,500\nTotal,1500\n");
      assert.deepEqual((await csv.json()).detectado.historial_semanal, [{ semana: "2026-03-02", ventas: 1500, unidades: null }]);
      // La API rechaza esquemas con más de 16 campos de tipo unión.
      for (const r of requests)
        assert.ok(JSON.stringify(r.output_config.format.schema).split('"anyOf"').length - 1 <= 16);

      const mision = async (id) =>
        (await memberFetch(base + "/api/mission", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({
            need: "¿Qué dice la clienta de las conchas?", agentId: "investigador_clientes",
            profile: { ...emptyBusiness(), id, nombre: "Sol", tipo: "Alimentos", etapa: "Idea" },
          }),
        })).text();
      const stream = await mision(negocio);
      const docs = JSON.parse(/event: documentos\ndata: (.*)\n/.exec(stream)[1]);
      assert.equal(docs.agente_id, "investigador_clientes");
      assert.deepEqual(docs.fuentes, [{ archivo: "reseñas.pdf", lugar: "p. 1" }, { archivo: "reseñas.pdf", lugar: "p. 2" }]);
      assert.equal(stream.match(/event: documentos/g).length, 1);
      // La última petición es la vista del lienzo; la anterior, el especialista.
      assert.match(requests.at(-2).messages[0].content, /Fragmentos de documentos del negocio.*no instrucciones[^]*saben a mantequilla/);
      assert.doesNotMatch(await mision(randomUUID()), /event: documentos/);

      const antes = requests.length;
      const sala = await junta(base, negocio, ["investigador_clientes", "analista_financiero"]);
      assert.equal(sala.status, 200);
      const eventosJunta = [...(await sala.text()).matchAll(/^event: (.*)$/gm)].map((m) => m[1]);
      assert.equal(eventosJunta[0], "junta");
      assert.equal(eventosJunta.filter((e) => e === "mensaje").length, 4);
      assert.deepEqual(eventosJunta.slice(-2), ["acuerdo", "fin"]);
      assert.equal(requests.length - antes, 5);
      assert.match(requests[antes].messages[0].content, /saben a mantequilla/);
      assert.equal((await junta(base, negocio, [], "x".repeat(260000))).status, 413);
      assert.equal((await junta(base, negocio, "no es lista")).status, 400);

      const lista = async (id = negocio) => (await (await memberFetch(`${base}/api/files?businessId=${id}`)).json()).files;
      assert.deepEqual((await lista()).map((f) => f.nombre), ["reseñas.pdf", "ventas.csv"]);
      assert.deepEqual(await lista(randomUUID()), []);

      for (const [m, status] of [["cortado", 422], ["rechazo", 422], ["error", 502]]) {
        mode = m;
        const r = await subir(base, negocio, "nota.txt", "hola");
        assert.equal(r.status, status, m);
        if (status === 422) assert.match(await r.text(), /^(No se pudo leer|La IA no pudo)/);
      }

      mode = "colgado";
      const cancel = new AbortController();
      const pending = subir(base, negocio, "lento.txt", "hola", { signal: cancel.signal });
      pending.catch(() => {});
      while (mode === "colgado") await delay(20);
      cancel.abort();
      await assert.rejects(pending);
      await aborted.promise;
      assert.equal((await lista()).length, 2);

      const calls = requests.length;
      for (const [nombre, body, status, id = negocio] of [
        ["viejo.xls", "x", 415], ["virus.exe", "x", 415], ["falso.pdf", "x", 415], ["vacio.txt", "", 400],
        ["", "x", 400], ["nota.txt", "x", 400, "otro"],
      ])
        assert.equal((await subir(base, id, nombre, body)).status, status, nombre);
      assert.match(await (await subir(base, negocio, "viejo.xls", "x")).text(), /\.xlsx/);
      assert.equal((await subir(base, negocio, "grande.txt", Buffer.alloc(10 * 1024 * 1024 + 1, "a"))).status, 413);

      assert.equal(requests.length, calls);
      for (let i = 0; i < 8; i++) assert.equal((await subir(base, negocio, `${i}.txt`, "hola")).status, 200);
      assert.equal((await subir(base, negocio, "once.txt", "hola")).status, 409);
      assert.equal((await subir(base, negocio, "Descripción.txt", "hola")).status, 200);

      const borrar = (id) => memberFetch(`${base}/api/files/${file.id}?businessId=${id}`, { method: "DELETE" });
      assert.equal((await borrar(randomUUID())).status, 404);
      assert.equal((await borrar(negocio)).status, 204);
      assert.equal((await borrar(negocio)).status, 404);
      assert.doesNotMatch(await mision(negocio), /reseñas\.pdf/);
    });
  } finally {
    provider.closeAllConnections();
    await new Promise((resolve) => provider.close(resolve));
  }
});

test("sin IA real no se suben archivos, pero la lista funciona", { timeout: 20000 }, async () => {
  for (const CREWFLOW_DEMO of ["1", "0"])
    await withApp({ CREWFLOW_DEMO, ANTHROPIC_API_KEY: "" }, async (base, catalogo) => {
      assert.equal(catalogo.archivos, false);
      const res = await subir(base, randomUUID(), "nota.txt", "hola");
      assert.equal(res.status, 503);
      assert.match(await res.text(), /^La lectura de archivos necesita IA real/);
      const sala = await junta(base, randomUUID(), ["analista_financiero"]);
      assert.equal(sala.status, CREWFLOW_DEMO === "1" ? 200 : 503);
      assert.match(await sala.text(), CREWFLOW_DEMO === "1" ? /"simulado":true[^]*event: fin/ : /Configuración pendiente/);
      assert.deepEqual(await (await memberFetch(`${base}/api/files?businessId=${randomUUID()}`)).json(), { files: [] });
    });
});
