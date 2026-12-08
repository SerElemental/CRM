import type { ReactNode } from "react";
import { analizar, type Bloque, type Tramo } from "@/lib/historias/texto-enriquecido";
import { cn } from "@/lib/utils";

function Tramos({ tramos }: { tramos: Tramo[] }) {
  return tramos.map((t, i) => {
    let nodo: ReactNode = t.texto;
    if (t.marcas.includes("subrayado")) nodo = <u>{nodo}</u>;
    if (t.marcas.includes("cursiva")) nodo = <em>{nodo}</em>;
    if (t.marcas.includes("negrita")) nodo = <strong>{nodo}</strong>;
    return <span key={i}>{nodo}</span>;
  });
}

function Bloques({ bloques }: { bloques: Bloque[] }) {
  return bloques.map((b, i) => {
    if (b.tipo === "parrafo") return <p key={i}><Tramos tramos={b.tramos} /></p>;
    const items = b.items.map((item, j) => <li key={j}><Bloques bloques={item} /></li>);
    return b.ordenada
      ? <ol key={i} start={b.inicio === 1 ? undefined : b.inicio}>{items}</ol>
      : <ul key={i}>{items}</ul>;
  });
}

/** Un campo de una nota de sesión, con su negrita, cursiva, subrayado y listas. */
export function TextoNota({ texto, className }: { texto: string; className?: string }) {
  return (
    <div className={cn("texto-nota", className)}>
      <Bloques bloques={analizar(texto)} />
    </div>
  );
}
