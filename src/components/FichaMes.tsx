"use client";
import { Fragment, useLayoutEffect, useRef } from "react";
import PlanoSala, { COLORES_BLOQUE, type Elemento } from "@/components/PlanoSala";
import { calcularHorarios } from "@/lib/fichas";
import { nombreLinea } from "@/lib/useMes";
import { leerProgReg } from "@/lib/progreg";
import { esBloqueAcond, resumenAcond, tipoDeLinea } from "@/lib/acond";
import type { Bloque, Ejercicio, Linea, Modelo } from "@/lib/tipos";

// Ficha imprimible del MES: los 3 modelos (A, B, C) en una hoja A4 apaisada.
// modo "1": entrenos + planos en la misma cara. modo "2": entrenos delante, planos detrás.

export type Letra = "s" | "m" | "l";
const TAM: Record<Letra, { base: string; titulo: string }> = {
  s: { base: "7.5pt", titulo: "8pt" },
  m: { base: "8.5pt", titulo: "9pt" },
  l: { base: "9.5pt", titulo: "10pt" },
};

const VERDE = "#a1bfbc", NEGRO = "#21201f", TINTE = "#eaf1f0";

export type SesionFicha = { modelo: Modelo; bloques: Bloque[]; elementos: Elemento[] | null };
export type DatosFicha = {
  centro: string; mes: string; estructura: string | null; tematica: string | null;
  sesiones: SesionFicha[]; lineas: Linea[]; ejercicios: Ejercicio[];
  sala: { ancho: number; largo: number } | null;
};

const esWarm = (b: Bloque) => b.nombre.toLowerCase().startsWith("warm");
const esFoam = (b: Bloque) => b.nombre.toLowerCase().startsWith("foam");
const ordenar = (bs: Bloque[]) => [...bs].sort((a, b) => a.orden - b.orden);
const nombresPlano = (bs: Bloque[]) => ordenar(bs).filter((b) => !esWarm(b) && !esFoam(b)).map((b) => b.nombre);

