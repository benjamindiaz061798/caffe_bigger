import { createClient } from "@supabase/supabase-js";
import { messageForOrder } from "../../../../lib/purchasing/domain.mjs";
import { dispatchTarget, whatsappConfig, acceptedMessageId } from "../../../../lib/purchasing/whatsapp.mjs";
export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };
export async function GET(request) {
  if (!request.headers.get("authorization")?.startsWith("Bearer "))
    return Response.json({ error: "Inicia sesión." }, { status: 401, headers });
  return Response.json(
    whatsappConfig(process.env),
    { headers },
  );
}
export async function POST(request) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer "))
    return Response.json({ error: "Inicia sesión." }, { status: 401, headers });
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return Response.json(
      { error: "Origen no permitido." },
      { status: 403, headers },
    );
  if (Number(request.headers.get("content-length")) > 2048)
    return Response.json(
      { error: "Solicitud demasiado grande." },
      { status: 413, headers },
    );
  const webhook = process.env.N8N_WHATSAPP_WEBHOOK_URL,
    secret = process.env.N8N_WHATSAPP_WEBHOOK_SECRET;
  const serverKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const config = whatsappConfig(process.env);
  if (!config.configured)
    return Response.json(
      {
        error:
          "n8n todavía no está conectado. Usa el envío manual o la prueba manual.",
      },
      { status: 503, headers },
    );
  let endpoint;
  try {
    endpoint = new URL(webhook);
    if (endpoint.protocol !== "https:") throw new Error();
  } catch {
    return Response.json(
      { error: "La conexión de n8n requiere una URL HTTPS válida." },
      { status: 503, headers },
    );
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const db = createClient(url, key, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(url, serverKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  let order, test;
  try {
    const input = await request.json();
    if (
      !/^[0-9a-f-]{36}$/i.test(input.orderId) ||
      typeof input.test !== "boolean"
    )
      throw new Error("Pedido inválido.");
    test = input.test;
    if (!test && !config.liveEnabled)
      return Response.json(
        {
          error:
            config.templateOnly
              ? "Twilio está en prueba: solo permite una plantilla de ejemplo. Los pedidos reales requieren activar el servicio."
              : "El envío a proveedores está desactivado hasta completar la prueba.",
        },
        { status: 409, headers },
      );
    // RLS validates the bridged Firebase session, active membership and order ownership.
    const result = await db
      .from("purchase_orders")
      .select("*,items:purchase_order_items(*)")
      .eq("id", input.orderId)
      .single();
    if (result.error || result.data?.status !== "prepared")
      return Response.json(
        { error: "Pedido no disponible para enviar." },
        { status: 403, headers },
      );
    order = result.data;
    order.items.sort((a, b) => a.position - b.position);
    const to = dispatchTarget(order, test);
    const text = config.templateOnly ? undefined :
      (test ? "[PRUEBA BIGGER · NO ES UN PEDIDO REAL]\n\n" : "") +
      messageForOrder(order);
    if (text && text.length > (config.mode === "twilio" ? 1600 : 4096))
      return Response.json(
        {
          error:
            "El mensaje supera el límite de WhatsApp. Divide los productos en pedidos más pequeños antes de enviarlo.",
        },
        { status: 422, headers },
      );
    const claimed = await db.rpc("claim_purchase_dispatch", {
      p_order_id: order.id,
      p_test: test,
    });
    if (claimed.error)
      return Response.json(
        {
          error:
            "Ya existe un intento para este pedido. Revisa el registro y WhatsApp antes de volver a enviar.",
        },
        { status: 409, headers },
      );
    let messageId = null;
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          "X-Bigger-Secret": secret,
        },
        body: JSON.stringify({
          orderId: order.id,
          idempotencyKey: `${order.id}:${test ? "test" : "live"}`,
          test,
          to,
          message: text,
          mode: config.mode,
        }),
        signal: AbortSignal.timeout(20000),
      });
      const body = await response.json();
      if (response.ok)
        messageId = acceptedMessageId(body, { mode: config.mode, orderId: order.id, test, to });
    } catch {
      /* The provider may accept before a timeout: never automatically resend. */
    }
    const finished = await admin.rpc("finish_purchase_dispatch", {
      p_order_id: order.id,
      p_test: test,
      p_message_id: messageId,
    });
    if (finished.error || !messageId)
      return Response.json(
        {
          error:
            "Resultado de envío sin confirmar. Revisa n8n y WhatsApp: no reintentes a ciegas porque podría duplicarse.",
        },
        { status: 502, headers },
      );
    return Response.json({ messageId, test, accepted: true, templateOnly: config.templateOnly }, { headers });
  } catch {
    return Response.json(
      { error: "No se pudo procesar la solicitud de WhatsApp." },
      { status: 400, headers },
    );
  }
}
