import { describe, expect, it } from "vitest";
import {
  esZonaValida, formatearHora, instanteEnZona, lunesDe, nombreZona, partesEnZona, zonaPorPais,
} from "./citas";

describe("horas en zonas horarias", () => {
  it("convierte la hora de Marcela a UTC con y sin horario de verano", () => {
    // Diciembre: Este de EE. UU. = UTC−5. Julio: UTC−4.
    expect(instanteEnZona("2026-12-15", "09:00", "America/New_York").toISOString()).toBe("2026-12-15T14:00:00.000Z");
    expect(instanteEnZona("2026-07-15", "09:00", "America/New_York").toISOString()).toBe("2026-07-15T13:00:00.000Z");
    // Colombia no cambia de hora.
    expect(instanteEnZona("2026-07-15", "09:00", "America/Bogota").toISOString()).toBe("2026-07-15T14:00:00.000Z");
    // Sídney va adelante: su 9:00 del 16 es el 15 en UTC.
    expect(instanteEnZona("2026-12-16", "09:00", "Australia/Sydney").toISOString()).toBe("2026-12-15T22:00:00.000Z");
  });

  it("la misma cita se lee distinto en cada país", () => {
    const cita = instanteEnZona("2026-12-15", "15:00", "America/New_York");
    expect(partesEnZona(cita, "America/Bogota")).toMatchObject({ fecha: "2026-12-15", hora: "15:00" });
    expect(partesEnZona(cita, "Europe/Lisbon")).toMatchObject({ fecha: "2026-12-15", hora: "20:00" });
    expect(partesEnZona(cita, "Australia/Sydney")).toMatchObject({ fecha: "2026-12-16", hora: "07:00" });
    expect(formatearHora(cita, "America/Bogota")).toMatch(/^3:00\sp/);
  });

  it("los días del cambio de hora no se corren", () => {
    // 8 de marzo de 2026: en EE. UU. el reloj salta de 2:00 a 3:00.
    expect(instanteEnZona("2026-03-08", "10:00", "America/New_York").toISOString()).toBe("2026-03-08T14:00:00.000Z");
    expect(instanteEnZona("2026-03-07", "10:00", "America/New_York").toISOString()).toBe("2026-03-07T15:00:00.000Z");
    // 1 de noviembre de 2026: vuelve de 2:00 a 1:00.
    expect(instanteEnZona("2026-11-01", "10:00", "America/New_York").toISOString()).toBe("2026-11-01T15:00:00.000Z");
  });

  it("adivina la zona por el país y valida zonas", () => {
    expect(zonaPorPais("Colombia")).toBe("America/Bogota");
    expect(zonaPorPais("Estados Unidos")).toBe("America/New_York");
    expect(zonaPorPais("España")).toBe("Europe/Madrid");
    expect(zonaPorPais("Costa Rica")).toBe("America/Costa_Rica");
    expect(zonaPorPais(null)).toBe("America/Bogota");
    expect(esZonaValida("Europe/Lisbon")).toBe(true);
    expect(esZonaValida("Marte/Olympus")).toBe(false);
    expect(nombreZona("America/Bogota")).toBe("Bogotá");
    expect(nombreZona("America/New_York")).toBe("Este EE. UU.");
    expect(nombreZona("Asia/Kuala_Lumpur")).toBe("Kuala Lumpur");
  });

  it("encuentra el lunes de la semana", () => {
    expect(lunesDe("2026-12-08")).toBe("2026-12-07"); // martes
    expect(lunesDe("2026-12-13")).toBe("2026-12-07"); // domingo
    expect(lunesDe("2026-12-07")).toBe("2026-12-07");
  });
});
