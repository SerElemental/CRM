"use client";

import { useId, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { sinTildes } from "@/lib/herramientas";
import { cn } from "@/lib/utils";

const COLOR = {
  info: "bg-info-soft text-info-foreground",
  marca: "bg-brand/70 text-brand-foreground",
};

/**
 * Varias etiquetas (autores, temas) en un solo campo: se escribe y se elige de
 * la lista o se pulsa Enter. Si lo escrito ya existe con otras mayúsculas o
 * tildes («depresion»), se usa el que ya existe («Depresión»). Con `name`,
 * cada etiqueta viaja en el formulario como un campo con ese nombre.
 */
export function CampoEtiquetas({
  valor, onChange, sugerencias, placeholder, etiquetaId, name, color = "info", max = 30, recuadro = false,
}: {
  valor: string[];
  onChange: (etiquetas: string[]) => void;
  sugerencias: string[];
  placeholder: string;
  /** Id del rótulo del campo, para los lectores de pantalla. */
  etiquetaId: string;
  name?: string;
  color?: keyof typeof COLOR;
  max?: number;
  /** Borde siempre visible (en formularios); sin él, solo al pasar o enfocar (en la página, como Notion). */
  recuadro?: boolean;
}) {
  const [texto, setTexto] = useState("");
  const [abierta, setAbierta] = useState(false);
  // −1: ninguna opción marcada (Enter, sin escribir nada, envía el formulario).
  const [activa, setActiva] = useState(-1);
  const entrada = useRef<HTMLInputElement>(null);
  const listaId = useId();

  const elegidas = new Set(valor.map(sinTildes));
  const buscado = sinTildes(texto.trim());
  const opciones = sugerencias
    .filter((s) => !elegidas.has(sinTildes(s)) && (!buscado || sinTildes(s).includes(buscado)))
    .slice(0, 8);
  const existeIgual = opciones.some((s) => sinTildes(s) === buscado);
  // La última opción crea una etiqueta nueva con lo escrito.
  const todas = buscado && !existeIgual && !elegidas.has(buscado) ? [...opciones, null] : opciones;
  const mostrar = abierta && todas.length > 0;

  const agregar = (etiqueta: string) => {
    const limpia = etiqueta.trim().replace(/,+$/, "").trim().slice(0, 120);
    setTexto("");
    setActiva(-1);
    if (!limpia || valor.length >= max) return;
    const canonica = sugerencias.find((s) => sinTildes(s) === sinTildes(limpia)) ?? limpia;
    if (elegidas.has(sinTildes(canonica))) return;
    onChange([...valor, canonica]);
  };

  const elegir = (i: number) => {
    const o = todas[i];
    agregar(o ?? texto);
    entrada.current?.focus();
  };

  return (
    <div className="relative">
      <div
        onClick={() => entrada.current?.focus()}
        className={cn(
          "focus-within:border-input focus-within:bg-card focus-within:ring-ring/50 flex min-h-10 cursor-text flex-wrap items-center gap-1.5 rounded-lg border px-2 py-1.5 transition-colors focus-within:ring-3",
          recuadro ? "border-input bg-card min-h-11" : "hover:border-input border-transparent",
        )}
      >
        {valor.map((e) => (
          <span key={e} className={cn("inline-flex h-7 items-center gap-1 rounded-md pr-1 pl-2.5 text-[0.84rem] font-medium", COLOR[color])}>
            {e}
            {name && <input type="hidden" name={name} value={e} />}
            <button
              type="button" aria-label={`Quitar ${e}`}
              onClick={(ev) => { ev.stopPropagation(); onChange(valor.filter((x) => x !== e)); }}
              className="hover:bg-foreground/10 grid size-5 place-items-center rounded"
            >
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        <input
          ref={entrada}
          value={texto}
          role="combobox"
          aria-labelledby={etiquetaId}
          aria-expanded={mostrar}
          aria-controls={listaId}
          aria-autocomplete="list"
          aria-activedescendant={mostrar && activa >= 0 ? `${listaId}-${activa}` : undefined}
          maxLength={120}
          placeholder={valor.length ? "" : placeholder}
          onChange={(e) => {
            const t = e.target.value;
            if (t.endsWith(",")) agregar(t);
            else { setTexto(t); setActiva(t.trim() ? 0 : -1); setAbierta(true); }
          }}
          onFocus={() => setAbierta(true)}
          onBlur={() => { setAbierta(false); if (texto.trim()) agregar(texto); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setAbierta(true); setActiva((a) => Math.min(a + 1, todas.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActiva((a) => Math.max(a - 1, 0)); }
            else if (e.key === "Enter") {
              if (mostrar && activa >= 0) { e.preventDefault(); elegir(activa); }
              else if (texto.trim()) { e.preventDefault(); agregar(texto); }
            } else if (e.key === "Escape" && mostrar) { e.stopPropagation(); setAbierta(false); }
            else if (e.key === "Backspace" && !texto && valor.length) onChange(valor.slice(0, -1));
          }}
          className="placeholder:text-muted-foreground/70 h-7 min-w-28 flex-1 bg-transparent px-0.5 text-base outline-none md:text-sm"
        />
      </div>

      {mostrar && (
        <ul
          id={listaId} role="listbox"
          className="bg-popover border-border absolute inset-x-0 top-full z-40 mt-1 max-h-72 overflow-y-auto rounded-lg border p-1 shadow-lg"
        >
          {todas.map((o, i) => (
            <li
              key={o ?? "__nueva"} id={`${listaId}-${i}`} role="option" aria-selected={i === activa}
              // Sin esto, el clic le quita el foco al campo antes de elegir.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => elegir(i)}
              onMouseEnter={() => setActiva(i)}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm",
                i === activa && "bg-muted",
              )}
            >
              {o ?? <><Plus className="text-muted-foreground size-4" /> Crear «{texto.trim()}»</>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
