"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { supabase } from "@/lib/supabase";
import type { Centro, Plan, PlanMes } from "@/lib/tipos";
import { nombrePeriodo, tipoDePlan } from "@/lib/formato";
import FiltroTipo from "@/components/FiltroTipo";

export default function PaginaSesiones() {
  return <Shell>{(centro) => <Sesiones centro={centro} />}</Shell>;
}

function Sesiones({ centro }: { centro: Centro }) {
  const [planes, setPlanes] = useState<(Plan & { meses: PlanMes[] })[] | null>(null);
  const [filtro, setFiltro] = useState("");

  useEffect(() => {
    (async () => {
      const { data: ps } = await supabase.from("planes").select("*").eq("centro_id", centro.id).order("creado_en", { ascending: false });
      const ids = (ps ?? []).map((p) => p.id);
      const { data: ms } = ids.length ? await supabase.from("plan_meses").select("*").in("plan_id", ids).order("mes") : { data: [] };
      setPlanes((ps ?? []).map((p) => ({ ...p, meses: (ms ?? []).filter((m) => m.plan_id === p.id) })));
    })();
  }, [centro.id]);

  if (!planes) return <p className="text-sm text-slate-500">Cargando…</p>;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Sesiones</h1>
        <FiltroTipo valor={filtro} onCambio={setFiltro} tipos={[...new Set(planes.filter((p) => !p.es_plantilla).map(tipoDePlan))]} />
        <p className="text-sm text-slate-500">Elige el periodo. Las sesiones (modelos A, B, C…) salen generadas con los ejercicios que planificaste; solo falta poner series, prog-reg, calentamiento y plano.</p>
      </div>
      {planes.filter((p) => !p.es_plantilla && (!filtro || tipoDePlan(p) === filtro)).map((p) => (
        <section key={p.id} className="space-y-2">
          <h2 className="text-sm font-semibold text-slate-600">{p.nombre} <span className="font-normal text-slate-400">· {tipoDePlan(p)}</span></h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: p.num_meses }, (_, i) => i + 1).map((m) => {
              const info = p.meses.find((x) => x.mes === m);
              return (
                <Link key={m} href={`/planes/${p.id}/mes/${m}`} className="rounded-xl bg-white p-4 shadow-sm hover:ring-2 hover:ring-slate-300">
                  <div className="font-semibold">{info?.nombre || nombrePeriodo(p, m)}</div>
                  <div className="text-xs text-slate-500">{[info?.estructura, info?.tematica].filter(Boolean).join(" · ")}</div>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
      {!planes.length && <p className="text-sm text-slate-500">Primero crea un plan en Planes.</p>}
    </div>
  );
}

