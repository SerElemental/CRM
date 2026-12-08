import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { como, crearBase } from "./pglite";

let db: PGlite;
let marcela: string;
let laura: string;
let intruso: string;

const uno = async <T,>(sql: string, params: unknown[] = []) =>
  (await db.query<T>(sql, params)).rows[0];

const suscribir = (endpoint: string) =>
  db.query(
    "insert into public.suscripciones_push (endpoint, p256dh, auth, dispositivo) values ($1, 'clave', 'secreto', 'iPhone')",
    [endpoint],
  );

beforeAll(async () => {
  db = await crearBase();
  marcela = (await uno<{ id: string }>("insert into auth.users (email) values ('m@x.co') returning id")).id;
  laura = (await uno<{ id: string }>("insert into auth.users (email) values ('l@x.co') returning id")).id;
  intruso = (await uno<{ id: string }>("insert into auth.users (email) values ('z@x.co') returning id")).id;
  await db.query("insert into public.profiles (id, nombre) values ($1, 'Marcela'), ($2, 'Laura')", [marcela, laura]);
  await como(db, marcela, () => suscribir("https://web.push.apple.com/marcela"));
  await como(db, laura, () => suscribir("https://fcm.googleapis.com/laura"));
});

describe("suscripciones push", () => {
  it("cada quien ve solo sus dispositivos", async () => {
    await como(db, marcela, async () => {
      const { rows } = await db.query<{ endpoint: string; perfil_id: string }>(
        "select endpoint, perfil_id from public.suscripciones_push",
      );
      expect(rows).toEqual([{ endpoint: "https://web.push.apple.com/marcela", perfil_id: marcela }]);
    });
  });

  it("el aviso va a los dispositivos del resto del equipo, no a los de quien hizo el cambio", async () => {
    const destinos = await como(db, laura, async () =>
      (await db.query<{ endpoint: string }>("select endpoint from public.suscripciones_push_destino()")).rows,
    );
    expect(destinos).toEqual([{ endpoint: "https://web.push.apple.com/marcela" }]);
  });

  it("rechaza una dirección que no es https y no se puede inscribir a nombre de otro", async () => {
    await como(db, marcela, async () => {
      await expect(suscribir("http://inseguro.example/x")).rejects.toThrow();
      await expect(
        db.query(
          "insert into public.suscripciones_push (perfil_id, endpoint, p256dh, auth) values ($1, 'https://x.co/otro', 'a', 'b')",
          [laura],
        ),
      ).rejects.toThrow();
    });
  });

  it("alguien sin perfil activo no ve destinos ni borra suscripciones", async () => {
    await como(db, intruso, async () => {
      const { rows } = await db.query("select * from public.suscripciones_push_destino()");
      expect(rows).toHaveLength(0);
      await db.query("select public.eliminar_suscripcion_push('https://web.push.apple.com/marcela')");
    });
    const sigue = await uno<{ n: number }>("select count(*)::int as n from public.suscripciones_push");
    expect(sigue.n).toBe(2);
  });

  it("el equipo puede borrar un dispositivo que el servicio de push dio por muerto", async () => {
    await como(db, laura, () => db.query("select public.eliminar_suscripcion_push('https://web.push.apple.com/marcela')"));
    const quedan = await uno<{ n: number }>("select count(*)::int as n from public.suscripciones_push");
    expect(quedan.n).toBe(1);
  });
});
