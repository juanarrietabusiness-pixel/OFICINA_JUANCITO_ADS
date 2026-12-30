// La oficina en 3D con su panel al lado. La escena se dibuja desde los datos: un agente nuevo aparece solo.
import { useEffect, useRef, useState } from "react";
import Editor from "../nucleo/Editor.jsx";
import Resumen from "./oficina/Resumen.jsx";
import Ficha from "./oficina/Ficha.jsx";

export default function Oficina({ oficina, recargar, ir }) {
  const caja = useRef(null), escena = useRef(null);
  const [sel, setSel] = useState(null);
  const [editor, setEditor] = useState(null); // { tabla, cosa?, base? }
  const [sin3d, setSin3d] = useState("");

  useEffect(() => {
    let viva = true;
    import("../escena/indice.js")
      .then(({ crearEscena }) => { if (!viva) return; escena.current = crearEscena(caja.current, { alSeleccionar: setSel }); escena.current.poner(oficina); })
      .catch(() => setSin3d("No se pudo dibujar la oficina en 3D en este equipo. Todo lo demás funciona desde la lista."));
    return () => { viva = false; escena.current?.destruir(); escena.current = null; };
  }, []);
  useEffect(() => { escena.current?.poner(oficina); }, [oficina]);
  useEffect(() => { escena.current?.seleccionar(sel); }, [sel]);

  const listas = { islas: oficina.islas, grupos: oficina.grupos, agentes: oficina.agentes, clientes: oficina.clientes };
  const tabla = sel && { agente: "agentes", isla: "islas", cliente: "clientes", grupo: "grupos" }[sel.tipo];
  const cosa = sel && oficina[tabla]?.find((x) => x.id === sel.id);
  // Nadie puede ser su propio jefe.
  const paraEditar = editor?.tabla === "agentes" ? { ...listas, agentes: oficina.agentes.filter((a) => a.id !== editor.cosa?.id) } : listas;
  return (
    <div className="oficina">
      <div className="escena-caja">
        <div className="lienzo" ref={caja} aria-label="La oficina en 3D. Todo lo que muestra está también en la lista de al lado." role="img" />
        {sin3d && <div className="pagina"><div className="aviso">{sin3d}</div></div>}
      </div>
      <aside className="lateral" aria-label="Detalle">
        {cosa
          ? <Ficha tipo={sel.tipo} cosa={cosa} oficina={oficina} recargar={recargar} ir={ir} alCerrar={() => setSel(null)} alEditar={() => setEditor({ tabla, cosa })} alSeleccionar={setSel} />
          : <Resumen oficina={oficina} ir={ir} alSeleccionar={setSel} alCrear={(t, base) => setEditor({ tabla: t, base })} />}
      </aside>
      {editor && <Editor {...editor} listas={paraEditar} alCerrar={() => setEditor(null)} alGuardar={async () => { await recargar(); if (editor.cosa && !oficina[editor.tabla].some((x) => x.id === editor.cosa.id)) setSel(null); }} />}
    </div>
  );
}
