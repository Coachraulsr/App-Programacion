"use client";
import { useEffect, useId, useRef, useState } from "react";

export type Elemento = {
  id: string; tipo: string; x: number; y: number; w: number; h: number; rot: number;
  etiqueta: string; bloque?: string | null; color?: string;
};

/**
 * Material típico con su tamaño por defecto (metros).
 * fijo: se dibuja relleno oscuro (racks, poleas…); el resto, en blanco con borde fino.
 */
export const CATALOGO: { tipo: string; w: number; h: number; fijo?: boolean }[] = [
  { tipo: "Recuadro", w: 1.2, h: 0.8 },
  { tipo: "Zona", w: 4, h: 3 },
  { tipo: "No usable", w: 3, h: 3 },
  { tipo: "Escaleras", w: 1.2, h: 2 },
  { tipo: "Rack", w: 1.4, h: 1.4, fijo: true },
  { tipo: "Polea", w: 0.55, h: 0.6, fijo: true },
  { tipo: "Banco", w: 1.2, h: 0.45 },
  { tipo: "Airbike", w: 0.6, h: 1.3 },
  { tipo: "Trineo", w: 0.8, h: 1.2 },
  { tipo: "Cajón", w: 0.75, h: 0.6 },
  { tipo: "Kettlebells", w: 1.5, h: 0.5 },
  { tipo: "Mancuernas", w: 2, h: 0.5 },
  { tipo: "Medball", w: 1, h: 0.5 },
  { tipo: "Landmine", w: 1.5, h: 0.4 },
  { tipo: "Estantería", w: 1, h: 0.5 },
  { tipo: "Puerta", w: 1, h: 0.16 },
  { tipo: "Ventana", w: 1.5, h: 0.16 },
  { tipo: "Texto", w: 1.5, h: 0.4 },
];

/** Tonos de suelo para las zonas: suaves, para que el material sea lo que destaque. */
export const SUELOS: { nombre: string; color: string }[] = [
  { nombre: "Neutro", color: "#f4f4f5" },
  { nombre: "Césped", color: "#e4ece1" },
  { nombre: "Pista", color: "#f4e1de" },
  { nombre: "Goma", color: "#e9e9ec" },
  { nombre: "Contorno", color: "none" },
];
/** Material que guarda cada centro para reutilizarlo (se guarda con la sala). */
export type MaterialPropio = { nombre: string; tipo: string; w: number; h: number; color?: string };

/** Colores para el material: suaves, salvo el negro y el gris oscuro (texto en blanco). */
export const COLORES_MATERIAL = ["#ffffff", "#f4f4f5", "#d4d4d8", "#52525b", "#27272a", "#dcfce7", "#dbeafe", "#fee2e2", "#fef3c7", "#ede9fe"];
const OSCUROS = ["#52525b", "#27272a"];

export const COLORES_BLOQUE = ["#2563eb", "#16a34a", "#dc2626", "#9333ea", "#ea580c", "#0891b2"];

const TINTA = "#27272a", LINEA = "#a1a1aa", MURO = "#18181b";
const FUENTE = "ui-sans-serif, system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";

/** Tamaño de letra para que la etiqueta quepa en el elemento (girada si es alargado). */
/** Caja tal como se ve después de girarla (giros de 90º): el texto se coloca sobre esta caja. */
function visible(e: Elemento): Elemento {
  if (Math.round(e.rot / 90) % 2 === 0) return e;
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  return { ...e, x: cx - e.h / 2, y: cy - e.w / 2, w: e.h, h: e.w };
}

/** Busca la línea de referencia más cercana (a menos de 15 cm) a alguno de los puntos del elemento. */
function imantar(puntos: number[], refs: number[], tol = 0.15) {
  let mejor: { delta: number; linea: number } | null = null;
  for (const p of puntos) for (const r of refs) {
    const d = r - p;
    if (Math.abs(d) <= tol && (!mejor || Math.abs(d) < Math.abs(mejor.delta))) mejor = { delta: d, linea: r };
  }
  return mejor;
}

