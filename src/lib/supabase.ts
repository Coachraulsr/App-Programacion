import { createClient } from "@supabase/supabase-js";

// La URL y la publishable key son públicas (viajan al navegador igualmente).
// Las variables de entorno permiten apuntar a otro proyecto sin tocar el código.
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://undjaslgiwttvqoztkfz.supabase.co";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY || "sb_publishable_m9s9-xNKFpw9kbNH9IsVww_ZYRJUJh6";

/**
 * Estado de guardado para el indicador «Guardando… / Guardado»: cuenta las escrituras en curso
 * (todo lo que no es una lectura) y avisa a quien escuche.
 */
type Estado = "guardando" | "guardado" | "error";
const oyentes = new Set<(e: Estado) => void>();
let pendientes = 0;
export function escucharGuardado(fn: (e: Estado) => void) { oyentes.add(fn); return () => { oyentes.delete(fn); }; }
const avisar = (e: Estado) => oyentes.forEach((fn) => fn(e));

const fetchConEstado: typeof fetch = async (entrada, init) => {
  const metodo = (init?.method ?? "GET").toUpperCase();
  const url = typeof entrada === "string" ? entrada : entrada instanceof Request ? entrada.url : String(entrada);
  const escritura = metodo !== "GET" && metodo !== "HEAD" && url.includes("/rest/v1/");
  if (!escritura) return fetch(entrada, init);
  pendientes++; avisar("guardando");
  try {
    const r = await fetch(entrada, init);
    pendientes--;
    if (!r.ok) avisar("error"); else if (!pendientes) avisar("guardado");
    return r;
  } catch (e) { pendientes--; avisar("error"); throw e; }
};

/**
 * Enlaces de los correos de Supabase (invitación o recuperar contraseña): llegan con #...type=invite.
 * Se mira antes de crear el cliente, porque el cliente lee el enlace y lo borra de la barra.
 * Queda apuntado hasta que la persona crea su contraseña.
 */
export const CLAVE_CREAR_CONTRASENA = "hma-crear-contrasena";
export const CLAVE_ERROR_ENLACE = "hma-error-enlace";
if (typeof window !== "undefined") {
  const h = new URLSearchParams(window.location.hash.slice(1));
  const tipo = h.get("type");
  if (h.get("access_token") && (tipo === "invite" || tipo === "recovery")) sessionStorage.setItem(CLAVE_CREAR_CONTRASENA, "1");
  const err = h.get("error_description") || h.get("error");
  if (err) {
    sessionStorage.setItem(CLAVE_ERROR_ENLACE, /expired|invalid/i.test(err)
      ? "El enlace del correo ha caducado o ya se usó. Pide al responsable del centro que te envíe otro."
      : err.replace(/\+/g, " "));
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }
}

export const supabase = createClient(URL, KEY, { global: { fetch: fetchConEstado } });
