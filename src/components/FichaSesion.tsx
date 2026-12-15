"use client";
import { useLayoutEffect, useRef } from "react";
import PlanoSala, { type Elemento } from "@/components/PlanoSala";
import { calcularHorarios } from "@/lib/fichas";
import { nombreLinea } from "@/lib/useMes";
import type { Bloque, Ejercicio, Linea, Modelo } from "@/lib/tipos";

// Ficha imprimible de UNA sesión (un modelo del mes) en A4 apaisado.
// modo "1": entreno + plano en la misma hoja. modo "2": entreno delante, plano detrás.

export type Letra = "s" | "m" | "l";
const TAM: Record<Letra, { base: string; titulo: string }> = {
  s: { base: "9.5pt", titulo: "10.5pt" },
  m: { base: "11pt", titulo: "12pt" },
  l: { base: "12.5pt", titulo: "13.5pt" },
};

const VERDE = "#a1bfbc", NEGRO = "#21201f", TINTE = "#eaf1f0";

export type DatosFicha = {
  centro: string; mes: string; estructura: string | null; tematica: string | null;
  modelo: Modelo; bloques: Bloque[]; lineas: Linea[]; ejercicios: Ejercicio[];
  sala: { ancho: number; largo: number; elementos: Elemento[] } | null;
};

const esWarm = (b: Bloque) => b.nombre.toLowerCase().startsWith("warm");
const esFoam = (b: Bloque) => b.nombre.toLowerCase().startsWith("foam");

export function FichaSesion({ datos, modo, letra, onNoCabe }: {
  datos: DatosFicha; modo: "1" | "2"; letra: Letra; onNoCabe?: (noCabe: boolean) => void;
}) {
  const bloques = [...datos.bloques].sort((a, b) => a.orden - b.orden);
  const horarios = calcularHorarios(bloques);
  const conPlano = !!datos.sala && datos.sala.elementos.length > 0;
  const nombresPlano = bloques.filter((b) => !esWarm(b) && !esFoam(b)).map((b) => b.nombre);
  const t = TAM[letra];

  const hoja1 = useRef<HTMLDivElement>(null);
  const zonaPlano = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const h = hoja1.current; if (!h) return;
    const desborda = h.scrollHeight > h.clientHeight + 2;
    // En 1 página el plano necesita un mínimo de alto para leerse (~45 mm).
    const planoMin = modo === "1" && conPlano && (zonaPlano.current?.clientHeight ?? 999) < 170;
    onNoCabe?.(desborda || !!planoMin);
  });

  const cabecera = (extra?: string) => (
    <header className="flex items-end gap-3 border-b pb-[2mm]" style={{ borderColor: NEGRO }}>
      <div className="leading-tight">
        <div className="text-[8pt] uppercase tracking-wider text-zinc-500">{datos.centro} · {datos.mes}</div>
        <div className="font-bold uppercase" style={{ fontSize: "15pt", color: NEGRO }}>
          {datos.modelo.nombre}{datos.modelo.dias ? <span className="font-normal"> · {datos.modelo.dias}</span> : null}
          {extra && <span className="font-normal text-zinc-500"> · {extra}</span>}
        </div>
      </div>
      <div className="ml-auto text-right text-[9pt] leading-tight text-zinc-600">
        {datos.estructura && <div><b style={{ color: NEGRO }}>{datos.estructura}</b></div>}
        {datos.tematica && <div>{datos.tematica}</div>}
      </div>
    </header>
  );

  const plano = (alto: number) => datos.sala && (
    <PlanoSala ancho={datos.sala.ancho} largo={datos.sala.largo} elementos={datos.sala.elementos}
      editable={false} alto={alto} bloques={nombresPlano} />
  );

  return (
    <>
      <div ref={hoja1} className="hoja-a4 flex flex-col gap-[3mm]" style={{ fontSize: t.base }}>
        {cabecera()}
        <div className="shrink-0" style={{ columnCount: 2, columnGap: "6mm", columnFill: "balance" }}>
          {bloques.map((b) => <BloqueFicha key={b.id} b={b} horario={horarios.get(b.id)?.texto ?? null} datos={datos} titulo={t.titulo} />)}
          {!bloques.length && <p className="text-zinc-400">Esta sesión todavía no tiene bloques.</p>}
        </div>
        {modo === "1" && conPlano && (
          <div ref={zonaPlano} className="plano-hoja flex min-h-0 flex-1 flex-col justify-end">{plano(2000)}</div>
        )}
      </div>
      {modo === "2" && conPlano && (
        <div className="hoja-a4 flex flex-col gap-[3mm]">
          {cabecera("Plano de sala")}
          <div className="plano-hoja flex min-h-0 flex-1 flex-col justify-center">{plano(2000)}</div>
        </div>
      )}
    </>
  );
}

