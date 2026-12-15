import { supabase } from "./supabase";
import type { Bloque, Celda, Hueco, Linea } from "./tipos";

/** "3-3-3" → [3,3,3] series; "2-3-14'" → potencia 2, bloque 1 3, bloque 2 AMGRAP 14' con el resto. */
export function leerEstructura(estructura: string | null | undefined, total: number) {
  const partes = (estructura ?? "").split(/[-_]/).map((p) => p.trim()).filter(Boolean);
  const n = (i: number, def: number) => (/^\d+$/.test(partes[i] ?? "") ? Number(partes[i]) : def);
  const pot = Math.min(n(0, 2), total);
  const b1 = Math.min(n(1, 3), total - pot);
  const ultimo = partes[2] ?? "";
  const amgrap = ultimo.includes("'") ? ultimo : null;
  return [
    { nombre: "Potència", cuantos: pot, formato: "3 series", timing: "15-30-45-00" },
    { nombre: "Bloc 1", cuantos: b1, formato: "3 series", timing: "20-35-50-05" },
    { nombre: "Bloc 2", cuantos: total - pot - b1, formato: amgrap ? `AMGRAP ${amgrap}` : "3 series", timing: "32-47-02-17" },
  ];
}

async function ins<T>(tabla: string, filas: object[]): Promise<T[]> {
  if (!filas.length) return [];
  const { data, error } = await supabase.from(tabla).insert(filas).select();
  if (error) throw new Error(`${tabla}: ${error.message}`);
  return data as T[];
}

/** Crea la ficha de un modelo para un mes a partir del plan. */
export async function generarFicha(modeloId: string, mes: number, huecos: Hueco[], celdas: Celda[],
  estructura: string | null, conditioning: string | null, tuning: string | null) {
  const orden = [...huecos].sort((a, b) => a.orden - b.orden);
  const partes = leerEstructura(estructura, orden.length);
  // Calentamiento en dos bloques (estático y dinámico), luego Potència / Bloc 1 / Bloc 2 y el acondicionamiento.
  const bloques = await ins<Bloque>("bloques", [
    { modelo_id: modeloId, mes, nombre: "Warm Up estàtic", orden: 0, formato: "5'", timing: "05-20-35-50", texto_libre: null },
    { modelo_id: modeloId, mes, nombre: "Warm Up dinàmic", orden: 1, formato: "5'", timing: null, texto_libre: null },
    ...partes.map((p, i) => ({ modelo_id: modeloId, mes, nombre: p.nombre, orden: i + 2, formato: p.formato, timing: p.timing, texto_libre: null })),
    { modelo_id: modeloId, mes, nombre: "Acondicionament + Extra", orden: partes.length + 2, formato: "8'", timing: "46-01-16-31",
      texto_libre: [conditioning, tuning ? `Tuning\n${tuning}` : null].filter(Boolean).join("\n\n") },
  ]);
  bloques.sort((a, b) => a.orden - b.orden);
  let k = 0;
  const lineas: object[] = [];
  partes.forEach((p, i) => {
    for (let j = 0; j < p.cuantos; j++, k++) {
      const h = orden[k];
      const c = celdas.find((x) => x.hueco_id === h.id && x.mes === mes);
      lineas.push({ bloque_id: bloques[i + 2].id, hueco_id: h.id, orden: j, ejercicio_id: c?.ejercicio_id ?? null,
        texto: c?.ejercicio_id ? null : c?.texto ?? null, semanas: ["", "", "", ""], marcas: c?.marcas ?? [] });
    }
  });
  // Todas las filas con las mismas columnas: si falta una, la base de datos la recibe como null.
  for (const w of [bloques[0], bloques[1]]) {
    lineas.push(...Array.from({ length: 3 }, (_, j) => ({ bloque_id: w.id, hueco_id: null, orden: j, ejercicio_id: null,
      texto: "", semanas: [], marcas: [] })));
  }
  try {
    await ins<Linea>("lineas", lineas);
  } catch (e) {
    // Si fallan las líneas, no dejamos bloques vacíos: así la sesión se puede volver a generar.
    await supabase.from("bloques").delete().in("id", bloques.map((b) => b.id));
    throw e;
  }
}

/** Vuelve a copiar en la ficha los ejercicios del plan (por si se cambiaron allí). */
export async function sincronizarConPlan(lineas: Linea[], celdas: Celda[], mes: number) {
  const cambios = lineas.filter((l) => l.hueco_id).map((l) => {
    const c = celdas.find((x) => x.hueco_id === l.hueco_id && x.mes === mes);
    const ej = c?.ejercicio_id ?? null;
    return { l, ej, marcas: c?.marcas ?? [] };
  }).filter(({ l, ej, marcas }) => (ej && ej !== l.ejercicio_id) || marcas.some((m) => !l.marcas?.includes(m)));
  await Promise.all(cambios.map(({ l, ej, marcas }) => supabase.from("lineas")
    .update({ ejercicio_id: ej ?? l.ejercicio_id, marcas: [...new Set([...(l.marcas ?? []), ...marcas])] }).eq("id", l.id)));
  return cambios.length;
}
