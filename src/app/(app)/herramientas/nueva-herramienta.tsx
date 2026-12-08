"use client";

import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TEMAS_SUGERIDOS, TIPOS_SUGERIDOS, unirEtiquetas } from "@/lib/herramientas";
import { crearHerramienta } from "./actions";
import { CampoEtiquetas } from "./campo-etiquetas";

/** Diálogo corto: nombre, tipo y temas. El resto se llena ya dentro de la herramienta. */
export function NuevaHerramienta({ tipos, temas }: { tipos: string[]; temas: string[] }) {
  const [abierto, setAbierto] = useState(false);
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [state, action, pendiente] = useActionState(crearHerramienta, undefined);
  const opciones = [...new Set([...TIPOS_SUGERIDOS, ...tipos])];

  return (
    <Dialog open={abierto} onOpenChange={(o) => { setAbierto(o); if (!o) setElegidos([]); }}>
      <DialogTrigger render={<Button />}>
        <Plus strokeWidth={2.2} /> Nueva herramienta
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nueva herramienta</DialogTitle>
          <DialogDescription>
            Un vídeo, un artículo, un libro o un ejercicio. Después le agregas el enlace, los archivos y tus notas.
          </DialogDescription>
        </DialogHeader>
        <form action={action} className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="nh-titulo">Nombre</Label>
            <Input id="nh-titulo" name="titulo" required maxLength={300} placeholder="Cerebro mental" className="h-11" autoFocus />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nh-tipo">Tipo</Label>
            <Input id="nh-tipo" name="tipo" list="nh-tipos" maxLength={60} placeholder="Vídeo, artículo, libro…" className="h-11" />
            <datalist id="nh-tipos">
              {opciones.map((t) => <option key={t} value={t} />)}
            </datalist>
          </div>
          <div className="space-y-1.5">
            <Label id="nh-temas-rotulo">Temas</Label>
            <CampoEtiquetas
              name="temas" valor={elegidos} onChange={setElegidos} recuadro color="marca"
              sugerencias={unirEtiquetas(TEMAS_SUGERIDOS, temas)}
              placeholder="Depresión, ansiedad, duelo…" etiquetaId="nh-temas-rotulo"
            />
            <p className="text-muted-foreground text-[0.8125rem]">Elige de la lista o escribe uno nuevo y pulsa Enter.</p>
          </div>
          {state?.error && <p role="alert" className="text-destructive text-sm">{state.error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAbierto(false)}>Cancelar</Button>
            <Button type="submit" disabled={pendiente}>{pendiente ? "Creando…" : "Crear"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
