"use client";

import { useActionState, useEffect, useMemo, useState, type ReactElement, type ReactNode } from "react";
import Link from "next/link";
import { Globe2, Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Iniciales } from "@/components/ui/iniciales";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DURACIONES, DURACION_PREDETERMINADA, ZONAS_FRECUENTES, ZONA_MARCELA, duracionMinutos, formatearDia,
  formatearHora, instanteEnZona, nombreZona, partesEnZona, todasLasZonas, zonaPorPais,
} from "@/lib/citas";
import type { CitaAgenda } from "@/lib/database.types";
import { cancelarCita, guardarCita, type CitaState } from "./actions";

type PacienteElegido = { id: string; nombre: string; pais: string | null };
type Sugerencia = { id: string; nombre_completo: string; telefono: string | null; pais: string | null };

function ErrorForm({ state }: { state: CitaState }) {
  return state?.error ? <p role="alert" className="text-destructive text-sm">{state.error}</p> : null;
}

/** Buscador de pacientes dentro del diálogo (el mismo de «Abrir historia»). */
function ElegirPaciente({ alElegir }: { alElegir: (p: PacienteElegido) => void }) {
  const [texto, setTexto] = useState("");
  const [lista, setLista] = useState<Sugerencia[]>([]);
  const [buscando, setBuscando] = useState(false);

  useEffect(() => {
    const q = texto.trim();
    if (q.length < 2) return;
    const control = new AbortController();
    const t = setTimeout(async () => {
      setBuscando(true);
      try {
        const r = await fetch(`/pacientes/sugerencias?q=${encodeURIComponent(q)}`, { signal: control.signal });
        setLista(((await r.json()) as { sugerencias?: Sugerencia[] }).sugerencias ?? []);
      } catch {
        // Cancelada o sin red: se deja la lista como estaba.
      } finally {
        if (!control.signal.aborted) setBuscando(false);
      }
    }, 200);
    return () => {
      clearTimeout(t);
      control.abort();
    };
  }, [texto]);

  const visibles = texto.trim().length < 2 ? [] : lista;
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="text-muted-foreground pointer-events-none absolute top-3.5 left-3.5 size-4" />
        <Input
          id="cita-paciente" type="search" autoFocus autoComplete="off" value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Nombre, teléfono o correo" className="h-11 pl-10"
        />
        {buscando && <Loader2 className="text-muted-foreground absolute top-3.5 right-3.5 size-4 animate-spin" />}
      </div>
      {visibles.length > 0 ? (
        <ul className="border-border divide-border max-h-56 divide-y overflow-y-auto rounded-lg border">
          {visibles.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => alElegir({ id: p.id, nombre: p.nombre_completo, pais: p.pais })}
                className="hover:bg-muted flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left"
              >
                <Iniciales nombre={p.nombre_completo} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{p.nombre_completo}</span>
                  <span className="text-muted-foreground block truncate text-[0.8125rem]">
                    {[p.telefono, p.pais].filter(Boolean).join(" · ") || "Sin datos de contacto"}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-[0.8125rem]">
          {texto.trim().length < 2
            ? "Escribe al menos dos letras."
            : buscando ? "Buscando…" : "Ningún paciente coincide. Si es nuevo, créalo primero en Pacientes."}
        </p>
      )}
    </div>
  );
}

