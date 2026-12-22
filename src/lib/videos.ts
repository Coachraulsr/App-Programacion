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

export type Propuesta = { video: { id: string; titulo: string; url: string }; ejercicio: Ejercicio | null; seguro: boolean; parecido: number };

/**
 * Para cada vídeo busca el ejercicio que mejor encaja. «Seguro» = el título (limpio) es exactamente el nombre
 * del ejercicio; el resto son sugerencias para revisar a mano. Los vídeos ya enlazados no se proponen.
 */
export function proponerEnlaces(videos: { id: string; titulo: string; url: string }[], ejercicios: Ejercicio[]): Propuesta[] {
  const yaUsados = new Set(ejercicios.map((e) => e.video_url).filter(Boolean).map((u) => idVideo(u!)));
  const porNombre = new Map(ejercicios.map((e) => [normalizar(e.nombre), e]));
  return videos.filter((v) => !yaUsados.has(v.id)).map((v) => {
    const limpio = tituloLimpio(v.titulo);
    const exacto = porNombre.get(normalizar(limpio)) ?? porNombre.get(normalizar(v.titulo));
    if (exacto) return { video: v, ejercicio: exacto.video_url ? null : exacto, seguro: !exacto.video_url, parecido: 1 };
    let mejor: Ejercicio | null = null, nota = 0;
    for (const e of ejercicios) {
      if (e.video_url) continue;
      const n = parecido(limpio, e.nombre);
      if (n > nota) { nota = n; mejor = e; }
    }
    return { video: v, ejercicio: nota >= 0.34 ? mejor : null, seguro: false, parecido: nota };
  }).sort((a, b) => Number(b.seguro) - Number(a.seguro) || b.parecido - a.parecido);
}

/** Id de un vídeo de YouTube a partir de su enlace (youtu.be/…, watch?v=…, shorts/…). */
export function idVideo(url: string) {
  const m = url.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/);
  return m ? m[1] : url;
}
