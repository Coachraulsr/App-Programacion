"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CLAVE_CREAR_CONTRASENA, CLAVE_ERROR_ENLACE, escucharGuardado, supabase } from "@/lib/supabase";
import { useCentro } from "@/lib/useCentro";
import type { Centro } from "@/lib/tipos";
import { importarCalentamiento, importarDatosHma } from "@/lib/importarHma";

export default function Shell({ children }: { children: (centro: Centro) => ReactNode }) {
  const { session, centro, cargando, recargar } = useCentro();
  const revisado = useRef(false);
  // Enlace del correo (invitación o recuperar contraseña) con ?token_hash=…&type=…: no se usa hasta
  // que la persona pulsa «Continuar», así los filtros de correo que abren enlaces no lo gastan.
  const [enlace, setEnlace] = useState<{ token_hash: string; type: "invite" | "recovery" } | null>(() => {
    if (typeof window === "undefined") return null;
    const q = new URLSearchParams(window.location.search);
    const token_hash = q.get("token_hash"), type = q.get("type");
    return token_hash && (type === "invite" || type === "recovery") ? { token_hash, type } : null;
  });
  const [menu, setMenu] = useState(false);
  const [crearContrasena, setCrearContrasena] = useState(
    () => typeof window !== "undefined" && sessionStorage.getItem(CLAVE_CREAR_CONTRASENA) === "1");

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

  if (enlace) return <ContinuarEnlace enlace={enlace} onHecho={() => {
    sessionStorage.setItem(CLAVE_CREAR_CONTRASENA, "1");
    history.replaceState(null, "", window.location.pathname);
    setEnlace(null); setCrearContrasena(true);
  }} />;
  if (cargando) return <p className="p-8 text-sm text-slate-500">Cargando…</p>;
  if (!session) return <Login />;
  if (crearContrasena) return <CrearContrasena email={session.user.email ?? ""} onHecho={() => {
    sessionStorage.removeItem(CLAVE_CREAR_CONTRASENA); setCrearContrasena(false);
  }} />;
  if (!centro) return <AltaCentro onHecho={recargar} />;

  const enlaces = (cls: string) => <>
    <Link href="/sesiones" className={cls}>Sesiones</Link>
    <Link href="/" className={cls}>Planes</Link>
    <Link href="/biblioteca" className={cls}>Biblioteca</Link>
    <Link href="/sala" className={cls}>Sala</Link>
    {centro.rol === "admin" && <Link href="/equipo" className={cls}>Equipo</Link>}
  </>;
  const botones = (cls: string) => <>
    <button className={cls} onClick={cambiarContraseña}>Contraseña</button>
    <button className={cls} onClick={() => supabase.auth.signOut()}>Salir</button>
  </>;
  return (
    <div className="flex min-h-full flex-col">
      <header className="relative flex items-center gap-4 border-b border-slate-200 bg-white px-4 py-2.5 sm:gap-6 sm:px-6 sm:py-3 print:hidden">
        <Link href="/" className="flex min-w-0 items-center gap-2 font-semibold">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-hma.png" alt="" className="h-8 w-8 shrink-0 object-contain sm:hidden" />
          <span className="truncate">{centro.nombre}</span>
        </Link>
        <nav className="hidden gap-4 text-sm text-slate-600 md:flex">{enlaces("hover:text-slate-900")}</nav>
        <span className="ml-auto"><IndicadorGuardado /></span>
        <span className="hidden gap-6 md:flex">{botones("text-sm text-slate-500 hover:text-slate-900")}</span>
        {/* Móvil: el menú va dentro del botón ☰. */}
        <button className="-mr-1 rounded-md px-2.5 py-1.5 text-xl leading-none text-slate-700 hover:bg-slate-100 md:hidden" aria-label="Menú"
          onClick={() => setMenu(!menu)}>{menu ? "✕" : "☰"}</button>
        {menu && (
          <div className="absolute inset-x-0 top-full z-50 flex flex-col border-b border-slate-200 bg-white px-4 py-2 shadow-lg md:hidden"
            onClick={() => setMenu(false)}>
            {enlaces("border-b border-slate-100 py-3 text-base text-slate-800")}
            <div className="flex gap-6 py-3">{botones("text-base text-slate-500")}</div>
          </div>
        )}
      </header>
      <main className="min-w-0 flex-1 p-3 sm:p-6 print:p-0">{children(centro)}</main>
    </div>
  );
}

