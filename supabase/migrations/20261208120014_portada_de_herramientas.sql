-- ============================================================================
-- 0014 · Portada de las herramientas
-- ============================================================================
-- Una imagen para la tarjeta de la biblioteca, como la miniatura de YouTube:
--   · 'enlace'  la imagen de vista previa que publica el artículo web (og:image);
--   · 'archivo' la primera página de un PDF, o la imagen subida;
--   · 'subida'  una imagen que Marcela eligió a mano.
-- Vive en el depósito privado `herramientas`, dentro de la carpeta de la herramienta.

alter table public.herramientas
  add column portada_ruta text check (portada_ruta is null or portada_ruta like id::text || '/%'),
  add column portada_origen text check (portada_origen in ('enlace', 'archivo', 'subida')),
  add column portada_archivo_id uuid references public.herramienta_archivos (id) on delete set null,
  add constraint herramientas_portada_completa check ((portada_ruta is null) = (portada_origen is null));

-- La vista fija sus columnas al crearse: la portada va al final.
create or replace view public.herramientas_listado
with (security_invoker = true) as
select
  h.id, h.titulo, h.autores, h.tipo, h.ubicacion, h.estado, h.busqueda, h.created_at, h.updated_at,
  (select count(*)::int from public.herramienta_archivos a where a.herramienta_id = h.id) as archivos_total,
  (select count(*)::int from public.herramienta_extractos e where e.herramienta_id = h.id) as extractos_total,
  (length(btrim(h.contenido)) > 0) as tiene_contenido,
  h.temas,
  h.portada_ruta,
  h.portada_origen
from public.herramientas h;
