-- ============================================================================
-- 0013 · Temas de las herramientas
-- ============================================================================
-- Cada herramienta se clasifica por uno o varios temas (Depresión, Ansiedad,
-- Duelo…) para filtrar la biblioteca y encontrarla desde el buscador.

alter table public.herramientas
  add column temas text[] not null default '{}'
    check (cardinality(temas) <= 30);

create index herramientas_temas_idx on public.herramientas using gin (temas);

-- El buscador también encuentra por tema.
create or replace function private.herramientas_antes_de_guardar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.titulo := btrim(new.titulo);
  new.busqueda := lower(extensions.unaccent(
    concat_ws(' ', new.titulo, array_to_string(new.autores, ' '), new.tipo, array_to_string(new.temas, ' '))
  ));
  return new;
end;
$$;

-- Recalcula la búsqueda de las que ya existen (el disparador la rehace).
update public.herramientas set titulo = titulo;

-- La vista fija sus columnas al crearse: se agrega `temas` al final.
create or replace view public.herramientas_listado
with (security_invoker = true) as
select
  h.id, h.titulo, h.autores, h.tipo, h.ubicacion, h.estado, h.busqueda, h.created_at, h.updated_at,
  (select count(*)::int from public.herramienta_archivos a where a.herramienta_id = h.id) as archivos_total,
  (select count(*)::int from public.herramienta_extractos e where e.herramienta_id = h.id) as extractos_total,
  (length(btrim(h.contenido)) > 0) as tiene_contenido,
  h.temas
from public.herramientas h;

-- Los temas en uso, con cuántas herramientas tiene cada uno (el conteo, en SQL).
create view public.herramientas_temas
with (security_invoker = true) as
select t.tema, count(*)::int as total
from public.herramientas h, unnest(h.temas) as t(tema)
group by t.tema;

revoke all on public.herramientas_temas from anon;
grant select on public.herramientas_temas to authenticated, service_role;
