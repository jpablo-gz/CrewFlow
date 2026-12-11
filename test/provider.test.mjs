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
  resultado_principal: "Integración controlada de prueba",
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
  "servidor y SDK ejecutan preparación, confirmación y especialistas con un proveedor HTTP controlado",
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
          : props.resumen
            ? deliverable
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
      env: {
        ...process.env,
        PORT: String(port),
        ANTHROPIC_API_KEY: "test-only-key",
        ANTHROPIC_BASE_URL: `http://127.0.0.1:${providerPort}`,
        CREWFLOW_DEMO: "0",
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
      for (let attempt = 0; attempt < 60; attempt++) {
        try {
          const res = await fetch(base + "/api/catalog");
          if (res.ok) {
            ready = true;
            break;
          }
        } catch {}
        await delay(50);
      }
      assert.ok(ready, output);
      const post = (path, value) =>
        fetch(base + path, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(value),
        });
      const profile = {
        ...emptyBusiness(),
        nombre: "Estudio de diseño",
        tipo: "Servicios",
      };
      const preparedResponse = await post("/api/prepare", {
        need: "Ayúdame con mensajes para nuevos clientes",
        profile,
      });
      const prepared = await preparedResponse.json();
      assert.equal(preparedResponse.status, 200, JSON.stringify(prepared));
      assert.equal(prepared.profile.nombre, "Estudio de diseño");
      assert.equal(requests.length, 2);
      assert.ok(!requests.some((r) => "fallbacks" in r));
      const execution = await post("/api/mission", {
        token: prepared.token,
        selected: ["investigador_clientes", "creador_contenido"],
      });
      const stream = await execution.text();
      assert.equal(execution.status, 200, stream);
      assert.equal((stream.match(/event: entregable\n/g) || []).length, 2);
      assert.match(stream, /event: final/);
      assert.equal(requests.length, 5);
      assert.equal(
        requests.filter((r) => r.output_config.format.schema.properties.resumen)
          .length,
        2,
      );
      assert.match(requests[2].messages[0].content, /Estudio de diseño/);
      assert.ok(
        !requests.some((r) => JSON.stringify(r).includes("Café Brújula")),
      );
      assert.equal(
        (
          await post("/api/mission", {
            token: prepared.token,
            selected: ["creador_contenido"],
          })
        ).status,
        400,
      );
      assert.equal(
        (await post("/api/mission", { need: "Payload sin confirmar" })).status,
        400,
      );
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