function BloqueFicha({ b, horario, datos, titulo }: { b: Bloque; horario: string | null; datos: DatosFicha; titulo: string }) {
  const lineas = datos.lineas.filter((l) => l.bloque_id === b.id).sort((a, x) => a.orden - x.orden)
    .filter((l) => nombreLinea(l, datos.ejercicios));
  const warm = esWarm(b);
  const sem = Array.from({ length: b.num_semanas || 0 }, (_, i) => i);
  const texto = b.texto_libre?.trim();

  return (
    <section className="mb-[3mm] break-inside-avoid" style={{ breakInside: "avoid" }}>
      <div className="flex items-baseline gap-2 px-[1.5mm] py-[0.8mm] font-bold"
        style={{ background: TINTE, borderLeft: `1.2mm solid ${VERDE}`, color: NEGRO, fontSize: titulo, printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
        <span className="uppercase">{b.nombre}</span>
        {b.formato && <span className="font-normal">{b.formato}</span>}
        {horario && <span className="ml-auto font-normal tabular-nums text-zinc-600">{horario}</span>}
      </div>
      {!lineas.length ? (
        texto ? <p className="whitespace-pre-line px-[1.5mm] pt-[1mm] leading-snug">{texto}</p> : null
      ) : (
        <table className="w-full border-collapse leading-snug">
          {!warm && sem.length > 0 && (
            <thead>
              <tr className="text-left text-[0.8em] uppercase tracking-wide text-zinc-500">
                <th className="px-[1.5mm] font-medium" />
                <th className="font-medium">Prog-reg</th>
                {sem.map((s) => <th key={s} className="w-[13mm] text-center font-medium">S{s + 1}</th>)}
              </tr>
            </thead>
          )}
          <tbody>
            {lineas.map((l) => (
              <tr key={l.id} className="border-b border-zinc-200 align-top">
                <td className="px-[1.5mm] py-[0.7mm] font-semibold" style={{ color: NEGRO }}>{nombreLinea(l, datos.ejercicios)}</td>
                <td className={`py-[0.7mm] pr-[1.5mm] text-zinc-600 ${warm ? "text-right" : ""}`}>{l.prog_reg}</td>
                {!warm && sem.map((s) => (
                  <td key={s} className="whitespace-nowrap border-l border-zinc-200 px-[0.5mm] py-[0.7mm] text-center text-[0.92em] tabular-nums">{l.semanas?.[s]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {lineas.length > 0 && texto && <p className="whitespace-pre-line px-[1.5mm] pt-[1mm] text-zinc-600">{texto}</p>}
    </section>
  );
}

// Estilos de hoja: en pantalla se ve como un folio; al imprimir, cada .hoja-a4 es una página exacta.
export const ESTILOS_HOJA = `
.hoja-a4 { width: 297mm; height: 210mm; padding: 8mm 10mm; box-sizing: border-box; overflow: hidden; background: white;
  margin: 0 auto 8mm; box-shadow: 0 1px 4px rgba(0,0,0,.15); }
.plano-hoja svg { height: 100% !important; max-height: none !important; min-height: 0; }
.plano-hoja > div { display: flex; flex-direction: column; min-height: 0; flex: 1; }
@media print {
  @page { size: A4 landscape; margin: 0; }
  html, body { background: white !important; }
  .hoja-a4 { margin: 0; box-shadow: none; height: 209.5mm; break-after: page; page-break-after: always; }
  .hoja-a4:last-child { break-after: auto; page-break-after: auto; }
}
`;
