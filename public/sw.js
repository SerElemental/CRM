// Service worker del CRM: solo muestra las notificaciones push (no guarda nada en caché).

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let datos;
  try {
    datos = event.data.json();
  } catch {
    datos = { titulo: "Ser Elemental", cuerpo: event.data.text() };
  }
  event.waitUntil(
    self.registration.showNotification(datos.titulo || "Ser Elemental", {
      body: datos.cuerpo || "",
      icon: "/iconos/icono-192.png",
      badge: "/iconos/icono-192.png",
      tag: datos.etiqueta || undefined,
      data: { url: datos.url || "/agenda" },
    }),
  );
});

// Al tocar la notificación: si el CRM ya está abierto, lo trae al frente en esa página.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destino = new URL(event.notification.data?.url || "/agenda", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
      for (const v of ventanas) {
        if (new URL(v.url).origin === self.location.origin && "focus" in v) {
          return v.navigate(destino).then((w) => (w ?? v).focus());
        }
      }
      return self.clients.openWindow(destino);
    }),
  );
});
