// Biblioteca de documentos por negocio: metadatos y fragmentos de texto con búsqueda FTS5
// (o búsqueda de texto de Postgres si hay DATABASE_URL). Nunca guarda los bytes originales.
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { neon } from "@neondatabase/serverless";

export const TEXTO_LIBRE = "Descripción.txt";
const MAX_ARCHIVOS = 10;

let db;
function open() {
  if (db) return db;
  const file =
    process.env.CREWFLOW_DB ||
    fileURLToPath(new URL("../data/crewflow.db", import.meta.url));
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const opened = new DatabaseSync(file, { timeout: 3000 });
  opened.exec(`
    CREATE TABLE IF NOT EXISTS archivos (
      id TEXT PRIMARY KEY, business_id TEXT NOT NULL, nombre TEXT NOT NULL,
      tipo TEXT NOT NULL, tamano INTEGER NOT NULL, creado TEXT NOT NULL
    );
    CREATE VIRTUAL TABLE IF NOT EXISTS fragmentos USING fts5(
      texto, lugar UNINDEXED, archivo_id UNINDEXED,
      tokenize='unicode61 remove_diacritics 2'
    );`);
  return (db = opened);
}

export const listFiles = (businessId) =>
  pg ? pgFiles(businessId) : open()
    .prepare(
      "SELECT id, nombre, tipo, tamano, creado FROM archivos WHERE business_id = ? ORDER BY creado",
    )
    .all(businessId);

/** El texto libre reemplaza al anterior, así que no cuenta para el límite. */
export const isFull = (businessId, nombre) => {
  const full = (files) => files.filter((f) => f.nombre !== TEXTO_LIBRE).length >= MAX_ARCHIVOS;
  if (nombre === TEXTO_LIBRE) return false;
  return pg ? pgFiles(businessId).then(full) : full(listFiles(businessId));
};

export function deleteFile(businessId, id) {
  if (pg) return pgDelete(businessId, id);
  const { changes } = open()
    .prepare("DELETE FROM archivos WHERE id = ? AND business_id = ?")
    .run(id, businessId);
  if (changes) open().prepare("DELETE FROM fragmentos WHERE archivo_id = ?").run(id);
  return changes > 0;
}

/** `fragmentos`: [{ lugar, texto }] ya cortados. */
export function saveFile(businessId, { nombre, tipo, tamano, fragmentos }) {
  const file = { id: randomUUID(), nombre, tipo, tamano, creado: new Date().toISOString() };
  if (pg) return pgSave(businessId, file, fragmentos);
  const base = open();
  base.exec("BEGIN IMMEDIATE");
  try {
    if (nombre === TEXTO_LIBRE)
      for (const old of listFiles(businessId))
        if (old.nombre === TEXTO_LIBRE) deleteFile(businessId, old.id);
    base
      .prepare("INSERT INTO archivos VALUES (?, ?, ?, ?, ?, ?)")
      .run(file.id, businessId, nombre, tipo, tamano, file.creado);
    const insert = base.prepare(
      "INSERT INTO fragmentos (texto, lugar, archivo_id) VALUES (?, ?, ?)",
    );
    for (const f of fragmentos) insert.run(f.texto, f.lugar, file.id);
    base.exec("COMMIT");
  } catch (err) {
    base.exec("ROLLBACK");
    throw err;
  }
  return file;
}

