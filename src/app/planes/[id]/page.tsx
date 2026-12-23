"use client";
import Link from "next/link";
import { cargarPlantillaEnPlan } from "@/lib/planes";
import { CAMPOS, EJEMPLOS, escribirAcond, leerAcond, type ItemAcond, type TipoAcond } from "@/lib/acond";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Shell from "@/components/Shell";
import EditorFormato from "@/components/EditorFormato";
import ReferenciaPlan from "@/components/ReferenciaPlan";
import { formatoDe, nombreDelPeriodo, nombrePeriodo, plural, tipoDePlan } from "@/lib/formato";
import CampoEjercicio from "@/components/CampoEjercicio";
import { supabase } from "@/lib/supabase";
import { tienePatron, type Celda, type Centro, type Ejercicio, type Hueco, type Modelo, type Patron, type Plan, type PlanMes, type Regla } from "@/lib/tipos";

export default function PaginaPlan() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-slate-500">Cargando…</p>}>
      <ConParams />
    </Suspense>
  );
}

function ConParams() {
  const { id } = useParams<{ id: string }>();
  return <Shell>{(centro) => <EditorPlan centro={centro} planId={id} />}</Shell>;
}

type Datos = {
  plan: Plan; meses: PlanMes[]; modelos: Modelo[]; huecos: Hueco[]; celdas: Celda[];
  reglas: Regla[]; patrones: Patron[]; ejercicios: Ejercicio[];
};

