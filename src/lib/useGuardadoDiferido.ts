"use client";
import { useEffect, useRef } from "react";

/** Devuelve una función que guarda pasado un momento sin cambios (para no guardar en cada tecla). */
export function useGuardadoDiferido<T>(guardar: (v: T) => Promise<unknown>, ms = 600) {
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultimo = useRef<{ v: T } | null>(null);
  const g = useRef(guardar);
  useEffect(() => { g.current = guardar; });
  useEffect(() => () => { if (t.current) { clearTimeout(t.current); if (ultimo.current) g.current(ultimo.current.v); } }, []);
  return (v: T) => {
    ultimo.current = { v };
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => { ultimo.current = null; g.current(v); }, ms);
  };
}
