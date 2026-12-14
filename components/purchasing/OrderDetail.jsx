"use client";
import { useEffect, useRef, useState } from "react";
import OrderTotals from "./OrderTotals";
import Invoices from "./Invoices";
import { money } from "../../lib/purchasing/domain.mjs";
import { getPurchaseAccessToken } from "../../lib/purchasing/identity";
import {
  WHATSAPP_TEST_PHONE,
  WHATSAPP_TEST_LABEL,
} from "../../lib/purchasing/whatsapp.mjs";
import {
  unitLabel,
  messageForOrder,
  orderCode,
  quantityLabel,
  whatsappUrl,
} from "../../lib/purchasing/domain.mjs";
import {
  Button,
  StatusBadge,
  formatDate,
  Copy,
  MessageCircle,
  RotateCcw,
  CheckCheck,
  Edit3,
  AlertCircle,
} from "./shared";
export default function OrderDetail({
  order,
  supplier,
  onRepeat,
  onContinue,
  onConfirm,
  onEditSupplier,
  onNotice,
  busy,
  onReceive,
  invoices,
  onSaved,
}) {
  const [sending, setSending] = useState(false),
    [sendError, setSendError] = useState("");
  const [automation, setAutomation] = useState({
    configured: false,
    liveEnabled: false,
  });
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = await getPurchaseAccessToken();
        const response = await fetch("/api/purchases/whatsapp", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (response.ok) {
          const config = await response.json();
          if (active) setAutomation(config);
        }
      } catch {
        /* The manual flow stays available when automation is unavailable. */
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  const [receivedDate, setReceivedDate] = useState(
    new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" }),
  );
  async function send(test) {
    if (
      sending ||
      !window.confirm(
        test
          ? `¿Enviar ${automation.templateOnly ? "una plantilla de ejemplo de Twilio (sin los productos del pedido)" : "una prueba del pedido"} a ${WHATSAPP_TEST_LABEL} mediante n8n?`
          : "¿Enviar este pedido real al WhatsApp del proveedor mediante n8n?",
      )
    )
      return;
    setSending(true);
    setSendError("");
    try {
      const token = await getPurchaseAccessToken();
      const response = await fetch("/api/purchases/whatsapp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ orderId: order.id, test }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      await onSaved();
      onNotice(
        test
          ? (result.templateOnly ? "Plantilla de ejemplo aceptada por Twilio. Revisa el teléfono. El pedido sigue sin enviarse." : "Prueba aceptada por WhatsApp. Revisa el teléfono de prueba.")
          : "Pedido aceptado por WhatsApp y registrado como realizado.",
      );
    } catch (e) {
      setSendError(e.message);
    } finally {
      setSending(false);
    }
  }
  const [ack, setAck] = useState(false),
    [confirming, setConfirming] = useState(false),
    textRef = useRef();
  let url;
  try {
    url = whatsappUrl({
      ...order,
      supplier_phone: order.supplier_phone || supplier?.phone,
    });
  } catch {}
  const message = messageForOrder(order);
  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      onNotice("Mensaje copiado. Ya puedes pegarlo donde necesites.");
    } catch {
      textRef.current?.focus();
      textRef.current?.select();
      onNotice("Selecciona y copia el texto del mensaje.");
    }
  }
  return (
    <div className="order-detail">
      <div className="order-detail-meta">
        <StatusBadge status={order.status} order={order} />
        <span>{formatDate(order.created_at)}</span>
      </div>
      <p className="detail-provider">{order.supplier_name}</p>
      <p className="muted">
        {orderCode(order)} · {order.items.length}{" "}
        {order.items.length === 1 ? "producto" : "productos"} ·{" "}
        {order.supplier_phone || supplier?.phone || "WhatsApp por completar"}
      </p>
      <div className="detail-summary">
        {order.items.map((i) => (
          <div key={i.product_id}>
            <span>
              <b>{i.name}</b>
              <small>{i.presentation}</small>
            </span>
            <strong>
              {quantityLabel(i.quantity)} {unitLabel(i.unit, i.quantity)}
              <small>
                {i.unit_price == null
                  ? "Precio histórico no registrado"
                  : `${money(i.unit_price)} neto c/u · ${money(Math.round(i.quantity * i.unit_price))} neto`}
              </small>
            </strong>
          </div>
        ))}
      </div>
      <OrderTotals order={order} />
      {order.status === "draft" ? (
        <div className="draft-detail-action">
          <p>
            Pendiente por hacer.{" "}
            {order.note ||
              "Revisa las cantidades y prepara el mensaje cuando esté listo."}
          </p>
          <Button onClick={() => onContinue(order)}>
            <Edit3 size={17} />
            Continuar borrador
          </Button>
        </div>
      ) : (
        <>
          <label className="message-label">
            Mensaje del pedido
            <textarea
              ref={textRef}
              readOnly
              value={message}
              rows={9}
              aria-label="Mensaje del pedido"
            />
          </label>
          <div className="share-actions">
            <Button variant="outline" onClick={copy}>
              <Copy size={16} />
              Copiar mensaje
            </Button>
            {url ? (
              <a
                className="btn whatsapp"
                href={url}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={18} />4 · Abrir WhatsApp del proveedor
              </a>
            ) : (
              <Button
                variant="outline"
                onClick={() =>
                  supplier
                    ? onEditSupplier(supplier)
                    : onNotice("El proveedor no está disponible.")
                }
              >
                <Edit3 size={16} />
                Completar WhatsApp
              </Button>
            )}
          </div>
          {order.status === "prepared" && (
            <section className="automation-actions">
              <h3>Enviar con n8n</h3>
              <p>
                Destino de prueba: {WHATSAPP_TEST_LABEL}. Las pruebas no cambian
                el estado del pedido.
              </p>
              {automation.templateOnly && (
                <p className="share-note">
                  Modo de prueba de Twilio: envía una plantilla de ejemplo, sin productos,
                  cantidades ni precios del pedido. Para automatizar pedidos personalizados
                  falta habilitar el servicio completo. Puedes enviar el pedido manualmente.
                </p>
              )}
              {!automation.configured && (
                <p className="share-note">
                  El envío automático está pendiente de activación. Puedes usar
                  WhatsApp manual mientras tanto.
                </p>
              )}
              <div className="share-actions">
                <Button
                  variant="outline"
                  busy={sending}
                  disabled={busy || sending || !automation.configured}
                  onClick={() => send(true)}
                >
                  {automation.templateOnly ? "Probar conexión de WhatsApp" : "Enviar prueba con n8n"}
                </Button>
                <Button
                  busy={sending}
                  disabled={
                    busy || sending || !automation.configured || !automation.liveEnabled
                  }
                  onClick={() => send(false)}
                >
                  Enviar pedido real con n8n
                </Button>
                <a
                  className="btn outline"
                  target="_blank"
                  rel="noreferrer"
                  href={whatsappUrl({
                    ...order,
                    supplier_phone: WHATSAPP_TEST_PHONE,
                    note: `PRUEBA · NO ES UN PEDIDO REAL. ${order.note || ""}`,
                  })}
                >
                  Prueba manual · {WHATSAPP_TEST_LABEL}
                </a>
              </div>
              {sendError && (
                <p className="form-error" role="alert">
                  {sendError}
                </p>
              )}
            </section>
          )}
          {!url && (
            <p className="share-note">
              <AlertCircle size={15} />
              Falta el número con código de país. Puedes agregarlo o copiar el
              mensaje y compartirlo manualmente.
            </p>
          )}
          <p className="share-note">
            Abrir el chat no confirma un envío. Revisa el mensaje y presiona
            Enviar dentro de WhatsApp.
          </p>
          {order.status === "prepared" && (
            <div className="manual-confirmation">
              {confirming ? (
                <>
                  <label>
                    <input
                      type="checkbox"
                      checked={ack}
                      onChange={(e) => setAck(e.target.checked)}
                    />
                    <span>
                      Confirmo que envié este pedido al proveedor. Este registro
                      es una declaración mía, no una confirmación de WhatsApp.
                    </span>
                  </label>
                  <Button
                    busy={busy}
                    disabled={!ack}
                    onClick={() => onConfirm(order.id)}
                  >
                    <CheckCheck size={17} />
                    Registrar mi confirmación
                  </Button>
                </>
              ) : (
                <button
                  className="text-button"
                  onClick={() => setConfirming(true)}
                >
                  <CheckCheck size={17} />
                  Ya lo envié, registrar confirmación
                </button>
              )}
            </div>
          )}
          {order.confirmed_at && (
            <p className="confirmation-date">
              <CheckCheck size={16} />
              Realizado el {formatDate(order.confirmed_at)}.
            </p>
          )}
        </>
      )}
      {order.status === "confirmed" && (
        <section className="purchase-costs">
          <h3>Recepción del pedido</h3>
          <label>
            Fecha de recepción
            <input
              type="date"
              value={receivedDate}
              onChange={(e) => setReceivedDate(e.target.value)}
              max={new Date().toLocaleDateString("en-CA", {
                timeZone: "America/Santiago",
              })}
              min={new Date(order.confirmed_at).toLocaleDateString("en-CA", {
                timeZone: "America/Santiago",
              })}
            />
          </label>
          <Button
            busy={busy}
            disabled={!receivedDate}
            onClick={() => onReceive(order.id, receivedDate)}
          >
            Registrar como recepcionado
          </Button>
        </section>
      )}
      <Invoices
        order={order}
        invoices={invoices}
        onSaved={onSaved}
        onNotice={onNotice}
      />
      <div className="detail-footer">
        <Button variant="ghost" onClick={() => onRepeat(order)}>
          <RotateCcw size={16} />
          Repetir como nuevo pedido
        </Button>
      </div>
    </div>
  );
}
