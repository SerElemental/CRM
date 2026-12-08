import { type NextRequest } from "next/server";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * Un archivo de la herramienta: `GET /herramientas/<id>/archivos/<archivo>`
 * (con `?descargar=1` lo baja en vez de abrirlo). Los archivos son privados; la
 * app comprueba la sesión y redirige a un enlace de Supabase que caduca en un minuto.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string; archivo: string }> }) {
  const profile = await getProfile();
  if (!profile?.activo) return new Response("Sin acceso.", { status: 401 });

  const { id, archivo } = await params;
  const supabase = await createClient();
  const { data: a } = await supabase
    .from("herramienta_archivos").select("ruta, nombre").eq("id", archivo).eq("herramienta_id", id).maybeSingle();
  if (!a) return new Response("El archivo no existe.", { status: 404 });

  const descargar = request.nextUrl.searchParams.get("descargar") === "1";
  const { data: firmado } = await supabase.storage
    .from("herramientas").createSignedUrl(a.ruta, 60, descargar ? { download: a.nombre } : undefined);
  if (!firmado?.signedUrl) return new Response("No se pudo abrir el archivo.", { status: 502 });

  return new Response(null, {
    status: 307,
    headers: { Location: firmado.signedUrl, "Cache-Control": "private, no-store" },
  });
}
