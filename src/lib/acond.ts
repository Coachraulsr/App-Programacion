/**
 * Acondicionament: Conditioning y Tuning de cada mes.
 * Biblioteca: patrones con grupo "Conditioning" (Airbike, Run, Trineu, Metcon) o "Tuning" (Bíceps, Tríceps…).
 * En el plan se guardan en plan_meses.conditioning / .tuning, una línea por ejercicio:
 *   Conditioning: «patrón | ejercicio | treball | descans | sèries»
 *   Tuning:       «patrón | ejercicio | dosi | modalitat»
 * En la sesión, cada línea del bloque Acondicionament guarda los campos en `semanas`:
 *   Conditioning: semanas = [treball, descans, sèries]   ·   Tuning: semanas = [dosi], prog_reg = modalitat
 */
export const TIPOS_ACOND = ["Conditioning", "Tuning"] as const;
export type TipoAcond = (typeof TIPOS_ACOND)[number];
export const CAMPOS: Record<TipoAcond, string[]> = {
  Conditioning: ["Treball", "Descans", "Sèries"],
  Tuning: ["Dosi", "Modalitat"],
};
export const EJEMPLOS: Record<TipoAcond, string[]> = {
  Conditioning: ["20\"", "10\"", "x8"],
  Tuning: ["x10", "drop set, parcials…"],
};
export type ItemAcond = { patron: string; nombre: string; campos: string[] };

export function leerAcond(texto: string | null | undefined, tipo: TipoAcond): ItemAcond[] {
  const n = CAMPOS[tipo].length;
  return (texto ?? "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const p = l.split(/\s*\|\s*/).map((x) => x.trim());
    // Formato antiguo «ejercicio | dosis» o una línea suelta.
    if (p.length <= 2) return { patron: "", nombre: p[0], campos: [p[1] ?? "", ...Array(n - 1).fill("")] };
    const campos = p.slice(2, 2 + n);
    while (campos.length < n) campos.push("");
    return { patron: p[0], nombre: p[1], campos };
  });
}

export function escribirAcond(items: ItemAcond[]): string | null {
  const t = items.filter((x) => x.nombre.trim() || x.patron.trim() || x.campos.some((c) => c.trim()))
    .map((x) => [x.patron, x.nombre, ...x.campos].map((c) => c.replace(/\s*\|\s*/g, "/").trim()).join(" | ")).join("\n");
  return t || null;
}

/** Texto que ponía antes en el bloque Acondicionament (texto libre), para saber si se puede convertir a líneas sin perder nada. */
export function textoAcondAntiguo(conditioning: string | null | undefined, tuning: string | null | undefined) {
  return [conditioning, tuning ? `Tuning\n${tuning}` : null].filter(Boolean).join("\n\n");
}

/** Bloque de la sesión: «Acondicionament…» = Conditioning; «Tuning» = Tuning. */
export function tipoDeBloque(nombre: string): TipoAcond | null {
  const n = nombre.toLowerCase().trim();
  return n.startsWith("acond") ? "Conditioning" : n.startsWith("tuning") ? "Tuning" : null;
}
export const esBloqueAcond = (nombre: string) => tipoDeBloque(nombre) !== null;

/** Tipo de una línea de la sesión: Conditioning guarda 3 campos; Tuning, 1. */
export const tipoDeLinea = (semanas: string[] | null | undefined): TipoAcond => ((semanas?.length ?? 0) >= 3 ? "Conditioning" : "Tuning");

/** Resumen para imprimir: «20" / 10" · x8» o «x10 · Drop set». */
export function resumenAcond(tipo: TipoAcond, semanas: string[], progReg: string | null) {
  if (tipo === "Conditioning") {
    const [t, d, s] = semanas.map((x) => (x ?? "").trim());
    return [[t, d].filter(Boolean).join(" / "), s].filter(Boolean).join(" · ");
  }
  return [semanas[0]?.trim(), progReg?.trim()].filter(Boolean).join(" · ");
}
