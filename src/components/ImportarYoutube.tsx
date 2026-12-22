"use client";
import { useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Ejercicio, Patron } from "@/lib/tipos";
import { normalizar, proponerEnlaces, type Propuesta } from "@/lib/videos";
import { estimarPatron } from "@/lib/estimarPatron";

const CLAVE_CANAL = "hma-canal-youtube";
const NUEVO = "__nuevo__";

type Fila = Propuesta & {
  marcado: boolean;
  /** Id del ejercicio elegido, NUEVO para crearlo con el nombre del vídeo, o "" para ninguno. */
  elegido: string;
  /** Poner al ejercicio el nombre del vídeo. */
  renombrar: boolean;
  /** Patrón del ejercicio nuevo (opcional: se puede poner después en Biblioteca → Sin patrón). */
  patron: string;
  /** Por qué se propone ese patrón (si es estimado). */
  motivo: string | null;
};

const TEXTO_TIPO: Record<Propuesta["tipo"], string> = {
  seguro: "Coincide por nombre", ya: "Ya enlazado, con otro nombre", sugerido: "Parecido: revísalo", nada: "No está en la biblioteca",
};

/**
 * Descarga los vídeos del canal de YouTube y propone qué hacer con cada uno: enlazarlo a un ejercicio
 * (y, si se quiere, ponerle el nombre del vídeo) o crear un ejercicio nuevo con ese nombre.
 * No cambia nada hasta pulsar «Guardar».
 */
