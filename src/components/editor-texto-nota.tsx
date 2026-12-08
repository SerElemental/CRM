"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Italic, List, ListOrdered, Underline, type LucideIcon } from "lucide-react";
import { aTexto, deTexto } from "@/lib/historias/texto-enriquecido";
import { cn } from "@/lib/utils";

const sinCambios = () => () => {};
/** En Mac los atajos se escriben con ⌘; en el servidor no se sabe, y se escriben con Ctrl. */
function useEsMac() {
  return useSyncExternalStore(sinCambios, () => /Mac|iPhone|iPad/.test(navigator.platform), () => false);
}
const tecla = (atajo: string, mac: boolean) => (mac ? atajo.replace("Ctrl+", "⌘").replace("Mayús+", "⇧") : atajo);

type Accion = {
  nombre: string;
  atajo: string;
  icono: LucideIcon;
  activa: (e: Editor) => boolean;
  ejecutar: (e: Editor) => void;
};

const ACCIONES: Accion[][] = [
  [
    { nombre: "Negrita", atajo: "Ctrl+B", icono: Bold, activa: (e) => e.isActive("bold"), ejecutar: (e) => e.chain().focus().toggleBold().run() },
    { nombre: "Cursiva", atajo: "Ctrl+I", icono: Italic, activa: (e) => e.isActive("italic"), ejecutar: (e) => e.chain().focus().toggleItalic().run() },
    { nombre: "Subrayado", atajo: "Ctrl+U", icono: Underline, activa: (e) => e.isActive("underline"), ejecutar: (e) => e.chain().focus().toggleUnderline().run() },
  ],
  [
    { nombre: "Viñetas", atajo: "Ctrl+Mayús+8", icono: List, activa: (e) => e.isActive("bulletList"), ejecutar: (e) => e.chain().focus().toggleBulletList().run() },
    { nombre: "Lista numerada", atajo: "Ctrl+Mayús+7", icono: ListOrdered, activa: (e) => e.isActive("orderedList"), ejecutar: (e) => e.chain().focus().toggleOrderedList().run() },
  ],
];

/**
 * Campo de texto con formato (negrita, cursiva, subrayado, viñetas y listas
 * numeradas) para la nota de sesión. Entrega el texto ya convertido al formato
 * con que se guarda (ver `lib/historias/texto-enriquecido.ts`).
 */
export function EditorTextoNota({
  valor, onChange, onBlur, filas, etiquetaId,
}: {
  valor: string;
  onChange: (texto: string) => void;
  onBlur?: () => void;
  /** Alto mínimo, en líneas, como el `rows` de un textarea. */
  filas: number;
  /** Id del rótulo del campo, para los lectores de pantalla. */
  etiquetaId: string;
}) {
  // Las funciones cambian en cada render; el editor se crea una sola vez.
  const avisos = useRef({ onChange, onBlur });
  useEffect(() => {
    avisos.current = { onChange, onBlur };
  });
  const mac = useEsMac();

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        blockquote: false, code: false, codeBlock: false, heading: false, horizontalRule: false,
        link: false, strike: false, trailingNode: false,
      }),
    ],
    content: deTexto(valor),
    editorProps: {
      attributes: {
        class: "texto-nota",
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": etiquetaId,
        style: `min-height: calc(${filas} * 1lh + 1.25rem)`,
      },
    },
    onUpdate: ({ editor }) => avisos.current.onChange(aTexto(editor.getJSON())),
    onBlur: () => avisos.current.onBlur?.(),
  });

  const activas = useEditorState({
    editor,
    selector: ({ editor }) => (editor ? ACCIONES.flat().map((a) => a.activa(editor)) : []),
  });

  return (
    <div className="editor-nota">
      <div role="toolbar" aria-label="Formato del texto" className="border-border bg-muted/40 flex items-center gap-0.5 border-b px-1.5 py-1">
        {ACCIONES.map((grupo, g) => (
          <div key={g} className={cn("flex items-center gap-0.5", g > 0 && "border-border ml-1 border-l pl-1.5")}>
            {grupo.map((a) => {
              const i = ACCIONES.flat().indexOf(a);
              const Icono = a.icono;
              return (
                <button
                  key={a.nombre} type="button" disabled={!editor}
                  aria-label={a.nombre} aria-pressed={activas?.[i] ?? false} title={`${a.nombre} (${tecla(a.atajo, mac)})`}
                  // Sin esto el clic le quita el foco al texto y se pierde la selección.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor && a.ejecutar(editor)}
                  className={cn(
                    "text-secondary-foreground grid size-8 place-items-center rounded-md transition-colors disabled:opacity-50",
                    "hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 outline-none focus-visible:ring-3",
                    activas?.[i] && "bg-primary/10 text-foreground",
                  )}
                >
                  <Icono className="size-4" strokeWidth={activas?.[i] ? 2.4 : 2} />
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {editor ? (
        <EditorContent editor={editor} />
      ) : (
        // Mientras carga el editor (solo en el navegador), el mismo alto para que nada salte.
        <div className="px-3 py-2.5 text-base leading-relaxed md:text-sm" style={{ minHeight: `calc(${filas} * 1lh + 1.25rem)` }} />
      )}
    </div>
  );
}
