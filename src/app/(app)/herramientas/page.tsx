import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Link2, Quote, Wrench } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { Estado } from "@/components/ui/estado";
import type { HerramientaEstado } from "@/lib/database.types";
import {
  ESTADO_HERRAMIENTA_LABEL, ESTADO_HERRAMIENTA_TONO, iconoTipo, idYoutube,
} from "@/lib/herramientas";
import { normalizarBusqueda } from "@/lib/pacientes-filtros";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { FiltrosHerramientas, type FiltrosHerramienta } from "./filtros-herramientas";
import { NuevaHerramienta } from "./nueva-herramienta";

export const metadata: Metadata = { title: "Herramientas" };

const ESTADOS = ["sin_empezar", "en_curso", "finalizado", "sin_estado"];
const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function HerramientasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const filtros: FiltrosHerramienta = {
    q: uno(sp.q).trim().slice(0, 100),
    tema: uno(sp.tema).trim().slice(0, 120),
    tipo: uno(sp.tipo).trim().slice(0, 60),
    estado: ESTADOS.includes(uno(sp.estado)) ? uno(sp.estado) : "",
  };

  const supabase = await createClient();
  let consulta = supabase
    .from("herramientas_listado")
    .select("id, titulo, autores, temas, tipo, ubicacion, estado, archivos_total, extractos_total, portada_ruta, portada_origen", { count: "exact" });
  if (filtros.q) {
    // Cada palabra por separado: «vídeo borja» encuentra «Cerebro Mental · Borja Vilaseca · Vídeo».
    const palabras = normalizarBusqueda(filtros.q).replace(/[\\%_,()]/g, " ").split(/\s+/).filter(Boolean).slice(0, 8);
    for (const p of palabras) consulta = consulta.ilike("busqueda", `%${p}%`);
  }
  if (filtros.tema) consulta = consulta.contains("temas", [filtros.tema]);
  if (filtros.tipo) consulta = consulta.eq("tipo", filtros.tipo);
  if (filtros.estado === "sin_estado") consulta = consulta.is("estado", null);
  else if (filtros.estado) consulta = consulta.eq("estado", filtros.estado as HerramientaEstado);

  const [resultado, total, todas, temasConteo] = await Promise.all([
    consulta.order("titulo").range(0, 999),
    supabase.from("herramientas").select("id", { count: "exact", head: true }),
    // Para el autocompletar del buscador (y la lista de tipos): todas, sin filtros.
    supabase.from("herramientas").select("id, titulo, tipo, temas, autores").order("titulo").range(0, 999),
    supabase.from("herramientas_temas").select("tema, total").order("tema").range(0, 999),
  ]);

  const herramientas = resultado.data ?? [];
  // Portadas (vista previa del artículo o primera página del PDF): enlaces firmados de una hora, en una sola llamada.
  const rutasPortada = herramientas.filter((h) => h.portada_ruta && !idYoutube(h.ubicacion)).map((h) => h.portada_ruta as string);
  const portadas = new Map<string, string>();
  if (rutasPortada.length) {
    const { data } = await supabase.storage.from("herramientas").createSignedUrls(rutasPortada, 60 * 60);
    for (const f of data ?? []) if (f.path && f.signedUrl) portadas.set(f.path, f.signedUrl);
  }
  const indice = todas.data ?? [];
  const tipos = [...new Set(indice.map((t) => t.tipo).filter((t): t is string => Boolean(t)))].sort((a, b) => a.localeCompare(b, "es"));
  const temas = (temasConteo.data ?? []).sort((a, b) => a.tema.localeCompare(b.tema, "es"));
  const filtrado = Boolean(filtros.q || filtros.tema || filtros.tipo || filtros.estado);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="titulo">Herramientas</h1>
          <p className="text-muted-foreground text-sm" aria-live="polite">
            {filtrado
              ? `${resultado.count ?? 0} de ${total.count ?? 0} herramientas${filtros.tema ? ` · tema ${filtros.tema}` : ""}`
              : "Vídeos, artículos, libros y ejercicios para trabajar con los pacientes."}
          </p>
        </div>
        <NuevaHerramienta tipos={tipos} temas={temas.map((t) => t.tema)} />
      </div>

      {(total.count ?? 0) > 0 && <FiltrosHerramientas activos={filtros} tipos={tipos} temas={temas} indice={indice} />}

      {resultado.error ? (
        <p role="alert" className="bg-destructive/10 text-destructive rounded-lg px-3 py-2.5 text-sm">
          No se pudieron cargar las herramientas. Recarga la página.
        </p>
      ) : herramientas.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={Wrench}
            title={filtrado ? "No hay herramientas con estos filtros" : "Aún no hay herramientas"}
            description={filtrado ? "Quita algún filtro o limpia la búsqueda." : "Crea la primera con el botón «Nueva herramienta»."}
          />
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {herramientas.map((h) => {
            const Icono = iconoTipo(h.tipo);
            const video = idYoutube(h.ubicacion);
            const portada = h.portada_ruta ? portadas.get(h.portada_ruta) : undefined;
            return (
              <li key={h.id}>
                <Link
                  href={`/herramientas/${h.id}`}
                  className="panel group hover:border-foreground/25 focus-visible:ring-ring/50 flex h-full flex-col overflow-hidden transition-colors outline-none focus-visible:ring-3"
                >
                  <div className="bg-accent relative aspect-[16/7] overflow-hidden">
                    {video ? (
                      // Miniatura pública del vídeo: no lleva ningún dato del consultorio.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`https://i.ytimg.com/vi/${video}/mqdefault.jpg`} alt="" loading="lazy"
                        className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : portada ? (
                      // eslint-disable-next-line @next/next/no-img-element -- enlace firmado que caduca
                      <img
                        src={portada} alt="" loading="lazy"
                        className={cn(
                          "size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]",
                          h.portada_origen === "archivo" && "object-top",
                        )}
                      />
                    ) : (
                      <div className="text-link/70 grid size-full place-items-center">
                        <Icono className="size-10" strokeWidth={1.4} />
                      </div>
                    )}
                    {h.tipo && (
                      <span className="bg-card/95 absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium">
                        <Icono className="size-3.5" /> {h.tipo}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col gap-2 px-4 pt-3.5 pb-4">
                    <p className="leading-snug font-semibold group-hover:underline group-hover:underline-offset-2">{h.titulo}</p>
                    {h.autores.length > 0 && (
                      <p className="text-muted-foreground truncate text-[0.84rem]">{h.autores.join(", ")}</p>
                    )}
                    {h.temas.length > 0 && (
                      <ul aria-label="Temas" className="flex flex-wrap gap-1">
                        {h.temas.slice(0, 4).map((t) => (
                          <li
                            key={t}
                            className={cn(
                              "rounded-md px-2 py-0.5 text-xs font-medium",
                              t === filtros.tema ? "bg-primary text-primary-foreground" : "bg-brand/60",
                            )}
                          >
                            {t}
                          </li>
                        ))}
                        {h.temas.length > 4 && <li className="text-muted-foreground px-1 py-0.5 text-xs">+{h.temas.length - 4}</li>}
                      </ul>
                    )}
                    <div className="text-secondary-foreground mt-auto flex flex-wrap items-center gap-x-3.5 gap-y-1 pt-1 text-[0.8125rem]">
                      {h.estado && (
                        <Estado tono={ESTADO_HERRAMIENTA_TONO[h.estado]}>{ESTADO_HERRAMIENTA_LABEL[h.estado]}</Estado>
                      )}
                      {h.ubicacion && !video && <span className="inline-flex items-center gap-1"><Link2 className="size-3.5" /> Enlace</span>}
                      {h.archivos_total > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <FileText className="size-3.5" /> {h.archivos_total} {h.archivos_total === 1 ? "archivo" : "archivos"}
                        </span>
                      )}
                      {h.extractos_total > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Quote className="size-3.5" /> {h.extractos_total} {h.extractos_total === 1 ? "extracto" : "extractos"}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
