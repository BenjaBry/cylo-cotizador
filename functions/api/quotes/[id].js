import { COTIZACIONES_SQL } from "../_schema.js";

// GET    /api/quotes/:cot_num -> cotizacion completa (para re-renderizar el PDF)
// DELETE /api/quotes/:cot_num -> eliminarla (con la misma clave)
//
// Autenticacion: header "x-cylo-key" (o ?key=) igual a env.COTIZADOR_KEY.

const CORS_ORIGINS = [
  "https://cotizador.gtlatam.tech",
  "https://cyloguatemala.me",
  "https://www.cyloguatemala.me",
];

function corsFor(request) {
  const origin = request.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin":
      CORS_ORIGINS.indexOf(origin) !== -1 ? origin : CORS_ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-CYLO-Key",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(request, body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsFor(request) },
  });
}

function authorized(request, env) {
  const expected = (env && env.COTIZADOR_KEY) || "CYLO2026";
  const provided =
    request.headers.get("x-cylo-key") ||
    new URL(request.url).searchParams.get("key") ||
    "";
  return provided === expected;
}

/** Crea la tabla si es la primera vez (idempotente, una vez por isolado). */
let tablaLista = false;
async function asegurarTabla(env) {
  if (tablaLista) return;
  await env.DB.exec(COTIZACIONES_SQL);
  tablaLista = true;
}

export async function onRequestOptions(request) {
  return new Response(null, { status: 204, headers: corsFor(request) });
}

export async function onRequestGet({ request, env, params }) {
  if (!authorized(request, env)) {
    return json(request, { error: "no_autorizado" }, 401);
  }
  if (!env.DB) {
    return json(request, { error: "sin_base_de_datos" }, 500);
  }
  try {
    await asegurarTabla(env);
    const cotNum = String((params && params.id) || "").slice(0, 40);
    const row = await env.DB.prepare(
      `SELECT cot_num, creado, cliente, nit, direccion, delivery, envio,
              items_json, subtotal, descuento, iva, total, pay_url
       FROM cotizaciones WHERE cot_num = ?1`
    )
      .bind(cotNum)
      .first();

    if (!row) {
      return json(request, { error: "no_encontrada" }, 404);
    }
    let items = [];
    try {
      items = JSON.parse(row.items_json || "[]");
    } catch (e) {}
    delete row.items_json;
    return json(request, { quote: { ...row, items } });
  } catch (e) {
    return json(request, { error: "excepcion", detail: String(e) }, 500);
  }
}

export async function onRequestDelete({ request, env, params }) {
  if (!authorized(request, env)) {
    return json(request, { error: "no_autorizado" }, 401);
  }
  if (!env.DB) {
    return json(request, { error: "sin_base_de_datos" }, 500);
  }
  try {
    await asegurarTabla(env);
    const cotNum = String((params && params.id) || "").slice(0, 40);
    const res = await env.DB.prepare(
      `DELETE FROM cotizaciones WHERE cot_num = ?1`
    )
      .bind(cotNum)
      .run();
    return json(request, { ok: true, borradas: res.meta ? res.meta.changes : 0 });
  } catch (e) {
    return json(request, { error: "excepcion", detail: String(e) }, 500);
  }
}
