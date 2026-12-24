import type { Bloque, Plan } from "./tipos";
import { faseDeBloque } from "./calentamiento";

/**
 * Tipo de bloque de una sesión. Decide cómo se edita y cómo sale en la ficha:
 * - foam: solo texto (zonas del foam roller)
 * - calentamiento / calentamiento-estatico / calentamiento-dinamico: ejercicio + dosis (filtrado por estructura)
 * - entreno: ejercicios del plan con columnas de progresión (S1–S4 o las que tenga el plan)
 * - conditioning: ejercicio + trabajo / descanso / series
 * - tuning: ejercicio + dosis + modalidad
 * - texto: un texto libre
 */
export type TipoBloque = "foam" | "calentamiento" | "calentamiento-estatico" | "calentamiento-dinamico" | "entreno" | "conditioning" | "tuning" | "texto";
export const TIPOS_BLOQUE: { tipo: TipoBloque; nombre: string }[] = [
  { tipo: "foam", nombre: "Foam roller (texto)" },
  { tipo: "calentamiento-estatico", nombre: "Calentamiento estático" },
  { tipo: "calentamiento-dinamico", nombre: "Calentamiento dinámico" },
  { tipo: "calentamiento", nombre: "Calentamiento (todo junto)" },
  { tipo: "entreno", nombre: "Entreno (del plan)" },
  { tipo: "conditioning", nombre: "Conditioning / Cardio" },
  { tipo: "tuning", nombre: "Tuning" },
  { tipo: "texto", nombre: "Texto libre" },
];

export type BloqueTpl = { nombre: string; minutos: number | null; tipo: TipoBloque };

export type FormatoPlan = {
  /** Cómo se llama cada periodo del plan: Mes, Semana, Fase… */
  periodo: string;
  /** Columnas de los bloques de entreno: S1–S4, o una sola «Dosis». */
  columnas: string[];
  /** Bloques antes del entreno (foam, calentamiento…). */
  antes: BloqueTpl[];
  /** Nombre y minutos de las partes del entreno; cuántos ejercicios lleva cada una lo dice la Estructura del periodo (p. ej. 2-3-4). */
  partes: { nombre: string; minutos: number | null }[];
  /** Bloques después del entreno (acondicionamiento, tuning, cardio…). */
  despues: BloqueTpl[];
  checklist: boolean;
  /** Conditioning y Tuning por periodo en el plan. */
  acond: boolean;
  /** Minutos a los que empiezan las clases (para el horario de cada bloque). */
  inicios: number[];
  /** Plan que se ve como referencia al editar las sesiones (p. ej. el de grupos). */
  referencia?: string | null;
  /** Para quién es la ficha: entrenadores (apaisada, con planos) o cliente (vertical, con vídeos). Sin valor: según el tipo de plan. */
  ficha?: "entrenadores" | "cliente";
};

/** El formato de grupos de HMA: lo que tenían todos los planes antes de poder cambiarlo. */
export const FORMATO_GRUPOS: FormatoPlan = {
  periodo: "Mes",
  columnas: ["S1", "S2", "S3", "S4"],
  antes: [
    { nombre: "Foam roller", minutos: 5, tipo: "foam" },
    { nombre: "Warm Up estàtic", minutos: 5, tipo: "calentamiento-estatico" },
    { nombre: "Warm Up dinàmic", minutos: 5, tipo: "calentamiento-dinamico" },
  ],
  partes: [{ nombre: "Potència", minutos: 5 }, { nombre: "Bloc 1", minutos: 12 }, { nombre: "Bloc 2", minutos: 14 }],
  despues: [
    { nombre: "Acondicionament", minutos: 5, tipo: "conditioning" },
    { nombre: "Tuning", minutos: 3, tipo: "tuning" },
  ],
  checklist: true,
  acond: true,
  inicios: [0, 15, 30, 45],
  referencia: null,
};

export const TIPOS_PLAN = ["Grupos", "Vida Activa", "Camp", "Individual", "Otro"];
/** Los planes antiguos guardan «grupo». */
export const tipoDePlan = (p: Pick<Plan, "tipo">) => (!p.tipo || p.tipo === "grupo" ? "Grupos" : p.tipo);

