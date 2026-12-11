import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Solo corre con una base real: DATABASE_URL=... node --test test/postgres.test.mjs
test("Postgres: guarda, busca y borra documentos", { skip: !process.env.DATABASE_URL && "sin DATABASE_URL" }, async (t) => {
  const { saveFile, listFiles, deleteFile, search, isFull, split } = await import("../src/library.mjs");
  const negocio = "prueba:" + randomUUID();
  t.after(async () => { for (const f of await listFiles(negocio)) await deleteFile(negocio, f.id); });
  const texto = { tipo: "texto", tamano: 1 };
  await saveFile(negocio, { ...texto, nombre: "reseñas.txt", fragmentos: [{ lugar: "p. 1", texto: "La atención es buena y piden más café de olla." }] });
  await saveFile(negocio, { nombre: "ventas.csv", tipo: "excel", tamano: 1, fragmentos: [{ lugar: "", texto: "café 10" }, { lugar: "", texto: "café 20" }] });
  assert.equal((await listFiles(negocio)).length, 2);
  assert.equal(await isFull(negocio, "otro.txt"), false);
  // Corto: el texto va completo y entra una sola hoja de cálculo.
  assert.deepEqual((await search(negocio, "café")).map((f) => f.archivo), ["reseñas.txt", "ventas.csv"]);
  // Largo: busca sin acentos y entrega solo lo que coincide.
  await saveFile(negocio, { ...texto, nombre: "relleno.txt", fragmentos: split("relleno ".repeat(1000)).map((t) => ({ lugar: "", texto: t })) });
  assert.deepEqual((await search(negocio, "ATENCION")).map((f) => f.archivo), ["reseñas.txt"]);
  const [file] = await listFiles(negocio);
  assert.equal(await deleteFile("otro:" + randomUUID(), file.id), false);
  assert.equal(await deleteFile(negocio, file.id), true);
});
