import { describe, expect, it } from "vitest";
import { claseArchivo, enlaceCorto, idYoutube, normalizarEnlace } from ".";

describe("herramientas", () => {
  it("reconoce los enlaces de YouTube", () => {
    expect(idYoutube("https://youtu.be/3GZabcsQ7Vkg")).toBe("3GZabcsQ7Vkg");
    expect(idYoutube("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10")).toBe("dQw4w9WgXcQ");
    expect(idYoutube("https://m.youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(idYoutube("https://vimeo.com/123")).toBeNull();
    expect(idYoutube(null)).toBeNull();
  });

  it("completa el enlace y rechaza lo que no es web", () => {
    expect(normalizarEnlace("youtu.be/abc")).toBe("https://youtu.be/abc");
    expect(normalizarEnlace("  ")).toBeNull();
    expect(normalizarEnlace("javascript:alert(1)")).toBe(false);
    expect(normalizarEnlace("hola")).toBe(false);
  });

  it("acorta el enlace como Notion", () => {
    expect(enlaceCorto("https://youtu.be/3GZabcsQ7Vkg")).toBe("youtu.be/3GZ…sQ7Vkg");
    expect(enlaceCorto("https://www.ted.com/x")).toBe("ted.com/x");
  });

  it("solo admite documentos, imágenes y audio", () => {
    expect(claseArchivo("Texto AMOR CIEGO.PDF")).toBe("PDF");
    expect(claseArchivo("guia.docx")).toBe("Word");
    expect(claseArchivo("script.exe")).toBeNull();
  });
});
