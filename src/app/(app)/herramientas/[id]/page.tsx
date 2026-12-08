import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { idYoutube } from "@/lib/herramientas";
import { createClient } from "@/lib/supabase/server";
import { Archivos } from "./archivos";
import { Contenido } from "./contenido";
import { EliminarHerramienta } from "./eliminar";
import { Extractos } from "./extractos";
import { Propiedades } from "./propiedades";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { title: "Herramienta" };
  const supabase = await createClient();
  const { data } = await supabase.from("herramientas").select("titulo").eq("id", id).maybeSingle();
  return { title: data?.titulo ?? "Herramienta" };
}

export default async function HerramientaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [{ data: h }, { data: archivos }, { data: extractos }, { data: otras }] = await Promise.all([
    supabase.from("herramientas").select("*").eq("id", id).maybeSingle(),
    supabase.from("herramienta_archivos").select("id, nombre, tipo, tamano").eq("herramienta_id", id).order("created_at"),
    supabase.from("herramienta_extractos").select("id, titulo, posicion, tipo, contenido").eq("herramienta_id", id).order("created_at"),
    // Para sugerir autores y tipos que ya se usaron en otras herramientas.
    supabase.from("herramientas").select("autores, tipo").range(0, 999),
  ]);
  if (!h) notFound();

  const autoresConocidos = [...new Set((otras ?? []).flatMap((o) => o.autores))].sort((a, b) => a.localeCompare(b, "es"));
  const tiposConocidos = [...new Set((otras ?? []).map((o) => o.tipo).filter((t): t is string => Boolean(t)))];
  const video = idYoutube(h.ubicacion);

  return (
    <div className="mx-auto max-w-[54rem] space-y-8">
      <nav aria-label="Ruta" className="text-muted-foreground flex items-center gap-2 text-[0.8125rem]">
        <Link href="/herramientas" className="enlace">Herramientas</Link>
        <span aria-hidden>/</span>
        <span className="truncate">{h.titulo}</span>
      </nav>

      <Propiedades
        id={h.id}
        inicial={{ titulo: h.titulo, autores: h.autores, tipo: h.tipo ?? "", ubicacion: h.ubicacion ?? "", estado: h.estado }}
        autoresConocidos={autoresConocidos}
        tiposConocidos={tiposConocidos}
      >
        <Archivos herramientaId={h.id} archivos={archivos ?? []} />
      </Propiedades>

      <hr className="border-border" />

      {video && (
        <div className="bg-muted aspect-video overflow-hidden rounded-xl">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${video}`}
            title={`Vídeo: ${h.titulo}`}
            className="size-full"
            loading="lazy"
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
      )}

      <Contenido id={h.id} inicial={h.contenido} />

      <Extractos herramientaId={h.id} extractos={extractos ?? []} />

      <div className="flex justify-end">
        <EliminarHerramienta id={h.id} titulo={h.titulo} archivos={(archivos ?? []).length} />
      </div>
    </div>
  );
}
