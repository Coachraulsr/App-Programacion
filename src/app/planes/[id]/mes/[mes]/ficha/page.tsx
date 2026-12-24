"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { ESTILOS_HOJA, FichaMes, type DatosFicha, type Letra } from "@/components/FichaMes";
import { useMes } from "@/lib/useMes";
import { planoDeSesion } from "@/lib/sala";
import { FichaCliente, ESTILOS_CLIENTE } from "@/components/FichaCliente";
import { fichaDe, formatoDe, nombrePeriodo } from "@/lib/formato";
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
  // En el móvil la hoja se encoge al ancho de la pantalla (como se verá en el PDF), en vez de salirse por la derecha.
  const [anchoPantalla, setAnchoPantalla] = useState(() => (typeof window === "undefined" ? 2000 : window.innerWidth));
  useEffect(() => {
    const f = () => setAnchoPantalla(window.innerWidth);
    window.addEventListener("resize", f); return () => window.removeEventListener("resize", f);
  }, []);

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
  const cliente = fichaDe(d.plan) === "cliente";
  const MM = 96 / 25.4; // px por mm
  // Mientras se crea el PDF, la hoja vuelve a su tamaño real.
  const zoom = bajando ? 1 : Math.min(1, (anchoPantalla - 24) / ((cliente ? 210 : 297) * MM));
  const efectivo: "1" | "2" = modo === "auto" ? (noCabe1 ? "2" : "1") : modo;
  /** Descarga la ficha como PDF (A4 apaisado, una página por hoja) sin pasar por el diálogo de imprimir. */
  async function descargar() {
    if (cliente) return descargarCliente();
    setBajando(true);
    try {
      const [{ toJpeg }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
      await new Promise((r) => setTimeout(r, 150)); // que la hoja recupere su tamaño real (en el móvil va encogida)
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
  /** PDF para el cliente: A4 vertical; cada día empieza en página nueva y, si no cabe, sigue en la siguiente sin partir ningún ejercicio. */
  async function descargarCliente() {
    setBajando(true);
    try {
      const [{ toJpeg }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
      await new Promise((r) => setTimeout(r, 150)); // que la hoja recupere su tamaño real (en el móvil va encogida)
      const hojas = [...document.querySelectorAll<HTMLElement>(".ficha-visible .hoja-cliente")];
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
      const MARGEN = 12, ALTO = 297;
      let primera = true;
      for (const h of hojas) {
        const img = await toJpeg(h, { pixelRatio: 2.5, quality: 0.9, backgroundColor: "#ffffff", style: { margin: "0", boxShadow: "none" } });
        const r = h.getBoundingClientRect();
        let k = 210 / r.width; // mm por píxel
        // Alto real del contenido (la hoja en pantalla tiene alto mínimo de un folio): hasta el último ejercicio más el margen de abajo.
        const elems = [...h.querySelectorAll<HTMLElement>(".fila-cliente, header")].filter((e) => !e.closest("[aria-hidden]"));
        const filas = elems.map((e) => e.getBoundingClientRect());
        const fin = Math.max(...filas.map((f) => f.bottom), r.top);
        let total = (fin - r.top) * k + 12;
        // Si se pasa un poco del folio, se encoge un poco para que el día quepa en una sola página.
        const escala = total > ALTO && total <= ALTO * 1.15 ? ALTO / total : 1;
        k *= escala; total *= escala;
        const ancho = 210 * escala, x0 = (210 - ancho) / 2;
        // Dónde se puede cortar: debajo de cada ejercicio.
        // Con dos columnas, solo vale un corte que no parta ninguna fila de ninguna de las dos.
        const rangos = filas.map((f) => [(f.top - r.top) * k, (f.bottom - r.top) * k]);
        // Nunca justo debajo del título de un bloque (quedaría solo al final de la página).
        const cortes = rangos.filter((_, i) => !elems[i].classList.contains("titulo-cliente")).map(([, b]) => b).filter((y) => rangos.every(([a, b]) => b <= y + 0.3 || a >= y - 0.3)).sort((a, b) => a - b);
        let desde = 0;
        while (desde < total - 1) {
          // La primera página de cada día empieza arriba del todo (la hoja ya lleva su margen); las siguientes, con margen.
          const arriba = desde === 0 ? 0 : MARGEN;
          const cabe = ALTO - arriba - MARGEN;
          let hasta = total;
          if (total - desde > ALTO - arriba + 0.5) {
            const ok = cortes.filter((c) => c > desde + 5 && c <= desde + cabe);
            hasta = ok.length ? ok[ok.length - 1] : desde + cabe;
          }
          if (!primera) pdf.addPage("a4", "portrait");
          primera = false;
          pdf.addImage(img, "JPEG", x0, arriba - desde, ancho, r.height * k);
          pdf.setFillColor(255, 255, 255);
          if (arriba) pdf.rect(0, 0, 210, arriba, "F");
          if (hasta < total) pdf.rect(0, arriba + hasta - desde, 210, ALTO, "F");
          h.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((a) => {
            if (a.closest("[aria-hidden]")) return; // la copia invisible que solo sirve para medir
            const b = a.getBoundingClientRect();
            const y = (b.top - r.top) * k;
            if (y >= desde && y < hasta) pdf.link(x0 + (b.left - r.left) * k, arriba + y - desde, b.width * k, b.height * k, { url: a.href });
          });
          desde = hasta;
        }
      }
      const limpio = (t: string) => t.replace(/[\\/:*?"<>|]/g, "").trim();
      pdf.save(`${limpio(d!.plan.nombre)} - ${limpio(datos.mes)}.pdf`);
    } catch (e) {
      alert("No se ha podido crear el PDF: " + (e as Error).message + ". Puedes usar Imprimir → Guardar como PDF.");
    } finally { setBajando(false); }
  }
  const opcion = (activo: boolean) => `rounded-md px-3 py-1 text-sm ${activo ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`;

  return (
    <div className="ficha-impresion space-y-4">
      <style>{cliente ? ESTILOS_CLIENTE : ESTILOS_HOJA}</style>
      <div className="mx-auto flex max-w-[297mm] flex-wrap items-center gap-x-5 gap-y-2 print:hidden">
        <Link href={`/planes/${planId}/mes/${mes}`} className="text-sm text-slate-500 hover:underline">← Editar mes</Link>
        {cliente ? (
          <span className="text-sm text-slate-500">Ficha para el cliente: un día por hoja, con los vídeos. Cámbialo en Formato del plan → Ficha para.</span>
        ) : <>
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
        </>}
        <span className="ml-auto flex gap-2">
          <button className="boton-sec" onClick={() => window.print()}>Imprimir</button>
          <button className="boton" disabled={bajando} onClick={descargar}>{bajando ? "Preparando PDF…" : "Descargar PDF"}</button>
        </span>
        {!cliente && <p className="w-full text-xs text-slate-500">
          {efectivo === "1"
            ? "Los 3 entrenos y sus planos caben en una sola cara."
            : <>{modo === "auto" && "No cabe todo en una cara: "}entrenos delante y planos detrás. Al imprimir, elige «A doble cara» (girar por el lado corto).</>}
        </p>}
        {!cliente && noCabe && (
          <p className="w-full rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {efectivo === "1"
              ? <>Ni con la letra más pequeña cabe todo en una cara. <button className="font-semibold underline" onClick={() => setModo("2")}>Poner los planos detrás</button>.</>
              : <>Hay tanto texto que ni con la letra mínima cabe en una cara: acorta algún texto largo de las sesiones.</>}
          </p>
        )}
      </div>
      <div className="ficha-visible overflow-x-auto [zoom:var(--zoom)] print:overflow-visible print:[zoom:1]" style={{ "--zoom": zoom } as React.CSSProperties}>
        {cliente ? <FichaCliente datos={datos} programa={d.plan.nombre} />
          : <FichaMes datos={datos} modo={efectivo} letra={letra} onNoCabe={setNoCabe} />}
      </div>
      {!cliente && <>{/* Copia invisible en modo 1 cara solo para medir si cabe (modo automático). */}
      <div className="medidor pointer-events-none invisible fixed left-[-10000px] top-0" aria-hidden>
        <FichaMes datos={datos} modo="1" letra={letra} onNoCabe={setNoCabe1} />
      </div></>}
    </div>
  );
}
