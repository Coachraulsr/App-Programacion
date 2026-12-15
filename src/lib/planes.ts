import { supabase } from "./supabase";

async function ins<T>(tabla: string, filas: object[]): Promise<T[]> {
  if (!filas.length) return [];
  const { data, error } = await supabase.from(tabla).insert(filas).select();
  if (error) throw new Error(`${tabla}: ${error.message}`);
  return data as T[];
}

/** Plan vacío: N meses, M modelos y K huecos por modelo (todo editable después). */
export async function crearPlanVacio(centroId: string, nombre: string, meses = 4, modelos = 3, huecos = 9) {
  const [plan] = await ins<{ id: string }>("planes", [{ centro_id: centroId, nombre, num_meses: meses }]);
  await ins("plan_meses", Array.from({ length: meses }, (_, i) => ({ plan_id: plan.id, mes: i + 1, nombre: `Mes ${i + 1}` })));
  const letras = "ABCDEFGH";
  for (let m = 0; m < modelos; m++) {
    const [mod] = await ins<{ id: string }>("modelos", [{ plan_id: plan.id, nombre: `Modelo ${letras[m] ?? m + 1}`, orden: m }]);
    await ins("huecos", Array.from({ length: huecos }, (_, h) => ({ modelo_id: mod.id, orden: h, etiqueta: "" })));
  }
  return plan.id;
}

/** Copia un plan entero (estructura, patrones, ejercicios, marcas, meses y checklist). Sirve también para guardar o usar plantillas. */
export async function duplicarPlan(planId: string, nuevoNombre: string, esPlantilla?: boolean) {
  const g = async <T,>(q: PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
    const { data, error } = await q; if (error) throw new Error(error.message); return data as T;
  };
  const plan = await g<Record<string, unknown>>(supabase.from("planes").select("*").eq("id", planId).single());
  const resto = { ...plan };
  delete resto.id; delete resto.creado_en;
  if (esPlantilla !== undefined) { resto.es_plantilla = esPlantilla; if (esPlantilla) resto.fecha_inicio = null; }
  const [nuevo] = await ins<{ id: string }>("planes", [{ ...resto, nombre: nuevoNombre }]);
  const meses = await g<Record<string, unknown>[]>(supabase.from("plan_meses").select("*").eq("plan_id", planId));
  await ins("plan_meses", meses.map((m) => ({ ...m, plan_id: nuevo.id })));
  const reglas = await g<Record<string, unknown>[]>(supabase.from("checklist_reglas").select("marca, minimo, ambito, orden").eq("plan_id", planId));
  await ins("checklist_reglas", reglas.map((r) => ({ ...r, plan_id: nuevo.id })));
  const modelos = await g<{ id: string; nombre: string; dias: string | null; orden: number }[]>(supabase.from("modelos").select("*").eq("plan_id", planId));
  for (const m of modelos) {
    const [nm] = await ins<{ id: string }>("modelos", [{ plan_id: nuevo.id, nombre: m.nombre, dias: m.dias, orden: m.orden }]);
    const huecos = await g<{ id: string; orden: number; etiqueta: string | null }[]>(supabase.from("huecos").select("*").eq("modelo_id", m.id));
    for (const h of huecos) {
      const [nh] = await ins<{ id: string }>("huecos", [{ modelo_id: nm.id, orden: h.orden, etiqueta: h.etiqueta }]);
      const celdas = await g<Record<string, unknown>[]>(supabase.from("plan_celdas").select("mes, patron_id, texto, ejercicio_id, marcas").eq("hueco_id", h.id));
      await ins("plan_celdas", celdas.map((c) => ({ ...c, hueco_id: nh.id })));
    }
  }
  return nuevo.id;
}
