/** Prog-reg: el texto puede empezar por «Prog:» (progresión) o «Reg:» (regresión). */
export type TipoProgReg = "prog" | "reg" | null;

export function leerProgReg(t: string | null | undefined): { tipo: TipoProgReg; texto: string } {
  const m = (t ?? "").match(/^\s*(prog|reg)[a-zó]*\s*[:·.-]\s*/i);
  if (!m) return { tipo: null, texto: t ?? "" };
  return { tipo: m[1].toLowerCase() === "prog" ? "prog" : "reg", texto: (t ?? "").slice(m[0].length) };
}

export function escribirProgReg(tipo: TipoProgReg, texto: string) {
  if (!tipo) return texto;
  return `${tipo === "prog" ? "Prog" : "Reg"}: ${texto.replace(/^\s+/, "")}`;
}
