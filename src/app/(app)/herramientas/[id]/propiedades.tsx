"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CircleDot, ExternalLink, Link2, List, Loader, Tags } from "lucide-react";
import { Segmentado } from "@/components/ui/segmentado";
import type { HerramientaEstado } from "@/lib/database.types";
import {
  ESTADOS_HERRAMIENTA, TEMAS_SUGERIDOS, TIPOS_SUGERIDOS, enlaceCorto, normalizarEnlace, unirEtiquetas,
} from "@/lib/herramientas";
import { cn } from "@/lib/utils";
import { IndicadorGuardado, useAutoguardado } from "../../historias/autoguardado";
import { guardarPropiedades, type PropiedadesHerramienta } from "../actions";
import { CampoEtiquetas } from "../campo-etiquetas";

type Valores = {
  titulo: string;
  autores: string[];
  temas: string[];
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
  id, inicial, autoresConocidos, tiposConocidos, temasConocidos, children,
}: {
  id: string;
  inicial: Valores;
  autoresConocidos: string[];
  tiposConocidos: string[];
  temasConocidos: string[];
  /** La fila de archivos, que va con las demás propiedades. */
  children?: ReactNode;
}) {
  const [v, setV] = useState<Valores>(inicial);
  const [editandoEnlace, setEditandoEnlace] = useState(!inicial.ubicacion);

  const router = useRouter();
  const enlaceGuardado = useRef(inicial.ubicacion);
  const guardar = useCallback(async (datos: PropiedadesHerramienta) => {
    const r = await guardarPropiedades(id, datos);
    // Un enlace nuevo puede traer portada: se vuelve a pedir la página para mostrarla.
    if (!r?.error && datos.ubicacion !== enlaceGuardado.current) {
      enlaceGuardado.current = datos.ubicacion;
      router.refresh();
    }
    return r;
  }, [id, router]);
  const { estado, error, programar, guardarYa } = useAutoguardado(guardar);

  const cambiar = (parcial: Partial<Valores>, inmediato = false) => {
    const nuevo = { ...v, ...parcial };
    setV(nuevo);
    if (!nuevo.titulo.trim()) return; // sin nombre no se guarda; se avisa abajo
    programar(nuevo);
    if (inmediato) void guardarYa();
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
        <Fila icono={Tags} nombre="Temas" id="h-temas">
          <CampoEtiquetas
            valor={v.temas} onChange={(temas) => cambiar({ temas }, true)} color="marca"
            sugerencias={unirEtiquetas(TEMAS_SUGERIDOS, temasConocidos)}
            placeholder="Agregar tema (depresión, duelo…)" etiquetaId="h-temas"
          />
        </Fila>

        <Fila icono={List} nombre="Autor" id="h-autor">
          <CampoEtiquetas
            valor={v.autores} onChange={(autores) => cambiar({ autores }, true)} max={20}
            sugerencias={autoresConocidos} placeholder="Agregar autor" etiquetaId="h-autor"
          />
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
