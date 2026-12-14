// Public test recipient, deliberately independent from the café and supplier contacts.
export const WHATSAPP_TEST_PHONE = "56938604638";
export const WHATSAPP_TEST_LABEL = "+56 9 3860 4638";
export function dispatchTarget(order, test = true) {
  const phone = test
    ? WHATSAPP_TEST_PHONE
    : String(order.supplier_phone || "").replace(/\D/g, "");
  if (!/^[1-9]\d{7,14}$/.test(phone))
    throw new Error("Completa un WhatsApp válido con código de país.");
  return phone;
}
