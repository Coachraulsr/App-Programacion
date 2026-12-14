"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import Shell from "@/components/Shell";
import PlanoSala, { type Elemento } from "@/components/PlanoSala";
import { useGuardadoDiferido } from "@/lib/useGuardadoDiferido";
import { supabase } from "@/lib/supabase";
import { generarFicha, sincronizarConPlan } from "@/lib/fichas";
import { contarMarca, nombreLinea, useMes, type DatosMes } from "@/lib/useMes";
import type { Bloque, Centro, Linea, Modelo } from "@/lib/tipos";

export default function PaginaMes() {
  return <Suspense fallback={<p className="p-8 text-sm text-slate-500">Cargando…</p>}><ConParams /></Suspense>;
}

function ConParams() {
  const { id, mes } = useParams<{ id: string; mes: string }>();
  return <Shell>{(centro) => <EditorMes centro={centro} planId={id} mes={Number(mes)} />}</Shell>;
}

function EditorMes({ centro, planId, mes }: { centro: Centro; planId: string; mes: number }) {
  const { d, setD, error, cargar } = useMes(centro.id, planId, mes);
  const [aviso, setAviso] = useState<string | null>(null);
  const editor = centro.rol !== "entrenador";
  const autogen = useRef(false);

  // Al abrir el mes, las sesiones que aún no existen se generan solas desde el plan.
  useEffect(() => {
    if (!d || !editor || autogen.current) return;
    autogen.current = true;
    const faltan = d.modelos.filter((m) => !d.bloques.some((b) => b.modelo_id === m.id));
    if (!faltan.length) return;
    (async () => {
      for (const m of faltan) {
        await generarFicha(m.id, mes, d.huecos.filter((h) => h.modelo_id === m.id), d.celdas,
          d.info?.estructura ?? null, d.info?.conditioning ?? null, d.info?.tuning ?? null);
      }
      cargar();
    })();
  }, [d, editor, mes, cargar]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!d) return <p className="text-sm text-slate-500">Cargando…</p>;

  async function generar(m: Modelo) {
    setAviso("Generando ficha…");
    try {
      await generarFicha(m.id, mes, d!.huecos.filter((h) => h.modelo_id === m.id), d!.celdas,
        d!.info?.estructura ?? null, d!.info?.conditioning ?? null, d!.info?.tuning ?? null);
      setAviso(null); cargar();
    } catch (e) { setAviso((e as Error).message); }
  }
  async function sincronizar() {
    const n = await sincronizarConPlan(d!.lineas, d!.celdas, mes);
    setAviso(n ? `${n} ejercicios actualizados desde el plan.` : "La ficha ya coincide con el plan.");
    cargar();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline gap-3">
        <Link href={`/planes/${planId}`} className="text-sm text-slate-500 hover:underline">← {d.plan.nombre}</Link>
        <h1 className="text-xl font-semibold">Sesiones de {d.info?.nombre || `Mes ${mes}`}</h1>
        <span className="text-sm text-slate-500">{[d.info?.estructura, d.info?.tematica].filter(Boolean).join(" · ")}</span>
        <span className="ml-auto flex gap-2">
          {editor && <button className="boton-sec" onClick={sincronizar}>Traer cambios del plan</button>}
          <Link href={`/planes/${planId}/mes/${mes}/ficha`} className="boton">Ver ficha para el equipo</Link>
        </span>
      </div>
      {aviso && <p className="text-sm text-slate-600">{aviso}</p>}
      <datalist id="lista-ejercicios">{d.ejercicios.map((e) => <option key={e.id} value={e.nombre} />)}</datalist>
      <datalist id="lista-calentamiento">
        {d.ejercicios.filter((e) => e.patron_id && d.idsCalentamiento.includes(e.patron_id)).map((e) => <option key={e.id} value={e.nombre} />)}
      </datalist>
      <div className="grid gap-6 2xl:grid-cols-3">
        {d.modelos.map((m) => {
          const bloques = d.bloques.filter((b) => b.modelo_id === m.id).sort((a, b) => a.orden - b.orden);
          return (
            <section key={m.id} className="space-y-3 rounded-xl bg-white p-4 shadow-sm">
              <div className="flex items-baseline gap-2">
                <h2 className="font-semibold">{m.nombre}</h2>
                <span className="text-sm text-slate-500">{m.dias}</span>
              </div>
              {!bloques.length ? (
                editor ? <button className="boton-sec" onClick={() => generar(m)}>Generando sesión… (si no aparece, pulsa aquí)</button>
                  : <p className="text-sm text-slate-500">Aún sin ficha.</p>
              ) : (
                <>
                  <ChecklistModelo d={d} bloques={bloques} />
                  {bloques.map((b) => <EditorBloque key={b.id} d={d} setD={setD} b={b} editor={editor} centroId={centro.id} recargar={cargar} />)}
                  {editor && <NuevoBloque modelo={m} mes={mes} orden={bloques.length} recargar={cargar} />}
                  <PlanoModelo d={d} setD={setD} modelo={m} mes={mes} bloques={bloques} editor={editor} />
                </>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function ChecklistModelo({ d, bloques }: { d: DatosMes; bloques: Bloque[] }) {
  const lineas = d.lineas.filter((l) => bloques.some((b) => b.id === l.bloque_id));
  return (
    <div className="flex flex-wrap gap-1 text-xs">
      {d.reglas.map((r) => {
        const n = contarMarca(r.marca, lineas, d.ejercicios);
        return <span key={r.id} className={`rounded px-1.5 py-0.5 ${n >= r.minimo ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{r.marca} {n}/{r.minimo}</span>;
      })}
    </div>
  );
}

function NuevoBloque({ modelo, mes, orden, recargar }: { modelo: Modelo; mes: number; orden: number; recargar: () => void }) {
  async function crear() {
    const nombre = prompt("Nombre del bloque (p. ej. Bloc 3, Core, Finisher)");
    if (!nombre) return;
    await supabase.from("bloques").insert({ modelo_id: modelo.id, mes, nombre, orden });
    recargar();
  }
  return <button className="boton-mini" onClick={crear}>+ añadir bloque</button>;
}

function EditorBloque({ d, setD, b, editor, centroId, recargar }: {
  d: DatosMes; setD: (d: DatosMes) => void; b: Bloque; editor: boolean; centroId: string; recargar: () => void;
}) {
  const lineas = d.lineas.filter((l) => l.bloque_id === b.id).sort((a, x) => a.orden - x.orden);
  const esWarmUp = b.nombre.toLowerCase().startsWith("warm");
  const esLibre = b.texto_libre !== null && !lineas.length;
  const semanas = Array.from({ length: b.num_semanas }, (_, i) => i);

  const setBloque = (c: Partial<Bloque>) => setD({ ...d, bloques: d.bloques.map((x) => (x.id === b.id ? { ...x, ...c } : x)) });
  const guardarBloque = async (c: Partial<Bloque>) => { setBloque(c); await supabase.from("bloques").update(c).eq("id", b.id); };
  const setLinea = (l: Linea, c: Partial<Linea>) => setD({ ...d, lineas: d.lineas.map((x) => (x.id === l.id ? { ...x, ...c } : x)) });
  const guardarLinea = async (l: Linea, c: Partial<Linea>) => { setLinea(l, c); await supabase.from("lineas").update(c).eq("id", l.id); };

  async function elegir(l: Linea, nombre: string) {
    const limpio = nombre.trim();
    if (limpio === nombreLinea(l, d.ejercicios)) return;
    const ej = d.ejercicios.find((e) => e.nombre.toLowerCase() === limpio.toLowerCase());
    if (ej || esWarmUp || !limpio) return guardarLinea(l, { ejercicio_id: ej?.id ?? null, texto: ej ? null : limpio });
    if (confirm(`"${limpio}" no está en la biblioteca. ¿Añadirlo?`)) {
      const { data } = await supabase.from("ejercicios").insert({ centro_id: centroId, nombre: limpio }).select("id, nombre, patron_id, lateralidad").single();
      if (data) { await supabase.from("lineas").update({ ejercicio_id: data.id, texto: null }).eq("id", l.id); recargar(); }
    } else guardarLinea(l, { ejercicio_id: null, texto: limpio });
  }
  async function nuevaLinea() {
    await supabase.from("lineas").insert({ bloque_id: b.id, orden: lineas.length, semanas: esWarmUp ? [] : Array(b.num_semanas).fill("") });
    recargar();
  }
  async function borrarLinea(l: Linea) { await supabase.from("lineas").delete().eq("id", l.id); recargar(); }
  async function borrarBloque() {
    if (!confirm(`¿Borrar el bloque ${b.nombre}?`)) return;
    await supabase.from("bloques").delete().eq("id", b.id); recargar();
  }
  async function moverLinea(l: Linea, dir: -1 | 1) {
    const i = lineas.findIndex((x) => x.id === l.id), j = i + dir;
    if (j < 0 || j >= lineas.length) return;
    const lista = [...lineas]; [lista[i], lista[j]] = [lista[j], lista[i]];
    await Promise.all(lista.map((x, k) => supabase.from("lineas").update({ orden: k }).eq("id", x.id)));
    recargar();
  }

  return (
    <div className="rounded-lg border border-slate-200">
      <div className="flex items-center gap-1 bg-slate-800 px-2 py-1 text-white">
        <input className="campo w-28 font-semibold text-white hover:border-slate-500 focus:text-slate-900" disabled={!editor} value={b.nombre}
          onChange={(e) => setBloque({ nombre: e.target.value })} onBlur={(e) => guardarBloque({ nombre: e.target.value })} />
        <input className="campo w-28 text-slate-200 hover:border-slate-500 focus:text-slate-900" placeholder="formato" disabled={!editor} value={b.formato ?? ""}
          onChange={(e) => setBloque({ formato: e.target.value })} onBlur={(e) => guardarBloque({ formato: e.target.value })} />
        <input className="campo w-32 text-slate-200 hover:border-slate-500 focus:text-slate-900" placeholder="timing" disabled={!editor} value={b.timing ?? ""}
          onChange={(e) => setBloque({ timing: e.target.value })} onBlur={(e) => guardarBloque({ timing: e.target.value })} />
        {editor && !esWarmUp && !esLibre && (
          <span className="ml-auto flex items-center gap-1 text-xs text-slate-300">
            sem.
            <button className="boton-mini text-slate-300" onClick={() => b.num_semanas > 1 && guardarBloque({ num_semanas: b.num_semanas - 1 })}>−</button>
            {b.num_semanas}
            <button className="boton-mini text-slate-300" onClick={() => guardarBloque({ num_semanas: b.num_semanas + 1 })}>+</button>
          </span>
        )}
        {editor && <button className={`boton-mini text-slate-300 ${esWarmUp || esLibre ? "ml-auto" : ""}`} onClick={borrarBloque}>✕</button>}
      </div>
      {esWarmUp && editor && (
        <p className="px-2 pt-1 text-[11px] text-slate-500">
          Guía: movilidad / respiración 4&apos; · control motor 2&apos; · dinámico 4&apos; (plyo extensiva, coordinación). Al escribir, te sugiere los ejercicios de calentamiento de la biblioteca.
        </p>
      )}
      {esLibre ? (
        <textarea className="campo min-h-28 resize-y" disabled={!editor} value={b.texto_libre ?? ""}
          onChange={(e) => setBloque({ texto_libre: e.target.value })} onBlur={(e) => guardarBloque({ texto_libre: e.target.value })} />
      ) : (
        <table className="w-full text-sm">
          {!esWarmUp && (
            <thead><tr className="text-left text-xs text-slate-500">
              <th className="px-2 font-medium">Ejercicio</th><th className="w-28 font-medium">Prog-reg</th>
              {semanas.map((s) => <th key={s} className="w-12 font-medium">S{s + 1}</th>)}<th className="w-6" />
            </tr></thead>
          )}
          <tbody>
            {lineas.map((l) => (
              <tr key={l.id} className="group border-t border-slate-100">
                <td className="px-1">
                  <input key={nombreLinea(l, d.ejercicios)} className="campo" list={esWarmUp ? "lista-calentamiento" : "lista-ejercicios"} disabled={!editor}
                    placeholder={esWarmUp ? "Escribe o elige de la biblioteca de calentamiento" : undefined}
                    defaultValue={nombreLinea(l, d.ejercicios)} onBlur={(e) => elegir(l, e.target.value)} />
                  {!esWarmUp && (
                    <div className="flex flex-wrap gap-1 pl-1.5">
                      {d.reglas.map((r) => {
                        const on = l.marcas?.includes(r.marca);
                        return editor || on ? (
                          <button key={r.id} disabled={!editor}
                            onClick={() => guardarLinea(l, { marcas: on ? l.marcas.filter((x) => x !== r.marca) : [...(l.marcas ?? []), r.marca] })}
                            className={`rounded px-1 text-[10px] ${on ? "bg-slate-700 text-white" : "invisible bg-slate-100 text-slate-400 group-hover:visible"}`}>
                            {r.marca}
                          </button>
                        ) : null;
                      })}
                    </div>
                  )}
                </td>
                {!esWarmUp && (
                  <>
                    <td><input className="campo text-xs" disabled={!editor} value={l.prog_reg ?? ""}
                      onChange={(e) => setLinea(l, { prog_reg: e.target.value })} onBlur={(e) => guardarLinea(l, { prog_reg: e.target.value })} /></td>
                    {semanas.map((s) => (
                      <td key={s}><input className="campo text-xs" disabled={!editor} value={l.semanas?.[s] ?? ""}
                        onChange={(e) => { const v = [...(l.semanas ?? [])]; v[s] = e.target.value; setLinea(l, { semanas: v }); }}
                        onBlur={() => guardarLinea(l, { semanas: l.semanas })} /></td>
                    ))}
                  </>
                )}
                <td className="w-14 whitespace-nowrap text-right">
                  {editor && (
                    <span className="invisible group-hover:visible">
                      <button className="boton-mini" onClick={() => moverLinea(l, -1)}>↑</button>
                      <button className="boton-mini" onClick={() => moverLinea(l, 1)}>↓</button>
                      <button className="boton-mini" onClick={() => borrarLinea(l)}>✕</button>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {editor && !esLibre && <button className="boton-mini m-1" onClick={nuevaLinea}>+ línea</button>}
    </div>
  );
}

function PlanoModelo({ d, setD, modelo, mes, bloques, editor }: {
  d: DatosMes; setD: (d: DatosMes) => void; modelo: Modelo; mes: number; bloques: Bloque[]; editor: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const guardar = useGuardadoDiferido(async (els: Elemento[]) => {
    const { error } = await supabase.from("colocaciones")
      .upsert({ sala_id: d.sala!.id, modelo_id: modelo.id, mes, elementos: els }, { onConflict: "sala_id,modelo_id,mes" });
    if (error) alert(error.message);
  });
  if (!d.sala) return <p className="text-xs text-slate-500">Para colocar el material, primero dibuja la sala en <Link href="/sala" className="underline">Sala</Link>.</p>;
  const col = d.colocaciones.find((c) => c.modelo_id === modelo.id);
  const elementos = col?.elementos ?? d.sala.base;
  function cambiar(els: Elemento[]) {
    const resto = d.colocaciones.filter((c) => c.modelo_id !== modelo.id);
    setD({ ...d, colocaciones: [...resto, { sala_id: d.sala!.id, modelo_id: modelo.id, mes, elementos: els }] });
    guardar(els);
  }
  return (
    <div className="rounded-lg border border-slate-200 p-2">
      <button className="text-sm font-medium" onClick={() => setAbierto(!abierto)}>{abierto ? "▾" : "▸"} Plano de sala {col ? "" : "(aún igual que el base)"}</button>
      {abierto && (
        <div className="mt-2 space-y-2">
          <PlanoSala ancho={d.sala.ancho_m} largo={d.sala.largo_m} elementos={elementos} editable={editor}
            bloques={bloques.filter((b) => !b.nombre.toLowerCase().startsWith("warm")).map((b) => b.nombre)} onChange={cambiar} />
          {editor && col && (
            <button className="boton-mini" onClick={() => confirm("¿Volver al plano base de la sala?") && cambiar(d.sala!.base)}>Volver al plano base</button>
          )}
        </div>
      )}
    </div>
  );
}
