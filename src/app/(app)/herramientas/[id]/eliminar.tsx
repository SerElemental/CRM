"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { eliminarHerramienta } from "../actions";

export function EliminarHerramienta({ id, titulo, archivos }: { id: string; titulo: string; archivos: number }) {
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  return (
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogTrigger render={<Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" />}>
        <Trash2 /> Eliminar herramienta
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Eliminar «{titulo}»?</DialogTitle>
          <DialogDescription>
            Se borran sus notas, sus extractos
            {archivos > 0 ? ` y ${archivos === 1 ? "el archivo adjunto" : `los ${archivos} archivos adjuntos`}` : ""}. No se puede deshacer.
          </DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setAbierto(false)}>Cancelar</Button>
          <Button
            type="button" variant="destructive" disabled={pendiente}
            onClick={() => iniciar(async () => {
              const r = await eliminarHerramienta(id);
              if (r?.error) setError(r.error);
            })}
          >
            {pendiente ? "Eliminando…" : "Eliminar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
