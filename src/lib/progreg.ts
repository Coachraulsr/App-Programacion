/**
 * Prog-reg: una progresión y/o una regresión por ejercicio.
 * Se guarda en lineas.prog_reg como «Prog: …» y «Reg: …» en líneas separadas.
 * Un texto antiguo sin etiqueta se trata como progresión.
 */
export type ProgReg = { prog: string; reg: string };

const ETIQ = /^\s*(prog|reg)[a-zó]*\s*[:·.-]\s*/i;

export function leerProgReg(t: string | null | undefined): ProgReg {
  const res: ProgReg = { prog: "", reg: "" };
  for (const linea of (t ?? "").split("\n")) {
    const m = linea.match(ETIQ);
    if (!m) { if (linea.trim()) res.prog = [res.prog, linea.trim()].filter(Boolean).join(" "); continue; }
    const k = m[1].toLowerCase() === "prog" ? "prog" : "reg";
    res[k] = linea.slice(m[0].length);
  }
  return res;
}

export function escribirProgReg(pr: ProgReg): string | null {
  const t = [pr.prog.trim() ? `Prog: ${pr.prog.replace(/^\s+/, "")}` : "", pr.reg.trim() ? `Reg: ${pr.reg.replace(/^\s+/, "")}` : ""]
    .filter(Boolean).join("\n");
  return t || null;
}
