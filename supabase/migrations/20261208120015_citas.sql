-- ============================================================================
-- 0015 · Citas (agenda)
-- ============================================================================
-- Reemplaza a Calendly. Cada cita es un rango de tiempo exacto (`timestamptz`,
-- guardado en UTC) y lleva la zona horaria del paciente para mostrarle la hora
-- en su país en los correos. La agenda se ve en la hora de Marcela
-- (America/New_York), que se fija en la aplicación.
--
-- Las integraciones se llenan cuando estén conectadas:
--   · zoom_reunion_id / zoom_enlace   → la reunión de Zoom de la cita;
--   · google_evento_id                → la copia en su calendario «Pacientes»;
--   · recordatorio_enviado_en         → el correo de 24 h antes ya salió.

create type public.cita_estado as enum ('programada', 'cancelada', 'realizada', 'no_asistio');
create type public.cita_origen as enum ('crm', 'reserva', 'calendly');

create table public.citas (
  id                      uuid primary key default gen_random_uuid(),
  paciente_id             uuid not null references public.pacientes (id) on delete cascade,
  inicio                  timestamptz not null,
  fin                     timestamptz not null,
  -- Zona IANA del paciente («America/Bogota», «Europe/Lisbon»…). Se valida en el trigger.
  zona_horaria            text not null default 'America/Bogota'
                            check (length(zona_horaria) between 1 and 64),
  estado                  public.cita_estado not null default 'programada',
  origen                  public.cita_origen not null default 'crm',
  notas                   text check (notas is null or length(notas) <= 2000),
  zoom_reunion_id         text,
  zoom_enlace             text check (zoom_enlace is null or zoom_enlace ~* '^https://'),
  google_evento_id        text,
  recordatorio_enviado_en timestamptz,
  cancelada_en            timestamptz,
  creada_por              uuid references auth.users (id) on delete set null default auth.uid(),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint citas_duracion check (fin > inicio and fin - inicio <= interval '8 hours'),
  -- Marcela atiende una cita a la vez: dos citas programadas no se pueden cruzar.
  constraint citas_sin_cruce exclude using gist (tstzrange(inicio, fin) with &&)
    where (estado = 'programada')
);

comment on table public.citas is
  'Agenda de Marcela. Reemplaza a Calendly: citas con zona horaria del paciente, Zoom y recordatorio.';
comment on column public.citas.zona_horaria is
  'Zona horaria del paciente: con ella se le escribe la hora en los correos.';
comment on column public.citas.recordatorio_enviado_en is
  'Cuándo salió el recordatorio de 24 h. Vuelve a null si la cita se mueve.';

create index citas_inicio_idx on public.citas (inicio);
create index citas_paciente_idx on public.citas (paciente_id, inicio desc);
-- Lo que consulta el envío de recordatorios.
create index citas_por_recordar_idx on public.citas (inicio)
  where estado = 'programada' and recordatorio_enviado_en is null;

create or replace function private.citas_antes_de_guardar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Postgres rechaza una zona que no conoce: así solo entran zonas IANA válidas.
  begin
    perform now() at time zone new.zona_horaria;
  exception when others then
    raise exception 'Zona horaria desconocida: %', new.zona_horaria using errcode = '22023';
  end;

  new.notas := nullif(btrim(new.notas), '');

  if tg_op = 'UPDATE' then
    -- Si la cita se mueve, el recordatorio se vuelve a enviar con la hora nueva.
    if new.inicio is distinct from old.inicio then
      new.recordatorio_enviado_en := null;
    end if;
    if new.estado = 'cancelada' and old.estado <> 'cancelada' then
      new.cancelada_en := now();
    elsif new.estado <> 'cancelada' then
      new.cancelada_en := null;
    end if;
  elsif new.estado = 'cancelada' then
    new.cancelada_en := coalesce(new.cancelada_en, now());
  end if;
  return new;
end;
$$;
revoke all on function private.citas_antes_de_guardar() from public;

create trigger citas_antes_de_guardar
  before insert or update on public.citas
  for each row execute function private.citas_antes_de_guardar();

create trigger citas_set_updated_at
  before update on public.citas
  for each row execute function private.set_updated_at();

-- ───────────────────────── Agenda ─────────────────────────
-- Cita + los datos del paciente que hacen falta para mostrarla y avisarle.
create view public.citas_agenda
with (security_invoker = true) as
select
  c.*,
  p.nombre_completo as paciente_nombre,
  p.email           as paciente_email,
  p.telefono        as paciente_telefono,
  p.pais            as paciente_pais
from public.citas c
join public.pacientes p on p.id = c.paciente_id;

comment on view public.citas_agenda is 'Citas con nombre y contacto del paciente. Base de la agenda.';

-- ───────────────────────── Permisos ─────────────────────────
alter table public.citas enable row level security;

revoke all on public.citas, public.citas_agenda from anon;
grant select, insert, update, delete on public.citas to authenticated;
grant select on public.citas_agenda to authenticated, service_role;
grant all on public.citas to service_role;

create policy citas_staff on public.citas
  for all to authenticated
  using ((select private.es_staff())) with check ((select private.es_staff()));
