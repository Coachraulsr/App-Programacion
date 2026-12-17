"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { supabase } from "@/lib/supabase";
import { crearPlanVacio, duplicarPlan } from "@/lib/planes";
import { importarPlantillaHma } from "@/lib/importarHma";
import { importarEjemplos, NOMBRES_EJEMPLOS } from "@/lib/ejemplos";
import type { Centro, Plan } from "@/lib/tipos";
import { formatoDe, plural, tipoDePlan } from "@/lib/formato";
import FiltroTipo from "@/components/FiltroTipo";

export default function Inicio() {
  return <Shell>{(centro) => <Planes centro={centro} />}</Shell>;
}

/** Mensaje claro si aún no se ha ejecutado el SQL de plantillas. */
function mensajeError(e: unknown) {
  const m = (e as Error).message ?? String(e);
  return m.includes("es_plantilla") ? "Falta activar las plantillas en Supabase (SQL 0004_plantillas). Pídeme el SQL y lo pegas en el SQL Editor." : m;
}

function Planes({ centro }: { centro: Centro }) {
  const [todos, setTodos] = useState<Plan[] | null>(null);
  const [esHma, setEsHma] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [nuevoAbierto, setNuevoAbierto] = useState(false);
  const [nombre, setNombre] = useState("");
  const [origen, setOrigen] = useState("");
  const [filtro, setFiltro] = useState("");
  const editor = centro.rol !== "entrenador";
  const router = useRouter();

  async function cargar() {
    const { data } = await supabase.from("planes").select("*").eq("centro_id", centro.id).order("creado_en", { ascending: false });
    setTodos(data ?? []);
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial
    cargar();
    supabase.from("patrones").select("id", { count: "exact", head: true }).eq("centro_id", centro.id).eq("nombre", "Rem horitzontal bi")
      .then(({ count }) => setEsHma(!!count));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centro.id]);

  const planes = (todos ?? []).filter((p) => !p.es_plantilla);
  const visibles = planes.filter((p) => !filtro || tipoDePlan(p) === filtro);
  const plantillas = (todos ?? []).filter((p) => p.es_plantilla);

  async function trabajar(texto: string, fn: () => Promise<string | void>, abrir = true) {
    setOcupado(texto);
    try {
      const id = await fn();
      if (id && abrir) router.push(`/planes/${id}`); else { setOcupado(null); cargar(); }
    } catch (e) { setOcupado(mensajeError(e)); }
  }

  function abrirNuevo(desde = "") {
    setOrigen(desde); setNombre(""); setNuevoAbierto(true);
  }
  function crear() {
    if (!nombre.trim()) return;
    trabajar("Creando el plan…", () => origen ? duplicarPlan(origen, nombre.trim(), false) : crearPlanVacio(centro.id, nombre.trim()));
  }
  function duplicar(p: Plan) {
    const n = prompt(p.es_plantilla ? "Nombre de la nueva plantilla" : "Nombre del nuevo plan", `${p.nombre} (copia)`);
    if (n) trabajar("Duplicando…", () => duplicarPlan(p.id, n));
  }
  function guardarComoPlantilla(p: Plan) {
    const n = prompt("Nombre de la plantilla (la copia se guarda aparte; el plan no cambia)", `Plantilla ${p.nombre}`);
    if (n) trabajar("Guardando plantilla…", () => duplicarPlan(p.id, n, true), false);
  }
  async function borrar(p: Plan) {
    if (!confirm(`¿Borrar ${p.es_plantilla ? "la plantilla" : "el plan"} "${p.nombre}"? No se puede deshacer.`)) return;
    await supabase.from("planes").delete().eq("id", p.id);
    cargar();
  }

  if (!todos) return <p className="text-sm text-slate-500">Cargando…</p>;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="space-y-3">
        <div className="flex items-center">
          <h1 className="text-xl font-semibold">Planes</h1>
          {editor && <button className="boton ml-auto" onClick={() => abrirNuevo()} disabled={!!ocupado}>Nuevo plan</button>}
        </div>
        {ocupado && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">{ocupado}</p>}

        {nuevoAbierto && editor && (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm">
                <span className="text-slate-600">Nombre del plan</span>
                <input autoFocus className="celda" placeholder="p. ej. GENER-ABRIL 2027" value={nombre}
                  onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => e.key === "Enter" && crear()} />
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-slate-600">Empezar desde</span>
                <select className="celda" value={origen} onChange={(e) => setOrigen(e.target.value)}>
                  <option value="">Plan vacío</option>
                  {plantillas.length > 0 && <optgroup label="Plantillas">{plantillas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</optgroup>}
                  {planes.length > 0 && <optgroup label="Copiar un plan">{planes.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</optgroup>}
                </select>
              </label>
            </div>
            <p className="text-xs text-slate-500">
              {origen ? "Se copia todo (formato, periodos, modelos, ejercicios, checklist y, si es un plan, también sus sesiones y planos) y luego lo adaptas. El original no cambia."
                : "Se crea con 4 meses, 3 modelos y 9 huecos por modelo, todo en blanco."}
            </p>
            <div className="flex gap-2">
              <button className="boton" onClick={crear} disabled={!nombre.trim() || !!ocupado}>Crear plan</button>
              <button className="boton-sec" onClick={() => setNuevoAbierto(false)}>Cancelar</button>
            </div>
          </div>
        )}

        <FiltroTipo valor={filtro} onCambio={setFiltro} tipos={[...new Set(planes.map(tipoDePlan))]} />
        <ul className="divide-y divide-slate-200 rounded-xl bg-white shadow-sm">
          {visibles.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Link href={`/planes/${p.id}`} className="font-medium hover:underline">{p.nombre}</Link>
              <span className="text-xs text-slate-500">{p.num_meses} {p.num_meses === 1 ? formatoDe(p).periodo.toLowerCase() : plural(formatoDe(p).periodo)} · {tipoDePlan(p)}</span>
              {editor && (
                <span className="ml-auto flex gap-2">
                  <button className="boton-mini" onClick={() => duplicar(p)}>Duplicar</button>
                  <button className="boton-mini" onClick={() => guardarComoPlantilla(p)}>Guardar como plantilla</button>
                  <button className="boton-mini" onClick={() => borrar(p)}>Borrar</button>
                </span>
              )}
            </li>
          ))}
          {!planes.length && <li className="px-4 py-6 text-sm text-slate-500">Aún no hay planes.</li>}
        </ul>
      </section>

      {editor && esHma && NOMBRES_EJEMPLOS.some((n) => !todos.some((p) => p.nombre === n)) && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white/60 px-4 py-3 text-sm">
          <span className="flex-1 text-slate-600">Ejemplos listos para duplicar: <b>Vida Activa</b> (Desembre 26), <b>Christmas Camp 2025</b> y <b>Summer Camp 2026</b> (fases 1-3), con sus sesiones hechas y una plantilla de cada uno.</span>
          <button className="boton-sec" disabled={!!ocupado} onClick={() => trabajar("Cargando ejemplos…", () => importarEjemplos(centro.id, setOcupado), false)}>Cargar ejemplos</button>
        </div>
      )}

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Plantillas</h2>
          <p className="text-sm text-slate-500">
            Planes guardados para no empezar de cero. Se editan igual que un plan, pero no generan sesiones.
            Para usar una, pulsa «Usar» y se crea un plan nuevo a partir de ella.
          </p>
        </div>
        <ul className="divide-y divide-slate-200 rounded-xl bg-white shadow-sm">
          {plantillas.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Link href={`/planes/${p.id}`} className="font-medium hover:underline">{p.nombre}</Link>
              <span className="text-xs text-slate-500">{p.num_meses} {p.num_meses === 1 ? formatoDe(p).periodo.toLowerCase() : plural(formatoDe(p).periodo)} · {tipoDePlan(p)}</span>
              {editor && (
                <span className="ml-auto flex items-center gap-2">
                  <button className="boton-sec !px-2 !py-0.5 text-xs" onClick={() => abrirNuevo(p.id)}>Usar</button>
                  <button className="boton-mini" onClick={() => duplicar(p)}>Duplicar</button>
                  <button className="boton-mini" onClick={() => borrar(p)}>Borrar</button>
                </span>
              )}
            </li>
          ))}
          {!plantillas.length && (
            <li className="space-y-2 px-4 py-5 text-sm text-slate-500">
              <p>Aún no hay plantillas. Puedes guardar cualquier plan como plantilla desde la lista de arriba.</p>
              {editor && esHma && (
                <button className="boton-sec" disabled={!!ocupado}
                  onClick={() => trabajar("Cargando la plantilla…", () => importarPlantillaHma(centro.id), false)}>
                  Cargar mi plantilla «Model 4 mesos»
                </button>
              )}
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
