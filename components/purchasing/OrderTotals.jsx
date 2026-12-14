import { money } from "../../lib/purchasing/domain.mjs";
export default function OrderTotals({ order }) {
  return (
    <dl className="order-totals">
      <div>
        <dt>Productos · neto</dt>
        <dd>
          {order.subtotal == null
            ? "Precios por completar"
            : money(order.subtotal)}
        </dd>
      </div>
      <div>
        <dt>
          {order.shipping_included ? "Despacho incluido" : "Despacho · neto"}
        </dt>
        <dd>
          {order.shipping_included ? "Sí" : money(order.shipping_cost || 0)}
        </dd>
      </div>
      <div>
        <dt>Total neto</dt>
        <dd>
          {order.subtotal == null
            ? "—"
            : money(Number(order.subtotal) + Number(order.shipping_cost || 0))}
        </dd>
      </div>
      <div>
        <dt>IVA {order.tax_rate ?? 19}%</dt>
        <dd>{order.tax_amount == null ? "—" : money(order.tax_amount)}</dd>
      </div>
      <div className="grand-total">
        <dt>Total con IVA</dt>
        <dd>{order.total == null ? "Por completar" : money(order.total)}</dd>
      </div>
    </dl>
  );
}
