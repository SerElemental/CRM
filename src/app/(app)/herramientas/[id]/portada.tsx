"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, ImageIcon, Link2, Loader2, Trash2, Upload } from "lucide-react";
import type { PortadaOrigen } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/client";
import { subirMiniatura } from "@/lib/herramientas/miniatura";
import { establecerPortada, portadaDesdeEnlace, quitarPortada } from "../actions";
import { Fila } from "./propiedades";

type ArchivoConVista = { id: string; nombre: string; ruta: string };

const boton = "text-muted-foreground hover:bg-muted hover:text-foreground inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] transition-colors disabled:opacity-60";

const ORIGEN: Record<PortadaOrigen, string> = {
  enlace: "Imagen de vista previa del enlace",
  archivo: "Primera página del archivo",
  subida: "Imagen subida",
};

/**
 * La imagen que identifica la herramienta en la biblioteca: la vista previa
 * del artículo, la primera página de un PDF o una imagen que se suba.
 */
export function Portada({ id, url, origen, hayEnlace, archivos }: {
  id: string;
  url: string | null;
  origen: PortadaOrigen | null;
  /** Si hay un enlace (que no sea de YouTube) del que sacar la vista previa. */
  hayEnlace: boolean;
  /** Los PDF e imágenes de la herramienta. */
  archivos: ArchivoConVista[];
}) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  async function hacer(mensaje: string, tarea: () => Promise<{ error?: string } | undefined>) {
    setError(null);
    setOcupado(mensaje);
    try {
      const r = await tarea();
      if (r?.error) setError(r.error);
      else iniciar(() => router.refresh());
    } catch {
      setError("No se pudo cambiar la portada. Intenta de nuevo.");
    } finally {
      setOcupado(null);
    }
  }

  const desdeArchivo = (a: ArchivoConVista) => hacer("Preparando la vista previa…", async () => {
    const supabase = createClient();
    const { data, error: e } = await supabase.storage.from("herramientas").download(a.ruta);
    if (e || !data) return { error: "No se pudo leer el archivo." };
    const ruta = await subirMiniatura(supabase, id, data, a.nombre);
    if (!ruta) return { error: `No se pudo sacar una vista previa de «${a.nombre}».` };
    return establecerPortada(id, ruta, "archivo", a.id);
  });

  const subirImagen = (archivo: File | undefined) => {
    if (entrada.current) entrada.current.value = "";
    if (!archivo) return;
    void hacer("Subiendo…", async () => {
      const supabase = createClient();
      const ruta = await subirMiniatura(supabase, id, archivo, archivo.name);
      if (!ruta) return { error: "Esa imagen no se pudo leer. Prueba con un JPG o PNG." };
      return establecerPortada(id, ruta, "subida", null);
    });
  };

  return (
    <Fila icono={ImageIcon} nombre="Portada">
      <div className="flex flex-col gap-2 pt-1.5 sm:flex-row sm:items-start">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- enlace firmado que caduca
          <img
            src={url} alt={origen ? ORIGEN[origen] : "Portada"} title={origen ? ORIGEN[origen] : undefined}
            className={`bg-muted border-border aspect-[4/3] w-40 shrink-0 rounded-lg border object-cover ${origen === "archivo" ? "object-top" : ""}`}
          />
        ) : (
          <div className="bg-muted/60 text-muted-foreground/70 border-border grid aspect-[4/3] w-40 shrink-0 place-items-center rounded-lg border border-dashed">
            <ImageIcon className="size-6" strokeWidth={1.5} />
          </div>
        )}
        <div className="min-w-0 space-y-1">
          {ocupado ? (
            <p className="text-muted-foreground inline-flex h-8 items-center gap-1.5 px-2.5 text-[0.8125rem]">
              <Loader2 className="size-4 animate-spin" /> {ocupado}
            </p>
          ) : (
            <div className="flex flex-wrap gap-0.5">
              {hayEnlace && (
                <button type="button" className={boton} onClick={() => void hacer("Buscando la imagen del enlace…", () => portadaDesdeEnlace(id))}>
                  <Link2 className="size-3.5" /> Desde el enlace
                </button>
              )}
              {archivos.map((a) => (
                <button key={a.id} type="button" className={boton} title={`Usar la primera página de «${a.nombre}»`} onClick={() => void desdeArchivo(a)}>
                  <FileText className="size-3.5 shrink-0" /> <span className="max-w-[12rem] truncate">Desde «{a.nombre}»</span>
                </button>
              ))}
              <button type="button" className={boton} onClick={() => entrada.current?.click()}>
                <Upload className="size-3.5" /> Subir imagen
              </button>
              {url && (
                <button
                  type="button" className={`${boton} hover:bg-destructive/10 hover:text-destructive`}
                  onClick={() => void hacer("Quitando…", () => quitarPortada(id))}
                >
                  <Trash2 className="size-3.5" /> Quitar
                </button>
              )}
            </div>
          )}
          {!url && !ocupado && (
            <p className="text-muted-foreground/80 px-2.5 text-xs">
              Se pone sola al escribir el enlace de un artículo o al subir un PDF o una imagen.
            </p>
          )}
          {error && <p role="alert" className="text-destructive px-2.5 text-[0.8125rem]">{error}</p>}
          <input
            ref={entrada} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" tabIndex={-1} aria-hidden
            onChange={(e) => subirImagen(e.target.files?.[0])}
          />
        </div>
      </div>
    </Fila>
  );
}
