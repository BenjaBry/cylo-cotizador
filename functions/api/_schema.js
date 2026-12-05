// Tabla de cotizaciones para Cloudflare D1.
// Se auto-crea al primer request (CREATE TABLE IF NOT EXISTS); no hace falta
// ejecutar nada a mano en el dashboard, solo crear el binding "DB".

export const COTIZACIONES_SQL = [
  "CREATE TABLE IF NOT EXISTS cotizaciones (cot_num TEXT PRIMARY KEY, creado INTEGER NOT NULL, cliente TEXT, nit TEXT, direccion TEXT, delivery TEXT, envio TEXT NOT NULL DEFAULT 'interior', items_json TEXT NOT NULL, subtotal REAL NOT NULL DEFAULT 0, descuento REAL NOT NULL DEFAULT 0, iva REAL NOT NULL DEFAULT 0, total REAL NOT NULL DEFAULT 0, pay_url TEXT);",
  "CREATE INDEX IF NOT EXISTS idx_cotizaciones_creado ON cotizaciones(creado DESC);",
].join("\n");

