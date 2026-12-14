"use client";
import { useState } from "react";
import { getSupabase } from "../../lib/purchasing/cloud";
import { money } from "../../lib/purchasing/domain.mjs";
import { Button } from "./shared";
export default function Invoices({ order, invoices = [], onSaved, onNotice }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function upload(event) {
    event.preventDefault();
    setError("");
    const form = event.currentTarget,
      fields = new FormData(form),
      file = fields.get("file");
    const amount = Number(fields.get("amount")),
      issued = fields.get("issued_on"),
      number = String(fields.get("invoice_number") || "").trim();
    const types = {
      "application/pdf": "pdf",
      "image/jpeg": "jpg",
      "image/png": "png",
    };
    if (!file?.size || !types[file.type] || file.size > 10485760) {
      setError("Selecciona PDF, JPG o PNG de hasta 10 MB.");
      return;
    }
    if (!number || !issued || !Number.isSafeInteger(amount) || amount <= 0) {
      setError("Completa número, fecha y total entero positivo.");
      return;
    }
    const db = getSupabase(),
      object_path = `${order.workspace_id}/${order.id}/${crypto.randomUUID()}.${types[file.type]}`;
    setBusy(true);
    let uploaded = false,
      committed = false;
    try {
      const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
      const signature =
        file.type === "application/pdf"
          ? String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-"
          : file.type === "image/jpeg"
            ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
            : [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
      if (!signature)
        throw new Error("El contenido del archivo no coincide con su formato.");
      const result = await db.storage
        .from("purchase-invoices")
        .upload(object_path, file, { contentType: file.type, upsert: false });
      if (result.error) throw result.error;
      uploaded = true;
      const saved = await db
        .from("purchase_invoices")
        .insert({
          workspace_id: order.workspace_id,
          order_id: order.id,
          invoice_number: number,
          issued_on: issued,
          amount,
          object_path,
          file_name: file.name.slice(0, 200),
        });
      if (saved.error) throw saved.error;
      committed = true;
      form.reset();
      try {
        await onSaved();
        onNotice("Factura vinculada al pedido.");
      } catch {
        onNotice(
          "La factura quedó guardada. Actualiza el historial para verla; no necesitas volver a subirla.",
        );
      }
    } catch (e) {
      if (uploaded && !committed)
        await db.storage.from("purchase-invoices").remove([object_path]);
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function open(invoice) {
    setError("");
    try {
      const { data, error } = await getSupabase()
        .storage.from("purchase-invoices")
        .createSignedUrl(invoice.object_path, 60);
      if (error) throw error;
      // Follow a short-lived, private URL only after an explicit user action.
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <section className="invoice-section">
      <h3>Facturas de este pedido</h3>
      {invoices.length ? (
        invoices.map((i) => (
          <div className="invoice-row" key={i.id}>
            <span>
              <b>Factura {i.invoice_number}</b>
              <small>
                {i.issued_on} · {money(i.amount)}
              </small>
            </span>
            <Button variant="outline" onClick={() => open(i)}>
              Ver archivo
            </Button>
          </div>
        ))
      ) : (
        <p className="muted">Aún no hay facturas asociadas.</p>
      )}
      {order.total != null && invoices.length > 0 && (
        <p>
          Total facturado:{" "}
          {money(invoices.reduce((n, i) => n + Number(i.amount), 0))} ·
          Diferencia con el pedido:{" "}
          {money(
            invoices.reduce((n, i) => n + Number(i.amount), 0) -
              Number(order.total),
          )}
        </p>
      )}
      <form className="entity-form" onSubmit={upload}>
        <div className="form-grid">
          <label>
            Número de factura
            <input name="invoice_number" required maxLength={80} />
          </label>
          <label>
            Fecha de emisión
            <input
              type="date"
              name="issued_on"
              required
              max={new Date().toLocaleDateString("en-CA", {
                timeZone: "America/Santiago",
              })}
            />
          </label>
        </div>
        <label>
          Total facturado con IVA · CLP
          <input
            name="amount"
            type="number"
            min="1"
            max="10000000000000"
            step="1"
            required
          />
        </label>
        <label>
          Archivo · PDF, JPG o PNG, máximo 10 MB
          <input
            name="file"
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            required
          />
        </label>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <Button busy={busy} type="submit">
          Vincular factura
        </Button>
      </form>
    </section>
  );
}
