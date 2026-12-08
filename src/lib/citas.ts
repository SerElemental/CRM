/**
 * Agenda: horas y zonas horarias.
 *
 * Cada cita es un instante exacto (UTC en la base). La agenda se ve en la hora de
 * Marcela; al paciente se le escribe en la de su país. Todo se calcula con `Intl`
 * (sin librerías): las reglas de horario de verano las pone el navegador o Node.
 */
import type { CitaEstado } from "@/lib/database.types";

/** Marcela vive en Easley, Carolina del Sur: hora del Este de EE. UU. */
export const ZONA_MARCELA = "America/New_York";

export const DURACIONES = [45, 50, 60, 90] as const;
export const DURACION_PREDETERMINADA = 60;

export const CITA_ESTADO_LABEL: Record<CitaEstado, string> = {
  programada: "Programada",
  cancelada: "Cancelada",
  realizada: "Realizada",
  no_asistio: "No asistió",
};

/** Las zonas de donde suelen ser los pacientes, primero en el selector. */
export const ZONAS_FRECUENTES: { zona: string; label: string }[] = [
  { zona: "America/Bogota", label: "Colombia (Bogotá)" },
  { zona: "America/New_York", label: "EE. UU. · Este (Nueva York, Carolina del Sur, Florida)" },
  { zona: "America/Chicago", label: "EE. UU. · Centro (Chicago, Texas)" },
  { zona: "America/Denver", label: "EE. UU. · Montaña (Denver)" },
  { zona: "America/Phoenix", label: "EE. UU. · Arizona" },
  { zona: "America/Los_Angeles", label: "EE. UU. · Pacífico (Los Ángeles)" },
  { zona: "America/Mexico_City", label: "México (Ciudad de México)" },
  { zona: "America/Lima", label: "Perú (Lima)" },
  { zona: "America/Santiago", label: "Chile (Santiago)" },
  { zona: "America/Argentina/Buenos_Aires", label: "Argentina (Buenos Aires)" },
  { zona: "America/Toronto", label: "Canadá · Este (Toronto)" },
  { zona: "Europe/Madrid", label: "España (Madrid)" },
  { zona: "Europe/Lisbon", label: "Portugal (Lisboa)" },
  { zona: "Europe/London", label: "Reino Unido (Londres)" },
  { zona: "Australia/Sydney", label: "Australia (Sídney)" },
];

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

const ZONA_POR_PAIS: Record<string, string> = {
  colombia: "America/Bogota",
  "estados unidos": "America/New_York",
  "ee. uu.": "America/New_York",
  "ee.uu.": "America/New_York",
  eeuu: "America/New_York",
  usa: "America/New_York",
  mexico: "America/Mexico_City",
  peru: "America/Lima",
  ecuador: "America/Guayaquil",
  panama: "America/Panama",
  "costa rica": "America/Costa_Rica",
  guatemala: "America/Guatemala",
  "el salvador": "America/El_Salvador",
  honduras: "America/Tegucigalpa",
  nicaragua: "America/Managua",
  venezuela: "America/Caracas",
  bolivia: "America/La_Paz",
  paraguay: "America/Asuncion",
  uruguay: "America/Montevideo",
  "republica dominicana": "America/Santo_Domingo",
  "puerto rico": "America/Puerto_Rico",
  cuba: "America/Havana",
  chile: "America/Santiago",
  argentina: "America/Argentina/Buenos_Aires",
  canada: "America/Toronto",
  espana: "Europe/Madrid",
  portugal: "Europe/Lisbon",
  "reino unido": "Europe/London",
  inglaterra: "Europe/London",
  irlanda: "Europe/Dublin",
  francia: "Europe/Paris",
  alemania: "Europe/Berlin",
  italia: "Europe/Rome",
  suiza: "Europe/Zurich",
  "paises bajos": "Europe/Amsterdam",
  holanda: "Europe/Amsterdam",
  belgica: "Europe/Brussels",
  australia: "Australia/Sydney",
};

/** Zona probable de un paciente según su país (si no se sabe, Colombia). */
export function zonaPorPais(pais: string | null | undefined): string {
  return (pais && ZONA_POR_PAIS[sinTildes(pais)]) || "America/Bogota";
}

