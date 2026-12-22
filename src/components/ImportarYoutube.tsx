"use client";
import { useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Ejercicio } from "@/lib/tipos";
import { proponerEnlaces, type Propuesta } from "@/lib/videos";

const CLAVE_CANAL = "hma-canal-youtube";

/**
 * Descarga los vídeos del canal de YouTube y propone a qué ejercicio va cada uno.
 * Los que coinciden por nombre salen marcados; los dudosos, con una sugerencia sin marcar para revisar.
 * No cambia nada hasta pulsar «Enlazar».
 */
export default function ImportarYoutube({ ejercicios, onHecho, onCerrar }: {
  ejercicios: Ejercicio[]; onHecho: () => void; onCerrar: () => void;
}) {
  const [canal, setCanal] = useState(() => (typeof window !== "undefined" && localStorage.getItem(CLAVE_CANAL)) || "");
  const [estado, setEstado] = useState<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [filas, setFilas] = useState<(Propuesta & { marcado: boolean; elegido: string })[]>([]);
  const [ocupado, setOcupado] = useState(false);

  const libres = useMemo(() => ejercicios.filter((e) => !e.video_url).sort((a, b) => a.nombre.localeCompare(b.nombre)), [ejercicios]);

  async function buscar() {
    setOcupado(true); setEstado("Buscando vídeos…"); setFilas([]); setTotal(null);
    localStorage.setItem(CLAVE_CANAL, canal.trim());
    const { data } = await supabase.auth.getSession();
    const r = await fetch(`/api/youtube?canal=${encodeURIComponent(canal.trim())}`, {
      headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` },
    }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    setOcupado(false);
    if (!r || !r.ok || !j) { setEstado(j?.error ?? "No se ha podido conectar con YouTube."); return; }
    const props = proponerEnlaces(j.videos, ejercicios);
    setTotal(j.videos.length);
    setFilas(props.map((p) => ({ ...p, marcado: p.seguro, elegido: p.ejercicio?.id ?? "" })));
    setEstado(`${j.canal}: ${j.videos.length} vídeos, ${j.videos.length - props.length} ya enlazados.`);
  }

  async function enlazar() {
    const usados = new Set<string>();
    const cambios = filas.filter((f) => f.marcado && f.elegido && !usados.has(f.elegido) && usados.add(f.elegido));
    if (!cambios.length) return;
    setOcupado(true); setEstado(`Enlazando ${cambios.length} vídeos…`);
    for (const f of cambios) {
      const { error } = await supabase.from("ejercicios").update({ video_url: f.video.url }).eq("id", f.elegido);
      if (error) {
        setOcupado(false);
        setEstado(error.message.includes("video_url")
          ? "Falta ejecutar el SQL de los vídeos (0010) en Supabase." : "Error: " + error.message);
        return;
      }
    }
    setOcupado(false); onHecho();
    setFilas(filas.filter((f) => !cambios.includes(f)));
    setEstado(`Hecho: ${cambios.length} vídeos enlazados.`);
  }

  const cambiar = (i: number, c: Partial<(typeof filas)[number]>) => setFilas(filas.map((f, k) => (k === i ? { ...f, ...c } : f)));
  const marcados = filas.filter((f) => f.marcado && f.elegido).length;
  const seguros = filas.filter((f) => f.seguro).length;

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Importar vídeos de YouTube</h3>
        <button className="text-sm text-slate-500 hover:underline" onClick={onCerrar}>cerrar</button>
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); buscar(); }}>
        <input className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm" placeholder="Enlace del canal (youtube.com/@tucanal)"
          value={canal} onChange={(e) => setCanal(e.target.value)} required />
        <button className="boton" disabled={ocupado}>Buscar vídeos</button>
      </form>
      {estado && <p className="text-sm text-slate-600">{estado}</p>}
      {total !== null && filas.length > 0 && (
        <>
          <p className="text-xs text-slate-500">
            {seguros} coinciden por nombre y ya están marcados. El resto llevan una sugerencia: revísala, cámbiala si hace falta y márcala.
            Solo se enlaza lo marcado. Los ejercicios que ya tienen vídeo no salen en la lista.
          </p>
          <div className="max-h-[28rem] overflow-auto rounded-md border border-slate-100">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white"><tr className="text-left text-xs text-slate-500">
                <th className="w-8" /><th className="py-1 font-medium">Vídeo</th><th className="font-medium">Ejercicio</th>
              </tr></thead>
              <tbody>
                {filas.map((f, i) => (
                  <tr key={f.video.id} className={`border-t border-slate-100 ${f.seguro ? "" : "bg-amber-50/40"}`}>
                    <td className="px-2"><input type="checkbox" checked={f.marcado} disabled={!f.elegido}
                      onChange={(e) => cambiar(i, { marcado: e.target.checked })} /></td>
                    <td className="py-1 pr-2"><a href={f.video.url} target="_blank" rel="noreferrer" className="hover:underline">▶ {f.video.titulo}</a></td>
                    <td className="pr-2">
                      <select className="campo" value={f.elegido} onChange={(e) => cambiar(i, { elegido: e.target.value, marcado: !!e.target.value })}>
                        <option value="">— ninguno —</option>
                        {libres.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="boton" disabled={ocupado || !marcados} onClick={enlazar}>Enlazar {marcados} vídeos</button>
        </>
      )}
    </div>
  );
}
