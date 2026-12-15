/**
 * Acondicionament: Conditioning y Tuning de cada mes.
 * En el plan se guardan en plan_meses.conditioning / .tuning como líneas «Ejercicio | dosis»
 * (el ejercicio se enlaza con la biblioteca por su nombre, como en las casillas del plan).
 */
export const GRUPO_ACOND = "Acondicionament";
export const TIPOS_ACOND = ["Conditioning", "Tuning"] as const;
export type TipoAcond = (typeof TIPOS_ACOND)[number];
export type ItemAcond = { nombre: string; dosis: string };

export function leerAcond(texto: string | null | undefined): ItemAcond[] {
  return (texto ?? "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.indexOf(" | ");
    return i < 0 ? { nombre: l, dosis: "" } : { nombre: l.slice(0, i).trim(), dosis: l.slice(i + 3).trim() };
  });
}

export function escribirAcond(items: ItemAcond[]): string | null {
  const t = items.filter((x) => x.nombre.trim() || x.dosis.trim())
    .map((x) => (x.dosis.trim() ? `${x.nombre.trim()} | ${x.dosis.trim()}` : x.nombre.trim())).join("\n");
  return t || null;
}

/** Texto que ponía antes en el bloque Acondicionament (texto libre), para saber si se puede convertir a líneas sin perder nada. */
export function textoAcondAntiguo(conditioning: string | null | undefined, tuning: string | null | undefined) {
  return [conditioning, tuning ? `Tuning\n${tuning}` : null].filter(Boolean).join("\n\n");
}

export const esBloqueAcond = (nombre: string) => nombre.toLowerCase().startsWith("acond");
