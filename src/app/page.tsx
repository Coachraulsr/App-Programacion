"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { supabase } from "@/lib/supabase";
import { crearPlanVacio, duplicarPlan } from "@/lib/planes";
import type { Centro, Plan } from "@/lib/tipos";

export default function Inicio() {
  return <Shell>{(centro) => <Planes centro={centro} />}</Shell>;
}

function Planes({ centro }: { centro: Centro }) {
  const [planes, setPlanes] = useState<Plan[]>([]);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const editor = centro.rol !== "entrenador";
  const router = useRouter();

  async function cargar() {
    const { data } = await supabase.from("planes").select("*").eq("centro_id", centro.id).order("creado_en", { ascending: false });
    setPlanes(data ?? []);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- carga inicial
  useEffect(() => { cargar(); }, [centro.id]);

  async function nuevo() {
    const nombre = prompt("Nombre del plan (p. ej. GENER-ABRIL 2027)");
    if (!nombre) return;
    setOcupado("Creando…");
    const id = await crearPlanVacio(centro.id, nombre);
    router.push(`/planes/${id}`);
  }

  async function duplicar(p: Plan) {
    const nombre = prompt("Nombre del nuevo plan", `${p.nombre} (copia)`);
    if (!nombre) return;
    setOcupado("Duplicando…");
    const id = await duplicarPlan(p.id, nombre);
    router.push(`/planes/${id}`);
  }

  async function borrar(p: Plan) {
    if (!confirm(`¿Borrar el plan "${p.nombre}"? No se puede deshacer.`)) return;
    await supabase.from("planes").delete().eq("id", p.id);
    cargar();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center">
        <h1 className="text-xl font-semibold">Planes</h1>
        {editor && <button className="boton ml-auto" onClick={nuevo} disabled={!!ocupado}>Nuevo plan</button>}
      </div>
      {ocupado && <p className="text-sm text-slate-500">{ocupado}</p>}
      <ul className="divide-y divide-slate-200 rounded-xl bg-white shadow-sm">
        {planes.map((p) => (
          <li key={p.id} className="flex items-center gap-3 px-4 py-3">
            <Link href={`/planes/${p.id}`} className="font-medium hover:underline">{p.nombre}</Link>
            <span className="text-xs text-slate-500">{p.num_meses} meses · {p.tipo}</span>
            {editor && (
              <span className="ml-auto flex gap-2">
                <button className="boton-mini" onClick={() => duplicar(p)}>Duplicar</button>
                <button className="boton-mini" onClick={() => borrar(p)}>Borrar</button>
              </span>
            )}
          </li>
        ))}
        {!planes.length && <li className="px-4 py-6 text-sm text-slate-500">Aún no hay planes.</li>}
      </ul>
    </div>
  );
}
