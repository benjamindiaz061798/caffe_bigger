-- Additive purchasing administration. Historical orders keep unknown prices as NULL.
alter table public.products add column unit_price bigint check(unit_price between 1 and 100000000);
alter table public.purchase_order_items add column unit_price bigint check(unit_price between 1 and 100000000);
alter table public.purchase_order_items add column line_total bigint generated always as (round(quantity * unit_price)::bigint) stored;
alter table public.purchase_orders drop constraint purchase_orders_status_check;
alter table public.purchase_orders add constraint purchase_orders_status_check check(status in ('draft','prepared','confirmed','received'));
alter table public.purchase_orders add column subtotal bigint;
alter table public.purchase_orders add column shipping_included boolean not null default false;
alter table public.purchase_orders add column shipping_cost bigint not null default 0 check(shipping_cost between 0 and 100000000);
alter table public.purchase_orders add column tax_rate integer not null default 19 check(tax_rate in (0,19));
alter table public.purchase_orders add column tax_amount bigint;
alter table public.purchase_orders add column total bigint;
alter table public.purchase_orders add column received_at timestamptz;
alter table public.purchase_orders add column received_by uuid references auth.users(id);
create index purchase_orders_received_by_idx on public.purchase_orders(received_by);

create function private.snapshot_product_price() returns trigger language plpgsql set search_path='' as $$
begin
 select unit_price into new.unit_price from public.products where id=new.product_id and workspace_id=new.workspace_id;
 return new;
end; $$;
create trigger snapshot_product_price before insert on public.purchase_order_items for each row execute function private.snapshot_product_price();
revoke all on function private.snapshot_product_price() from public,anon,authenticated;

create function private.save_priced_purchase_order(p_supplier_id uuid,p_lines jsonb,p_note text default '',p_draft_id uuid default null,p_prepare boolean default true,p_request_id uuid default null,p_shipping_included boolean default false,p_shipping_cost bigint default 0,p_tax_rate integer default 19) returns uuid
language plpgsql security definer set search_path='' as $$
declare oid uuid; enriched jsonb; old_order public.purchase_orders; net bigint; unpriced integer;
begin
 if auth.uid() is null then raise exception 'Inicia sesión para continuar.'; end if;
 if p_shipping_included is null or p_shipping_cost is null or p_shipping_cost<0 or p_shipping_cost>100000000 or p_tax_rate is null or p_tax_rate not in (0,19) then raise exception 'Revisa los costos y el IVA.';end if;
 if p_lines is null or jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'Selecciona productos válidos.';end if;
 -- Costs participate in the existing idempotency fingerprint, not only quantities.
 select jsonb_agg(value || jsonb_build_object('_shipping_included',p_shipping_included,'_shipping_cost',p_shipping_cost,'_tax_rate',p_tax_rate) order by ord)
 into enriched from jsonb_array_elements(p_lines) with ordinality as l(value,ord);
 if p_draft_id is null and p_request_id is not null then
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,1));
  select * into old_order from public.purchase_orders where request_id=p_request_id;
 end if;
 oid:=private.save_purchase_order(p_supplier_id,enriched,p_note,p_draft_id,p_prepare,p_request_id);
 if old_order.id is not null then return oid;end if;
 select sum(line_total),count(*) filter(where unit_price is null) into net,unpriced from public.purchase_order_items where order_id=oid;
 if p_prepare and unpriced>0 then raise exception 'Completa los precios netos del catálogo antes de confirmar. Puedes guardar el pedido pendiente.';end if;
 update public.purchase_orders set subtotal=case when unpriced=0 then net end,
  shipping_included=p_shipping_included,shipping_cost=case when p_shipping_included then 0 else p_shipping_cost end,tax_rate=p_tax_rate,
  tax_amount=case when unpriced=0 then round((net+case when p_shipping_included then 0 else p_shipping_cost end)*p_tax_rate::numeric/100)::bigint end,
  total=case when unpriced=0 then net+case when p_shipping_included then 0 else p_shipping_cost end+round((net+case when p_shipping_included then 0 else p_shipping_cost end)*p_tax_rate::numeric/100)::bigint end
 where id=oid;
 return oid;
