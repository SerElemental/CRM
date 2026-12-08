"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { MAX_ARCHIVO, claseArchivo, extension, idYoutube, normalizarEnlace, sinTildes } from "@/lib/herramientas";
import { imagenDeVistaPrevia } from "@/lib/herramientas/vista-previa";
import { createClient } from "@/lib/supabase/server";

export type HerramientaState = { ok?: true; error?: string } | undefined;

const uuid = z.uuid();
const esId = (v: string) => uuid.safeParse(v).success;
const limpio = (max: number) => z.string().trim().max(max, "El texto es demasiado largo.");

/** Sin vacías ni repetidas (aunque cambien mayúsculas o tildes); máximo 30. */
function limpiarEtiquetas(lista: string[]): string[] {
  const vistas = new Map<string, string>();
  for (const e of lista) {
    const t = e.trim().slice(0, 120);
    if (t && !vistas.has(sinTildes(t))) vistas.set(sinTildes(t), t);
  }
  return [...vistas.values()].slice(0, 30);
}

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
  const temas = limpiarEtiquetas(formData.getAll("temas").map(String));
  if (!titulo) return { error: "Escribe el nombre de la herramienta." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("herramientas").insert({ titulo, tipo, temas }).select("id").single();
  if (error || !data) return { error: "No se pudo crear la herramienta. Intenta de nuevo." };
  refrescar();
  redirect(`/herramientas/${data.id}`);
}

