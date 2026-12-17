import { supabase } from "./supabase";
import { duplicarPlan } from "./planes";
import ejemplos from "@/data/ejemplos.json";

type LineaEj = { t: string; d?: string; sem?: string[]; prog?: string | null };
type BloqueEj = { nombre: string; tipo: string; formato: string | null; texto_libre: string | null; lineas: LineaEj[] };
type PlanEj = {
  nombre: string; tipo: string; num_meses: number; formato: Record<string, unknown>;
  meses: { mes: number; nombre: string; estructura: string | null; tematica: string | null; notas: string | null }[];
  modelos: { nombre: string; dias: string; periodos: Record<string, BloqueEj[]> }[];
};

export const NOMBRES_EJEMPLOS = (ejemplos as PlanEj[]).map((p) => p.nombre);

async function ins<T>(tabla: string, filas: object[]): Promise<T[]> {
  if (!filas.length) return [];
  const { data, error } = await supabase.from(tabla).insert(filas).select();
  if (error) {
    if (/formato|tipo/.test(error.message)) throw new Error("Falta activar el formato de planes en Supabase (SQL 0009_formato_plan).");
    throw new Error(`${tabla}: ${error.message}`);
  }
  return data as T[];
}

/** Crea un plan de ejemplo con sus sesiones ya hechas (bloques, ejercicios y dosis). */
async function crearEjemplo(centroId: string, p: PlanEj) {
  const [plan] = await ins<{ id: string }>("planes", [{ centro_id: centroId, nombre: p.nombre, tipo: p.tipo, num_meses: p.num_meses, formato: p.formato }]);
  await ins("plan_meses", p.meses.map((m) => ({ plan_id: plan.id, ...m })));
  const ncol = Math.max(1, ((p.formato.columnas as string[]) ?? []).length);
  for (const [orden, m] of p.modelos.entries()) {
    const [mod] = await ins<{ id: string }>("modelos", [{ plan_id: plan.id, nombre: m.nombre, dias: m.dias, orden }]);
    const entrenoDe = (bs: BloqueEj[]) => bs.filter((b) => b.tipo === "entreno").flatMap((b) => b.lineas);
    const nh = Math.max(0, ...Object.values(m.periodos).map((bs) => entrenoDe(bs).length));
    const huecos = await ins<{ id: string; orden: number }>("huecos", Array.from({ length: nh }, (_, h) => ({ modelo_id: mod.id, orden: h, etiqueta: "" })));
    huecos.sort((a, b) => a.orden - b.orden);
    await ins("plan_celdas", Object.entries(m.periodos).flatMap(([mes, bs]) =>
      entrenoDe(bs).map((l, k) => ({ hueco_id: huecos[k].id, mes: Number(mes), texto: l.t, patron_id: null, ejercicio_id: null }))));
    for (const [mes, bs] of Object.entries(m.periodos)) {
      const bloques = await ins<{ id: string; orden: number }>("bloques", bs.map((b, i) => ({
        modelo_id: mod.id, mes: Number(mes), nombre: b.nombre, orden: i, formato: b.formato, timing: null,
        num_semanas: ncol, texto_libre: b.texto_libre, tipo: b.tipo,
      })));
      bloques.sort((a, b) => a.orden - b.orden);
      let k = 0;
      const lineas = bs.flatMap((b, i) => b.lineas.map((l, j) => {
        const base = { bloque_id: bloques[i].id, orden: j, ejercicio_id: null, texto: l.t, marcas: [] as string[] };
        if (b.tipo.startsWith("calentamiento")) return { ...base, hueco_id: null, prog_reg: l.d || null, semanas: [] as string[] };
        if (b.tipo === "conditioning") return { ...base, hueco_id: null, prog_reg: null, semanas: [l.d ?? "", "", ""] };
        if (b.tipo === "tuning") return { ...base, hueco_id: null, prog_reg: null, semanas: [l.d ?? ""] };
        const sem = l.sem ?? [l.d ?? "", ...Array(ncol - 1).fill("")];
        return { ...base, hueco_id: huecos[k++]?.id ?? null, prog_reg: l.prog ?? null, semanas: sem.slice(0, ncol) };
      }));
      await ins("lineas", lineas);
    }
  }
  return plan.id;
}

/** Carga los ejemplos (Vida Activa, Christmas Camp, Summer Camp) como planes con sesiones y, además, como plantillas. */
export async function importarEjemplos(centroId: string, aviso: (t: string) => void) {
  const { data: ya } = await supabase.from("planes").select("nombre").eq("centro_id", centroId);
  const existentes = new Set((ya ?? []).map((p) => p.nombre));
  for (const p of ejemplos as PlanEj[]) {
    if (existentes.has(p.nombre)) continue;
    aviso(`Cargando ${p.nombre}…`);
    const id = await crearEjemplo(centroId, p);
    const nombrePlantilla = `Plantilla ${p.nombre.replace(/\s*\(ejemplo\)/, "").replace(/ (Desembre )?\d+.*$/, "")}`;
    if (!existentes.has(nombrePlantilla)) await duplicarPlan(id, nombrePlantilla, true);
  }
}
