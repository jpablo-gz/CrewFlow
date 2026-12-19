import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomUUID } from "node:crypto";

process.env.CREWFLOW_AUTH_DB = ":memory:";
process.env.CREWFLOW_DEMO = "1";
const { handler } = await import("../server.mjs");
const server = http.createServer(handler);
await new Promise((done) => server.listen(0, "127.0.0.1", done));
test.after(() => server.close());
const base = `http://127.0.0.1:${server.address().port}`;
const post = (accion, body, headers) => fetch(`${base}/api/account/${accion}`, { method: "POST", headers, body: JSON.stringify(body) });

test("recuperar por correo: enlace de un solo uso, sin revelar qué cuentas existen", async (t) => {
  const email = `${randomUUID()}@example.test`;
  const alta = await post("register", { name: "Ana", email, password: randomUUID() });
  const cookie = alta.headers.get("set-cookie").split(";")[0];
  assert.equal((await post("forgot", { email })).status, 503, "sin configurar avisa que no está activo");
  Object.assign(process.env, { RESEND_API_KEY: "prueba", CREWFLOW_CORREO: "CrewFlow <hola@example.test>", CREWFLOW_URL: "https://crewflow.example" });
  t.after(() => { for (const k of ["RESEND_API_KEY", "CREWFLOW_CORREO", "CREWFLOW_URL"]) delete process.env[k]; });
  const enviados = [];
  const original = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url, o) => (String(url).startsWith("https://api.resend.com") ? (enviados.push(JSON.parse(o.body)), new Response("{}")) : original(url, o)));
  const [si, no] = await Promise.all([post("forgot", { email }, { "x-forwarded-host": "malo.example" }), post("forgot", { email: "nadie@example.test" })]);
  assert.deepEqual([si.status, await si.text()], [no.status, await no.text()]);
  assert.equal(enviados.length, 1);
  const enlace = enviados[0].text.match(/https:\S+/)[0];
  assert.ok(enlace.startsWith("https://crewflow.example/"));
  const token = enlace.split("/").at(-1);
  const password = randomUUID();
  assert.equal((await post("reset", { token: "otro", password })).status, 401);
  assert.equal((await post("reset", { token, password })).status, 200);
  assert.equal((await post("reset", { token, password })).status, 401);
  assert.equal((await post("login", { email, password })).status, 200);
  assert.equal((await (await fetch(`${base}/api/account`, { headers: { cookie } })).json()).user, null, "cierra las sesiones anteriores");
});
