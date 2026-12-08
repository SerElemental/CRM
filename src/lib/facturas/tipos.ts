/**
 * Datos de un documento de cobro o de pago. Cada empresa emite dos tipos: el
 * cobro pendiente («Cuenta de cobro» en Colombia, «Invoice» en EE. UU.) y el
 * documento de un pago ya recibido («Recibo de pago» / «Receipt»). El PDF se dibuja SOLO con lo que hay aquí: es la «foto» del
 * documento en el momento de emitirlo, para que un cambio posterior en los datos
 * del paciente o de la empresa no altere documentos ya emitidos.
 */

export type Idioma = "es" | "en";
export type MonedaFactura = "COP" | "USD";
/** `cuenta_cobro`: cobro pendiente. `factura`: pago ya recibido (nace pagada). */
export type TipoDocumento = "cuenta_cobro" | "factura";

/** Una de las dos empresas de Marcela. Sus datos viven en la base, no en el código. */
export type Emisor = {
  /** `co` o `us`. */
  clave: string;
  idioma: Idioma;
  moneda: MonedaFactura;
  /** Nombre de la cuenta de cobro: «Invoice», «Cuenta de cobro». */
  nombreDocumento: string;
  /** Prefijo del consecutivo de la cuenta de cobro: INV → INV-2026-0001. */
  prefijo: string;
  /** Nombre y prefijo de la factura: «Receipt» (REC), «Recibo de pago» (RP). Falta en las «fotos» antiguas. */
  factura?: { nombreDocumento: string; prefijo: string } | null;
  /** Frase bajo el logo. */
  lema: string;
  razonSocial: string;
  /** Persona que firma, con su nombre completo. */
  representante: string;
  /** Cómo se escribe la rúbrica (más corta que el nombre): «Marcela J. Salazar L.». */
  firma: string;
  /** Documento de quien firma, bajo su nombre: «C.C. … de Itagüí». Si falta, va la razón social. */
  documentoFirmante?: string | null;
  /** «NIT 1036606301-6», «C.C. …»; null si no aplica. */
  identificacion: string | null;
  direccion: string | null;
  ciudad: string;
  telefonos: string[];
  email: string;
  web: string;
  /** Líneas de «Información de pago», en orden: [etiqueta, valor]. */
  pago: [string, string][];
};

export type ClienteFactura = {
  nombre: string;
  /** «C.C. 1.234.567», «NIT …», «Passport …». */
  identificacion?: string | null;
  email?: string | null;
  telefono?: string | null;
  direccion?: string | null;
};

export type ItemFactura = {
  descripcion: string;
  /** Fecha de la sesión (AAAA-MM-DD), si aplica. */
  fecha?: string | null;
  cantidad: number;
  valorUnitario: number;
};

export type DatosFactura = {
  /** Si falta, cuenta de cobro (todos los documentos anteriores lo son). */
  tipo?: TipoDocumento;
  numero: string;
  /** Fecha de emisión, AAAA-MM-DD. */
  fecha: string;
  emisor: Emisor;
  cliente: ClienteFactura;
  items: ItemFactura[];
  notas?: string | null;
  /** Fecha del pago (AAAA-MM-DD): la factura la muestra en lugar de los datos bancarios. */
  pagadaEl?: string | null;
  /** Número de la cuenta de cobro de la que salió la factura, si salió de una. */
  cuentaCobro?: string | null;
  /** Sello cruzado sobre la página: documento anulado o vista previa antes de emitir. */
  sello?: "anulada" | "vista_previa" | null;
};

