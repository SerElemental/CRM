import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Video } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  CITA_ESTADO_LABEL, ZONA_MARCELA, duracionMinutos, formatearDia, formatearHora, hoyEnZona, instanteEnZona, lunesDe,
  nombreZona, partesEnZona, sumarDias,
} from "@/lib/citas";
import type { CitaAgenda } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { AvisosPush } from "./avisos-push";
import { CitaDialogo } from "./cita-dialogo";

export const metadata: Metadata = { title: "Agenda" };

const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

function rangoSemana(lunes: string) {
  const domingo = sumarDias(lunes, 6);
  const fmt = (f: string, mes: boolean) =>
    new Intl.DateTimeFormat("es-CO", { timeZone: "UTC", day: "numeric", ...(mes ? { month: "long" } : {}) })
      .format(new Date(`${f}T12:00:00Z`));
  const mismoMes = lunes.slice(0, 7) === domingo.slice(0, 7);
  return `${fmt(lunes, !mismoMes)} – ${fmt(domingo, true)} ${domingo.slice(0, 4)}`;
}

function TarjetaCita({ cita }: { cita: CitaAgenda }) {
  const programada = cita.estado === "programada";
  const horaMarcela = formatearHora(cita.inicio, ZONA_MARCELA);
  // Solo se muestra la hora del paciente cuando su reloj marca otra cosa.
  const otraHora = formatearHora(cita.inicio, cita.zona_horaria) !== horaMarcela;
  const contenido = (
    <>
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-[0.8125rem] font-semibold whitespace-nowrap tabular-nums">
          {horaMarcela}
          <span className="text-muted-foreground font-normal"> · {duracionMinutos(cita.inicio, cita.fin)} min</span>
        </span>
        {cita.zoom_enlace && <Video aria-label="Con Zoom" className="text-muted-foreground size-3.5 shrink-0" />}
      </span>
      <span
        title={cita.paciente_nombre}
        className={cn("line-clamp-2 text-sm leading-snug font-medium", !programada && "line-through")}
      >
        {cita.paciente_nombre}
      </span>
      {otraHora && (
        <span className="text-muted-foreground block truncate text-xs">
          {formatearHora(cita.inicio, cita.zona_horaria)} en {nombreZona(cita.zona_horaria)}
        </span>
      )}
      {!programada && <span className="text-muted-foreground block text-xs">{CITA_ESTADO_LABEL[cita.estado]}</span>}
    </>
  );
  const clases = "block w-full space-y-0.5 rounded-lg border px-3 py-2 text-left";

  if (!programada) {
    return <div className={cn(clases, "border-border text-muted-foreground border-dashed")}>{contenido}</div>;
  }
  return (
    <CitaDialogo
      cita={cita}
      render={<button type="button" className={cn(clases, "border-brand/40 bg-brand/8 hover:bg-brand/15 transition-colors")} />}
    >
      {contenido}
    </CitaDialogo>
  );
}

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const hoy = hoyEnZona(ZONA_MARCELA);
  const pedida = uno(sp.semana);
  const lunes = lunesDe(/^\d{4}-\d{2}-\d{2}$/.test(pedida) ? pedida : hoy);
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("citas_agenda")
    .select("*")
    .gte("inicio", instanteEnZona(lunes, "00:00", ZONA_MARCELA).toISOString())
    .lt("inicio", instanteEnZona(sumarDias(lunes, 7), "00:00", ZONA_MARCELA).toISOString())
    .order("inicio")
    .range(0, 999);

  const porDia = new Map<string, CitaAgenda[]>(dias.map((d) => [d, []]));
  for (const c of data ?? []) porDia.get(partesEnZona(c.inicio, ZONA_MARCELA).fecha)?.push(c);
  const programadas = (data ?? []).filter((c) => c.estado === "programada").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="titulo">Agenda</h1>
          <p className="text-muted-foreground text-sm">
            Hora de Marcela · Este de EE. UU. (Easley, Carolina del Sur)
          </p>
        </div>
        {/* En otra semana, la fecha propuesta es el lunes de esa semana. */}
        <CitaDialogo fechaInicial={lunes === lunesDe(hoy) ? hoy : lunes} render={<Button />}>
          <Plus strokeWidth={2.2} /> Agendar cita
        </CitaDialogo>
      </div>

      <AvisosPush />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link
            href={`/agenda?semana=${sumarDias(lunes, -7)}`} aria-label="Semana anterior"
            className={buttonVariants({ variant: "outline", size: "icon-sm" })}
          >
            <ChevronLeft />
          </Link>
          <Link
            href={`/agenda?semana=${sumarDias(lunes, 7)}`} aria-label="Semana siguiente"
            className={buttonVariants({ variant: "outline", size: "icon-sm" })}
          >
            <ChevronRight />
          </Link>
          {lunes !== lunesDe(hoy) && (
            <Link href="/agenda" className={buttonVariants({ variant: "ghost", size: "sm" })}>Esta semana</Link>
          )}
          <h2 className="ml-1 text-[1.0625rem] font-semibold first-letter:uppercase">{rangoSemana(lunes)}</h2>
        </div>
        <p className="text-muted-foreground text-sm" aria-live="polite">
          {programadas === 0 ? "Sin citas programadas" : `${programadas} ${programadas === 1 ? "cita programada" : "citas programadas"}`}
        </p>
      </div>

      {error ? (
        <p role="alert" className="panel text-destructive px-5 py-5 text-sm">No se pudo cargar la agenda. Recarga la página.</p>
      ) : (
        <ol className="grid gap-3 xl:grid-cols-7">
          {dias.map((dia) => {
            const citas = porDia.get(dia) ?? [];
            const esHoy = dia === hoy;
            return (
              <li
                key={dia}
                className={cn(
                  "panel flex flex-col gap-2 p-2.5 xl:min-h-48",
                  esHoy && "border-foreground/40",
                  citas.length === 0 && "max-xl:flex-row max-xl:items-center max-xl:justify-between",
                )}
              >
                <div className="flex items-baseline justify-between gap-2 px-1">
                  <span className={cn("text-[0.8125rem] font-medium first-letter:uppercase", esHoy ? "text-foreground" : "text-secondary-foreground")}>
                    {formatearDia(dia).replace(/ de [a-z]+$/, "")}
                  </span>
                  {esHoy && <span className="rotulo text-foreground">Hoy</span>}
                </div>
                {citas.length === 0 ? (
                  <CitaDialogo
                    fechaInicial={dia}
                    render={
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-foreground hover:bg-muted rounded-md px-1 py-1 text-left text-xs xl:mt-auto"
                      />
                    }
                  >
                    <span className="xl:hidden">Sin citas · </span>Agendar
                  </CitaDialogo>
                ) : (
                  citas.map((c) => <TarjetaCita key={c.id} cita={c} />)
                )}
              </li>
            );
          })}
        </ol>
      )}

      {!error && (data ?? []).length === 0 && lunes === lunesDe(hoy) && (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <CalendarDays className="size-4" />
          Las citas que agendes aquí reemplazan a Calendly. Pronto se conectan con Zoom, tu Google Calendar y los recordatorios.
        </p>
      )}
    </div>
  );
}
