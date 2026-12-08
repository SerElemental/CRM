import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { como, crearBase } from "./pglite";

let db: PGlite;
let staff: string;
let intruso: string;
let paciente: string;

const uno = async <T,>(sql: string, params: unknown[] = []) =>
  (await db.query<T>(sql, params)).rows[0];

beforeAll(async () => {
  db = await crearBase();
  staff = (await uno<{ id: string }>("insert into auth.users (email) values ('m@x.co') returning id")).id;
  intruso = (await uno<{ id: string }>("insert into auth.users (email) values ('z@x.co') returning id")).id;
  await db.query("insert into public.profiles (id, nombre) values ($1, 'Marcela Salazar')", [staff]);
  paciente = (await uno<{ id: string }>(
    "insert into public.pacientes (nombre_completo, email, pais) values ('Laura Pérez', 'laura@x.co', 'Colombia') returning id",
  )).id;
});

const crear = (inicio: string, fin: string, extra = "") =>
  db.query<{ id: string }>(
    `insert into public.citas (paciente_id, inicio, fin${extra ? ", zona_horaria" : ""})
     values ($1, $2, $3${extra ? ", $4" : ""}) returning id`,
    extra ? [paciente, inicio, fin, extra] : [paciente, inicio, fin],
  );

describe("citas", () => {
  it("guarda la cita con la zona del paciente y la muestra en la agenda con su nombre", async () => {
    await como(db, staff, async () => {
      const { rows } = await crear("2026-12-15T19:00:00Z", "2026-12-15T20:00:00Z", "Europe/Lisbon");
      const fila = await uno<Record<string, unknown>>(
        "select paciente_nombre, paciente_email, zona_horaria, estado, origen, creada_por from public.citas_agenda where id = $1",
        [rows[0].id],
      );
      expect(fila).toEqual({
        paciente_nombre: "Laura Pérez", paciente_email: "laura@x.co", zona_horaria: "Europe/Lisbon",
        estado: "programada", origen: "crm", creada_por: staff,
      });
    });
  });

  it("rechaza una zona horaria inventada y una cita que termina antes de empezar", async () => {
    await como(db, staff, async () => {
      await expect(crear("2026-12-16T15:00:00Z", "2026-12-16T16:00:00Z", "Marte/Olympus")).rejects.toThrow(/Zona horaria/);
      await expect(crear("2026-12-16T15:00:00Z", "2026-12-16T14:00:00Z")).rejects.toThrow();
    });
  });

  it("no deja cruzar dos citas programadas, pero sí ocupar el hueco de una cancelada", async () => {
    await como(db, staff, async () => {
      const a = (await crear("2026-12-17T14:00:00Z", "2026-12-17T15:00:00Z")).rows[0];
      await expect(crear("2026-12-17T14:30:00Z", "2026-12-17T15:30:00Z")).rejects.toThrow(/citas_sin_cruce/);
      // Una a continuación de la otra sí cabe.
      await crear("2026-12-17T15:00:00Z", "2026-12-17T16:00:00Z");

      await db.query("update public.citas set estado = 'cancelada' where id = $1", [a.id]);
      const cancelada = await uno<{ cancelada_en: Date | null }>("select cancelada_en from public.citas where id = $1", [a.id]);
      expect(cancelada.cancelada_en).not.toBeNull();
      await crear("2026-12-17T14:00:00Z", "2026-12-17T15:00:00Z");
    });
  });

  it("al mover una cita se vuelve a enviar el recordatorio", async () => {
    await como(db, staff, async () => {
      const c = (await crear("2026-12-18T14:00:00Z", "2026-12-18T15:00:00Z")).rows[0];
      await db.query("update public.citas set recordatorio_enviado_en = now() where id = $1", [c.id]);
      await db.query("update public.citas set notas = 'Trae el ejercicio' where id = $1", [c.id]);
      const igual = await uno<{ r: Date | null }>("select recordatorio_enviado_en as r from public.citas where id = $1", [c.id]);
      expect(igual.r).not.toBeNull();

      await db.query("update public.citas set inicio = inicio + interval '1 day', fin = fin + interval '1 day' where id = $1", [c.id]);
      const movida = await uno<{ r: Date | null }>("select recordatorio_enviado_en as r from public.citas where id = $1", [c.id]);
      expect(movida.r).toBeNull();
    });
  });

  it("alguien sin perfil activo no ve ni crea citas", async () => {
    await como(db, intruso, async () => {
      const n = await uno<{ n: number }>("select count(*)::int as n from public.citas_agenda");
      expect(n.n).toBe(0);
      await expect(crear("2026-12-20T14:00:00Z", "2026-12-20T15:00:00Z")).rejects.toThrow();
    });
  });
});
