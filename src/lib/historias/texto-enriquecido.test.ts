import { describe, expect, it } from "vitest";
import { aTexto, analizar, deTexto, escribir, textoPlano, type Bloque, type Marca, type Tramo } from "./texto-enriquecido";

const p = (...tramos: Tramo[]): Bloque => ({ tipo: "parrafo", tramos });
const t = (texto: string, ...marcas: Marca[]): Tramo => ({ texto, marcas });

describe("texto con formato de las notas", () => {
  it("lee el texto plano de antes igual que antes: una línea, un párrafo", () => {
    expect(analizar("Se revisa la tarea.\n\nC++ y 3 * 4 = 12\nNombre: ______")).toEqual([
      p(t("Se revisa la tarea.")), p(), p(t("C++ y 3 * 4 = 12")), p(t("Nombre: ______")),
    ]);
  });

  it("lee negrita, cursiva y subrayado, también anidados", () => {
    expect(analizar("Hoy **muy _bien_** y ++claro++.")).toEqual([
      p(t("Hoy "), t("muy ", "negrita"), t("bien", "negrita", "cursiva"), t(" y "), t("claro", "subrayado"), t(".")),
    ]);
  });

  it("lee viñetas, listas numeradas y niveles de sangría", () => {
    expect(analizar("Tareas:\n- leer\n  1. cap. 1\n  2. cap. 2\n- escribir\n• dibujar\nFin")).toEqual([
      p(t("Tareas:")),
      {
        tipo: "lista", ordenada: false, inicio: 1, items: [
          [p(t("leer")), { tipo: "lista", ordenada: true, inicio: 1, items: [[p(t("cap. 1"))], [p(t("cap. 2"))]] }],
          [p(t("escribir"))],
          [p(t("dibujar"))],
        ],
      },
      p(t("Fin")),
    ]);
  });

  it("escapa lo que se leería como formato", () => {
    const bloques = [p(t("- no es viñeta")), p(t("1. tampoco")), p(t("a*b_c+d \\ e"))];
    const texto = escribir(bloques);
    expect(texto).toBe("\\- no es viñeta\n1\\. tampoco\na\\*b\\_c\\+d \\\\ e");
    expect(analizar(texto)).toEqual(bloques);
  });

  it("ida y vuelta con el editor sin perder nada", () => {
    const doc = {
      type: "doc",
      content: [
        { type: "paragraph", content: [
          { type: "text", text: "Hoy " },
          { type: "text", text: "trabajamos ", marks: [{ type: "bold" }] },
          { type: "text", text: "el duelo", marks: [{ type: "bold" }, { type: "italic" }] },
          { type: "text", text: " y ", marks: [{ type: "italic" }] },
          { type: "text", text: "la rabia", marks: [{ type: "underline" }, { type: "italic" }] },
        ] },
        { type: "paragraph" },
        { type: "orderedList", attrs: { start: 3 }, content: [
          { type: "listItem", content: [
            { type: "paragraph", content: [{ type: "text", text: "uno" }, { type: "hardBreak" }, { type: "text", text: "sigue" }] },
            { type: "bulletList", content: [
              { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "- dentro", marks: [{ type: "bold" }] }] }] },
            ] },
          ] },
          { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "dos" }] }] },
        ] },
      ],
    };
    const texto = aTexto(doc);
    expect(texto).toBe("Hoy **trabajamos _el duelo_**_ y ++la rabia++_\n\n3. uno\n  sigue\n  - **- dentro**\n4. dos");
    expect(aTexto(deTexto(texto))).toBe(texto);
  });

  it("ida y vuelta con combinaciones al azar de marcas", () => {
    const marcas: Marca[] = ["negrita", "cursiva", "subrayado"];
    let semilla = 7;
    const azar = (n: number) => (semilla = (semilla * 48271) % 2147483647) % n;
    for (let vuelta = 0; vuelta < 300; vuelta++) {
      const tramos = Array.from({ length: 1 + azar(6) }, () =>
        t(["a", "b c", " ", "x_y", "**", "1.", "-"][azar(7)], ...marcas.filter(() => azar(2))));
      const texto = escribir([p(...tramos)]);
      expect(textoPlano(texto)).toBe(tramos.map((x) => x.texto).join(""));
      expect(escribir(analizar(texto))).toBe(texto);
    }
  });

  it("da el texto sin marcas para buscar", () => {
    expect(textoPlano("**Hola** _mundo_\n- uno\n- ++dos++")).toBe("Hola mundo\nuno\ndos");
  });

  it("un documento vacío del editor es un texto vacío", () => {
    expect(aTexto(deTexto(""))).toBe("");
    expect(deTexto("")).toEqual({ type: "doc", content: [{ type: "paragraph" }] });
  });
});
