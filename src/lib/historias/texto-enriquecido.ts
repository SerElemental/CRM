/**
 * Texto con formato de las notas de sesión.
 *
 * Se guarda como texto, en `historia_notas.campos`, con unas pocas marcas:
 *
 *   **negrita**   _cursiva_   ++subrayado++
 *   - viñeta            (dos espacios más por cada nivel de sangría)
 *   1. lista numerada
 *
 * Cada línea es un párrafo. Así las notas que ya estaban escritas (texto
 * plano) se leen igual que antes, sin migrar nada, y una línea que empezaba
 * por «- » o «• » pasa a verse como viñeta. Para escribir uno de esos signos
 * tal cual, va precedido de «\».
 *
 * El editor (TipTap) trabaja con su propio JSON: `deTexto` y `aTexto`
 * convierten en los dos sentidos. Las vistas y el PDF usan `analizar`.
 */

export type Marca = "negrita" | "cursiva" | "subrayado";
export type Tramo = { texto: string; marcas: Marca[] };
export type Bloque =
  | { tipo: "parrafo"; tramos: Tramo[] }
  | { tipo: "lista"; ordenada: boolean; inicio: number; items: Bloque[][] };

const DELIMITADORES: [string, Marca][] = [["**", "negrita"], ["++", "subrayado"], ["_", "cursiva"]];
const ESCAPABLES = new Set(["\\", "*", "_", "+", "-", ".", ")", "•"]);
const VINETA = /^( *)([-•*]|(\d{1,4})[.)]) (.*)$/;
// ── Leer ──────────────────────────────────────────────────────────────────

/**
 * Dónde cierra `delim` a partir de `desde` (sin contar lo escapado), o -1.
 * Ni la apertura ni el cierre pueden ir pegados a otro signo igual: así una
 * línea para rellenar («______») se queda como está.
 */
function buscarCierre(s: string, desde: number, delim: string): number {
  for (let k = desde + 1; k <= s.length - delim.length; k++) {
    if (s[k] === "\\" && ESCAPABLES.has(s[k + 1])) { k++; continue; }
    if (s.startsWith(delim, k) && s[k + delim.length] !== delim[0]) return k;
  }
  return -1;
}

function analizarLinea(s: string, marcas: Marca[] = []): Tramo[] {
  const tramos: Tramo[] = [];
  let suelto = "";
  let previo = ""; // el último signo leído tal cual (no escapado)
  const soltar = () => {
    if (suelto) tramos.push({ texto: suelto, marcas });
    suelto = "";
  };
  for (let i = 0; i < s.length;) {
    if (s[i] === "\\" && ESCAPABLES.has(s[i + 1])) {
      suelto += s[i + 1];
      previo = "";
      i += 2;
      continue;
    }
    let abierto = false;
    for (const [delim, marca] of DELIMITADORES) {
      if (marcas.includes(marca) || !s.startsWith(delim, i)) continue;
      const siguiente = s[i + delim.length];
      if (siguiente === undefined || siguiente === delim[0] || previo === delim[0]) continue;
      const cierre = buscarCierre(s, i + delim.length, delim);
      if (cierre < 0) continue;
      soltar();
      tramos.push(...analizarLinea(s.slice(i + delim.length, cierre), [...marcas, marca]));
      i = cierre + delim.length;
      previo = "";
      abierto = true;
      break;
    }
    if (!abierto) {
      previo = s[i];
      suelto += s[i++];
    }
  }
  soltar();
  return tramos;
}

type Lista = Extract<Bloque, { tipo: "lista" }>;

/** El texto guardado, en bloques (párrafos y listas). */
export function analizar(texto: string): Bloque[] {
  const raiz: Bloque[] = [];
  // Listas abiertas, de la más externa a la más interna.
  let pila: { lista: Lista; nivel: number }[] = [];

  for (const linea of texto.replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n")) {
    const m = VINETA.exec(linea);
    const sangria = linea.length - linea.trimStart().length;

    if (m) {
      const ordenada = m[3] !== undefined;
      const nivel = Math.min(Math.floor(m[1].length / 2), pila.length);
      pila = pila.filter((p) => p.nivel < nivel || (p.nivel === nivel && p.lista.ordenada === ordenada));
      const arriba = pila.at(-1);
      if (arriba?.nivel === nivel) {
        arriba.lista.items.push([parrafo(m[4])]);
        continue;
      }
      const lista: Lista = { tipo: "lista", ordenada, inicio: ordenada ? Number(m[3]) : 1, items: [[parrafo(m[4])]] };
      (arriba ? arriba.lista.items.at(-1)! : raiz).push(lista);
      pila.push({ lista, nivel: arriba ? arriba.nivel + 1 : 0 });
      continue;
    }

    // Línea con sangría debajo de una viñeta: otro párrafo de esa misma viñeta.
    if (pila.length && linea.trim() && sangria >= 2) {
      pila = pila.filter((p) => (p.nivel + 1) * 2 <= sangria);
      const dueña = pila.at(-1);
      if (dueña) {
        dueña.lista.items.at(-1)!.push(parrafo(linea.trimStart()));
        continue;
      }
    }

    pila = [];
    raiz.push(parrafo(linea));
  }
  return raiz;
}

const parrafo = (linea: string): Bloque => ({ tipo: "parrafo", tramos: analizarLinea(linea) });

/** El texto sin marcas, para buscar y para comprobar si un campo está vacío. */
export function textoPlano(texto: string): string {
  const plano = (bloques: Bloque[]): string[] =>
    bloques.flatMap((b) =>
      b.tipo === "parrafo" ? [b.tramos.map((t) => t.texto).join("")] : b.items.flatMap((item) => plano(item)),
    );
  return plano(analizar(texto)).join("\n");
}

