// Une lo detectado en los archivos con el perfil del negocio. Sin React: también se prueba en Node.
import { BusinessSchema, normalizedIdentity } from "../../../src/business.mjs";

// Ruta en el perfil → campo detectado.
const CAMPOS = {
  nombre: "nombre",
  tipo: "tipo",
  etapa: "etapa",
  modalidad: "modalidad",
  oferta: "oferta",
  "clientes.perfil": "clientes_perfil",
  moneda: "moneda",
  ubicacion: "ubicacion",
};

export const MODALIDADES = {
  sucursal: "En sucursal o local",
  linea: "En línea",
  ambas: "Las dos",
  ninguna: "Todavía no vendo",
};

export const TABLAS = {
  productos: {
    de: "productos",
    titulo: "Productos y servicios",
    clave: ["nombre"],
    columnas: [
      ["nombre", "Producto o servicio"],
      ["precio", "Precio", "number"],
      ["costo_ingredientes", "Costo directo", "number"],
      ["empaque", "Empaque", "number"],
      ["ventas_semana", "Ventas por semana", "number"],
      ["existencias", "Existencias", "number"],
    ],
    max: 100,
  },
  "operaciones.inventario": {
    de: "inventario",
    titulo: "Inventario",
    clave: ["insumo"],
    columnas: [
      ["insumo", "Insumo"],
      ["cantidad", "Existencia", "number"],
      ["unidad", "Unidad"],
      ["consumo_semana", "Consumo semanal", "number"],
    ],
    max: 100,
  },
  historial_semanal: {
    de: "historial_semanal",
    titulo: "Semanas de ventas",
    clave: ["semana"],
    columnas: [
      ["semana", "Semana"],
      ["ventas", "Ventas", "number"],
      ["unidades", "Unidades", "number"],
    ],
    max: 520,
  },
  proveedores: {
    de: "proveedores",
    titulo: "Proveedores",
    clave: ["proveedor", "insumo"],
    columnas: [
      ["proveedor", "Proveedor"],
      ["insumo", "Producto"],
      ["precio", "Precio", "number"],
      ["entrega", "Entrega"],
      ["minimo", "Compra mínima", "number"],
    ],
    max: 100,
  },
};

export const ETIQUETAS = {
  nombre: "Nombre",
  tipo: "Sector",
  etapa: "Etapa",
  modalidad: "Cómo vendes",
  oferta: "Qué vendes",
  "clientes.perfil": "Tus clientes",
  moneda: "Moneda",
  ubicacion: "Ubicación",
  objetivos: "Qué quieres mejorar",
  "clientes.comentarios_frecuentes": "Comentarios de clientes",
};

export const leer = (objeto, ruta) =>
  ruta.split(".").reduce((valor, llave) => valor?.[llave], objeto);

export function poner(objeto, ruta, valor) {
  const [llave, ...resto] = ruta.split(".");
  return {
    ...objeto,
    [llave]: resto.length ? poner(objeto[llave], resto.join("."), valor) : valor,
  };
}

const limpio = (valor, tipo, max = 4000) => {
  if (tipo === "number")
    return Number.isFinite(valor) && valor >= 0 ? valor : null;
  return typeof valor === "string" ? valor.trim().slice(0, max).trim() : "";
};
const vacio = (valor) => valor == null || String(valor).trim() === "";
const iguales = (a, b) =>
  typeof a === "number" || typeof b === "number"
    ? a === b
    : normalizedIdentity(a) === normalizedIdentity(b);
const claveDe = (fila, campos) =>
  campos.map((campo) => normalizedIdentity(fila[campo])).join("|");

