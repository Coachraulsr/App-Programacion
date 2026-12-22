"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useState } from "react";
import Shell from "@/components/Shell";
import { ESTILOS_HOJA, FichaMes, type DatosFicha, type Letra } from "@/components/FichaMes";
import { useMes } from "@/lib/useMes";
import { planoDeSesion } from "@/lib/sala";
import { formatoDe, nombrePeriodo } from "@/lib/formato";
import type { Centro } from "@/lib/tipos";

export default function PaginaFicha() {
  return <Suspense fallback={<p className="p-8 text-sm text-slate-500">Cargando…</p>}><ConParams /></Suspense>;
}

function ConParams() {
  const { id, mes } = useParams<{ id: string; mes: string }>();
  return <Shell>{(centro) => <Ficha centro={centro} planId={id} mes={Number(mes)} />}</Shell>;
}

type Modo = "auto" | "1" | "2";

function Ficha({ centro, planId, mes }: { centro: Centro; planId: string; mes: number }) {
  const { d, error } = useMes(centro.id, planId, mes);
  const [modo, setModo] = useState<Modo>("auto");
  const [letra, setLetra] = useState<Letra>("m");
  const [noCabe1, setNoCabe1] = useState(false); // ¿no cabe todo en una cara? (medido aparte)
  const [noCabe, setNoCabe] = useState(false); // ¿lo que se imprime se corta?
  const [bajando, setBajando] = useState(false);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!d) return <p className="text-sm text-slate-500">Cargando…</p>;

  const datos: DatosFicha = {
    centro: centro.nombre, mes: d.info?.nombre || nombrePeriodo(d.plan, mes),
    columnas: formatoDe(d.plan).columnas, inicios: formatoDe(d.plan).inicios,
    estructura: d.info?.estructura ?? null, tematica: d.info?.tematica ?? null, notas: d.info?.notas ?? null,
    lineas: d.lineas, ejercicios: d.ejercicios,
    sala: d.sala ? { ancho: d.sala.ancho_m, largo: d.sala.largo_m } : null,
    sesiones: d.modelos.map((m) => ({
      modelo: m, bloques: d.bloques.filter((b) => b.modelo_id === m.id),
      elementos: d.sala ? planoDeSesion(d.sala.base, d.colocaciones.find((c) => c.modelo_id === m.id)?.elementos) : null,
    })),
  };
  const efectivo: "1" | "2" = modo === "auto" ? (noCabe1 ? "2" : "1") : modo;
  /** Descarga la ficha como PDF (A4 apaisado, una página por hoja) sin pasar por el diálogo de imprimir. */
  async function descargar() {
    setBajando(true);
    try {
      const [{ toJpeg }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
      const hojas = [...document.querySelectorAll<HTMLElement>(".ficha-visible .hoja-a4")];
      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
      for (const [i, h] of hojas.entries()) {
        const img = await toJpeg(h, { pixelRatio: 3, quality: 0.92, backgroundColor: "#ffffff", style: { margin: "0", boxShadow: "none" } });
        if (i) pdf.addPage("a4", "landscape");
        pdf.addImage(img, "JPEG", 0, 0, 297, 210);
        // La imagen no lleva enlaces: se añaden encima, en el mismo sitio, los de los vídeos.
        const r = h.getBoundingClientRect();
        const kx = 297 / r.width, ky = 210 / r.height;
        h.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((a) => {
          const b = a.getBoundingClientRect();
          pdf.link((b.left - r.left) * kx, (b.top - r.top) * ky, b.width * kx, b.height * ky, { url: a.href });
        });
      }
      const limpio = (t: string) => t.replace(/[\\/:*?"<>|]/g, "").trim();
      pdf.save(`Ficha ${limpio(datos.mes)} - ${limpio(d!.plan.nombre)}.pdf`);
    } catch (e) {
      alert("No se ha podido crear el PDF: " + (e as Error).message + ". Puedes usar Imprimir → Guardar como PDF.");
    } finally { setBajando(false); }
  }
  const opcion = (activo: boolean) => `rounded-md px-3 py-1 text-sm ${activo ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`;

  return (
    <div className="ficha-impresion space-y-4">
      <style>{ESTILOS_HOJA}</style>
      <div className="mx-auto flex max-w-[297mm] flex-wrap items-center gap-x-5 gap-y-2 print:hidden">
        <Link href={`/planes/${planId}/mes/${mes}`} className="text-sm text-slate-500 hover:underline">← Editar mes</Link>
        <div className="flex gap-1 rounded-lg border border-slate-200 bg-white p-0.5">
          <button className={opcion(modo === "auto")} onClick={() => setModo("auto")}>Automático</button>
          <button className={opcion(modo === "1")} onClick={() => setModo("1")}>Todo en 1 cara</button>
          <button className={opcion(modo === "2")} onClick={() => setModo("2")}>Planos detrás</button>
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5 text-sm">
          <span className="px-2 text-slate-500" title="Tamaño máximo. Si no cabe, la ficha baja la letra sola hasta que encaja en la hoja.">Letra máx.</span>
          {(["s", "m", "l"] as Letra[]).map((l) => (
            <button key={l} className={opcion(letra === l)} onClick={() => setLetra(l)}>{{ s: "Pequeña", m: "Normal", l: "Grande" }[l]}</button>
          ))}
        </div>
        <span className="ml-auto flex gap-2">
          <button className="boton-sec" onClick={() => window.print()}>Imprimir</button>
          <button className="boton" disabled={bajando} onClick={descargar}>{bajando ? "Preparando PDF…" : "Descargar PDF"}</button>
        </span>
        <p className="w-full text-xs text-slate-500">
          {efectivo === "1"
            ? "Los 3 entrenos y sus planos caben en una sola cara."
            : <>{modo === "auto" && "No cabe todo en una cara: "}entrenos delante y planos detrás. Al imprimir, elige «A doble cara» (girar por el lado corto).</>}
        </p>
        {noCabe && (
          <p className="w-full rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {efectivo === "1"
              ? <>Ni con la letra más pequeña cabe todo en una cara. <button className="font-semibold underline" onClick={() => setModo("2")}>Poner los planos detrás</button>.</>
              : <>Hay tanto texto que ni con la letra mínima cabe en una cara: acorta algún texto largo de las sesiones.</>}
          </p>
        )}
      </div>
      <div className="ficha-visible overflow-x-auto print:overflow-visible">
        <FichaMes datos={datos} modo={efectivo} letra={letra} onNoCabe={setNoCabe} />
      </div>
      {/* Copia invisible en modo 1 cara solo para medir si cabe (modo automático). */}
      <div className="medidor pointer-events-none invisible fixed left-[-10000px] top-0" aria-hidden>
        <FichaMes datos={datos} modo="1" letra={letra} onNoCabe={setNoCabe1} />
      </div>
    </div>
  );
}