export function FichaMes({ datos, modo, letra, onNoCabe }: {
  datos: DatosFicha; modo: "1" | "2"; letra: Letra; onNoCabe?: (noCabe: boolean) => void;
}) {
  const t = TAM[letra];
  const conPlano = !!datos.sala && datos.sesiones.some((s) => s.elementos?.length);
  const leyenda = datos.sesiones.length ? nombresPlano(datos.sesiones[0].bloques) : [];

  const hoja1 = useRef<HTMLDivElement>(null);
  const zonaPlanos = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const h = hoja1.current; if (!h) return;
    const desborda = h.scrollHeight > h.clientHeight + 2;
    // En la misma cara, cada plano necesita un mínimo de alto para leerse (~38 mm).
    const planoBajo = modo === "1" && conPlano && (zonaPlanos.current?.clientHeight ?? 999) < 145;
    onNoCabe?.(desborda || !!planoBajo);
  });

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
    <div className="mb-[1.5mm] flex items-baseline gap-1.5 border-b-2 pb-[0.5mm] font-bold uppercase" style={{ borderColor: VERDE, color: NEGRO, fontSize: "11pt" }}>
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

  const cols = `repeat(${Math.max(1, datos.sesiones.length)}, minmax(0, 1fr))`;

  return (
    <>
      <div ref={hoja1} className="hoja-a4 flex flex-col gap-[2.5mm]" style={{ fontSize: t.base }}>
        {cabecera()}
        <div className="grid shrink-0 gap-[5mm]" style={{ gridTemplateColumns: cols }}>
          {datos.sesiones.map((s) => {
            const bs = ordenar(s.bloques);
            const horarios = calcularHorarios(bs);
            return (
              <div key={s.modelo.id} className="min-w-0">
                {titulo(s.modelo)}
                {bs.map((b) => <BloqueFicha key={b.id} b={b} horario={horarios.get(b.id)?.texto ?? null} datos={datos} titulo={t.titulo} />)}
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
            {datos.sesiones.length === 3 && <div className="flex items-end">{pieLeyenda}</div>}
          </div>
          {datos.sesiones.length !== 3 && pieLeyenda}
        </div>
      )}
    </>
  );
}

function BloqueFicha({ b, horario, datos, titulo }: { b: Bloque; horario: string | null; datos: DatosFicha; titulo: string }) {
  const lineas = datos.lineas.filter((l) => l.bloque_id === b.id).sort((a, x) => a.orden - x.orden)
    .filter((l) => nombreLinea(l, datos.ejercicios));
  const acond = esBloqueAcond(b.nombre);
  const warm = esWarm(b) || acond;
  const esTuning = (l: Linea) => acond && tipoDeLinea(l.semanas) === "Tuning";
  const primerTuning = lineas.find(esTuning)?.id;
  const sem = warm ? [] : Array.from({ length: b.num_semanas || 0 }, (_, i) => i);
  const texto = b.texto_libre?.trim();

  return (
    <section className="mb-[2mm] break-inside-avoid last:mb-0">
      <div className="flex items-baseline gap-1.5 px-[1.2mm] py-[0.5mm] font-bold"
        style={{ background: TINTE, borderLeft: `1mm solid ${VERDE}`, color: NEGRO, fontSize: titulo, printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
        <span className="uppercase">{b.nombre}</span>
        {b.formato && <span className="font-normal">{b.formato}</span>}
        {horario && <span className="ml-auto whitespace-nowrap font-normal tabular-nums text-zinc-600">{horario}</span>}
      </div>
      {!lineas.length ? (
        texto ? <p className="whitespace-pre-line px-[1.2mm] pt-[0.6mm] leading-snug">{texto}</p> : null
      ) : (
        <table className="w-full border-collapse leading-tight">
          {sem.length > 0 && (
            <thead>
              <tr className="text-[0.8em] uppercase text-zinc-500">
                <th />
                {sem.map((s) => <th key={s} className="w-[9.5mm] text-center font-medium">S{s + 1}</th>)}
              </tr>
            </thead>
          )}
          <tbody>
            {lineas.map((l) => (<Fragment key={l.id}>
              {l.id === primerTuning && lineas[0].id !== l.id && (
                <tr><td colSpan={2} className="px-[1.2mm] pt-[0.8mm] text-[0.8em] font-semibold uppercase tracking-wide text-zinc-500">Tuning</td></tr>
              )}
              <tr className="border-b border-zinc-200 align-top">
                <td className="px-[1.2mm] py-[0.5mm]">
                  <div className="font-semibold" style={{ color: NEGRO }}>{nombreLinea(l, datos.ejercicios)}</div>
                  {!warm && l.prog_reg && (() => {
                    const pr = leerProgReg(l.prog_reg);
                    return <>
                      {pr.prog.trim() && <div className="text-[0.88em] text-zinc-500"><b className="font-semibold text-zinc-700">Prog: </b>{pr.prog}</div>}
                      {pr.reg.trim() && <div className="text-[0.88em] text-zinc-500"><b className="font-semibold text-zinc-700">Reg: </b>{pr.reg}</div>}
                    </>;
                  })()}
                </td>
                {warm && <td className="whitespace-nowrap py-[0.5mm] pr-[1.2mm] text-right text-zinc-600">
                  {acond ? resumenAcond(tipoDeLinea(l.semanas), l.semanas ?? [], l.prog_reg) : l.prog_reg}</td>}
                {sem.map((s) => (
                  <td key={s} className="whitespace-nowrap border-l border-zinc-200 px-[0.4mm] py-[0.5mm] text-center text-[0.92em] tabular-nums">{l.semanas?.[s]}</td>
                ))}
              </tr>
            </Fragment>))}
          </tbody>
        </table>
      )}
      {lineas.length > 0 && texto && <p className="whitespace-pre-line px-[1.2mm] pt-[0.6mm] text-zinc-600">{texto}</p>}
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
  html, body { background: white !important; }
  .medidor { display: none !important; }
  .hoja-a4 { margin: 0; box-shadow: none; height: 209.5mm; break-after: page; page-break-after: always; }
  .hoja-a4:last-child { break-after: auto; page-break-after: auto; }
}
`;
