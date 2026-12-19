// Lee el archivo en el navegador: al servidor solo llegan las filas ya revisadas.
import { aTexto, leerCsv } from "../../../src/importar.mjs";

export async function leerArchivo(archivo) {
  const ext = archivo.name.split(".").pop().toLowerCase();
  if (archivo.size > 10 * 1024 * 1024) throw new Error("El archivo pesa más de 10 MB. Expórtalo por partes.");
  const buffer = await archivo.arrayBuffer();
  const firma = new Uint8Array(buffer.slice(0, 4));
  if (firma[0] === 0xd0 && firma[1] === 0xcf) throw new Error("Es un Excel antiguo (.xls). Ábrelo y guárdalo como .xlsx o CSV.");
  // Se mira el contenido: hay sistemas que exportan un CSV con nombre .xls.
  if (firma[0] === 0x50 && firma[1] === 0x4b) {
    const { default: leerExcel } = await import("read-excel-file/browser");
    try {
      return (await leerExcel(archivo)).map((h) => ({ nombre: h.sheet, filas: h.data }));
    } catch {
      throw new Error("No pudimos abrir ese Excel. Guárdalo otra vez como .xlsx o CSV y vuelve a intentarlo.");
    }
  }
  if (!["csv", "txt", "tsv", "xls"].includes(ext)) throw new Error("Usa un archivo de Excel (.xlsx) o CSV.");
  const texto = aTexto(buffer);
  if (/^\s*<(!doctype|html|table|\?xml)/i.test(texto)) throw new Error("Ese archivo es una página web con nombre de Excel. Ábrelo en Excel y guárdalo como .xlsx.");
  return [{ nombre: "", filas: leerCsv(texto) }];
}
