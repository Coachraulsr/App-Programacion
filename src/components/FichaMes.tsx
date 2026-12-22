"use client";
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import PlanoSala, { COLORES_BLOQUE, type Elemento } from "@/components/PlanoSala";
import { calcularHorarios } from "@/lib/fichas";
import { nombreLinea } from "@/lib/useMes";
import { leerProgReg } from "@/lib/progreg";
import { resumenAcond, tipoDeLinea } from "@/lib/acond";
import { claseBloque } from "@/lib/formato";
import type { Bloque, Ejercicio, Linea, Modelo } from "@/lib/tipos";

// Ficha imprimible del MES: los 3 modelos (A, B, C) en una hoja A4 apaisada.
// modo "1": entrenos + planos en la misma cara. modo "2": entrenos delante, planos detrás.

// Letra máxima (pt). Si el contenido no cabe en la hoja, la ficha la va bajando sola hasta que encaja,
// así cualquier cosa que se añada en el futuro (más ejercicios, textos largos…) se adapta a la hoja.
export type Letra = "s" | "m" | "l";
const MAX_PT: Record<Letra, number> = { s: 8, m: 9.5, l: 11 };
// Mínimo legible: con todo en una cara (planos incluidos) no bajamos de 7 pt; con los planos detrás, de 5.5 pt.
const MIN_PT = { "1": 7, "2": 5.5 } as const;

const VERDE = "#a1bfbc", NEGRO = "#21201f", TINTE = "#eaf1f0";

export type SesionFicha = { modelo: Modelo; bloques: Bloque[]; elementos: Elemento[] | null };
export type DatosFicha = {
  centro: string; mes: string; estructura: string | null; tematica: string | null; notas?: string | null;
  /** Títulos de las columnas de progresión (S1–S4…) y minutos de inicio de las clases. */
  columnas?: string[]; inicios?: number[];
  sesiones: SesionFicha[]; lineas: Linea[]; ejercicios: Ejercicio[];
  sala: { ancho: number; largo: number } | null;
};

const esWarm = (b: Bloque) => claseBloque(b) === "warm";
const esFoam = (b: Bloque) => claseBloque(b) === "foam" || claseBloque(b) === "texto";
const ordenar = (bs: Bloque[]) => [...bs].sort((a, b) => a.orden - b.orden);
const nombresPlano = (bs: Bloque[]) => ordenar(bs).filter((b) => !esWarm(b) && !esFoam(b)).map((b) => b.nombre);

