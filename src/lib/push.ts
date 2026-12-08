/**
 * Notificaciones push al equipo (solo en el servidor).
 *
 * Sin las llaves VAPID no hace nada: así el CRM funciona igual en un entorno
 * donde todavía no están configuradas. Un aviso que falla nunca impide guardar.
 */
import webpush from "web-push";
import type { Aviso } from "@/lib/avisos";
import { createClient } from "@/lib/supabase/server";

let listo: boolean | null = null;
function configurar(): boolean {
  if (listo !== null) return listo;
  const publica = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privada = process.env.VAPID_PRIVATE_KEY;
  if (!publica || !privada) return (listo = false);
  // El «asunto» identifica al remitente ante Apple y Google: la dirección del CRM.
  webpush.setVapidDetails("https://crm-ser-elemental.vercel.app", publica, privada);
  return (listo = true);
}

type Destino = { endpoint: string; p256dh: string; auth: string };

async function enviar(destinos: Destino[], aviso: Aviso) {
  const supabase = await createClient();
  await Promise.all(
    destinos.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(aviso),
          { TTL: 60 * 60 * 24, urgency: "high" },
        );
      } catch (e) {
        // 404/410: el teléfono borró la app o quitó el permiso. Se olvida ese dispositivo.
        const codigo = (e as { statusCode?: number }).statusCode;
        if (codigo === 404 || codigo === 410) {
          await supabase.rpc("eliminar_suscripcion_push", { p_endpoint: s.endpoint });
        }
      }
    }),
  );
}

/** Avisa a los dispositivos del equipo, menos los de quien hizo el cambio. */
export async function avisarAlEquipo(aviso: Aviso): Promise<void> {
  if (!configurar()) return;
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("suscripciones_push_destino");
    await enviar(data ?? [], aviso);
  } catch {
    // Sin red o sin sesión: el aviso se pierde, la cita ya quedó guardada.
  }
}

/** Aviso de prueba a los dispositivos de quien lo pide. */
export async function avisarmeAMi(aviso: Aviso): Promise<boolean> {
  if (!configurar()) return false;
  const supabase = await createClient();
  const { data, error } = await supabase.from("suscripciones_push").select("endpoint, p256dh, auth");
  if (error || !data?.length) return false;
  await enviar(data, aviso);
  return true;
}
