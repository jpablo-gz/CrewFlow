import test from "node:test";
import assert from "node:assert/strict";
import { contactoListo, enlace, GIROS, mensajeCaja, mensajePlan, PROBLEMAS } from "../web/src/contacto.js";
import { PLANES } from "../src/planes.mjs";

test("cada combinación arma un mensaje completo", () => {
  const todos = Object.keys(GIROS).flatMap((g) => PROBLEMAS.map((p) => mensajeCaja(g, p)));
  assert.equal(new Set(todos).size, 20);
  for (const m of todos) assert.match(m, /^Hola, quiero mi CAJA\. (Vendo [a-z ]+|Tengo un negocio) y [a-záéíóúñ ]+\.$/);
  assert.equal(mensajeCaja("Ropa", PROBLEMAS[0]), "Hola, quiero mi CAJA. Vendo ropa y no sé cuánto gano.");
  assert.equal(mensajeCaja("Otro", PROBLEMAS[2]), "Hola, quiero mi CAJA. Tengo un negocio y mercancía que no se mueve.");
  assert.match(mensajePlan(PLANES.basico), /"Básico" de \$299 al mes\.$/);
});

test("WhatsApp lleva el texto en el enlace e Instagram no", () => {
  const wa = new URL(enlace("Hola, ¿qué tal? & más", "negocio", "525512345678"));
  assert.deepEqual([wa.host, wa.pathname, wa.searchParams.get("text")], ["wa.me", "/525512345678", "Hola, ¿qué tal? & más"]);
  assert.equal(enlace("Hola", "negocio", ""), "https://ig.me/m/negocio");
});

test("un contacto pendiente o mal escrito no se puede publicar", () => {
  for (const c of [["negocio.mx", ""], ["negocio", "525512345678"]]) assert.ok(contactoListo(...c), c.join());
  for (const c of [["USUARIO_PENDIENTE", ""], ["", ""], ["@negocio", ""], ["negocio", "5512345678"], ["negocio", "+525512345678"]]) assert.ok(!contactoListo(...c), c.join());
});
