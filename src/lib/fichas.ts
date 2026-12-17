import { supabase } from "./supabase";
import type { Bloque, Celda, Ejercicio, Hueco, Linea } from "./tipos";
import { leerAcond } from "./acond";
import { FORMATO_GRUPOS, type FormatoPlan } from "./formato";

/**
 * "3-3-3" → [3,3,3] ejercicios por parte; "2-3-14'" → potencia 2, bloque 1 3, bloque 2 AMGRAP 14' con el resto.
 * Nombres y minutos de cada parte: los del formato del plan (por defecto Potència 5', Bloc 1 12', Bloc 2 14').
 */
export function leerEstructura(estructura: string | null | undefined, total: number, partesFormato = FORMATO_GRUPOS.partes) {
  const trozos = (estructura ?? "").split(/[-_]/).map((p) => p.trim()).filter(Boolean);
  const nums = trozos.map((t) => (/^\d+$/.test(t) ? Number(t) : null));
  const def = [2, 3];
  let quedan = total;
  return partesFormato.map((p, i) => {
    const ultima = i === partesFormato.length - 1;
    const cuantos = ultima ? quedan : Math.min(nums[i] ?? def[i] ?? 3, quedan);
    quedan -= cuantos;
    const amgrap = ultima && (trozos[i] ?? "").includes("'") ? trozos[i] : null;
    const min = p.minutos != null ? `${p.minutos}'` : null;
    const formato = amgrap ? `AMGRAP ${amgrap}` : partesFormato === FORMATO_GRUPOS.partes ? `3 series · ${min}` : min;
    return { nombre: p.nombre, cuantos, formato, timing: null };
  });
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
export function calcularHorarios(bloques: Bloque[], inicios = INICIOS): Map<string, { texto: string; auto: boolean }> {
  const res = new Map<string, { texto: string; auto: boolean }>();
  let t: number | null = 0;
  for (const b of [...bloques].sort((a, x) => a.orden - x.orden)) {
    if (t === null) res.set(b.id, { texto: b.timing ?? "", auto: false });
    else res.set(b.id, { texto: inicios.map((i) => String(Math.round(i + t!) % 60).padStart(2, "0")).join("-"), auto: true });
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

/** Crea la sesión de un modelo para un periodo a partir del plan y de su formato. */
export async function generarFicha(modeloId: string, mes: number, huecos: Hueco[], celdas: Celda[],
  estructura: string | null, conditioning: string | null, tuning: string | null, ejercicios: Ejercicio[], formato: FormatoPlan = FORMATO_GRUPOS) {
  const orden = [...huecos].sort((a, b) => a.orden - b.orden);
  const partes = leerEstructura(estructura, orden.length, formato.partes);
  const ncol = Math.max(1, formato.columnas.length);
  const min = (m: number | null) => (m != null ? `${m}'` : null);
  const filas = [
    ...formato.antes.map((t) => ({ nombre: t.nombre, tipo: t.tipo, formato: min(t.minutos) })),
    ...partes.map((p) => ({ nombre: p.nombre, tipo: "entreno", formato: p.formato })),
    ...formato.despues.map((t) => ({ nombre: t.nombre, tipo: t.tipo, formato: min(t.minutos) })),
  ];
  const filasBloque = filas.map((f, i) => ({
    modelo_id: modeloId, mes, nombre: f.nombre, orden: i, formato: f.formato, timing: null, num_semanas: ncol,
    texto_libre: f.tipo === "foam" || f.tipo === "texto" ? "" : null, tipo: f.tipo,
  }));
  // Si aún no está el SQL del formato (columna «tipo»), se crean sin tipo: se deduce del nombre como antes.
  const bloques = await ins<Bloque>("bloques", filasBloque).catch((e: Error) => {
    if (!/tipo/.test(e.message)) throw e;
    return ins<Bloque>("bloques", filasBloque.map(({ tipo: _t, ...r }) => { void _t; return r; }));
  });
  bloques.forEach((b) => { b.tipo ??= filasBloque[b.orden]?.tipo; });
  bloques.sort((a, b) => a.orden - b.orden);
  const n0 = formato.antes.length;
  let k = 0;
  const lineas: object[] = [];
  partes.forEach((p, i) => {
    for (let j = 0; j < p.cuantos; j++, k++) {
      const h = orden[k];
      const c = celdas.find((x) => x.hueco_id === h.id && x.mes === mes);
      lineas.push({ bloque_id: bloques[n0 + i].id, hueco_id: h.id, orden: j, ejercicio_id: c?.ejercicio_id ?? null,
        texto: c?.ejercicio_id ? null : c?.texto ?? null, semanas: Array(ncol).fill(""), marcas: c?.marcas ?? [] });
    }
  });
  // Todas las filas con las mismas columnas: si falta una, la base de datos la recibe como null.
  const condB = bloques.find((b) => b.tipo === "conditioning");
  const tunB = bloques.find((b) => b.tipo === "tuning");
  if (formato.acond && condB) lineas.push(...lineasAcond(condB.id, conditioning, tunB ? null : tuning, ejercicios));
  if (formato.acond && tunB) lineas.push(...lineasAcond(tunB.id, null, tuning, ejercicios));
  for (const w of bloques.filter((b) => b.tipo?.startsWith("calentamiento"))) {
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
