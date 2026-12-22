import type { Ejercicio, Patron } from "./tipos";
import { normalizar } from "./videos";

/** Nombre de la categoría de potencia que no es medball ni salto (push press, swing, clean…). */
export const POTENCIA_ALTERNATIVA = "Potència alternativa";

// Palabras que no dicen nada del patrón (material, unión…): no cuentan al comparar nombres.
const VACIAS = new Set(["kb", "db", "bb", "mb", "kettlebell", "dumbbell", "barbell", "band", "banded", "cable", "with", "w", "to",
  "the", "and", "de", "con", "a", "y", "i", "on", "in", "from", "x", "hold", "iso", "isometric", "tempo", "pause", "hma"]);
const palabras = (t: string) => normalizar(t).split(" ").filter((p) => p && !VACIAS.has(p));

function parecido(a: string[], b: string[]) {
  const A = new Set(a), B = new Set(b);
  if (!A.size || !B.size) return 0;
  let c = 0; A.forEach((p) => { if (B.has(p)) c++; });
  return c / (A.size + B.size - c);
}

const UNI = /\b(uni|unilateral|single|sl|1 ?leg|one ?leg|1 ?arm|one ?arm|sa|alternate|alternating|alt|offset|pistol|1 ?cama|1 ?ma|una cama|una ma|manuella|politja|landmine|hk|half kneeling|ssq)\b/;
const ASIM = /\b(split|lunge|lunges|bulgarian|rfess?|rfe|ffe|rear foot|staggered|kickstand|b ?stance|step back|reverse lunge|asimetric|asimetrico)\b/;
const LATERAL = /\b(lateral|lat|side|skater|cossack|rotational|rotation|rot|45|90|zig ?zag)\b/;
// Palabras que solo cambian la variante (uni/bi, lateral…): no cuentan para decir «es el mismo ejercicio».
const MODIFICADORES = new Set(["uni", "unilateral", "single", "sl", "leg", "arm", "one", "1", "2", "alternate", "alternating", "alt",
  "offset", "cama", "ma", "mans", "una", "lateral", "lat", "side", "rotational", "rotation", "rot", "45", "90", "staggered",
  "split", "kickstand", "asimetric", "bilateral", "bi"]);
/** Firma de variante: dos nombres solo se consideran el mismo ejercicio si tienen la misma. */
const firma = (n: string) => `${UNI.test(n) ? "u" : ""}${ASIM.test(n) ? "a" : ""}${LATERAL.test(n) ? "l" : ""}`;

