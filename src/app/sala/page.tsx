"use client";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import PlanoSala, { type Elemento } from "@/components/PlanoSala";
import { supabase } from "@/lib/supabase";
import { useGuardadoDiferido } from "@/lib/useGuardadoDiferido";
import type { Centro, Sala } from "@/lib/tipos";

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

  async function crear() {
    const { data, error } = await supabase.from("salas").insert({ centro_id: centro.id, nombre: "Sala principal", ancho_m: 12, largo_m: 8 }).select().single();
    if (error) alert(error.message); else setSala(data);
  }

  if (sala === undefined) return <p className="text-sm text-slate-500">Cargando…</p>;
  if (!sala) return (
    <div className="mx-auto max-w-xl space-y-3 rounded-xl bg-white p-6 shadow-sm">
      <h1 className="text-lg font-semibold">Plano de la sala</h1>
      <p className="text-sm text-slate-600">Dibuja una vez la sala con su material fijo. Después, en cada mes, colocas el material de cada modelo partiendo de este plano.</p>
      {editor && <button className="boton" onClick={crear}>Crear plano</button>}
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input className="campo max-w-xs text-xl font-semibold" disabled={!editor} value={sala.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} />
        <label className="text-sm text-slate-600">Ancho (m) <input type="number" min={2} step={0.5} className="campo w-16 bg-white" disabled={!editor} value={sala.ancho_m} onChange={(e) => cambiar({ ancho_m: Number(e.target.value) })} /></label>
        <label className="text-sm text-slate-600">Largo (m) <input type="number" min={2} step={0.5} className="campo w-16 bg-white" disabled={!editor} value={sala.largo_m} onChange={(e) => cambiar({ largo_m: Number(e.target.value) })} /></label>
      </div>
      <p className="text-sm text-slate-500">Plano base. Arrastra para mover, haz clic para cambiar tamaño, girar o quitar. Cada cuadro de la rejilla es 1 m.</p>
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <PlanoSala ancho={sala.ancho_m} largo={sala.largo_m} elementos={sala.base} editable={editor} alto={600}
          onChange={(els: Elemento[]) => cambiar({ base: els })} />
      </div>
    </div>
  );
}
