"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import Shell from "@/components/Shell";
import PlanoSala, { type Elemento, type MaterialPropio } from "@/components/PlanoSala";
import { useGuardadoDiferido } from "@/lib/useGuardadoDiferido";
import { supabase } from "@/lib/supabase";
import { calcularHorarios, generarFicha, lineasAcond, minutosDe, sincronizarConPlan } from "@/lib/fichas";
import { nombreLinea, useMes, type DatosMes } from "@/lib/useMes";
import { esEstructura, planoDeSesion } from "@/lib/sala";
import CampoEjercicio from "@/components/CampoEjercicio";
import Referencia from "@/components/Referencia";
import { escribirProgReg, leerProgReg } from "@/lib/progreg";
import { CAMPOS, EJEMPLOS, esBloqueAcond, textoAcondAntiguo, tipoDeBloque, tipoDeLinea } from "@/lib/acond";
import { acondDe, claseBloque, esFormatoAntiguo, esWarm, faseWarm, formatoDe, nombreDelPeriodo, TIPOS_BLOQUE, tipoBloque as tipoDeB, tipoDePlan, fichaDe } from "@/lib/formato";
import { estructuraDePatron, faseDeBloque, faseDePatron } from "@/lib/calentamiento";
import { tienePatron, patronesDe, type Bloque, type Centro, type Linea, type Modelo } from "@/lib/tipos";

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
  const [activo, setActivo] = useState<string | null>(null);

  // Al abrir el mes, las sesiones que aún no existen se generan solas desde el plan.
  useEffect(() => {
    if (!d || !editor || autogen.current) return;
    autogen.current = true;
    // Falta la sesión si el modelo no tiene bloques, o si tiene bloques sin ninguna línea (generación a medias).
    const bloquesDe = (id: string) => d.bloques.filter((b) => b.modelo_id === id);
    const faltan = d.modelos.filter((m) => !bloquesDe(m.id).some((b) => d.lineas.some((l) => l.bloque_id === b.id)));
    // Los arreglos de sesiones antiguas solo se aplican a planes con el formato de grupos de siempre.
    const antiguo = esFormatoAntiguo(d.plan);
    // Sesiones antiguas con un solo «Warm Up»: se divide en estático (lo que ya había) + dinámico (vacío).
    const unicos = !antiguo ? [] : d.bloques.filter((b) => !b.tipo && b.nombre.toLowerCase().startsWith("warm") && !faseDeBloque(b.nombre));
    // Sesiones sin bloque de Foam roller (anteriores a él): se añade al principio.
    const sinFoam = !antiguo ? [] : d.modelos.filter((m) => bloquesDe(m.id).length && !bloquesDe(m.id).some((b) => b.nombre.toLowerCase().startsWith("foam")));
    // Bloques sin minutos en el formato: se les ponen los habituales para poder calcular el horario.
    const MINUTOS: Record<string, number> = { "potència": 5, "bloc 1": 12, "bloc 2": 14, "acondicionament + extra": 8, "acondicionament": 5, "tuning": 3 };
    const sinMinutos = !antiguo ? [] : d.bloques.filter((b) => MINUTOS[b.nombre.toLowerCase()] && minutosDe(b.formato) === null);
    // Acondicionament antiguo en texto libre (vacío o tal cual salía del plan): pasa a líneas de ejercicios de la biblioteca.
    const textoViejo = textoAcondAntiguo(d.info?.conditioning, d.info?.tuning).trim();
    const acondTexto = !antiguo ? [] : d.bloques.filter((b) => esBloqueAcond(b.nombre) && b.texto_libre !== null && !d.lineas.some((l) => l.bloque_id === b.id)
      && (!b.texto_libre.trim() || b.texto_libre.trim() === textoViejo) && !faltan.some((m) => m.id === b.modelo_id));
    // Sesiones con un solo bloque «Acondicionament + Extra»: se separa en Acondicionament (conditioning) y Tuning.
    const sinTuning = !antiguo ? [] : d.bloques.filter((b) => tipoDeBloque(b.nombre) === "Conditioning" && !faltan.some((m) => m.id === b.modelo_id)
      && !d.bloques.some((x) => x.modelo_id === b.modelo_id && tipoDeBloque(x.nombre) === "Tuning"));
    if (!faltan.length && !unicos.length && !sinFoam.length && !sinMinutos.length && !acondTexto.length && !sinTuning.length) return;
    (async () => {
      try {
        for (const b of sinMinutos) {
          const min = MINUTOS[b.nombre.toLowerCase()];
          await supabase.from("bloques").update({ formato: b.formato ? `${b.formato} · ${min}'` : `${min}'` }).eq("id", b.id);
        }
        for (const m of sinFoam) {
          const primero = Math.min(...bloquesDe(m.id).map((b) => b.orden));
          await supabase.from("bloques").insert({ modelo_id: m.id, mes, nombre: "Foam roller", orden: primero - 1, formato: "5'", timing: null, texto_libre: "" });
        }
        for (const w of unicos) {
          const siguientes = d.bloques.filter((b) => b.modelo_id === w.modelo_id && b.orden > w.orden);
          await Promise.all(siguientes.map((b) => supabase.from("bloques").update({ orden: b.orden + 1 }).eq("id", b.id)));
          await supabase.from("bloques").update({ nombre: "Warm Up estàtic", formato: "5'" }).eq("id", w.id);
          const { data: nuevo } = await supabase.from("bloques").insert({ modelo_id: w.modelo_id, mes, nombre: "Warm Up dinàmic", orden: w.orden + 1,
            formato: "5'", timing: null, texto_libre: null }).select("id").single();
          if (nuevo) await supabase.from("lineas").insert([0, 1, 2].map((j) => ({ bloque_id: nuevo.id, hueco_id: null, orden: j, ejercicio_id: null,
            texto: "", semanas: [], marcas: [] })));
        }
        for (const b of acondTexto) {
          await supabase.from("bloques").update({ texto_libre: null }).eq("id", b.id);
          const nuevas = lineasAcond(b.id, d.info?.conditioning ?? null, null, d.ejercicios);
          if (nuevas.length) await supabase.from("lineas").insert(nuevas);
        }
        for (const b of sinTuning) {
          const siguientes = d.bloques.filter((x) => x.modelo_id === b.modelo_id && x.orden > b.orden);
          await Promise.all(siguientes.map((x) => supabase.from("bloques").update({ orden: x.orden + 1 }).eq("id", x.id)));
          const formato = !b.formato || b.formato.trim() === "8'" ? "5'" : b.formato;
          await supabase.from("bloques").update({ nombre: "Acondicionament", formato }).eq("id", b.id);
          const { data: tun } = await supabase.from("bloques").insert({ modelo_id: b.modelo_id, mes, nombre: "Tuning", orden: b.orden + 1,
            formato: "3'", timing: null, texto_libre: null }).select("id").single();
          if (!tun) continue;
          // Las líneas de tuning que ya estaban en el bloque pasan al nuevo; si el bloque se acaba de convertir, se crean desde el plan.
          const deTuning = d.lineas.filter((l) => l.bloque_id === b.id && tipoDeLinea(l.semanas) === "Tuning");
          if (acondTexto.some((x) => x.id === b.id)) {
            const nuevas = lineasAcond(tun.id, null, d.info?.tuning ?? null, d.ejercicios);
            if (nuevas.length) await supabase.from("lineas").insert(nuevas);
          } else {
            await Promise.all(deTuning.map((l, k) => supabase.from("lineas").update({ bloque_id: tun.id, orden: k }).eq("id", l.id)));
          }
        }
        for (const m of faltan) {
          const viejos = bloquesDe(m.id).map((b) => b.id);
          if (viejos.length) await supabase.from("bloques").delete().in("id", viejos);
          await generarFicha(m.id, mes, d.huecos.filter((h) => h.modelo_id === m.id), d.celdas,
            d.info?.estructura ?? null, d.info?.conditioning ?? null, d.info?.tuning ?? null, d.ejercicios, formatoDe(d.plan));
        }
      } catch (e) { setAviso((e as Error).message); }
      cargar();
    })();
  }, [d, editor, mes, cargar]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!d) return <p className="text-sm text-slate-500">Cargando…</p>;

  async function generar(m: Modelo) {
    setAviso("Generando ficha…");
    try {
      await generarFicha(m.id, mes, d!.huecos.filter((h) => h.modelo_id === m.id), d!.celdas,
        d!.info?.estructura ?? null, d!.info?.conditioning ?? null, d!.info?.tuning ?? null, d!.ejercicios, formatoDe(d!.plan));
      setAviso(null); cargar();
    } catch (e) { setAviso((e as Error).message); }
  }
  async function rehacer(m: Modelo) {
    if (!confirm(`Se borrará la sesión de ${m.nombre} de este mes (calentamiento, series, prog-reg) y se generará de nuevo desde el plan. ¿Seguir?`)) return;
    const ids = d!.bloques.filter((b) => b.modelo_id === m.id).map((b) => b.id);
    if (ids.length) await supabase.from("bloques").delete().in("id", ids);
    await generar(m);
  }
  async function sincronizar() {
    const n = await sincronizarConPlan(d!.lineas, d!.celdas, mes);
    setAviso(n ? `${n} ejercicios actualizados desde el plan.` : "La ficha ya coincide con el plan.");
    cargar();
  }

  const modelo = d.modelos.find((m) => m.id === activo) ?? d.modelos[0];
  const bloquesDe = (id: string) => d.bloques.filter((b) => b.modelo_id === id).sort((a, b) => a.orden - b.orden);
  const bloques = modelo ? bloquesDe(modelo.id) : [];

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-baseline gap-3">
        <Link href={`/planes/${planId}`} className="text-sm text-slate-500 hover:underline">← {d.plan.nombre}</Link>
        <h1 className="text-2xl font-semibold">Sesiones de {nombreDelPeriodo(d.plan, d.info, mes)}</h1>
        <span className="text-sm text-slate-500">{[d.info?.estructura, d.info?.tematica].filter(Boolean).join(" · ")}</span>
        <span className="ml-auto flex gap-2">
          {editor && <button className="boton-sec" onClick={sincronizar}>Traer cambios del plan</button>}
          <Link href={`/planes/${planId}/mes/${mes}/ficha`} className="boton">{fichaDe(d.plan) === "cliente" ? "Ver ficha para el cliente" : "Ver ficha para el equipo"}</Link>
        </span>
      </div>
      {aviso && <p className="text-sm text-slate-600">{aviso}</p>}

      <Referencia centroId={centro.id} planActual={planId} porDefecto={formatoDe(d.plan).referencia ?? null} />

      {/* Una sesión por modelo: se elige arriba y se trabaja a pantalla completa. */}
      <div className="flex flex-wrap gap-2">
        {d.modelos.map((m) => (
          <button key={m.id} onClick={() => setActivo(m.id)}
            className={`rounded-lg border px-4 py-2 text-left ${m.id === modelo?.id ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white hover:border-slate-400"}`}>
            <div className="font-semibold">{m.nombre}</div>
            <div className={`text-xs ${m.id === modelo?.id ? "text-slate-300" : "text-slate-500"}`}>{m.dias}</div>
          </button>
        ))}
      </div>

      {modelo && (
        <>
          <section className="space-y-4 rounded-xl bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-baseline gap-3">
              <h2 className="text-lg font-semibold">1. Sesión</h2>
              {editor && <p className="text-sm text-slate-500">Los ejercicios vienen del plan. Rellena el calentamiento, la prog-reg y las series/reps de cada semana. Se guarda solo.</p>}
              {editor && bloques.length > 0 && <button className="boton-sec ml-auto !py-1 text-xs" onClick={() => rehacer(modelo)}>Rehacer desde el plan</button>}
            </div>
            {!bloques.length ? (
              editor ? <button className="boton-sec" onClick={() => generar(modelo)}>Generando sesión… (si no aparece, pulsa aquí)</button>
                : <p className="text-sm text-slate-500">Aún sin ficha.</p>
            ) : (
              <>
                {(() => {
                  const horarios = calcularHorarios(bloques, formatoDe(d.plan).inicios);
                  return bloques.map((b) => <EditorBloque key={b.id} d={d} setD={setD} b={b} editor={editor} centroId={centro.id} recargar={cargar} horario={horarios.get(b.id)} />);
                })()}
                {editor && <NuevoBloque modelo={modelo} mes={mes} orden={bloques.length} recargar={cargar} columnas={formatoDe(d.plan).columnas.length} />}
              </>
            )}
          </section>
          <section className="space-y-3 rounded-xl bg-white p-5 shadow-sm">
            <div>
              <h2 className="text-lg font-semibold">2. Plano de esta sesión</h2>
              <p className="text-sm text-slate-500">
                Se guarda solo para {modelo.nombre} de {nombreDelPeriodo(d.plan, d.info, mes)}. Empieza como el plano base de la sala; lo que muevas aquí no cambia la sala ni las otras sesiones.
                Marca cada material con su bloque para que salga en color en la ficha.
              </p>
            </div>
            <PlanoModelo d={d} setD={setD} modelo={modelo} mes={mes} bloques={bloques} editor={editor} />
          </section>
        </>
      )}
    </div>
  );
}

