// Public test recipient, deliberately independent from the café and supplier contacts.
export const WHATSAPP_TEST_PHONE = "56938604638";
export const WHATSAPP_TEST_LABEL = "+56 9 3860 4638";
export const WHATSAPP_MODES = ["meta", "twilio", "twilio-trial"];
export function whatsappConfig(env) {
  const mode = env.N8N_WHATSAPP_MODE || "meta";
  let endpoint;
  try {
    endpoint = new URL(env.N8N_WHATSAPP_WEBHOOK_URL);
    if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password ||
        !endpoint.pathname.startsWith("/webhook/") || endpoint.search || endpoint.hash)
      endpoint = null;
  } catch { endpoint = null; }
  const configured = !!(WHATSAPP_MODES.includes(mode) && endpoint &&
    env.N8N_WHATSAPP_WEBHOOK_SECRET && env.SUPABASE_SERVICE_ROLE_KEY);
  return { mode, configured, templateOnly: mode === "twilio-trial",
    liveEnabled: configured && mode !== "twilio-trial" && env.N8N_WHATSAPP_LIVE_ENABLED === "true" };
}

// A generic HTTP 200, a demo template or an acknowledgement for another order
// must never mark a real purchase as sent.
export function acceptedMessageId(body, { mode, orderId, test, to }) {
  const provider = mode === "meta" ? "meta" : "twilio";
  if (!body || body.provider !== provider || body.mode !== mode ||
      body.orderId !== orderId || body.test !== test || body.to !== to ||
      typeof body.messageId !== "string") return null;
  if (mode === "twilio-trial" && (!test || to !== WHATSAPP_TEST_PHONE)) return null;
  if (provider === "meta") return /^wamid\.[A-Za-z0-9+/=_-]{1,500}$/.test(body.messageId) ? body.messageId : null;
  return /^SM[0-9a-f]{32}$/i.test(body.messageId) &&
    ["accepted", "queued", "sending", "sent", "delivered", "read"].includes(body.status)
    ? body.messageId : null;
}
export function dispatchTarget(order, test = true) {
  const phone = test
    ? WHATSAPP_TEST_PHONE
    : String(order.supplier_phone || "").replace(/\D/g, "");
  if (!/^[1-9]\d{7,14}$/.test(phone))
    throw new Error("Completa un WhatsApp válido con código de país.");
  return phone;
}
