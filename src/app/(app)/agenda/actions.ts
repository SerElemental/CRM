"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireProfile } from "@/lib/auth";
import { avisoDeCita, type CambioCita } from "@/lib/avisos";
import { ZONA_MARCELA, instanteEnZona } from "@/lib/citas";
import { avisarAlEquipo } from "@/lib/push";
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

/** Avisa al resto del equipo cuando ya salió la respuesta (no hace esperar a quien guardó). */
function avisarDespues(cambio: CambioCita, citaId: string) {
  after(async () => {
    const supabase = await createClient();
    const { data } = await supabase
      .from("citas_agenda")
      .select("id, inicio, paciente_nombre")
      .eq("id", citaId)
      .maybeSingle();
    if (data) await avisarAlEquipo(avisoDeCita(cambio, data));
  });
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
  if (d.id) {
    const { data: antes } = await supabase.from("citas").select("inicio").eq("id", d.id).maybeSingle();
    const { error } = await supabase.from("citas").update(datos).eq("id", d.id).eq("estado", "programada");
    if (error) return { error: mensaje(error) };
    // Solo se avisa si cambió la hora; una nota nueva no le interesa a nadie más.
    if (antes && new Date(antes.inicio).getTime() !== inicio.getTime()) avisarDespues("movida", d.id);
  } else {
    const { data: nueva, error } = await supabase.from("citas").insert(datos).select("id").single();
    if (error) return { error: mensaje(error) };
    avisarDespues("nueva", nueva.id);
  }

  refrescar(d.paciente_id);
  return { ok: true };
}

export async function cancelarCita(pacienteId: string, citaId: string): Promise<CitaState> {
  await requireProfile();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("citas")
    .update({ estado: "cancelada" })
    .eq("id", citaId)
    .eq("paciente_id", pacienteId)
    .eq("estado", "programada")
    .select("id");
  if (error) return { error: "No se pudo cancelar la cita. Intenta de nuevo." };
  if (data.length) avisarDespues("cancelada", citaId);
  refrescar(pacienteId);
  return { ok: true };
}