export function mergeExtraction(profile, detectado, fuente) {
  const next = BusinessSchema.parse(structuredClone(profile ?? {}));
  const origenes = {};
  const conflictos = [];
  const combinar = (destino, llave, nuevo, id, extra) => {
    if (vacio(nuevo)) return;
    if (vacio(destino[llave])) {
      destino[llave] = nuevo;
      origenes[id] = fuente;
    } else if (!iguales(destino[llave], nuevo))
      conflictos.push({ id, ...extra, actual: destino[llave], nuevo, fuente });
  };

  for (const [ruta, de] of Object.entries(CAMPOS)) {
    if (ruta === "modalidad" && !Object.hasOwn(MODALIDADES, detectado?.modalidad ?? "")) continue;
    const partes = ruta.split(".");
    const llave = partes.pop();
    combinar(
      partes.length ? leer(next, partes.join(".")) : next,
      llave,
      limpio(detectado?.[de], "text", ruta === "moneda" ? 12 : 4000),
      ruta,
      { etiqueta: ETIQUETAS[ruta] },
    );
  }

  const agregar = (ruta, textos) => {
    const lista = leer(next, ruta);
    for (const texto of textos) {
      const nuevo = limpio(texto, "text", 2000);
      if (!nuevo || lista.length >= 100 || lista.some((x) => iguales(x, nuevo)))
        continue;
      const hueco = lista.findIndex(vacio);
      if (hueco < 0) lista.push(nuevo);
      else lista[hueco] = nuevo;
      origenes[ruta] = fuente;
    }
  };
  agregar("objetivos", [detectado?.objetivo]);
  agregar("clientes.comentarios_frecuentes", detectado?.comentarios_clientes ?? []);

  for (const [tabla, { de, clave, columnas, max }] of Object.entries(TABLAS)) {
    const filas = leer(next, tabla);
    for (const cruda of detectado?.[de] ?? []) {
      const nueva = Object.fromEntries(
        columnas.map(([campo, , tipo]) => [campo, limpio(cruda?.[campo], tipo)]),
      );
      if (vacio(nueva[clave[0]])) continue;
      const id = claveDe(nueva, clave);
      const fila = filas.find((f) => claveDe(f, clave) === id);
      if (fila) {
        for (const [campo, titulo] of columnas)
          if (!clave.includes(campo))
            combinar(fila, campo, nueva[campo], `${tabla}|${id}|${campo}`, {
              tabla,
              clave: id,
              columna: campo,
              etiqueta: `${fila[clave[0]]} · ${titulo}`,
            });
      } else if (filas.length < max) {
        // shortcut: lo que pase del máximo del perfil se omite, avisar si aparece en uso real.
        filas.push(
          tabla === "productos" ? { id: crypto.randomUUID(), ...nueva } : nueva,
        );
        origenes[`${tabla}|${id}`] = fuente;
      }
    }
  }
  // El pronóstico lee el historial en orden; solo se ordena si las fechas lo permiten.
  if (next.historial_semanal.every((s) => /^\d{4}-\d{2}-\d{2}$/.test(s.semana)))
    next.historial_semanal.sort((a, b) => a.semana.localeCompare(b.semana));

  return { profile: BusinessSchema.parse(next), origenes, conflictos };
}

// Une varias lecturas [{ nombre, detectado }] en orden.
export function mergeAll(profile, lecturas, origenes = {}) {
  return lecturas.reduce(
    (previo, { nombre, detectado }) => {
      const paso = mergeExtraction(previo.profile, detectado, nombre);
      return {
        profile: paso.profile,
        origenes: { ...previo.origenes, ...paso.origenes },
        conflictos: [
          ...previo.conflictos,
          ...paso.conflictos.map((c) => ({
            ...c,
            fuenteActual: previo.origenes[c.id] || previo.origenes[`${c.tabla}|${c.clave}`],
          })),
        ],
      };
    },
    { profile: BusinessSchema.parse(profile ?? {}), origenes, conflictos: [] },
  );
}

// Aplica el valor que eligió el usuario para un conflicto.
export function resolveConflict(profile, conflicto, valor) {
  if (!conflicto.tabla) return poner(profile, conflicto.id, valor);
  const { clave } = TABLAS[conflicto.tabla];
  return poner(
    profile,
    conflicto.tabla,
    leer(profile, conflicto.tabla).map((fila) =>
      claveDe(fila, clave) === conflicto.clave
        ? { ...fila, [conflicto.columna]: valor }
        : fila,
    ),
  );
}