export function formatoDe(p: Pick<Plan, "formato"> | null | undefined): FormatoPlan {
  const f = (p?.formato ?? {}) as Partial<FormatoPlan>;
  return { ...FORMATO_GRUPOS, ...f };
}
/** Para quién se hace la ficha: lo elegido en el formato o, si no, «cliente» en los planes Individual. */
export const fichaDe = (p: Pick<Plan, "formato" | "tipo">): "entrenadores" | "cliente" =>
  formatoDe(p).ficha ?? (tipoDePlan(p) === "Individual" ? "cliente" : "entrenadores");
/** ¿El plan es de los de siempre (sin formato propio)? Solo a esos se les aplican los arreglos de sesiones antiguas. */
export const esFormatoAntiguo = (p: Pick<Plan, "formato"> | null | undefined) => !p?.formato;

export const nombrePeriodo = (p: Pick<Plan, "formato"> | null | undefined, n: number) => `${formatoDe(p).periodo} ${n}`;
/**
 * Nombre que se ve de un periodo: el que se le haya puesto o, si no, «Semana 1», «Fase 2»…
 * Los planes nuevos guardaban «Mes N» aunque fueran por semanas: ese nombre automático no se usa si el periodo no es Mes.
 */
export function nombreDelPeriodo(p: Pick<Plan, "formato"> | null | undefined, info: { nombre?: string | null } | null | undefined, n: number) {
  const nom = info?.nombre?.trim();
  if (nom && !(/^mes \d+$/i.test(nom) && formatoDe(p).periodo.toLowerCase() !== "mes")) return nom;
  return nombrePeriodo(p, n);
}
export function plural(palabra: string) {
  const w = palabra.toLowerCase();
  return /[aeiouáéíóú]$/.test(w) ? `${w}s` : `${w}es`;
}

const sinAcentos = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Tipo de un bloque: el guardado o, en sesiones antiguas, el que se deduce del nombre. */
export function tipoBloque(b: Pick<Bloque, "nombre"> & { tipo?: string | null }): TipoBloque {
  if (b.tipo) return b.tipo as TipoBloque;
  const n = sinAcentos(b.nombre);
  if (n.startsWith("foam")) return "foam";
  if (/^(warm|escalfament|calentamiento|mobilitat|movilidad|activacio|dynamic|dinamic)/.test(n)) {
    const f = faseDeBloque(b.nombre) ?? (/^(mobilitat|movilidad|activacio)/.test(n) ? "estatico" : /^(dynamic|dinamic)/.test(n) ? "dinamico" : null);
    return f === "estatico" ? "calentamiento-estatico" : f === "dinamico" ? "calentamiento-dinamico" : "calentamiento";
  }
  if (n.startsWith("tuning")) return "tuning";
  if (/^(acond|conditioning|cardio)/.test(n)) return "conditioning";
  return "entreno";
}

export type ClaseBloque = "foam" | "warm" | "entreno" | "acond" | "texto";
/** Agrupa los tipos: calentamiento (cualquiera), acondicionamiento (conditioning y tuning), entreno… */
export function claseBloque(b: Pick<Bloque, "nombre"> & { tipo?: string | null }): ClaseBloque {
  const t = tipoBloque(b);
  if (t.startsWith("calentamiento")) return "warm";
  if (t === "conditioning" || t === "tuning") return "acond";
  return t as "foam" | "entreno" | "texto";
}
export const esWarm = (b: Pick<Bloque, "nombre"> & { tipo?: string | null }) => claseBloque(b) === "warm";
export const esAcondB = (b: Pick<Bloque, "nombre"> & { tipo?: string | null }) => claseBloque(b) === "acond";
/** Conditioning o Tuning (para los campos de cada ejercicio), o null. */
export function acondDe(b: Pick<Bloque, "nombre"> & { tipo?: string | null }): "Conditioning" | "Tuning" | null {
  const t = tipoBloque(b);
  return t === "conditioning" ? "Conditioning" : t === "tuning" ? "Tuning" : null;
}
/** Fase del calentamiento: estático, dinámico o null (todo junto). */
export function faseWarm(b: Pick<Bloque, "nombre"> & { tipo?: string | null }): "estatico" | "dinamico" | null {
  const t = tipoBloque(b);
  return t === "calentamiento-estatico" ? "estatico" : t === "calentamiento-dinamico" ? "dinamico" : null;
}
