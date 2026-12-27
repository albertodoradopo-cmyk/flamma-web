// Panel interno de Flamma: guarda y lee los datos (stock, pedidos, caja...) en Netlify Blobs.
// Protegido con la contraseña de la variable de entorno PANEL_PASSWORD.
const { getStore, connectLambda } = require("@netlify/blobs");

const json = (statusCode, obj) => ({
  statusCode,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  body: JSON.stringify(obj),
});

exports.handler = async (event) => {
  const PASS = process.env.PANEL_PASSWORD;
  if (!PASS) return json(500, { error: "Falta PANEL_PASSWORD en Netlify" });
  const key = event.headers["x-panel-key"] || event.headers["X-Panel-Key"];
  if (key !== PASS) return json(401, { error: "Contraseña incorrecta" });

  connectLambda(event);
  const store = getStore("flamma-panel");

  if (event.httpMethod === "GET") {
    const data = await store.get("data", { type: "json" });
    return json(200, { data: data || null });
  }

  if (event.httpMethod === "PUT") {
    let body;
    try { body = JSON.parse(event.body || "{}"); } catch (e) { return json(400, { error: "JSON inválido" }); }
    const incoming = body.data;
    if (!incoming || typeof incoming !== "object") return json(400, { error: "Sin datos" });
    const current = await store.get("data", { type: "json" });
    const curRev = (current && current.rev) || 0;
    if (current && body.rev !== curRev) {
      return json(409, { error: "Alguien ha guardado cambios antes que tú. Recarga para verlos.", rev: curRev });
    }
    incoming.rev = curRev + 1;
    incoming.updated = new Date().toISOString();
    await store.setJSON("data", incoming);
    // copia diaria por si alguien borra algo sin querer
    await store.setJSON("backup-" + incoming.updated.slice(0, 10), incoming);
    return json(200, { ok: true, rev: incoming.rev, updated: incoming.updated });
  }

  return json(405, { error: "Método no permitido" });
};
