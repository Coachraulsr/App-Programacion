"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { nombreLinea } from "@/lib/useMes";
import { leerProgReg } from "@/lib/progreg";
import { resumenAcond, tipoDeLinea } from "@/lib/acond";
import { claseBloque } from "@/lib/formato";
import { idVideo } from "@/lib/videos";
import type { Bloque, Linea } from "@/lib/tipos";
import type { DatosFicha, SesionFicha } from "@/components/FichaMes";

// Ficha para mandar a un CLIENTE: A4 vertical, sin plano de sala, un día por hoja en dos columnas
// (de arriba abajo y sigue en la columna de la derecha). La miniatura de cada ejercicio abre su vídeo (también en el PDF).

const VERDE = "#a1bfbc", NEGRO = "#21201f", TINTE = "#eaf1f0";
const color = { printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" } as const;

export function FichaCliente({ datos, programa }: { datos: DatosFicha; programa: string }) {
  return <>{datos.sesiones.map((s) => <DiaCliente key={s.modelo.id} s={s} datos={datos} programa={programa} />)}</>;
}

/**
 * Un día en dos columnas iguales. Los bloques van en orden: se baja por la izquierda y se sigue por la derecha,
 * y el corte entre columnas (siempre entre bloques) se elige midiendo los bloques para que las dos queden igual de altas.
 */
function DiaCliente({ s, datos, programa }: { s: SesionFicha; datos: DatosFicha; programa: string }) {
  const bloques = [...s.bloques].sort((a, b) => a.orden - b.orden).filter((b) => tieneContenido(b, datos));
  const notas = [datos.tematica, datos.notas].filter(Boolean).join("\n");
  const medidor = useRef<HTMLDivElement>(null);
  const firma = JSON.stringify(bloques.map((b) => [b.id, lineasDe(b, datos).map((l) => [l.id, l.texto, l.prog_reg, l.semanas])]));
  const [corte, setCorte] = useState<{ firma: string; i: number } | null>(null);
  useLayoutEffect(() => {
    const m = medidor.current; if (!m) return;
    const altos = [...m.children].map((c) => (c as HTMLElement).getBoundingClientRect().height);
    const total = altos.reduce((a, b) => a + b, 0);
    let mejor = altos.length, peor = total, acum = 0;
    for (let i = 0; i <= altos.length; i++) {
      const alto = Math.max(acum, total - acum);
      if (alto < peor) { peor = alto; mejor = i; }
      acum += altos[i] ?? 0;
    }
    setCorte({ firma, i: mejor });
  }, [firma]);
  const i = corte?.firma === firma ? corte.i : Math.ceil(bloques.length / 2);
  const chico = (b: Bloque) => ["warm", "foam", "texto"].includes(claseBloque(b));
  const pinta = (b: Bloque) => <BloqueCliente key={b.id} b={b} datos={datos} chico={chico(b)} />;

  return (
    <div className="hoja-cliente relative">
      <header className="mb-[4mm] flex items-center gap-[4mm] border-b pb-[3mm]" style={{ borderColor: NEGRO }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-hma.png" alt="" className="h-[15mm] w-[15mm] object-contain" />
        <div className="min-w-0 flex-1">
          <div className="text-[8pt] uppercase tracking-[0.18em] text-zinc-500">{datos.centro}</div>
          <div className="text-[16pt] font-bold leading-tight" style={{ color: NEGRO }}>{programa}</div>
          <div className="text-[10pt] text-zinc-600">{[s.modelo.nombre, s.modelo.dias, datos.mes].filter(Boolean).join(" · ")}</div>
        </div>
        <div className="max-w-[45mm] text-right text-[7.5pt] leading-snug text-zinc-500">Pulsa en la imagen de cada ejercicio para ver el vídeo.</div>
      </header>
      {notas && <div className="fila-cliente mb-[4mm] whitespace-pre-line rounded-[1.5mm] px-[3mm] py-[2mm] text-[8.5pt] leading-snug text-zinc-700"
        style={{ background: TINTE, ...color }}>{notas}</div>}
      <div className="grid grid-cols-2 gap-[6mm]">
        <div>{bloques.slice(0, i).map(pinta)}</div>
        <div>{bloques.slice(i).map(pinta)}</div>
      </div>
      {/* Copia invisible, a ancho de columna, para medir cuánto ocupa cada bloque. */}
      <div ref={medidor} aria-hidden className="pointer-events-none invisible absolute left-0 top-0 w-[90mm]">
        {bloques.map((b) => <div key={b.id} className="flow-root"><BloqueCliente b={b} datos={datos} chico={chico(b)} /></div>)}
      </div>
    </div>
  );
}

const lineasDe = (b: Bloque, datos: DatosFicha) => datos.lineas.filter((l) => l.bloque_id === b.id)
  .sort((a, x) => a.orden - x.orden).filter((l) => nombreLinea(l, datos.ejercicios));
const tieneContenido = (b: Bloque, datos: DatosFicha) => lineasDe(b, datos).length > 0 || !!b.texto_libre?.trim();

function BloqueCliente({ b, datos, chico }: { b: Bloque; datos: DatosFicha; chico?: boolean }) {
  const lineas = lineasDe(b, datos);
  const texto = b.texto_libre?.trim();
  const clase = claseBloque(b);
  const acond = clase === "acond";
  const sinColumnas = clase === "warm" || acond;
  const columnas = (datos.columnas ?? []).slice(0, b.num_semanas || 0);

  const dosis = (l: Linea): string[] => {
    if (acond) return [resumenAcond(tipoDeLinea(l.semanas), l.semanas ?? [], l.prog_reg)];
    if (sinColumnas) return [l.prog_reg ?? ""];
    const vals = columnas.map((c, i) => [c, l.semanas?.[i]?.trim() ?? ""] as const).filter(([, v]) => v);
    if (!vals.length) return [];
    // Una sola columna (Dosis) o todas iguales: solo el valor.
    if (columnas.length === 1 || vals.every(([, v]) => v === vals[0][1]) && vals.length === columnas.length) return [vals[0][1]];
    return vals.map(([c, v]) => `${c}: ${v}`);
  };
  const mini = chico ? "h-[9mm] w-[16mm]" : "h-[11.5mm] w-[20.5mm]";

  return (
    <section className="mb-[4mm]">
      <div className="fila-cliente titulo-cliente mb-[1mm] flex items-baseline gap-2 px-[2.5mm] py-[1mm] text-[9.5pt] font-bold uppercase"
        style={{ background: TINTE, borderLeft: `1.2mm solid ${VERDE}`, color: NEGRO, ...color }}>
        {b.nombre}
        {b.formato && <span className="text-[8.5pt] font-normal normal-case text-zinc-600">{b.formato}</span>}
      </div>
      <div>
        {lineas.map((l) => {
          const v = datos.ejercicios.find((e) => e.id === l.ejercicio_id)?.video_url || null;
          const pr = sinColumnas ? { prog: "", reg: "" } : leerProgReg(l.prog_reg);
          const ds = dosis(l).filter(Boolean);
          return (
            <div key={l.id} className="fila-cliente flex items-center gap-[2.5mm] border-b border-zinc-200 py-[1.3mm]">
              {v ? (
                <a href={v} target="_blank" rel="noreferrer" className={`relative block shrink-0 overflow-hidden rounded-[1mm] bg-zinc-200 ${mini}`} style={color}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/miniatura?id=${idVideo(v)}`} alt="" className="h-full w-full object-cover" />
                  <span className="absolute inset-0 m-auto flex h-[4.5mm] w-[4.5mm] items-center justify-center rounded-full text-[6pt] text-white"
                    style={{ background: "rgba(33,32,31,.75)", ...color }}>▶</span>
                </a>
              ) : <div className={`shrink-0 ${mini}`} />}
              <div className="min-w-0 flex-1 leading-tight">
                <div className={`${chico ? "text-[8.5pt]" : "text-[9.5pt]"} font-semibold`} style={{ color: NEGRO }}>{nombreLinea(l, datos.ejercicios)}</div>
                {ds.length > 0 && <div className={`${chico ? "text-[8pt]" : "text-[9pt]"} text-zinc-700`}>{ds.join(" · ")}</div>}
                {pr.reg.trim() && <div className="text-[7.5pt] text-zinc-500"><b className="font-semibold">Más fácil:</b> {pr.reg}</div>}
                {pr.prog.trim() && <div className="text-[7.5pt] text-zinc-500"><b className="font-semibold">Más difícil:</b> {pr.prog}</div>}
              </div>
            </div>
          );
        })}
      </div>
      {texto && <p className="fila-cliente whitespace-pre-line px-[2.5mm] pt-[1mm] text-[8.5pt] leading-snug text-zinc-700">{texto}</p>}
    </section>
  );
}

// En pantalla, cada día es un folio vertical; al imprimir, el contenido corre por páginas A4 sin partir ejercicios.
export const ESTILOS_CLIENTE = `
.hoja-cliente { width: 210mm; min-height: 297mm; padding: 12mm 12mm; box-sizing: border-box; background: white;
  margin: 0 auto 8mm; box-shadow: 0 1px 4px rgba(0,0,0,.15); }
@media print {
  @page { size: A4 portrait; margin: 12mm 0; }
  html, body { background: white !important; margin: 0 !important; padding: 0 !important; }
  .ficha-impresion, .ficha-impresion > * { margin: 0 !important; padding: 0 !important; }
  .hoja-cliente { margin: 0 !important; box-shadow: none; min-height: 0; padding-top: 0; padding-bottom: 0; break-after: page; }
  .hoja-cliente:last-child { break-after: auto; }
  .fila-cliente, .hoja-cliente header { break-inside: avoid; }
}
`;
