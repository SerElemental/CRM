import { describe, expect, it } from "vitest";
import { avisoDeCita } from "./avisos";

describe("avisos de citas", () => {
  it("escribe la cita en la hora de Marcela y abre la semana de la cita", () => {
    // 15:00 UTC del 11 de enero de 2027 = 10:00 a. m. en Carolina del Sur.
    const a = avisoDeCita("nueva", { id: "c1", inicio: "2027-01-11T15:00:00Z", paciente_nombre: "Adrián Marmolejo" });
    expect(a.titulo).toBe("Nueva cita");
    expect(a.cuerpo).toMatch(/^Adrián Marmolejo · lunes, 11 de enero, 10:00\sa/);
    expect(a.url).toBe("/agenda?semana=2027-01-11");
    expect(a.etiqueta).toBe("cita-c1");
  });

  it("una cita a las 11 p. m. de Marcela de un domingo es de esa semana, no de la siguiente", () => {
    // 04:00 UTC del lunes 18 = domingo 17 a las 11 p. m. en Carolina del Sur.
    const a = avisoDeCita("cancelada", { id: "c2", inicio: "2027-01-18T04:00:00Z", paciente_nombre: "Ana" });
    expect(a.titulo).toBe("Cita cancelada");
    expect(a.url).toBe("/agenda?semana=2027-01-11");
  });
});