export function esZonaValida(zona: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zona });
    return true;
  } catch {
    return false;
  }
}

const formatos = new Map<string, Intl.DateTimeFormat>();
function partesFmt(zona: string) {
  let f = formatos.get(zona);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zona, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
    formatos.set(zona, f);
  }
  return f;
}

/** Fecha y hora de reloj de `instante` en `zona`. */
export function partesEnZona(instante: Date | string, zona: string) {
  const p = Object.fromEntries(
    partesFmt(zona).formatToParts(new Date(instante)).map((x) => [x.type, x.value]),
  ) as Record<string, string>;
  return {
    fecha: `${p.year}-${p.month}-${p.day}`,
    hora: `${p.hour}:${p.minute}`,
    segundo: Number(p.second),
  };
}

/** Cuánto va adelante (+) o atrás (−) el reloj de `zona` respecto a UTC en ese instante, en ms. */
function desfase(zona: string, ms: number): number {
  const { fecha, hora, segundo } = partesEnZona(new Date(ms), zona);
  const [a, m, d] = fecha.split("-").map(Number);
  const [h, mi] = hora.split(":").map(Number);
  return Date.UTC(a, m - 1, d, h, mi, segundo) - Math.floor(ms / 1000) * 1000;
}

/**
 * El instante en que el reloj de `zona` marca `fecha` (AAAA-MM-DD) a la `hora` (HH:MM).
 * Una hora que no existe (el salto del horario de verano) cae una hora después.
 */
export function instanteEnZona(fecha: string, hora: string, zona: string): Date {
  const [a, m, d] = fecha.split("-").map(Number);
  const [h, mi] = hora.split(":").map(Number);
  const reloj = Date.UTC(a, m - 1, d, h, mi);
  const primero = reloj - desfase(zona, reloj);
  const segundo = reloj - desfase(zona, primero);
  return new Date(segundo);
}

/** `2:00 p. m.` */
export function formatearHora(instante: Date | string, zona: string): string {
  return new Intl.DateTimeFormat("es-CO", { timeZone: zona, hour: "numeric", minute: "2-digit" })
    .format(new Date(instante))
    .replace(/\s/g, " ");
}

/** `martes 15 de diciembre` (a partir de una fecha AAAA-MM-DD, sin zona). */
export function formatearDia(fecha: string, conAnio = false): string {
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: "UTC", weekday: "long", day: "numeric", month: "long", ...(conAnio ? { year: "numeric" } : {}),
  }).format(new Date(`${fecha}T12:00:00Z`));
}

/** Nombre corto de la zona para mostrar junto a una hora: «Bogotá», «Lisboa», «Este EE. UU.». */
export function nombreZona(zona: string): string {
  const f = ZONAS_FRECUENTES.find((z) => z.zona === zona);
  if (f) {
    const ciudad = f.label.match(/\(([^,)]+)/)?.[1];
    return zona === ZONA_MARCELA ? "Este EE. UU." : (ciudad ?? f.label);
  }
  return zona.split("/").pop()!.replace(/_/g, " ");
}

/** Todas las zonas que conoce el navegador (las frecuentes van aparte). */
export function todasLasZonas(): string[] {
  const conocidas = new Set(ZONAS_FRECUENTES.map((z) => z.zona));
  const todas = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  return todas.filter((z) => !conocidas.has(z));
}

// ───────────────────────── Semanas ─────────────────────────

export function sumarDias(fecha: string, dias: number): string {
  const f = new Date(`${fecha}T12:00:00Z`);
  f.setUTCDate(f.getUTCDate() + dias);
  return f.toISOString().slice(0, 10);
}

/** El lunes de la semana de `fecha`. */
export function lunesDe(fecha: string): string {
  const dia = new Date(`${fecha}T12:00:00Z`).getUTCDay(); // 0 = domingo
  return sumarDias(fecha, dia === 0 ? -6 : 1 - dia);
}

export function hoyEnZona(zona: string): string {
  return partesEnZona(new Date(), zona).fecha;
}

/** Minutos entre dos instantes. */
export function duracionMinutos(inicio: string, fin: string): number {
  return Math.round((new Date(fin).getTime() - new Date(inicio).getTime()) / 60000);
}
