"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { Bloque, Celda, Colocacion, Ejercicio, Hueco, Linea, Modelo, Plan, PlanMes, Regla, Sala } from "./tipos";

export type DatosMes = {
  plan: Plan; info: PlanMes | null; modelos: Modelo[]; huecos: Hueco[]; celdas: Celda[];
  bloques: Bloque[]; lineas: Linea[]; reglas: Regla[]; ejercicios: Ejercicio[];
  sala: Sala | null; colocaciones: Colocacion[]; idsCalentamiento: string[]; patronesCalentamiento: { id: string; nombre: string }[];
  /** Patrones de Conditioning (Airbike, Run…) y Tuning (Bíceps, Tríceps…), con su grupo. */
  patronesAcond: { id: string; nombre: string; grupo: string }[];
};

export function useMes(centroId: string, planId: string, mes: number) {
  const [d, setD] = useState<DatosMes | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const [plan, info, modelos, reglas, ejercicios, sala, patCal] = await Promise.all([
      supabase.from("planes").select("*").eq("id", planId).single(),
      supabase.from("plan_meses").select("*").eq("plan_id", planId).eq("mes", mes).maybeSingle(),
      supabase.from("modelos").select("*").eq("plan_id", planId).order("orden"),
      supabase.from("checklist_reglas").select("*").eq("plan_id", planId).order("orden"),
      supabase.from("ejercicios").select("id, nombre, patron_id, lateralidad").eq("centro_id", centroId).order("nombre"),
      supabase.from("salas").select("*").eq("centro_id", centroId).order("nombre").limit(1).maybeSingle(),
      supabase.from("patrones").select("id, nombre, grupo").eq("centro_id", centroId).in("grupo", ["Calentamiento", "Conditioning", "Tuning"]).order("orden"),
    ]);
    if (plan.error) { setError(plan.error.message); return; }
    const idsM = (modelos.data ?? []).map((m) => m.id);
    const [huecos, bloques] = idsM.length ? await Promise.all([
      supabase.from("huecos").select("*").in("modelo_id", idsM).order("orden"),
      supabase.from("bloques").select("*").in("modelo_id", idsM).eq("mes", mes).order("orden"),
    ]) : [{ data: [] }, { data: [] }];
    const idsH = (huecos.data ?? []).map((h) => h.id);
    const idsB = (bloques.data ?? []).map((b) => b.id);
    const [celdas, lineas, colocaciones] = await Promise.all([
      idsH.length ? supabase.from("plan_celdas").select("*").in("hueco_id", idsH).eq("mes", mes) : Promise.resolve({ data: [] }),
      idsB.length ? supabase.from("lineas").select("*").in("bloque_id", idsB).order("orden") : Promise.resolve({ data: [] }),
      sala.data && idsM.length ? supabase.from("colocaciones").select("*").eq("sala_id", sala.data.id).eq("mes", mes).in("modelo_id", idsM) : Promise.resolve({ data: [] }),
    ]);
    const sinGrupo = (g: string) => (patCal.data ?? []).filter((p) => p.grupo === g).map(({ id, nombre }) => ({ id, nombre }));
    const cal = sinGrupo("Calentamiento");
    const acond = (patCal.data ?? []).filter((p) => p.grupo === "Conditioning" || p.grupo === "Tuning") as { id: string; nombre: string; grupo: string }[];
    setD({ plan: plan.data, info: info.data, modelos: modelos.data ?? [], huecos: huecos.data ?? [],
      celdas: celdas.data ?? [], bloques: bloques.data ?? [], lineas: lineas.data ?? [],
      reglas: reglas.data ?? [], ejercicios: ejercicios.data ?? [],
      sala: sala.data, colocaciones: colocaciones.data ?? [], idsCalentamiento: cal.map((p) => p.id), patronesCalentamiento: cal, patronesAcond: acond });
  }, [centroId, planId, mes]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial de datos
  useEffect(() => { cargar(); }, [cargar]);
  return { d, setD, error, cargar };
}

export const nombreLinea = (l: Linea, ejercicios: Ejercicio[]) =>
  ejercicios.find((e) => e.id === l.ejercicio_id)?.nombre ?? l.texto ?? "";

/** Cuántas líneas de un modelo cumplen una marca (por nombre o marcada a mano). */
export function contarMarca(marca: string, lineas: Linea[], ejercicios: Ejercicio[]) {
  const m = marca.toLowerCase();
  return lineas.filter((l) => {
    const t = nombreLinea(l, ejercicios).toLowerCase();
    return l.marcas?.includes(marca) || t.includes(m) || (m === "heel off" && /\bho\b/.test(t));
  }).length;
}
