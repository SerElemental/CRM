"use client";

import { useEffect, useState, useTransition } from "react";
import { Bell, BellOff, Share } from "lucide-react";
import { Button } from "@/components/ui/button";
import { enviarPrueba, guardarSuscripcion, quitarSuscripcion } from "./push-actions";

const LLAVE_PUBLICA = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

type Estado = "cargando" | "sin-soporte" | "instalar-iphone" | "bloqueado" | "inactivo" | "activo";

/** La llave VAPID viene en base64url; el navegador la quiere en bytes. */
function bytesDeLlave(base64: string): Uint8Array<ArrayBuffer> {
  const relleno = "=".repeat((4 - (base64.length % 4)) % 4);
  const texto = atob((base64 + relleno).replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(new ArrayBuffer(texto.length));
  for (let i = 0; i < texto.length; i++) bytes[i] = texto.charCodeAt(i);
  return bytes;
}

function nombreDispositivo(): string {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Macintosh/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows";
  return "Navegador";
}

const esIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const instalada = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/**
 * Activa los avisos de citas en este dispositivo. En el iPhone solo funciona
 * desde el CRM instalado en la pantalla de inicio: si no, explica cómo hacerlo.
 */
export function AvisosPush() {
  const [estado, setEstado] = useState<Estado>("cargando");
  const [suscripcion, setSuscripcion] = useState<PushSubscription | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();

  useEffect(() => {
    let vivo = true;
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setEstado(esIphone() && !instalada() ? "instalar-iphone" : "sin-soporte");
        return;
      }
      const registro = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      const actual = await registro.pushManager.getSubscription();
      if (!vivo) return;
      setSuscripcion(actual);
      if (actual) setEstado("activo");
      else if (Notification.permission === "denied") setEstado("bloqueado");
      else setEstado("inactivo");
    })().catch(() => vivo && setEstado("sin-soporte"));
    return () => {
      vivo = false;
    };
  }, []);

  if (!LLAVE_PUBLICA || estado === "cargando" || estado === "sin-soporte") return null;

  const activar = () =>
    iniciar(async () => {
      setMensaje(null);
      const permiso = await Notification.requestPermission();
      if (permiso !== "granted") {
        setEstado(permiso === "denied" ? "bloqueado" : "inactivo");
        return;
      }
      try {
        const registro = await navigator.serviceWorker.ready;
        const nueva = await registro.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: bytesDeLlave(LLAVE_PUBLICA),
        });
        const r = await guardarSuscripcion(nueva.toJSON(), nombreDispositivo());
        if (r.error) {
          await nueva.unsubscribe();
          setMensaje(r.error);
          return;
        }
        setSuscripcion(nueva);
        setEstado("activo");
      } catch {
        setMensaje("Este navegador no dejó activar los avisos. Intenta de nuevo.");
      }
    });

  const desactivar = () =>
    iniciar(async () => {
      setMensaje(null);
      if (!suscripcion) return;
      await quitarSuscripcion(suscripcion.endpoint);
      await suscripcion.unsubscribe();
      setSuscripcion(null);
      setEstado("inactivo");
    });

  const probar = () =>
    iniciar(async () => {
      const r = await enviarPrueba();
      setMensaje(r.ok ? "Aviso de prueba enviado. Debería llegarte en unos segundos." : (r.error ?? null));
    });

  return (
    <div className="panel flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3 text-sm">
      {estado === "activo" ? (
        <>
          <Bell className="text-success size-4 shrink-0" />
          <p className="min-w-0 flex-1">Avisos activados en este dispositivo: citas nuevas, movidas y canceladas.</p>
          <div className="flex gap-2">
            <Button variant="outline" size="xs" onClick={probar} disabled={ocupado}>Probar</Button>
            <Button variant="ghost" size="xs" onClick={desactivar} disabled={ocupado}>Desactivar</Button>
          </div>
        </>
      ) : estado === "inactivo" ? (
        <>
          <BellOff className="text-muted-foreground size-4 shrink-0" />
          <p className="min-w-0 flex-1">Recibe un aviso en este dispositivo cada vez que se agenda, mueve o cancela una cita.</p>
          <Button variant="brand" size="xs" onClick={activar} disabled={ocupado}>
            {ocupado ? "Activando…" : "Activar avisos"}
          </Button>
        </>
      ) : estado === "bloqueado" ? (
        <>
          <BellOff className="text-muted-foreground size-4 shrink-0" />
          <p className="min-w-0 flex-1">
            Los avisos están bloqueados para el CRM en este dispositivo. Actívalos en los ajustes de notificaciones del
            navegador o del teléfono y vuelve a abrir esta página.
          </p>
        </>
      ) : (
        <>
          <Share className="text-muted-foreground size-4 shrink-0" />
          <p className="min-w-0 flex-1">
            Para recibir avisos en el iPhone, abre el CRM desde su ícono en la pantalla de inicio: en Safari toca
            Compartir → «Agregar a pantalla de inicio» y entra por ahí.
          </p>
        </>
      )}
      {mensaje && <p role="status" className="text-secondary-foreground w-full text-[0.8125rem]">{mensaje}</p>}
    </div>
  );
}
