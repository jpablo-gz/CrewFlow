// Acceso común a la base: Postgres (Neon) con DATABASE_URL; sin ella, el archivo SQLite local.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { neon } from "@neondatabase/serverless";

// Dinero en centavos y cantidades en milésimas (BIGINT). Todo lo de la tienda lleva `negocio` en la llave:
// las llaves foráneas compuestas impiden mezclar datos de dos negocios.
const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL,recovery TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,account TEXT NOT NULL REFERENCES accounts(id),expires BIGINT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS workspace(account TEXT NOT NULL REFERENCES accounts(id),key TEXT NOT NULL,value TEXT NOT NULL,version INTEGER NOT NULL,PRIMARY KEY(account,key))",
  "CREATE TABLE IF NOT EXISTS restablecer(token TEXT PRIMARY KEY,account TEXT NOT NULL REFERENCES accounts(id),expira BIGINT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS negocios(id TEXT PRIMARY KEY,cuenta TEXT NOT NULL REFERENCES accounts(id),nombre TEXT NOT NULL,moneda TEXT NOT NULL,plan TEXT NOT NULL,creado TEXT NOT NULL,prueba_hasta TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS miembros(negocio TEXT NOT NULL REFERENCES negocios(id),cuenta TEXT NOT NULL REFERENCES accounts(id),rol TEXT NOT NULL,creado TEXT NOT NULL,PRIMARY KEY(negocio,cuenta))",
  "CREATE TABLE IF NOT EXISTS invitaciones(codigo TEXT PRIMARY KEY,negocio TEXT NOT NULL REFERENCES negocios(id),rol TEXT NOT NULL,expira BIGINT NOT NULL,usada_por TEXT)",
  "CREATE TABLE IF NOT EXISTS insumos(negocio TEXT NOT NULL REFERENCES negocios(id),id TEXT NOT NULL,nombre TEXT NOT NULL,unidad TEXT NOT NULL,costo BIGINT NOT NULL,existencia BIGINT NOT NULL,minimo BIGINT NOT NULL,activo INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(negocio,id))",
  "CREATE TABLE IF NOT EXISTS productos(negocio TEXT NOT NULL REFERENCES negocios(id),id TEXT NOT NULL,nombre TEXT NOT NULL,categoria TEXT NOT NULL,tipo TEXT NOT NULL,activo INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(negocio,id))",
  "CREATE TABLE IF NOT EXISTS variantes(negocio TEXT NOT NULL,id TEXT NOT NULL,producto TEXT NOT NULL,orden INTEGER NOT NULL,talla TEXT NOT NULL,color TEXT NOT NULL,codigo TEXT,precio BIGINT NOT NULL,costo BIGINT NOT NULL,existencia BIGINT NOT NULL,minimo BIGINT NOT NULL,activo INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(negocio,id),UNIQUE(negocio,codigo),FOREIGN KEY(negocio,producto) REFERENCES productos(negocio,id))",
  "CREATE TABLE IF NOT EXISTS recetas(negocio TEXT NOT NULL,variante TEXT NOT NULL,insumo TEXT NOT NULL,cantidad BIGINT NOT NULL,PRIMARY KEY(negocio,variante,insumo),FOREIGN KEY(negocio,variante) REFERENCES variantes(negocio,id),FOREIGN KEY(negocio,insumo) REFERENCES insumos(negocio,id))",
  "CREATE TABLE IF NOT EXISTS ventas(negocio TEXT NOT NULL REFERENCES negocios(id),id TEXT NOT NULL,cuenta TEXT NOT NULL,fecha TEXT NOT NULL,recibida TEXT NOT NULL,origen TEXT NOT NULL,metodo TEXT NOT NULL,subtotal BIGINT NOT NULL,descuento BIGINT NOT NULL,total BIGINT NOT NULL,recibido BIGINT,costo BIGINT NOT NULL,PRIMARY KEY(negocio,id))",
  "CREATE TABLE IF NOT EXISTS venta_lineas(negocio TEXT NOT NULL,venta TEXT NOT NULL,n INTEGER NOT NULL,variante TEXT,nombre TEXT NOT NULL,precio BIGINT NOT NULL,costo BIGINT NOT NULL,cantidad BIGINT NOT NULL,importe BIGINT NOT NULL,PRIMARY KEY(negocio,venta,n),FOREIGN KEY(negocio,venta) REFERENCES ventas(negocio,id))",
  "CREATE TABLE IF NOT EXISTS devoluciones(negocio TEXT NOT NULL,venta TEXT NOT NULL,cuenta TEXT NOT NULL,motivo TEXT NOT NULL,fecha TEXT NOT NULL,PRIMARY KEY(negocio,venta),FOREIGN KEY(negocio,venta) REFERENCES ventas(negocio,id))",
  "CREATE TABLE IF NOT EXISTS movimientos(negocio TEXT NOT NULL REFERENCES negocios(id),id TEXT NOT NULL,fecha TEXT NOT NULL,cuenta TEXT NOT NULL,tipo TEXT NOT NULL,clase TEXT NOT NULL,articulo TEXT NOT NULL,cantidad BIGINT NOT NULL,venta TEXT,motivo TEXT NOT NULL DEFAULT '',PRIMARY KEY(negocio,id))",
  "CREATE TABLE IF NOT EXISTS importaciones(negocio TEXT NOT NULL REFERENCES negocios(id),id TEXT NOT NULL,tipo TEXT NOT NULL,archivo TEXT NOT NULL,fecha TEXT NOT NULL,cuenta TEXT NOT NULL,cuantos INTEGER NOT NULL,total BIGINT NOT NULL,desde TEXT,hasta TEXT,previo TEXT NOT NULL,deshecha TEXT,PRIMARY KEY(negocio,id))",
  "CREATE TABLE IF NOT EXISTS importacion_ventas(negocio TEXT NOT NULL,clave TEXT NOT NULL,venta TEXT NOT NULL,importacion TEXT NOT NULL,PRIMARY KEY(negocio,clave),FOREIGN KEY(negocio,importacion) REFERENCES importaciones(negocio,id))",
  "CREATE TABLE IF NOT EXISTS ia_uso(id TEXT PRIMARY KEY,cuenta TEXT NOT NULL,mes TEXT NOT NULL,fecha TEXT NOT NULL,tarea TEXT NOT NULL,modelo TEXT NOT NULL,entrada BIGINT NOT NULL,cache_w BIGINT NOT NULL,cache_r BIGINT NOT NULL,salida BIGINT NOT NULL,web INTEGER NOT NULL,costo BIGINT NOT NULL)",
  // Ventas hechas sin internet que el dueño debe mirar: cambió el precio, se borró el producto o faltaron existencias.
  "CREATE TABLE IF NOT EXISTS por_revisar(negocio TEXT NOT NULL,venta TEXT NOT NULL,motivo TEXT NOT NULL,revisada TEXT,PRIMARY KEY(negocio,venta),FOREIGN KEY(negocio,venta) REFERENCES ventas(negocio,id))",
  "CREATE TABLE IF NOT EXISTS turnos(negocio TEXT NOT NULL REFERENCES negocios(id),id TEXT NOT NULL,cuenta TEXT NOT NULL,abierta TEXT NOT NULL,fondo BIGINT NOT NULL,cerrada TEXT,contado BIGINT,esperado BIGINT,nota TEXT NOT NULL DEFAULT '',PRIMARY KEY(negocio,id))",
  "CREATE UNIQUE INDEX IF NOT EXISTS turnos_abierto ON turnos(negocio,cuenta) WHERE cerrada IS NULL",
  "CREATE TABLE IF NOT EXISTS turno_efectivo(negocio TEXT NOT NULL,id TEXT NOT NULL,turno TEXT NOT NULL,cuenta TEXT NOT NULL,fecha TEXT NOT NULL,tipo TEXT NOT NULL,monto BIGINT NOT NULL,motivo TEXT NOT NULL,PRIMARY KEY(negocio,id),FOREIGN KEY(negocio,turno) REFERENCES turnos(negocio,id))",
  "CREATE TABLE IF NOT EXISTS decisiones(negocio TEXT NOT NULL REFERENCES negocios(id),clave TEXT NOT NULL,decision TEXT NOT NULL,fecha TEXT NOT NULL,PRIMARY KEY(negocio,clave))",
  "CREATE TABLE IF NOT EXISTS pedidos(negocio TEXT NOT NULL REFERENCES negocios(id),id TEXT NOT NULL,cuenta TEXT NOT NULL,fecha TEXT NOT NULL,estado TEXT NOT NULL,lineas TEXT NOT NULL,total BIGINT NOT NULL,cerrado TEXT,PRIMARY KEY(negocio,id))",
  "CREATE TABLE IF NOT EXISTS suscripciones(id TEXT PRIMARY KEY,negocio TEXT NOT NULL REFERENCES negocios(id),plan TEXT NOT NULL,estado TEXT NOT NULL,hasta TEXT,creada TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS catalogos(negocio TEXT PRIMARY KEY REFERENCES negocios(id),codigo TEXT UNIQUE NOT NULL,telefono TEXT NOT NULL,activo INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS suscripciones_negocio ON suscripciones(negocio)",
  "CREATE INDEX IF NOT EXISTS ventas_fecha ON ventas(negocio,fecha)",
  "CREATE INDEX IF NOT EXISTS movimientos_fecha ON movimientos(negocio,fecha)",
  "CREATE INDEX IF NOT EXISTS movimientos_venta ON movimientos(negocio,venta)",
  "CREATE INDEX IF NOT EXISTS importacion_ventas_lote ON importacion_ventas(negocio,importacion)",
  "CREATE INDEX IF NOT EXISTS ia_uso_mes ON ia_uso(mes,cuenta)",
];