end;$$;
create function public.save_priced_purchase_order(p_supplier_id uuid,p_lines jsonb,p_note text default '',p_draft_id uuid default null,p_prepare boolean default true,p_request_id uuid default null,p_shipping_included boolean default false,p_shipping_cost bigint default 0,p_tax_rate integer default 19) returns uuid
language sql security invoker set search_path='' as $$ select private.save_priced_purchase_order(p_supplier_id,p_lines,p_note,p_draft_id,p_prepare,p_request_id,p_shipping_included,p_shipping_cost,p_tax_rate); $$;
revoke all on function private.save_priced_purchase_order(uuid,jsonb,text,uuid,boolean,uuid,boolean,bigint,integer),public.save_priced_purchase_order(uuid,jsonb,text,uuid,boolean,uuid,boolean,bigint,integer) from public,anon;
grant execute on function private.save_priced_purchase_order(uuid,jsonb,text,uuid,boolean,uuid,boolean,bigint,integer),public.save_priced_purchase_order(uuid,jsonb,text,uuid,boolean,uuid,boolean,bigint,integer) to authenticated;

create function private.receive_purchase_order(p_order_id uuid,p_received_date date) returns void language plpgsql security definer set search_path='' as $$
declare o public.purchase_orders;
begin
 select * into o from public.purchase_orders where id=p_order_id for update;
 if auth.uid() is null or not found or not private.is_workspace_member(o.workspace_id) or o.status<>'confirmed' then raise exception 'Solo puedes recepcionar un pedido realizado de tu espacio.';end if;
 if p_received_date is null or p_received_date>(now() at time zone 'America/Santiago')::date or p_received_date<(o.confirmed_at at time zone 'America/Santiago')::date then raise exception 'La fecha debe estar entre la realización del pedido y hoy.';end if;
 update public.purchase_orders set status='received',received_at=(p_received_date+time '12:00') at time zone 'America/Santiago',received_by=auth.uid() where id=o.id;
end;$$;
create function public.receive_purchase_order(p_order_id uuid,p_received_date date) returns void language sql security invoker set search_path='' as $$select private.receive_purchase_order(p_order_id,p_received_date);$$;
revoke all on function private.receive_purchase_order(uuid,date),public.receive_purchase_order(uuid,date) from public,anon;
grant execute on function private.receive_purchase_order(uuid,date),public.receive_purchase_order(uuid,date) to authenticated;

create table public.purchase_invoices(
 id uuid primary key default gen_random_uuid(),workspace_id uuid not null,order_id uuid not null,
 invoice_number text not null check(length(trim(invoice_number)) between 1 and 80),
 issued_on date not null,amount bigint not null check(amount between 1 and 10000000000000),
 object_path text not null unique check(length(object_path)<400),file_name text not null check(length(file_name) between 1 and 200),
 created_at timestamptz not null default now(),created_by uuid not null default auth.uid() references auth.users(id),
 foreign key(order_id,workspace_id) references public.purchase_orders(id,workspace_id),
 check(object_path like workspace_id::text||'/'||order_id::text||'/%')
);
create index purchase_invoices_order_idx on public.purchase_invoices(order_id,workspace_id);
create index purchase_invoices_workspace_idx on public.purchase_invoices(workspace_id);
create index purchase_invoices_creator_idx on public.purchase_invoices(created_by);
alter table public.purchase_invoices enable row level security;
revoke all on public.purchase_invoices from public,anon,authenticated;
grant select,insert on public.purchase_invoices to authenticated;
create policy invoice_read on public.purchase_invoices for select to authenticated using(private.is_workspace_member(workspace_id));
create policy invoice_insert on public.purchase_invoices for insert to authenticated with check(private.is_workspace_member(workspace_id) and created_by=(select auth.uid()) and issued_on<=(now() at time zone 'America/Santiago')::date);

