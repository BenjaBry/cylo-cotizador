// Crea un checkout de Recurrente con el detalle real de la cotizacion.
// La clave secreta vive SOLO en las variables de entorno de Cloudflare
// (RECURRENTE_SECRET_KEY); nunca llega al navegador.
//
// body: { items: [{name, description?, price, qty}], skip_iva?: boolean, expires_in_hours?: number }
//   - items: productos del carrito (price en quetzales por unidad, sin IVA).
//   - skip_iva: true cuando el cliente NO pide factura (no se agrega IVA).
// Agrega al checkout: linea de IVA (5%), linea de comision de Recurrente
// (5.25% + Q2, cuenta personal, la cubre el cliente) e items con cantidad real.

const CORS_ORIGINS = ["https://cyloguatemala.me", "https://www.cyloguatemala.me", "https://cotizador.gtlatam.tech"];

function corsFor(request) {
  const origin = request.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": CORS_ORIGINS.indexOf(origin) !== -1 ? origin : CORS_ORIGINS[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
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

export async function onRequestOptions(request) {
  return new Response(null, { status: 204, headers: corsFor(request) });
}

export async function onRequestPost({ request, env }) {
  try {
    const secret = env.RECURRENTE_SECRET_KEY;
    if (!secret) {
      return json(request, { error: "falta_configurar_clave" }, 500);
    }

    const body = await request.json();
    const raw = Array.isArray(body && body.items) ? body.items.slice(0, 50) : [];
    const skipIva = body && body.skip_iva === true;
    const expires = Math.max(24, Math.min(720, Number(body && body.expires_in_hours) || 720));
    const items = [];

    for (const it of raw) {
      const name = String((it && it.name) || "").slice(0, 120);
      const description = String((it && it.description) || "").slice(0, 160);
      const price = Number(it && it.price);
      const qty = Math.max(1, Math.min(999, Math.round(Number(it && it.qty) || 1)));
      if (!name || !isFinite(price) || price <= 0) continue;
      const item = {
        name,
        currency: "GTQ",
        quantity: qty,
        amount_in_cents: Math.round(price * 100),
      };
      if (description) item.description = description;
      items.push(item);
    }

    if (!items.length) {
      return json(request, { error: "carrito_vacio" }, 400);
    }

    // Total neto de productos (precio x cantidad).
    const cents = items.reduce((s, it) => s + it.amount_in_cents * it.quantity, 0);
    if (cents < 500) {
      return json(request, { error: "monto_minimo_q5" }, 400);
    }

    if (!skipIva) {
      items.push({
        name: "IVA (5%)",
        currency: "GTQ",
        quantity: 1,
        amount_in_cents: Math.round(cents * 0.05),
      });
    }

    const baseConIva = skipIva ? cents : cents + Math.round(cents * 0.05);
    items.push({
      name: "Comision de pago en linea (5.25% + Q2)",
      currency: "GTQ",
      quantity: 1,
      amount_in_cents: Math.round(baseConIva * 0.0525) + 200,
    });

    const res = await fetch("https://app.recurrente.com/api/checkouts", {
      method: "POST",
      headers: {
        "X-SECRET-KEY": secret,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        items,
        expires_in_hours: expires,
        success_url: "https://cyloguatemala.me/contacto.html#pago",
        cancel_url: "https://cyloguatemala.me/",
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.checkout_url) {
      return json(request, { error: "recurrente_rechazo", detail: data }, 502);
    }

    return json(request, { checkout_url: data.checkout_url, id: data.id });
  } catch (e) {
    return json(request, { error: "excepcion", detail: String(e) }, 500);
  }
}
