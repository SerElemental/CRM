"use client";

import { useCallback } from "react";
import { EditorTextoNota } from "@/components/editor-texto-nota";
import { IndicadorGuardado, useAutoguardado } from "../../historias/autoguardado";
import { guardarContenido } from "../actions";

/** El cuerpo de la página: preguntas para el paciente, ideas, resumen. Se guarda solo. */
export function Contenido({ id, inicial }: { id: string; inicial: string }) {
  const guardar = useCallback((texto: string) => guardarContenido(id, texto), [id]);
  const { estado, error, programar, guardarYa } = useAutoguardado(guardar);

  return (
    <section aria-labelledby="h-contenido" className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="h-contenido" className="text-lg font-semibold">Notas</h2>
          <p className="text-muted-foreground text-[0.8125rem]">Preguntas para el paciente, ideas sobre el material, cómo usarlo.</p>
        </div>
        <IndicadorGuardado estado={estado} error={error} />
      </div>
      <EditorTextoNota valor={inicial} onChange={programar} onBlur={() => void guardarYa()} filas={8} etiquetaId="h-contenido" />
    </section>
  );
}