/** Selector de la zona horaria del paciente: primero las frecuentes, luego todas. */
function SelectorZona({ value, onChange }: { value: string; onChange: (z: string) => void }) {
  // El diálogo solo se dibuja en el navegador: la lista completa sale de su `Intl`.
  const otras = useMemo(() => todasLasZonas(), []);
  return (
    <select id="cita-zona" name="zona_horaria" value={value} onChange={(e) => onChange(e.target.value)} className="control">
      <optgroup label="Frecuentes">
        {ZONAS_FRECUENTES.map((z) => <option key={z.zona} value={z.zona}>{z.label}</option>)}
      </optgroup>
      <optgroup label="Todas las zonas">
        {otras.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
      </optgroup>
    </select>
  );
}

/**
 * Crear o editar una cita. La fecha y la hora se escriben en la hora de Marcela;
 * debajo se ve cómo le queda al paciente en su país.
 */
export function CitaDialogo({
  render, children, cita, paciente: pacienteFijo, zonaInicial, fechaInicial,
}: {
  render: ReactElement;
  children: ReactNode;
  /** Si viene, se edita esa cita. */
  cita?: CitaAgenda;
  /** Desde la ficha: el paciente ya está elegido. */
  paciente?: PacienteElegido;
  zonaInicial?: string;
  fechaInicial?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  const inicial = useMemo(() => {
    if (cita) {
      const p = partesEnZona(cita.inicio, ZONA_MARCELA);
      return { fecha: p.fecha, hora: p.hora, duracion: duracionMinutos(cita.inicio, cita.fin), zona: cita.zona_horaria };
    }
    return {
      fecha: fechaInicial ?? "",
      hora: "",
      duracion: DURACION_PREDETERMINADA,
      zona: zonaInicial ?? zonaPorPais(pacienteFijo?.pais),
    };
  }, [cita, fechaInicial, zonaInicial, pacienteFijo?.pais]);

  const [paciente, setPaciente] = useState<PacienteElegido | null>(
    cita ? { id: cita.paciente_id, nombre: cita.paciente_nombre, pais: cita.paciente_pais } : (pacienteFijo ?? null),
  );
  const [fecha, setFecha] = useState(inicial.fecha);
  const [hora, setHora] = useState(inicial.hora);
  const [zona, setZona] = useState(inicial.zona);

  // Cada vez que se abre, el formulario arranca de cero.
  const alCambiarAbierto = (v: boolean) => {
    setAbierto(v);
    setConfirmar(false);
    if (v) {
      setPaciente(cita ? { id: cita.paciente_id, nombre: cita.paciente_nombre, pais: cita.paciente_pais } : (pacienteFijo ?? null));
      setFecha(inicial.fecha);
      setHora(inicial.hora);
      setZona(inicial.zona);
    }
  };

  const [state, action, pendiente] = useActionState(async (_prev: CitaState, fd: FormData) => {
    const r = await guardarCita(fd);
    if (r?.ok) setAbierto(false);
    return r;
  }, undefined);
  const [cancelado, cancelar, cancelando] = useActionState(async () => {
    if (!cita) return undefined;
    const r = await cancelarCita(cita.paciente_id, cita.id);
    if (r?.ok) setAbierto(false);
    return r;
  }, undefined);

  const paraElPaciente = useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !/^\d{2}:\d{2}$/.test(hora)) return null;
    const instante = instanteEnZona(fecha, hora, ZONA_MARCELA);
    const p = partesEnZona(instante, zona);
    return `${formatearDia(p.fecha)}, ${formatearHora(instante, zona)} (hora de ${nombreZona(zona)})`;
  }, [fecha, hora, zona]);

  const duraciones = DURACIONES.includes(inicial.duracion as (typeof DURACIONES)[number])
    ? DURACIONES
    : [...DURACIONES, inicial.duracion].sort((a, b) => a - b);

  return (
    <Dialog open={abierto} onOpenChange={alCambiarAbierto}>
      <DialogTrigger render={render}>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{cita ? "Cita" : "Agendar cita"}</DialogTitle>
          <DialogDescription>
            Fecha y hora en la hora de Marcela (Este de EE. UU.). Al paciente se le escribe en la suya.
          </DialogDescription>
        </DialogHeader>
        <form action={action} className="space-y-5">
          {cita && <input type="hidden" name="id" value={cita.id} />}
          <input type="hidden" name="paciente_id" value={paciente?.id ?? ""} />

          <div className="space-y-1.5">
            <Label htmlFor="cita-paciente">Paciente</Label>
            {paciente ? (
              <div className="border-input flex min-h-11 items-center gap-3 rounded-lg border px-3 py-1.5">
                <Iniciales nombre={paciente.nombre} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{paciente.nombre}</span>
                {cita ? (
                  <Link href={`/pacientes/${paciente.id}`} className="enlace text-[0.8125rem]">Ver ficha</Link>
                ) : !pacienteFijo && (
                  <Button
                    type="button" variant="ghost" size="icon-xs" aria-label="Elegir otro paciente"
                    onClick={() => setPaciente(null)}
                  >
                    <X />
                  </Button>
                )}
              </div>
            ) : (
              <ElegirPaciente
                alElegir={(p) => {
                  setPaciente(p);
                  setZona(zonaPorPais(p.pais));
                }}
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_auto_auto]">
            <div className="col-span-2 space-y-1.5 sm:col-span-1">
              <Label htmlFor="cita-fecha">Fecha</Label>
              <Input
                id="cita-fecha" name="fecha" type="date" required value={fecha}
                onChange={(e) => setFecha(e.target.value)} className="h-11"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cita-hora">Hora</Label>
              <Input
                id="cita-hora" name="hora" type="time" step={900} required value={hora}
                onChange={(e) => setHora(e.target.value)} className="h-11"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cita-duracion">Duración</Label>
              <select id="cita-duracion" name="duracion" defaultValue={inicial.duracion} className="control h-11">
                {duraciones.map((d) => <option key={d} value={d}>{d} min</option>)}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cita-zona">Zona horaria del paciente</Label>
            <SelectorZona value={zona} onChange={setZona} />
            {paraElPaciente && (
              <p className="text-secondary-foreground flex items-start gap-2 text-[0.8125rem]">
                <Globe2 className="mt-0.5 size-3.5 shrink-0" />
                <span>Para el paciente: <span className="text-foreground font-medium">{paraElPaciente}</span></span>
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cita-notas">Nota <span className="text-muted-foreground font-normal">(opcional, solo la ves tú)</span></Label>
            <textarea id="cita-notas" name="notas" rows={2} defaultValue={cita?.notas ?? ""} className="control" />
          </div>

          <ErrorForm state={state} />
          <ErrorForm state={cancelado} />
          <DialogFooter className={cita ? "sm:justify-between" : undefined}>
            {/* Las `key` evitan que React reutilice el mismo botón y el clic cancele sin confirmar. */}
            {cita && (confirmar ? (
              <div key="confirmar" className="flex items-center gap-2">
                <Button type="submit" variant="destructive" formAction={cancelar} formNoValidate disabled={cancelando}>
                  {cancelando ? "Cancelando…" : "Sí, cancelar la cita"}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setConfirmar(false)}>No</Button>
              </div>
            ) : (
              <Button key="pedir" type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmar(true)}>
                Cancelar cita
              </Button>
            ))}
            <div className="flex gap-2">
              {!cita && <Button type="button" variant="outline" onClick={() => setAbierto(false)}>Cerrar</Button>}
              <Button type="submit" disabled={pendiente || !paciente}>
                {pendiente ? "Guardando…" : cita ? "Guardar cambios" : "Agendar"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
