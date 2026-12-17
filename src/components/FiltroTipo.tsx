"use client";
import { TIPOS_PLAN } from "@/lib/formato";

/** Filtro por tipo de plan (Grupos, Vida Activa, Camp…). Solo sale si hay más de un tipo. */
export default function FiltroTipo({ valor, onCambio, tipos }: { valor: string; onCambio: (t: string) => void; tipos: string[] }) {
  if (tipos.length < 2) return null;
  const orden = [...tipos].sort((a, b) => (TIPOS_PLAN.indexOf(a) + 99 * +!TIPOS_PLAN.includes(a)) - (TIPOS_PLAN.indexOf(b) + 99 * +!TIPOS_PLAN.includes(b)));
  const chip = (t: string, texto: string) => (
    <button key={t} onClick={() => onCambio(t)}
      className={`rounded-full px-3 py-0.5 text-sm ${valor === t ? "bg-slate-900 text-white" : "bg-white text-slate-600 hover:bg-slate-100"}`}>{texto}</button>
  );
  return <div className="my-2 flex flex-wrap gap-1.5">{chip("", "Todos")}{orden.map((t) => chip(t, t))}</div>;
}
