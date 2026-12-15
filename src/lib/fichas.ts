import { supabase } from "./supabase";
import type { Bloque, Celda, Ejercicio, Hueco, Linea } from "./tipos";
import { leerAcond } from "./acond";

/** "3-3-3" → [3,3,3] series; "2-3-14'" → potencia 2, bloque 1 3, bloque 2 AMGRAP 14' con el resto. */
export function leerEstructura(estructura: string | null | undefined, total: number) {
  const partes = (estructura ?? "").split(/[-_]/).map((p) => p.trim()).filter(Boolean);
  const n = (i: number, def: number) => (/^\d+$/.test(partes[i] ?? "") ? Number(partes[i]) : def);
  const pot = Math.min(n(0, 2), total);
  const b1 = Math.min(n(1, 3), total - pot);
  const ultimo = partes[2] ?? "";
  const amgrap = ultimo.includes("'") ? ultimo : null;
  return [
    { nombre: "Potència", cuantos: pot, formato: "3 series · 5'", timing: null },
    { nombre: "Bloc 1", cuantos: b1, formato: "3 series · 12'", timing: null },
    { nombre: "Bloc 2", cuantos: total - pot - b1, formato: amgrap ? `AMGRAP ${amgrap}` : "3 series · 14'", timing: null },
  ];
}

/** Minutos de un bloque, leídos del formato: "5'", "AMGRAP 14'", "3 series · 12'", "8 min". null si no pone minutos. */
export function minutosDe(formato: string | null | undefined): number | null {
  const m = (formato ?? "").match(/(\d+(?:[.,]\d+)?)\s*(?:'|’|´|min)/i);
  return m ? Number(m[1].replace(",", ".")) : null;
}

/** Las clases empiezan a en punto, y cuarto, y media y menos cuarto. */
const INICIOS = [0, 15, 30, 45];

/**
 * Horario de cada bloque según los minutos de los anteriores: "05-20-35-50" = a qué minuto empieza
 * en una clase de :00, :15, :30 y :45. Si un bloque anterior no tiene minutos, se usa lo escrito a mano.
 */
export function calcularHorarios(bloques: Bloque[]): Map<string, { texto: string; auto: boolean }> {
  const res = new Map<string, { texto: string; auto: boolean }>();
  let t: number | null = 0;
  for (const b of [...bloques].sort((a, x) => a.orden - x.orden)) {
    if (t === null) res.set(b.id, { texto: b.timing ?? "", auto: false });
    else res.set(b.id, { texto: INICIOS.map((i) => String(Math.round(i + t!) % 60).padStart(2, "0")).join("-"), auto: true });
    const dur = minutosDe(b.formato);
    t = t === null || dur === null ? null : t + dur;
  }
  return res;
}

async function ins<T>(tabla: string, filas: object[]): Promise<T[]> {
  if (!filas.length) return [];
  const { data, error } = await supabase.from(tabla).insert(filas).select();
  if (error) throw new Error(`${tabla}: ${error.message}`);
  return data as T[];
}

/** Crea la ficha de un modelo para un mes a partir del plan. */
export async function generarFicha(modeloId: string, mes: number, huecos: Hueco[], celdas: Celda[],
  estructura: string | null, conditioning: string | null, tuning: string | null, ejercicios: Ejercicio[]) {
  const orden = [...huecos].sort((a, b) => a.orden - b.orden);
  const partes = leerEstructura(estructura, orden.length);
  // Foam roller, calentamiento en dos bloques (estático y dinámico), Potència / Bloc 1 / Bloc 2 y el acondicionamiento.
  const bloques = await ins<Bloque>("bloques", [
    { modelo_id: modeloId, mes, nombre: "Foam roller", orden: 0, formato: "5'", timing: null, texto_libre: "" },
    { modelo_id: modeloId, mes, nombre: "Warm Up estàtic", orden: 1, formato: "5'", timing: null, texto_libre: null },
    { modelo_id: modeloId, mes, nombre: "Warm Up dinàmic", orden: 2, formato: "5'", timing: null, texto_libre: null },
    ...partes.map((p, i) => ({ modelo_id: modeloId, mes, nombre: p.nombre, orden: i + 3, formato: p.formato, timing: null, texto_libre: null })),
    { modelo_id: modeloId, mes, nombre: "Acondicionament", orden: partes.length + 3, formato: "5'", timing: null, texto_libre: null },
    { modelo_id: modeloId, mes, nombre: "Tuning", orden: partes.length + 4, formato: "3'", timing: null, texto_libre: null },
  ]);
  bloques.sort((a, b) => a.orden - b.orden);
  let k = 0;
  const lineas: object[] = [];
  partes.forEach((p, i) => {
    for (let j = 0; j < p.cuantos; j++, k++) {
      const h = orden[k];
      const c = celdas.find((x) => x.hueco_id === h.id && x.mes === mes);
      lineas.push({ bloque_id: bloques[i + 3].id, hueco_id: h.id, orden: j, ejercicio_id: c?.ejercicio_id ?? null,
        texto: c?.ejercicio_id ? null : c?.texto ?? null, semanas: ["", "", "", ""], marcas: c?.marcas ?? [] });
    }
  });
  // Todas las filas con las mismas columnas: si falta una, la base de datos la recibe como null.
  lineas.push(...lineasAcond(bloques[bloques.length - 2].id, conditioning, null, ejercicios));
  lineas.push(...lineasAcond(bloques[bloques.length - 1].id, null, tuning, ejercicios));
  for (const w of [bloques[1], bloques[2]]) {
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

/** Líneas del bloque Acondicionament a partir del Conditioning y Tuning del plan (primero conditioning, luego tuning). */
export function lineasAcond(bloqueId: string, conditioning: string | null, tuning: string | null, ejercicios: Ejercicio[]) {
  const items = [
    ...leerAcond(conditioning, "Conditioning").map((it) => ({ it, semanas: it.campos.slice(0, 3), prog: null as string | null })),
    ...leerAcond(tuning, "Tuning").map((it) => ({ it, semanas: [it.campos[0] ?? ""], prog: it.campos[1] ?? "" })),
  ];
  return items.map(({ it, semanas, prog }, j) => {
    const ej = ejercicios.find((e) => e.nombre.toLowerCase() === it.nombre.toLowerCase());
    return { bloque_id: bloqueId, hueco_id: null, orden: j, ejercicio_id: ej?.id ?? null, texto: ej ? null : it.nombre,
      prog_reg: prog, semanas, marcas: [] as string[] };
  });
}
