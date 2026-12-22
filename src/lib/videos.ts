import type { Ejercicio } from "./tipos";

/** Texto comparable: sin acentos, minúsculas, solo letras y números separados por un espacio. */
export const normalizar = (t: string) =>
  t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Título del vídeo sin la coletilla del canal («Goblet Squat | HMA» → «Goblet Squat»). */
export const tituloLimpio = (t: string) => t.split(/\s[|·•–—-]\s|#/)[0].trim();

const palabras = (t: string) => new Set(normalizar(t).split(" ").filter(Boolean));

/** Parecido entre dos textos, de 0 a 1 (palabras en común sobre palabras totales). */
function parecido(a: string, b: string) {
  const A = palabras(a), B = palabras(b);
  if (!A.size || !B.size) return 0;
  let comunes = 0;
  A.forEach((p) => { if (B.has(p)) comunes++; });
  return comunes / (A.size + B.size - comunes);
}

export type Propuesta = {
  video: { id: string; titulo: string; url: string };
  /** Nombre limpio del vídeo (sin «| HMA», «#shorts»…), el que se usará al renombrar o crear. */
  nombre: string;
  ejercicio: Ejercicio | null;
  /** «seguro»: coincide por nombre · «ya»: ya enlazado pero con otro nombre · «sugerido»: parecido · «nada». */
  tipo: "seguro" | "ya" | "sugerido" | "nada";
  parecido: number;
};

/**
 * Para cada vídeo busca el ejercicio que mejor encaja. Los vídeos ya enlazados solo salen si el ejercicio
 * se llama distinto que el vídeo (para poder ponerle el nombre de YouTube).
 */
export function proponerEnlaces(videos: { id: string; titulo: string; url: string }[], ejercicios: Ejercicio[]): Propuesta[] {
  const porVideo = new Map(ejercicios.filter((e) => e.video_url).map((e) => [idVideo(e.video_url!), e]));
  const porNombre = new Map(ejercicios.map((e) => [normalizar(e.nombre), e]));
  const res: Propuesta[] = [];
  for (const v of videos) {
    const nombre = tituloLimpio(v.titulo) || v.titulo.trim();
    const ya = porVideo.get(v.id);
    if (ya) {
      if (ya.nombre.trim() !== nombre) res.push({ video: v, nombre, ejercicio: ya, tipo: "ya", parecido: 1 });
      continue;
    }
    const exacto = porNombre.get(normalizar(nombre)) ?? porNombre.get(normalizar(v.titulo));
    if (exacto && !exacto.video_url) { res.push({ video: v, nombre, ejercicio: exacto, tipo: "seguro", parecido: 1 }); continue; }
    // Ya hay un ejercicio con este nombre pero tiene otro vídeo: no se sugiere nada (se decide a mano).
    if (exacto) { res.push({ video: v, nombre, ejercicio: null, tipo: "nada", parecido: 0 }); continue; }
    let mejor: Ejercicio | null = null, nota = 0;
    for (const e of ejercicios) {
      if (e.video_url) continue;
      const n = parecido(nombre, e.nombre);
      if (n > nota) { nota = n; mejor = e; }
    }
    res.push(nota >= 0.34 ? { video: v, nombre, ejercicio: mejor, tipo: "sugerido", parecido: nota }
      : { video: v, nombre, ejercicio: null, tipo: "nada", parecido: nota });
  }
  const orden = { seguro: 0, ya: 1, sugerido: 2, nada: 3 };
  return res.sort((a, b) => orden[a.tipo] - orden[b.tipo] || b.parecido - a.parecido);
}

/** Id de un vídeo de YouTube a partir de su enlace (youtu.be/…, watch?v=…, shorts/…). */
export function idVideo(url: string) {
  const m = url.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/);
  return m ? m[1] : url;
}
