import type { FacturaEstado, FacturaTipo } from "@/lib/database.types";
import type { Tono } from "@/lib/tono";

export const FACTURA_ESTADOS: { value: FacturaEstado; label: string }[] = [
  { value: "emitida", label: "Emitida" },
  { value: "pagada", label: "Pagada" },
  { value: "anulada", label: "Anulada" },
];

export const FACTURA_ESTADO_LABEL: Record<FacturaEstado, string> = {
  emitida: "Emitida",
  pagada: "Pagada",
  anulada: "Anulada",
};

/** Tono del punto de cada estado. «Emitida» = pendiente de pago. */
export const FACTURA_ESTADO_TONO: Record<FacturaEstado, Tono> = {
  emitida: "warning",
  pagada: "success",
  anulada: "outline",
};

/** Tipo de documento, como se nombra en la app (el PDF usa el nombre de cada empresa: Invoice, Receipt…). */
export const FACTURA_TIPOS: { value: FacturaTipo; label: string }[] = [
  { value: "cuenta_cobro", label: "Cuenta de cobro" },
  { value: "factura", label: "Recibo de pago" },
];

export const FACTURA_TIPO_LABEL: Record<FacturaTipo, string> = {
  cuenta_cobro: "Cuenta de cobro",
  factura: "Recibo de pago",
};

/** Nombre corto de cada empresa, por su clave. */
export const EMPRESA_LABEL: Record<string, string> = { co: "Colombia", us: "EE. UU." };

/** `2026-11` → primer y último día del mes. */
export function rangoDelMes(mes: string): { desde: string; hasta: string } | null {
  const m = mes.match(/^(\d{4})-(\d{2})$/);
  if (!m) return null;
  const anio = Number(m[1]);
  const n = Number(m[2]);
  if (n < 1 || n > 12) return null;
  const ultimo = new Date(Date.UTC(anio, n, 0)).getUTCDate();
  return { desde: `${mes}-01`, hasta: `${mes}-${String(ultimo).padStart(2, "0")}` };
}