function NuevoBloque({ modelo, mes, orden, recargar, columnas }: { modelo: Modelo; mes: number; orden: number; recargar: () => void; columnas: number }) {
  async function crear() {
    const nombre = prompt("Nombre del bloque (p. ej. Bloc 3, Core, Finisher)");
    if (!nombre) return;
    await supabase.from("bloques").insert({ modelo_id: modelo.id, mes, nombre, orden, num_semanas: Math.max(1, columnas) });
    recargar();
  }
  return <button className="boton-mini" onClick={crear}>+ añadir bloque</button>;
}

function EditorBloque({ d, setD, b, editor, centroId, recargar, horario }: {
  d: DatosMes; setD: (d: DatosMes) => void; b: Bloque; editor: boolean; centroId: string; recargar: () => void;
  horario?: { texto: string; auto: boolean };
}) {
  const lineas = d.lineas.filter((l) => l.bloque_id === b.id).sort((a, x) => a.orden - x.orden);
  // Calentamiento y Acondicionament funcionan igual: ejercicio + dosis, con filtro por estructura o tipo.
  const esCalent = esWarm(b);
  const tipoAcond = acondDe(b);   // "Conditioning" (Acondicionament), "Tuning" o null
  const esAcond = tipoAcond !== null;
  const esWarmUp = esCalent || esAcond;
  const tipoBloque = (x: Bloque) => (claseBloque(x) === "warm" ? "warm" : acondDe(x) ?? "entreno");
  const esLibre = b.texto_libre !== null && !lineas.length;
  const [filtro, setFiltro] = useState<Record<string, string>>({});
  const semanas = Array.from({ length: b.num_semanas }, (_, i) => i);

  const setBloque = (c: Partial<Bloque>) => setD({ ...d, bloques: d.bloques.map((x) => (x.id === b.id ? { ...x, ...c } : x)) });
  const guardarBloque = async (c: Partial<Bloque>) => { setBloque(c); await supabase.from("bloques").update(c).eq("id", b.id); };
  const setLinea = (l: Linea, c: Partial<Linea>) => setD({ ...d, lineas: d.lineas.map((x) => (x.id === l.id ? { ...x, ...c } : x)) });
  const guardarLinea = async (l: Linea, c: Partial<Linea>) => { setLinea(l, c); await supabase.from("lineas").update(c).eq("id", l.id); };

  // Al salir del campo: si el ejercicio está en la biblioteca se enlaza; si no, se queda como texto en la línea
  // y aparece «+ guardar en biblioteca» (así una errata no acaba en la biblioteca).
  async function elegir(l: Linea, nombre: string) {
    const limpio = nombre.trim();
    if (limpio === nombreLinea(l, d.ejercicios)) return;
    const ej = d.ejercicios.find((e) => e.nombre.toLowerCase() === limpio.toLowerCase());
    return guardarLinea(l, { ejercicio_id: ej?.id ?? null, texto: ej ? null : limpio });
  }
  /** Patrón con el que se guardaría en la biblioteca: el de su hueco en el plan o, en el calentamiento, la estructura elegida. */
  function patronPara(l: Linea): string | null {
    if (!esWarmUp) return d.celdas.find((c) => c.hueco_id === l.hueco_id && c.mes === b.mes)?.patron_id ?? null;
    const elegida = filtro[l.id] ?? estructuraDeLinea(l);
    return elegida ? patronesFase.find((p) => estructuraDePatron(p.nombre) === elegida)?.id ?? null : null;
  }
  async function aBiblioteca(l: Linea, patronId?: string) {
    const { data, error } = await supabase.from("ejercicios").insert({ centro_id: centroId, nombre: (l.texto ?? "").trim(), patron_id: patronId ?? patronPara(l) })
      .select("id, nombre, patron_id, lateralidad").single();
    if (error || !data) return alert(error?.message ?? "No se ha podido guardar");
    await supabase.from("lineas").update({ ejercicio_id: data.id, texto: null }).eq("id", l.id); recargar();
  }
  async function nuevaLinea() {
    await supabase.from("lineas").insert({ bloque_id: b.id, orden: lineas.length, semanas: tipoAcond === "Conditioning" ? ["", "", ""] : tipoAcond === "Tuning" ? [""] : esWarmUp ? [] : Array(b.num_semanas).fill("") });
    recargar();
  }
  async function borrarLinea(l: Linea) { await supabase.from("lineas").delete().eq("id", l.id); recargar(); }
  async function borrarBloque() {
    if (!confirm(`¿Borrar el bloque ${b.nombre}?`)) return;
    await supabase.from("bloques").delete().eq("id", b.id); recargar();
  }
  // ── Arrastrar ejercicios (dentro del bloque o a otro bloque del mismo tipo) ──
  const tipoDrag = `application/x-linea-${tipoBloque(b)}`;
  const [sobre, setSobre] = useState<number | null>(null);
  const aceptaDrag = (e: React.DragEvent) => editor && e.dataTransfer.types.includes(tipoDrag);
  async function soltar(id: string, indice: number) {
    setSobre(null);
    const l = d.lineas.find((x) => x.id === id); if (!l) return;
    const resto = lineas.filter((x) => x.id !== id);
    const antes = lineas.findIndex((x) => x.id === id);
    const pos = antes >= 0 && antes < indice ? indice - 1 : indice;
    const nuevas = [...resto.slice(0, pos), l, ...resto.slice(pos)];
    if (antes === pos && l.bloque_id === b.id) return;
    const origen = l.bloque_id === b.id ? [] : d.lineas.filter((x) => x.bloque_id === l.bloque_id && x.id !== id).sort((a, x) => a.orden - x.orden);
    await Promise.all([
      ...nuevas.map((x, k) => supabase.from("lineas").update(x.id === id ? { bloque_id: b.id, orden: k } : { orden: k }).eq("id", x.id)),
      ...origen.map((x, k) => supabase.from("lineas").update({ orden: k }).eq("id", x.id)),
    ]);
    recargar();
  }

  async function moverLinea(l: Linea, dir: -1 | 1) {
    const i = lineas.findIndex((x) => x.id === l.id), j = i + dir;
    if (j < 0 || j >= lineas.length) {
      // Primera o última línea: pasa al bloque de arriba o de abajo (del mismo tipo: calentamiento o entreno).
      const hermanos = d.bloques.filter((x) => x.modelo_id === b.modelo_id && x.mes === b.mes && x.texto_libre === null
        && tipoBloque(x) === tipoBloque(b)).sort((a, x) => a.orden - x.orden);
      const destino = hermanos[hermanos.findIndex((x) => x.id === b.id) + dir];
      if (!destino) return;
      const suyas = d.lineas.filter((x) => x.bloque_id === destino.id && x.id !== l.id).sort((a, x) => a.orden - x.orden);
      const nuevas = dir === 1 ? [l, ...suyas] : [...suyas, l];
      await Promise.all([
        ...nuevas.map((x, k) => supabase.from("lineas").update(x.id === l.id ? { bloque_id: destino.id, orden: k } : { orden: k }).eq("id", x.id)),
        ...lineas.filter((x) => x.id !== l.id).map((x, k) => supabase.from("lineas").update({ orden: k }).eq("id", x.id)),
      ]);
      return recargar();
    }
    const lista = [...lineas]; [lista[i], lista[j]] = [lista[j], lista[i]];
    await Promise.all(lista.map((x, k) => supabase.from("lineas").update({ orden: k }).eq("id", x.id)));
    recargar();
  }

  const fase = esCalent ? faseWarm(b) : null;
  const ayudaWarm = fase === "estatico" ? "Guía: movilidad / respiración 4' · control motor 2'."
    : fase === "dinamico" ? "Guía: dinámico 4' (plyo extensiva, coordinación, juegos)."
    : "Guía: movilidad / respiración 4' · control motor 2' · dinámico 4' (plyo extensiva, coordinación).";
  // Patrones de calentamiento de esta fase, agrupados por estructura (Cadera, Hombro, Tobillo…).
  const patronesFase = esAcond ? d.patronesAcond.filter((p) => p.grupo === tipoAcond) : d.patronesCalentamiento.filter((p) => !fase || faseDePatron(p.nombre) === fase);
  const estructuras = [...new Set(patronesFase.map((p) => estructuraDePatron(p.nombre)))];
  const estructuraDeLinea = (l: Linea) => {
    const ej = d.ejercicios.find((e) => e.id === l.ejercicio_id);
    const p = ej ? [...d.patronesCalentamiento, ...d.patronesAcond].find((x) => tienePatron(ej, x.id)) : undefined;
    return p ? estructuraDePatron(p.nombre) : "";
  };
  // En los bloques de entreno no se sugieren ejercicios de calentamiento ni de acondicionamiento.
  const idsNoEntreno = new Set([...d.patronesCalentamiento, ...d.patronesAcond].map((p) => p.id));
  const ejerciciosCal = (estructura: string) => {
    const ids = patronesFase.filter((p) => !estructura || estructuraDePatron(p.nombre) === estructura).map((p) => p.id);
    return d.ejercicios.filter((e) => patronesDe(e).some((p) => ids.includes(p)));
  };

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
        <input className="campo !text-base font-semibold" style={{ width: `${Math.max(8, b.nombre.length + 2)}ch` }} disabled={!editor} value={b.nombre} title="Nombre del bloque"
          onChange={(e) => setBloque({ nombre: e.target.value })} onBlur={(e) => guardarBloque({ nombre: e.target.value })} />
        {editor && (
          <select className="celda !w-auto !py-1 text-xs text-slate-500" title="Tipo de bloque: cambia cómo se rellenan los ejercicios y cómo sale en la ficha"
            value={tipoDeB(b)} onChange={async (e) => {
              const { error } = await supabase.from("bloques").update({ tipo: e.target.value }).eq("id", b.id);
              if (error) alert(error.message.includes("tipo") ? "Falta activar el formato de planes en Supabase (SQL 0009_formato_plan)." : error.message);
              else setBloque({ tipo: e.target.value });
            }}>
            {TIPOS_BLOQUE.map((t) => <option key={t.tipo} value={t.tipo}>{t.nombre}</option>)}
          </select>
        )}
        <label className="flex items-center gap-1 text-xs text-slate-500">Formato
          <input className="celda !w-40" placeholder="p. ej. 3 series · 12'" title="Pon los minutos con ' (p. ej. 12') y el horario se calcula solo." disabled={!editor} value={b.formato ?? ""}
            onChange={(e) => setBloque({ formato: e.target.value })} onBlur={(e) => guardarBloque({ formato: e.target.value })} />
        </label>
        {/* Los planes individuales no tienen horario de clases. */}
        {tipoDePlan(d.plan) !== "Individual" && <label className="flex items-center gap-1 text-xs text-slate-500">Horario
          {horario?.auto ? (
            <span className="rounded-md bg-white px-2 py-1.5 text-sm tabular-nums text-slate-700" title="Minuto de inicio en las clases de :00, :15, :30 y :45. Se calcula con los minutos de los bloques anteriores.">
              {horario.texto}
            </span>
          ) : (
            <input className="celda !w-36" placeholder="05-20-35-50" title="Pon minutos en el Formato de los bloques anteriores (p. ej. 12') y se calcula solo." disabled={!editor} value={b.timing ?? ""}
              onChange={(e) => setBloque({ timing: e.target.value })} onBlur={(e) => guardarBloque({ timing: e.target.value })} />
          )}
        </label>}
        {editor && !esWarmUp && !esLibre && (
          <span className="ml-auto flex items-center gap-1 text-xs text-slate-500">
            Semanas
            <button className="boton-mini !text-sm" onClick={() => b.num_semanas > 1 && guardarBloque({ num_semanas: b.num_semanas - 1 })}>−</button>
            <span className="font-medium text-slate-800">{b.num_semanas}</span>
            <button className="boton-mini !text-sm" onClick={() => guardarBloque({ num_semanas: b.num_semanas + 1 })}>+</button>
          </span>
        )}
        {editor && <button className={`boton-mini ${esWarmUp || esLibre ? "ml-auto" : ""}`} title="Borrar bloque" onClick={borrarBloque}>Borrar bloque</button>}
      </div>
      {esCalent && editor && <p className="px-3 pt-2 text-xs text-slate-500">{ayudaWarm} Elige la estructura y al escribir te salen sus ejercicios.</p>}
      {esAcond && editor && <p className="px-3 pt-2 text-xs text-slate-500">{tipoAcond === "Tuning" ? "Elige el patrón (Bíceps, Tríceps…) y el ejercicio; luego la dosi y la modalitat (drop set, parcials…)."
          : "Elige el patrón (Airbike, Run, Trineu, Metcon) y el ejercicio; luego treball, descans y sèries."}
        {!d.patronesAcond.length && " (Faltan los patrones de Conditioning y Tuning en la biblioteca: ejecuta el SQL que te pasé.)"}</p>}
      {esLibre ? (
        <div className="p-3">
          <textarea className="celda min-h-32 resize-y leading-relaxed" disabled={!editor} value={b.texto_libre ?? ""}
            placeholder={tipoDeB(b) === "foam" ? "Qué hacemos en el foam (zonas, tiempo por zona…)" : "Escribe el bloque tal como lo verá el equipo"}
            onChange={(e) => setBloque({ texto_libre: e.target.value })} onBlur={(e) => guardarBloque({ texto_libre: e.target.value })} />
        </div>
      ) : (
        <div className="overflow-x-auto p-2"
          onDragOver={(e) => { if (!aceptaDrag(e)) return; e.preventDefault(); if (sobre === null) setSobre(lineas.length); }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setSobre(null); }}
          onDrop={(e) => { if (!aceptaDrag(e)) return; e.preventDefault(); soltar(e.dataTransfer.getData(tipoDrag), sobre ?? lineas.length); }}>
          <table className="w-full min-w-[34rem] border-separate border-spacing-x-1 border-spacing-y-1.5 text-sm">
            <thead><tr className="text-left text-xs text-slate-500">
              {editor && <th className="w-4" />}
              {esWarmUp && <th className="w-36 px-1 font-medium">{esAcond ? "Patrón" : fase === "dinamico" ? "Tipo" : "Estructura"}</th>}
              <th className="px-1 font-medium">Ejercicio</th>
              {esAcond ? <th className="w-96 font-medium">{CAMPOS[tipoAcond].join(" · ")}</th> : esWarmUp ? <th className="w-56 font-medium">Dosis (reps, tiempo…)</th> : (
                <>
                  <th className="w-72 font-medium">Prog-reg</th>
                  {semanas.map((s) => <th key={s} className="w-20 font-medium">{formatoDe(d.plan).columnas[s] ?? `S${s + 1}`}</th>)}
                </>
              )}
              <th className="w-20" />
            </tr></thead>
            <tbody>
              {lineas.map((l, i) => (
                <tr key={l.id} className={`group align-top ${sobre === i ? "[&>td]:shadow-[inset_0_2px_0_#0ea5e9]" : ""} ${sobre === lineas.length && i === lineas.length - 1 ? "[&>td]:shadow-[inset_0_-2px_0_#0ea5e9]" : ""}`}
                  onDragOver={(e) => {
                    if (!aceptaDrag(e)) return; e.preventDefault(); e.stopPropagation();
                    const r = e.currentTarget.getBoundingClientRect();
                    setSobre(e.clientY < r.top + r.height / 2 ? i : i + 1);
                  }}>
                  {editor && (
                    <td className="cursor-grab select-none pt-2 text-center text-slate-300 hover:text-slate-600 active:cursor-grabbing" title="Arrastra para mover (también a otro bloque)"
                      draggable onDragStart={(e) => {
                        e.dataTransfer.setData(tipoDrag, l.id); e.dataTransfer.effectAllowed = "move";
                        const fila = e.currentTarget.closest("tr"); if (fila) e.dataTransfer.setDragImage(fila, 10, 10);
                      }} onDragEnd={() => setSobre(null)}>⠿</td>
                  )}
                  {esWarmUp && (
                    <td>
                      <select className="celda" disabled={!editor} value={filtro[l.id] ?? estructuraDeLinea(l)}
                        onChange={(e) => setFiltro({ ...filtro, [l.id]: e.target.value })}>
                        <option value="">Todas</option>
                        {estructuras.map((x) => <option key={x}>{x}</option>)}
                      </select>
                    </td>
                  )}
                  <td className="min-w-56">
                    <CampoEjercicio className="celda font-medium" disabled={!editor} placeholder={esCalent ? "Ejercicio de calentamiento" : "Ejercicio"}
                      valor={nombreLinea(l, d.ejercicios)} onConfirmar={(v) => elegir(l, v)}
                      video={d.ejercicios.find((e) => e.id === l.ejercicio_id)?.video_url}
                      opciones={(esWarmUp ? ejerciciosCal(filtro[l.id] ?? estructuraDeLinea(l)) : d.ejercicios.filter((e) => !patronesDe(e).length || patronesDe(e).some((p) => !idsNoEntreno.has(p)))).map((e) => e.nombre)} />
                    {editor && !l.ejercicio_id && !!l.texto?.trim() && (
                      esWarmUp && !patronPara(l)
                        ? <label className="mt-0.5 flex items-center gap-1 px-1 text-[11px] text-sky-700">+ guardar «{l.texto.trim()}» en la biblioteca, en
                            <select className="rounded border border-slate-200 bg-white px-1 text-[11px] text-slate-700" value=""
                              onChange={(e) => e.target.value && aBiblioteca(l, e.target.value)}>
                              <option value="">elige {esAcond ? "patrón" : "estructura"}…</option>
                              {patronesFase.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                            </select>
                          </label>
                        : <button className="mt-0.5 px-1 text-[11px] text-sky-700 hover:underline" onClick={() => aBiblioteca(l)}>+ guardar «{l.texto.trim()}» en la biblioteca</button>
                    )}
                    {!esWarmUp && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {d.reglas.map((r) => {
                          const on = l.marcas?.includes(r.marca);
                          return editor || on ? (
                            <button key={r.id} disabled={!editor}
                              onClick={() => guardarLinea(l, { marcas: on ? l.marcas.filter((x) => x !== r.marca) : [...(l.marcas ?? []), r.marca] })}
                              className={`rounded px-1.5 text-[11px] ${on ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-400 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"}`}>
                              {r.marca}
                            </button>
                          ) : null;
                        })}
                      </div>
                    )}
                  </td>
                  {esAcond ? (() => {
                    const tipo = tipoAcond;
                    const n = CAMPOS[tipo].length;
                    return (
                      <td><div className="flex gap-1">
                        {CAMPOS[tipo].map((et, c) => {
                          // Tuning: la dosi va en semanas[0] y la modalitat en prog_reg.
                          const esProg = tipo === "Tuning" && c === n - 1;
                          const valor = esProg ? l.prog_reg ?? "" : l.semanas?.[c] ?? "";
                          return <input key={et} className="celda min-w-0" disabled={!editor} title={et} value={valor} placeholder={`${et.toLowerCase()} (${EJEMPLOS[tipo][c]})`}
                            onChange={(e) => { if (esProg) setLinea(l, { prog_reg: e.target.value }); else { const v = [...(l.semanas ?? [])]; v[c] = e.target.value; setLinea(l, { semanas: v }); } }}
                            onBlur={(e) => (esProg ? guardarLinea(l, { prog_reg: e.target.value }) : guardarLinea(l, { semanas: l.semanas }))} />;
                        })}
                      </div></td>
                    );
                  })() : (
                  <td>
                    {esWarmUp ? (
                      <input className="celda" disabled={!editor} value={l.prog_reg ?? ""} placeholder={"2 x 8, 30\"…"}
                        onChange={(e) => setLinea(l, { prog_reg: e.target.value })} onBlur={(e) => guardarLinea(l, { prog_reg: e.target.value })} />
                    ) : (() => {
                      // Prog-reg: un campo para la progresión y otro para la regresión (se pueden rellenar los dos).
                      const pr = leerProgReg(l.prog_reg);
                      return (
                        <div className="flex gap-1">
                          {(["prog", "reg"] as const).map((k) => (
                            <label key={k} className={`flex min-w-0 flex-1 items-center rounded-md border bg-white pl-1.5 ${pr[k].trim() ? (k === "prog" ? "border-emerald-300" : "border-amber-300") : "border-slate-200"}`}>
                              <span className={`text-[10px] font-semibold uppercase ${k === "prog" ? "text-emerald-700" : "text-amber-700"}`}>{k === "prog" ? "Prog" : "Reg"}</span>
                              <input className="w-full min-w-0 bg-transparent px-1.5 py-1.5 text-sm outline-none" disabled={!editor} value={pr[k]}
                                onChange={(e) => setLinea(l, { prog_reg: escribirProgReg({ ...pr, [k]: e.target.value }) })}
                                onBlur={() => guardarLinea(l, { prog_reg: l.prog_reg })} />
                            </label>
                          ))}
                        </div>
                      );
                    })()}
                  </td>)}
                  {!esWarmUp && semanas.map((s) => (
                    <td key={s}><input className="celda text-center" disabled={!editor} value={l.semanas?.[s] ?? ""} placeholder="–"
                      onChange={(e) => { const v = [...(l.semanas ?? [])]; v[s] = e.target.value; setLinea(l, { semanas: v }); }}
                      onBlur={() => guardarLinea(l, { semanas: l.semanas })} /></td>
                  ))}
                  <td className="whitespace-nowrap pt-1.5 text-right">
                    {editor && (
                      <span className="opacity-30 group-focus-within:opacity-100 group-hover:opacity-100">
                        <button className="boton-mini" title="Subir (si es la primera, pasa al bloque de arriba)" onClick={() => moverLinea(l, -1)}>↑</button>
                        <button className="boton-mini" title="Bajar (si es la última, pasa al bloque de abajo)" onClick={() => moverLinea(l, 1)}>↓</button>
                        <button className="boton-mini" title="Quitar línea" onClick={() => borrarLinea(l)}>✕</button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editor && !esLibre && <button className="boton-mini mx-3 mb-2" onClick={nuevaLinea}>+ añadir ejercicio</button>}
    </div>
  );
}

function PlanoModelo({ d, setD, modelo, mes, bloques, editor }: {
  d: DatosMes; setD: (d: DatosMes) => void; modelo: Modelo; mes: number; bloques: Bloque[]; editor: boolean;
}) {
  const guardar = useGuardadoDiferido(async (els: Elemento[]) => {
    const { error } = await supabase.from("colocaciones")
      .upsert({ sala_id: d.sala!.id, modelo_id: modelo.id, mes, elementos: els }, { onConflict: "sala_id,modelo_id,mes" });
    if (error) alert(error.message);
  });
  if (!d.sala) return <p className="text-xs text-slate-500">Para colocar el material, primero dibuja la sala en <Link href="/sala" className="underline">Sala</Link>.</p>;
  const col = d.colocaciones.find((c) => c.modelo_id === modelo.id);
  const elementos = planoDeSesion(d.sala.base, col?.elementos);
  async function guardarCatalogo(catalogo: MaterialPropio[]) {
    const { error } = await supabase.from("salas").update({ catalogo }).eq("id", d.sala!.id);
    if (error) alert(error.message.includes("catalogo") ? "Falta activar «Mi material» en Supabase (SQL 0005_material_propio)." : error.message);
    else setD({ ...d, sala: { ...d.sala!, catalogo } });
  }
  function cambiar(els: Elemento[]) {
    const resto = d.colocaciones.filter((c) => c.modelo_id !== modelo.id);
    setD({ ...d, colocaciones: [...resto, { sala_id: d.sala!.id, modelo_id: modelo.id, mes, elementos: els }] });
    guardar(els);
  }
  return (
    <div className="space-y-2">
      {!col && <p className="text-xs text-slate-500">Ahora mismo es igual que el plano base. En cuanto muevas algo, quedará guardado solo para esta sesión.</p>}
      {editor && <p className="text-xs text-slate-500">Suelos, paredes, puertas, racks y poleas están bloqueados aquí; si cambian de verdad, se cambian en <Link href="/sala" className="underline">Sala</Link>.</p>}
      <PlanoSala ancho={d.sala.ancho_m} largo={d.sala.largo_m} elementos={elementos} editable={editor} alto={560}
        propios={d.sala.catalogo ?? []} onPropios={guardarCatalogo}
        bloques={bloques.filter((b) => !esWarm(b)).map((b) => b.nombre)} onChange={cambiar}
        bloqueados={elementos.filter(esEstructura).map((e) => e.id)} herramientas={["Texto", "Recuadro"]}
        ejercicios={[...bloques].sort((a, b) => a.orden - b.orden).filter((b) => !esWarm(b))
          .flatMap((b) => d.lineas.filter((l) => l.bloque_id === b.id).sort((a, x) => a.orden - x.orden)
            .map((l) => ({ nombre: nombreLinea(l, d.ejercicios).trim(), bloque: b.nombre })).filter((x) => x.nombre))} />
      {editor && col && (
        <button className="boton-mini" onClick={() => confirm("¿Volver al plano base de la sala? Se pierde lo que hayas movido en esta sesión.") && cambiar(d.sala!.base)}>Volver al plano base</button>
      )}
    </div>
  );
}
