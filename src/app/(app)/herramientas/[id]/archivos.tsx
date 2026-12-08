"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, FileText, Loader2, Paperclip, Plus, X } from "lucide-react";
import type { HerramientaArchivo } from "@/lib/database.types";
import { ACEPTA_ARCHIVOS, MAX_ARCHIVO, claseArchivo, extension, tamanoLegible } from "@/lib/herramientas";
import { createClient } from "@/lib/supabase/client";
import { admiteMiniatura, subirMiniatura } from "@/lib/herramientas/miniatura";
import { eliminarArchivo, registrarArchivo } from "../actions";
import { Fila } from "./propiedades";

type Archivo = Pick<HerramientaArchivo, "id" | "nombre" | "tipo" | "tamano">;

/**
 * «Files & media» de Notion: los archivos de la herramienta. Se suben directo
 * desde el navegador al depósito privado y se abren con un enlace que caduca.
 */
export function Archivos({ herramientaId, archivos, sinPortada }: {
  herramientaId: string; archivos: Archivo[];
  /** Si la herramienta aún no tiene portada (y no es un video): la saca del primer PDF o imagen. */
  sinPortada: boolean;
}) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [borrando, setBorrando] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  async function subir(lista: FileList | null) {
    if (!lista?.length) return;
    setError(null);
    const supabase = createClient();
    const archivosElegidos = Array.from(lista);
    const fallas: string[] = [];
    let buscaPortada = sinPortada;
    for (const [i, archivo] of archivosElegidos.entries()) {
      setSubiendo(archivosElegidos.length > 1 ? `Subiendo ${i + 1} de ${archivosElegidos.length}…` : "Subiendo…");
      if (!claseArchivo(archivo.name)) { fallas.push(`«${archivo.name}»: ese tipo de archivo no se admite.`); continue; }
      if (archivo.size > MAX_ARCHIVO) { fallas.push(`«${archivo.name}» pesa más de 50 MB.`); continue; }
      const ruta = `${herramientaId}/${crypto.randomUUID()}.${extension(archivo.name)}`;
      const { error: e1 } = await supabase.storage.from("herramientas").upload(ruta, archivo, {
        contentType: archivo.type || undefined,
      });
      if (e1) { fallas.push(`«${archivo.name}» no se pudo subir.`); continue; }
      // La primera vista previa que se pueda sacar queda como portada.
      let portada: string | null = null;
      if (buscaPortada && admiteMiniatura(archivo.name)) {
        setSubiendo("Preparando la vista previa…");
        portada = await subirMiniatura(supabase, herramientaId, archivo, archivo.name);
        if (portada) buscaPortada = false;
      }
      const r = await registrarArchivo(herramientaId, {
        nombre: archivo.name, ruta, tipo: archivo.type || null, tamano: archivo.size, portada,
      });
      if (r?.error) fallas.push(`«${archivo.name}»: ${r.error}`);
    }
    setSubiendo(null);
    if (entrada.current) entrada.current.value = "";
    if (fallas.length) setError(fallas.join(" "));
    iniciar(() => router.refresh());
  }

  async function borrar(a: Archivo) {
    if (!window.confirm(`¿Eliminar «${a.nombre}»? No se puede deshacer.`)) return;
    setBorrando(a.id);
    const r = await eliminarArchivo(herramientaId, a.id);
    setBorrando(null);
    if (r?.error) setError(r.error);
  }

  return (
    <Fila icono={Paperclip} nombre="Archivos">
      <div
        className="space-y-1.5"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); void subir(e.dataTransfer.files); }}
      >
        {archivos.length > 0 && (
          <ul className="flex flex-wrap gap-1.5 pt-1.5">
            {archivos.map((a) => (
              <li key={a.id} className="bg-secondary group/archivo inline-flex h-8 max-w-full items-center rounded-md text-[0.84rem]">
                <a
                  href={`/herramientas/${herramientaId}/archivos/${a.id}`} target="_blank" rel="noopener"
                  className="hover:bg-foreground/5 inline-flex h-full min-w-0 items-center gap-1.5 rounded-l-md pr-1.5 pl-2.5"
                  title={`${a.nombre}${a.tamano ? ` · ${tamanoLegible(a.tamano)}` : ""}`}
                >
                  <FileText className="text-muted-foreground size-3.5 shrink-0" />
                  <span className="max-w-[16rem] truncate font-medium">{a.nombre}</span>
                </a>
                <a
                  href={`/herramientas/${herramientaId}/archivos/${a.id}?descargar=1`}
                  aria-label={`Descargar ${a.nombre}`} title="Descargar"
                  className="text-muted-foreground hover:bg-foreground/5 hover:text-foreground grid h-full w-7 place-items-center"
                >
                  <Download className="size-3.5" />
                </a>
                <button
                  type="button" onClick={() => void borrar(a)} disabled={borrando === a.id}
                  aria-label={`Eliminar ${a.nombre}`} title="Eliminar"
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive grid h-full w-7 place-items-center rounded-r-md"
                >
                  {borrando === a.id ? <Loader2 className="size-3.5 animate-spin" /> : <X className="size-3.5" />}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex min-h-10 items-center">
          <button
            type="button" onClick={() => entrada.current?.click()} disabled={Boolean(subiendo)}
            className="text-muted-foreground hover:bg-muted hover:text-foreground inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm transition-colors disabled:opacity-70"
          >
            {subiendo ? <><Loader2 className="size-4 animate-spin" /> {subiendo}</> : <><Plus className="size-4" /> {archivos.length ? "Agregar otro" : "Agregar archivo"}</>}
          </button>
          {!subiendo && <span className="text-muted-foreground/80 hidden text-xs sm:inline">PDF, Word, PowerPoint, imagen o audio · hasta 50 MB</span>}
          <input
            ref={entrada} type="file" multiple accept={ACEPTA_ARCHIVOS} className="sr-only" tabIndex={-1} aria-hidden
            onChange={(e) => void subir(e.target.files)}
          />
        </div>
        {error && <p role="alert" className="text-destructive text-[0.8125rem]">{error}</p>}
      </div>
    </Fila>
  );
}
