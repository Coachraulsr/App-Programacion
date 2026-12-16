"use client";
import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import type { Centro } from "./tipos";

export function useCentro() {
  const [session, setSession] = useState<Session | null>(null);
  const [centro, setCentro] = useState<Centro | null>(null);
  const [cargando, setCargando] = useState(true);

  const cargarCentro = useCallback(async (s: Session | null) => {
    if (!s) { setCentro(null); setCargando(false); return; }
    // Si alguien me ha invitado a un centro, me une a él (si el SQL del equipo no está, no pasa nada).
    await supabase.rpc("aceptar_invitaciones").then(() => null, () => null);
    const { data } = await supabase
      .from("miembros")
      .select("rol, centros(id, nombre)")
      .eq("usuario_id", s.user.id)
      .limit(1)
      .maybeSingle();
    const c = data?.centros as unknown as { id: string; nombre: string } | null;
    setCentro(c ? { id: c.id, nombre: c.nombre, rol: data!.rol } : null);
    setCargando(false);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); cargarCentro(data.session); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); cargarCentro(s); });
    return () => sub.subscription.unsubscribe();
  }, [cargarCentro]);

  return { session, centro, cargando, recargar: () => cargarCentro(session) };
}
