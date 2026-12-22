"use client";
import { useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Ejercicio, Patron } from "@/lib/tipos";
import { estimarPatron } from "@/lib/estimarPatron";

/**
 * Propone el patrón de todos los ejercicios que no tienen. Cada fila sale con el patrón estimado
 * (o vacío si no hay pista); se corrige lo que esté mal y se guarda de una vez.
 */
export default function EstimarPatrones({ ejercicios, patrones, onHecho, onCerrar }: {
  ejercicios: Ejercicio[]; patrones: Patron[]; onHecho: () => void; onCerrar: () => void;
}) {
  const sinPatron = useMemo(() => ejercicios.filter((e) => !e.patron_id).sort((a, b) => a.nombre.localeCompare(b.nombre)), [ejercicios]);
  const [elegidos, setElegidos] = useState<Record<string, { patron: string; motivo: string | null }>>(() =>
    Object.fromEntries(sinPatron.map((e) => {
      const est = estimarPatron(e.nombre, ejercicios, patrones);
      return [e.id, { patron: est?.patronId ?? "", motivo: est?.motivo ?? null }];
    })));
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const grupos = useMemo(() => [...new Set(patrones.map((p) => p.grupo ?? "Otros"))], [patrones]);
  const aGuardar = sinPatron.filter((e) => elegidos[e.id]?.patron);

  async function guardar() {
    setOcupado(true);
    for (const [i, e] of aGuardar.entries()) {
      setEstado(`Guardando ${i + 1} de ${aGuardar.length}…`);
      const { error } = await supabase.from("ejercicios").update({ patron_id: elegidos[e.id].patron }).eq("id", e.id);
      if (error) { setOcupado(false); setEstado("Error: " + error.message); onHecho(); return; }
    }
    setOcupado(false); setEstado(`Hecho: ${aGuardar.length} ejercicios con patrón.`); onHecho();
  }

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Estimar patrones</h3>
        <button className="text-sm text-slate-500 hover:underline" onClick={onCerrar}>cerrar</button>
      </div>
      {!sinPatron.length ? <p className="text-sm text-slate-600">{estado ?? "No hay ejercicios sin patrón."}</p> : (
        <>
          <p className="text-xs text-slate-500">
            Patrón propuesto para los {sinPatron.length} ejercicios sin patrón, según los ejercicios parecidos de tu biblioteca o palabras
            del nombre. Corrige los que estén mal; los que dejes en «— sin patrón —» no se tocan.
          </p>
          <div className="max-h-[32rem] overflow-auto rounded-md border border-slate-100">
            <table className="w-full text-sm">
              <tbody>
                {sinPatron.map((e) => {
                  const el = elegidos[e.id];
                  return (
                    <tr key={e.id} className="border-t border-slate-100 align-top first:border-t-0">
                      <td className="px-2 py-1.5 font-medium">
                        {e.video_url ? <a href={e.video_url} target="_blank" rel="noreferrer" className="hover:underline">▶ {e.nombre}</a> : e.nombre}
                      </td>
                      <td className="w-72 py-1 pr-2">
                        <select className={`campo text-xs ${el?.motivo && el.patron ? "bg-sky-50" : ""}`} value={el?.patron ?? ""}
                          onChange={(ev) => setElegidos({ ...elegidos, [e.id]: { patron: ev.target.value, motivo: null } })}>
                          <option value="">— sin patrón —</option>
                          {grupos.map((g) => (
                            <optgroup key={g} label={g}>
                              {patrones.filter((p) => (p.grupo ?? "Otros") === g).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                            </optgroup>
                          ))}
                        </select>
                        {el?.motivo && el.patron && <p className="px-1 text-[11px] text-sky-700">estimado {el.motivo}</p>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-3">
            <button className="boton" disabled={ocupado || !aGuardar.length} onClick={guardar}>Guardar {aGuardar.length} patrones</button>
            {estado && <span className="text-sm text-slate-600">{estado}</span>}
          </div>
        </>
      )}
    </div>
  );
}
