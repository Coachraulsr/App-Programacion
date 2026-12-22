export type Rol = "admin" | "programador" | "entrenador";
export type Centro = { id: string; nombre: string; rol: Rol };
export type Patron = { id: string; nombre: string; grupo: string | null; orden: number };
export type Ejercicio = { id: string; nombre: string; patron_id: string | null; lateralidad: string | null;
  /** Enlace al vídeo (YouTube). Columna de la migración 0010; puede no venir si aún no se ejecutó. */
  video_url?: string | null;
  /** Más patrones del ejercicio (migración 0011). En la app todos cuentan igual que patron_id. */
  patrones_extra?: string[] | null };

/** Todos los patrones de un ejercicio (sin repetir). */
export const patronesDe = (e: Pick<Ejercicio, "patron_id" | "patrones_extra">): string[] =>
  [...new Set([e.patron_id, ...(e.patrones_extra ?? [])].filter((x): x is string => !!x))];
export const tienePatron = (e: Pick<Ejercicio, "patron_id" | "patrones_extra">, id: string) => patronesDe(e).includes(id);
export type Plan = { id: string; nombre: string; tipo: string; fecha_inicio: string | null; num_meses: number; es_plantilla?: boolean;
  /** Formato propio del plan (periodo, bloques, columnas…); null = el de grupos. Ver lib/formato.ts. */
  formato?: Record<string, unknown> | null };
export type Modelo = { id: string; plan_id: string; nombre: string; dias: string | null; orden: number };
export type Hueco = { id: string; modelo_id: string; orden: number; etiqueta: string | null };
export type Celda = { hueco_id: string; mes: number; patron_id: string | null; texto: string | null; ejercicio_id: string | null; marcas?: string[] };
export type PlanMes = { plan_id: string; mes: number; nombre: string | null; estructura: string | null; tematica: string | null; conditioning: string | null; tuning: string | null; notas?: string | null };
export type Regla = { id: string; plan_id: string; marca: string; minimo: number; ambito: string; orden: number };
export type Bloque = {
  id: string; modelo_id: string; mes: number; nombre: string; orden: number;
  formato: string | null; timing: string | null; num_semanas: number; texto_libre: string | null;
  /** Tipo de bloque (ver lib/formato.ts); null en sesiones antiguas = se deduce del nombre. */
  tipo?: string | null;
};
export type Linea = {
  id: string; bloque_id: string; hueco_id: string | null; orden: number; ejercicio_id: string | null;
  texto: string | null; prog_reg: string | null; semanas: string[]; marcas: string[];
};
export type Sala = { id: string; centro_id: string; nombre: string; ancho_m: number; largo_m: number; base: import("@/components/PlanoSala").Elemento[];
  catalogo?: import("@/components/PlanoSala").MaterialPropio[] };
export type Colocacion = { id?: string; sala_id: string; modelo_id: string; mes: number; elementos: import("@/components/PlanoSala").Elemento[] };