/** Corta en trozos de ~800 caracteres, de preferencia en un salto de línea o espacio. */
export function split(text, max = 800) {
  const out = [];
  let rest = text.trim();
  while (rest.length > max) {
    const head = rest.slice(0, max);
    const cut = [head.lastIndexOf("\n"), head.lastIndexOf(" ")].find((i) => i > max / 2) ?? max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

const VACIAS = new Set(
  `ante aqui asi aun bajo cada como con contra cual cuales cuando cuanto cuantos de del desde donde dos el ella ellas
  ellos en entre era eres es esa esas ese eso esos esta estan estas este esto estos fue ha hacer han hasta hay la las
  le les lo los mas me mi mis muy nada necesito negocio ni no nos nosotros nuestra nuestro o os otra otro para pero
  poco por porque puede puedo que quien quiero se sea ser si sin sobre son soy su sus tal tambien tan te tener tengo
  tiene tienen todo todos tu tus un una unas uno unos usted voy y ya yo`.split(/\s+/),
);

/** Términos de búsqueda: solo letras y números, sin acentos ni palabras vacías. */
function terms(text) {
  const words =
    text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const terms = words
    .filter((w) => w.length > 2 && !VACIAS.has(w))
    // FTS5 no reduce plurales en español: "reseñas" debe encontrar "reseña".
    .map((w) => (w.length > 5 ? w.replace(/e?s$/, "") : w));
  return [...new Set(terms)].slice(0, 40);
}

/** Consulta MATCH segura: cada término entre comillas. */
export const matchQuery = (text) =>
  terms(text).map((w) => (w.length > 3 ? `"${w}"*` : `"${w}"`)).join(" OR ");

const MAX_COMPLETO = 6000;

/**
 * Fragmentos para un especialista: [{ archivo, lugar, texto }].
 * Si los documentos son cortos van completos: elegir por palabras descartaría justo lo que
 * no repite los términos de la misión. Si no, los 5 mejores. De las hojas de cálculo entra
 * uno como máximo, porque sus cifras ya están en el perfil.
 */
export function search(businessId, text) {
  if (pg) return pgSearch(businessId, text);
  const base = open();
  const from = `FROM fragmentos f JOIN archivos a ON a.id = f.archivo_id WHERE a.business_id = ?`;
  const query = matchQuery(text);
  const best = (esHoja, limit) =>
    !query ? [] : base
      .prepare(
        `SELECT a.nombre AS archivo, f.lugar, f.texto, bm25(fragmentos) AS puntos ${from}
         AND (a.tipo = 'excel') = ? AND fragmentos MATCH ? ORDER BY puntos LIMIT ?`,
      )
      .all(businessId, esHoja, query, limit);
  const { total } = base
    .prepare(`SELECT sum(length(f.texto)) AS total ${from} AND a.tipo <> 'excel'`)
    .get(businessId);
  const hojas = best(1, 1);
  const found =
    total <= MAX_COMPLETO
      ? [
          ...base
            .prepare(`SELECT a.nombre AS archivo, f.lugar, f.texto ${from} AND a.tipo <> 'excel' ORDER BY f.rowid`)
            .all(businessId),
          ...hojas,
        ]
      : [...best(0, 5), ...hojas].sort((a, b) => a.puntos - b.puntos).slice(0, 5);
  return found.map(({ archivo, lugar, texto }) => ({ archivo, lugar, texto }));
}

// ---------- Postgres (Neon) ----------
// Mismas reglas que la versión SQLite. Las funciones de arriba delegan aquí cuando hay DATABASE_URL.
const pg = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;
// translate quita acentos y ñ como remove_diacritics de FTS5 (unaccent no sirve en columnas generadas).
const SIN_ACENTOS = "translate(lower(texto), 'áéíóúüñ', 'aeiouun')";
let ready;
const pgReady = () =>
  (ready ??= pg.transaction([
    pg`CREATE TABLE IF NOT EXISTS archivos (
      id TEXT PRIMARY KEY, business_id TEXT NOT NULL, nombre TEXT NOT NULL,
      tipo TEXT NOT NULL, tamano INTEGER NOT NULL, creado TEXT NOT NULL)`,
    pg.query(`CREATE TABLE IF NOT EXISTS fragmentos (
      id BIGSERIAL PRIMARY KEY, archivo_id TEXT NOT NULL REFERENCES archivos(id) ON DELETE CASCADE,
      lugar TEXT NOT NULL, texto TEXT NOT NULL,
      tsv tsvector GENERATED ALWAYS AS (to_tsvector('spanish', ${SIN_ACENTOS})) STORED)`),
    pg`CREATE INDEX IF NOT EXISTS archivos_negocio ON archivos (business_id)`,
    pg`CREATE INDEX IF NOT EXISTS fragmentos_archivo ON fragmentos (archivo_id)`,
    pg`CREATE INDEX IF NOT EXISTS fragmentos_tsv ON fragmentos USING gin (tsv)`,
  ]).catch((err) => {
    ready = null;
    throw err;
  }));

async function pgFiles(businessId) {
  await pgReady();
  return pg`SELECT id, nombre, tipo, tamano, creado FROM archivos WHERE business_id = ${businessId} ORDER BY creado`;
}

async function pgDelete(businessId, id) {
  await pgReady();
  return (await pg`DELETE FROM archivos WHERE id = ${id} AND business_id = ${businessId} RETURNING id`).length > 0;
}

async function pgSave(businessId, file, fragmentos) {
  await pgReady();
  await pg.transaction([
    ...(file.nombre === TEXTO_LIBRE
      ? [pg`DELETE FROM archivos WHERE business_id = ${businessId} AND nombre = ${TEXTO_LIBRE}`]
      : []),
    pg`INSERT INTO archivos VALUES (${file.id}, ${businessId}, ${file.nombre}, ${file.tipo}, ${file.tamano}, ${file.creado})`,
    pg`INSERT INTO fragmentos (archivo_id, lugar, texto)
       SELECT ${file.id}, * FROM unnest(${fragmentos.map((f) => f.lugar)}::text[], ${fragmentos.map((f) => f.texto)}::text[])`,
  ]);
  return file;
}

async function pgSearch(businessId, text) {
  await pgReady();
  const query = terms(text).map((w) => (w.length > 3 ? `${w}:*` : w)).join(" | ");
  const best = (esHoja, limit) =>
    !query ? [] : pg`
      SELECT a.nombre AS archivo, f.lugar, f.texto, -ts_rank(f.tsv, q) AS puntos
      FROM fragmentos f JOIN archivos a ON a.id = f.archivo_id, to_tsquery('spanish', ${query}) q
      WHERE a.business_id = ${businessId} AND (a.tipo = 'excel') = ${esHoja} AND f.tsv @@ q
      ORDER BY puntos LIMIT ${limit}`;
  const [[{ total }], hojas] = await Promise.all([
    pg`SELECT sum(length(f.texto))::int AS total FROM fragmentos f JOIN archivos a ON a.id = f.archivo_id
       WHERE a.business_id = ${businessId} AND a.tipo <> 'excel'`,
    best(true, 1),
  ]);
  const found =
    total <= MAX_COMPLETO
      ? [
          ...(await pg`SELECT a.nombre AS archivo, f.lugar, f.texto FROM fragmentos f JOIN archivos a ON a.id = f.archivo_id
             WHERE a.business_id = ${businessId} AND a.tipo <> 'excel' ORDER BY f.id`),
          ...hojas,
        ]
      : [...(await best(false, 5)), ...hojas].sort((a, b) => a.puntos - b.puntos).slice(0, 5);
  return found.map(({ archivo, lugar, texto }) => ({ archivo, lugar, texto }));
}
