import seed from "@/data/seed-hma.json";
import { supabase } from "./supabase";

type Seed = typeof seed;

async function insertar<T>(tabla: string, filas: object[]): Promise<T[]> {
  const { data, error } = await supabase.from(tabla).insert(filas).select();
  if (error) throw new Error(`${tabla}: ${error.message}`);
  return data as T[];
}

/** Carga en un centro la biblioteca y el plan SET-DES de HMA. */
export async function importarDatosHma(centroId: string, avisar: (m: string) => void, s: Seed = seed) {
  avisar("Importando patrones…");
  const patrones = await insertar<{ id: string; nombre: string }>("patrones",
    s.patrones.map((p, i) => ({ centro_id: centroId, nombre: p.nombre, grupo: p.grupo, orden: i })));
  const idPatron = new Map(patrones.map((p) => [p.nombre, p.id]));

  avisar("Importando ejercicios…");
  const ejercicios = await insertar<{ id: string; nombre: string }>("ejercicios",
    s.ejercicios.map((e) => ({ centro_id: centroId, nombre: e.nombre, patron_id: e.patron ? idPatron.get(e.patron) : null, lateralidad: e.lateralidad })));
  const idEj = new Map(ejercicios.map((e) => [e.nombre, e.id]));

  await importarCalentamiento(centroId, s);

  avisar("Importando el plan SET-DES…");
  await importarPlan(centroId, s.plan, idPatron, idEj, false);
  avisar("Importando la plantilla Model 4 mesos…");
  await importarPlan(centroId, s.plantilla, idPatron, idEj, true);
  avisar("Listo");
}

type PlanSeed = Seed["plan"] | Seed["plantilla"];

async function importarPlan(centroId: string, pl: PlanSeed, idPatron: Map<string, string>, idEj: Map<string, string>, esPlantilla: boolean) {
  const [plan] = await insertar<{ id: string }>("planes",
    [{ centro_id: centroId, nombre: pl.nombre, tipo: pl.tipo, fecha_inicio: pl.fecha_inicio, num_meses: pl.num_meses, ...(esPlantilla ? { es_plantilla: true } : {}) }]);
  await insertar("plan_meses", pl.meses.map((m) => ({ plan_id: plan.id, ...m })));
  await insertar("checklist_reglas", pl.checklist.map((r, i) => ({ plan_id: plan.id, marca: r.marca, minimo: r.minimo, orden: i })));
  for (const [mi, m] of pl.modelos.entries()) {
    const [modelo] = await insertar<{ id: string }>("modelos", [{ plan_id: plan.id, nombre: m.nombre, dias: m.dias, orden: mi }]);
    const huecos = await insertar<{ id: string; orden: number }>("huecos",
      m.huecos.map((h, hi) => ({ modelo_id: modelo.id, etiqueta: h.etiqueta, orden: hi })));
    huecos.sort((a, b) => a.orden - b.orden);
    await insertar("plan_celdas", m.huecos.flatMap((h, hi) => h.celdas.map((c) => ({
      hueco_id: huecos[hi].id, mes: c.mes,
      patron_id: c.patron ? idPatron.get(c.patron) : null,
      texto: c.texto,
      ejercicio_id: c.ejercicio ? idEj.get(c.ejercicio) ?? null : null,
    }))));
  }
  return plan.id;
}

/** Añade la plantilla "Model 4 mesos" de HMA a un centro que ya tiene sus patrones. */
export async function importarPlantillaHma(centroId: string, s: Seed = seed) {
  const { data: pats, error } = await supabase.from("patrones").select("id, nombre").eq("centro_id", centroId);
  if (error) throw new Error(error.message);
  const idPatron = new Map((pats ?? []).map((p) => [p.nombre as string, p.id as string]));
  return importarPlan(centroId, s.plantilla, idPatron, new Map(), true);
}

/** Patrones y ejercicios de calentamiento de HMA (pestaña Escalfament). */
export async function importarCalentamiento(centroId: string, s: Seed = seed) {
  const { count } = await supabase.from("patrones").select("id", { count: "exact", head: true }).eq("centro_id", centroId);
  const pats = await insertar<{ id: string; nombre: string }>("patrones",
    s.calentamiento.patrones.map((p, i) => ({ centro_id: centroId, nombre: p.nombre, grupo: p.grupo, orden: (count ?? 0) + i })));
  const id = new Map(pats.map((p) => [p.nombre, p.id]));
  await insertar("ejercicios", s.calentamiento.ejercicios.map((e) => ({ centro_id: centroId, nombre: e.nombre, patron_id: id.get(e.patron) })));
}
