"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { escucharGuardado, supabase } from "@/lib/supabase";
import { useCentro } from "@/lib/useCentro";
import type { Centro } from "@/lib/tipos";
import { importarCalentamiento, importarDatosHma } from "@/lib/importarHma";

export default function Shell({ children }: { children: (centro: Centro) => ReactNode }) {
  const { session, centro, cargando, recargar } = useCentro();
  const revisado = useRef(false);

  // Centros con los datos de HMA: si falta el calentamiento, se carga solo una vez.
  useEffect(() => {
    if (!centro || centro.rol === "entrenador" || revisado.current) return;
    revisado.current = true;
    (async () => {
      const { data } = await supabase.from("patrones").select("nombre, grupo").eq("centro_id", centro.id);
      const esHma = data?.some((p) => p.nombre === "Rem horitzontal bi");
      const tieneCal = data?.some((p) => p.grupo === "Calentamiento");
      if (esHma && !tieneCal) await importarCalentamiento(centro.id);
    })();
  }, [centro]);

  if (cargando) return <p className="p-8 text-sm text-slate-500">Cargando…</p>;
  if (!session) return <Login />;
  if (!centro) return <AltaCentro onHecho={recargar} />;

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-center gap-6 border-b border-slate-200 bg-white px-6 py-3 print:hidden">
        <Link href="/" className="font-semibold">{centro.nombre}</Link>
        <nav className="flex gap-4 text-sm text-slate-600">
          <Link href="/sesiones" className="hover:text-slate-900">Sesiones</Link>
          <Link href="/" className="hover:text-slate-900">Planes</Link>
          <Link href="/biblioteca" className="hover:text-slate-900">Biblioteca</Link>
          <Link href="/sala" className="hover:text-slate-900">Sala</Link>
        </nav>
        <IndicadorGuardado />
        <button className="text-sm text-slate-500 hover:text-slate-900" onClick={() => supabase.auth.signOut()}>
          Salir
        </button>
      </header>
      <main className="flex-1 p-6 print:p-0">{children(centro)}</main>
    </div>
  );
}

function Login() {
  const [modo, setModo] = useState<"entrar" | "registro">("entrar");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true); setMsg(null);
    const { error, data } = modo === "entrar"
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password });
    setOcupado(false);
    if (error) setMsg(traducirError(error.message));
    else if (modo === "registro" && !data.session) setMsg("Te hemos enviado un correo para confirmar la cuenta. Ábrelo y vuelve aquí para entrar.");
  }

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <form onSubmit={enviar} className="w-full max-w-sm space-y-4 rounded-xl bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold">Programación de entrenamientos</h1>
        <div className="flex gap-2 text-sm">
          <button type="button" onClick={() => setModo("entrar")} className={modo === "entrar" ? "font-semibold" : "text-slate-500"}>Entrar</button>
          <span className="text-slate-300">|</span>
          <button type="button" onClick={() => setModo("registro")} className={modo === "registro" ? "font-semibold" : "text-slate-500"}>Crear cuenta</button>
        </div>
        <input className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" type="password" placeholder="Contraseña (mín. 6 caracteres)" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
        <button className="boton w-full" disabled={ocupado}>{modo === "entrar" ? "Entrar" : "Crear cuenta"}</button>
        {msg && <p className="text-sm text-slate-600">{msg}</p>}
      </form>
    </div>
  );
}

function traducirError(m: string) {
  if (m.includes("Invalid login")) return "Email o contraseña incorrectos.";
  if (m.includes("Email not confirmed")) return "Falta confirmar el email: revisa tu correo.";
  if (m.includes("already registered")) return "Ese email ya tiene cuenta. Usa Entrar.";
  return m;
}

function AltaCentro({ onHecho }: { onHecho: () => void }) {
  const [nombre, setNombre] = useState("Human Movement Athletics");
  const [importar, setImportar] = useState(true);
  const [estado, setEstado] = useState<string | null>(null);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setEstado("Creando centro…");
    const { data: centroId, error } = await supabase.rpc("crear_centro", { nombre_centro: nombre });
    if (error) { setEstado("Error: " + error.message); return; }
    if (importar) {
      try { await importarDatosHma(centroId as string, setEstado); }
      catch (err) { setEstado("Error al importar: " + (err as Error).message); return; }
    }
    onHecho();
  }

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <form onSubmit={crear} className="w-full max-w-md space-y-4 rounded-xl bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold">Crea tu centro</h1>
        <input className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={importar} onChange={(e) => setImportar(e.target.checked)} className="mt-1" />
          <span>Importar los datos de HMA: biblioteca de ejercicios y plan SET-DES 2026 (modelos A, B y C).</span>
        </label>
        <button className="boton w-full" disabled={!!estado && !estado.startsWith("Error")}>Crear</button>
        {estado && <p className="text-sm text-slate-600">{estado}</p>}
      </form>
    </div>
  );
}

/** Aviso discreto de guardado automático: «Guardando…», «Guardado ✓» o error. */
function IndicadorGuardado() {
  const [estado, setEstado] = useState<"guardando" | "guardado" | "error" | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const quitar = escucharGuardado((e) => {
      setEstado(e); clearTimeout(t);
      if (e === "guardado") t = setTimeout(() => setEstado(null), 2500);
    });
    return () => { quitar(); clearTimeout(t); };
  }, []);
  return (
    <span className={`ml-auto text-xs transition-opacity ${estado ? "opacity-100" : "opacity-0"} ${estado === "error" ? "text-red-600" : "text-slate-400"}`}>
      {estado === "guardando" ? "Guardando…" : estado === "error" ? "No se ha podido guardar" : "Guardado ✓"}
    </span>
  );
}
