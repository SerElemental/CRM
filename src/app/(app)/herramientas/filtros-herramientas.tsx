"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search, Tag } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ESTADOS_HERRAMIENTA, iconoTipo, sinTildes } from "@/lib/herramientas";
import { cn } from "@/lib/utils";

export type FiltrosHerramienta = { q: string; tema: string; tipo: string; estado: string };
export type TemaConteo = { tema: string; total: number };
/** Lo mínimo de cada herramienta para sugerirla mientras se escribe. */
export type HerramientaIndice = { id: string; titulo: string; tipo: string | null; temas: string[]; autores: string[] };

const VACIOS: FiltrosHerramienta = { q: "", tema: "", tipo: "", estado: "" };

function aUrl(f: FiltrosHerramienta) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `/herramientas?${s}` : "/herramientas";
}

type Opcion =
  | { clase: "tema"; tema: string; total: number }
  | { clase: "herramienta"; h: HerramientaIndice; porTema?: string }
  | { clase: "buscar"; texto: string };

/** Lo que se sugiere para lo escrito: primero los temas, luego las herramientas (por nombre, tema o autor). */
function sugerir(texto: string, temas: TemaConteo[], indice: HerramientaIndice[]): Opcion[] {
  const q = sinTildes(texto.trim());
  if (!q) return [];
  const palabras = q.split(/\s+/);
  const temasHallados = temas.filter((t) => sinTildes(t.tema).includes(q)).slice(0, 4);

  const puntuadas = indice
    .map((h) => {
      const titulo = sinTildes(h.titulo);
      const tema = h.temas.find((t) => sinTildes(t).includes(q));
      const todo = [titulo, ...h.temas.map(sinTildes), ...h.autores.map(sinTildes), sinTildes(h.tipo ?? "")].join(" ");
      if (!palabras.every((p) => todo.includes(p))) return null;
      // El nombre que empieza por lo escrito va primero; luego el que lo contiene; luego por tema o autor.
      const puntos = titulo.startsWith(q) ? 0 : titulo.includes(q) ? 1 : tema ? 2 : 3;
      return { h, puntos, porTema: puntos >= 2 ? tema : undefined };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.puntos - b.puntos || a.h.titulo.localeCompare(b.h.titulo, "es"))
    .slice(0, 6);

  return [
    ...temasHallados.map((t) => ({ clase: "tema" as const, ...t })),
    ...puntuadas.map((p) => ({ clase: "herramienta" as const, h: p.h, porTema: p.porTema })),
    { clase: "buscar", texto: texto.trim() },
  ];
}

/** Resalta lo escrito dentro del nombre (sin importar tildes). */
function Resaltado({ texto, buscado }: { texto: string; buscado: string }) {
  const i = sinTildes(texto).indexOf(sinTildes(buscado.trim()));
  if (!buscado.trim() || i < 0) return <>{texto}</>;
  const n = buscado.trim().length;
  return <>{texto.slice(0, i)}<mark className="bg-brand/60 text-foreground rounded-[3px]">{texto.slice(i, i + n)}</mark>{texto.slice(i + n)}</>;
}

/**
 * Buscador con autocompletar y filtros de la biblioteca. Mientras se escribe
 * sugiere temas y herramientas: un tema filtra la biblioteca, una herramienta
 * se abre. Los filtros viven en la URL.
 */
export function FiltrosHerramientas({
  activos, tipos, temas, indice,
}: {
  activos: FiltrosHerramienta;
  tipos: string[];
  temas: TemaConteo[];
  indice: HerramientaIndice[];
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [texto, setTexto] = useState(activos.q);
  const [abierta, setAbierta] = useState(false);
  const [activa, setActiva] = useState(-1);
  const entrada = useRef<HTMLInputElement>(null);
  const listaId = useId();

  // La última búsqueda pedida: al elegir un tema se borra el texto, y eso no debe
  // volver a buscar (con los filtros viejos) y quitar el tema recién elegido.
  const pedida = useRef(activos.q);
  const ir = (f: FiltrosHerramienta) => {
    pedida.current = f.q;
    iniciar(() => router.replace(aUrl(f), { scroll: false }));
  };

  // La biblioteca se filtra sola un momento después de dejar de escribir.
  useEffect(() => {
    const q = texto.trim();
    if (q === activos.q || q === pedida.current) return;
    const t = setTimeout(() => ir({ ...activos, q }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto, activos]);

  const opciones = sugerir(texto, temas, indice);
  const mostrar = abierta && opciones.length > 0;

  const elegir = (o: Opcion) => {
    setAbierta(false);
    setActiva(-1);
    if (o.clase === "tema") {
      setTexto("");
      ir({ ...activos, q: "", tema: o.tema });
      entrada.current?.blur();
    } else if (o.clase === "herramienta") {
      router.push(`/herramientas/${o.h.id}`);
    } else {
      ir({ ...activos, q: o.texto });
    }
  };

  const hay = Boolean(activos.q || activos.tema || activos.tipo || activos.estado);
  const temaFueraDeLista = activos.tema && !temas.some((t) => t.tema === activos.tema);

  return (
    <section aria-label="Buscar y filtrar herramientas" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-0 flex-[1_1_17.5rem]">
          <Search className="text-muted-foreground pointer-events-none absolute top-3 left-3.5 size-4" />
          <Input
            ref={entrada}
            type="search" value={texto}
            role="combobox" aria-expanded={mostrar} aria-controls={listaId} aria-autocomplete="list"
            aria-activedescendant={mostrar && activa >= 0 ? `${listaId}-${activa}` : undefined}
            onChange={(e) => { setTexto(e.target.value); setAbierta(true); setActiva(-1); }}
            onFocus={() => setAbierta(true)}
            onBlur={() => setAbierta(false)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setAbierta(true); setActiva((a) => Math.min(a + 1, opciones.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActiva((a) => Math.max(a - 1, -1)); }
              else if (e.key === "Enter") {
                e.preventDefault();
                if (mostrar && activa >= 0) elegir(opciones[activa]);
                else { setAbierta(false); ir({ ...activos, q: texto.trim() }); }
              } else if (e.key === "Escape" && mostrar) { e.stopPropagation(); setAbierta(false); }
            }}
            placeholder="Buscar por nombre o tema" aria-label="Buscar herramienta o tema" className="pr-10 pl-10"
            autoComplete="off"
          />
          {pendiente && <Loader2 className="text-muted-foreground absolute top-3 right-10 size-4 animate-spin" />}

          {mostrar && (
            <ul
              id={listaId} role="listbox" aria-label="Sugerencias"
              className="bg-popover border-border absolute inset-x-0 top-full z-40 mt-1.5 max-h-[26rem] overflow-y-auto rounded-xl border p-1.5 shadow-lg"
            >
              {opciones.map((o, i) => {
                const primeraDeSuClase = i === 0 || opciones[i - 1].clase !== o.clase;
                const titulo = o.clase === "tema" ? "Temas" : o.clase === "herramienta" ? "Herramientas" : null;
                const Icono = o.clase === "herramienta" ? iconoTipo(o.h.tipo) : o.clase === "tema" ? Tag : Search;
                return (
                  <li key={o.clase === "tema" ? `t-${o.tema}` : o.clase === "herramienta" ? o.h.id : "buscar"} role="presentation">
                    {primeraDeSuClase && titulo && <p className="rotulo px-2.5 pt-2 pb-1">{titulo}</p>}
                    {o.clase === "buscar" && opciones.length > 1 && <div className="border-border my-1 border-t" />}
                    <div
                      id={`${listaId}-${i}`} role="option" aria-selected={i === activa}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => elegir(o)}
                      onMouseEnter={() => setActiva(i)}
                      className={cn("flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm", i === activa && "bg-muted")}
                    >
                      <Icono className="text-muted-foreground size-4 shrink-0" />
                      {o.clase === "tema" && (
                        <>
                          <span className="flex-1 font-medium"><Resaltado texto={o.tema} buscado={texto} /></span>
                          <span className="text-muted-foreground text-[0.8125rem]">
                            {o.total} {o.total === 1 ? "herramienta" : "herramientas"}
                          </span>
                        </>
                      )}
                      {o.clase === "herramienta" && (
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium"><Resaltado texto={o.h.titulo} buscado={texto} /></span>
                          <span className="text-muted-foreground block truncate text-[0.8125rem]">
                            {[o.h.tipo, o.porTema ? `Tema: ${o.porTema}` : o.h.temas.slice(0, 3).join(", ")].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                      )}
                      {o.clase === "buscar" && <span>Buscar «{o.texto}» en todas</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <select
          value={activos.tipo} aria-label="Tipo" className="control sm:w-44"
          onChange={(e) => ir({ ...activos, tipo: e.target.value })}
        >
          <option value="">Todos los tipos</option>
          {tipos.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select
          value={activos.estado} aria-label="Estado" className="control sm:w-44"
          onChange={(e) => ir({ ...activos, estado: e.target.value })}
        >
          <option value="">Cualquier estado</option>
          {ESTADOS_HERRAMIENTA.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
          <option value="sin_estado">Sin estado</option>
        </select>
        {hay && (
          <button
            type="button"
            onClick={() => { setTexto(""); ir(VACIOS); }}
            className="enlace px-1.5 text-[0.8125rem]"
          >
            Limpiar
          </button>
        )}
      </div>

      {(temas.length > 0 || temaFueraDeLista) && (
        <div role="group" aria-label="Filtrar por tema" className="flex flex-wrap items-center gap-1.5">
          <span className="rotulo mr-1">Temas</span>
          <button
            type="button" aria-pressed={!activos.tema}
            onClick={() => ir({ ...activos, tema: "" })}
            className={cn(
              "h-8 rounded-full border px-3 text-[0.8125rem] font-medium transition-colors",
              !activos.tema ? "bg-primary text-primary-foreground border-transparent" : "border-input bg-card hover:bg-muted",
            )}
          >
            Todos
          </button>
          {[...temas, ...(temaFueraDeLista ? [{ tema: activos.tema, total: 0 }] : [])].map((t) => {
            const activo = activos.tema === t.tema;
            return (
              <button
                key={t.tema} type="button" aria-pressed={activo}
                onClick={() => ir({ ...activos, tema: activo ? "" : t.tema })}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[0.8125rem] font-medium transition-colors",
                  activo ? "bg-primary text-primary-foreground border-transparent" : "border-input bg-card hover:bg-muted",
                )}
              >
                {t.tema}
                <span className={cn("text-xs", activo ? "opacity-75" : "text-muted-foreground")}>{t.total}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
