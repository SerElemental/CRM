/**
 * La imagen de vista previa de una página web: la que se ve al compartir el
 * enlace por WhatsApp (`og:image`). Solo en el servidor.
 *
 * Se pide la página como lo haría un navegador, se lee la etiqueta y se baja la
 * imagen, con límites de tiempo y de tamaño. No se visitan direcciones de la
 * red interna (localhost, 10.x, 192.168.x…).
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const TIEMPO_MS = 8000;
const MAX_HTML = 1_500_000;
export const MAX_IMAGEN = 5 * 1024 * 1024;
const TIPOS_IMAGEN: Record<string, string> = {
  "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
};
const AGENTE = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";

function ipPrivada(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return ipPrivada(v.slice(7));
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

/** Solo http(s) hacia internet: nada de la red interna. */
async function esPublica(url: URL): Promise<boolean> {
  if (!/^https?:$/.test(url.protocol)) return false;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return false;
  try {
    const direcciones = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    return direcciones.length > 0 && direcciones.every((d) => !ipPrivada(d.address));
  } catch {
    return false;
  }
}

/** Pide una URL siguiendo hasta 4 redirecciones, revisando cada salto. */
async function pedir(url: string, acepta: string): Promise<Response | null> {
  let actual = new URL(url);
  for (let salto = 0; salto < 5; salto++) {
    if (!(await esPublica(actual))) return null;
    const r = await fetch(actual, {
      redirect: "manual",
      headers: { "User-Agent": AGENTE, Accept: acepta, "Accept-Language": "es-CO,es;q=0.9,en;q=0.7" },
      signal: AbortSignal.timeout(TIEMPO_MS),
    });
    const destino = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && destino) {
      actual = new URL(destino, actual);
      continue;
    }
    return r.ok ? r : null;
  }
  return null;
}

/** Lee el cuerpo hasta `max` bytes (si es más grande, devuelve null). */
async function leer(r: Response, max: number): Promise<Uint8Array | null> {
  const largo = Number(r.headers.get("content-length") ?? 0);
  if (largo > max) return null;
  const lector = r.body?.getReader();
  if (!lector) return null;
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.length;
    if (total > max) {
      await lector.cancel();
      return null;
    }
    partes.push(value);
  }
  const todo = new Uint8Array(total);
  let i = 0;
  for (const p of partes) { todo.set(p, i); i += p.length; }
  return todo;
}

const decodificar = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&#x2F;/gi, "/").trim();

/** La dirección de la imagen de vista previa dentro del HTML, o null. Exportada para las pruebas. */
export function buscarImagen(html: string, base: string): string | null {
  const cabeza = html.slice(0, 400_000);
  const metas = cabeza.match(/<meta\b[^>]*>/gi) ?? [];
  const valor = (etiqueta: string, atributo: string) => {
    const m = etiqueta.match(new RegExp(`\\b${atributo}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
    return m ? (m[2] ?? m[3] ?? m[4] ?? "") : null;
  };
  const prioridad = ["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"];
  let mejor: { rango: number; url: string } | null = null;
  for (const m of metas) {
    const clave = (valor(m, "property") ?? valor(m, "name") ?? "").toLowerCase();
    const rango = prioridad.indexOf(clave);
    const contenido = valor(m, "content");
    if (rango >= 0 && contenido && (!mejor || rango < mejor.rango)) mejor = { rango, url: decodificar(contenido) };
  }
  let url = mejor?.url;
  if (!url) {
    const enlace = cabeza.match(/<link\b[^>]*rel\s*=\s*["']image_src["'][^>]*>/i)?.[0];
    url = enlace ? decodificar(valor(enlace, "href") ?? "") : undefined;
  }
  if (!url) return null;
  try {
    return new URL(url, base).toString();
  } catch {
    return null;
  }
}

/** La imagen de vista previa de `url` (bytes y extensión), o null si la página no tiene o no se pudo bajar. */
export async function imagenDeVistaPrevia(url: string): Promise<{ datos: Uint8Array; tipo: string; extension: string } | null> {
  try {
    const pagina = await pedir(url, "text/html,application/xhtml+xml");
    if (!pagina || !(pagina.headers.get("content-type") ?? "").includes("html")) return null;
    const html = await leer(pagina, MAX_HTML);
    if (!html) return null;
    const direccion = buscarImagen(new TextDecoder().decode(html), pagina.url || url);
    if (!direccion) return null;

    const imagen = await pedir(direccion, "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8");
    if (!imagen) return null;
    const tipo = (imagen.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const extension = TIPOS_IMAGEN[tipo];
    if (!extension) return null;
    const datos = await leer(imagen, MAX_IMAGEN);
    return datos && datos.length > 0 ? { datos, tipo: tipo === "image/jpg" ? "image/jpeg" : tipo, extension } : null;
  } catch {
    return null;
  }
}
