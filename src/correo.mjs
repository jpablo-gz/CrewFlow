// Envío de correo por la API de Resend. Sin configurar, la recuperación sigue con el código guardado.
export const correoListo = () => Boolean(process.env.RESEND_API_KEY && process.env.CREWFLOW_CORREO && process.env.CREWFLOW_URL);

export async function enviarCorreo({ para, asunto, texto }) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: process.env.CREWFLOW_CORREO, to: [para], subject: asunto, text: texto }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`El correo no salió (${r.status}).`);
}