export function FichaMes({ datos, modo, letra, onNoCabe }: {
  datos: DatosFicha; modo: "1" | "2"; letra: Letra; onNoCabe?: (noCabe: boolean) => void;
}) {
  const max = MAX_PT[letra];
  // Firma del contenido: si cambia (o la letra o el modo), se vuelve a probar desde la letra máxima.
  const clave = JSON.stringify([letra, modo, datos.notas ?? "", datos.lineas.map((l) => [l.id, l.texto, l.ejercicio_id, l.prog_reg, l.semanas, l.bloque_id]),
    datos.sesiones.map((s) => s.bloques.map((b) => [b.id, b.nombre, b.formato, b.texto_libre, b.orden]))]);
  const [ajuste, setAjuste] = useState({ clave, pt: max });
  const pt = ajuste.clave === clave ? ajuste.pt : max;
  const conPlano = !!datos.sala && datos.sesiones.some((s) => s.elementos?.length);
  // Sin planos en la misma cara (o sin planos), la hoja es solo texto y la letra puede bajar más.
  const min = modo === "1" && conPlano ? MIN_PT["1"] : MIN_PT["2"];
  const leyenda = datos.sesiones.length ? nombresPlano(datos.sesiones[0].bloques) : [];

  const hoja1 = useRef<HTMLDivElement>(null);
  const zonaPlanos = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const h = hoja1.current; if (!h) return;
    const desborda = h.scrollHeight > h.clientHeight + 2 || h.scrollWidth > h.clientWidth + 2;
    // En la misma cara, cada plano necesita un mínimo de alto para leerse (~38 mm).
    const planoBajo = modo === "1" && conPlano && (zonaPlanos.current?.clientHeight ?? 999) < 145;
    const mal = desborda || !!planoBajo;
    if (mal && pt > min) {
      setAjuste({ clave, pt: Math.max(min, Math.round((pt - 0.25) * 100) / 100) });
      return;
    }
    onNoCabe?.(mal);
  }, [pt, clave, min, modo, conPlano, onNoCabe]);

  const cabecera = (extra?: string) => (
    <header className="flex items-end gap-3 border-b pb-[1.5mm]" style={{ borderColor: NEGRO }}>
      <div className="leading-tight">
        <div className="text-[7.5pt] uppercase tracking-wider text-zinc-500">{datos.centro}</div>
        <div className="font-bold uppercase" style={{ fontSize: "14pt", color: NEGRO }}>
          {datos.mes}{extra && <span className="font-normal text-zinc-500"> · {extra}</span>}
        </div>
      </div>
      <div className="ml-auto text-right text-[9pt] leading-tight text-zinc-600">
        {datos.estructura && <div><b style={{ color: NEGRO }}>{datos.estructura}</b></div>}
        {datos.tematica && <div>{datos.tematica}</div>}
      </div>
    </header>
  );

  const titulo = (m: Modelo) => (
    <div className="mb-[0.6em] flex items-baseline gap-1.5 border-b-2 pb-[0.2em] font-bold uppercase" style={{ borderColor: VERDE, color: NEGRO, fontSize: "max(1.3em, 9pt)" }}>
      {m.nombre}{m.dias && <span className="text-[0.8em] font-normal text-zinc-600">{m.dias}</span>}
    </div>
  );

  const plano = (s: SesionFicha) => datos.sala && s.elementos?.length ? (
    <PlanoSala ancho={datos.sala.ancho} largo={datos.sala.largo} elementos={s.elementos}
      editable={false} alto={2000} bloques={nombresPlano(s.bloques)} leyenda={false} />
  ) : <p className="text-zinc-400">Sin plano.</p>;

  const pieLeyenda = leyenda.length > 0 && (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[7.5pt] text-zinc-600">
      {leyenda.map((b, i) => (
        <span key={b} className="flex items-center gap-1">
          <span className="inline-block h-[2.2mm] w-[2.2mm] rounded-sm" style={{ background: COLORES_BLOQUE[i % COLORES_BLOQUE.length], printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }} />{b}
        </span>
      ))}
    </div>
  );

  const notas = datos.notas?.trim() ? (
    <div className="min-h-0 overflow-hidden whitespace-pre-line rounded-[1mm] border border-zinc-300 px-[3mm] py-[2mm] text-[9.5pt] leading-snug text-zinc-800">
      <div className="mb-[1mm] text-[7.5pt] font-semibold uppercase tracking-wide text-zinc-500">Notas</div>
      {datos.notas.trim()}
    </div>
  ) : null;

  const cols = `repeat(${Math.max(1, datos.sesiones.length)}, minmax(0, 1fr))`;

  return (
    <>
      <div ref={hoja1} className="hoja-a4 flex flex-col gap-[2.5mm]" data-pt={pt} style={{ fontSize: `${pt}pt` }}>
        {cabecera()}
        <div className="grid shrink-0 gap-[5mm]" style={{ gridTemplateColumns: cols }}>
          {datos.sesiones.map((s) => {
            const bs = ordenar(s.bloques);
            const horarios = calcularHorarios(bs, datos.inicios);
            return (
              <div key={s.modelo.id} className="min-w-0">
                {titulo(s.modelo)}
                {bs.map((b) => <BloqueFicha key={b.id} b={b} horario={horarios.get(b.id)?.texto ?? null} datos={datos} titulo="1.06em" />)}
                {!bs.length && <p className="text-zinc-400">Esta sesión todavía no tiene bloques.</p>}
              </div>
            );
          })}
        </div>
        {modo === "1" && conPlano && (
          <>
            <div ref={zonaPlanos} className="grid min-h-0 flex-1 gap-[5mm]" style={{ gridTemplateColumns: cols }}>
              {datos.sesiones.map((s) => <div key={s.modelo.id} className="plano-hoja flex min-h-0 flex-col justify-end">{plano(s)}</div>)}
            </div>
            {pieLeyenda}
            {notas}
          </>
        )}
      </div>
      {modo === "2" && conPlano && (
        <div className="hoja-a4 flex flex-col gap-[2.5mm]">
          {cabecera("Planos de sala")}
          <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-x-[8mm] gap-y-[4mm]">
            {datos.sesiones.map((s) => (
              <div key={s.modelo.id} className="flex min-h-0 flex-col">
                {titulo(s.modelo)}
                <div className="plano-hoja flex min-h-0 flex-1 flex-col justify-center">{plano(s)}</div>
              </div>
            ))}
            {datos.sesiones.length === 3 && <div className="flex min-h-0 flex-col justify-between gap-[3mm]">{notas ?? <span />}{pieLeyenda}</div>}
          </div>
          {datos.sesiones.length !== 3 && <>{notas}{pieLeyenda}</>}
        </div>
      )}
    </>
  );
}

