import { createClient } from "@supabase/supabase-js";
import {
  identityConfigured,
  getPurchaseAccessToken,
  getPurchaseUser,
} from "./identity";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const cloudConfigured = !!(url && key && identityConfigured);
let client;
export function getSupabase() {
  if (!cloudConfigured) return null;
  if (!client)
    client = createClient(url, key, { accessToken: getPurchaseAccessToken });
  return client;
}
function check(result) {
  if (result.error) throw result.error;
  return result.data;
}
export async function loadWorkspace() {
  const db = getSupabase(),
    user = await getPurchaseUser();
  if (!user) throw new Error("Inicia sesión para abrir tu espacio.");
  const members = check(
    await db
      .from("memberships")
      .select("workspace_id,role")
      .eq("user_id", user.id)
      .limit(1),
  );
  if (!members.length) return { setup: true, user };
  const id = members[0].workspace_id;
  const [workspace, suppliers, products, orders, invoices] = await Promise.all([
    db.from("workspaces").select("*").eq("id", id).single(),
    db.from("suppliers").select("*").eq("workspace_id", id).order("name"),
    db.from("products").select("*").eq("workspace_id", id).order("name"),
    db
      .from("purchase_orders")
      .select("*,items:purchase_order_items(*)")
      .eq("workspace_id", id)
      .order("created_at", { ascending: false }),
    db
      .from("purchase_invoices")
      .select("*")
      .eq("workspace_id", id)
      .order("created_at", { ascending: false }),
  ]);
  return {
    invoices: check(invoices),
    workspace: check(workspace),
    suppliers: check(suppliers),
    products: check(products),
    orders: check(orders).map((o) => ({
      ...o,
      items: o.items.sort((a, b) => a.position - b.position),
    })),
    user,
    role: members[0].role,
  };
}
export async function cloudSaveEntity(table, values, id, workspaceId) {
  const db = getSupabase();
  return check(
    await db
      .from(table)
      .upsert({
        ...values,
        id: id || crypto.randomUUID(),
        workspace_id: workspaceId,
      })
      .select()
      .single(),
  );
}
export async function cloudSaveOrder(input) {
  return check(
    await getSupabase().rpc("save_priced_purchase_order", {
      p_supplier_id: input.supplier_id,
      p_lines: input.lines,
      p_note: input.note,
      p_draft_id: input.draft_id || null,
      p_prepare: input.status === "prepared",
      p_request_id: input.request_id || null,
      p_shipping_included: !!input.shipping_included,
      p_shipping_cost: Number(input.shipping_cost || 0),
      p_tax_rate: Number(input.tax_rate ?? 19),
    }),
  );
}
export async function cloudConfirmOrder(id) {
  check(await getSupabase().rpc("confirm_purchase_order", { p_order_id: id }));
}
export async function cloudReceiveOrder(id, date) {
  check(
    await getSupabase().rpc("receive_purchase_order", {
      p_order_id: id,
      p_received_date: date,
    }),
  );
}

export async function cloudArchiveEntity(table, id, workspaceId, archived) {
  return check(
    await getSupabase()
      .from(table)
      .update({ archived })
      .eq("id", id)
      .eq("workspace_id", workspaceId)
      .select()
      .single(),
  );
}
