"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { FORMATO_GRUPOS, fichaDe, formatoDe, TIPOS_BLOQUE, TIPOS_PLAN, tipoDePlan, type BloqueTpl, type FormatoPlan, type TipoBloque } from "@/lib/formato";
import type { Plan } from "@/lib/tipos";

/**
 * Formato del plan: tipo, cómo se llama cada periodo, qué bloques lleva cada sesión y con cuántos minutos,
 * columnas de progresión, checklist y conditioning/tuning. Se usa al generar sesiones nuevas.
 */
export default function EditorFormato({ plan, editor, centroId, onCambio }: {
  plan: Plan; editor: boolean; centroId: string; onCambio: (c: Partial<Plan>) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [otros, setOtros] = useState<{ id: string; nombre: string }[]>([]);
  const f = formatoDe(plan);
  const columnas = f.columnas.join(", ");
  const tipoColumnas = columnas === "Dosis" ? "dosis" : columnas === "S1, S2, S3, S4" ? "semanas" : "otras";
  // En los planes individuales no hay horario de clases.
  const individual = tipoDePlan(plan) === "Individual";
  const inicios = f.inicios.map((n) => String(n).padStart(2, "0")).join(", ");

  useEffect(() => {
    if (!abierto) return;
    supabase.from("planes").select("id, nombre").eq("centro_id", centroId).neq("id", plan.id).order("creado_en", { ascending: false })
      .then(({ data }) => setOtros(data ?? []));
  }, [abierto, centroId, plan.id]);

  const cambiar = (c: Partial<FormatoPlan>) => onCambio({ formato: { ...f, ...c } });
  const resumen = [
    tipoDePlan(plan), `por ${f.periodo.toLowerCase()}`,
    [...f.antes.map((b) => b.nombre), ...f.partes.map((p) => p.nombre), ...f.despues.map((b) => b.nombre)].join(" · "),
    f.columnas.join("-"),
  ].join(" · ");

  return (
    <section className="rounded-xl bg-white shadow-sm">
      <button className="flex w-full items-center gap-3 px-4 py-2.5 text-left" onClick={() => setAbierto(!abierto)}>
        <span className="text-sm font-semibold">Formato del plan</span>
        <span className="min-w-0 flex-1 truncate text-xs text-slate-500">{resumen}</span>
        <span className="text-xs text-sky-700">{abierto ? "cerrar" : editor ? "cambiar" : "ver"}</span>
      </button>
      {abierto && (
        <div className="space-y-4 border-t border-slate-100 px-4 py-3 text-sm">
          <p className="text-xs text-slate-500">
            Se aplica al generar sesiones nuevas. Las sesiones ya hechas no cambian (para aplicarlo, usa «Rehacer desde el plan» en la sesión).
          </p>
          <div className="flex flex-wrap gap-4">
            <label className="space-y-1">
              <span className="block text-xs text-slate-500">Tipo de plan</span>
              <select className="celda !w-40" disabled={!editor} value={tipoDePlan(plan)} onChange={(e) => onCambio({ tipo: e.target.value })}>
                {TIPOS_PLAN.map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-xs text-slate-500">Cada periodo es un…</span>
              <select className="celda !w-32" disabled={!editor} value={f.periodo} onChange={(e) => cambiar({ periodo: e.target.value })}>
                {["Mes", "Semana", "Fase", "Bloque", "Día"].map((p) => <option key={p}>{p}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-xs text-slate-500">Cómo se escribe la dosis</span>
              <select className="celda !w-56" disabled={!editor} value={tipoColumnas}
                onChange={(e) => e.target.value !== "otras" && cambiar({ columnas: e.target.value === "dosis" ? ["Dosis"] : ["S1", "S2", "S3", "S4"] })}>
                <option value="dosis">Una dosis (una casilla)</option>
                <option value="semanas">Una por semana (S1–S4, para progresar)</option>
                {tipoColumnas === "otras" && <option value="otras">Otras: {columnas}</option>}
              </select>
            </label>
            {!individual && (
              <label className="space-y-1">
                <span className="block text-xs text-slate-500">Las clases empiezan a los minutos</span>
                <input key={inicios} className="celda !w-40" disabled={!editor} defaultValue={inicios} placeholder="00, 15, 30, 45"
                  onBlur={(e) => { const n = e.target.value.split(",").map((x) => Number(x.trim())).filter((x) => Number.isFinite(x) && x >= 0 && x < 60); cambiar({ inicios: n.length ? n : [0] }); }} />
              </label>
            )}
          </div>
          <div className="flex flex-wrap gap-5">
            <label className="flex items-center gap-2"><input type="checkbox" disabled={!editor} checked={f.checklist} onChange={(e) => cambiar({ checklist: e.target.checked })} /> Checklist semanal</label>
            <label className="flex items-center gap-2"><input type="checkbox" disabled={!editor} checked={f.acond} onChange={(e) => cambiar({ acond: e.target.checked })} /> Conditioning y Tuning en el plan</label>
            <label className="flex items-center gap-2">Ficha para:
              <select className="celda !w-40" disabled={!editor} value={fichaDe(plan)} onChange={(e) => cambiar({ ficha: e.target.value as FormatoPlan["ficha"] })}>
                <option value="entrenadores">Entrenadores</option>
                <option value="cliente">Cliente (con vídeos)</option>
              </select>
            </label>
            <label className="flex items-center gap-2">Sesión de referencia:
              <select className="celda !w-56" disabled={!editor} value={f.referencia ?? ""} onChange={(e) => cambiar({ referencia: e.target.value || null })}>
                <option value="">Ninguna</option>
                {otros.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </label>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <ListaBloques titulo="Antes del entreno" lista={f.antes} editor={editor} onCambio={(antes) => cambiar({ antes })} />
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Partes del entreno</h3>
              <p className="text-xs text-slate-500">Los ejercicios del plan se reparten entre ellas según la Estructura de cada periodo (p. ej. 2-3-4).</p>
              {f.partes.map((p, i) => (
                <div key={`${i}-${p.nombre}-${p.minutos}`} className="flex items-center gap-1">
                  <input className="celda" disabled={!editor} defaultValue={p.nombre}
                    onBlur={(e) => cambiar({ partes: f.partes.map((x, k) => (k === i ? { ...x, nombre: e.target.value } : x)) })} />
                  <Minutos valor={p.minutos} editor={editor} onCambio={(m) => cambiar({ partes: f.partes.map((x, k) => (k === i ? { ...x, minutos: m } : x)) })} />
                  {editor && f.partes.length > 1 && <button className="boton-mini" onClick={() => cambiar({ partes: f.partes.filter((_, k) => k !== i) })}>✕</button>}
                </div>
              ))}
              {editor && <button className="boton-mini" onClick={() => cambiar({ partes: [...f.partes, { nombre: `Bloc ${f.partes.length}`, minutos: 10 }] })}>+ parte</button>}
            </div>
            <ListaBloques titulo="Después del entreno" lista={f.despues} editor={editor} onCambio={(despues) => cambiar({ despues })} />
          </div>
          {editor && plan.formato && (
            <button className="boton-mini" onClick={() => confirm("¿Volver al formato de grupos (Foam, WU estàtic y dinàmic, Potència, Bloc 1, Bloc 2, Acondicionament, Tuning, S1–S4)?")
              && onCambio({ formato: { ...FORMATO_GRUPOS } })}>Volver al formato de grupos</button>
          )}
        </div>
      )}
    </section>
  );
}

function Minutos({ valor, editor, onCambio }: { valor: number | null; editor: boolean; onCambio: (m: number | null) => void }) {
  return (
    <label className="flex items-center gap-0.5 text-xs text-slate-500">
      <input type="number" min={0} className="celda !w-14 text-right" disabled={!editor} defaultValue={valor ?? ""}
        onBlur={(e) => onCambio(e.target.value === "" ? null : Number(e.target.value))} />′
    </label>
  );
}

function ListaBloques({ titulo, lista, editor, onCambio }: { titulo: string; lista: BloqueTpl[]; editor: boolean; onCambio: (l: BloqueTpl[]) => void }) {
  const cambiar = (i: number, c: Partial<BloqueTpl>) => onCambio(lista.map((x, k) => (k === i ? { ...x, ...c } : x)));
  const mover = (i: number, dir: -1 | 1) => {
    const j = i + dir; if (j < 0 || j >= lista.length) return;
    const l = [...lista]; [l[i], l[j]] = [l[j], l[i]]; onCambio(l);
  };
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{titulo}</h3>
      {lista.map((b, i) => (
        <div key={`${i}-${b.nombre}-${b.minutos}`} className="space-y-1 rounded-md border border-slate-200 p-1.5">
          <div className="flex items-center gap-1">
            <input className="celda" disabled={!editor} defaultValue={b.nombre} onBlur={(e) => cambiar(i, { nombre: e.target.value })} />
            <Minutos valor={b.minutos} editor={editor} onCambio={(m) => cambiar(i, { minutos: m })} />
          </div>
          <div className="flex items-center gap-1">
            <select className="celda !py-0.5 text-xs" disabled={!editor} value={b.tipo} onChange={(e) => cambiar(i, { tipo: e.target.value as TipoBloque })}>
              {TIPOS_BLOQUE.filter((t) => t.tipo !== "entreno").map((t) => <option key={t.tipo} value={t.tipo}>{t.nombre}</option>)}
            </select>
            {editor && <>
              <button className="boton-mini" onClick={() => mover(i, -1)}>↑</button>
              <button className="boton-mini" onClick={() => mover(i, 1)}>↓</button>
              <button className="boton-mini" onClick={() => onCambio(lista.filter((_, k) => k !== i))}>✕</button>
            </>}
          </div>
        </div>
      ))}
      {editor && <button className="boton-mini" onClick={() => onCambio([...lista, { nombre: "Nuevo bloque", minutos: 5, tipo: "calentamiento" }])}>+ bloque</button>}
    </div>
  );
}
