"use client";
import { useEffect, useMemo, useState } from "react";
import Shell from "@/components/Shell";
import { supabase } from "@/lib/supabase";
import { patronesDe, tienePatron, type Centro, type Ejercicio, type Patron } from "@/lib/tipos";
import { importarCalentamiento } from "@/lib/importarHma";
import ImportarYoutube from "@/components/ImportarYoutube";
import EstimarPatrones from "@/components/EstimarPatrones";
import { POTENCIA_ALTERNATIVA } from "@/lib/estimarPatron";

export default function PaginaBiblioteca() {
  return <Shell>{(centro) => <Biblioteca centro={centro} />}</Shell>;
}

let creandoPotAlt = false;
const LATERALIDADES = ["bilateral", "unilateral", "asimètric", "lateral"];

function Biblioteca({ centro }: { centro: Centro }) {
  const [patrones, setPatrones] = useState<Patron[]>([]);
  const [ejercicios, setEjercicios] = useState<Ejercicio[]>([]);
  const [buscar, setBuscar] = useState("");
  const [filtro, setFiltro] = useState("");
  const [youtube, setYoutube] = useState(false);
  const [estimar, setEstimar] = useState(false);
  const editor = centro.rol !== "entrenador";

  async function cargar() {
    const [p, e] = await Promise.all([
      supabase.from("patrones").select("*").eq("centro_id", centro.id).order("orden"),
      supabase.from("ejercicios").select("*").eq("centro_id", centro.id).order("nombre"),
    ]);
    let pats: Patron[] = p.data ?? [];
    // Centros con las categorías de HMA: se añade «Potència alternativa» (push press, swing…) junto a Medball y Salt.
    const salt = pats.find((x) => x.nombre === "Salt variant");
    if (editor && salt && !pats.some((x) => x.nombre === POTENCIA_ALTERNATIVA) && !creandoPotAlt) {
      creandoPotAlt = true;
      const { data } = await supabase.from("patrones")
        .insert({ centro_id: centro.id, nombre: POTENCIA_ALTERNATIVA, grupo: salt.grupo, orden: salt.orden }).select().single();
      if (data) pats = [...pats, data].sort((a, b) => a.orden - b.orden);
    }
    setPatrones(pats); setEjercicios(e.data ?? []);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- carga inicial
  useEffect(() => { cargar(); }, [centro.id]);

  const visibles = useMemo(() => ejercicios.filter((e) =>
    (!filtro || (filtro === "sin" ? !patronesDe(e).length : tienePatron(e, filtro))) &&
    e.nombre.toLowerCase().includes(buscar.toLowerCase())), [ejercicios, filtro, buscar]);

  async function guardar(e: Ejercicio, cambio: Partial<Ejercicio>) {
    setEjercicios(ejercicios.map((x) => (x.id === e.id ? { ...x, ...cambio } : x)));
    const { error } = await supabase.from("ejercicios").update(cambio).eq("id", e.id);
    if (error) { alert(error.message.includes("video_url") ? "Falta ejecutar el SQL de los vídeos (0010) en Supabase."
      : error.message.includes("patrones_extra") ? "Para poner varios patrones falta ejecutar el SQL 0011 en Supabase." : error.message); cargar(); }
  }
  async function nuevo() {
    const nombre = prompt("Nombre del ejercicio");
    if (!nombre) return;
    const { error } = await supabase.from("ejercicios").insert({ centro_id: centro.id, nombre, patron_id: filtro && filtro !== "sin" ? filtro : null });
    if (error) alert(error.message); else cargar();
  }
  async function borrar(e: Ejercicio) {
    if (!confirm(`¿Borrar "${e.nombre}"?`)) return;
    await supabase.from("ejercicios").delete().eq("id", e.id); cargar();
  }
  async function nuevoPatron() {
    const nombre = prompt("Nombre del patrón (p. ej. Rem horitzontal bi)");
    if (!nombre) return;
    const grupo = prompt("Grupo (p. ej. Tracción, Core, Potencia)") ?? null;
    await supabase.from("patrones").insert({ centro_id: centro.id, nombre, grupo, orden: patrones.length }); cargar();
  }
  async function renombrarPatron(p: Patron) {
    const nombre = prompt("Nuevo nombre del patrón", p.nombre);
    if (!nombre) return;
    await supabase.from("patrones").update({ nombre }).eq("id", p.id); cargar();
  }

  const cuenta = (id: string) => ejercicios.filter((e) => tienePatron(e, id)).length;

  return (
    <div className="mx-auto grid max-w-5xl gap-6 md:grid-cols-[220px_1fr]">
      {/* Móvil: los patrones van en un desplegable. */}
      <select className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base md:hidden" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
        <option value="">Todos los patrones ({ejercicios.length})</option>
        {patrones.map((p) => <option key={p.id} value={p.id}>{p.nombre} ({cuenta(p.id)})</option>)}
        <option value="sin">Sin patrón ({ejercicios.filter((e) => !patronesDe(e).length).length})</option>
      </select>
      <aside className="hidden space-y-1 text-sm md:block">
        <h2 className="mb-2 font-semibold">Patrones</h2>
        <button className={`block w-full rounded px-2 py-1 text-left ${!filtro ? "bg-slate-200" : "hover:bg-slate-100"}`} onClick={() => setFiltro("")}>
          Todos <span className="text-slate-400">{ejercicios.length}</span>
        </button>
        {patrones.map((p) => (
          <button key={p.id} onDoubleClick={() => editor && renombrarPatron(p)}
            className={`block w-full rounded px-2 py-1 text-left ${filtro === p.id ? "bg-slate-200" : "hover:bg-slate-100"}`}
            onClick={() => setFiltro(p.id)}>
            {p.nombre} <span className="text-slate-400">{cuenta(p.id)}</span>
          </button>
        ))}
        <button className={`block w-full rounded px-2 py-1 text-left ${filtro === "sin" ? "bg-slate-200" : "hover:bg-slate-100"}`} onClick={() => setFiltro("sin")}>
          Sin patrón <span className="text-slate-400">{ejercicios.filter((e) => !patronesDe(e).length).length}</span>
        </button>
        {editor && <button className="boton-mini mt-2" onClick={nuevoPatron}>+ patrón</button>}
        {editor && !patrones.some((p) => p.grupo === "Calentamiento") && (
          <button className="boton-sec mt-2 w-full text-xs" onClick={async () => {
            try { await importarCalentamiento(centro.id); cargar(); } catch (e) { alert((e as Error).message); }
          }}>Importar calentamiento de HMA</button>
        )}
        {editor && <p className="pt-2 text-xs text-slate-400">Doble clic en un patrón para renombrarlo.</p>}
      </aside>

      <section className="min-w-0 space-y-3">
        <div className="flex flex-wrap gap-2">
          <input className="min-w-[12rem] flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm" placeholder="Buscar ejercicio…"
            value={buscar} onChange={(e) => setBuscar(e.target.value)} />
          {editor && ejercicios.some((e) => !e.patron_id) && (
            <button className="boton-sec" onClick={() => { setEstimar(!estimar); setFiltro("sin"); }}>
              Estimar patrones ({ejercicios.filter((e) => !e.patron_id).length})
            </button>
          )}
          {editor && <button className="boton-sec" onClick={() => setYoutube(!youtube)}>Vídeos de YouTube</button>}
          {editor && <button className="boton" onClick={nuevo}>Nuevo ejercicio</button>}
        </div>
        {estimar && <EstimarPatrones key={ejercicios.filter((x) => !x.patron_id).length} ejercicios={ejercicios} patrones={patrones}
          onHecho={cargar} onCerrar={() => setEstimar(false)} />}
        {youtube && <ImportarYoutube ejercicios={ejercicios} patrones={patrones} centroId={centro.id} onHecho={cargar} onCerrar={() => setYoutube(false)} />}
        <div className="rounded-xl bg-white shadow-sm">
          <table className="w-full text-sm max-md:block">
            <thead className="max-md:hidden"><tr className="text-left text-xs text-slate-500">
              <th className="px-3 py-2 font-medium">Ejercicio</th><th className="font-medium">Patrón</th><th className="font-medium">Lateralidad</th><th className="font-medium">Vídeo</th><th />
            </tr></thead>
            <tbody className="max-md:block">
              {visibles.map((e) => (
                <tr key={e.id} className="border-t border-slate-100 max-md:grid max-md:grid-cols-[1fr_1fr_auto] max-md:items-center max-md:gap-x-2 max-md:gap-y-1 max-md:p-2">
                  <td className="px-2 py-0.5 max-md:col-span-2 max-md:px-0 max-md:font-semibold">
                    <input key={e.nombre} className="campo" disabled={!editor} defaultValue={e.nombre}
                      onBlur={(ev) => ev.target.value !== e.nombre && guardar(e, { nombre: ev.target.value })} />
                  </td>
                  <td className="max-md:col-span-3">
                    <EditorPatrones ejercicio={e} patrones={patrones} editor={editor}
                      onCambio={(lista) => guardar(e, { patron_id: lista[0] ?? null, ...(lista.length > 1 || e.patrones_extra?.length ? { patrones_extra: lista.slice(1) } : {}) })} />
                  </td>
                  <td>
                    <select className="campo" disabled={!editor} value={e.lateralidad ?? ""} onChange={(ev) => guardar(e, { lateralidad: ev.target.value || null })}>
                      <option value="">—</option>
                      {LATERALIDADES.map((l) => <option key={l}>{l}</option>)}
                    </select>
                  </td>
                  <td className="w-40 max-md:col-span-2 max-md:w-auto">
                    <div className="flex items-center">
                      <input key={e.video_url ?? ""} className="campo text-xs" disabled={!editor} placeholder="enlace" defaultValue={e.video_url ?? ""}
                        onBlur={(ev) => ev.target.value.trim() !== (e.video_url ?? "") && guardar(e, { video_url: ev.target.value.trim() || null })} />
                      {e.video_url && <a href={e.video_url} target="_blank" rel="noreferrer" title="Ver vídeo" className="px-1 text-xs text-red-600">▶</a>}
                    </div>
                  </td>
                  <td className="pr-2 text-right max-md:col-start-3 max-md:row-start-1 max-md:pr-0">{editor && <button className="boton-mini" onClick={() => borrar(e)}>✕</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visibles.length && <p className="px-3 py-6 text-sm text-slate-500">No hay ejercicios con ese filtro.</p>}
        </div>
      </section>
    </div>
  );
}

/** Patrones de un ejercicio como etiquetas: ✕ para quitar uno, desplegable para añadir otro. Todos valen igual. */
function EditorPatrones({ ejercicio, patrones, editor, onCambio }: {
  ejercicio: Ejercicio; patrones: Patron[]; editor: boolean; onCambio: (lista: string[]) => void;
}) {
  const lista = patronesDe(ejercicio);
  const nombre = (id: string) => patrones.find((p) => p.id === id)?.nombre ?? "?";
  return (
    <div className="flex flex-wrap items-center gap-1 py-0.5">
      {lista.map((id) => (
        <span key={id} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
          {nombre(id)}
          {editor && <button className="text-slate-400 hover:text-slate-700" title="Quitar" onClick={() => onCambio(lista.filter((x) => x !== id))}>✕</button>}
        </span>
      ))}
      {editor && (
        <select className="w-24 rounded border border-transparent bg-transparent px-1 py-0.5 text-xs text-slate-400 hover:border-slate-300" value=""
          onChange={(ev) => ev.target.value && onCambio([...lista, ev.target.value])}>
          <option value="">{lista.length ? "+ patrón" : "— elegir patrón —"}</option>
          {patrones.filter((p) => !lista.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </select>
      )}
      {!editor && !lista.length && <span className="text-xs text-slate-400">—</span>}
    </div>
  );
}