const propiedadesSchema = z.object({
  titulo: limpio(300).min(1, "La herramienta necesita un nombre."),
  autores: z.array(limpio(120).min(1)).max(20),
  temas: z.array(limpio(120).min(1)).max(30, "Máximo 30 temas."),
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
  const { data: antes } = await supabase
    .from("herramientas").select("ubicacion, portada_origen").eq("id", id).maybeSingle();
  if (!antes) return { error: "La herramienta ya no existe." };
  const { error } = await supabase.from("herramientas").update({
    titulo: r.data.titulo,
    autores: limpiarEtiquetas(r.data.autores),
    temas: limpiarEtiquetas(r.data.temas),
    tipo: r.data.tipo || null,
    ubicacion,
    estado: r.data.estado,
  }).eq("id", id);
  if (error) return { error: "No se pudo guardar." };

  // Enlace nuevo: la portada sale de su imagen de vista previa, salvo que la
  // portada venga de un archivo o la haya puesto Marcela.
  if (ubicacion !== antes.ubicacion && (antes.portada_origen ?? "enlace") === "enlace") {
    const deArticulo = ubicacion && !idYoutube(ubicacion);
    const lista = deArticulo ? await portadaDelEnlace(supabase, id, ubicacion) : false;
    if (!lista && antes.portada_origen === "enlace") await cambiarPortada(supabase, id, null);
  }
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
  const [{ data: archivos }, { data: h }] = await Promise.all([
    supabase.from("herramienta_archivos").select("ruta").eq("herramienta_id", id),
    supabase.from("herramientas").select("portada_ruta").eq("id", id).maybeSingle(),
  ]);
  const rutas = [...(archivos ?? []).map((a) => a.ruta), ...(h?.portada_ruta ? [h.portada_ruta] : [])];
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
  /** La miniatura que el navegador sacó del PDF o de la imagen, ya subida. */
  portada: z.string().max(200).nullable().optional(),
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

  const { portada, ...archivo } = r.data;
  const portadaValida = portada && rutaDePortada(id, portada) ? portada : null;

  const supabase = await createClient();
  const { data: nuevo, error } = await supabase
    .from("herramienta_archivos").insert({ herramienta_id: id, ...archivo }).select("id").single();
  if (error || !nuevo) {
    await supabase.storage.from("herramientas").remove([archivo.ruta, ...(portadaValida ? [portadaValida] : [])]);
    return { error: "El archivo se subió, pero no quedó registrado. Intenta de nuevo." };
  }
  // La miniatura solo se vuelve portada si la herramienta todavía no tiene una.
  if (portadaValida) {
    const { data: h } = await supabase.from("herramientas").select("portada_ruta").eq("id", id).maybeSingle();
    if (h && !h.portada_ruta) await cambiarPortada(supabase, id, { ruta: portadaValida, origen: "archivo", archivoId: nuevo.id });
    else await supabase.storage.from("herramientas").remove([portadaValida]);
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
  // Si la portada salió de este archivo, se va con él.
  const { data: h } = await supabase.from("herramientas").select("portada_archivo_id").eq("id", id).maybeSingle();
  if (h?.portada_archivo_id === archivoId) await cambiarPortada(supabase, id, null);
  const { error: e1 } = await supabase.storage.from("herramientas").remove([a.ruta]);
  if (e1) return { error: "No se pudo borrar el archivo." };
  const { error } = await supabase.from("herramienta_archivos").delete().eq("id", archivoId);
  if (error) return { error: "No se pudo borrar el archivo." };
  refrescar(id);
  return { ok: true };
}

// ───────────────────────── Portada ─────────────────────────
// La imagen de la tarjeta en la biblioteca. Siempre es un objeto propio
// («<herramienta>/portada-<uuid>.jpg»), nunca el archivo original.

type Cliente = Awaited<ReturnType<typeof createClient>>;

const rutaDePortada = (id: string, ruta: string) =>
  new RegExp(`^${id}/portada-[0-9a-f-]{36}\\.(jpg|png|webp|gif)$`, "i").test(ruta);

/** Cambia la portada (o la quita, con null) y borra del depósito la anterior. */
async function cambiarPortada(
  supabase: Cliente, id: string,
  nueva: { ruta: string; origen: "enlace" | "archivo" | "subida"; archivoId?: string | null } | null,
): Promise<boolean> {
  const { data: h } = await supabase.from("herramientas").select("portada_ruta").eq("id", id).maybeSingle();
  if (!h) return false;
  const { error } = await supabase.from("herramientas").update({
    portada_ruta: nueva?.ruta ?? null,
    portada_origen: nueva?.origen ?? null,
    portada_archivo_id: nueva?.archivoId ?? null,
  }).eq("id", id);
  if (error) {
    if (nueva) await supabase.storage.from("herramientas").remove([nueva.ruta]);
    return false;
  }
  if (h.portada_ruta && h.portada_ruta !== nueva?.ruta) await supabase.storage.from("herramientas").remove([h.portada_ruta]);
  return true;
}

/** Baja la imagen de vista previa del artículo y la deja de portada. */
async function portadaDelEnlace(supabase: Cliente, id: string, url: string): Promise<boolean> {
  const imagen = await imagenDeVistaPrevia(url);
  if (!imagen) return false;
  const ruta = `${id}/portada-${randomUUID()}.${imagen.extension}`;
  const { error } = await supabase.storage.from("herramientas").upload(ruta, imagen.datos, { contentType: imagen.tipo });
  if (error) return false;
  return cambiarPortada(supabase, id, { ruta, origen: "enlace" });
}

/** «Usar la imagen del enlace»: vuelve a buscar la vista previa del artículo. */
export async function portadaDesdeEnlace(id: string): Promise<HerramientaState> {
  await requireProfile();
  if (!esId(id)) return { error: "Herramienta inválida." };
  const supabase = await createClient();
  const { data: h } = await supabase.from("herramientas").select("ubicacion").eq("id", id).maybeSingle();
  if (!h?.ubicacion) return { error: "Primero escribe el enlace en «Ubicación»." };
  if (idYoutube(h.ubicacion)) return { error: "Los vídeos de YouTube ya muestran su propia miniatura." };
  if (!(await portadaDelEnlace(supabase, id, h.ubicacion))) {
    return { error: "Esa página no tiene imagen de vista previa (o no dejó leerla). Puedes subir una imagen." };
  }
  refrescar(id);
  return { ok: true };
}

/** Una portada que el navegador ya subió: la primera página de un PDF o una imagen elegida a mano. */
export async function establecerPortada(
  id: string, ruta: string, origen: "archivo" | "subida", archivoId: string | null,
): Promise<HerramientaState> {
  await requireProfile();
  if (!esId(id) || !rutaDePortada(id, ruta) || (archivoId && !esId(archivoId))) return { error: "Portada inválida." };
  if (origen !== "archivo" && origen !== "subida") return { error: "Portada inválida." };
  const supabase = await createClient();
  if (archivoId) {
    const { data: a } = await supabase
      .from("herramienta_archivos").select("id").eq("id", archivoId).eq("herramienta_id", id).maybeSingle();
    if (!a) return { error: "El archivo ya no existe." };
  }
  if (!(await cambiarPortada(supabase, id, { ruta, origen, archivoId }))) return { error: "No se pudo guardar la portada." };
  refrescar(id);
  return { ok: true };
}

export async function quitarPortada(id: string): Promise<HerramientaState> {
  await requireProfile();
  if (!esId(id)) return { error: "Herramienta inválida." };
  const supabase = await createClient();
  if (!(await cambiarPortada(supabase, id, null))) return { error: "No se pudo quitar la portada." };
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