function EditorPlan({ centro, planId }: { centro: Centro; planId: string }) {
  const [d, setD] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const editor = centro.rol !== "entrenador";
  // Arrastrar: filas (huecos) para reordenarlas y casillas para intercambiarlas dentro del mismo mes.
  const [sobre, setSobre] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const [plan, meses, modelos, reglas, patrones, ejercicios] = await Promise.all([
      supabase.from("planes").select("*").eq("id", planId).single(),
      supabase.from("plan_meses").select("*").eq("plan_id", planId).order("mes"),
      supabase.from("modelos").select("*").eq("plan_id", planId).order("orden"),
      supabase.from("checklist_reglas").select("*").eq("plan_id", planId).order("orden"),
      supabase.from("patrones").select("*").eq("centro_id", centro.id).order("orden"),
      supabase.from("ejercicios").select("*").eq("centro_id", centro.id).order("nombre"),
    ]);
    if (plan.error) { setError(plan.error.message); return; }
    const idsModelos = (modelos.data ?? []).map((m) => m.id);
    const huecos = idsModelos.length
      ? (await supabase.from("huecos").select("*").in("modelo_id", idsModelos).order("orden")).data ?? [] : [];
    const idsHuecos = huecos.map((h) => h.id);
    const celdas = idsHuecos.length
      ? (await supabase.from("plan_celdas").select("*").in("hueco_id", idsHuecos)).data ?? [] : [];
    setD({ plan: plan.data, meses: meses.data ?? [], modelos: modelos.data ?? [], huecos, celdas,
      reglas: reglas.data ?? [], patrones: patrones.data ?? [], ejercicios: ejercicios.data ?? [] });
  }, [planId, centro.id]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial de datos
  useEffect(() => { cargar(); }, [cargar]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!d) return <p className="text-sm text-slate-500">Cargando plan…</p>;

  const set = (cambio: Partial<Datos>) => setD({ ...d, ...cambio });
  const ok = (r: { error: { message: string } | null }) => { if (r.error) alert(r.error.message); };

  // ── Plan y meses ──
  async function guardarPlan(campo: keyof Plan, valor: string | number) {
    set({ plan: { ...d!.plan, [campo]: valor } });
    ok(await supabase.from("planes").update({ [campo]: valor }).eq("id", planId));
  }
  async function guardarPlanParcial(c: Partial<Plan>) {
    const r = await supabase.from("planes").update(c).eq("id", planId);
    if (r.error && r.error.message.includes("formato")) alert("Falta activar el formato de planes en Supabase (SQL 0009_formato_plan).");
    else ok(r);
  }
  async function guardarMes(mes: number, campo: keyof PlanMes, valor: string) {
    set({ meses: d!.meses.map((m) => (m.mes === mes ? { ...m, [campo]: valor } : m)) });
    const r = await supabase.from("plan_meses").upsert({ plan_id: planId, mes, [campo]: valor });
    if (r.error && campo === "notas" && r.error.message.includes("notas")) alert("Falta activar las notas en Supabase (SQL 0007_notas_mes).");
    else ok(r);
  }
  async function cambiarNumMeses(n: number) {
    if (n < 1 || n > 12) return;
    if (n < d!.plan.num_meses && !confirm(`Se quitará ${nombrePeriodo(d!.plan, d!.plan.num_meses).toLowerCase()} y lo que tenga. ¿Seguir?`)) return;
    await supabase.from("planes").update({ num_meses: n }).eq("id", planId);
    if (n > d!.plan.num_meses) await supabase.from("plan_meses").upsert({ plan_id: planId, mes: n, nombre: null });
    else {
      await supabase.from("plan_meses").delete().eq("plan_id", planId).gt("mes", n);
      const ids = d!.huecos.map((h) => h.id);
      if (ids.length) await supabase.from("plan_celdas").delete().in("hueco_id", ids).gt("mes", n);
    }
    cargar();
  }

  // ── Modelos y huecos ──
  async function nuevoModelo() {
    const ind = tipoDePlan(d!.plan) === "Individual";
    const nombre = prompt(ind ? "Nombre del día" : "Nombre del modelo", `${ind ? "Día" : "Modelo"} ${String.fromCharCode(65 + d!.modelos.length)}`);
    if (!nombre) return;
    const { data, error } = await supabase.from("modelos").insert({ plan_id: planId, nombre, orden: d!.modelos.length }).select().single();
    if (error) return alert(error.message);
    await supabase.from("huecos").insert(Array.from({ length: 9 }, (_, i) => ({ modelo_id: data.id, orden: i, etiqueta: "" })));
    cargar();
  }
  async function guardarModelo(m: Modelo, campo: "nombre" | "dias", valor: string) {
    set({ modelos: d!.modelos.map((x) => (x.id === m.id ? { ...x, [campo]: valor } : x)) });
    ok(await supabase.from("modelos").update({ [campo]: valor }).eq("id", m.id));
  }
  async function borrarModelo(m: Modelo) {
    if (!confirm(`¿Borrar ${m.nombre} y todo su contenido?`)) return;
    await supabase.from("modelos").delete().eq("id", m.id); cargar();
  }
  async function nuevoHueco(m: Modelo) {
    const orden = d!.huecos.filter((h) => h.modelo_id === m.id).length;
    ok(await supabase.from("huecos").insert({ modelo_id: m.id, orden, etiqueta: "" })); cargar();
  }
  async function borrarHueco(h: Hueco) {
    if (!confirm("¿Quitar esta fila?")) return;
    await supabase.from("huecos").delete().eq("id", h.id); cargar();
  }
  async function moverHueco(h: Hueco, dir: -1 | 1) {
    const lista = d!.huecos.filter((x) => x.modelo_id === h.modelo_id).sort((a, b) => a.orden - b.orden);
    const i = lista.findIndex((x) => x.id === h.id), j = i + dir;
    if (j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    await Promise.all(lista.map((x, k) => supabase.from("huecos").update({ orden: k }).eq("id", x.id)));
    cargar();
  }
  async function soltarHueco(id: string, destino: Hueco) {
    setSobre(null);
    const lista = d!.huecos.filter((x) => x.modelo_id === destino.modelo_id).sort((a, b) => a.orden - b.orden);
    const mov = lista.find((x) => x.id === id); if (!mov || mov.id === destino.id) return;
    const resto = lista.filter((x) => x.id !== id);
    resto.splice(resto.findIndex((x) => x.id === destino.id) + (mov.orden < destino.orden ? 1 : 0), 0, mov);
    set({ huecos: d!.huecos.map((x) => { const k = resto.findIndex((r) => r.id === x.id); return k >= 0 ? { ...x, orden: k } : x; }) });
    await Promise.all(resto.map((x, k) => supabase.from("huecos").update({ orden: k }).eq("id", x.id)));
    cargar();
  }
  async function intercambiarCeldas(origenId: string, destino: Hueco, mes: number) {
    setSobre(null);
    if (origenId === destino.id) return;
    const vacia = (hid: string) => ({ hueco_id: hid, mes, patron_id: null, texto: null, ejercicio_id: null, marcas: [] as string[] });
    const a = d!.celdas.find((c) => c.hueco_id === origenId && c.mes === mes) ?? vacia(origenId);
    const b = d!.celdas.find((c) => c.hueco_id === destino.id && c.mes === mes) ?? vacia(destino.id);
    const nA = { ...b, hueco_id: origenId }, nB = { ...a, hueco_id: destino.id };
    set({ celdas: [...d!.celdas.filter((c) => !(c.mes === mes && (c.hueco_id === origenId || c.hueco_id === destino.id))), nA, nB] });
    ok(await supabase.from("plan_celdas").upsert([nA, nB]));
  }
  async function guardarEtiqueta(h: Hueco, etiqueta: string) {
    set({ huecos: d!.huecos.map((x) => (x.id === h.id ? { ...x, etiqueta } : x)) });
    ok(await supabase.from("huecos").update({ etiqueta }).eq("id", h.id));
  }

  // ── Celdas ──
  async function guardarCelda(h: Hueco, mes: number, cambio: Partial<Celda>) {
    const actual = d!.celdas.find((c) => c.hueco_id === h.id && c.mes === mes)
      ?? { hueco_id: h.id, mes, patron_id: null, texto: null, ejercicio_id: null };
    const nueva = { ...actual, ...cambio };
    set({ celdas: [...d!.celdas.filter((c) => !(c.hueco_id === h.id && c.mes === mes)), nueva] });
    ok(await supabase.from("plan_celdas").upsert(nueva));
  }
  // Si el ejercicio está en la biblioteca se enlaza; si no, se guarda como texto en la celda y aparece
  // «+ guardar en biblioteca» (así una errata no acaba en la biblioteca).
  async function elegirEjercicio(h: Hueco, mes: number, nombre: string) {
    const limpio = nombre.trim();
    if (!limpio) return guardarCelda(h, mes, { ejercicio_id: null, texto: null });
    const ej = d!.ejercicios.find((e) => e.nombre.toLowerCase() === limpio.toLowerCase());
    guardarCelda(h, mes, ej ? { ejercicio_id: ej.id, texto: null } : { ejercicio_id: null, texto: limpio });
  }
  async function guardarEnBiblioteca(h: Hueco, mes: number) {
    const c = d!.celdas.find((x) => x.hueco_id === h.id && x.mes === mes);
    if (!c?.texto?.trim()) return;
    const { data, error } = await supabase.from("ejercicios")
      .insert({ centro_id: centro.id, nombre: c.texto.trim(), patron_id: c.patron_id }).select("*").single();
    if (error) return alert(error.message);
    const lista = [...d!.ejercicios, data].sort((a, b) => a.nombre.localeCompare(b.nombre));
    const nueva = { ...c, ejercicio_id: data.id, texto: null };
    setD({ ...d!, ejercicios: lista, celdas: [...d!.celdas.filter((x) => !(x.hueco_id === h.id && x.mes === mes)), nueva] });
    ok(await supabase.from("plan_celdas").upsert(nueva));
  }

  // ── Checklist ──
  async function nuevaRegla() {
    const marca = prompt("Marca a vigilar (p. ej. S&G, Heel Off)");
    if (!marca) return;
    ok(await supabase.from("checklist_reglas").insert({ plan_id: planId, marca, minimo: 1, orden: d!.reglas.length })); cargar();
  }
  async function guardarRegla(r: Regla, cambio: Partial<Regla>) {
    set({ reglas: d!.reglas.map((x) => (x.id === r.id ? { ...x, ...cambio } : x)) });
    ok(await supabase.from("checklist_reglas").update(cambio).eq("id", r.id));
  }
  async function borrarRegla(r: Regla) {
    await supabase.from("checklist_reglas").delete().eq("id", r.id); cargar();
  }

  const meses = Array.from({ length: d.plan.num_meses }, (_, i) => i + 1);
  const fmt = formatoDe(d.plan);
  const Periodo = fmt.periodo;
  const Periodos = plural(fmt.periodo).replace(/^./, (c) => c.toUpperCase());
  const reglasVisibles = fmt.checklist ? d.reglas : [];
  const itemsChecklist = (hs: Hueco[], m: number) => hs.map((h) => {
    const c = d.celdas.find((x) => x.hueco_id === h.id && x.mes === m);
    return { nombre: d.ejercicios.find((e) => e.id === c?.ejercicio_id)?.nombre ?? c?.texto ?? "", marcas: c?.marcas ?? [] };
  });
  const infoMes = (m: number) => d.meses.find((x) => x.mes === m);
  // El nombre automático «Mes N» de los planes por semanas no se enseña: sale «Semana N» de fondo.
  const valorMes = (m: number, campo: "nombre" | "estructura" | "tematica") => {
    const v = infoMes(m)?.[campo] ?? "";
    return campo === "nombre" && nombreDelPeriodo(d.plan, infoMes(m), m) !== v ? "" : v;
  };
  // En los planes individuales los modelos son los días que entrena el cliente.
  const individual = tipoDePlan(d.plan) === "Individual";
  const palabraModelo = individual ? "día" : "modelo";
  // Guarda en la biblioteca un ejercicio de Conditioning o Tuning dentro de su patrón (Airbike, Bíceps…).
  async function acondABiblioteca(patronId: string, nombre: string) {
    const patrones = d!.patrones;
    const { data, error } = await supabase.from("ejercicios").insert({ centro_id: centro.id, nombre: nombre.trim(), patron_id: patronId })
      .select("*").single();
    if (error || !data) return alert(error?.message ?? "No se ha podido guardar");
    setD({ ...d!, patrones, ejercicios: [...d!.ejercicios, data].sort((a, b) => a.nombre.localeCompare(b.nombre)) });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <input className="campo max-w-md text-xl font-semibold" value={d.plan.nombre} disabled={!editor}
          onChange={(e) => set({ plan: { ...d.plan, nombre: e.target.value } })}
          onBlur={(e) => guardarPlan("nombre", e.target.value)} />
        {d.plan.es_plantilla && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Plantilla</span>}
        {editor && <CargarPlantilla centroId={centro.id} planId={planId} hayContenido={d.celdas.some((c) => c.patron_id || c.ejercicio_id || c.texto)} recargar={cargar} />}
        {editor && (
          <span className="flex items-center gap-1 text-sm text-slate-600">
            {Periodos}:
            <button className="boton-mini" onClick={() => cambiarNumMeses(d.plan.num_meses - 1)}>−</button>
            {d.plan.num_meses}
            <button className="boton-mini" onClick={() => cambiarNumMeses(d.plan.num_meses + 1)}>+</button>
          </span>
        )}
      </div>

      {d.plan.es_plantilla ? (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Esto es una plantilla: edítala como quieras, pero no genera sesiones. Para programar con ella, ve a Planes → Plantillas → Usar.
        </p>
      ) : (
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-white">
        <span className="text-sm font-semibold">Sesiones:</span>
        {meses.map((m) => (
          <Link key={m} href={`/planes/${planId}/mes/${m}`} className="rounded-md bg-white/10 px-3 py-1 text-sm hover:bg-white/20">
            {nombreDelPeriodo(d.plan, infoMes(m), m)}
          </Link>
        ))}
        <span className="text-xs text-slate-300">Se generan solas con los ejercicios del plan; ahí pones series, prog-reg, calentamiento y plano.</span>
      </div>
      )}


      <EditorFormato plan={d.plan} editor={editor} centroId={centro.id}
        onCambio={(c) => { set({ plan: { ...d.plan, ...c } }); guardarPlanParcial(c); }} />

      <ReferenciaPlan centroId={centro.id} planActual={planId} porDefecto={fmt.referencia ?? null} patrones={d.patrones} ejercicios={d.ejercicios} />

      <div className={`grid gap-6 ${fmt.checklist ? "xl:grid-cols-[1fr_260px]" : ""}`}>
        <div className="space-y-6 overflow-x-auto">
          {/* Cabecera de meses */}
          <Tabla meses={meses} titulo={Periodos}>
            {(["nombre", "estructura", "tematica"] as const).map((campo) => (
              <tr key={campo} className="border-t border-slate-100">
                <th className="w-44 px-2 py-1 text-left text-xs font-medium text-slate-500">
                  {campo === "nombre" ? Periodo : campo === "estructura" ? "Estructura" : "Temática"}
                </th>
                {meses.map((m) => (
                  <td key={m} className="px-1">
                    <input className="campo" disabled={!editor} value={valorMes(m, campo)} placeholder={campo === "nombre" ? nombrePeriodo(d.plan, m) : undefined}
                      onChange={(e) => set({ meses: upsertMes(d.meses, planId, m, campo, e.target.value) })}
                      onBlur={(e) => guardarMes(m, campo, e.target.value)} />
                  </td>
                ))}
              </tr>
            ))}
            <tr className="border-t border-slate-100 align-top">
              <th className="w-44 px-2 py-1 text-left text-xs font-medium text-slate-500">
                Notas<div className="font-normal text-slate-400">salen en la hoja de los planos de la ficha</div>
              </th>
              {meses.map((m) => (
                <td key={m} className="px-1 py-1">
                  <textarea className="campo min-h-16 resize-y text-xs" disabled={!editor} placeholder="Explicaciones para el equipo (opcional)"
                    value={infoMes(m)?.notas ?? ""}
                    onChange={(e) => set({ meses: upsertMes(d.meses, planId, m, "notas", e.target.value) })}
                    onBlur={(e) => guardarMes(m, "notas", e.target.value)} />
                </td>
              ))}
            </tr>
          </Tabla>

          {d.modelos.map((mod) => {
            const huecos = d.huecos.filter((h) => h.modelo_id === mod.id).sort((a, b) => a.orden - b.orden);
            return (
              <div key={mod.id} className="rounded-xl bg-white shadow-sm">
                <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2">
                  <input className="campo w-40 font-semibold" disabled={!editor} value={mod.nombre}
                    onChange={(e) => set({ modelos: d.modelos.map((x) => (x.id === mod.id ? { ...x, nombre: e.target.value } : x)) })}
                    onBlur={(e) => guardarModelo(mod, "nombre", e.target.value)} />
                  <input className="campo w-56 text-slate-500" placeholder={individual ? "Cuándo (p. ej. lunes)" : "Días (p. ej. Dilluns-Dimarts)"} disabled={!editor} value={mod.dias ?? ""}
                    onChange={(e) => set({ modelos: d.modelos.map((x) => (x.id === mod.id ? { ...x, dias: e.target.value } : x)) })}
                    onBlur={(e) => guardarModelo(mod, "dias", e.target.value)} />
                  <span className="text-xs text-slate-400">{huecos.length} ejercicios</span>
                  {editor && <button className="boton-mini ml-auto" onClick={() => borrarModelo(mod)}>Borrar {palabraModelo}</button>}
                </div>
                {/* En el móvil la tabla se desliza de lado en vez de aplastar las columnas. */}
                <div className="overflow-x-auto">
                <table className="w-full table-fixed text-sm" style={{ minWidth: anchoMinimo(meses.length) }}>
                  <thead>
                    <tr className="text-xs text-slate-500">
                      <th className="w-44" />
                      {meses.map((m) => (
                        <th key={m} className="px-2 py-1 text-left font-medium">
                          {nombreDelPeriodo(d.plan, infoMes(m), m)}{" "}
                          <Link href={`/planes/${planId}/mes/${m}`} className="font-normal text-sky-700 hover:underline">ficha →</Link>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {huecos.map((h, i) => (
                      <tr key={h.id} className={`group border-t align-top ${sobre === h.id ? "border-t-2 border-sky-500" : "border-slate-100"}`}
                        onDragOver={(e) => { if (editor && e.dataTransfer.types.includes(`application/x-hueco-${mod.id}`)) { e.preventDefault(); setSobre(h.id); } }}
                        onDragLeave={() => setSobre(null)}
                        onDrop={(e) => { const id = e.dataTransfer.getData(`application/x-hueco-${mod.id}`); if (id) { e.preventDefault(); soltarHueco(id, h); } }}>
                        <td className="px-1 py-1">
                          <div className="flex items-center">
                            <span className={`w-5 text-xs text-slate-400 ${editor ? "cursor-grab select-none hover:text-slate-700" : ""}`} title={editor ? "Arrastra para mover la fila" : undefined}
                              draggable={editor} onDragStart={(e) => {
                                e.dataTransfer.setData(`application/x-hueco-${mod.id}`, h.id); e.dataTransfer.effectAllowed = "move";
                                const fila = e.currentTarget.closest("tr"); if (fila) e.dataTransfer.setDragImage(fila, 10, 10);
                              }} onDragEnd={() => setSobre(null)}>{editor ? <>⠿{i + 1}</> : i + 1}</span>
                            <input className="campo text-xs font-medium text-slate-600" placeholder="Etiqueta" disabled={!editor} value={h.etiqueta ?? ""}
                              onChange={(e) => set({ huecos: d.huecos.map((x) => (x.id === h.id ? { ...x, etiqueta: e.target.value } : x)) })}
                              onBlur={(e) => guardarEtiqueta(h, e.target.value)} />
                          </div>
                          {editor && (
                            <div className="invisible flex gap-1 pl-5 group-hover:visible">
                              <button className="boton-mini" onClick={() => moverHueco(h, -1)}>↑</button>
                              <button className="boton-mini" onClick={() => moverHueco(h, 1)}>↓</button>
                              <button className="boton-mini" onClick={() => borrarHueco(h)}>quitar</button>
                            </div>
                          )}
                        </td>
                        {meses.map((m) => {
                          const c = d.celdas.find((x) => x.hueco_id === h.id && x.mes === m);
                          return (
                            <td key={m} className={`relative px-1 py-1 ${sobre === `${h.id}-${m}` ? "outline-2 outline-sky-500 -outline-offset-2" : ""}`}
                              onDragOver={(e) => { if (editor && e.dataTransfer.types.includes(`application/x-celda-${mod.id}-${m}`)) { e.preventDefault(); e.stopPropagation(); setSobre(`${h.id}-${m}`); } }}
                              onDrop={(e) => { const id = e.dataTransfer.getData(`application/x-celda-${mod.id}-${m}`); if (id) { e.preventDefault(); e.stopPropagation(); intercambiarCeldas(id, h, m); } }}>
                              {editor && (
                                <span className="absolute bottom-1.5 right-1.5 z-10 cursor-grab select-none text-xs text-slate-300 opacity-0 hover:text-slate-700 group-hover:opacity-100"
                                  title="Arrastra a otra fila del mismo mes para intercambiar" draggable
                                  onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData(`application/x-celda-${mod.id}-${m}`, h.id); e.dataTransfer.effectAllowed = "move";
                                    const celda = e.currentTarget.closest("td"); if (celda) e.dataTransfer.setDragImage(celda, 10, 10); }}
                                  onDragEnd={() => setSobre(null)}>⠿</span>
                              )}
                              <CeldaPlan celda={c} patrones={d.patrones} ejercicios={d.ejercicios} editor={editor} reglas={reglasVisibles}
                                onMarcas={(mk) => guardarCelda(h, m, { marcas: mk })}
                                onPatron={(pid) => guardarCelda(h, m, { patron_id: pid })}
                                onTexto={(t) => guardarCelda(h, m, { texto: t })}
                                onEjercicio={(n) => elegirEjercicio(h, m, n)}
                                onBiblioteca={() => guardarEnBiblioteca(h, m)} />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    {fmt.checklist && <tr className="border-t border-slate-100 bg-slate-50 text-xs">
                      <td className="px-2 py-1 text-slate-500">Aporta a la semana</td>
                      {meses.map((m) => (
                        <td key={m} className="px-2 py-1">
                          <Checklist neutro reglas={d.reglas} items={itemsChecklist(huecos, m)} />
                        </td>
                      ))}
                    </tr>}
                  </tbody>
                </table>
                </div>
                {editor && <button className="boton-mini m-2" onClick={() => nuevoHueco(mod)}>+ añadir ejercicio</button>}
              </div>
            );
          })}
          {editor && <button className="boton-sec" onClick={nuevoModelo}>+ Añadir {palabraModelo}</button>}

          {fmt.checklist && <Tabla meses={meses} titulo={`Checklist de la semana (${d.modelos.map((x) => x.nombre.replace(/^Modelo\s*/i, "")).join(" + ")})`}>
            <tr className="border-t border-slate-100 text-xs">
              <th className="w-44 px-2 py-1 text-left font-medium text-slate-500">Total semana</th>
              {meses.map((m) => (
                <td key={m} className="px-2 py-1.5"><Checklist reglas={d.reglas} items={itemsChecklist(d.huecos, m)} /></td>
              ))}
            </tr>
          </Tabla>}

          {fmt.acond && <Tabla meses={meses} titulo="Conditioning y Tuning">
            {(["conditioning", "tuning"] as const).map((campo) => (
              <tr key={campo} className="border-t border-slate-100 align-top">
                <th className="w-44 px-2 py-1 text-left text-xs font-medium text-slate-500">{campo === "conditioning" ? "Conditioning" : "Tuning"}</th>
                {meses.map((m) => (
                  <td key={m} className="px-1 py-1 align-top">
                    <AcondPlan texto={infoMes(m)?.[campo] ?? ""} tipo={campo === "conditioning" ? "Conditioning" : "Tuning"}
                      ejercicios={d.ejercicios} patrones={d.patrones.filter((p) => p.grupo === (campo === "conditioning" ? "Conditioning" : "Tuning"))} editor={editor}
                      onGuardar={(t) => { set({ meses: upsertMes(d.meses, planId, m, campo, t ?? "") }); guardarMes(m, campo, t ?? ""); }}
                      onBiblioteca={acondABiblioteca} />
                  </td>
                ))}
              </tr>
            ))}
          </Tabla>}
        </div>

        {fmt.checklist && <aside className="h-fit space-y-3 rounded-xl bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold">Checklist del plan</h2>
          <div className="space-y-1 text-xs text-slate-500">
            <p>Cada regla es una marca y el mínimo de veces que debe aparecer en la semana (todos los modelos juntos), cada mes.</p>
            <p>Debajo de cada ejercicio del plan salen las marcas: haz clic para marcar las que cumple (p. ej. que un Calf Raise es Osteogènic). Si el nombre ya la incluye (&quot;Goblet Squat S&amp;G&quot;), cuenta sola y sale en gris.</p>
            <p>Bajo cada modelo ves lo que aporta. El <b>Checklist de la semana</b>, debajo de los modelos, suma todos y se pone en verde cuando se cumple el mínimo. Las marcas pasan a la ficha del mes.</p>
          </div>
          {d.reglas.map((r) => (
            <div key={r.id} className="flex items-center gap-2">
              <input className="campo flex-1" disabled={!editor} value={r.marca}
                onChange={(e) => set({ reglas: d.reglas.map((x) => (x.id === r.id ? { ...x, marca: e.target.value } : x)) })}
                onBlur={(e) => guardarRegla(r, { marca: e.target.value })} />
              <span className="text-xs text-slate-400">x</span>
              <input type="number" min={0} className="campo w-12" disabled={!editor} value={r.minimo}
                onChange={(e) => guardarRegla(r, { minimo: Number(e.target.value) })} />
              {editor && <button className="boton-mini" onClick={() => borrarRegla(r)}>✕</button>}
            </div>
          ))}
          {editor && <button className="boton-mini" onClick={nuevaRegla}>+ añadir regla</button>}
        </aside>}
      </div>
    </div>
  );
}

function upsertMes(lista: PlanMes[], planId: string, mes: number, campo: keyof PlanMes, valor: string): PlanMes[] {
  const existe = lista.some((m) => m.mes === mes);
  const base: PlanMes = { plan_id: planId, mes, nombre: null, estructura: null, tematica: null, conditioning: null, tuning: null, notas: null };
  return existe ? lista.map((m) => (m.mes === mes ? { ...m, [campo]: valor } : m)) : [...lista, { ...base, [campo]: valor }];
}

/** Ancho mínimo de las tablas del plan: la columna de nombres y unos 8 rem por periodo. */
const anchoMinimo = (n: number) => `${11 + n * 8}rem`;

function Tabla({ meses, titulo, children }: { meses: number[]; titulo: string; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
      <div className="border-b border-slate-100 px-3 py-2 text-sm font-semibold">{titulo}</div>
      <table className="w-full table-fixed text-sm" style={{ minWidth: anchoMinimo(meses.length) }}>
        <colgroup><col className="w-44" />{meses.map((m) => <col key={m} />)}</colgroup>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function CeldaPlan({ celda, patrones, ejercicios, editor, reglas, onPatron, onTexto, onEjercicio, onMarcas, onBiblioteca }: {
  celda?: Celda; patrones: Patron[]; ejercicios: Ejercicio[]; editor: boolean; reglas: Regla[];
  onPatron: (id: string | null) => void; onTexto: (t: string) => void; onEjercicio: (nombre: string) => void;
  onMarcas: (marcas: string[]) => void; onBiblioteca: () => void;
}) {
  // Con patrón, el texto de la celda es un ejercicio aún no guardado en la biblioteca; sin patrón, es una nota.
  const sinGuardar = celda?.patron_id && !celda.ejercicio_id ? celda.texto ?? "" : "";
  const nombreEj = ejercicios.find((e) => e.id === celda?.ejercicio_id)?.nombre ?? sinGuardar;
  const [ej, setEj] = useState(nombreEj);
  const [texto, setTexto] = useState(celda?.texto ?? "");
  // Si el dato cambia desde fuera, se refleja en el campo.
  const [prev, setPrev] = useState({ nombreEj, texto: celda?.texto ?? "" });
  if (prev.nombreEj !== nombreEj || prev.texto !== (celda?.texto ?? "")) {
    setPrev({ nombreEj, texto: celda?.texto ?? "" });
    setEj(nombreEj); setTexto(celda?.texto ?? "");
  }
  const grupos = useMemo(() => {
    const g = new Map<string, Patron[]>();
    patrones.forEach((p) => g.set(p.grupo ?? "Otros", [...(g.get(p.grupo ?? "Otros") ?? []), p]));
    return [...g.entries()];
  }, [patrones]);

  return (
    <div className="space-y-0.5 rounded-md bg-slate-50 p-1">
      <select className="campo text-xs text-slate-600" disabled={!editor} value={celda?.patron_id ?? ""}
        onChange={(e) => onPatron(e.target.value || null)}>
        <option value="">— patrón —</option>
        {grupos.map(([g, ps]) => (
          <optgroup key={g} label={g}>{ps.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</optgroup>
        ))}
      </select>
      {!celda?.patron_id && (texto || editor) && (
        <input className="campo text-xs italic text-slate-500" placeholder="nota (p. ej. Variante)" disabled={!editor}
          value={texto} onChange={(e) => setTexto(e.target.value)} onBlur={() => texto !== (celda?.texto ?? "") && onTexto(texto)} />
      )}
      {celda?.patron_id || celda?.ejercicio_id ? (
        <CampoEjercicio className="campo font-medium" placeholder="ejercicio" disabled={!editor} valor={nombreEj}
          video={ejercicios.find((e) => e.id === celda?.ejercicio_id)?.video_url}
          opciones={(celda?.patron_id ? ejercicios.filter((e) => tienePatron(e, celda.patron_id!)) : ejercicios).map((e) => e.nombre)}
          onCambio={setEj} onConfirmar={(v) => v !== nombreEj && onEjercicio(v)} />
      ) : editor && <p className="px-1 text-[10px] text-slate-400">Elige el patrón para poner el ejercicio.</p>}
      {editor && sinGuardar.trim() && (
        <button className="px-1 text-left text-[11px] text-sky-700 hover:underline" onClick={onBiblioteca}>+ guardar «{sinGuardar.trim()}» en la biblioteca</button>
      )}
      <div className="flex flex-wrap gap-0.5 px-1">
        {reglas.map((r) => {
          const marcas = celda?.marcas ?? [];
          const on = marcas.includes(r.marca);
          const porNombre = !on && cumpleNombre(r.marca, ej);
          if (!editor && !on && !porNombre) return null;
          return (
            <button key={r.id} disabled={!editor || porNombre} title={porNombre ? "Cuenta porque el nombre lo incluye" : "Clic para marcar o desmarcar"}
              onClick={() => onMarcas(on ? marcas.filter((x) => x !== r.marca) : [...marcas, r.marca])}
              className={`rounded px-1 text-[10px] ${on ? "bg-slate-700 text-white" : porNombre ? "bg-slate-300 text-slate-700" : "bg-white text-slate-400 hover:text-slate-700"}`}>
              {r.marca}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Checklist({ reglas, items, neutro = false }: { reglas: Regla[]; items: { nombre: string; marcas: string[] }[]; neutro?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1">
      {reglas.map((r) => {
        const n = items.filter((it) => it.marcas.includes(r.marca) || cumpleNombre(r.marca, it.nombre)).length;
        const bien = n >= r.minimo;
        return (
          <span key={r.id} className={`rounded px-1.5 py-0.5 ${neutro ? "bg-slate-100 text-slate-600" : bien ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
            {r.marca} {neutro ? n : `${n}/${r.minimo}`}
          </span>
        );
      })}
    </div>
  );
}

/** El nombre del ejercicio ya indica la marca (p. ej. "Goblet Squat S&G", "Calf raise HO"). */
function cumpleNombre(marca: string, nombre: string) {
  const m = marca.toLowerCase(), t = nombre.toLowerCase();
  return !!t && (t.includes(m) || (m === "heel off" && /\bho\b/.test(t)));
}

/** Vuelca una plantilla dentro de este plan (sustituye su contenido). */
function CargarPlantilla({ centroId, planId, hayContenido, recargar }: { centroId: string; planId: string; hayContenido: boolean; recargar: () => void }) {
  const [plantillas, setPlantillas] = useState<{ id: string; nombre: string }[] | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  async function abrir() {
    const { data } = await supabase.from("planes").select("id, nombre, es_plantilla").eq("centro_id", centroId).eq("es_plantilla", true).order("nombre");
    setPlantillas((data ?? []).filter((p) => p.id !== planId));
  }
  async function cargarla(id: string, nombre: string) {
    const aviso = hayContenido
      ? `Se sustituirá todo el contenido de este plan (meses, modelos, huecos, ejercicios, checklist y las sesiones ya hechas) por la plantilla "${nombre}". ¿Seguir?`
      : `¿Cargar la plantilla "${nombre}" en este plan?`;
    if (!confirm(aviso)) return;
    setEstado("Cargando plantilla…");
    try { await cargarPlantillaEnPlan(planId, id); setPlantillas(null); setEstado(null); recargar(); }
    catch (e) { setEstado((e as Error).message); }
  }
  if (plantillas === null) return <button className="boton-sec ml-auto" onClick={abrir}>Cargar plantilla</button>;
  return (
    <span className="ml-auto flex flex-wrap items-center gap-2 text-sm">
      {estado ? <span className="text-slate-600">{estado}</span> : (
        <>
          {plantillas.length ? plantillas.map((p) => (
            <button key={p.id} className="boton-sec" onClick={() => cargarla(p.id, p.nombre)}>{p.nombre}</button>
          )) : <span className="text-slate-500">No hay plantillas. Créalas desde Planes.</span>}
          <button className="boton-mini" onClick={() => setPlantillas(null)}>Cancelar</button>
        </>
      )}
    </span>
  );
}

/** Conditioning o Tuning de un mes: patrón → ejercicio de la biblioteca → sus campos (treball/descans/sèries o dosi/modalitat). */
function AcondPlan({ texto, tipo, ejercicios, patrones, editor, onGuardar, onBiblioteca }: {
  texto: string; tipo: TipoAcond; ejercicios: Ejercicio[]; patrones: Patron[]; editor: boolean;
  onGuardar: (t: string | null) => void; onBiblioteca: (patronId: string, nombre: string) => void;
}) {
  const [items, setItems] = useState<ItemAcond[]>(() => leerAcond(texto, tipo));
  const [prev, setPrev] = useState(texto);
  if (prev !== texto) { setPrev(texto); setItems(leerAcond(texto, tipo)); }
  const guardar = (lista: ItemAcond[]) => { const t = escribirAcond(lista); if ((t ?? "") !== (texto ?? "")) onGuardar(t); };
  const cambiar = (i: number, c: Partial<ItemAcond>) => setItems(items.map((x, k) => (k === i ? { ...x, ...c } : x)));
  const patronDe = (it: ItemAcond) => patrones.find((p) => p.nombre.toLowerCase() === it.patron.toLowerCase())
    ?? patrones.find((p) => p.id === ejercicios.find((e) => e.nombre.toLowerCase() === it.nombre.trim().toLowerCase())?.patron_id);
  const deLaBiblioteca = (n: string) => ejercicios.some((e) => e.nombre.toLowerCase() === n.trim().toLowerCase());
  const etiquetas = CAMPOS[tipo], ejemplos = EJEMPLOS[tipo];

  return (
    <div className="space-y-1">
      {items.map((it, i) => {
        const pat = patronDe(it);
        return (
          <div key={i} className="group space-y-0.5 rounded-md bg-slate-50 p-1">
            <div className="flex gap-1">
              <select className="campo text-xs text-slate-600" disabled={!editor} value={pat?.nombre ?? ""}
                onChange={(e) => { const l = items.map((x, k) => (k === i ? { ...x, patron: e.target.value } : x)); setItems(l); guardar(l); }}>
                <option value="">— patrón —</option>
                {patrones.map((p) => <option key={p.id}>{p.nombre}</option>)}
              </select>
              {editor && <button className="boton-mini opacity-30 group-hover:opacity-100" title="Quitar"
                onClick={() => { const l = items.filter((_, k) => k !== i); setItems(l); guardar(l); }}>✕</button>}
            </div>
            <CampoEjercicio className="campo font-medium" placeholder="ejercicio" disabled={!editor} valor={it.nombre}
              video={ejercicios.find((e) => e.nombre === it.nombre)?.video_url}
              opciones={ejercicios.filter((e) => (pat ? tienePatron(e, pat.id) : patrones.some((p) => tienePatron(e, p.id)))).map((e) => e.nombre)}
              onConfirmar={(v) => { const l = items.map((x, k) => (k === i ? { ...x, nombre: v } : x)); setItems(l); guardar(l); }} />
            <div className="flex gap-1">
              {etiquetas.map((et, c) => (
                <input key={et} className="campo min-w-0 text-xs text-slate-600" title={et} placeholder={`${et.toLowerCase()} (${ejemplos[c]})`} disabled={!editor}
                  value={it.campos[c] ?? ""} onChange={(e) => { const v = [...it.campos]; v[c] = e.target.value; cambiar(i, { campos: v }); }} onBlur={() => guardar(items)} />
              ))}
            </div>
            {editor && it.nombre.trim() && !deLaBiblioteca(it.nombre) && (pat
              ? <button className="px-1 text-left text-[11px] text-sky-700 hover:underline" onClick={() => onBiblioteca(pat.id, it.nombre)}>+ guardar «{it.nombre.trim()}» en la biblioteca</button>
              : <p className="px-1 text-[11px] text-slate-400">No está en la biblioteca. Elige el patrón para poder guardarlo.</p>)}
          </div>
        );
      })}
      {editor && <button className="boton-mini" onClick={() => setItems([...items, { patron: "", nombre: "", campos: etiquetas.map(() => "") }])}>+ {tipo === "Tuning" ? "tuning" : "conditioning"}</button>}
      {!editor && !items.length && <span className="text-xs text-slate-400">—</span>}
    </div>
  );
}
