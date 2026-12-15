"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useState } from "react";
import Shell from "@/components/Shell";
import { ESTILOS_HOJA, FichaSesion, type Letra } from "@/components/FichaSesion";
import { useMes } from "@/lib/useMes";
import type { Centro } from "@/lib/tipos";

export default function PaginaFicha() {
  return <Suspense fallback={<p className="p-8 text-sm text-slate-500">Cargando…</p>}><ConParams /></Suspense>;
}

function ConParams() {
  const { id, mes } = useParams<{ id: string; mes: string }>();
  return <Shell>{(centro) => <Ficha centro={centro} planId={id} mes={Number(mes)} />}</Shell>;
}

function Ficha({ centro, planId, mes }: { centro: Centro; planId: string; mes: number }) {
  const { d, error } = useMes(centro.id, planId, mes);
  const [modelo, setModelo] = useState<string>("todos");
  const [modo, setModo] = useState<"1" | "2">("1");
  const [letra, setLetra] = useState<Letra>("m");
  const [noCaben, setNoCaben] = useState<Record<string, boolean>>({});
  const avisar = useCallback((id: string, v: boolean) =>
    setNoCaben((p) => (p[id] === v ? p : { ...p, [id]: v })), []);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!d) return <p className="text-sm text-slate-500">Cargando…</p>;

  const modelos = d.modelos.filter((m) => modelo === "todos" || m.id === modelo);
  const problemas = modelos.filter((m) => noCaben[m.id]).map((m) => m.nombre);
  const opcion = (activo: boolean) => `rounded-md px-3 py-1 text-sm ${activo ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`;

  return (
    <div className="space-y-4">
      <style>{ESTILOS_HOJA}</style>
      <div className="mx-auto flex max-w-[297mm] flex-wrap items-center gap-x-5 gap-y-2 print:hidden">
        <Link href={`/planes/${planId}/mes/${mes}`} className="text-sm text-slate-500 hover:underline">← Editar mes</Link>
        <div className="flex gap-1 rounded-lg border border-slate-200 bg-white p-0.5">
          {d.modelos.map((m) => <button key={m.id} className={opcion(modelo === m.id)} onClick={() => setModelo(m.id)}>{m.nombre}</button>)}
          <button className={opcion(modelo === "todos")} onClick={() => setModelo("todos")}>Todos</button>
        </div>
        <div className="flex gap-1 rounded-lg border border-slate-200 bg-white p-0.5" title="Cómo repartir cada sesión en el papel">
          <button className={opcion(modo === "1")} onClick={() => setModo("1")}>1 hoja (entreno + plano)</button>
          <button className={opcion(modo === "2")} onClick={() => setModo("2")}>2 caras (plano detrás)</button>
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5 text-sm">
          <span className="px-2 text-slate-500">Letra</span>
          {(["s", "m", "l"] as Letra[]).map((l) => (
            <button key={l} className={opcion(letra === l)} onClick={() => setLetra(l)}>{{ s: "Pequeña", m: "Normal", l: "Grande" }[l]}</button>
          ))}
        </div>
        <button className="boton ml-auto" onClick={() => window.print()}>Imprimir / PDF</button>
        {problemas.length > 0 && (
          <p className="w-full rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {modo === "1"
              ? <>No cabe bien en una hoja ({problemas.join(", ")}). <button className="font-semibold underline" onClick={() => setModo("2")}>Pasar a 2 caras</button>{letra !== "s" && <> o <button className="font-semibold underline" onClick={() => setLetra(letra === "l" ? "m" : "s")}>bajar la letra</button></>}.</>
              : <>El entreno no cabe en una cara ({problemas.join(", ")}). {letra !== "s" ? <button className="font-semibold underline" onClick={() => setLetra(letra === "l" ? "m" : "s")}>Bajar la letra</button> : "Recorta texto en la sesión"}.</>}
          </p>
        )}
        {modo === "2" && <p className="w-full text-xs text-slate-500">Al imprimir, elige «A doble cara» (girar por el lado corto) para que el plano quede detrás del entreno.</p>}
      </div>
      <div className="overflow-x-auto print:overflow-visible">
        {modelos.map((m) => {
          const col = d.colocaciones.find((c) => c.modelo_id === m.id);
          return (
            <FichaSesion key={m.id} modo={modo} letra={letra} onNoCabe={(v) => avisar(m.id, v)}
              datos={{
                centro: centro.nombre, mes: d.info?.nombre || `Mes ${mes}`,
                estructura: d.info?.estructura ?? null, tematica: d.info?.tematica ?? null,
                modelo: m, bloques: d.bloques.filter((b) => b.modelo_id === m.id),
                lineas: d.lineas, ejercicios: d.ejercicios,
                sala: d.sala ? { ancho: d.sala.ancho_m, largo: d.sala.largo_m, elementos: col?.elementos ?? d.sala.base } : null,
              }} />
          );
        })}
      </div>
    </div>
  );
}
