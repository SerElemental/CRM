-- ============================================================================
-- 0011 · Cuenta de cobro o factura
-- ============================================================================
-- Hasta ahora todo documento era un cobro pendiente: «Cuenta de cobro» (CC-…)
-- en Colombia, «Invoice» (INV-…) en EE. UU. Marcela necesita además, para quien
-- ya pagó, un documento de pago: «Factura» (FAC-…) en Colombia y «Receipt»
-- (REC-…) en EE. UU. Decisiones de Laura (8-dic-2026):
--   · cada tipo lleva su propia numeración por empresa y año;
--   · la factura nace pagada (con su fecha de pago) y deja pagadas sus sesiones;
--   · de una cuenta de cobro pagada se puede generar su factura.
-- Todos los documentos que ya existen quedan como cuentas de cobro.
--
-- Compatible con la versión anterior de la app: las funciones conservan sus
-- parámetros (los nuevos van al final y tienen valor por defecto).

create type public.factura_tipo as enum ('cuenta_cobro', 'factura');

-- ───────────────────────── Datos de la empresa ─────────────────────────
-- Nombre y prefijo de la factura de cada empresa (los de la cuenta de cobro ya
-- estaban en `nombreDocumento` y `prefijo`). `npm run cargar:emisores` los
-- vuelve a escribir desde `datos/emisores.json`.
update public.emisores
   set datos = datos || '{"factura": {"nombreDocumento": "Factura", "prefijo": "FAC"}}'::jsonb
 where clave = 'co' and not datos ? 'factura';
update public.emisores
   set datos = datos || '{"factura": {"nombreDocumento": "Receipt", "prefijo": "REC"}}'::jsonb
 where clave = 'us' and not datos ? 'factura';

-- ───────────────────────── Consecutivos por tipo ─────────────────────────
alter table public.factura_consecutivos
  add column tipo public.factura_tipo not null default 'cuenta_cobro';
alter table public.factura_consecutivos drop constraint factura_consecutivos_pkey;
alter table public.factura_consecutivos add primary key (emisor_clave, tipo, anio);
comment on table public.factura_consecutivos is
  'Último consecutivo usado por empresa, tipo de documento y año.';

-- ───────────────────────── Tipo de cada documento ─────────────────────────
alter table public.facturas
  add column tipo public.factura_tipo not null default 'cuenta_cobro',
  add column cuenta_cobro_id uuid references public.facturas (id) on delete restrict,
  add constraint facturas_factura_nace_pagada check (tipo = 'cuenta_cobro' or estado <> 'emitida'),
  add constraint facturas_origen_solo_en_factura check (cuenta_cobro_id is null or tipo = 'factura');
comment on column public.facturas.tipo is
  'cuenta_cobro: cobro pendiente (CC-…, INV-…). factura: documento de un pago ya recibido (FAC-…, REC-…).';
comment on column public.facturas.cuenta_cobro_id is
  'Cuenta de cobro pagada de la que se generó esta factura (sus sesiones siguen ligadas a la cuenta de cobro).';

alter table public.facturas drop constraint facturas_emisor_clave_anio_consecutivo_key;
alter table public.facturas add constraint facturas_consecutivo_unico unique (emisor_clave, tipo, anio, consecutivo);

-- Una cuenta de cobro tiene a lo sumo una factura vigente.
create unique index facturas_una_por_cuenta_idx on public.facturas (cuenta_cobro_id) where estado <> 'anulada';

-- ───────────────────────── Listado ─────────────────────────
-- (Columnas nuevas al final: `create or replace view` no deja reordenar.)
create or replace view public.facturas_listado
with (security_invoker = true) as
select
  f.id, f.numero, f.fecha, f.emisor_clave, f.paciente_id, f.moneda, f.total, f.estado,
  f.pagada_el, f.created_at,
  f.cliente ->> 'nombre' as cliente_nombre,
  p.nombre_completo      as paciente_nombre,
  lower(extensions.unaccent(
    concat_ws(' ', f.numero, f.cliente ->> 'nombre', p.nombre_completo)
  )) as busqueda,
  f.tipo,
  f.cuenta_cobro_id
