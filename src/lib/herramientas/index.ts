import {
  BookOpen, FileText, Headphones, type LucideIcon, Newspaper, NotebookPen, PlayCircle, Presentation, Wrench,
} from "lucide-react";
import type { HerramientaEstado } from "@/lib/database.types";
import type { Tono } from "@/lib/tono";

/** Tipos que se sugieren al escribir; Marcela puede crear otros. */
export const TIPOS_SUGERIDOS = ["Vídeo", "Artículo", "Libro", "Ejercicio", "Documento", "Podcast", "Presentación"];

/** Temas que se sugieren al clasificar; Marcela puede crear otros. */
export const TEMAS_SUGERIDOS = [
  "Ansiedad", "Depresión", "Duelo", "Aborto", "Autoestima", "Relaciones de pareja", "Familia",
  "Trauma", "Estrés", "Emociones", "Límites", "Infancia",
];

export const ESTADOS_HERRAMIENTA: { value: HerramientaEstado; label: string }[] = [
  { value: "sin_empezar", label: "Sin empezar" },
  { value: "en_curso", label: "En curso" },
  { value: "finalizado", label: "Finalizado" },
];
export const ESTADO_HERRAMIENTA_LABEL: Record<HerramientaEstado, string> = {
  sin_empezar: "Sin empezar", en_curso: "En curso", finalizado: "Finalizado",
};
export const ESTADO_HERRAMIENTA_TONO: Record<HerramientaEstado, Tono> = {
  sin_empezar: "outline", en_curso: "warning", finalizado: "success",
};

export const sinTildes = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Junta las sugerencias sin repetir (sin importar mayúsculas ni tildes), en orden alfabético. */
export function unirEtiquetas(...listas: string[][]): string[] {
  const vistas = new Map<string, string>();
  for (const t of listas.flat()) {
    const limpio = t.trim();
    if (limpio && !vistas.has(sinTildes(limpio))) vistas.set(sinTildes(limpio), limpio);
  }
  return [...vistas.values()].sort((a, b) => a.localeCompare(b, "es"));
}

/** Ícono según el tipo (lo que no se reconoce lleva una herramienta). */
export function iconoTipo(tipo: string | null): LucideIcon {
  const t = sinTildes(tipo ?? "");
  if (/video|pelicula|charla|ted/.test(t)) return PlayCircle;
  if (/articulo|noticia|blog/.test(t)) return Newspaper;
  if (/libro|cuento/.test(t)) return BookOpen;
  if (/ejercicio|taller|tarea|actividad/.test(t)) return NotebookPen;
  if (/podcast|audio|meditacion|cancion/.test(t)) return Headphones;
  if (/presentacion|diapositiva/.test(t)) return Presentation;
  if (/documento|pdf|guia|formato|ficha/.test(t)) return FileText;
  return Wrench;
}

/** El identificador de un vídeo de YouTube, o null si el enlace no es de YouTube. */
export function idYoutube(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\.|^m\./, "");
    let id: string | null = null;
    if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
    else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      if (u.pathname === "/watch") id = u.searchParams.get("v");
      else {
        const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/);
        id = m?.[1] ?? null;
      }
    }
    return id && /^[\w-]{6,20}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * Lo que se escribe en «Ubicación», como enlace válido: agrega `https://` si
 * falta. Devuelve null si está vacío y `false` si no parece un enlace.
 */
export function normalizarEnlace(texto: string): string | null | false {
  const t = texto.trim();
  if (!t) return null;
  const conEsquema = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(conEsquema);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) return false;
    return u.toString();
  } catch {
    return false;
  }
}

/** «youtu.be/3GZ…sQ7Vkg»: el enlace corto, como lo muestra Notion. */
export function enlaceCorto(url: string): string {
  try {
    const u = new URL(url);
    const ruta = (u.pathname + u.search).replace(/\/$/, "");
    const host = u.hostname.replace(/^www\./, "");
    return ruta.length > 12 ? `${host}${ruta.slice(0, 4)}…${ruta.slice(-6)}` : `${host}${ruta}`;
  } catch {
    return url;
  }
}

// ───────────────────────── Archivos ─────────────────────────

export const MAX_ARCHIVO = 50 * 1024 * 1024;

const EXTENSIONES: Record<string, string> = {
  pdf: "PDF", doc: "Word", docx: "Word", odt: "Documento", rtf: "Documento", txt: "Texto",
  ppt: "PowerPoint", pptx: "PowerPoint", key: "Keynote", xls: "Excel", xlsx: "Excel", csv: "Excel",
  png: "Imagen", jpg: "Imagen", jpeg: "Imagen", webp: "Imagen", gif: "Imagen", heic: "Imagen",
  mp3: "Audio", m4a: "Audio", wav: "Audio", mp4: "Vídeo", mov: "Vídeo",
};
export const ACEPTA_ARCHIVOS = Object.keys(EXTENSIONES).map((e) => `.${e}`).join(",");

export const extension = (nombre: string) =>
  nombre.includes(".") ? nombre.split(".").pop()!.toLowerCase().replace(/[^a-z0-9]/g, "") : "";

/** «PDF», «Word»… o null si la extensión no se admite. */
export const claseArchivo = (nombre: string): string | null => EXTENSIONES[extension(nombre)] ?? null;

export const tamanoLegible = (bytes: number | null) =>
  bytes == null ? "" : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Si de este archivo se puede sacar una miniatura para la portada (PDF o imagen). */
export const admiteMiniatura = (nombre: string) => ["pdf", "jpg", "jpeg", "png", "webp", "gif"].includes(extension(nombre));
