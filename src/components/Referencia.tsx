"use client";
import { useEffect, useState } from "react";
import PlanoSala from "@/components/PlanoSala";
import { BloqueFicha, type DatosFicha } from "@/components/FichaMes";
import { supabase } from "@/lib/supabase";
import { calcularHorarios } from "@/lib/fichas";
import { claseBloque, formatoDe, nombrePeriodo } from "@/lib/formato";
import { planoDeSesion } from "@/lib/sala";
import { useMes } from "@/lib/useMes";
import type { Plan, PlanMes } from "@/lib/tipos";

/**
 * Sesión de otro plan (normalmente el de grupos) para tenerla delante al programar:
 * se ve qué se hace ese día y cómo está montada la sala. Solo lectura.
 */
export default function Referencia({ centroId, planActual, porDefecto }: { centroId: string; planActual: string; porDefecto: string | null }) {
  const [abierto, setAbierto] = useState(false);
  const [planes, setPlanes] = useState<(Plan & { meses: PlanMes[] })[]>([]);
  const [planId, setPlanId] = useState(porDefecto ?? "");
  const [mes, setMes] = useState(1);

  useEffect(() => {
    if (!abierto || planes.length) return;
    (async () => {
      const { data: ps } = await supabase.from("planes").select("*").eq("centro_id", centroId).neq("id", planActual).order("creado_en", { ascending: false });
      const lista = (ps ?? []).filter((p) => !p.es_plantilla) as Plan[];
      const { data: ms } = lista.length ? await supabase.from("plan_meses").select("*").in("plan_id", lista.map((p) => p.id)).order("mes") : { data: [] };
      setPlanes(lista.map((p) => ({ ...p, meses: (ms ?? []).filter((m) => m.plan_id === p.id) })));
    })();
  }, [abierto, planes.length, centroId, planActual]);

  const plan = planes.find((p) => p.id === planId);
  return (
    <section className="rounded-xl border border-dashed border-slate-300 bg-white/60">
      <button className="flex w-full items-center gap-3 px-4 py-2.5 text-left" onClick={() => setAbierto(!abierto)}>
        <span className="text-sm font-semibold">Sesión de referencia</span>
        <span className="text-xs text-slate-500">Para tener delante lo que se hace en grupos ese día y cómo está la sala. Solo se mira, no cambia nada.</span>
        <span className="ml-auto text-xs text-sky-700">{abierto ? "ocultar" : "ver"}</span>
      </button>
      {abierto && (
        <div className="space-y-3 border-t border-slate-200 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <select className="celda !w-64" value={planId} onChange={(e) => { setPlanId(e.target.value); setMes(1); }}>
              <option value="">Elige un plan…</option>
              {planes.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
            {plan && (
              <select className="celda !w-48" value={mes} onChange={(e) => setMes(Number(e.target.value))}>
                {Array.from({ length: plan.num_meses }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>{plan.meses.find((x) => x.mes === m)?.nombre || nombrePeriodo(plan, m)}</option>
                ))}
              </select>
            )}
          </div>
          {plan && <SesionesRef key={`${planId}-${mes}`} centroId={centroId} planId={planId} mes={mes} />}
        </div>
      )}
    </section>
  );
}

function SesionesRef({ centroId, planId, mes }: { centroId: string; planId: string; mes: number }) {
  const { d } = useMes(centroId, planId, mes);
  const [modelo, setModelo] = useState<string | null>(null);
  if (!d) return <p className="text-xs text-slate-500">Cargando…</p>;
  const m = d.modelos.find((x) => x.id === modelo) ?? d.modelos[0];
  if (!m) return <p className="text-xs text-slate-500">Este plan no tiene modelos.</p>;
  const fmt = formatoDe(d.plan);
  const bloques = d.bloques.filter((b) => b.modelo_id === m.id).sort((a, b) => a.orden - b.orden);
  const datos: DatosFicha = {
    centro: "", mes: "", estructura: null, tematica: null, columnas: fmt.columnas, inicios: fmt.inicios,
    sesiones: [], lineas: d.lineas, ejercicios: d.ejercicios, sala: null,
  };
  const horarios = calcularHorarios(bloques, fmt.inicios);
  const col = d.colocaciones.find((c) => c.modelo_id === m.id);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {d.modelos.map((x) => (
          <button key={x.id} onClick={() => setModelo(x.id)}
            className={`rounded-md border px-3 py-1 text-sm ${x.id === m.id ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white"}`}>
            {x.nombre}{x.dias ? <span className="ml-1 text-xs opacity-70">{x.dias}</span> : null}
          </button>
        ))}
      </div>
      {!bloques.length ? <p className="text-xs text-slate-500">Esta sesión aún no está hecha.</p> : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div style={{ fontSize: "9pt" }}>
            {bloques.map((b) => <BloqueFicha key={b.id} b={b} horario={horarios.get(b.id)?.texto ?? null} datos={datos} titulo="1.06em" />)}
          </div>
          {d.sala && (
            <PlanoSala ancho={d.sala.ancho_m} largo={d.sala.largo_m} elementos={planoDeSesion(d.sala.base, col?.elementos)} editable={false} alto={380}
              bloques={bloques.filter((b) => claseBloque(b) !== "warm" && claseBloque(b) !== "foam").map((b) => b.nombre)} />
          )}
        </div>
      )}
    </div>
  );
}
