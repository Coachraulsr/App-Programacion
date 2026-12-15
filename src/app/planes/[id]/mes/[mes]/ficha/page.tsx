"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import Shell from "@/components/Shell";
import PlanoSala from "@/components/PlanoSala";
import { nombreLinea, useMes } from "@/lib/useMes";
import { calcularHorarios } from "@/lib/fichas";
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
  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!d) return <p className="text-sm text-slate-500">Cargando…</p>;

  return (
    <div className="mx-auto max-w-[1400px] space-y-3 print:max-w-none">
      <style>{`@media print { @page { size: A4 landscape; margin: 8mm; } body { background: white; } }`}</style>
      <div className="flex items-baseline gap-3 print:hidden">
        <Link href={`/planes/${planId}/mes/${mes}`} className="text-sm text-slate-500 hover:underline">← Editar mes</Link>
        <button className="boton ml-auto" onClick={() => window.print()}>Imprimir / PDF</button>
      </div>
      <header className="flex items-baseline gap-3 border-b-2 border-slate-900 pb-1">
        <h1 className="text-lg font-bold uppercase">{centro.nombre} · {d.info?.nombre || `Mes ${mes}`}</h1>
        <span className="text-sm text-slate-600">{[d.info?.estructura, d.info?.tematica].filter(Boolean).join(" · ")}</span>
      </header>
      <div className="grid gap-3 md:grid-cols-3 print:grid-cols-3">
        {d.modelos.map((m) => {
          const bloques = d.bloques.filter((b) => b.modelo_id === m.id).sort((a, b) => a.orden - b.orden);
          const horarios = calcularHorarios(bloques);
          return (
            <section key={m.id} className="break-inside-avoid space-y-1.5 rounded-lg bg-white p-2 text-[11px] leading-tight shadow-sm print:shadow-none">
              <h2 className="text-center text-xs font-bold uppercase">{m.dias || m.nombre}</h2>
              {!bloques.length && <p className="text-slate-400">Sin ficha todavía.</p>}
              {bloques.map((b) => {
                const lineas = d.lineas.filter((l) => l.bloque_id === b.id).sort((a, x) => a.orden - x.orden)
                  .filter((l) => nombreLinea(l, d.ejercicios));
                const warm = b.nombre.toLowerCase().startsWith("warm");
                const sem = Array.from({ length: b.num_semanas }, (_, i) => i);
                return (
                  <div key={b.id} className="border border-slate-300">
                    <div className="flex gap-1 bg-slate-800 px-1.5 py-0.5 font-semibold text-white print:bg-slate-800 print:[print-color-adjust:exact]">
                      <span>{b.nombre}</span><span className="font-normal">{b.formato}</span>
                      {horarios.get(b.id)?.texto && <span className="ml-auto font-normal">({horarios.get(b.id)!.texto})</span>}
                    </div>
                    {b.texto_libre !== null && !lineas.length ? (
                      <p className="whitespace-pre-line px-1.5 py-1">{b.texto_libre}</p>
                    ) : (
                      <table className="w-full">
                        {!warm && <thead><tr className="text-left text-slate-500">
                          <th className="px-1 font-medium" /><th className="font-medium">Prog-reg</th>
                          {sem.map((s) => <th key={s} className="w-8 font-medium">S{s + 1}</th>)}
                        </tr></thead>}
                        <tbody>
                          {lineas.map((l) => (
                            <tr key={l.id} className="border-t border-slate-200">
                              <td className="px-1 py-0.5 font-medium">{nombreLinea(l, d.ejercicios)}</td>
                              {warm && <td className="text-slate-600">{l.prog_reg}</td>}
                              {!warm && <><td className="text-slate-600">{l.prog_reg}</td>
                                {sem.map((s) => <td key={s}>{l.semanas?.[s]}</td>)}</>}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                );
              })}
              {d.sala && (() => {
                const col = d.colocaciones.find((c) => c.modelo_id === m.id);
                const elementos = col?.elementos ?? d.sala.base;
                return elementos.length ? (
                  <div className="break-inside-avoid">
                    <div className="font-semibold">Plano de sala</div>
                    <PlanoSala ancho={d.sala.ancho_m} largo={d.sala.largo_m} elementos={elementos} editable={false} alto={260}
                      bloques={bloques.filter((b) => !b.nombre.toLowerCase().startsWith("warm")).map((b) => b.nombre)} />
                  </div>
                ) : null;
              })()}
            </section>
          );
        })}
      </div>
    </div>
  );
}
