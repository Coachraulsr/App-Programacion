"use client";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import PlanoSala, { type Elemento } from "@/components/PlanoSala";
import { supabase } from "@/lib/supabase";
import { useGuardadoDiferido } from "@/lib/useGuardadoDiferido";
import type { Centro, Sala } from "@/lib/tipos";
import salaHma from "@/data/sala-hma.json";

export default function PaginaSala() {
  return <Shell>{(centro) => <EditorSala centro={centro} />}</Shell>;
}

function EditorSala({ centro }: { centro: Centro }) {
  const [sala, setSala] = useState<Sala | null | undefined>(undefined);
  const editor = centro.rol !== "entrenador";
  const guardar = useGuardadoDiferido(async (s: Sala) => {
    const { error } = await supabase.from("salas").update({ nombre: s.nombre, ancho_m: s.ancho_m, largo_m: s.largo_m, base: s.base }).eq("id", s.id);
    if (error) alert(error.message);
  });

  useEffect(() => {
    supabase.from("salas").select("*").eq("centro_id", centro.id).order("nombre").limit(1).maybeSingle()
      .then(({ data }) => setSala(data));
  }, [centro.id]);

  const cambiar = (c: Partial<Sala>) => { const s = { ...sala!, ...c }; setSala(s); guardar(s); };
  async function guardarCatalogo(catalogo: NonNullable<Sala["catalogo"]>) {
    const { error } = await supabase.from("salas").update({ catalogo }).eq("id", sala!.id);
    if (error) alert(error.message.includes("catalogo") ? "Falta activar «Mi material» en Supabase (SQL 0005_material_propio)." : error.message);
    else setSala({ ...sala!, catalogo });
  }

  async function crear(hma: boolean) {
    const fila = hma ? { ...salaHma, centro_id: centro.id } : { centro_id: centro.id, nombre: "Sala principal", ancho_m: 12, largo_m: 8 };
    const { data, error } = await supabase.from("salas").insert(fila).select().single();
    if (error) alert(error.message); else setSala(data);
  }
  function cargarHma() {
    if (sala!.base.length && !confirm("Se sustituirá el plano base por el de HMA. Los planos que ya hayas guardado en cada sesión no se tocan. ¿Seguir?")) return;
    cambiar({ nombre: salaHma.nombre, ancho_m: salaHma.ancho_m, largo_m: salaHma.largo_m, base: salaHma.base });
  }

  if (sala === undefined) return <p className="text-sm text-slate-500">Cargando…</p>;
  if (!sala) return (
    <div className="mx-auto max-w-xl space-y-3 rounded-xl bg-white p-6 shadow-sm">
      <h1 className="text-lg font-semibold">Plano de la sala</h1>
      <p className="text-sm text-slate-600">Dibuja una vez la sala con su material fijo. Después, en cada mes, colocas el material de cada modelo partiendo de este plano.</p>
      {editor && (
        <div className="flex gap-2">
          <button className="boton" onClick={() => crear(true)}>Crear plano de HMA (ya montado)</button>
          <button className="boton-sec" onClick={() => crear(false)}>Plano vacío</button>
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input className="campo max-w-xs text-xl font-semibold" disabled={!editor} value={sala.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} />
        <label className="text-sm text-slate-600">Ancho (m) <input type="number" min={2} step={0.5} className="campo w-16 bg-white" disabled={!editor} value={sala.ancho_m} onChange={(e) => cambiar({ ancho_m: Number(e.target.value) })} /></label>
        <label className="text-sm text-slate-600">Largo (m) <input type="number" min={2} step={0.5} className="campo w-16 bg-white" disabled={!editor} value={sala.largo_m} onChange={(e) => cambiar({ largo_m: Number(e.target.value) })} /></label>
      </div>
      <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-600">
        <b className="text-slate-800">Esto es el plano base de la sala</b>: paredes, zonas y el material fijo o que siempre está en el mismo sitio.
        No es el plano de ninguna sesión. Cada sesión (Sesiones → mes → modelo) empieza con una copia de este plano y guarda allí su propia colocación.
      </div>
      {editor && <button className="boton-sec" onClick={cargarHma}>Cargar plano de HMA</button>}
      <p className="text-sm text-slate-500">Plano base. Arrastra para mover; haz clic para cambiar tamaño, tipo de suelo, girar o quitar. Cada punto marca 1 m. La zona «No usable» sirve para oficinas, pilares o rincones que no se pueden usar.</p>
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <PlanoSala ancho={sala.ancho_m} largo={sala.largo_m} elementos={sala.base} editable={editor} alto={600}
          propios={sala.catalogo ?? []} onPropios={guardarCatalogo}
          onChange={(els: Elemento[]) => cambiar({ base: els })} />
      </div>
    </div>
  );
}
