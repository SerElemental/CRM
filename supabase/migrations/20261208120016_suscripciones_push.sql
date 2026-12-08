-- ============================================================================
-- 0016 · Notificaciones push
-- ============================================================================
-- Cada dispositivo donde alguien del equipo activa los avisos (el CRM instalado
-- en el celular de Marcela, el navegador del computador…) deja aquí su
-- suscripción. Cuando se agenda, mueve o cancela una cita, el servidor avisa a
-- todos los dispositivos del equipo menos los de quien hizo el cambio.

create table public.suscripciones_push (
  id          uuid primary key default gen_random_uuid(),
  perfil_id   uuid not null references auth.users (id) on delete cascade default auth.uid(),
  -- La dirección del servicio de push (Apple, Google, Mozilla…): siempre https.
  endpoint    text not null unique check (endpoint ~* '^https://' and length(endpoint) <= 1000),
  p256dh      text not null check (length(p256dh) between 1 and 200),
  auth        text not null check (length(auth) between 1 and 100),
  dispositivo text check (dispositivo is null or length(dispositivo) <= 300),
  created_at  timestamptz not null default now()
);

comment on table public.suscripciones_push is
  'Dispositivos que reciben avisos push del CRM (citas nuevas, movidas o canceladas).';

create index suscripciones_push_perfil_idx on public.suscripciones_push (perfil_id);

alter table public.suscripciones_push enable row level security;
revoke all on public.suscripciones_push from anon;
grant select, insert, delete on public.suscripciones_push to authenticated;
grant all on public.suscripciones_push to service_role;

-- Cada quien ve y administra solo sus propios dispositivos.
create policy suscripciones_push_propias on public.suscripciones_push
  for all to authenticated
  using (perfil_id = (select auth.uid()) and (select private.es_staff()))
  with check (perfil_id = (select auth.uid()) and (select private.es_staff()));

-- A quién avisar: los dispositivos del resto del equipo. Solo la llama alguien
-- del equipo, desde el servidor, justo después de cambiar una cita.
create or replace function public.suscripciones_push_destino()
returns table (endpoint text, p256dh text, auth text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.endpoint, s.p256dh, s.auth
    from public.suscripciones_push s
    join public.profiles p on p.id = s.perfil_id and p.activo
   where (select private.es_staff())
     and s.perfil_id is distinct from (select auth.uid());
$$;

-- Un servicio de push respondió que el dispositivo ya no existe: se borra.
create or replace function public.eliminar_suscripcion_push(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.suscripciones_push
   where endpoint = p_endpoint and (select private.es_staff());
$$;

revoke all on function public.suscripciones_push_destino() from public, anon;
revoke all on function public.eliminar_suscripcion_push(text) from public, anon;
grant execute on function public.suscripciones_push_destino() to authenticated;
grant execute on function public.eliminar_suscripcion_push(text) to authenticated;