-- One dispatch attempt per order and destination mode. Unknown attempts never retry automatically.
create table public.purchase_dispatches(
 order_id uuid references public.purchase_orders(id),test boolean not null default true,
 workspace_id uuid not null references public.workspaces(id),status text not null default 'sending' check(status in ('sending','accepted','unknown')),
 message_id text,created_at timestamptz not null default now(),primary key(order_id,test)
);
create index purchase_dispatches_workspace_idx on public.purchase_dispatches(workspace_id);
alter table public.purchase_dispatches enable row level security;
revoke all on public.purchase_dispatches from public,anon,authenticated;
grant select on public.purchase_dispatches to authenticated;
create policy dispatch_read on public.purchase_dispatches for select to authenticated using(private.is_workspace_member(workspace_id));
create function private.claim_purchase_dispatch(p_order_id uuid,p_test boolean) returns void language plpgsql security definer set search_path='' as $$
declare o public.purchase_orders;
begin
 select * into o from public.purchase_orders where id=p_order_id for update;
 if auth.uid() is null or not found or not private.is_workspace_member(o.workspace_id) or o.status<>'prepared' or p_test is null then raise exception 'Pedido no disponible para enviar.';end if;
 insert into public.purchase_dispatches(order_id,workspace_id,test) values(o.id,o.workspace_id,p_test);
end;$$;
create function public.claim_purchase_dispatch(p_order_id uuid,p_test boolean) returns void language sql security invoker set search_path='' as $$ select private.claim_purchase_dispatch(p_order_id,p_test); $$;
-- Completion is server-only. Users cannot fabricate an automation acknowledgment.
create function private.finish_purchase_dispatch(p_order_id uuid,p_test boolean,p_message_id text) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.purchase_dispatches set status=case when nullif(p_message_id,'') is null then 'unknown' else 'accepted' end,message_id=p_message_id where order_id=p_order_id and test=p_test and status='sending';
 if not found then raise exception 'Intento no disponible.';end if;
 if not p_test and nullif(p_message_id,'') is not null then
  update public.purchase_orders set status='confirmed',confirmed_at=now() where id=p_order_id and status='prepared';
 end if;
end;$$;
create function public.finish_purchase_dispatch(p_order_id uuid,p_test boolean,p_message_id text) returns void language sql security invoker set search_path='' as $$ select private.finish_purchase_dispatch(p_order_id,p_test,p_message_id); $$;
revoke all on function private.claim_purchase_dispatch(uuid,boolean),public.claim_purchase_dispatch(uuid,boolean) from public,anon;
grant execute on function private.claim_purchase_dispatch(uuid,boolean),public.claim_purchase_dispatch(uuid,boolean) to authenticated;
revoke all on function private.finish_purchase_dispatch(uuid,boolean,text),public.finish_purchase_dispatch(uuid,boolean,text) from public,anon,authenticated;
grant execute on function private.finish_purchase_dispatch(uuid,boolean,text),public.finish_purchase_dispatch(uuid,boolean,text) to service_role;

-- Storage is absent in the local PGlite unit harness; database policies are tested separately.
do $outer$ begin
 if to_regclass('storage.buckets') is not null then
  insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('purchase-invoices','purchase-invoices',false,10485760,array['application/pdf','image/jpeg','image/png']) on conflict(id) do nothing;
  execute $policy$ create policy bigger_invoice_upload on storage.objects for insert to authenticated with check(bucket_id='purchase-invoices' and exists(select 1 from public.purchase_orders o where o.workspace_id::text=split_part(name,'/',1) and o.id::text=split_part(name,'/',2) and private.is_workspace_member(o.workspace_id))) $policy$;
  execute $policy$ create policy bigger_invoice_download on storage.objects for select to authenticated using(bucket_id='purchase-invoices' and exists(select 1 from public.purchase_orders o where o.workspace_id::text=split_part(name,'/',1) and o.id::text=split_part(name,'/',2) and private.is_workspace_member(o.workspace_id))) $policy$;
  execute $policy$ create policy bigger_invoice_cleanup on storage.objects for delete to authenticated using(bucket_id='purchase-invoices' and exists(select 1 from public.purchase_orders o where o.workspace_id::text=split_part(name,'/',1) and o.id::text=split_part(name,'/',2) and private.is_workspace_member(o.workspace_id)) and not exists(select 1 from public.purchase_invoices i where i.object_path=name)) $policy$;
 end if;
end $outer$;