// Un dato por pregunta, aunque varios archivos lo contradigan.
export function groupConflicts(conflictos) {
  const grupos = new Map();
  for (const c of conflictos) {
    const grupo = grupos.get(c.id) || {
      ...c,
      opciones: [{ valor: c.actual, fuente: c.fuenteActual }],
    };
    if (!grupo.opciones.some((o) => iguales(o.valor, c.nuevo)))
      grupo.opciones.push({ valor: c.nuevo, fuente: c.fuente });
    grupos.set(c.id, grupo);
  }
  return [...grupos.values()];
}

// Texto visible de un valor guardado.
export const mostrar = (id, valor) =>
  id === "modalidad" ? MODALIDADES[valor] || valor
    : Array.isArray(valor) ? valor.join(" · ") : String(valor);

// Resumen legible de lo que agregó una lectura.
export function describeChanges(base, { profile, origenes }) {
  const ids = Object.keys(origenes);
  const campos = ids
    .filter((id) => ETIQUETAS[id])
    .map((id) => ({
      etiqueta: ETIQUETAS[id],
      texto: mostrar(id, leer(profile, id)),
      fuente: origenes[id],
    }));
  const tablas = Object.entries(TABLAS).flatMap(([tabla, { titulo, clave }]) => {
    const antes = leer(base, tabla)?.length ?? 0;
    const nuevas = leer(profile, tabla);
    const agregadas = nuevas.filter((fila) => origenes[`${tabla}|${claveDe(fila, clave)}`]);
    const completados = ids.filter((id) => id.startsWith(`${tabla}|`) && id.split("|").length > clave.length + 1).length;
    if (nuevas.length === antes && !completados) return [];
    const fuentes = [...new Set(ids.filter((id) => id.startsWith(`${tabla}|`)).map((id) => origenes[id]))];
    const partes = [];
    if (agregadas.length)
      partes.push(
        `${agregadas.length} ${agregadas.length === 1 ? "nuevo" : "nuevos"}: ${agregadas.slice(0, 4).map((f) => f[clave[0]]).join(", ")}${agregadas.length > 4 ? "…" : ""}`,
      );
    if (completados)
      partes.push(`${completados} ${completados === 1 ? "dato completado" : "datos completados"}`);
    return [{ etiqueta: titulo, texto: partes.join(" · "), fuente: fuentes.join(", ") }];
  });
  return [...campos, ...tablas];
}

// ---------- Archivos ----------
export const MAX_ARCHIVOS = 10;
export const MAX_BYTES = 10 * 1024 * 1024;
const EXTENSIONES = {
  jpg: ["imagen", "image/jpeg"],
  jpeg: ["imagen", "image/jpeg"],
  png: ["imagen", "image/png"],
  webp: ["imagen", "image/webp"],
  gif: ["imagen", "image/gif"],
  heic: ["imagen", "image/heic"],
  heif: ["imagen", "image/heif"],
  xlsx: ["excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  csv: ["excel", "text/csv"],
  pdf: ["pdf", "application/pdf"],
  docx: ["word", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  txt: ["texto", "text/plain"],
};
export const ACEPTA = "image/*,.xlsx,.csv,.pdf,.docx,.txt";

export function fileKind({ name = "", type = "" }) {
  const conocido = EXTENSIONES[name.split(".").pop().toLowerCase()];
  if (conocido) return { tipo: conocido[0], mime: conocido[1] };
  return type.startsWith("image/") ? { tipo: "imagen", mime: type } : null;
}

// Motivo en español para no aceptar un archivo, o "" si se puede leer.
export function fileProblem(file) {
  const kind = fileKind(file);
  if (!kind) return `No podemos leer "${file.name}". Usa imágenes, Excel, CSV, PDF, Word o texto.`;
  if (!file.size) return `"${file.name}" está vacío.`;
  // Las fotos se reducen antes de subir; su límite se revisa después.
  if (kind.tipo !== "imagen" && file.size > MAX_BYTES)
    return `"${file.name}" pesa más de 10 MB.`;
  return "";
}

// Quién del equipo lee cada tipo de archivo.
export const LECTORES = {
  imagen: "creador_contenido",
  excel: "metricas_negocio",
  pdf: "procesos_calidad",
  word: "investigador_clientes",
  texto: "contratista",
};
