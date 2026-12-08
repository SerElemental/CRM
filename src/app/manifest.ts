import type { MetadataRoute } from "next";

/**
 * Hace del CRM una app instalable («Agregar a pantalla de inicio»). En el iPhone,
 * las notificaciones push solo llegan si el CRM se abrió desde ese ícono.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ser Elemental · CRM",
    short_name: "Ser Elemental",
    description: "CRM del consultorio Ser Elemental.",
    start_url: "/inicio",
    scope: "/",
    display: "standalone",
    background_color: "#fbf8f6",
    theme_color: "#fbf8f6",
    lang: "es",
    icons: [
      { src: "/iconos/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/iconos/icono-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
