/**
 * Miniaturas para la portada, hechas en el navegador: la primera página de un
 * PDF (con pdf.js) o una imagen achicada. Así la portada pesa poco aunque el
 * archivo original sea grande.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { admiteMiniatura, extension } from "@/lib/herramientas";

export { admiteMiniatura };

const ANCHO = 720;
const IMAGENES = new Set(["jpg", "jpeg", "png", "webp", "gif"]);

const aJpeg = (lienzo: HTMLCanvasElement) =>
  new Promise<Blob | null>((listo) => lienzo.toBlob(listo, "image/jpeg", 0.82));

async function dePdf(datos: ArrayBuffer): Promise<Blob | null> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const tarea = pdfjs.getDocument({ data: new Uint8Array(datos) });
  try {
    const documento = await tarea.promise;
    const pagina = await documento.getPage(1);
    const base = pagina.getViewport({ scale: 1 });
    const viewport = pagina.getViewport({ scale: ANCHO / base.width });
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(viewport.width);
    lienzo.height = Math.round(viewport.height);
    await pagina.render({ canvas: lienzo, viewport }).promise;
    return aJpeg(lienzo);
  } finally {
    await tarea.destroy();
  }
}

async function deImagen(archivo: Blob): Promise<Blob | null> {
  const mapa = await createImageBitmap(archivo);
  const escala = Math.min(1, ANCHO / mapa.width);
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(mapa.width * escala);
  lienzo.height = Math.round(mapa.height * escala);
  const ctx = lienzo.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fff"; // los PNG transparentes, sobre blanco
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(mapa, 0, 0, lienzo.width, lienzo.height);
  mapa.close();
  return aJpeg(lienzo);
}

/** La miniatura en JPEG, o null si no se pudo (PDF protegido, formato raro…). */
export async function hacerMiniatura(archivo: Blob, nombre: string): Promise<Blob | null> {
  try {
    if (extension(nombre) === "pdf") return await dePdf(await archivo.arrayBuffer());
    if (IMAGENES.has(extension(nombre))) return await deImagen(archivo);
  } catch {
    // Sin miniatura no pasa nada: la tarjeta muestra el ícono del tipo.
  }
  return null;
}

/** Hace la miniatura y la sube al depósito; devuelve su ruta o null. */
export async function subirMiniatura(
  supabase: SupabaseClient<Database>, herramientaId: string, archivo: Blob, nombre: string,
): Promise<string | null> {
  const jpeg = await hacerMiniatura(archivo, nombre);
  if (!jpeg) return null;
  const ruta = `${herramientaId}/portada-${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from("herramientas").upload(ruta, jpeg, { contentType: "image/jpeg" });
  return error ? null : ruta;
}
