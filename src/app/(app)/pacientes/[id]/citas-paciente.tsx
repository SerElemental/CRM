import { CalendarPlus, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ZONA_MARCELA, formatearDia, formatearHora, nombreZona, partesEnZona } from "@/lib/citas";
import type { CitaAgenda } from "@/lib/database.types";
import { CitaDialogo } from "../../agenda/cita-dialogo";

/** Próximas citas del paciente, en la ficha, con el botón para agendar otra. */
export function CitasPaciente({
  paciente, citas, zonaInicial, hoy,
}: {
  paciente: { id: string; nombre: string; pais: string | null };
  /** Programadas y por venir, de la más cercana a la más lejana. */
  citas: CitaAgenda[];
  zonaInicial: string;
  hoy: string;
}) {
  return (
    <section className="space-y-3.5" aria-labelledby="citas-titulo">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="citas-titulo" className="text-[1.1875rem] font-semibold tracking-[-0.01em]">Próximas citas</h2>
        <CitaDialogo
          paciente={paciente} zonaInicial={zonaInicial} fechaInicial={hoy}
          render={<Button variant="brand" size="sm" />}
        >
          <CalendarPlus /> Agendar cita
        </CitaDialogo>
      </div>
      {citas.length === 0 ? (
        <p className="panel text-muted-foreground px-5 py-5 text-sm">No tiene citas programadas.</p>
      ) : (
        <ul className="panel divide-border divide-y">
          {citas.map((c) => {
            const dia = partesEnZona(c.inicio, ZONA_MARCELA).fecha;
            return (
              <li key={c.id}>
                <CitaDialogo
                  cita={c}
                  render={
                    <button
                      type="button"
                      className="hover:bg-muted/60 flex w-full flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-5 py-3 text-left transition-colors first:rounded-t-xl last:rounded-b-xl"
                    />
                  }
                >
                  <span className="text-sm">
                    <span className="font-medium first-letter:uppercase">{formatearDia(dia)}</span>
                    <span className="text-secondary-foreground"> · {formatearHora(c.inicio, ZONA_MARCELA)} (Este EE. UU.)</span>
                  </span>
                  <span className="text-muted-foreground flex items-center gap-2 text-[0.8125rem]">
                    {formatearHora(c.inicio, c.zona_horaria) !== formatearHora(c.inicio, ZONA_MARCELA) &&
                      `${formatearHora(c.inicio, c.zona_horaria)} en ${nombreZona(c.zona_horaria)}`}
                    {c.zoom_enlace && <Video aria-label="Con Zoom" className="size-3.5" />}
                  </span>
                </CitaDialogo>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
