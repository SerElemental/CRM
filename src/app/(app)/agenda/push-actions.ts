"use server";

import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { avisarmeAMi } from "@/lib/push";
import { createClient } from "@/lib/supabase/server";

const suscripcionSchema = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

export type PushState = { ok?: true; error?: string };

/** Guarda el dispositivo actual para recibir avisos. */
export async function guardarSuscripcion(suscripcion: unknown, dispositivo: string): Promise<PushState> {
  await requireProfile();
  const r = suscripcionSchema.safeParse(suscripcion);
  if (!r.success) return { error: "El navegador entregó una suscripción inválida." };

  const supabase = await createClient();
  // Si el dispositivo ya estaba inscrito (quizá con otra cuenta), se reemplaza.
  await supabase.rpc("eliminar_suscripcion_push", { p_endpoint: r.data.endpoint });
  const { error } = await supabase.from("suscripciones_push").insert({
    endpoint: r.data.endpoint,
    p256dh: r.data.keys.p256dh,
    auth: r.data.keys.auth,
    dispositivo: dispositivo.slice(0, 300) || null,
  });
  if (error) return { error: "No se pudieron activar los avisos. Intenta de nuevo." };
  return { ok: true };
}

export async function quitarSuscripcion(endpoint: string): Promise<PushState> {
  await requireProfile();
  const supabase = await createClient();
  const { error } = await supabase.from("suscripciones_push").delete().eq("endpoint", endpoint);
  if (error) return { error: "No se pudieron desactivar los avisos." };
  return { ok: true };
}

export async function enviarPrueba(): Promise<PushState> {
  await requireProfile();
  const enviado = await avisarmeAMi({
    titulo: "Avisos activados",
    cuerpo: "Así te llegarán las citas nuevas, movidas y canceladas.",
    url: "/agenda",
    etiqueta: "prueba",
  });
  return enviado ? { ok: true } : { error: "No hay dispositivos con avisos activados." };
}
