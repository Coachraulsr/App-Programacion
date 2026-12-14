"use client";
import { useRef, useState } from "react";

export type Elemento = {
  id: string; tipo: string; x: number; y: number; w: number; h: number; rot: number;
  etiqueta: string; bloque?: string | null; color?: string;
};

/** Material típico con su tamaño por defecto (metros). */
export const CATALOGO: { tipo: string; w: number; h: number; color: string }[] = [
  { tipo: "Zona", w: 3, h: 2, color: "#e2e8f0" },
  { tipo: "Rack", w: 1.2, h: 1.2, color: "#475569" },
  { tipo: "Airbike", w: 0.6, h: 1.3, color: "#0f766e" },
  { tipo: "Trineo", w: 0.8, h: 1.2, color: "#b45309" },
  { tipo: "Polea", w: 1.2, h: 0.6, color: "#6d28d9" },
  { tipo: "Banco", w: 0.4, h: 1.2, color: "#64748b" },
  { tipo: "Cajón", w: 0.6, h: 0.75, color: "#a16207" },
  { tipo: "Kettlebells", w: 1, h: 0.4, color: "#334155" },
  { tipo: "Mancuernas", w: 1.4, h: 0.4, color: "#334155" },
  { tipo: "Medball", w: 0.5, h: 0.5, color: "#be123c" },
  { tipo: "Landmine", w: 0.4, h: 1.5, color: "#1e293b" },
  { tipo: "Texto", w: 1.5, h: 0.4, color: "transparent" },
];
const COLORES_BLOQUE = ["#2563eb", "#16a34a", "#dc2626", "#9333ea", "#ea580c", "#0891b2"];

/** Tamaño de letra para que la etiqueta quepa en el elemento (girada si es alargado). */
function tamañoTexto(e: Elemento) {
  const largo = e.h > e.w * 1.6 ? e.h : e.w, corto = e.h > e.w * 1.6 ? e.w : e.h;
  return Math.max(0.12, Math.min(0.32, corto * 0.5, (largo * 0.9) / Math.max(1, e.etiqueta.length * 0.55)));
}

const colorTipo = (t: string) => CATALOGO.find((c) => c.tipo === t)?.color ?? "#64748b";

