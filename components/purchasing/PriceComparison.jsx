"use client";
import { useState } from "react";
import { money } from "../../lib/purchasing/domain.mjs";
import { SearchBox } from "./shared";
const normalize = (s) =>
  String(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
export default function PriceComparison({ data }) {
  const [query, setQuery] = useState("");
  const products = data.products.filter(
    (p) =>
      !p.archived &&
      p.unit_price != null &&
      data.suppliers.some((s) => s.id === p.supplier_id && !s.archived),
  );
  const group = (p) => normalize(`${p.name}|${p.presentation}|${p.unit}`);
  return (
    <details className="price-comparison">
      <summary>Comparar precios y cambios por proveedor</summary>
      <p>
        Precios netos por presentación. Solo se marca el menor entre productos
        con el mismo nombre, presentación y unidad; no incluye despacho.
      </p>
      <SearchBox
        value={query}
        onChange={setQuery}
        placeholder="Buscar un producto para comparar"
      />
      <div className="comparison-scroll">
        <table>
          <caption>
            Catálogo actual y último precio registrado en un pedido
          </caption>
          <thead>
            <tr>
              <th>Producto / presentación</th>
              <th>Proveedor</th>
              <th>Precio neto</th>
              <th>Último pedido</th>
              <th>Cambio</th>
            </tr>
          </thead>
          <tbody>
            {products
              .filter((p) =>
                normalize(`${p.name} ${p.presentation}`).includes(
                  normalize(query),
                ),
              )
              .sort(
                (a, b) =>
                  a.name.localeCompare(b.name) || a.unit_price - b.unit_price,
              )
              .map((p) => {
                const candidates = products.filter(
                  (x) => group(x) === group(p),
                );
                const history = [...data.orders]
                  .filter((o) => ["confirmed", "received"].includes(o.status))
                  .sort(
                    (a, b) =>
                      new Date(b.confirmed_at) - new Date(a.confirmed_at),
                  )
                  .flatMap((o) => o.items)
                  .find((i) => i.product_id === p.id && i.unit_price != null);
                const cheapest =
                  candidates.length > 1 &&
                  Number(p.unit_price) ===
                    Math.min(...candidates.map((x) => Number(x.unit_price)));
                return (
                  <tr key={p.id}>
                    <td>
                      {p.name}
                      <small>
                        {p.presentation} · {p.unit}
                      </small>
                    </td>
                    <td>
                      {data.suppliers.find((s) => s.id === p.supplier_id)?.name}
                    </td>
                    <td>
                      {money(p.unit_price)}
                      {cheapest && <small>Menor precio comparable</small>}
                    </td>
                    <td>
                      {history ? money(history.unit_price) : "Sin registro"}
                    </td>
                    <td>
                      {history ? money(p.unit_price - history.unit_price) : "—"}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      {!products.length && (
        <p>Completa los precios del catálogo para comenzar.</p>
      )}
    </details>
  );
}