async function cambiarContraseña() {
  const nueva = prompt("Nueva contraseña (mínimo 6 caracteres)");
  if (nueva == null) return;
  if (nueva.length < 6) { alert("Tiene que tener al menos 6 caracteres."); return; }
  const { error } = await supabase.auth.updateUser({ password: nueva });
  alert(error ? error.message : "Contraseña cambiada.");
}

function ContinuarEnlace({ enlace, onHecho }: { enlace: { token_hash: string; type: "invite" | "recovery" }; onHecho: () => void }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  async function continuar() {
    setOcupado(true); setMsg(null);
    const { error } = await supabase.auth.verifyOtp({ token_hash: enlace.token_hash, type: enlace.type });
    setOcupado(false);
    if (error) setMsg(/expired|invalid/i.test(error.message)
      ? "Este enlace ha caducado o ya se usó. Pide al responsable del centro que te envíe otro."
      : error.message);
    else onHecho();
  }
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-4 rounded-xl bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold">{enlace.type === "invite" ? "Bienvenido al equipo" : "Recuperar contraseña"}</h1>
        <p className="text-sm text-slate-600">Pulsa Continuar y después crea tu contraseña.</p>
        <button className="boton w-full" onClick={continuar} disabled={ocupado}>{ocupado ? "Un momento…" : "Continuar"}</button>
        {msg && <p className="text-sm text-red-600">{msg}</p>}
      </div>
    </div>
  );
}

/** Primera entrada desde el correo de invitación (o de recuperar contraseña): crear la contraseña. */
function CrearContrasena({ email, onHecho }: { email: string; onHecho: () => void }) {
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (p1.length < 6) { setMsg("Tiene que tener al menos 6 caracteres."); return; }
    if (p1 !== p2) { setMsg("Las dos contraseñas no coinciden."); return; }
    setOcupado(true); setMsg(null);
    const { error } = await supabase.auth.updateUser({ password: p1 });
    setOcupado(false);
    if (error) setMsg(error.message.includes("different from the old") ? "Tiene que ser distinta de la anterior." : error.message);
    else onHecho();
  }

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <form onSubmit={guardar} className="w-full max-w-sm space-y-4 rounded-xl bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold">Crea tu contraseña</h1>
        <p className="text-sm text-slate-600">Entrarás con <b>{email}</b> y esta contraseña.</p>
        <input className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" type="password" autoComplete="new-password" placeholder="Contraseña (mínimo 6 caracteres)" value={p1} onChange={(e) => setP1(e.target.value)} required autoFocus />
        <input className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" type="password" autoComplete="new-password" placeholder="Repite la contraseña" value={p2} onChange={(e) => setP2(e.target.value)} required />
        <button className="boton w-full" disabled={ocupado}>Guardar y entrar</button>
        {msg && <p className="text-sm text-red-600">{msg}</p>}
      </form>
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const m = sessionStorage.getItem(CLAVE_ERROR_ENLACE);
    sessionStorage.removeItem(CLAVE_ERROR_ENLACE);
    return m;
  });
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true); setMsg(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setOcupado(false);
    if (error) setMsg(traducirError(error.message));
  }

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <form onSubmit={enviar} className="w-full max-w-sm space-y-4 rounded-xl bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold">Programación de entrenamientos</h1>
        <input className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" type="password" placeholder="Contraseña" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <button className="boton w-full" disabled={ocupado}>Entrar</button>
        {msg && <p className="text-sm text-slate-600">{msg}</p>}
        <p className="text-xs text-slate-400">¿No tienes cuenta? Pídesela al responsable de tu centro.</p>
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
    <span className={`text-xs transition-opacity ${estado ? "opacity-100" : "opacity-0"} ${estado === "error" ? "text-red-600" : "text-slate-400"}`}>
      {estado === "guardando" ? "Guardando…" : estado === "error" ? "No se ha podido guardar" : "Guardado ✓"}
    </span>
  );
}
