"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { MAX_ARCHIVO, claseArchivo, extension, normalizarEnlace } from "@/lib/herramientas";
import { createClient } from "@/lib/supabase/server";

export type HerramientaState = { ok?: true; error?: string } | undefined;

const uuid = z.uuid();
const esId = (v: string) => uuid.safeParse(v).success;
const limpio = (max: number) => z.string().trim().max(max, "El texto es demasiado largo.");

function refrescar(id?: string) {
  revalidatePath("/herramientas");
  if (id) revalidatePath(`/herramientas/${id}`);
}

// ───────────────────────── Herramienta ─────────────────────────

/** Crea la herramienta con su título (y tipo, si se eligió) y entra a ella. */
export async function crearHerramienta(_prev: HerramientaState, formData: FormData): Promise<HerramientaState> {
  await requireProfile();
  const titulo = String(formData.get("titulo") ?? "").trim().slice(0, 300);
  const tipo = String(formData.get("tipo") ?? "").trim().slice(0, 60) || null;
  if (!titulo) return { error: "Escribe el nombre de la herramienta." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("herramientas").insert({ titulo, tipo }).select("id").single();
  if (error || !data) return { error: "No se pudo crear la herramienta. Intenta de nuevo." };
  refrescar();
  redirect(`/herramientas/${data.id}`);
}

const propiedadesSchema = z.object({
  titulo: limpio(300).min(1, "La herramienta necesita un nombre."),
  autores: z.array(limpio(120).min(1)).max(20),
  tipo: limpio(60),
  ubicacion: limpio(2000),
  estado: z.enum(["sin_empezar", "en_curso", "finalizado"]).nullable(),
});
export type PropiedadesHerramienta = z.input<typeof propiedadesSchema>;

/** Las propiedades de la página (título, autores, tipo, enlace y estado). La llama el autoguardado. */
export async function guardarPropiedades(id: string, datos: PropiedadesHerramienta): Promise<HerramientaState> {
  await requireProfile();
  if (!esId(id)) return { error: "Herramienta inválida." };
  const r = propiedadesSchema.safeParse(datos);
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Datos inválidos." };
  const ubicacion = normalizarEnlace(r.data.ubicacion);
  if (ubicacion === false) return { error: "La ubicación no parece un enlace (por ejemplo, youtu.be/…)." };

  const supabase = await createClient();
  const { error } = await supabase.from("herramientas").update({
    titulo: r.data.titulo,
    autores: [...new Set(r.data.autores)],
    tipo: r.data.tipo || null,
    ubicacion,
    estado: r.data.estado,
  }).eq("id", id);
  if (error) return { error: "No se pudo guardar." };
  refrescar(id);
  return { ok: true };
}

/** El texto libre de la página. La llama el autoguardado mientras se escribe. */
export async function guardarContenido(id: string, contenido: string): Promise<HerramientaState> {
  await requireProfile();
  if (!esId(id)) return { error: "Herramienta inválida." };
  if (typeof contenido !== "string" || contenido.length > 100000) return { error: "El texto es demasiado largo." };
  const supabase = await createClient();
  const { error } = await supabase.from("herramientas").update({ contenido }).eq("id", id);
  if (error) return { error: "No se pudo guardar." };
  revalidatePath("/herramientas");
  return { ok: true };
}

/** Elimina la herramienta con sus archivos (del depósito también) y sus extractos. */
export async function eliminarHerramienta(id: string): Promise<HerramientaState> {
  await requireProfile();
  if (!esId(id)) return { error: "Herramienta inválida." };
  const supabase = await createClient();
  const { data: archivos } = await supabase.from("herramienta_archivos").select("ruta").eq("herramienta_id", id);
  const rutas = (archivos ?? []).map((a) => a.ruta);
  if (rutas.length > 0) {
    const { error: e1 } = await supabase.storage.from("herramientas").remove(rutas);
    if (e1) return { error: "No se pudieron borrar los archivos. Intenta de nuevo." };
  }
  const { error } = await supabase.from("herramientas").delete().eq("id", id);
  if (error) return { error: "No se pudo eliminar la herramienta." };
  refrescar();
  redirect("/herramientas");
}

// ───────────────────────── Archivos ─────────────────────────
// El navegador sube el archivo directo al depósito (una Server Action no deja
// pasar más de 4,5 MB en Vercel) y luego lo registra aquí.

const archivoSchema = z.object({
  nombre: z.string().trim().min(1).max(250),
  ruta: z.string().max(200),
  tipo: z.string().max(200).nullable(),
  tamano: z.number().int().min(0).max(MAX_ARCHIVO),
});

export async function registrarArchivo(id: string, datos: z.input<typeof archivoSchema>): Promise<HerramientaState> {
  await requireProfile();
  if (!esId(id)) return { error: "Herramienta inválida." };
  const r = archivoSchema.safeParse(datos);
  if (!r.success) return { error: "El archivo no es válido o pesa más de 50 MB." };
  const ext = claseArchivo(r.data.nombre) ? extension(r.data.nombre) : null;
  if (!ext || !new RegExp(`^${id}/[0-9a-f-]{36}\\.${ext}$`, "i").test(r.data.ruta)) {
    return { error: "Ese tipo de archivo no se admite." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("herramienta_archivos").insert({ herramienta_id: id, ...r.data });
  if (error) {
    await supabase.storage.from("herramientas").remove([r.data.ruta]);
    return { error: "El archivo se subió, pero no quedó registrado. Intenta de nuevo." };
  }
  refrescar(id);
  return { ok: true };
}

export async function eliminarArchivo(id: string, archivoId: string): Promise<HerramientaState> {
  await requireProfile();
  if (!esId(id) || !esId(archivoId)) return { error: "Archivo inválido." };
  const supabase = await createClient();
  const { data: a } = await supabase
    .from("herramienta_archivos").select("ruta").eq("id", archivoId).eq("herramienta_id", id).maybeSingle();
  if (!a) return { error: "El archivo ya no existe." };
  const { error: e1 } = await supabase.storage.from("herramientas").remove([a.ruta]);
  if (e1) return { error: "No se pudo borrar el archivo." };
  const { error } = await supabase.from("herramienta_archivos").delete().eq("id", archivoId);
  if (error) return { error: "No se pudo borrar el archivo." };
  refrescar(id);
  return { ok: true };
}

// ───────────────────────── Extractos ─────────────────────────

const extractoSchema = z.object({
  titulo: limpio(300).min(1, "Escribe el nombre del extracto."),
  posicion: limpio(100),
  tipo: limpio(60),
  contenido: z.string().max(100000, "El texto es demasiado largo."),
});
export type DatosExtracto = z.input<typeof extractoSchema>;

/** Crea (sin `extractoId`) o actualiza un extracto. */
export async function guardarExtracto(
  id: string, extractoId: string | null, datos: DatosExtracto,
): Promise<HerramientaState & { extractoId?: string }> {
  await requireProfile();
  if (!esId(id) || (extractoId && !esId(extractoId))) return { error: "Extracto inválido." };
  const r = extractoSchema.safeParse(datos);
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Datos inválidos." };
  const fila = { ...r.data, posicion: r.data.posicion || null, tipo: r.data.tipo || null };

  const supabase = await createClient();
  const { data, error } = extractoId
    ? await supabase.from("herramienta_extractos").update(fila).eq("id", extractoId).eq("herramienta_id", id).select("id").maybeSingle()
    : await supabase.from("herramienta_extractos").insert({ herramienta_id: id, ...fila }).select("id").single();
  if (error || !data) return { error: "No se pudo guardar el extracto." };
  refrescar(id);
  return { ok: true, extractoId: data.id };
}

export async function eliminarExtracto(id: string, extractoId: string): Promise<HerramientaState> {
  await requireProfile();
  if (!esId(id) || !esId(extractoId)) return { error: "Extracto inválido." };
  const supabase = await createClient();
  const { error } = await supabase.from("herramienta_extractos").delete().eq("id", extractoId).eq("herramienta_id", id);
  if (error) return { error: "No se pudo eliminar el extracto." };
  refrescar(id);
  return { ok: true };
}
