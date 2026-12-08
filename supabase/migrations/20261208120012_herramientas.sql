-- ============================================================================
-- 0012 · Herramientas
-- ============================================================================
-- La biblioteca de herramientas que Marcela usa con sus pacientes, como la tenía
-- en Notion: cada herramienta es una página con
--   · propiedades: autor(es), tipo (vídeo, artículo, libro…), ubicación (enlace)
--     y estado;
--   · un texto libre (las preguntas para el paciente, ideas sobre el vídeo…);
--   · archivos (PDF, Word, imágenes) en el depósito privado `herramientas`;
--   · extractos: fragmentos con su posición (página, minuto) y su propio texto.
--
-- No son datos de pacientes ni parte de la historia clínica: se pueden editar y
-- eliminar libremente.

create type public.herramienta_estado as enum ('sin_empezar', 'en_curso', 'finalizado');

-- ───────────────────────── Herramienta ─────────────────────────
create table public.herramientas (
  id          uuid primary key default gen_random_uuid(),
  titulo      text not null check (length(btrim(titulo)) > 0 and length(titulo) <= 300),
  autores     text[] not null default '{}',
  -- Texto libre (con sugerencias en la pantalla), para que Marcela pueda crear tipos nuevos.
  tipo        text check (tipo is null or length(btrim(tipo)) between 1 and 60),
  ubicacion   text check (ubicacion is null or ubicacion ~* '^https?://'),
  estado      public.herramienta_estado,
  -- Mismo formato de texto que las notas de sesión (ver lib/historias/texto-enriquecido.ts).
  contenido   text not null default '' check (length(contenido) <= 100000),
  busqueda    text not null default '',
  creada_por  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.herramientas is
  'Biblioteca de herramientas terapéuticas (vídeos, artículos, libros, ejercicios). Réplica de la base de Notion.';

create index herramientas_updated_idx on public.herramientas (updated_at desc);

create or replace function private.herramientas_antes_de_guardar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.titulo := btrim(new.titulo);
  new.busqueda := lower(extensions.unaccent(
    concat_ws(' ', new.titulo, array_to_string(new.autores, ' '), new.tipo)
  ));
  return new;
end;
$$;
revoke all on function private.herramientas_antes_de_guardar() from public;

create trigger herramientas_antes_de_guardar
  before insert or update on public.herramientas
  for each row execute function private.herramientas_antes_de_guardar();

create trigger herramientas_set_updated_at
  before update on public.herramientas
  for each row execute function private.set_updated_at();

-- ───────────────────────── Archivos ─────────────────────────
create table public.herramienta_archivos (
  id              uuid primary key default gen_random_uuid(),
  herramienta_id  uuid not null references public.herramientas (id) on delete cascade,
  nombre          text not null check (length(btrim(nombre)) > 0),
  -- Ruta dentro del depósito privado `herramientas`: «<herramienta>/<uuid>.<ext>».
  ruta            text not null unique check (ruta like herramienta_id::text || '/%'),
  tipo            text,
  tamano          integer check (tamano >= 0),
  subido_por      uuid references auth.users (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now()
);
create index herramienta_archivos_herramienta_idx on public.herramienta_archivos (herramienta_id, created_at);

-- ───────────────────────── Extractos ─────────────────────────
create table public.herramienta_extractos (
  id              uuid primary key default gen_random_uuid(),
  herramienta_id  uuid not null references public.herramientas (id) on delete cascade,
  titulo          text not null check (length(btrim(titulo)) > 0 and length(titulo) <= 300),
  -- Dónde está en la fuente: «p. 23», «12:40», «capítulo 3».
  posicion        text check (posicion is null or length(posicion) <= 100),
  tipo            text check (tipo is null or length(tipo) <= 60),
  contenido       text not null default '' check (length(contenido) <= 100000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index herramienta_extractos_herramienta_idx on public.herramienta_extractos (herramienta_id, created_at);

create trigger herramienta_extractos_set_updated_at
  before update on public.herramienta_extractos
  for each row execute function private.set_updated_at();

-- ───────────────────────── Listado ─────────────────────────
-- Con los conteos hechos en SQL (la app corta en 1.000 filas).
create view public.herramientas_listado
with (security_invoker = true) as
select
  h.id, h.titulo, h.autores, h.tipo, h.ubicacion, h.estado, h.busqueda, h.created_at, h.updated_at,
  (select count(*)::int from public.herramienta_archivos a where a.herramienta_id = h.id) as archivos_total,
  (select count(*)::int from public.herramienta_extractos e where e.herramienta_id = h.id) as extractos_total,
  (length(btrim(h.contenido)) > 0) as tiene_contenido
from public.herramientas h;

-- ───────────────────────── Permisos ─────────────────────────
alter table public.herramientas enable row level security;
alter table public.herramienta_archivos enable row level security;
alter table public.herramienta_extractos enable row level security;

revoke all on public.herramientas, public.herramienta_archivos, public.herramienta_extractos,
  public.herramientas_listado from anon;

grant select, insert, update, delete on public.herramientas to authenticated;
grant select, insert, delete on public.herramienta_archivos to authenticated;
grant select, insert, update, delete on public.herramienta_extractos to authenticated;
grant select on public.herramientas_listado to authenticated, service_role;
grant all on public.herramientas, public.herramienta_archivos, public.herramienta_extractos to service_role;

create policy herramientas_staff on public.herramientas
  for all to authenticated
  using ((select private.es_staff())) with check ((select private.es_staff()));
create policy herramienta_archivos_staff on public.herramienta_archivos
  for all to authenticated
  using ((select private.es_staff())) with check ((select private.es_staff()));
create policy herramienta_extractos_staff on public.herramienta_extractos
  for all to authenticated
  using ((select private.es_staff())) with check ((select private.es_staff()));

-- ───────────────────────── Depósito de archivos ─────────────────────────
-- Privado: los archivos solo salen por la app, con enlaces que caducan. Hasta
-- 50 MB por archivo; se suben directo desde el navegador (una Server Action no
-- deja pasar más de 4,5 MB en Vercel). Se pueden borrar. (El bloque se salta
-- donde no existe Supabase Storage, como en las pruebas.)
do $$
begin
  if exists (
    select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets'
  ) then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('herramientas', 'herramientas', false, 52428800)
    on conflict (id) do nothing;

    execute $p$
      create policy herramientas_archivos_leer on storage.objects
        for select to authenticated
        using (bucket_id = 'herramientas' and (select private.es_staff()))
    $p$;
    execute $p$
      create policy herramientas_archivos_subir on storage.objects
        for insert to authenticated
        with check (bucket_id = 'herramientas' and (select private.es_staff()))
    $p$;
    execute $p$
      create policy herramientas_archivos_borrar on storage.objects
        for delete to authenticated
        using (bucket_id = 'herramientas' and (select private.es_staff()))
    $p$;
  end if;
end;
$$;