function tamañoTexto(e: Elemento) {
  const vertical = e.h > e.w * 1.4;
  const largo = vertical ? e.h : e.w, corto = vertical ? e.w : e.h;
  return Math.max(0.13, Math.min(0.26, corto * 0.42, (largo * 0.88) / Math.max(1, e.etiqueta.length * 0.58)));
}
const esFijo = (t: string) => !!CATALOGO.find((c) => c.tipo === t)?.fijo;
const esMuro = (t: string) => t === "Puerta" || t === "Ventana";

export default function PlanoSala({ ancho, largo, elementos, onChange, bloques = [], editable = true, alto = 420, propios = [], onPropios, leyenda = true, ejercicios = [], bloqueados = [], herramientas }: {
  ancho: number; largo: number; elementos: Elemento[]; onChange?: (els: Elemento[]) => void;
  bloques?: string[]; editable?: boolean; alto?: number; leyenda?: boolean;
  /** Ejercicios de la sesión, para colocarlos en el plano como texto (con el color de su bloque). */
  ejercicios?: { nombre: string; bloque: string }[];
  /** Ids que no se pueden mover ni seleccionar (la estructura de la sala en el plano de una sesión). */
  bloqueados?: string[];
  /** Botones de «+ añadir» que se muestran (por defecto, todo el catálogo). */
  herramientas?: string[];
  propios?: MaterialPropio[]; onPropios?: (lista: MaterialPropio[]) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const rayado = `rayado-${useId().replace(/:/g, "")}`;
  const [sel, setSel] = useState<string | null>(null);
  // Arrastre: mover el elemento o, desde la esquina, cambiarle el tamaño.
  const [arrastre, setArrastre] = useState<{ id: string; dx: number; dy: number; modo?: "tamaño" } | null>(null);
  const [local, setLocal] = useState<Elemento[] | null>(null);
  const [guias, setGuias] = useState<{ x: number[]; y: number[] }>({ x: [], y: [] });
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
  const r2 = (n: number) => Math.round(n * 10) / 10;

  // Tecla Supr / Borrar: quita el elemento seleccionado (si no se está escribiendo en un campo).
  useEffect(() => {
    if (!editable || !sel) return;
    const tecla = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT") return;
      if (ev.key === "Delete" || ev.key === "Backspace") {
        ev.preventDefault(); onChange?.(elementos.filter((x) => x.id !== sel)); setSel(null);
      } else if (ev.key === "Escape") setSel(null);
      else if (ev.key.startsWith("Arrow")) {
        // Flechas: mover 5 cm (con Mayúsculas, 50 cm) para ajustar fino.
        ev.preventDefault();
        const paso = ev.shiftKey ? 0.5 : 0.05;
        const dx = ev.key === "ArrowLeft" ? -paso : ev.key === "ArrowRight" ? paso : 0;
        const dy = ev.key === "ArrowUp" ? -paso : ev.key === "ArrowDown" ? paso : 0;
        onChange?.(elementos.map((x) => (x.id === sel ? { ...x, x: Math.round((x.x + dx) * 100) / 100, y: Math.round((x.y + dy) * 100) / 100 } : x)));
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [editable, sel, elementos, onChange]);
  const añadir = (tipo: string, propio?: MaterialPropio) => {
    const c = propio ?? CATALOGO.find((x) => x.tipo === tipo)!;
    const nuevo: Elemento = { id: crypto.randomUUID(), tipo, x: r2(ancho / 2 - c.w / 2), y: r2(largo / 2 - c.h / 2), w: c.w, h: c.h, rot: 0,
      etiqueta: propio ? propio.nombre : tipo === "Zona" ? "Zona" : tipo === "No usable" ? "No usable" : esMuro(tipo) || tipo === "Recuadro" ? "" : tipo,
      color: propio?.color ?? (tipo === "Zona" ? SUELOS[0].color : undefined) };
    onChange?.([...els, nuevo]); setSel(nuevo.id);
  };
  const ponerEjercicio = (ej: { nombre: string; bloque: string }) => {
    const ya = els.filter((e) => e.tipo === "Texto" && e.bloque).length;
    const nuevo: Elemento = { id: crypto.randomUUID(), tipo: "Texto", x: r2(ancho / 2 - 1), y: r2(Math.min(largo - 0.5, 0.6 + (ya % 12) * 0.5)),
      w: 2, h: 0.4, rot: 0, etiqueta: ej.nombre, bloque: ej.bloque };
    onChange?.([...els, nuevo]); setSel(nuevo.id);
  };
  const guardarPropio = (e: Elemento) => {
    const nombre = (prompt("Nombre para guardarlo en «Mi material»", e.etiqueta || e.tipo) ?? "").trim();
    if (!nombre) return;
    const item: MaterialPropio = { nombre, tipo: e.tipo, w: e.w, h: e.h, ...(e.color ? { color: e.color } : {}) };
    onPropios?.([...propios.filter((p) => p.nombre !== nombre), item]);
  };
  // Orden de pintado: suelos, zonas no usables, material y, encima de los muros, puertas y ventanas.
  const capa = (t: string) => (t === "Zona" ? 0 : t === "No usable" || t === "Escaleras" ? 1 : esMuro(t) ? 3 : t === "Texto" ? 2.5 : 2);
  const ordenados = [...els].sort((a, b) => capa(a.tipo) - capa(b.tipo));
  const margen = 0.4, pie = 0.9;
  const derecha = 0.9;
  const metros = (n: number) => `${n.toLocaleString("es-ES", { maximumFractionDigits: 2 })} m`;

  return (
    <div className="space-y-2">
      {editable && (
        <div className="flex flex-wrap gap-1">
          {CATALOGO.filter((c) => !herramientas || herramientas.includes(c.tipo)).map((c) => <button key={c.tipo} className="boton-sec !px-2 !py-0.5 text-xs" onClick={() => añadir(c.tipo)}>+ {c.tipo}</button>)}
          {ejercicios.length > 0 && (
            <div className="flex w-full flex-wrap items-center gap-1 pt-1 text-xs">
              <span className="mr-1 font-medium text-slate-600">Ejercicios de la sesión:</span>
              {ejercicios.map((ej, i) => {
                const puesto = els.some((e) => e.tipo === "Texto" && e.etiqueta === ej.nombre);
                return (
                  <button key={`${ej.nombre}-${i}`} title={puesto ? "Ya está en el plano (puedes ponerlo otra vez)" : `Poner «${ej.nombre}» en el plano`}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${puesto ? "border-slate-200 bg-slate-50 text-slate-400" : "border-slate-300 bg-white"}`}
                    onClick={() => ponerEjercicio(ej)}>
                    <span className="inline-block h-2 w-2 rounded-sm" style={{ background: colorBloque(ej.bloque) ?? LINEA }} />
                    {puesto ? "✓" : "+"} {ej.nombre}
                  </button>
                );
              })}
            </div>
          )}
          {onPropios && (
            <div className="flex w-full flex-wrap items-center gap-1 pt-1 text-xs">
              <span className="mr-1 font-medium text-slate-600">Mi material:</span>
              {propios.map((p) => (
                <span key={p.nombre} className="inline-flex items-center rounded-md border border-slate-300 bg-white">
                  <button className="px-2 py-0.5" onClick={() => añadir(p.tipo, p)}>+ {p.nombre}</button>
                  <button className="px-1 text-slate-400 hover:text-red-600" title="Quitar de mi material"
                    onClick={() => confirm(`¿Quitar «${p.nombre}» de tu material? Lo que ya esté en el plano no se borra.`) && onPropios(propios.filter((x) => x.nombre !== p.nombre))}>×</button>
                </span>
              ))}
              {!propios.length && <span className="text-slate-400">selecciona un elemento y pulsa «Guardar en mi material» para tenerlo aquí.</span>}
            </div>
          )}
        </div>
      )}
      <svg ref={svg} viewBox={`${-margen} ${-margen} ${ancho + margen + derecha} ${largo + margen + pie}`} style={{ maxHeight: alto, fontFamily: FUENTE }}
        className="w-full touch-none select-none bg-white"
        onPointerMove={(ev) => {
          if (!arrastre) return;
          const p = punto(ev);
          const e = els.find((x) => x.id === arrastre.id); if (!e) return;
          const otros = els.filter((x) => x.id !== e.id && !esMuro(x.tipo)).map(visible);
          // Líneas de referencia: bordes y centros de los demás elementos y las paredes.
          const refX = [0, ancho / 2, ancho, ...otros.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])];
          const refY = [0, largo / 2, largo, ...otros.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])];
          if (arrastre.modo !== "tamaño") {
            const nx = r2(p.x - arrastre.dx), ny = r2(p.y - arrastre.dy);
            const v = visible({ ...e, x: nx, y: ny });
            // Primero centro con centro (más imán), y si no, bordes.
            const piezas = otros.filter((o) => o.tipo !== "Zona" && o.tipo !== "No usable");
            const cX = [ancho / 2, ...piezas.map((o) => o.x + o.w / 2)], cY = [largo / 2, ...piezas.map((o) => o.y + o.h / 2)];
            const ix = imantar([v.x + v.w / 2], cX, 0.3) ?? imantar([v.x, v.x + v.w], refX);
            const iy = imantar([v.y + v.h / 2], cY, 0.3) ?? imantar([v.y, v.y + v.h], refY);
            setGuias({ x: ix ? [ix.linea] : [], y: iy ? [iy.linea] : [] });
            return cambiar(e.id, { x: nx + (ix?.delta ?? 0), y: ny + (iy?.delta ?? 0) }, false);
          }
          const v = visible(e);
          const ix = imantar([p.x], refX), iy = imantar([p.y], refY);
          setGuias({ x: ix ? [ix.linea] : [], y: iy ? [iy.linea] : [] });
          const vw = Math.max(0.2, ix ? ix.linea - v.x : r2(p.x - v.x)), vh = Math.max(0.1, iy ? iy.linea - v.y : r2(p.y - v.y));
          const girado = v !== e;
          const w = girado ? vh : vw, h = girado ? vw : vh;
          const cx = v.x + vw / 2, cy = v.y + vh / 2;   // la esquina superior izquierda visible se queda fija
          cambiar(e.id, { w, h, x: r2(cx - w / 2), y: r2(cy - h / 2) }, false);
        }}
        onPointerUp={() => { if (arrastre && local) { onChange?.(local); setLocal(null); } setArrastre(null); setGuias({ x: [], y: [] }); }}
        onPointerDown={(ev) => { if (ev.target === svg.current || (ev.target as Element).getAttribute?.("data-fondo")) setSel(null); }}>
        <defs>
          <pattern id={rayado} width={0.25} height={0.25} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={0.25} stroke={LINEA} strokeWidth={0.025} />
          </pattern>
        </defs>

        <rect data-fondo="1" x={0} y={0} width={ancho} height={largo} fill="#ffffff" />
        {editable && Array.from({ length: Math.floor(ancho) - 1 }, (_, i) =>
          Array.from({ length: Math.floor(largo) - 1 }, (_, j) => <circle key={`${i}-${j}`} cx={i + 1} cy={j + 1} r={0.025} fill="#d4d4d8" pointerEvents="none" />))}

        {ordenados.map((e) => {
          const cb = colorBloque(e.bloque);
          const zona = e.tipo === "Zona", noUsable = e.tipo === "No usable", texto = e.tipo === "Texto";
          const fijo = esFijo(e.tipo), muro = esMuro(e.tipo);
          const giro = `rotate(${e.rot} ${e.x + e.w / 2} ${e.y + e.h / 2})`;
          const marcado = sel === e.id;
          let cuerpo: React.ReactNode = null;
          if (zona) {
            const contorno = !e.color || e.color === "none";
            cuerpo = <rect x={e.x} y={e.y} width={e.w} height={e.h} transform={giro}
              fill={contorno ? "transparent" : e.color} stroke={cb ?? (contorno ? LINEA : "none")}
              strokeWidth={0.03} strokeDasharray={contorno || cb ? "0.18 0.12" : undefined} />;
          } else if (noUsable) {
            cuerpo = <g transform={giro}>
              <rect x={e.x} y={e.y} width={e.w} height={e.h} fill="#fafafa" />
              <rect x={e.x} y={e.y} width={e.w} height={e.h} fill={`url(#${rayado})`} stroke={MURO} strokeWidth={0.08} />
            </g>;
          } else if (e.tipo === "Escaleras") {
            const pasos = Math.max(2, Math.round(e.h / 0.28));
            cuerpo = <g transform={giro}>
              <rect x={e.x} y={e.y} width={e.w} height={e.h} fill="#fafafa" stroke={MURO} strokeWidth={0.04} />
              {Array.from({ length: pasos - 1 }, (_, i) => {
                const y = e.y + ((i + 1) * e.h) / pasos;
                return <line key={i} x1={e.x} y1={y} x2={e.x + e.w} y2={y} stroke={MURO} strokeWidth={0.02} />;
              })}
            </g>;
          } else if (e.tipo === "Ventana") {
            cuerpo = <g transform={giro}>
              <rect x={e.x} y={e.y} width={e.w} height={e.h} fill="#ffffff" stroke={MURO} strokeWidth={0.02} />
              <line x1={e.x} y1={e.y + e.h / 2} x2={e.x + e.w} y2={e.y + e.h / 2} stroke={MURO} strokeWidth={0.02} />
            </g>;
          } else if (e.tipo === "Puerta") {
            cuerpo = <g transform={giro}>
              <rect x={e.x} y={e.y} width={e.w} height={e.h} fill="#ffffff" />
              <line x1={e.x} y1={e.y} x2={e.x} y2={e.y + e.h} stroke={MURO} strokeWidth={0.03} />
              <line x1={e.x + e.w} y1={e.y} x2={e.x + e.w} y2={e.y + e.h} stroke={MURO} strokeWidth={0.03} />
            </g>;
          } else if (texto) {
            // Caja invisible para poder pinchar y arrastrar el texto (no solo las letras); en edición se ve un contorno suave.
            cuerpo = <rect x={e.x} y={e.y} width={e.w} height={e.h} transform={giro} fill="transparent"
              stroke={editable ? "#d4d4d8" : "none"} strokeWidth={0.02} strokeDasharray="0.1 0.08" />;
          } else {
            cuerpo = <rect x={e.x} y={e.y} width={e.w} height={e.h} rx={0.06} transform={giro}
              fill={cb ? cb : e.color ?? (fijo ? TINTA : "#ffffff")} fillOpacity={cb ? 0.14 : 1}
              stroke={cb ?? TINTA} strokeWidth={cb ? 0.045 : 0.025} />;
          }

          const v = visible(e);
          const vertical = v.h > v.w * 1.4;
          let rotulo: React.ReactNode = null;
          if (zona || noUsable) {
            if (e.etiqueta) rotulo = <text x={v.x + 0.2} y={v.y + 0.2} dominantBaseline="hanging" fontSize={0.24}
              letterSpacing={0.04} fill={noUsable ? TINTA : "#52525b"} fontWeight={600}>{e.etiqueta.toUpperCase()}</text>;
          } else if (muro) {
            if (e.etiqueta) {
              const enVertical = v.h > v.w;
              const cx = v.x + v.w / 2, cy = v.y + v.h / 2;
              // Fuera de la sala: a la izquierda/derecha si el muro es vertical, arriba/abajo si es horizontal.
              const fuera = enVertical ? (cx < ancho / 2 ? -0.32 : 0.32) : (cy < largo / 2 ? -0.32 : 0.32);
              rotulo = <text x={enVertical ? cx + fuera : cx} y={enVertical ? cy : cy + fuera} textAnchor="middle" dominantBaseline="central" fontSize={0.2}
                fill="#71717a" transform={enVertical ? `rotate(-90 ${cx + fuera} ${cy})` : undefined}>{e.etiqueta}</text>;
            }
          } else {
            rotulo = <text x={v.x + v.w / 2} y={v.y + v.h / 2} textAnchor="middle" dominantBaseline="central"
              transform={vertical ? `rotate(-90 ${v.x + v.w / 2} ${v.y + v.h / 2})` : undefined}
              fontSize={texto ? 0.3 : tamañoTexto(v)} fill={texto && cb ? cb : !cb && (e.color ? OSCUROS.includes(e.color) : fijo) ? "#ffffff" : TINTA} fontWeight={texto ? 600 : 500}
              {...(e.tipo === "Escaleras" ? { stroke: "#fafafa", strokeWidth: 0.08, paintOrder: "stroke" } : {})}>
              {e.etiqueta}
            </text>;
          }

          return (
            <g key={e.id} style={{ cursor: editable && !bloqueados.includes(e.id) ? "move" : "default" }}
              onPointerDown={(ev) => { if (!editable) return; if (bloqueados.includes(e.id)) { setSel(null); return; } ev.stopPropagation(); setSel(e.id); const p = punto(ev); setArrastre({ id: e.id, dx: p.x - e.x, dy: p.y - e.y }); }}>
              {cuerpo}
              {rotulo}
              {marcado && <rect x={e.x - 0.06} y={e.y - 0.06} width={e.w + 0.12} height={e.h + 0.12} rx={0.1} transform={giro}
                fill="none" stroke="#f59e0b" strokeWidth={0.05} pointerEvents="none" />}
            </g>
          );
        })}

        {editable && elegido && (() => {
          const v = visible(elegido), t = 0.28;
          return <rect x={v.x + v.w - t / 2} y={v.y + v.h - t / 2} width={t} height={t} rx={0.04} fill="#ffffff" stroke="#f59e0b" strokeWidth={0.05}
            style={{ cursor: "nwse-resize" }}
            onPointerDown={(ev) => { ev.stopPropagation(); setArrastre({ id: elegido.id, dx: 0, dy: 0, modo: "tamaño" }); }} />;
        })()}

        {/* Muros: se pintan después de las zonas para que queden limpios; puertas y ventanas van encima. */}
        <rect x={0} y={0} width={ancho} height={largo} fill="none" stroke={MURO} strokeWidth={0.14} pointerEvents="none" />
        {ordenados.filter((e) => esMuro(e.tipo)).map((e) => {
          const giro = `rotate(${e.rot} ${e.x + e.w / 2} ${e.y + e.h / 2})`;
          return e.tipo === "Ventana" ? (
            <g key={`m-${e.id}`} transform={giro} pointerEvents="none">
              <rect x={e.x} y={e.y} width={e.w} height={e.h} fill="#ffffff" stroke={MURO} strokeWidth={0.02} />
              <line x1={e.x} y1={e.y + e.h / 2} x2={e.x + e.w} y2={e.y + e.h / 2} stroke={MURO} strokeWidth={0.02} />
            </g>
          ) : (
            <g key={`m-${e.id}`} transform={giro} pointerEvents="none">
              <rect x={e.x} y={e.y} width={e.w} height={e.h} fill="#ffffff" />
              <line x1={e.x} y1={e.y} x2={e.x} y2={e.y + e.h} stroke={MURO} strokeWidth={0.03} />
              <line x1={e.x + e.w} y1={e.y} x2={e.x + e.w} y2={e.y + e.h} stroke={MURO} strokeWidth={0.03} />
            </g>
          );
        })}

        {/* Guías de alineación mientras se arrastra */}
        {guias.x.map((x) => <line key={`gx${x}`} x1={x} y1={-margen} x2={x} y2={largo + margen} stroke="#ec4899" strokeWidth={0.03} pointerEvents="none" />)}
        {guias.y.map((y) => <line key={`gy${y}`} x1={-margen} y1={y} x2={ancho + margen} y2={y} stroke="#ec4899" strokeWidth={0.03} pointerEvents="none" />)}

        {/* Medidas totales de la sala */}
        <g pointerEvents="none" stroke="#a1a1aa" strokeWidth={0.025} fill="#71717a" fontSize={0.24}>
          <line x1={0} y1={largo + 0.5} x2={ancho} y2={largo + 0.5} />
          <line x1={0} y1={largo + 0.38} x2={0} y2={largo + 0.62} />
          <line x1={ancho} y1={largo + 0.38} x2={ancho} y2={largo + 0.62} />
          <text x={ancho / 2} y={largo + 0.5} textAnchor="middle" dominantBaseline="central" stroke="#ffffff" strokeWidth={0.18} paintOrder="stroke">{metros(ancho)}</text>
          <line x1={ancho + 0.5} y1={0} x2={ancho + 0.5} y2={largo} />
          <line x1={ancho + 0.38} y1={0} x2={ancho + 0.62} y2={0} />
          <line x1={ancho + 0.38} y1={largo} x2={ancho + 0.62} y2={largo} />
          <text x={ancho + 0.5} y={largo / 2} textAnchor="middle" dominantBaseline="central" stroke="#ffffff" strokeWidth={0.18} paintOrder="stroke"
            transform={`rotate(-90 ${ancho + 0.5} ${largo / 2})`}>{metros(largo)}</text>
        </g>
      </svg>
      {editable && elegido && (
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-slate-50 p-2 text-xs">
          <input className="campo w-36 bg-white" value={elegido.etiqueta} placeholder="Etiqueta" onChange={(ev) => cambiar(elegido.id, elegido.tipo === "Texto"
            ? { etiqueta: ev.target.value, w: Math.max(0.8, Math.round((ev.target.value.length * 0.19 + 0.3) * 10) / 10) }
            : { etiqueta: ev.target.value })} />
          <label>An <input type="number" step={0.1} min={0.1} className="campo w-14 bg-white" value={elegido.w} onChange={(ev) => cambiar(elegido.id, { w: Number(ev.target.value) })} /></label>
          <label>Lar <input type="number" step={0.1} min={0.1} className="campo w-14 bg-white" value={elegido.h} onChange={(ev) => cambiar(elegido.id, { h: Number(ev.target.value) })} /></label>
          <button className="boton-sec !px-2 !py-0.5" onClick={() => cambiar(elegido.id, { rot: (elegido.rot + 90) % 360 })}>Girar 90º</button>
          {elegido.tipo === "Zona" && (
            <span className="flex items-center gap-1">Suelo
              {SUELOS.map((s) => (
                <button key={s.nombre} title={s.nombre} onClick={() => cambiar(elegido.id, { color: s.color })}
                  className={`h-5 rounded border px-1 ${elegido.color === s.color ? "border-slate-900" : "border-slate-300"}`}
                  style={{ background: s.color === "none" ? "#fff" : s.color }}>{s.nombre}</button>
              ))}
            </span>
          )}
          {!["Zona", "No usable", "Texto", "Escaleras"].includes(elegido.tipo) && !esMuro(elegido.tipo) && (
            <span className="flex items-center gap-1">Color
              {COLORES_MATERIAL.map((c) => (
                <button key={c} title={c} onClick={() => cambiar(elegido.id, { color: c })}
                  className={`h-5 w-5 rounded border ${(elegido.color ?? (esFijo(elegido.tipo) ? "#27272a" : "#ffffff")) === c ? "ring-2 ring-amber-400" : ""} border-slate-300`}
                  style={{ background: c }} />
              ))}
            </span>
          )}
          {bloques.length > 0 && !esMuro(elegido.tipo) && (
            <select className="campo w-32 bg-white" value={elegido.bloque ?? ""} onChange={(ev) => cambiar(elegido.id, { bloque: ev.target.value || null })}>
              <option value="">Sin bloque</option>
              {bloques.map((b) => <option key={b}>{b}</option>)}
            </select>
          )}
          <button className="boton-sec !px-2 !py-0.5" onClick={() => { const c = { ...elegido, id: crypto.randomUUID(), x: elegido.x + 0.3, y: elegido.y + 0.3 }; onChange?.([...els, c]); setSel(c.id); }}>Duplicar</button>
          {onPropios && <button className="boton-sec !px-2 !py-0.5" onClick={() => guardarPropio(elegido)}>Guardar en mi material</button>}
          <button className="boton-sec !px-2 !py-0.5 text-red-700" onClick={() => { onChange?.(els.filter((x) => x.id !== elegido.id)); setSel(null); }}>Quitar</button>
        </div>
      )}
      {leyenda && bloques.length > 0 && (
        <div className="flex flex-wrap gap-3 text-[10px] text-slate-600">
          {bloques.map((b) => <span key={b} className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm" style={{ background: colorBloque(b)! }} />{b}</span>)}
        </div>
      )}
    </div>
  );
}
