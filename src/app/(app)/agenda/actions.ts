"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { ZONA_MARCELA, instanteEnZona } from "@/lib/citas";
import { createClient } from "@/lib/supabase/server";
import { citaSchema } from "@/lib/validations/cita";

export type CitaState = { ok?: true; error?: string } | undefined;

function refrescar(pacienteId: string) {
  revalidatePath("/agenda");
  revalidatePath(`/pacientes/${pacienteId}`);
  revalidatePath("/inicio");
}

/** Traduce los errores de la base a algo que Marcela entienda. */
function mensaje(error: { code?: string; message?: string }): string {
  if (error.code === "23P01") return "Ya hay otra cita programada en ese horario.";
  if (error.code === "22023") return "La zona horaria del paciente no es válida.";
  return "No se pudo guardar la cita. Intenta de nuevo.";
}

/** Crea una cita o, si trae `id`, la mueve o cambia sus datos. */
export async function guardarCita(formData: FormData): Promise<CitaState> {
  await requireProfile();
  const r = citaSchema.safeParse(Object.fromEntries(formData));
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Datos inválidos." };
  const d = r.data;

  const inicio = instanteEnZona(d.fecha, d.hora, ZONA_MARCELA);
  const fin = new Date(inicio.getTime() + d.duracion * 60_000);
  const datos = {
    paciente_id: d.paciente_id,
    inicio: inicio.toISOString(),
    fin: fin.toISOString(),
    zona_horaria: d.zona_horaria,
    notas: d.notas,
  };

  const supabase = await createClient();
  const { error } = d.id
    ? await supabase.from("citas").update(datos).eq("id", d.id).eq("estado", "programada")
    : await supabase.from("citas").insert(datos);
  if (error) return { error: mensaje(error) };

  refrescar(d.paciente_id);
  return { ok: true };
}

export async function cancelarCita(pacienteId: string, citaId: string): Promise<CitaState> {
  await requireProfile();
  const supabase = await createClient();
  const { error } = await supabase
    .from("citas")
    .update({ estado: "cancelada" })
    .eq("id", citaId)
    .eq("paciente_id", pacienteId)
    .eq("estado", "programada");
  if (error) return { error: "No se pudo cancelar la cita. Intenta de nuevo." };
  refrescar(pacienteId);
  return { ok: true };
}
