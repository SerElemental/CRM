import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, FileDown } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Estado } from "@/components/ui/estado";
import { formatearFecha, hoyBogota } from "@/lib/fecha";
import { EMPRESA_LABEL, FACTURA_ESTADO_LABEL, FACTURA_ESTADO_TONO, FACTURA_TIPO_LABEL } from "@/lib/facturas/estados";
import { facturaADatos, leerEmisor } from "@/lib/facturas/esquema";
import { dinero, nombreDocumento } from "@/lib/facturas/tipos";
import { createClient } from "@/lib/supabase/server";
import { AccionesFactura } from "./acciones-factura";

export const metadata: Metadata = { title: "Factura" };

function Dato({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words">{children ?? "—"}</dd>
    </>
  );
}

export default async function FacturaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: f } = await supabase.from("facturas").select("*").eq("id", id).maybeSingle();
  if (!f) notFound();

  // Factura ↔ cuenta de cobro: de cuál salió esta factura, o qué factura vigente tiene esta cuenta.
  const [{ data: origen }, { data: facturaDeCuenta }, { data: emisorActual }] = await Promise.all([
    f.cuenta_cobro_id
      ? supabase.from("facturas").select("id, numero").eq("id", f.cuenta_cobro_id).maybeSingle()
      : Promise.resolve({ data: null }),
    f.tipo === "cuenta_cobro"
      ? supabase.from("facturas").select("id, numero").eq("cuenta_cobro_id", id).neq("estado", "anulada").maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("emisores").select("datos").eq("clave", f.emisor_clave).maybeSingle(),
  ]);
  const datos = facturaADatos(f, origen?.numero ?? null);
  const documento = nombreDocumento(datos.emisor, f.tipo);
  // La factura que se generaría hoy lleva el nombre actual de la empresa (la «foto» puede ser anterior).
  const nombreFactura = nombreDocumento(
    emisorActual ? leerEmisor(emisorActual.datos) : datos.emisor, "factura",
  );
  const [{ data: paciente }, { count: sesiones }] = await Promise.all([
    f.paciente_id
      ? supabase.from("pacientes").select("id, nombre_completo").eq("id", f.paciente_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("factura_sesiones").select("sesion_id", { count: "exact", head: true }).eq("factura_id", id),
  ]);
  const pdf = `/facturas/${id}/pdf`;

  return (
    <div className="space-y-6">
      <nav aria-label="Ruta" className="text-muted-foreground flex items-center gap-2 text-[0.8125rem]">
        <Link href="/facturas" className="enlace">Facturas</Link>
        <span aria-hidden>/</span>
        <span>{f.numero}</span>
      </nav>

      <header className="flex flex-wrap items-end justify-between gap-5">
        <div className="space-y-1.5">
          <p className="rotulo">
            {FACTURA_TIPO_LABEL[f.tipo]}
            {documento.toLowerCase() !== FACTURA_TIPO_LABEL[f.tipo].toLowerCase() && ` · ${documento}`}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <h1 className="titulo tabular-nums">{f.numero}</h1>
            <Estado tono={FACTURA_ESTADO_TONO[f.estado]} className="border-border bg-card h-7 rounded-[5px] border px-2.5 text-[0.8125rem] font-medium">
              {FACTURA_ESTADO_LABEL[f.estado]}{f.estado === "emitida" && " · pendiente de pago"}
            </Estado>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <a href={`${pdf}?descargar=1`} className={buttonVariants({ variant: "outline" })}>
            <FileDown /> Descargar PDF
          </a>
          <AccionesFactura
            id={id} numero={f.numero} tipo={f.tipo} estado={f.estado} pacienteId={f.paciente_id} hoy={hoyBogota()}
            conFactura={Boolean(facturaDeCuenta)} nombreFactura={nombreFactura}
          />
        </div>
      </header>

      <div className="flex flex-col gap-7 lg:flex-row lg:items-start">
        <aside aria-label="Datos de la factura" className="panel w-full shrink-0 lg:w-80">
          <div className="border-border space-y-1 border-b px-5 py-5">
            <p className="rotulo">Total</p>
            <p className="text-[2rem] leading-tight font-semibold tracking-[-0.02em] tabular-nums">
              <span className={f.estado === "anulada" ? "text-muted-foreground line-through" : undefined}>
                {dinero(Number(f.total), f.moneda)}
              </span>{" "}
              <span className="text-muted-foreground text-sm font-normal tracking-normal">{f.moneda}</span>
            </p>
          </div>
          <dl className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 px-5 py-5 text-[0.84rem]">
            <Dato label="Tipo">{FACTURA_TIPO_LABEL[f.tipo]}{f.tipo === "factura" && " · pago recibido"}</Dato>
            <Dato label="Fecha de emisión">{formatearFecha(f.fecha)}</Dato>
            <Dato label="Empresa">{EMPRESA_LABEL[f.emisor_clave] ?? f.emisor_clave} · {datos.emisor.razonSocial}</Dato>
            <Dato label="A nombre de">{datos.cliente.nombre}</Dato>
            {datos.cliente.identificacion && <Dato label="Identificación">{datos.cliente.identificacion}</Dato>}
            <Dato label="Paciente">
              {paciente ? (
                <Link href={`/pacientes/${paciente.id}`} className="enlace">{paciente.nombre_completo}</Link>
              ) : "No es de un paciente"}
            </Dato>
            {(sesiones ?? 0) > 0 && <Dato label="Sesiones que cubre">{sesiones}</Dato>}
            {f.estado === "pagada" && <Dato label="Pagada el">{formatearFecha(f.pagada_el)}</Dato>}
            {origen && (
              <Dato label="Cuenta de cobro">
                <Link href={`/facturas/${origen.id}`} className="enlace font-mono text-[0.8125rem]">{origen.numero}</Link>
              </Dato>
            )}
            {facturaDeCuenta && (
              <Dato label={FACTURA_TIPO_LABEL.factura}>
                <Link href={`/facturas/${facturaDeCuenta.id}`} className="enlace font-mono text-[0.8125rem]">{facturaDeCuenta.numero}</Link>
              </Dato>
            )}
            {f.estado === "anulada" && (
              <>
                <Dato label="Anulada el">{formatearFecha(f.anulada_el)}</Dato>
                <Dato label="Motivo">{f.anulada_motivo}</Dato>
              </>
            )}
            {f.notas && <Dato label="Observaciones">{f.notas}</Dato>}
          </dl>
          {facturaDeCuenta && (
            <p className="text-muted-foreground border-border border-t px-5 py-4 text-[0.8125rem]">
              Ya tiene recibo de pago: para quitarle el pago o anularla, anula primero {facturaDeCuenta.numero}.
            </p>
          )}
          {f.estado === "emitida" && (sesiones ?? 0) > 0 && (
            <p className="text-muted-foreground border-border border-t px-5 py-4 text-[0.8125rem]">
              Al marcarla como pagada, las sesiones que cubre quedan pagadas en la ficha.
            </p>
          )}
        </aside>

        <section aria-label="Documento" className="min-w-0 flex-1 space-y-2.5">
          <div className="border-input bg-card overflow-hidden rounded-sm border">
            <iframe src={pdf} title={`PDF de ${f.numero}`} className="h-[78vh] min-h-[32rem] w-full" />
          </div>
          <a href={pdf} target="_blank" rel="noreferrer" className="enlace inline-flex items-center gap-1.5 text-[0.8125rem]">
            <ExternalLink className="size-3.5" /> Abrir el PDF en otra pestaña
          </a>
        </section>
      </div>
    </div>
  );
}
