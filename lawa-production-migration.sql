-- LAWA production migration: colour images + transactional checkout.
-- Run ONCE in Supabase SQL Editor for the LAWA project.
-- Do not paste a service_role key into the website.

alter table public.product_variants
  add column if not exists image_url text;

create or replace function public.create_lawa_order(
  p_customer_name text,
  p_phone text,
  p_city text,
  p_address text,
  p_notes text default '',
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_order_number bigint;
  v_subtotal numeric(10,2) := 0;
  v_item jsonb;
  v_product_id uuid;
  v_colour text;
  v_size text;
  v_qty integer;
  v_variant public.product_variants%rowtype;
  v_product public.products%rowtype;
  v_line_total numeric(10,2);
begin
  if nullif(trim(p_customer_name), '') is null
     or nullif(trim(p_phone), '') is null
     or nullif(trim(p_city), '') is null
     or nullif(trim(p_address), '') is null then
    raise exception 'Please complete all required customer details.';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your bag is empty.';
  end if;

  -- Validate and lock every requested variant before creating the order.
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_product_id := (v_item->>'product_id')::uuid;
    v_colour := upper(trim(v_item->>'colour'));
    v_size := upper(trim(v_item->>'size'));
    v_qty := (v_item->>'quantity')::integer;
    if v_qty is null or v_qty < 1 or v_qty > 10 then
      raise exception 'Invalid item quantity.';
    end if;
    select * into v_product from public.products
      where id = v_product_id and is_active = true;
    if not found then raise exception 'A selected product is unavailable.'; end if;
    select * into v_variant from public.product_variants
      where product_id = v_product_id and colour = v_colour and size = v_size
      for update;
    if not found then raise exception 'A selected colour or size is unavailable.'; end if;
    if v_variant.stock < v_qty then
      raise exception 'Not enough stock for % / %.', v_colour, v_size;
    end if;
    v_subtotal := v_subtotal + (v_product.price * v_qty);
  end loop;

  insert into public.orders(customer_name, phone, city, address, notes, subtotal, status)
  values (trim(p_customer_name), trim(p_phone), trim(p_city), trim(p_address), coalesce(trim(p_notes), ''), v_subtotal, 'new')
  returning id, order_number into v_order_id, v_order_number;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_product_id := (v_item->>'product_id')::uuid;
    v_colour := upper(trim(v_item->>'colour'));
    v_size := upper(trim(v_item->>'size'));
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.products where id = v_product_id;
    select * into v_variant from public.product_variants
      where product_id = v_product_id and colour = v_colour and size = v_size
      for update;
    v_line_total := v_product.price * v_qty;
    insert into public.order_items(order_id, product_id, product_name, colour, size, quantity, unit_price, line_total)
    values (v_order_id, v_product_id, v_product.name, v_colour, v_size, v_qty, v_product.price, v_line_total);
    update public.product_variants set stock = stock - v_qty where id = v_variant.id;
  end loop;

  return jsonb_build_object('id', v_order_id, 'order_number', v_order_number, 'subtotal', v_subtotal);
end;
$$;

revoke all on function public.create_lawa_order(text,text,text,text,text,jsonb) from public;
grant execute on function public.create_lawa_order(text,text,text,text,text,jsonb) to anon, authenticated;
