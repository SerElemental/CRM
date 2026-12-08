/** Texto de las notificaciones push (sin dependencias del servidor, para probarlo). */
import { ZONA_MARCELA, formatearDia, formatearHora, lunesDe, partesEnZona } from "./citas";

export type Aviso = {
  titulo: string;
  cuerpo: string;
  /** Página que se abre al tocar la notificación. */
  url: string;
  /** Avisos con la misma etiqueta se reemplazan en el teléfono en lugar de apilarse. */
  etiqueta?: string;
};

export type CambioCita = "nueva" | "movida" | "cancelada";

const TITULO: Record<CambioCita, string> = {
  nueva: "Nueva cita",
  movida: "Cita movida",
  cancelada: "Cita cancelada",
};

/** «Nueva cita» · «Adrián Marmolejo · lunes, 11 de enero, 10:00 a. m.» (hora de Marcela). */
export function avisoDeCita(
  cambio: CambioCita,
  cita: { id: string; inicio: string; paciente_nombre: string },
): Aviso {
  const fecha = partesEnZona(cita.inicio, ZONA_MARCELA).fecha;
  return {
    titulo: TITULO[cambio],
    cuerpo: `${cita.paciente_nombre} · ${formatearDia(fecha)}, ${formatearHora(cita.inicio, ZONA_MARCELA)}`,
    url: `/agenda?semana=${lunesDe(fecha)}`,
    etiqueta: `cita-${cita.id}`,
  };
}