/** Familia y variante por palabras clave. Devuelve nombres de patrón candidatos, del más concreto al más general. */
function porPalabras(n: string): { candidatos: string[]; clave: string } | null {
  const uni = UNI.test(n), lat = LATERAL.test(n), asim = ASIM.test(n);
  const r = (clave: string, ...candidatos: string[]) => ({ clave, candidatos });
  let m: RegExpMatchArray | null;
  // Tuning y Conditioning
  if ((m = n.match(/\b(curl|curls|biceps?)\b/))) return r(m[0], "Bíceps");
  if ((m = n.match(/\b(triceps?|pushdown|skull ?crusher|kickback)\b/))) return r(m[0], "Tríceps");
  if ((m = n.match(/\b(air ?bike|assault bike|echo bike|bike)\b/))) return r(m[0], "Airbike");
  if ((m = n.match(/\b(sled|trineu|prowler)\b/))) return r(m[0], "Trineu");
  // Potencia
  if ((m = n.match(/\b(swing|swings|clean|cleans|snatch|push press|push jerk|jerk|high pull|thruster)\b/))) return r(m[0], POTENCIA_ALTERNATIVA);
  if ((m = n.match(/\b(medball|med ball|slam|slams|toss|throw|throws|chest pass|scoop)\b/)))
    return r(m[0], lat ? "Medball lateral" : /\b(chest|overhead|slam|vertical|lineal|linear|front)\b/.test(n) ? "Medball lineal" : "Medball variant", "Medball variant");
  if ((m = n.match(/\b(jump|jumps|bound|bounds|hop|hops|pogo|pogos|depth|cmj|landing|landings|skip|skips|leap)\b/)))
    return r(m[0], lat ? "Salt lateral" : /\b(vertical|cmj|pogo|pogos|tuck|box jump|squat jump|depth)\b/.test(n) ? "Salt vertical" : "Salt variant", "Salt variant");
  // Core
  if ((m = n.match(/\b(pallof|press out|chop|chops|anti ?rotation|renegade|landmine rotation)\b/))) return r(m[0], "Anti rotació");
  if ((m = n.match(/\b(carry|carries|suitcase|farmer|waiter|copenhagen|side plank|lateral plank|planxa lateral)\b/))) return r(m[0], "Anti flexió lateral");
  if ((m = n.match(/\b(plank|planxa|dead ?bug|body ?saw|rollout|roll out|ab wheel|hollow|stir the pot|bird ?dog)\b/)))
    return r(m[0], uni || /\b(dead ?bug|bird ?dog|march)\b/.test(n) ? "Anti extensió uni" : "Anti extensió bi", "Anti extensió bi");
  // Tracción
  if ((m = n.match(/\b(pull ?up|pull ?ups|chin ?up|chin ?ups|chins|pulldown|pull ?down|lat pull|pullover)\b/))) return r(m[0], uni ? "Rem vertical uni" : "Rem vertical bi", "Rem vertical bi");
  if ((m = n.match(/\b(row|rows|rem|face pull|inverted)\b/)) && /\bvertical\b/.test(n)) return r(m[0], uni ? "Rem vertical uni" : "Rem vertical bi", "Rem vertical bi");
  if ((m = n.match(/\b(row|rows|rem|face pull|inverted)\b/))) return r(m[0], uni ? "Rem horitzontal uni" : "Rem horitzontal bi", "Rem horitzontal bi");
  // Cadera (antes que rodilla: «single leg deadlift», «hip lift»)
  if ((m = n.match(/\b(hip thrust|glute bridge|bridge|hip lift|pont)\b/))) return r(m[0], uni ? "Bridge uni" : "Bridge bi", "Bridge bi");
  if ((m = n.match(/\b(deadlift|deadlifts|dl|rdl|sldl|hinge|good morning|pes mort)\b/)))
    return r(m[0], asim ? "Hinge asimètric" : uni ? "Hinge uni" : "Hinge bi", "Hinge bi");
  // Rodilla
  if ((m = n.match(/\b(squat|squats|sentadilla|lunge|lunges|split|step ?up|step ?ups|step ?down|pistol|leg press|wall sit|cossack|bulgarian|rfess?)\b/)))
    return r(m[0], lat ? "Genoll lateral" : asim ? "Genoll asimètric" : uni ? "Genoll uni" : "Genoll bi", "Genoll bi");
  // Empuje
  if ((m = n.match(/\b(overhead|ohp|military|z press|arnold|landmine press|press vertical|half kneeling press|hk press)\b/))) return r(m[0], uni ? "Press vertical uni" : "Press vertical bi", "Press vertical bi");
  if ((m = n.match(/\b(push ?up|push ?ups|flexion|flexions|bench|banca|floor press|dip|dips|press)\b/))) return r(m[0], uni ? "Press horitzontal uni" : "Press horitzontal bi", "Press horitzontal bi");
  // Correctivo
  if ((m = n.match(/\b(calf|calves|ankle|tibialis|turmell|heel)\b/))) return r(m[0], "Turmell");
  if ((m = n.match(/\b(ytw|external rotation|shoulder|espatlla|scapular|wall slide)\b/))) return r(m[0], "Espatlla");
  if ((m = n.match(/\b(adductor|adductors|90 90|maluc|hip)\b/))) return r(m[0], "Maluc");
  if ((m = n.match(/\b(run|running|sprint|sprints)\b/))) return r(m[0], "Run");
  return null;
}

export type Estimacion = { patronId: string; motivo: string };

/**
 * Estima el patrón de un ejercicio por su nombre: primero busca el ejercicio más parecido de la biblioteca
 * (si se parece mucho, copia su patrón); si no, usa palabras clave; y si tampoco, el parecido más flojo.
 */
export function estimarPatron(nombre: string, ejercicios: Ejercicio[], patrones: Patron[]): Estimacion | null {
  const n = normalizar(nombre);
  const nucleo = palabras(nombre).filter((p) => !MODIFICADORES.has(p));
  const miFirma = firma(n);
  let mejor: Ejercicio | null = null, nota = 0;
  for (const e of ejercicios) {
    if (!e.patron_id || normalizar(e.nombre) === n) continue;
    const otro = normalizar(e.nombre);
    // Mismo ejercicio con otra variante (p. ej. «Pes mort» y «Pes mort 1 cama») no vale como referencia.
    const p = parecido(nucleo, palabras(e.nombre).filter((x) => !MODIFICADORES.has(x))) * (firma(otro) === miFirma ? 1 : 0.6);
    if (p > nota) { nota = p; mejor = e; }
  }
  const como = (e: Ejercicio) => ({ patronId: e.patron_id!, motivo: `como «${e.nombre}»` });
  const pk = porPalabras(n);
  const porNombre = new Map(patrones.map((p) => [normalizar(p.nombre), p.id]));
  const porClave = () => {
    for (const c of pk?.candidatos ?? []) {
      const id = porNombre.get(normalizar(c));
      if (id) return { patronId: id, motivo: `por «${pk!.clave}»` };
    }
    return null;
  };
  // La categoría «Potència alternativa» es nueva y la biblioteca aún no tiene ejemplos: manda la palabra clave.
  if (pk?.candidatos[0] === POTENCIA_ALTERNATIVA) { const r = porClave(); if (r) return r; }
  // 1) Casi el mismo nombre que uno de la biblioteca.
  if (mejor && nota >= 0.75) return como(mejor);
  // 2) Palabras clave (squat, row…).
  { const r = porClave(); if (r) return r; }
  // 3) El más parecido de la biblioteca, si se parece algo.
  if (mejor && nota >= 0.4) return como(mejor);
  return null;
}
