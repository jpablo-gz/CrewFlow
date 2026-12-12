import { z } from "zod";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { slug, perfil } from "./hoja_calculo.mjs";
import { AZUL, GRIS, BLANCO, CARTA, limpio, envolver, pdf } from "./orden_compra.mjs";

const input = z.object({
  titulo: z.string().min(1).max(80).describe("p. ej. 'Apertura de tienda'"),
  secciones: z
    .array(
      z.object({
        nombre: z.string().min(1).max(60).describe("p. ej. 'Antes de abrir'"),
        items: z
          .array(
            z.object({
              tarea: z.string().min(1).max(200),
              frecuencia: z.string().max(30).optional().describe("Diario, semanal, cada turno…"),
              responsable: z.string().max(40).optional().describe("Rol, nunca nombre de cliente"),
            }),
          )
          .min(1)
          .max(30),
      }),
    )
    .min(1)
    .max(10),
  notas: z.string().max(400).optional(),
});

export default {
  name: "checklist_pdf",
  agentes: ["procesos_calidad", "planificador_operaciones"],
  descripcion:
    "Genera un checklist imprimible en PDF (título, secciones, casillas, frecuencia y responsable por tarea, espacio para firma). Úsala para procesos de apertura, cierre, limpieza, calidad o recepción de mercancía.",
  input,
  disponible: () => true,
  async run(raw, ctx = {}) {
    const inp = input.parse(raw ?? {});
    const p = perfil(ctx.profile);
    const doc = await PDFDocument.create();
    doc.setTitle(limpio(inp.titulo));
    doc.setCreator("CrewFlow");
    const f = await doc.embedFont(StandardFonts.Helvetica);
    const fb = await doc.embedFont(StandardFonts.HelveticaBold);
    const [W, H] = CARTA, M = 48, colF = W - M - 190, colR = W - M - 95;
    let page, y;
    const txt = (s, x, yy, { size = 10, font = f, color = rgb(0.1, 0.1, 0.1) } = {}) => page.drawText(limpio(s), { x, y: yy, size, font, color });
    const nueva = () => {
      page = doc.addPage(CARTA);
      page.drawRectangle({ x: 0, y: H - 80, width: W, height: 80, color: AZUL });
      txt(inp.titulo, M, H - 42, { size: 18, font: fb, color: BLANCO });
      txt(p.nombre || "", M, H - 62, { size: 9, color: BLANCO });
      txt("Fecha: ____________", W - M - 120, H - 50, { size: 10, color: BLANCO });
      txt("Frecuencia", colF, H - 100, { size: 8, font: fb, color: GRIS });
      txt("Responsable", colR, H - 100, { size: 8, font: fb, color: GRIS });
      y = H - 120;
    };
    nueva();
    let total = 0;
    for (const s of inp.secciones) {
      if (y < 120) nueva();
      y -= 8;
      txt(s.nombre.toUpperCase(), M, y, { size: 10, font: fb, color: AZUL });
      page.drawLine({ start: { x: M, y: y - 5 }, end: { x: W - M, y: y - 5 }, thickness: 0.6, color: AZUL });
      y -= 22;
      for (const it of s.items) {
        const lineas = envolver(it.tarea, f, 10, colF - M - 30);
        if (y - 14 * lineas.length < 90) nueva();
        page.drawRectangle({ x: M, y: y - 2, width: 11, height: 11, borderColor: rgb(0.2, 0.2, 0.2), borderWidth: 1 });
        lineas.forEach((l, j) => txt(l, M + 22, y - 14 * j));
        txt(it.frecuencia || "", colF, y, { size: 9, color: GRIS });
        txt(it.responsable || "", colR, y, { size: 9, color: GRIS });
        y -= 14 * lineas.length + 8;
        total++;
      }
    }
    if (inp.notas) {
      if (y < 130) nueva();
      y -= 6;
      txt("NOTAS", M, y, { size: 8, font: fb, color: AZUL });
      for (const l of envolver(inp.notas, f, 9, W - 2 * M)) { y -= 13; txt(l, M, y, { size: 9 }); }
    }
    doc.getPages().forEach((pg, i, all) => {
      page = pg;
      pg.drawLine({ start: { x: M, y: 60 }, end: { x: M + 200, y: 60 }, thickness: 0.5, color: GRIS });
      txt("Revisó (nombre y firma)", M, 47, { size: 8, color: GRIS });
      txt(`Página ${i + 1} de ${all.length}`, W - M - 60, 47, { size: 8, color: GRIS });
    });

    return {
      resumen: `Checklist PDF "${inp.titulo}": ${inp.secciones.length} secciones, ${total} tareas con casilla, frecuencia y responsable; ${doc.getPageCount()} página(s) para imprimir.`.slice(0, 300),
      archivo: await pdf(doc, `checklist-${slug(inp.titulo)}.pdf`, {
        tipo: "lista",
        items: inp.secciones.flatMap((s) => s.items.map((it) => `${s.nombre}: ${it.tarea}`)).slice(0, 12),
      }),
    };
  },
};
