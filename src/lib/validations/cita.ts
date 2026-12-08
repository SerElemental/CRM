import { z } from "zod";
import { esZonaValida } from "@/lib/citas";

const vacioANull = (v: unknown) => (v === "" || v == null ? null : v);

/**
 * Formulario de cita. La fecha y la hora son las de Marcela (hora del Este de
 * EE. UU.); la zona horaria es la del paciente, para escribirle en su hora.
 */
export const citaSchema = z.object({
  id: z.preprocess(vacioANull, z.uuid().nullable()),
  paciente_id: z.uuid("Elige un paciente."),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige la fecha."),
  hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Elige la hora."),
  duracion: z.coerce.number().int().min(15, "Mínimo 15 minutos.").max(480, "Máximo 8 horas."),
  zona_horaria: z.string().refine(esZonaValida, "Zona horaria desconocida."),
  notas: z.preprocess(
    (v) => (typeof v === "string" ? v.trim() || null : null),
    z.string().max(2000, "La nota es muy larga.").nullable(),
  ),
});

export type CitaFormulario = z.infer<typeof citaSchema>;
