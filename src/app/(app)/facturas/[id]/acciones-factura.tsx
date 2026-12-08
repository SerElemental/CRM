"use client";

import { useActionState, useState } from "react";
import { Ban, CircleCheck, ReceiptText, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FacturaEstado, FacturaTipo } from "@/lib/database.types";
import {
  anularFactura, facturarCuentaCobro, marcarFacturaPagada, reabrirFactura, type FacturaState,
} from "../actions";

/**
 * Lo único que se le puede hacer a un documento emitido: pagarlo, reabrirlo o
 * anularlo; y a una cuenta de cobro pagada, generarle su factura. Mientras una
 * cuenta de cobro tenga factura vigente, no se toca (hay que anular la factura).
 */
export function AccionesFactura({
  id, numero, tipo, estado, pacienteId, hoy, conFactura, nombreFactura,
}: {
  id: string; numero: string; tipo: FacturaTipo; estado: FacturaEstado; pacienteId: string | null; hoy: string;
  /** La cuenta de cobro ya tiene una factura vigente. */
  conFactura: boolean;
  /** Cómo se llama la factura de esta empresa: «Recibo de pago», «Receipt». */
  nombreFactura: string;
}) {
  const [pagar, setPagar] = useState(false);
  const [facturar, setFacturar] = useState(false);
  const [anular, setAnular] = useState(false);
  const [facturacion, accionFacturar, facturando] = useActionState(
    (prev: FacturaState, fd: FormData) => facturarCuentaCobro(id, pacienteId, prev, fd),
    undefined,
  );
  const [anulacion, accionAnular, anulando] = useActionState(
    async (prev: FacturaState, fd: FormData) => {
      const r = await anularFactura(id, pacienteId, prev, fd);
      if (r?.ok) setAnular(false);
      return r;
    },
    undefined,
  );

  if (estado === "anulada" || conFactura) return null;
  const esCuenta = tipo === "cuenta_cobro";

  return (
    <>
      {estado === "emitida" && (
        <Dialog open={pagar} onOpenChange={setPagar}>
          <DialogTrigger render={<Button className="order-last" />}>
            <CircleCheck /> Marcar como pagada
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Marcar {numero} como pagada</DialogTitle>
              <DialogDescription>
                Las sesiones que cubre este documento y seguían sin pagar quedarán pagadas.
              </DialogDescription>
            </DialogHeader>
            <form
              action={async (fd) => {
                await marcarFacturaPagada(id, pacienteId, fd);
                setPagar(false);
              }}
              className="space-y-5"
            >
              <div className="space-y-1.5">
                <Label htmlFor="fecha-pago">Fecha del pago</Label>
                <Input id="fecha-pago" name="fecha" type="date" defaultValue={hoy} max={hoy} required />
              </div>
              <DialogFooter>
                <Button type="submit">Marcar como pagada</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {esCuenta && estado === "pagada" && (
        <Dialog open={facturar} onOpenChange={setFacturar}>
          <DialogTrigger render={<Button className="order-last" />}>
            <ReceiptText /> Generar {nombreFactura.toLowerCase()}
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Generar {nombreFactura.toLowerCase()} de {numero}</DialogTitle>
              <DialogDescription>
                Con el mismo cliente, renglones y valor, ya pagado en la fecha de pago de esta cuenta de cobro. Toma el
                siguiente número de {nombreFactura.toLowerCase()} y no se puede editar: solo anular.
              </DialogDescription>
            </DialogHeader>
            <form action={accionFacturar} className="space-y-5">
              <div className="space-y-1.5">
                <Label htmlFor="fecha-factura">Fecha de emisión</Label>
                <Input id="fecha-factura" name="fecha" type="date" defaultValue={hoy} max={hoy} required />
              </div>
              {facturacion?.error && <p role="alert" className="text-destructive text-sm">{facturacion.error}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setFacturar(false)}>Volver</Button>
                <Button type="submit" disabled={facturando}>{facturando ? "Generando…" : "Sí, generar"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {esCuenta && estado === "pagada" && (
        <form action={reabrirFactura.bind(null, id, pacienteId)}>
          <Button type="submit" variant="outline">
            <RotateCcw /> Quitar el pago
          </Button>
        </form>
      )}

      <Dialog open={anular} onOpenChange={setAnular}>
        <DialogTrigger render={<Button variant="ghost" className="text-destructive order-first" />}>
          <Ban /> Anular
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Anular {numero}</DialogTitle>
            <DialogDescription>
              El documento conserva su número y queda marcado como anulado; no se puede deshacer. Las sesiones
              que cubría vuelven a quedar disponibles para facturar y, si este documento las dejó pagadas, sin pagar.
            </DialogDescription>
          </DialogHeader>
          <form action={accionAnular} className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="motivo">Motivo</Label>
              <textarea id="motivo" name="motivo" rows={2} className="control" required placeholder="Ej. valor equivocado" />
            </div>
            {anulacion?.error && <p role="alert" className="text-destructive text-sm">{anulacion.error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAnular(false)}>Volver</Button>
              <Button type="submit" variant="destructive" disabled={anulando}>
                {anulando ? "Anulando…" : "Sí, anular"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
