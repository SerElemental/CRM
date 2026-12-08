import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { como, crearBase } from "./pglite";

let db: PGlite;
let staff: string;
let intruso: string;

const uno = async <T,>(sql: string, params: unknown[] = []) =>
  (await db.query<T>(sql, params)).rows[0];

beforeAll(async () => {
  db = await crearBase();
  staff = (await uno<{ id: string }>("insert into auth.users (email) values ('m@x.co') returning id")).id;
  intruso = (await uno<{ id: string }>("insert into auth.users (email) values ('z@x.co') returning id")).id;
  await db.query("insert into public.profiles (id, nombre) values ($1, 'Marcela Salazar')", [staff]);
});

describe("herramientas", () => {
  it("crea una herramienta, la busca sin tildes y cuenta archivos y extractos en el listado", async () => {
    await como(db, staff, async () => {
      const h = await uno<{ id: string; creada_por: string }>(
        `insert into public.herramientas (titulo, autores, tipo, ubicacion, estado, contenido)
         values ('  Cerebro Mental ', '{Borja Vilaseca}', 'Vídeo', 'https://youtu.be/abc', 'finalizado', 'Preguntas para el paciente:')
         returning id, creada_por`,
      );
      expect(h.creada_por).toBe(staff);

      await db.query(
        "insert into public.herramienta_archivos (herramienta_id, nombre, ruta, tipo, tamano) values ($1, 'Texto.pdf', $2, 'application/pdf', 1200)",
        [h.id, `${h.id}/uno.pdf`],
      );
      await db.query(
        "insert into public.herramienta_extractos (herramienta_id, titulo, posicion) values ($1, 'Preguntas para reflexionar', 'p. 4')",
        [h.id],
      );

      const fila = await uno<Record<string, unknown>>(
        "select titulo, archivos_total, extractos_total, tiene_contenido from public.herramientas_listado where busqueda like '%cerebro%vilaseca%video%'",
      );
      expect(fila).toEqual({ titulo: "Cerebro Mental", archivos_total: 1, extractos_total: 1, tiene_contenido: true });
    });
  });

  it("rechaza un enlace que no es web y un archivo fuera de la carpeta de su herramienta", async () => {
    await como(db, staff, async () => {
      await expect(
        db.query("insert into public.herramientas (titulo, ubicacion) values ('X', 'javascript:alert(1)')"),
      ).rejects.toThrow();
      const h = await uno<{ id: string }>("insert into public.herramientas (titulo) values ('Otra') returning id");
      await expect(
        db.query(
          "insert into public.herramienta_archivos (herramienta_id, nombre, ruta) values ($1, 'a', 'otra-carpeta/a.pdf')",
          [h.id],
        ),
      ).rejects.toThrow();
    });
  });

  it("al eliminar una herramienta se van sus archivos y extractos", async () => {
    await como(db, staff, async () => {
      const h = await uno<{ id: string }>("insert into public.herramientas (titulo) values ('Para borrar') returning id");
      await db.query("insert into public.herramienta_extractos (herramienta_id, titulo) values ($1, 'E')", [h.id]);
      await db.query(
        "insert into public.herramienta_archivos (herramienta_id, nombre, ruta) values ($1, 'a', $2)",
        [h.id, `${h.id}/a.pdf`],
      );
      await db.query("delete from public.herramientas where id = $1", [h.id]);
      const quedan = await uno<{ n: number }>(
        `select (select count(*) from public.herramienta_extractos where herramienta_id = $1)
              + (select count(*) from public.herramienta_archivos where herramienta_id = $1) as n`,
        [h.id],
      );
      expect(Number(quedan.n)).toBe(0);
    });
  });

  it("alguien sin perfil activo no ve ni crea herramientas", async () => {
    await como(db, intruso, async () => {
      const n = await uno<{ n: number }>("select count(*)::int as n from public.herramientas_listado");
      expect(n.n).toBe(0);
      await expect(db.query("insert into public.herramientas (titulo) values ('Intruso')")).rejects.toThrow();
    });
  });

  it("clasifica por temas: filtra, cuenta por tema y los encuentra en la búsqueda", async () => {
    await como(db, staff, async () => {
      await db.query("insert into public.herramientas (titulo, temas) values ('Carta al ser querido', '{Duelo}')");
      await db.query("insert into public.herramientas (titulo, temas) values ('Respiración 4-7-8', '{Ansiedad,Depresión}')");
      await db.query("insert into public.herramientas (titulo, temas) values ('Diario de emociones', '{Ansiedad}')");

      const ansiedad = (await db.query<{ titulo: string }>(
        "select titulo from public.herramientas_listado where temas @> '{Ansiedad}' order by titulo",
      )).rows.map((r) => r.titulo);
      expect(ansiedad).toEqual(["Diario de emociones", "Respiración 4-7-8"]);

      const temas = (await db.query<{ tema: string; total: number }>(
        "select tema, total from public.herramientas_temas order by tema",
      )).rows;
      expect(temas).toEqual([
        { tema: "Ansiedad", total: 2 }, { tema: "Depresión", total: 1 }, { tema: "Duelo", total: 1 },
      ]);

      const porTema = await uno<{ titulo: string }>(
        "select titulo from public.herramientas_listado where busqueda like '%depresion%'",
      );
      expect(porTema.titulo).toBe("Respiración 4-7-8");
    });
  });

  it("la portada va dentro de la carpeta de su herramienta y siempre con su origen", async () => {
    await como(db, staff, async () => {
      const h = await uno<{ id: string }>("insert into public.herramientas (titulo) values ('Con portada') returning id");
      await db.query(
        "update public.herramientas set portada_ruta = $2, portada_origen = 'enlace' where id = $1",
        [h.id, `${h.id}/portada-1.jpg`],
      );
      const fila = await uno<{ portada_ruta: string }>(
        "select portada_ruta from public.herramientas_listado where id = $1", [h.id],
      );
      expect(fila.portada_ruta).toBe(`${h.id}/portada-1.jpg`);
      await expect(
        db.query("update public.herramientas set portada_ruta = 'otra/x.jpg' where id = $1", [h.id]),
      ).rejects.toThrow();
      await expect(
        db.query("update public.herramientas set portada_origen = null where id = $1", [h.id]),
      ).rejects.toThrow();
    });
  });

  it("el rol anónimo no tiene acceso", async () => {
    await db.exec("set role anon");
    try {
      await expect(db.query("select * from public.herramientas")).rejects.toThrow();
      await expect(db.query("select * from public.herramientas_listado")).rejects.toThrow();
      await expect(db.query("select * from public.herramientas_temas")).rejects.toThrow();
    } finally {
      await db.exec("reset role");
    }
  });
});
