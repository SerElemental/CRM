"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ESTADOS_HERRAMIENTA } from "@/lib/herramientas";

export type FiltrosHerramienta = { q: string; tipo: string; estado: string };

function aUrl(f: FiltrosHerramienta) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `/herramientas?${s}` : "/herramientas";
}

/** Buscador y filtros de la biblioteca. Se aplican al cambiar; el estado vive en la URL. */
export function FiltrosHerramientas({ activos, tipos }: { activos: FiltrosHerramienta; tipos: string[] }) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [texto, setTexto] = useState(activos.q);

  const ir = (f: FiltrosHerramienta) => iniciar(() => router.replace(aUrl(f), { scroll: false }));

  useEffect(() => {
    const q = texto.trim();
    if (q === activos.q) return;
    const t = setTimeout(() => ir({ ...activos, q }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto, activos]);

  const hay = Boolean(activos.q || activos.tipo || activos.estado);

  return (
    <section aria-label="Buscar y filtrar herramientas" className="flex flex-wrap items-center gap-2.5">
      <div className="relative min-w-0 flex-[1_1_17.5rem]">
        <Search className="text-muted-foreground pointer-events-none absolute top-3 left-3.5 size-4" />
        <Input
          type="search" value={texto} onChange={(e) => setTexto(e.target.value)}
          placeholder="Buscar por nombre, autor o tipo" aria-label="Buscar herramienta" className="pr-10 pl-10"
        />
        {pendiente && <Loader2 className="text-muted-foreground absolute top-3 right-10 size-4 animate-spin" />}
      </div>
      <select
        value={activos.tipo} aria-label="Tipo" className="control sm:w-48"
        onChange={(e) => ir({ ...activos, tipo: e.target.value })}
      >
        <option value="">Todos los tipos</option>
        {tipos.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      <select
        value={activos.estado} aria-label="Estado" className="control sm:w-48"
        onChange={(e) => ir({ ...activos, estado: e.target.value })}
      >
        <option value="">Cualquier estado</option>
        {ESTADOS_HERRAMIENTA.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
        <option value="sin_estado">Sin estado</option>
      </select>
      {hay && (
        <button
          type="button"
          onClick={() => { setTexto(""); ir({ q: "", tipo: "", estado: "" }); }}
          className="enlace px-1.5 text-[0.8125rem]"
        >
          Limpiar
        </button>
      )}
    </section>
  );
}
