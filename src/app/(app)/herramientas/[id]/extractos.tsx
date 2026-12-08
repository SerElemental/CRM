"use client";

import { useState, useTransition } from "react";
import { ChevronRight, FileText, Plus, Trash2 } from "lucide-react";
import { EditorTextoNota } from "@/components/editor-texto-nota";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { HerramientaExtracto } from "@/lib/database.types";
import { textoPlano } from "@/lib/historias/texto-enriquecido";
import { eliminarExtracto, guardarExtracto } from "../actions";

type Extracto = Pick<HerramientaExtracto, "id" | "titulo" | "posicion" | "tipo" | "contenido">;
const VACIO: Extracto = { id: "", titulo: "", posicion: "", tipo: "", contenido: "" };

/** La tabla «Extractos» de Notion: fragmentos del material, cada uno con su texto. */
export function Extractos({ herramientaId, extractos }: { herramientaId: string; extractos: Extracto[] }) {
  const [abierto, setAbierto] = useState<Extracto | null>(null);
  const tiposExtracto = [...new Set(extractos.map((e) => e.tipo).filter((t): t is string => Boolean(t)))];

  return (
    <section aria-labelledby="h-extractos" className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <h2 id="h-extractos" className="text-lg font-semibold">Extractos</h2>
          <p className="text-muted-foreground text-[0.8125rem]">Fragmentos, preguntas o ejercicios sacados de este material.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setAbierto(VACIO)}>
          <Plus /> Nuevo extracto
        </Button>
      </div>

      {extractos.length === 0 ? (
        <p className="text-muted-foreground border-border border-t px-5 py-6 text-center text-sm">
          Todavía no hay extractos.
        </p>
      ) : (
        <table className="tabla">
          <thead>
            <tr>
              <th>Extracto</th>
              <th className="hidden sm:table-cell">Posición</th>
              <th className="hidden sm:table-cell">Tipo</th>
              <th className="w-10"><span className="sr-only">Abrir</span></th>
            </tr>
          </thead>
          <tbody>
            {extractos.map((e) => {
              const vista = textoPlano(e.contenido).trim().replace(/\s+/g, " ");
              return (
                <tr key={e.id} className="cursor-pointer" onClick={() => setAbierto(e)}>
                  <td>
                    <button
                      type="button" onClick={(ev) => { ev.stopPropagation(); setAbierto(e); }}
                      className="flex min-w-0 items-start gap-2 text-left outline-none focus-visible:underline"
                    >
                      <FileText className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                      <span className="min-w-0">
                        <span className="block font-medium">{e.titulo}</span>
                        {vista && <span className="text-muted-foreground line-clamp-1 text-[0.8125rem]">{vista}</span>}
                        {(e.posicion || e.tipo) && (
                          <span className="text-muted-foreground block text-[0.8125rem] sm:hidden">
                            {[e.posicion, e.tipo].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </span>
                    </button>
                  </td>
                  <td className="text-secondary-foreground hidden sm:table-cell">{e.posicion}</td>
                  <td className="hidden sm:table-cell">
                    {e.tipo && <span className="bg-secondary rounded-md px-2 py-0.5 text-[0.8125rem] font-medium">{e.tipo}</span>}
                  </td>
                  <td className="text-muted-foreground"><ChevronRight className="size-4" /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <Dialog open={abierto !== null} onOpenChange={(o) => !o && setAbierto(null)}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
          {abierto && (
            <FormularioExtracto
              key={abierto.id || "nuevo"} herramientaId={herramientaId} extracto={abierto}
              tipos={tiposExtracto} cerrar={() => setAbierto(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function FormularioExtracto({
  herramientaId, extracto, tipos, cerrar,
}: {
  herramientaId: string; extracto: Extracto; tipos: string[]; cerrar: () => void;
}) {
  const [titulo, setTitulo] = useState(extracto.titulo);
  const [posicion, setPosicion] = useState(extracto.posicion ?? "");
  const [tipo, setTipo] = useState(extracto.tipo ?? "");
  const [contenido, setContenido] = useState(extracto.contenido);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const nuevo = !extracto.id;

  const guardar = () => iniciar(async () => {
    const r = await guardarExtracto(herramientaId, extracto.id || null, { titulo, posicion, tipo, contenido });
    if (r?.error) setError(r.error);
    else cerrar();
  });

  const borrar = () => {
    if (!window.confirm(`¿Eliminar el extracto «${extracto.titulo}»? No se puede deshacer.`)) return;
    iniciar(async () => {
      const r = await eliminarExtracto(herramientaId, extracto.id);
      if (r?.error) setError(r.error);
      else cerrar();
    });
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); guardar(); }} className="space-y-5">
      <DialogHeader>
        <DialogTitle>{nuevo ? "Nuevo extracto" : "Extracto"}</DialogTitle>
        <DialogDescription>Por ejemplo, «Preguntas para reflexionar», con la página o el minuto donde está.</DialogDescription>
      </DialogHeader>
      <div className="space-y-1.5">
        <Label htmlFor="ex-titulo">Extracto</Label>
        <Input id="ex-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} required maxLength={300} className="h-11" autoFocus={nuevo} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ex-posicion">Posición</Label>
          <Input id="ex-posicion" value={posicion} onChange={(e) => setPosicion(e.target.value)} maxLength={100} placeholder="p. 23 · 12:40" className="h-11" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ex-tipo">Tipo</Label>
          <Input id="ex-tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} list="ex-tipos" maxLength={60} placeholder="Preguntas, cita, ejercicio…" className="h-11" />
          <datalist id="ex-tipos">
            {[...new Set(["Preguntas", "Cita", "Ejercicio", "Reflexión", ...tipos])].map((t) => <option key={t} value={t} />)}
          </datalist>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label id="ex-contenido">Texto</Label>
        <EditorTextoNota valor={extracto.contenido} onChange={setContenido} filas={7} etiquetaId="ex-contenido" />
      </div>
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      <DialogFooter className="sm:justify-between">
        {nuevo ? <span /> : (
          <Button type="button" variant="destructive" onClick={borrar} disabled={pendiente}>
            <Trash2 /> Eliminar
          </Button>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="outline" onClick={cerrar}>Cancelar</Button>
          <Button type="submit" disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar"}</Button>
        </div>
      </DialogFooter>
    </form>
  );
}
