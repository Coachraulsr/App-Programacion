/** Clasificación del calentamiento: fase (estático / dinámico) y estructura (cadera, hombro, tobillo…). */
export type PatronCal = { id: string; nombre: string };

const quitarAcentos = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Patrones de movilidad y activación = estático; el resto (dinámico, coordinación, juegos…) = dinámico. */
export function faseDePatron(nombre: string): "estatico" | "dinamico" {
  return /^(mobilitat|movilidad|activacio|activacion|respiracio|respiracion|control)/.test(quitarAcentos(nombre)) ? "estatico" : "dinamico";
}

/** Fase que pide un bloque por su nombre ("Warm Up estàtic", "Warm Up dinàmic"); null = el calentamiento entero. */
export function faseDeBloque(nombre: string): "estatico" | "dinamico" | null {
  const n = quitarAcentos(nombre);
  if (/dinam/.test(n)) return "dinamico";
  if (/estat|static/.test(n)) return "estatico";
  return null;
}

const ESTRUCTURAS: [string, RegExp][] = [
  ["Cadera", /maluc|cadera|hip/],
  ["Hombro", /espatlla|hombro|shoulder|torac|toracic|thorac/],
  ["Tobillo", /turmell|tobillo|ankle/],
  ["Columna", /columna|spine|core/],
];

/** Estructura de un patrón de calentamiento; si no tiene (p. ej. Coordinació), su propio nombre. */
export function estructuraDePatron(nombre: string) {
  const n = quitarAcentos(nombre);
  return ESTRUCTURAS.find(([, re]) => re.test(n))?.[0] ?? nombre;
}
