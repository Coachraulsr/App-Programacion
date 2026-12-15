import type { Elemento } from "@/components/PlanoSala";

/** Estructura del centro: en el plano de una sesión no se mueve, siempre sale tal como está en Sala. */
export const ESTRUCTURA_SALA = ["Zona", "No usable", "Escaleras", "Puerta", "Ventana", "Rack", "Polea"];
export const esEstructura = (e: Elemento) => ESTRUCTURA_SALA.includes(e.tipo);

/** Plano de una sesión: la estructura del plano base + el material colocado en la sesión. */
export function planoDeSesion(base: Elemento[], sesion: Elemento[] | null | undefined): Elemento[] {
  return [...base.filter(esEstructura), ...(sesion ?? base).filter((e) => !esEstructura(e))];
}
