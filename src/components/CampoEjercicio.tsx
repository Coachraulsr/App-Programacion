"use client";
import { useEffect, useRef, useState } from "react";

const normal = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/**
 * Campo de texto con sugerencias propias (en lugar de la lista nativa del navegador, que en Safari/Chrome
 * de Mac a veces se queda en blanco al escribir). Filtra mientras escribes; flechas + Enter o clic para elegir.
 * onConfirmar se llama al elegir una sugerencia o al salir del campo.
 */
export default function CampoEjercicio({ valor, opciones, onConfirmar, onCambio, className = "campo", placeholder, disabled, video }: {
  valor: string; opciones: string[]; onConfirmar: (v: string) => void; onCambio?: (v: string) => void;
  className?: string; placeholder?: string; disabled?: boolean;
  /** Enlace al vídeo del ejercicio: sale un ▶ a la derecha del campo. */
  video?: string | null;
}) {
  const [texto, setTexto] = useState(valor);
  const [prev, setPrev] = useState(valor);
  if (prev !== valor) { setPrev(valor); setTexto(valor); }
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const confirmado = useRef<string | null>(null);

  const q = normal(texto);
  // Si lo escrito coincide con una opción, se ven todas (para poder cambiar); si no, solo las que lo contienen.
  const exacta = opciones.some((o) => normal(o) === q);
  const filtradas = (q && !exacta ? opciones.filter((o) => normal(o).includes(q)) : opciones).slice(0, 80);

  const colocar = () => {
    const r = input.current?.getBoundingClientRect();
    if (r) setPos({ left: r.left, top: r.bottom + 2, width: Math.max(r.width, 220) });
  };
  const abrir = () => { colocar(); setAbierto(true); };
  const elegir = (v: string) => { setTexto(v); onCambio?.(v); setAbierto(false); confirmado.current = v; onConfirmar(v); };

  // Al hacer scroll o cambiar el tamaño de la ventana, la lista se recoloca.
  useEffect(() => {
    if (!abierto) return;
    const f = () => colocar();
    window.addEventListener("scroll", f, true); window.addEventListener("resize", f);
    return () => { window.removeEventListener("scroll", f, true); window.removeEventListener("resize", f); };
  }, [abierto]);
  useEffect(() => { lista.current?.children[activo]?.scrollIntoView({ block: "nearest" }); }, [activo]);

  return (
    <div className="relative">
      <input ref={input} className={`${className} ${video ? "pr-7" : ""}`} placeholder={placeholder} disabled={disabled} value={texto} autoComplete="off"
        onFocus={abrir}
        onChange={(e) => { setTexto(e.target.value); onCambio?.(e.target.value); setActivo(0); abrir(); }}
        onBlur={() => { setAbierto(false); if (texto !== valor && texto !== confirmado.current) { confirmado.current = texto; onConfirmar(texto); } }}
        onKeyDown={(e) => {
          if (!abierto && (e.key === "ArrowDown" || e.key === "ArrowUp")) { abrir(); return; }
          if (!abierto || !filtradas.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActivo((a) => Math.min(a + 1, filtradas.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActivo((a) => Math.max(a - 1, 0)); }
          else if (e.key === "Enter") { e.preventDefault(); elegir(filtradas[activo] ?? texto); }
          else if (e.key === "Escape") setAbierto(false);
        }} />
      {video && (
        <a href={video} target="_blank" rel="noreferrer" title="Ver vídeo" tabIndex={-1}
          className="absolute right-1 top-1/2 -translate-y-1/2 rounded px-1 text-xs text-red-600 hover:bg-red-50">▶</a>
      )}
      {abierto && !disabled && pos && filtradas.length > 0 && (
        <ul ref={lista} className="fixed z-50 max-h-64 overflow-auto rounded-md border border-slate-200 bg-white py-1 text-sm text-slate-800 shadow-lg"
          style={{ left: pos.left, top: pos.top, width: pos.width }}>
          {filtradas.map((o, i) => (
            <li key={o + i} className={`cursor-pointer px-3 py-1 ${i === activo ? "bg-slate-100" : "hover:bg-slate-50"}`}
              onMouseDown={(e) => { e.preventDefault(); elegir(o); }} onMouseEnter={() => setActivo(i)}>{o}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