from public.facturas f
left join public.pacientes p on p.id = f.paciente_id;

-- ───────────────────────── Ayudantes ─────────────────────────
-- Siguiente número de la empresa para ese tipo y año (INV-2026-0003, FAC-2026-0001).
create or replace function private.siguiente_numero(
  p_emisor text, p_datos jsonb, p_tipo public.factura_tipo, p_anio smallint,
  out numero text, out consecutivo integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prefijo text := case p_tipo
    when 'factura' then p_datos -> 'factura' ->> 'prefijo'
    else p_datos ->> 'prefijo'
  end;
begin
  if nullif(btrim(v_prefijo), '') is null then
    raise exception 'La empresa «%» no tiene configurado el prefijo de este tipo de documento.', p_emisor;
  end if;
  insert into public.factura_consecutivos as c (emisor_clave, tipo, anio, ultimo)
  values (p_emisor, p_tipo, p_anio, 1)
  on conflict (emisor_clave, tipo, anio) do update set ultimo = c.ultimo + 1
  returning ultimo into consecutivo;
  numero := v_prefijo || '-' || p_anio || '-' || lpad(consecutivo::text, 4, '0');
end;
$$;
revoke all on function private.siguiente_numero(text, jsonb, public.factura_tipo, smallint) from public;

-- Deja pagadas las sesiones «sin pagar» que cubre el documento y recuerda cuáles
-- fueron, para poder deshacerlo (ver `private.revertir_pago_de_sesiones`).
create or replace function private.pagar_sesiones(p_factura uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  with cambiadas as (
    update public.sesiones s
       set pago = 'pagada'
      from public.factura_sesiones fs
     where fs.factura_id = p_factura and fs.sesion_id = s.id and s.pago = 'sin_pagar'
    returning s.id
  )
  update public.factura_sesiones fs
     set marco_pagada = true
   where fs.factura_id = p_factura and fs.sesion_id in (select id from cambiadas);
$$;
revoke all on function private.pagar_sesiones(uuid) from public;

-- Una cuenta de cobro con factura vigente no se puede reabrir ni anular: la
-- factura dice que se pagó.
create or replace function private.exigir_sin_factura(p_cuenta uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_numero text;
begin
  select numero into v_numero from public.facturas
   where cuenta_cobro_id = p_cuenta and estado <> 'anulada';
  if v_numero is not null then
    raise exception 'Esta cuenta de cobro ya tiene la factura %. Anula primero la factura.', v_numero;
  end if;
end;
$$;
revoke all on function private.exigir_sin_factura(uuid) from public;

-- ───────────────────────── Emitir ─────────────────────────
drop function public.emitir_factura(text, uuid, date, jsonb, jsonb, text, uuid[]);

create function public.emitir_factura(
  p_emisor    text,
  p_paciente  uuid,
  p_fecha     date,
  p_cliente   jsonb,
  p_items     jsonb,
  p_notas     text default null,
  p_sesiones  uuid[] default '{}',
  p_tipo      public.factura_tipo default 'cuenta_cobro',
  p_pagada_el date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emisor  jsonb;
  v_anio    smallint;
  v_num     record;
  v_total   numeric;
  v_id      uuid;
  v_ligadas integer;
  v_factura boolean := coalesce(p_tipo, 'cuenta_cobro') = 'factura';
begin
  if not private.es_staff() then
    raise exception 'Sin acceso.' using errcode = '42501';
  end if;
  if p_fecha is null then
    raise exception 'Falta la fecha de la factura.';
  end if;
  if nullif(btrim(p_cliente ->> 'nombre'), '') is null then
    raise exception 'Falta el nombre de a quién se le cobra.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La factura necesita al menos un renglón.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) i
     where nullif(btrim(i ->> 'descripcion'), '') is null
        or (i ->> 'cantidad')::numeric <= 0
        or (i ->> 'valorUnitario')::numeric < 0
  ) then
    raise exception 'Cada renglón necesita descripción, cantidad mayor que cero y un valor.';
  end if;

  select datos into v_emisor from public.emisores where clave = p_emisor and activo;
  if v_emisor is null then
    raise exception 'No existe la empresa «%».', p_emisor;
  end if;

  select sum((i ->> 'cantidad')::numeric * (i ->> 'valorUnitario')::numeric)
    into v_total
    from jsonb_array_elements(p_items) i;

  v_anio := extract(year from p_fecha);
  select * into v_num
    from private.siguiente_numero(p_emisor, v_emisor, coalesce(p_tipo, 'cuenta_cobro'), v_anio);

  insert into public.facturas
    (emisor_clave, paciente_id, tipo, numero, anio, consecutivo, fecha, moneda, total,
     cliente, emisor, items, notas, estado, pagada_el, creada_por)
  values
    (p_emisor, p_paciente, coalesce(p_tipo, 'cuenta_cobro'), v_num.numero, v_anio, v_num.consecutivo,
     p_fecha, (v_emisor ->> 'moneda')::public.moneda, v_total,
     p_cliente, v_emisor, p_items, nullif(btrim(p_notas), ''),
     case when v_factura then 'pagada' else 'emitida' end::public.factura_estado,
     case when v_factura then coalesce(p_pagada_el, p_fecha) end,
     (select auth.uid()))
  returning id into v_id;

  if coalesce(cardinality(p_sesiones), 0) > 0 then
    begin
      insert into public.factura_sesiones (factura_id, sesion_id)
      select v_id, s.id
        from public.sesiones s
       where s.id = any (p_sesiones) and s.paciente_id = p_paciente;
      get diagnostics v_ligadas = row_count;
    exception when unique_violation then
      raise exception 'Alguna de las sesiones ya está en otra factura.';
    end;
    if v_ligadas <> cardinality(p_sesiones) then
      raise exception 'Alguna de las sesiones no es de este paciente.';
    end if;
    if v_factura then
      perform private.pagar_sesiones(v_id);
    end if;
  end if;

  return v_id;
end;
$$;

-- Genera la factura de una cuenta de cobro ya pagada: mismos cliente, renglones
-- y notas; numeración de factura; fecha de pago la de la cuenta de cobro. Las
-- sesiones siguen ligadas a la cuenta de cobro.
create or replace function public.facturar_cuenta_cobro(p_cuenta uuid, p_fecha date default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cc     public.facturas;
  v_emisor jsonb;
  v_fecha  date := coalesce(p_fecha, current_date);
  v_anio   smallint := extract(year from coalesce(p_fecha, current_date));
  v_num    record;
  v_id     uuid;
begin
  if not private.es_staff() then
    raise exception 'Sin acceso.' using errcode = '42501';
  end if;
  select * into v_cc from public.facturas where id = p_cuenta for update;
  if v_cc.id is null or v_cc.tipo <> 'cuenta_cobro' then
    raise exception 'No existe esa cuenta de cobro.';
  end if;
  if v_cc.estado <> 'pagada' then
    raise exception 'Solo se genera la factura de una cuenta de cobro pagada.';
  end if;
  perform private.exigir_sin_factura(p_cuenta);

  select datos into v_emisor from public.emisores where clave = v_cc.emisor_clave;
  if v_emisor is null then
    raise exception 'No existe la empresa «%».', v_cc.emisor_clave;
  end if;

  select * into v_num from private.siguiente_numero(v_cc.emisor_clave, v_emisor, 'factura', v_anio);

  insert into public.facturas
    (emisor_clave, paciente_id, tipo, cuenta_cobro_id, numero, anio, consecutivo, fecha, moneda, total,
     cliente, emisor, items, notas, estado, pagada_el, creada_por)
  values
    (v_cc.emisor_clave, v_cc.paciente_id, 'factura', v_cc.id, v_num.numero, v_anio, v_num.consecutivo,
     v_fecha, v_cc.moneda, v_cc.total, v_cc.cliente, v_emisor, v_cc.items, v_cc.notas,
     'pagada', v_cc.pagada_el, (select auth.uid()))
  returning id into v_id;

  return v_id;
end;
$$;

-- ───────────────────────── Estados ─────────────────────────
create or replace function public.marcar_factura_pagada(p_factura uuid, p_fecha date default current_date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.es_staff() then
    raise exception 'Sin acceso.' using errcode = '42501';
  end if;
  update public.facturas
     set estado = 'pagada', pagada_el = coalesce(p_fecha, current_date)
   where id = p_factura and estado = 'emitida';
  if not found then
    raise exception 'Solo se puede marcar como pagada una factura emitida.';
  end if;
  perform private.pagar_sesiones(p_factura);
end;
$$;

-- Una factura nace pagada: lo que se reabre es una cuenta de cobro, y solo si no
-- tiene factura vigente.
create or replace function public.reabrir_factura(p_factura uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.es_staff() then
    raise exception 'Sin acceso.' using errcode = '42501';
  end if;
  perform private.exigir_sin_factura(p_factura);
  update public.facturas set estado = 'emitida', pagada_el = null
   where id = p_factura and estado = 'pagada' and tipo = 'cuenta_cobro';
  if not found then
    raise exception 'Solo se puede reabrir una cuenta de cobro pagada.';
  end if;
  perform private.revertir_pago_de_sesiones(p_factura);
end;
$$;

create or replace function public.anular_factura(p_factura uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.es_staff() then
    raise exception 'Sin acceso.' using errcode = '42501';
  end if;
  if nullif(btrim(p_motivo), '') is null then
    raise exception 'Escribe el motivo de la anulación.';
  end if;
  perform private.exigir_sin_factura(p_factura);
  update public.facturas
     set estado = 'anulada', anulada_el = now(), anulada_motivo = btrim(p_motivo), pagada_el = null
   where id = p_factura and estado <> 'anulada';
  if not found then
    raise exception 'La factura no existe o ya estaba anulada.';
  end if;
  perform private.revertir_pago_de_sesiones(p_factura);
  delete from public.factura_sesiones where factura_id = p_factura;
end;
$$;

-- ───────────────────────── Totales ─────────────────────────
-- Igual que antes, más el filtro de tipo. Sin filtro de tipo, la factura que
-- salió de una cuenta de cobro no se suma: ese dinero ya está en la cuenta.
drop function public.facturas_totales(date, date, text, public.factura_estado, text, uuid);

create function public.facturas_totales(
  p_desde    date default null,
  p_hasta    date default null,
  p_emisor   text default null,
  p_estado   public.factura_estado default null,
  p_busqueda text default null,
  p_paciente uuid default null,
  p_tipo     public.factura_tipo default null
)
returns table (moneda public.moneda, cantidad integer, total numeric)
language sql
stable
set search_path = ''
as $$
  select f.moneda, count(*)::int, sum(f.total)
    from public.facturas_listado f
   where (p_desde is null or f.fecha >= p_desde)
     and (p_hasta is null or f.fecha <= p_hasta)
     and (p_emisor is null or f.emisor_clave = p_emisor)
     and (p_paciente is null or f.paciente_id = p_paciente)
     and (case when p_tipo is null then f.cuenta_cobro_id is null else f.tipo = p_tipo end)
     and (case when p_estado is null then f.estado <> 'anulada' else f.estado = p_estado end)
     and (p_busqueda is null or f.busqueda like '%' || p_busqueda || '%')
   group by f.moneda;
$$;

revoke all on function public.emitir_factura(text, uuid, date, jsonb, jsonb, text, uuid[], public.factura_tipo, date) from public, anon;
revoke all on function public.facturar_cuenta_cobro(uuid, date) from public, anon;
revoke all on function public.facturas_totales(date, date, text, public.factura_estado, text, uuid, public.factura_tipo) from public, anon;
grant execute on function public.emitir_factura(text, uuid, date, jsonb, jsonb, text, uuid[], public.factura_tipo, date) to authenticated;
grant execute on function public.facturar_cuenta_cobro(uuid, date) to authenticated;
grant execute on function public.facturas_totales(date, date, text, public.factura_estado, text, uuid, public.factura_tipo) to authenticated;