export default function ImportarYoutube({ ejercicios, patrones, centroId, onHecho, onCerrar }: {
  ejercicios: Ejercicio[]; patrones: Patron[]; centroId: string; onHecho: () => void; onCerrar: () => void;
}) {
  const [canal, setCanal] = useState(() => (typeof window !== "undefined" && localStorage.getItem(CLAVE_CANAL)) || "");
  const [estado, setEstado] = useState<string | null>(null);
  const [filas, setFilas] = useState<Fila[]>([]);
  const [ocupado, setOcupado] = useState(false);

  const libres = useMemo(() => ejercicios.filter((e) => !e.video_url).sort((a, b) => a.nombre.localeCompare(b.nombre)), [ejercicios]);
  const nombres = useMemo(() => new Map(ejercicios.map((e) => [normalizar(e.nombre), e.id])), [ejercicios]);
  /** Otro ejercicio ya se llama así: no se renombra para no tener dos iguales. */
  const nombreOcupado = (f: Fila) => { const id = nombres.get(normalizar(f.nombre)); return !!id && id !== f.elegido; };

  async function buscar() {
    setOcupado(true); setEstado("Buscando vídeos…"); setFilas([]);
    localStorage.setItem(CLAVE_CANAL, canal.trim());
    const { data } = await supabase.auth.getSession();
    const r = await fetch(`/api/youtube?canal=${encodeURIComponent(canal.trim())}`, {
      headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` },
    }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    setOcupado(false);
    if (!r || !r.ok || !j) { setEstado(j?.error ?? "No se ha podido conectar con YouTube."); return; }
    const props = proponerEnlaces(j.videos, ejercicios);
    setFilas(props.map((p) => {
      const est = estimarPatron(p.nombre, ejercicios, patrones);
      return {
        ...p,
        marcado: p.tipo === "seguro" || p.tipo === "ya",
        elegido: p.ejercicio?.id ?? (nombres.has(normalizar(p.nombre)) ? "" : NUEVO),
        renombrar: true,
        patron: est?.patronId ?? "",
        motivo: est?.motivo ?? null,
      };
    }));
    const sin = j.videos.length - props.length;
    setEstado(`${j.canal}: ${j.videos.length} vídeos${sin ? `, ${sin} ya enlazados y con el mismo nombre` : ""}.`);
  }

  async function guardar() {
    const usados = new Set<string>();
    const hacer = filas.filter((f) => f.marcado && f.elegido && (f.elegido === NUEVO || (!usados.has(f.elegido) && usados.add(f.elegido))));
    if (!hacer.length) return;
    setOcupado(true);
    const hechas: Fila[] = [];
    for (const [i, f] of hacer.entries()) {
      setEstado(`Guardando ${i + 1} de ${hacer.length}…`);
      const { error } = f.elegido === NUEVO
        ? await supabase.from("ejercicios").insert({ centro_id: centroId, nombre: f.nombre, patron_id: f.patron || null, video_url: f.video.url })
        : await supabase.from("ejercicios").update({
            video_url: f.video.url, ...(f.renombrar && !nombreOcupado(f) ? { nombre: f.nombre } : {}),
          }).eq("id", f.elegido);
      if (error) {
        setOcupado(false); onHecho(); setFilas(filas.filter((x) => !hechas.includes(x)));
        setEstado(error.message.includes("video_url") ? "Falta ejecutar el SQL de los vídeos (0010) en Supabase." : "Error: " + error.message);
        return;
      }
      hechas.push(f);
    }
    setOcupado(false); onHecho();
    setFilas(filas.filter((f) => !hechas.includes(f)));
    const nuevos = hechas.filter((f) => f.elegido === NUEVO).length;
    setEstado(`Hecho: ${hechas.length - nuevos} enlazados${nuevos ? ` y ${nuevos} ejercicios nuevos` : ""}.`);
  }

  const cambiar = (i: number, c: Partial<Fila>) => setFilas(filas.map((f, k) => (k === i ? { ...f, ...c } : f)));
  const marcados = filas.filter((f) => f.marcado && f.elegido).length;
  const nuevosSinMarcar = filas.some((f) => f.elegido === NUEVO && !f.marcado);
  const grupos = useMemo(() => [...new Set(patrones.map((p) => p.grupo ?? "Otros"))], [patrones]);

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Vídeos de YouTube</h3>
        <button className="text-sm text-slate-500 hover:underline" onClick={onCerrar}>cerrar</button>
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); buscar(); }}>
        <input className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm" placeholder="Enlace del canal (youtube.com/@tucanal)"
          value={canal} onChange={(e) => setCanal(e.target.value)} required />
        <button className="boton" disabled={ocupado}>Buscar vídeos</button>
      </form>
      {estado && <p className="text-sm text-slate-600">{estado}</p>}
      {filas.length > 0 && (
        <>
          <p className="text-xs text-slate-500">
            Solo se guarda lo marcado. Al enlazar, el ejercicio pasa a llamarse como el vídeo (desmarca «nombre de YouTube» para dejar el suyo);
            el cambio de nombre sale en todos los planes. Los vídeos que no están en la biblioteca se crean como ejercicio nuevo;
            el patrón puedes ponerlo ahora o luego en «Sin patrón».
          </p>
          <div className="flex flex-wrap gap-2">
            {nuevosSinMarcar && (
              <button className="boton-sec text-xs" onClick={() => setFilas(filas.map((f) => (f.elegido === NUEVO ? { ...f, marcado: true } : f)))}>
                Marcar todos los nuevos
              </button>
            )}
            <button className="boton-sec text-xs" onClick={() => setFilas(filas.map((f) => ({ ...f, marcado: false })))}>Desmarcar todos</button>
          </div>
          <div className="max-h-[32rem] overflow-auto rounded-md border border-slate-100">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-white"><tr className="text-left text-xs text-slate-500">
                <th className="w-8" /><th className="py-1 font-medium">Vídeo</th><th className="font-medium">Qué hacer</th>
              </tr></thead>
              <tbody>
                {filas.map((f, i) => {
                  const ej = ejercicios.find((e) => e.id === f.elegido);
                  return (
                    <tr key={f.video.id} className={`border-t border-slate-100 align-top ${f.tipo === "sugerido" ? "bg-amber-50/40" : ""}`}>
                      <td className="px-2 pt-2"><input type="checkbox" className="h-4 w-4 cursor-pointer" checked={f.marcado} disabled={!f.elegido}
                        onChange={(e) => cambiar(i, { marcado: e.target.checked })} /></td>
                      <td className="py-1.5 pr-2">
                        <a href={f.video.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">▶ {f.nombre}</a>
                        <div className="text-[11px] text-slate-400">
                          {f.tipo === "nada" && nombres.has(normalizar(f.nombre)) ? "Ya hay un ejercicio con este nombre y otro vídeo" : TEXTO_TIPO[f.tipo]}
                        </div>
                      </td>
                      <td className="space-y-1 py-1 pr-2">
                        <select className="campo" value={f.elegido} onChange={(e) => cambiar(i, { elegido: e.target.value, marcado: !!e.target.value })}>
                          <option value="">— no hacer nada —</option>
                          {!nombres.has(normalizar(f.nombre)) && <option value={NUEVO}>+ Nuevo ejercicio: «{f.nombre}»</option>}
                          {f.tipo === "ya" && f.ejercicio && <option value={f.ejercicio.id}>{f.ejercicio.nombre}</option>}
                          {libres.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                        </select>
                        {f.elegido === NUEVO && (
                          <>
                          <select className={`campo text-xs ${f.motivo && f.patron ? "bg-sky-50" : ""}`} value={f.patron} onChange={(e) => cambiar(i, { patron: e.target.value, motivo: null })}>
                            <option value="">Sin patrón (lo pongo luego)</option>
                            {grupos.map((g) => (
                              <optgroup key={g} label={g}>
                                {patrones.filter((p) => (p.grupo ?? "Otros") === g).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                              </optgroup>
                            ))}
                          </select>
                          {f.motivo && f.patron && <p className="px-1 text-[11px] text-sky-700">Patrón estimado {f.motivo}: revísalo</p>}
                          </>
                        )}
                        {ej && ej.nombre.trim() !== f.nombre && (
                          nombreOcupado(f)
                            ? <p className="px-1 text-[11px] text-slate-400">Ya hay otro ejercicio llamado «{f.nombre}»: se queda como «{ej.nombre}».</p>
                            : <label className="flex items-center gap-1.5 px-1 text-[11px] text-slate-600">
                                <input type="checkbox" checked={f.renombrar} onChange={(e) => cambiar(i, { renombrar: e.target.checked })} />
                                Nombre de YouTube: «{ej.nombre}» → «{f.nombre}»
                              </label>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button className="boton" disabled={ocupado || !marcados} onClick={guardar}>Guardar {marcados} vídeos</button>
        </>
      )}
    </div>
  );
}