export default function PlanoSala({ ancho, largo, elementos, onChange, bloques = [], editable = true, alto = 420 }: {
  ancho: number; largo: number; elementos: Elemento[]; onChange?: (els: Elemento[]) => void;
  bloques?: string[]; editable?: boolean; alto?: number;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [arrastre, setArrastre] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const [local, setLocal] = useState<Elemento[] | null>(null);
  const els = local ?? elementos;
  const elegido = els.find((e) => e.id === sel);
  const colorBloque = (b?: string | null) => (b ? COLORES_BLOQUE[Math.max(0, bloques.indexOf(b)) % COLORES_BLOQUE.length] : null);

  const punto = (ev: React.PointerEvent) => {
    const p = svg.current!.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY;
    return p.matrixTransform(svg.current!.getScreenCTM()!.inverse());
  };
  const cambiar = (id: string, c: Partial<Elemento>, guardar = true) => {
    const nuevos = els.map((e) => (e.id === id ? { ...e, ...c } : e));
    if (guardar) { setLocal(null); onChange?.(nuevos); } else setLocal(nuevos);
  };
  const añadir = (tipo: string) => {
    const c = CATALOGO.find((x) => x.tipo === tipo)!;
    const nuevo: Elemento = { id: crypto.randomUUID(), tipo, x: ancho / 2 - c.w / 2, y: largo / 2 - c.h / 2, w: c.w, h: c.h, rot: 0,
      etiqueta: tipo === "Texto" ? "Texto" : tipo === "Zona" ? "" : tipo };
    onChange?.([...els, nuevo]); setSel(nuevo.id);
  };
  const r2 = (n: number) => Math.round(n * 10) / 10;

  return (
    <div className="space-y-2">
      {editable && (
        <div className="flex flex-wrap gap-1">
          {CATALOGO.map((c) => <button key={c.tipo} className="boton-sec !px-2 !py-0.5 text-xs" onClick={() => añadir(c.tipo)}>+ {c.tipo}</button>)}
        </div>
      )}
      <svg ref={svg} viewBox={`-0.2 -0.2 ${ancho + 0.4} ${largo + 0.4}`} style={{ maxHeight: alto }} className="w-full touch-none select-none rounded border border-slate-300 bg-white"
        onPointerMove={(ev) => { if (!arrastre) return; const p = punto(ev); cambiar(arrastre.id, { x: r2(p.x - arrastre.dx), y: r2(p.y - arrastre.dy) }, false); }}
        onPointerUp={() => { if (arrastre && local) { onChange?.(local); setLocal(null); } setArrastre(null); }}
        onPointerDown={(ev) => { if (ev.target === svg.current) setSel(null); }}>
        <rect x={0} y={0} width={ancho} height={largo} fill="#f8fafc" stroke="#0f172a" strokeWidth={0.06} />
        {Array.from({ length: Math.floor(ancho) }, (_, i) => <line key={`v${i}`} x1={i + 1} y1={0} x2={i + 1} y2={largo} stroke="#e2e8f0" strokeWidth={0.01} />)}
        {Array.from({ length: Math.floor(largo) }, (_, i) => <line key={`h${i}`} x1={0} y1={i + 1} x2={ancho} y2={i + 1} stroke="#e2e8f0" strokeWidth={0.01} />)}
        {[...els].sort((a, b) => (a.tipo === "Zona" ? -1 : 0) - (b.tipo === "Zona" ? -1 : 0)).map((e) => {
          const cb = colorBloque(e.bloque);
          const zona = e.tipo === "Zona", texto = e.tipo === "Texto";
          return (
            <g key={e.id} style={{ cursor: editable ? "move" : "default" }}
              onPointerDown={(ev) => { if (!editable) return; ev.stopPropagation(); setSel(e.id); const p = punto(ev); setArrastre({ id: e.id, dx: p.x - e.x, dy: p.y - e.y }); }}>
              {!texto && <rect x={e.x} y={e.y} width={e.w} height={e.h} rx={0.05}
                transform={`rotate(${e.rot} ${e.x + e.w / 2} ${e.y + e.h / 2})`}
                fill={zona ? (cb ?? e.color ?? "#94a3b8") : e.color ?? colorTipo(e.tipo)} fillOpacity={zona ? (e.color && !cb ? 0.35 : 0.15) : 0.9}
                stroke={sel === e.id ? "#f59e0b" : cb ?? (zona ? "#94a3b8" : "none")} strokeWidth={sel === e.id ? 0.06 : 0.04}
                strokeDasharray={zona ? "0.15 0.1" : undefined} />}
              {zona ? (
                <text x={e.x + 0.12} y={e.y + 0.12} dominantBaseline="hanging" fontSize={0.3} fill="#334155" fontWeight={600}>{e.etiqueta}</text>
              ) : (
                <text x={e.x + e.w / 2} y={e.y + e.h / 2} textAnchor="middle" dominantBaseline="central"
                  transform={e.h > e.w * 1.6 ? `rotate(-90 ${e.x + e.w / 2} ${e.y + e.h / 2})` : undefined}
                  fontSize={tamañoTexto(e)} fill={texto ? "#0f172a" : "white"} fontWeight={600}>
                  {e.etiqueta}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {editable && elegido && (
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-slate-50 p-2 text-xs">
          <input className="campo w-36 bg-white" value={elegido.etiqueta} placeholder="Etiqueta" onChange={(ev) => cambiar(elegido.id, { etiqueta: ev.target.value })} />
          <label>An <input type="number" step={0.1} min={0.1} className="campo w-14 bg-white" value={elegido.w} onChange={(ev) => cambiar(elegido.id, { w: Number(ev.target.value) })} /></label>
          <label>Lar <input type="number" step={0.1} min={0.1} className="campo w-14 bg-white" value={elegido.h} onChange={(ev) => cambiar(elegido.id, { h: Number(ev.target.value) })} /></label>
          <button className="boton-sec !px-2 !py-0.5" onClick={() => cambiar(elegido.id, { rot: (elegido.rot + 90) % 360 })}>Girar 90º</button>
          {bloques.length > 0 && (
            <select className="campo w-32 bg-white" value={elegido.bloque ?? ""} onChange={(ev) => cambiar(elegido.id, { bloque: ev.target.value || null })}>
              <option value="">Sin bloque</option>
              {bloques.map((b) => <option key={b}>{b}</option>)}
            </select>
          )}
          <button className="boton-sec !px-2 !py-0.5" onClick={() => { const c = { ...elegido, id: crypto.randomUUID(), x: elegido.x + 0.3, y: elegido.y + 0.3 }; onChange?.([...els, c]); setSel(c.id); }}>Duplicar</button>
          <button className="boton-sec !px-2 !py-0.5 text-red-700" onClick={() => { onChange?.(els.filter((x) => x.id !== elegido.id)); setSel(null); }}>Quitar</button>
        </div>
      )}
      {bloques.length > 0 && (
        <div className="flex flex-wrap gap-2 text-[10px]">
          {bloques.map((b) => <span key={b} className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm" style={{ background: colorBloque(b)! }} />{b}</span>)}
        </div>
      )}
    </div>
  );
}
