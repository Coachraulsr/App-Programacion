"use client";
import { nombreLinea } from "@/lib/useMes";
import { leerProgReg } from "@/lib/progreg";
import { resumenAcond, tipoDeLinea } from "@/lib/acond";
import { claseBloque } from "@/lib/formato";
import { idVideo } from "@/lib/videos";
import type { Bloque, Linea } from "@/lib/tipos";
import type { DatosFicha } from "@/components/FichaMes";

// Ficha para mandar a un CLIENTE: A4 vertical, sin plano de sala, un día por hoja y cada ejercicio
// con la miniatura de su vídeo y un botón «Ver vídeo» (enlaces que funcionan en el PDF descargado).

const VERDE = "#a1bfbc", NEGRO = "#21201f", TINTE = "#eaf1f0";
const color = { printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" } as const;

export function FichaCliente({ datos, programa }: { datos: DatosFicha; programa: string }) {
  return (
    <>
      {datos.sesiones.map((s) => (
        <div key={s.modelo.id} className="hoja-cliente">
          <header className="mb-[7mm] flex items-center gap-[5mm] border-b pb-[4mm]" style={{ borderColor: NEGRO }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-hma.png" alt="" className="h-[19mm] w-[19mm] object-contain" />
            <div className="min-w-0 flex-1">
              <div className="text-[9pt] uppercase tracking-[0.18em] text-zinc-500">{datos.centro}</div>
              <div className="text-[19pt] font-bold leading-tight" style={{ color: NEGRO }}>{programa}</div>
              <div className="text-[11pt] text-zinc-600">
                {[s.modelo.nombre, s.modelo.dias, datos.mes].filter(Boolean).join(" · ")}
              </div>
            </div>
          </header>
          {(datos.tematica || datos.notas) && (
            <p className="mb-[5mm] whitespace-pre-line text-[10pt] leading-snug text-zinc-700">
              {[datos.tematica, datos.notas].filter(Boolean).join("\n")}
            </p>
          )}
          {[...s.bloques].sort((a, b) => a.orden - b.orden).map((b) => <BloqueCliente key={b.id} b={b} datos={datos} />)}
          <footer className="mt-[6mm] border-t pt-[2mm] text-[8.5pt] text-zinc-500" style={{ borderColor: VERDE }}>
            Pulsa en la imagen o en «Ver vídeo» para ver cómo se hace cada ejercicio.
          </footer>
        </div>
      ))}
    </>
  );
}

function BloqueCliente({ b, datos }: { b: Bloque; datos: DatosFicha }) {
  const lineas = datos.lineas.filter((l) => l.bloque_id === b.id).sort((a, x) => a.orden - x.orden)
    .filter((l) => nombreLinea(l, datos.ejercicios));
  const texto = b.texto_libre?.trim();
  if (!lineas.length && !texto) return null;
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

  return (
    <section className="mb-[5mm]">
      <div className="mb-[2.5mm] flex items-baseline gap-2 px-[3mm] py-[1.5mm] text-[11pt] font-bold uppercase"
        style={{ background: TINTE, borderLeft: `1.5mm solid ${VERDE}`, color: NEGRO, ...color }}>
        {b.nombre}
        {b.formato && <span className="font-normal normal-case text-zinc-600">{b.formato}</span>}
      </div>
      {lineas.map((l) => {
        const ej = datos.ejercicios.find((e) => e.id === l.ejercicio_id);
        const v = ej?.video_url || null;
        const pr = sinColumnas ? { prog: "", reg: "" } : leerProgReg(l.prog_reg);
        const ds = dosis(l).filter(Boolean);
        return (
          <div key={l.id} className="fila-cliente flex items-center gap-[4mm] border-b border-zinc-200 py-[2mm] last:border-b-0">
            {v ? (
              <a href={v} target="_blank" rel="noreferrer" className="relative block h-[15mm] w-[26.5mm] shrink-0 overflow-hidden rounded-[1.5mm] bg-zinc-200" style={color}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/miniatura?id=${idVideo(v)}`} alt="" className="h-full w-full object-cover" />
                <span className="absolute inset-0 m-auto flex h-[7mm] w-[7mm] items-center justify-center rounded-full text-[9pt] text-white"
                  style={{ background: "rgba(33,32,31,.75)", ...color }}>▶</span>
              </a>
            ) : <div className="w-[26.5mm] shrink-0" />}
            <div className="min-w-0 flex-1">
              <div className="text-[11.5pt] font-semibold leading-snug" style={{ color: NEGRO }}>{nombreLinea(l, datos.ejercicios)}</div>
              {ds.length > 0 && <div className="text-[10.5pt] leading-snug text-zinc-700">{ds.join(" · ")}</div>}
              {pr.reg.trim() && <div className="text-[9.5pt] leading-snug text-zinc-500"><b className="font-semibold">Más fácil:</b> {pr.reg}</div>}
              {pr.prog.trim() && <div className="text-[9.5pt] leading-snug text-zinc-500"><b className="font-semibold">Más difícil:</b> {pr.prog}</div>}
            </div>
            {v && (
              <a href={v} target="_blank" rel="noreferrer" className="shrink-0 rounded-full px-[3.5mm] py-[1.5mm] text-[9.5pt] font-semibold text-white no-underline"
                style={{ background: NEGRO, ...color }}>▶ Ver vídeo</a>
            )}
          </div>
        );
      })}
      {texto && <p className="whitespace-pre-line px-[3mm] pt-[1.5mm] text-[10pt] leading-snug text-zinc-700">{texto}</p>}
    </section>
  );
}

// En pantalla, cada día es un folio vertical; al imprimir, el contenido corre por páginas A4 sin partir ejercicios.
export const ESTILOS_CLIENTE = `
.hoja-cliente { width: 210mm; min-height: 297mm; padding: 14mm 15mm; box-sizing: border-box; background: white;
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
