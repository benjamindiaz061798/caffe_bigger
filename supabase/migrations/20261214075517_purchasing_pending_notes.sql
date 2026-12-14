-- Permit notes-only pending orders; prepared orders still require valid products and prices.
create or replace function private.save_purchase_order(p_supplier_id uuid,p_lines jsonb,p_note text default '',p_draft_id uuid default null,p_prepare boolean default true,p_request_id uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare s public.suppliers;p public.products;o public.purchase_orders;l jsonb;q numeric;oid uuid;seen uuid[]:='{}';pos integer:=0;fingerprint text;
begin
 if auth.uid() is null then raise exception 'Inicia sesión para continuar.';end if;
 if p_prepare is null then raise exception 'Estado de preparación inválido.';end if;
 select * into s from public.suppliers where id=p_supplier_id and not archived;
 if not found or not private.is_workspace_member(s.workspace_id) then raise exception 'Proveedor no disponible.';end if;
 if p_lines is null or jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'Selecciona productos válidos.';end if;
 if jsonb_array_length(p_lines)>200 or (p_prepare and jsonb_array_length(p_lines)=0) then raise exception 'Selecciona entre 1 y 200 productos para confirmar.';end if;
 if jsonb_array_length(p_lines)=0 and length(trim(coalesce(p_note,'')))=0 then raise exception 'Escribe una nota para guardar el pendiente sin productos.';end if;
 if length(coalesce(p_note,''))>1000 then raise exception 'Las observaciones son demasiado largas.';end if;
 fingerprint:=md5(p_supplier_id::text||p_lines::text||coalesce(p_note,'')||coalesce(p_prepare,true)::text);
 if p_draft_id is null and p_request_id is not null then
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,1));
  select * into o from public.purchase_orders where request_id=p_request_id;
  if found then
   if o.workspace_id=s.workspace_id and o.created_by=auth.uid() and o.request_hash=fingerprint then return o.id;end if;
   raise exception 'El intento de guardado ya fue utilizado. Crea una preparación nueva.';
  end if;
 end if;
 if p_draft_id is not null then
  select * into o from public.purchase_orders where id=p_draft_id and workspace_id=s.workspace_id for update;
  if not found or o.status<>'draft' or o.supplier_id<>s.id then raise exception 'Solo se puede editar un borrador del mismo proveedor.';end if;
  oid:=o.id;
  update public.purchase_orders set supplier_name=s.name,supplier_phone=s.phone,note=trim(coalesce(p_note,'')),status=case when p_prepare then 'prepared' else 'draft' end,prepared_at=case when p_prepare then now() else null end where id=oid;
  delete from public.purchase_order_items where order_id=oid;
 else
  insert into public.purchase_orders(workspace_id,supplier_id,supplier_name,supplier_phone,note,status,created_by,prepared_at,request_id,request_hash) values(s.workspace_id,s.id,s.name,s.phone,trim(coalesce(p_note,'')),case when p_prepare then 'prepared' else 'draft' end,auth.uid(),case when p_prepare then now() else null end,p_request_id,fingerprint) returning id into oid;
 end if;
 for l in select value from jsonb_array_elements(p_lines) loop
  if jsonb_typeof(l->'quantity')<>'number' then raise exception 'Cantidad inválida.';end if;
  q:=(l->>'quantity')::numeric;
  select * into p from public.products where id=(l->>'product_id')::uuid and supplier_id=s.id and workspace_id=s.workspace_id and not archived;
  if not found or p.id=any(seen) then raise exception 'Producto no disponible o repetido.';end if;
  if q is null or q<=0 or q>100000 or scale(q)>3 or (not p.allow_decimal and q<>trunc(q)) then raise exception 'Cantidad inválida para %.',p.name;end if;
  if p_prepare and p.unit_price is null then raise exception 'Completa el precio neto del producto antes de confirmar.';end if;
  seen:=array_append(seen,p.id);
  insert into public.purchase_order_items(workspace_id,order_id,product_id,name,presentation,unit,quantity,position) values(s.workspace_id,oid,p.id,p.name,p.presentation,p.unit,q,pos);pos:=pos+1;
 end loop;return oid;
end;$$;

create or replace function private.save_priced_purchase_order(p_supplier_id uuid,p_lines jsonb,p_note text default '',p_draft_id uuid default null,p_prepare boolean default true,p_request_id uuid default null,p_shipping_included boolean default false,p_shipping_cost bigint default 0,p_tax_rate integer default 19) returns uuid
language plpgsql security definer set search_path='' as $$
declare oid uuid; enriched jsonb; old_order public.purchase_orders; net bigint; unpriced integer;
begin
 if auth.uid() is null then raise exception 'Inicia sesión para continuar.'; end if;
 if p_shipping_included is null or p_shipping_cost is null or p_shipping_cost<0 or p_shipping_cost>100000000 or p_tax_rate is null or p_tax_rate not in (0,19) then raise exception 'Revisa los costos y el IVA.';end if;
 if p_lines is null or jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'Selecciona productos válidos.';end if;
 -- Costs participate in the existing idempotency fingerprint, not only quantities.
 select jsonb_agg(value || jsonb_build_object('_shipping_included',p_shipping_included,'_shipping_cost',p_shipping_cost,'_tax_rate',p_tax_rate) order by ord)
 into enriched from jsonb_array_elements(p_lines) with ordinality as l(value,ord);
 enriched:=coalesce(enriched,'[]'::jsonb);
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