export const TEXTOS: Record<Idioma, Record<string, string>> = {
  es: {
    para: "Cuenta de cobro a",
    de: "Debe a",
    fecha: "Fecha de emisión",
    descripcion: "Descripción",
    fechaSesion: "Fecha",
    cantidad: "Cant.",
    unitario: "Valor unitario",
    subtotal: "Subtotal",
    total: "Total a pagar",
    enLetras: "La suma de",
    pago: "Información de pago",
    notas: "Observaciones",
    gracias: "Gracias por tu confianza",
    anulada: "Anulada",
    vista_previa: "Vista previa",
    sesion: "Sesión de consulta psicológica",
    // Factura (pago ya recibido):
    paraPagado: "Recibido de",
    dePagado: "Emitido por",
    totalPagado: "Total pagado",
    pagoRecibido: "Pago recibido",
    pagadoEl: "Fecha de pago",
    cuentaCobro: "Cuenta de cobro",
    estadoPagado: "Pagado",
  },
  en: {
    para: "Issued to",
    de: "From",
    fecha: "Date of issue",
    descripcion: "Description",
    fechaSesion: "Date",
    cantidad: "Qty",
    unitario: "Unit price",
    subtotal: "Subtotal",
    total: "Total due",
    enLetras: "",
    pago: "Payment information",
    notas: "Notes",
    gracias: "Thank you",
    anulada: "Void",
    vista_previa: "Preview",
    sesion: "Human Development Consulting session",
    paraPagado: "Received from",
    dePagado: "Issued by",
    totalPagado: "Amount paid",
    pagoRecibido: "Payment received",
    pagadoEl: "Payment date",
    cuentaCobro: "Invoice",
    estadoPagado: "Paid",
  },
};

/** Nombre que lleva el documento según su tipo: «Cuenta de cobro», «Recibo de pago», «Invoice», «Receipt». */
export function nombreDocumento(emisor: Emisor, tipo: TipoDocumento = "cuenta_cobro"): string {
  if (tipo === "factura") return emisor.factura?.nombreDocumento ?? (emisor.idioma === "en" ? "Receipt" : "Recibo de pago");
  return emisor.nombreDocumento;
}

/** Prefijo del consecutivo según el tipo; null si la empresa no tiene configurada la factura. */
export function prefijoDocumento(emisor: Emisor, tipo: TipoDocumento = "cuenta_cobro"): string | null {
  return tipo === "factura" ? (emisor.factura?.prefijo ?? null) : emisor.prefijo;
}

const MESES_ES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];
const MESES_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function partes(iso: string): [number, number, number] | null {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return a && m && d ? [a, m, d] : null;
}

/** `2026-10-13` → «13 de octubre de 2026» / «October 13, 2026». */
export function fechaLarga(iso: string, idioma: Idioma): string {
  const p = partes(iso);
  if (!p) return iso;
  const [a, m, d] = p;
  return idioma === "es" ? `${d} de ${MESES_ES[m - 1]} de ${a}` : `${MESES_EN[m - 1]} ${d}, ${a}`;
}

/** `2026-02-08` → «8 feb 2026» / «Feb 8, 2026». */
export function fechaCorta(iso: string, idioma: Idioma): string {
  const p = partes(iso);
  if (!p) return iso;
  const [a, m, d] = p;
  return idioma === "es"
    ? `${d} ${MESES_ES[m - 1].slice(0, 3)} ${a}`
    : `${MESES_EN[m - 1].slice(0, 3)} ${d}, ${a}`;
}

/** Agrupa de a tres cifras: (1250300, ".") → «1.250.300». */
function miles(entero: string, separador: string): string {
  const grupos: string[] = [];
  for (let i = entero.length; i > 0; i -= 3) grupos.unshift(entero.slice(Math.max(0, i - 3), i));
  return grupos.join(separador);
}

/** Pesos sin decimales y con punto de miles; dólares con dos decimales. */
export function dinero(valor: number, moneda: MonedaFactura): string {
  if (moneda === "COP") return `$${miles(String(Math.round(valor)), ".")}`;
  const [entero, decimales] = valor.toFixed(2).split(".");
  return `$${miles(entero, ",")}.${decimales}`;
}

export function totalFactura(items: ItemFactura[]): number {
  return items.reduce((n, i) => n + i.cantidad * i.valorUnitario, 0);
}

/** Consecutivo: (INV, 2026, 1) → «INV-2026-0001». */
export function numeroFactura(prefijo: string, anio: number, consecutivo: number): string {
  return `${prefijo}-${anio}-${String(consecutivo).padStart(4, "0")}`;
}