// ── Escribir ──────────────────────────────────────────────────────────────

const escapar = (s: string) => s.replace(/[\\*_+]/g, (c) => `\\${c}`);
const ABRE: Record<Marca, string> = { negrita: "**", subrayado: "++", cursiva: "_" };
const ORDEN: Marca[] = ["negrita", "subrayado", "cursiva"];

/**
 * Abre y cierra las marcas a medida que cambian, como una pila: «**a _b_**»
 * y no «**a****_b_**», que no se podría volver a leer.
 */
function escribirTramos(tramos: Tramo[]): string {
  let salida = "";
  const pila: Marca[] = [];
  for (const { texto, marcas } of tramos) {
    if (!texto) continue;
    let quedan = 0;
    while (quedan < pila.length && marcas.includes(pila[quedan])) quedan++;
    salida += pila.splice(quedan).reverse().map((m) => ABRE[m]).join("");
    const nuevas = ORDEN.filter((m) => marcas.includes(m) && !pila.includes(m));
    salida += nuevas.map((m) => ABRE[m]).join("");
    pila.push(...nuevas);
    salida += escapar(texto);
  }
  return salida + pila.reverse().map((m) => ABRE[m]).join("");
}

/** Un párrafo que, escrito tal cual, se leería como viñeta, se escapa. */
function escaparInicio(linea: string): string {
  return linea
    .replace(/^( *)([-•]) /, "$1\\$2 ")
    .replace(/^( *)(\d{1,4})([.)]) /, "$1$2\\$3 ");
}

function escribirBloques(bloques: Bloque[], sangria: string): string[] {
  return bloques.flatMap((b) => {
    if (b.tipo === "parrafo") {
      const linea = escaparInicio(escribirTramos(b.tramos));
      return [linea ? sangria + linea : ""];
    }
    return b.items.flatMap((item, i) => {
      const signo = b.ordenada ? `${b.inicio + i}. ` : "- ";
      const [primero, ...resto] = item;
      const cabeza = primero?.tipo === "parrafo" ? escribirTramos(primero.tramos) : "";
      return [
        sangria + signo + cabeza,
        ...escribirBloques(primero?.tipo === "parrafo" ? resto : item, `${sangria}  `).filter(Boolean),
      ];
    });
  });
}

/** Los bloques, como texto para guardar. */
export function escribir(bloques: Bloque[]): string {
  return escribirBloques(bloques, "").join("\n").replace(/\n+$/, "");
}

// ── Editor (JSON de TipTap) ───────────────────────────────────────────────

export type NodoEditor = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: NodoEditor[];
  text?: string;
  marks?: { type: string }[];
};

const MARCA_EDITOR: Record<Marca, string> = { negrita: "bold", cursiva: "italic", subrayado: "underline" };
const MARCA_DE_EDITOR: Record<string, Marca> = { bold: "negrita", italic: "cursiva", underline: "subrayado" };

function aNodos(bloques: Bloque[]): NodoEditor[] {
  return bloques.map((b) => {
    if (b.tipo === "parrafo") {
      const content = b.tramos.map((t) => ({
        type: "text", text: t.texto,
        ...(t.marcas.length ? { marks: t.marcas.map((m) => ({ type: MARCA_EDITOR[m] })) } : {}),
      }));
      return content.length ? { type: "paragraph", content } : { type: "paragraph" };
    }
    return {
      type: b.ordenada ? "orderedList" : "bulletList",
      ...(b.ordenada ? { attrs: { start: b.inicio } } : {}),
      content: b.items.map((item) => ({
        type: "listItem",
        content: aNodos(item[0]?.tipo === "parrafo" ? item : [{ tipo: "parrafo", tramos: [] }, ...item]),
      })),
    };
  });
}

/** El texto guardado, como documento del editor. */
export function deTexto(texto: string): NodoEditor {
  const content = aNodos(analizar(texto));
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

/** Un párrafo del editor puede tener saltos de línea (Mayús+Intro): cada línea es un párrafo aquí. */
function deParrafo(nodo: NodoEditor): Bloque[] {
  const lineas: Tramo[][] = [[]];
  for (const n of nodo.content ?? []) {
    if (n.type === "hardBreak") lineas.push([]);
    else if (n.type === "text" && n.text) {
      const marcas = (n.marks ?? []).map((m) => MARCA_DE_EDITOR[m.type]).filter(Boolean);
      lineas.at(-1)!.push({ texto: n.text, marcas });
    }
  }
  return lineas.map((tramos) => ({ tipo: "parrafo", tramos }));
}

function deNodos(nodos: NodoEditor[]): Bloque[] {
  return nodos.flatMap((n): Bloque[] => {
    if (n.type === "bulletList" || n.type === "orderedList") {
      return [{
        tipo: "lista",
        ordenada: n.type === "orderedList",
        inicio: Number(n.attrs?.start ?? 1) || 1,
        items: (n.content ?? []).map((li) => deNodos(li.content ?? [])),
      }];
    }
    if (n.type === "paragraph" || n.type === "heading") return deParrafo(n);
    // Cualquier otro bloque que llegue pegado: su contenido, sin el envoltorio.
    return deNodos(n.content ?? []);
  });
}

/** El documento del editor, como texto para guardar. */
export function aTexto(doc: NodoEditor): string {
  return escribir(deNodos(doc.content ?? []));
}
