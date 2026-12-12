import { memberFetch } from "./member-fetch.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { emptyBusiness } from "../src/business.mjs";

const plan = {
  interpretacion: "Comparar opciones de comunicación",
  resultado_esperado: "Mensajes revisables",
  presupuesto: null,
  equipo: [
    {
      agente_id: "investigador_clientes",
      mision: "Revisar público",
      entregable_esperado: "Público definido",
      depende_de: [],
    },
    {
      agente_id: "creador_contenido",
      mision: "Redactar mensajes",
      entregable_esperado: "Tres mensajes",
      depende_de: ["investigador_clientes"],
    },
  ],
  no_contratados: [],
  supuestos: [],
};
const deliverable = {
  resumen: "Documento para revisar",
  entregable: "Contenido controlado de prueba",
  datos_usados: ["Perfil de prueba automatizada"],
  supuestos: [],
  fuentes: [],
  preguntas_pendientes: [],
  decisiones_para_aprobar: [],
  solicitar_especialista: { agente_id: "ninguno", motivo: "", mision: "" },
};
const integrated = {
  titulo: "Propuesta controlada de prueba",
  cifras: [{ valor: "$175", etiqueta: "Precio del combo" }],
  resultado_principal: "Integración controlada de prueba",
  es_pieza: false,
  acciones: [],
  decisiones_para_aprobar: ["Revisar mensajes"],
  supuestos_y_faltantes: [],
  ajustes_de_coherencia: [],
};
const listen = (server) =>
  new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve(server.address().port)),
  );

test(
  "servidor y SDK ejecutan selección automática y especialistas con un proveedor HTTP controlado",
  { timeout: 20000 },
  async () => {
    const requests = [];
    const provider = http.createServer(async (req, res) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString());
      requests.push(body);
      const props = body.output_config.format.schema.properties;
      const data = props.preguntas
        ? { interpretacion: "Preparar comunicación", preguntas: [] }
        : props.equipo
          ? plan
          : props.veredicto
            ? { veredicto: "aprueba", texto: "Las cifras coinciden." }
          : props.resumen
            ? deliverable
          : props.html
            ? { titulo: "Vista", html: "<p>x</p>" }
            : integrated;
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "msg_test",
          type: "message",
          role: "assistant",
          model: body.model,
          content: [{ type: "text", text: JSON.stringify(data) }],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 10, output_tokens: 10 },
        }),
      );
    });
    const providerPort = await listen(provider);
    const reservation = http.createServer();
    const port = await listen(reservation);
    await new Promise((resolve) => reservation.close(resolve));
    const app = spawn(process.execPath, ["server.mjs"], {
      cwd: new URL("..", import.meta.url),
      env: { CREWFLOW_AUTH_DB: ":memory:",
        ...process.env,
        PORT: String(port),
        ANTHROPIC_API_KEY: "test-only-key",
        CREWFLOW_FAST_MODEL: "modelo-rapido",
        CREWFLOW_AGENT_MODEL: "modelo-agentes",
        CREWFLOW_DEMO: "0",
        ANTHROPIC_BASE_URL: `http://127.0.0.1:${providerPort}`,
      },
      stdio: "pipe",
    });
    let output = "";
    app.stderr.on("data", (chunk) => {
      output += chunk;
    });
    const base = `http://127.0.0.1:${port}`;
    try {
      let ready = false;
      for (let attempt = 0; attempt < 300; attempt++) {
        try {
          const res = await memberFetch(base + "/api/catalog");
          if (res.ok) {
            assert.equal((await res.json()).missionProtocol, "direct-v1");
            ready = true;
            break;
          }
        } catch {}
        await delay(50);
      }
      assert.ok(ready, output);
      const post = (path, value) =>
        memberFetch(base + path, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(value),
        });
      const profile = {
        ...emptyBusiness(),
        nombre: "Estudio de diseño",
        tipo: "Servicios",
      };
      profile.etapa = "Idea";
      const execution = await post("/api/mission", {
        need: "Ayúdame con mensajes para nuevos clientes",
        profile,
      });
      const stream = await execution.text();
      assert.equal(execution.status, 200, stream);
      assert.equal((stream.match(/event: entregable\n/g) || []).length, 2);
      assert.match(stream, /event: final/);
      // Plan, dos especialistas, dos revisiones, integración y dos vistas del lienzo.
      assert.equal(requests.length, 8);
      assert.equal((stream.match(/event: lienzo\n/g) || []).length, 2);
      assert.deepEqual(
        requests.filter((r) => r.output_config.format.schema.properties.html).map((r) => r.model),
        ["modelo-agentes", "modelo-agentes"],
      );
      assert.equal((stream.match(/event: revision\n/g) || []).length, 2);
      assert.deepEqual(
        requests
          .filter((r) => r.output_config.format.schema.properties.veredicto)
          .map((r) => r.model),
        ["modelo-rapido", "modelo-rapido"],
      );
      assert.equal(
        requests.filter((r) => r.output_config.format.schema.properties.resumen)
          .length,
        2,
      );
      assert.match(requests[1].messages[0].content, /Estudio de diseño/);
      assert.ok(
        !requests.some((r) => JSON.stringify(r).includes("Café Brújula")),
      );
      assert.equal(
        (await post("/api/mission", { need: "Petición sin perfil" })).status,
        400,
      );
      assert.equal(
        (await post("/api/prepare", { need: "Ruta retirada" })).status,
        404,
      );
      const before = requests.length;
      const individual = await post("/api/mission", {
        need: "Redacta un mensaje",
        profile,
        agentId: "creador_contenido",
      });
      assert.match(await individual.text(), /event: final/);
      assert.equal(requests.length - before, 2); // especialista y su vista del lienzo
    } finally {
      app.kill("SIGTERM");
      await new Promise((resolve) => {
        if (app.exitCode !== null) resolve();
        else app.once("exit", resolve);
      });
      await new Promise((resolve) => provider.close(resolve));
    }
  },
);
