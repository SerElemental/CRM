"use client";

import { useCallback, useState, type ReactNode } from "react";
import { CircleDot, ExternalLink, Link2, List, Loader, X } from "lucide-react";
import { Segmentado } from "@/components/ui/segmentado";
import type { HerramientaEstado } from "@/lib/database.types";
import { ESTADOS_HERRAMIENTA, TIPOS_SUGERIDOS, enlaceCorto, normalizarEnlace } from "@/lib/herramientas";
import { cn } from "@/lib/utils";
import { IndicadorGuardado, useAutoguardado } from "../../historias/autoguardado";
import { guardarPropiedades, type PropiedadesHerramienta } from "../actions";

type Valores = {
  titulo: string;
  autores: string[];
  tipo: string;
  ubicacion: string;
  estado: HerramientaEstado | null;
};

/** Una fila de propiedad, como en Notion: ícono y nombre a la izquierda, valor a la derecha. */
export function Fila({ icono: Icono, nombre, id, children }: {
  icono: typeof List; nombre: string; id?: string; children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-1 sm:grid-cols-[9.5rem_1fr] sm:items-start sm:gap-3">
      <span id={id} className="text-muted-foreground flex items-center gap-2 text-sm sm:min-h-10">
        <Icono className="size-4" strokeWidth={1.8} /> {nombre}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const campo = "border-transparent hover:border-input focus:border-input focus:ring-ring/50 h-10 w-full min-w-0 rounded-lg border bg-transparent px-2.5 text-base outline-none transition-colors focus:bg-card focus:ring-3 md:text-sm placeholder:text-muted-foreground/70";

/**
 * Título y propiedades de la herramienta. Todo se guarda solo, un momento
 * después de dejar de escribir.
 */
export function Propiedades({
  id, inicial, autoresConocidos, tiposConocidos, children,
}: {
  id: string;
  inicial: Valores;
  autoresConocidos: string[];
  tiposConocidos: string[];
  /** La fila de archivos, que va con las demás propiedades. */
  children?: ReactNode;
}) {
  const [v, setV] = useState<Valores>(inicial);
  const [nuevoAutor, setNuevoAutor] = useState("");
  const [editandoEnlace, setEditandoEnlace] = useState(!inicial.ubicacion);

  const guardar = useCallback((datos: PropiedadesHerramienta) => guardarPropiedades(id, datos), [id]);
  const { estado, error, programar, guardarYa } = useAutoguardado(guardar);

  const cambiar = (parcial: Partial<Valores>, inmediato = false) => {
    const nuevo = { ...v, ...parcial };
    setV(nuevo);
    if (!nuevo.titulo.trim()) return; // sin nombre no se guarda; se avisa abajo
    programar(nuevo);
    if (inmediato) void guardarYa();
  };

  const agregarAutor = (texto: string) => {
    const nombre = texto.trim().replace(/,$/, "").trim();
    setNuevoAutor("");
    if (!nombre || v.autores.some((a) => a.toLowerCase() === nombre.toLowerCase())) return;
    cambiar({ autores: [...v.autores, nombre] }, true);
  };

  const enlace = normalizarEnlace(v.ubicacion);
  const tipos = [...new Set([...TIPOS_SUGERIDOS, ...tiposConocidos])];

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <label htmlFor="h-titulo" className="sr-only">Nombre de la herramienta</label>
        <textarea
          id="h-titulo" value={v.titulo} rows={1} maxLength={300}
          onChange={(e) => cambiar({ titulo: e.target.value.replace(/\n/g, " ") })}
          onBlur={() => void guardarYa()}
          placeholder="Sin título"
          className="placeholder:text-muted-foreground/50 field-sizing-content w-full resize-none overflow-hidden bg-transparent text-[1.9rem] leading-tight font-bold tracking-[-0.02em] outline-none md:text-[2.5rem]"
        />
        <div className="min-h-5">
          {!v.titulo.trim()
            ? <p role="alert" className="text-destructive text-[0.8125rem]">La herramienta necesita un nombre.</p>
            : <IndicadorGuardado estado={estado} error={error} />}
        </div>
      </div>

      <div className="space-y-2.5">
        <Fila icono={List} nombre="Autor" id="h-autor">
          <div
            className="hover:border-input focus-within:border-input focus-within:bg-card focus-within:ring-ring/50 flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-transparent px-2 py-1.5 transition-colors focus-within:ring-3"
          >
            {v.autores.map((a) => (
              <span key={a} className="bg-info-soft text-info-foreground inline-flex h-7 items-center gap-1 rounded-md pr-1 pl-2.5 text-[0.84rem] font-medium">
                {a}
                <button
                  type="button" aria-label={`Quitar a ${a}`}
                  onClick={() => cambiar({ autores: v.autores.filter((x) => x !== a) }, true)}
                  className="hover:bg-foreground/10 grid size-5 place-items-center rounded"
                >
                  <X className="size-3.5" />
                </button>
              </span>
            ))}
            <input
              value={nuevoAutor} list="h-autores" aria-labelledby="h-autor" maxLength={120}
              placeholder={v.autores.length ? "" : "Agregar autor"}
              onChange={(e) => {
                const t = e.target.value;
                if (t.endsWith(",")) agregarAutor(t);
                else setNuevoAutor(t);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); agregarAutor(nuevoAutor); }
                if (e.key === "Backspace" && !nuevoAutor && v.autores.length) {
                  cambiar({ autores: v.autores.slice(0, -1) }, true);
                }
              }}
              onBlur={() => nuevoAutor.trim() && agregarAutor(nuevoAutor)}
              className="placeholder:text-muted-foreground/70 h-7 min-w-24 flex-1 bg-transparent px-0.5 text-base outline-none md:text-sm"
            />
            <datalist id="h-autores">
              {autoresConocidos.filter((a) => !v.autores.includes(a)).map((a) => <option key={a} value={a} />)}
            </datalist>
          </div>
        </Fila>

        <Fila icono={CircleDot} nombre="Tipo" id="h-tipo">
          <input
            value={v.tipo} list="h-tipos" aria-labelledby="h-tipo" maxLength={60} placeholder="Vacío"
            onChange={(e) => cambiar({ tipo: e.target.value })}
            onBlur={() => void guardarYa()}
            className={campo}
          />
          <datalist id="h-tipos">
            {tipos.map((t) => <option key={t} value={t} />)}
          </datalist>
        </Fila>

        <Fila icono={Link2} nombre="Ubicación" id="h-ubicacion">
          {editandoEnlace || !enlace ? (
            <input
              type="url" inputMode="url" value={v.ubicacion} aria-labelledby="h-ubicacion" maxLength={2000}
              placeholder="Pega el enlace (YouTube, artículo, Drive…)" autoFocus={editandoEnlace && Boolean(inicial.ubicacion)}
              onChange={(e) => cambiar({ ubicacion: e.target.value })}
              onBlur={() => {
                void guardarYa();
                if (normalizarEnlace(v.ubicacion)) setEditandoEnlace(false);
              }}
              className={cn(campo, enlace === false && "border-destructive/60")}
            />
          ) : (
            <div className="flex min-h-10 items-center gap-1">
              <a
                href={enlace} target="_blank" rel="noopener noreferrer"
                className="hover:bg-muted inline-flex min-w-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm"
                title={enlace}
              >
                <span className="truncate underline decoration-foreground/25 underline-offset-[3px]">{enlaceCorto(enlace)}</span>
                <ExternalLink className="text-muted-foreground size-3.5 shrink-0" />
              </a>
              <button type="button" onClick={() => setEditandoEnlace(true)} className="enlace px-1.5 text-[0.8125rem]">
                Cambiar
              </button>
            </div>
          )}
        </Fila>

        <Fila icono={Loader} nombre="Estado" id="h-estado">
          <Segmentado
            name="estado" aria-labelledby="h-estado" className="max-w-md"
            opciones={ESTADOS_HERRAMIENTA}
            value={v.estado ?? ""}
            onChange={(e) => cambiar({ estado: e as HerramientaEstado }, true)}
          />
        </Fila>

        {children}
      </div>
    </div>
  );
}