/** Agrupa las líneas: las cortas seguidas van juntas (en dos columnas), cada larga va sola a todo el ancho. */
function gruposEnColumnas<T extends { ancho: boolean }>(items: T[]): T[][] {
  const grupos: T[][] = [];
  for (const it of items) {
    const ult = grupos[grupos.length - 1];
    if (it.ancho || !ult || ult[0].ancho) grupos.push([it]);
    else ult.push(it);
  }
  return grupos;
}

export function BloqueFicha({ b, horario, datos, titulo }: { b: Bloque; horario: string | null; datos: DatosFicha; titulo: string }) {
  const lineas = datos.lineas.filter((l) => l.bloque_id === b.id).sort((a, x) => a.orden - x.orden)
    .filter((l) => nombreLinea(l, datos.ejercicios));
  const acond = claseBloque(b) === "acond";
  const warm = esWarm(b) || acond;
  const esTuning = (l: Linea) => acond && tipoDeLinea(l.semanas) === "Tuning";
  const primerTuning = lineas.find(esTuning)?.id;
  const video = (l: Linea) => datos.ejercicios.find((e) => e.id === l.ejercicio_id)?.video_url || null;
  // Con vídeo, el nombre es un enlace (en pantalla, al imprimir y en el PDF descargado); se ve igual que el texto.
  const conVideo = (l: Linea, nombre: string) => {
    const v = video(l);
    return v ? <a href={v} target="_blank" rel="noreferrer" style={{ color: "inherit", textDecoration: "none" }}>{nombre}</a> : nombre;
  };
  const sem = warm ? [] : Array.from({ length: b.num_semanas || 0 }, (_, i) => i);
  const texto = b.texto_libre?.trim();
  // Texto corto sin ejercicios (p. ej. Foam roller): va en la misma barra del bloque para ahorrar espacio.
  const textoEnCabecera = !lineas.length && !!texto && texto.length <= 45 && !texto.includes("\n");

  return (
    <section className="mb-[0.75em] break-inside-avoid last:mb-0">
      <div className="flex items-baseline gap-1.5 px-[0.5em] py-[0.2em] font-bold"
        style={{ background: TINTE, borderLeft: `0.4em solid ${VERDE}`, color: NEGRO, fontSize: titulo, printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
        <span className="uppercase">{b.nombre}</span>
        {b.formato && <span className="font-normal">{b.formato}</span>}
        {textoEnCabecera && <span className="min-w-0 truncate font-normal text-zinc-600">· {texto}</span>}
        {horario && <span className="ml-auto whitespace-nowrap font-normal tabular-nums text-zinc-600">{horario}</span>}
      </div>
      {!lineas.length ? (
        texto && !textoEnCabecera ? <p className="whitespace-pre-line px-[0.5em] pt-[0.25em] leading-snug">{texto}</p> : null
      ) : warm ? (
        // Calentamiento, Acondicionament y Tuning: ejercicio + dosis en dos columnas para ahorrar alto.
        // Orden por columnas: se baja por la izquierda y se sigue por la derecha. Un ejercicio largo
        // ocupa todo el ancho y corta el grupo, para no partir el nombre letra a letra.
        <div className="leading-tight">
          {gruposEnColumnas(lineas.map((l) => {
            const nombre = nombreLinea(l, datos.ejercicios);
            const dosis = acond ? resumenAcond(tipoDeLinea(l.semanas), l.semanas ?? [], l.prog_reg) : l.prog_reg ?? "";
            return { l, nombre, dosis, ancho: nombre.length + dosis.length > 32 };
          })).map((g, gi) => (
            <div key={gi} className="grid grid-cols-2 gap-x-[0.8em]"
              style={g.length > 1 ? { gridAutoFlow: "column", gridTemplateRows: `repeat(${Math.ceil(g.length / 2)}, auto)` } : undefined}>
              {g.map(({ l, nombre, dosis, ancho }) => (
                <div key={l.id} className={`flex items-baseline justify-between gap-[0.6em] border-b border-zinc-200 px-[0.5em] py-[0.2em] ${ancho ? "col-span-2" : ""}`}>
                  <span className="min-w-0 break-words font-semibold" style={{ color: NEGRO }}>{conVideo(l, nombre)}</span>
                  <span className="max-w-[60%] text-right text-zinc-600">{dosis}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <table className="w-full table-fixed border-collapse leading-tight">
          {sem.length > 0 && (
            <thead>
              <tr className="text-[0.8em] uppercase text-zinc-500">
                <th />
                {sem.map((s) => <th key={s} className={`${sem.length === 1 ? "w-[6.5em]" : "w-[4.6em]"} text-center font-medium`}>{datos.columnas?.[s] ?? `S${s + 1}`}</th>)}
              </tr>
            </thead>
          )}
          <tbody>
            {lineas.map((l) => (<Fragment key={l.id}>
              {l.id === primerTuning && lineas[0].id !== l.id && (
                <tr><td colSpan={2} className="px-[0.5em] pt-[0.3em] text-[0.8em] font-semibold uppercase tracking-wide text-zinc-500">Tuning</td></tr>
              )}
              <tr className="border-b border-zinc-200 align-top">
                <td className="break-words px-[0.5em] py-[0.2em]">
                  <div className="font-semibold" style={{ color: NEGRO }}>{conVideo(l, nombreLinea(l, datos.ejercicios))}</div>
                  {!warm && l.prog_reg && (() => {
                    const pr = leerProgReg(l.prog_reg);
                    if (!pr.prog.trim() && !pr.reg.trim()) return null;
                    return <div className="text-[0.88em] text-zinc-500">
                      {pr.prog.trim() && <><b className="font-semibold text-zinc-700">Prog </b>{pr.prog}</>}
                      {pr.prog.trim() && pr.reg.trim() && " · "}
                      {pr.reg.trim() && <><b className="font-semibold text-zinc-700">Reg </b>{pr.reg}</>}
                    </div>;
                  })()}
                </td>
                {warm && <td className="w-[40%] break-words py-[0.2em] pr-[0.5em] text-right text-zinc-600">
                  {acond ? resumenAcond(tipoDeLinea(l.semanas), l.semanas ?? [], l.prog_reg) : l.prog_reg}</td>}
                {sem.map((s) => (
                  <td key={s} className="break-words border-l border-zinc-200 px-[0.15em] py-[0.2em] text-center text-[0.92em] leading-tight tabular-nums">{l.semanas?.[s]}</td>
                ))}
              </tr>
            </Fragment>))}
          </tbody>
        </table>
      )}
      {lineas.length > 0 && texto && <p className="whitespace-pre-line px-[0.5em] pt-[0.25em] text-zinc-600">{texto}</p>}
    </section>
  );
}

// Estilos de hoja: en pantalla se ve como un folio; al imprimir, cada .hoja-a4 es una página exacta.
export const ESTILOS_HOJA = `
.hoja-a4 { width: 297mm; height: 210mm; padding: 7mm 8mm; box-sizing: border-box; overflow: hidden; background: white;
  margin: 0 auto 8mm; box-shadow: 0 1px 4px rgba(0,0,0,.15); }
.plano-hoja svg { height: 100% !important; max-height: none !important; min-height: 0; }
.plano-hoja > div { display: flex; flex-direction: column; min-height: 0; flex: 1; }
@media print {
  @page { size: A4 landscape; margin: 0; }
  html, body { background: white !important; margin: 0 !important; padding: 0 !important; height: auto !important; min-height: 0 !important; }
  /* Fuera de las hojas no puede quedar ni un milímetro: cualquier margen sobrante crea una página en blanco. */
  .ficha-impresion, .ficha-impresion > * { margin: 0 !important; padding: 0 !important; }
  .medidor { display: none !important; }
  .hoja-a4 { margin: 0 !important; box-shadow: none; height: 209mm; break-after: page; page-break-after: always; }
  .hoja-a4:last-child { break-after: auto; page-break-after: auto; }
}
`;
