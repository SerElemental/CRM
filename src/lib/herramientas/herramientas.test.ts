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

describe("vista previa de un artículo web", () => {
  it("toma la imagen de og:image y completa la dirección relativa", async () => {
    const { buscarImagen } = await import("./vista-previa");
    const html = `<html><head>
      <meta name="twitter:image" content="https://x.co/tw.jpg">
      <meta content="/img/portada.jpg?a=1&amp;b=2" property="og:image" />
    </head></html>`;
    expect(buscarImagen(html, "https://revista.co/articulo/amor")).toBe("https://revista.co/img/portada.jpg?a=1&b=2");
    expect(buscarImagen("<meta name='twitter:image' content='https://x.co/tw.jpg'>", "https://a.co")).toBe("https://x.co/tw.jpg");
    expect(buscarImagen("<html><title>Sin imagen</title></html>", "https://a.co")).toBeNull();
  });
});
