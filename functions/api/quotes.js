import { COTIZACIONES_SQL } from "./_schema.js";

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
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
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

// GET /api/quotes -> ultimas cotizaciones (para el historial)
export async function onRequestGet({ request, env }) {
  if (!authorized(request, env)) {
    return json(request, { error: "no_autorizado" }, 401);
  }
  if (!env.DB) {
    return json(request, { error: "sin_base_de_datos" }, 500);
  }
  try {
    await asegurarTabla(env);
    const url = new URL(request.url);
    const limit = Math.max(1, Math.min(200, Number(url.searchParams.get("limit")) || 60));
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();

    let rows;
    if (q) {
      rows = await env.DB.prepare(
        `SELECT cot_num, creado, cliente, nit, envio, subtotal, descuento, iva, total
         FROM cotizaciones
         WHERE lower(cot_num) LIKE '%' || ?1 || '%'
            OR lower(coalesce(cliente,'')) LIKE '%' || ?1 || '%'
         ORDER BY creado DESC LIMIT ?2`
      )
        .bind(q, limit)
        .all();
    } else {
      rows = await env.DB.prepare(
        `SELECT cot_num, creado, cliente, nit, envio, subtotal, descuento, iva, total
         FROM cotizaciones ORDER BY creado DESC LIMIT ?1`
      )
        .bind(limit)
        .all();
    }
    return json(request, { quotes: rows.results || [] });
  } catch (e) {
    return json(request, { error: "excepcion", detail: String(e) }, 500);
  }
}

// POST /api/quotes -> guardar (INSERT OR REPLACE, idempotente por cot_num)
export async function onRequestPost({ request, env }) {
  if (!authorized(request, env)) {
    return json(request, { error: "no_autorizado" }, 401);
  }
  if (!env.DB) {
    return json(request, { error: "sin_base_de_datos" }, 500);
  }
  try {
    await asegurarTabla(env);
    const body = await request.json();
    const cotNum = String((body && body.cot_num) || "").slice(0, 40);
    if (!cotNum) {
      return json(request, { error: "falta_cot_num" }, 400);
    }
    const items = Array.isArray(body && body.items) ? body.items : [];
    if (!items.length) {
      return json(request, { error: "carrito_vacio" }, 400);
    }

    // Validacion basica de cada linea: codigo, nombre, cantidad y precio.
    const limpio = items.slice(0, 80).map(it => {
      const p = (it && it.producto) || {};
      return {
        producto: {
          codigo: String(p.codigo || "").slice(0, 40),
          producto: String(p.producto || "").slice(0, 300),
          unidades: Number(p.unidades) || 1,
          esOferta: !!p.esOferta,
          imagen: typeof p.imagen === "string" ? p.imagen.slice(0, 300) : "",
        },
        cantidad: Math.max(1, Math.min(99999, Number(it.cantidad) || 1)),
        modo: it.modo === "uds" ? "uds" : "paq",
        unitPrice: Math.max(0, Number(it.unitPrice) || 0),
      };
    });

    const num = v => (isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : 0);
    const creado = Date.now();

    await env.DB.prepare(
      `INSERT OR REPLACE INTO cotizaciones
        (cot_num, creado, cliente, nit, direccion, delivery, envio, items_json,
         subtotal, descuento, iva, total, pay_url)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`
    )
      .bind(
        cotNum,
        creado,
        String((body && body.cliente) || "").slice(0, 200),
        String((body && body.nit) || "").slice(0, 40),
        String((body && body.direccion) || "").slice(0, 300),
        String((body && body.delivery) || "").slice(0, 60),
        (body && body.envio) === "ciudad" ? "ciudad" : "interior",
        JSON.stringify(limpio),
        num(body && body.subtotal),
        num(body && body.descuento),
        num(body && body.iva),
        num(body && body.total),
        String((body && body.pay_url) || "").slice(0, 300)
      )
      .run();

    return json(request, { ok: true, cot_num: cotNum });
  } catch (e) {
    return json(request, { error: "excepcion", detail: String(e) }, 500);
  }
}
