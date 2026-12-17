"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { nombrePeriodo } from "@/lib/formato";
import type { Celda, Ejercicio, Hueco, Modelo, Patron, Plan, PlanMes } from "@/lib/tipos";

type Datos = { plan: Plan; meses: PlanMes[]; modelos: Modelo[]; huecos: Hueco[]; celdas: Celda[] };

/**
 * Lo que se hace en otro plan (normalmente grupos): patrones y ejercicios de cada modelo en un periodo.
 * Solo se mira, para programar con eso delante.
 */
export default function ReferenciaPlan({ centroId, planActual, porDefecto, patrones, ejercicios }: {
  centroId: string; planActual: string; porDefecto: string | null; patrones: Patron[]; ejercicios: Ejercicio[];
}) {
  const [abierto, setAbierto] = useState(false);
  const [planes, setPlanes] = useState<Plan[]>([]);
  const [planId, setPlanId] = useState(porDefecto ?? "");
  const [mes, setMes] = useState(1);
  const [d, setD] = useState<Datos | null>(null);

  useEffect(() => {
    if (!abierto || planes.length) return;
    supabase.from("planes").select("*").eq("centro_id", centroId).neq("id", planActual).order("creado_en", { ascending: false })
      .then(({ data }) => setPlanes(((data ?? []) as Plan[]).filter((p) => !p.es_plantilla)));
  }, [abierto, planes.length, centroId, planActual]);

  useEffect(() => {
    if (!abierto || !planId) return;
    (async () => {
      const [plan, meses, modelos] = await Promise.all([
        supabase.from("planes").select("*").eq("id", planId).single(),
        supabase.from("plan_meses").select("*").eq("plan_id", planId).order("mes"),
        supabase.from("modelos").select("*").eq("plan_id", planId).order("orden"),
      ]);
      const ids = (modelos.data ?? []).map((m) => m.id);
      const huecos = ids.length ? (await supabase.from("huecos").select("*").in("modelo_id", ids).order("orden")).data ?? [] : [];
      const idsH = huecos.map((h) => h.id);
      const celdas = idsH.length ? (await supabase.from("plan_celdas").select("*").in("hueco_id", idsH)).data ?? [] : [];
      if (plan.data) setD({ plan: plan.data, meses: meses.data ?? [], modelos: modelos.data ?? [], huecos, celdas });
    })();
  }, [abierto, planId]);

  const datos = d && d.plan.id === planId ? d : null;
  const nombreMes = (m: number) => datos?.meses.find((x) => x.mes === m)?.nombre || (datos ? nombrePeriodo(datos.plan, m) : `${m}`);
  const info = datos?.meses.find((x) => x.mes === mes);

  return (
    <section className="rounded-xl border border-dashed border-slate-300 bg-white/60">
      <button className="flex w-full items-center gap-3 px-4 py-2.5 text-left" onClick={() => setAbierto(!abierto)}>
        <span className="text-sm font-semibold">Plan de referencia</span>
        <span className="text-xs text-slate-500">Patrones y ejercicios de otro plan (p. ej. grupos) en el periodo que elijas. Solo se mira, no cambia nada.</span>
        <span className="ml-auto text-xs text-sky-700">{abierto ? "ocultar" : "ver"}</span>
      </button>
      {abierto && (
        <div className="space-y-3 border-t border-slate-200 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <select className="celda !w-64" value={planId} onChange={(e) => { setPlanId(e.target.value); setMes(1); }}>
              <option value="">Elige un plan…</option>
              {planes.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
            {datos && (
              <div className="flex flex-wrap gap-1">
                {Array.from({ length: datos.plan.num_meses }, (_, i) => i + 1).map((m) => (
                  <button key={m} onClick={() => setMes(m)}
                    className={`rounded-md px-2.5 py-1 text-xs ${m === mes ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>{nombreMes(m)}</button>
                ))}
              </div>
            )}
            {info && <span className="text-xs text-slate-500">{[info.estructura, info.tematica].filter(Boolean).join(" · ")}</span>}
          </div>
          {planId && !datos && <p className="text-xs text-slate-500">Cargando…</p>}
          {datos && (
            <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.max(1, datos.modelos.length)}, minmax(0, 1fr))` }}>
              {datos.modelos.map((m) => (
                <div key={m.id} className="rounded-lg bg-white p-2 ring-1 ring-slate-200">
                  <div className="mb-1 text-sm font-semibold">{m.nombre} <span className="text-xs font-normal text-slate-500">{m.dias}</span></div>
                  <ol className="space-y-0.5 text-xs">
                    {datos.huecos.filter((h) => h.modelo_id === m.id).map((h, i) => {
                      const c = datos.celdas.find((x) => x.hueco_id === h.id && x.mes === mes);
                      const patron = patrones.find((p) => p.id === c?.patron_id)?.nombre;
                      const ej = ejercicios.find((e) => e.id === c?.ejercicio_id)?.nombre ?? c?.texto;
                      return (
                        <li key={h.id} className="flex gap-1.5 border-b border-slate-100 py-0.5 last:border-0">
                          <span className="w-4 shrink-0 text-slate-400">{i + 1}</span>
                          <span className="min-w-0">
                            {patron && <span className="text-slate-500">{patron}{ej ? " · " : ""}</span>}
                            <span className="font-medium text-slate-800">{ej}</span>
                            {!patron && !ej && <span className="text-slate-300">—</span>}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