export const pg = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL, { fullResults: true }) : null;
export let db;
let ready;
function database() {
  if (db) return db;
  const path = process.env.CREWFLOW_AUTH_DB || fileURLToPath(new URL("../data/accounts.sqlite", import.meta.url));
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  db = new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON;${SCHEMA.join(";")};`);
  return db;
}
const lista = () =>
  (ready ??= pg.transaction(SCHEMA.map((s) => pg.query(s))).catch((err) => {
    ready = null;
    throw err;
  }));
const numerar = (text) => {
  let n = 0;
  return text.replace(/\?/g, () => "$" + ++n);
};

// Mismo SQL con ? en ambas bases. En SQLite responde al instante (sirve dentro de BEGIN…COMMIT); en Postgres es una promesa.
export function q(text, ...params) {
  if (!pg) {
    const st = database().prepare(text);
    return /^SELECT/.test(text) ? { rows: st.all(...params) } : { changes: st.run(...params).changes };
  }
  return lista()
    .then(() => pg.query(numerar(text), params))
    .then((r) => ({ rows: r.rows, changes: r.rowCount }));
}

/** Varias escrituras [[sql, ...params]] que entran todas o ninguna. Devuelve las filas cambiadas por cada una. */
export async function lote(escrituras) {
  if (pg) {
    await lista();
    const r = await pg.transaction(escrituras.map(([text, ...params]) => pg.query(numerar(text), params)));
    return r.map((x) => x.rowCount);
  }
  const base = database();
  base.exec("BEGIN IMMEDIATE");
  try {
    const r = escrituras.map(([text, ...params]) => Number(base.prepare(text).run(...params).changes));
    base.exec("COMMIT");
    return r;
  } catch (err) {
    base.exec("ROLLBACK");
    throw err;
  }
}
/** Muchas filas en pocas sentencias: cada una lleva hasta 4,000 valores. */
export function insertar(tabla, filas) {
  if (!filas.length) return [];
  const uno = `(${filas[0].map(() => "?").join(",")})`;
  const por = Math.floor(4000 / filas[0].length);
  return Array.from({ length: Math.ceil(filas.length / por) }, (_, i) => {
    const parte = filas.slice(i * por, (i + 1) * por);
    return [`INSERT INTO ${tabla} VALUES${parte.map(() => uno).join(",")}`, ...parte.flat()];
  });
}
/** Llave repetida, en cualquiera de las dos bases. */
export const esRepetido = (err) => err?.code === "23505" || /UNIQUE constraint failed/.test(err?.message ?? "");
