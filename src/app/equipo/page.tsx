"use client";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { supabase } from "@/lib/supabase";
import type { Centro, Rol } from "@/lib/tipos";

export default function PaginaEquipo() {
  return <Shell>{(centro) => <Equipo centro={centro} />}</Shell>;
}

const ROLES: { rol: Rol; nombre: string; texto: string }[] = [
  { rol: "entrenador", nombre: "Entrenador", texto: "consulta e imprime las fichas" },
  { rol: "programador", nombre: "Programador", texto: "además puede editar planes, sesiones, biblioteca y sala" },
  { rol: "admin", nombre: "Administrador", texto: "todo, también invitar y quitar personas" },
];
const nombreRol = (r: Rol) => ROLES.find((x) => x.rol === r)?.nombre ?? r;

type Miembro = { usuario_id: string; email: string; rol: Rol };
type Invitacion = { email: string; rol: Rol; creado_en: string };

function Equipo({ centro }: { centro: Centro }) {
  const [miembros, setMiembros] = useState<Miembro[]>([]);
  const [invitaciones, setInvitaciones] = useState<Invitacion[]>([]);
  const [falta, setFalta] = useState(false);
  const [email, setEmail] = useState("");
  const [rol, setRol] = useState<Rol>("entrenador");
  const [yo, setYo] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const [version, setVersion] = useState(0);
  const cargar = () => setVersion((v) => v + 1);
  useEffect(() => {
    if (centro.rol !== "admin") return;
    Promise.all([
      supabase.rpc("equipo_del_centro", { c: centro.id }),
      supabase.from("invitaciones").select("email, rol, creado_en").eq("centro_id", centro.id).order("creado_en"),
      supabase.auth.getUser(),
    ]).then(([m, i, u]) => {
      if (m.error || i.error) { setFalta(true); return; }
      setMiembros((m.data ?? []) as Miembro[]); setInvitaciones((i.data ?? []) as Invitacion[]); setYo(u.data.user?.id ?? null);
    });
  }, [centro.id, centro.rol, version]);

  if (centro.rol !== "admin") return <p className="text-sm text-slate-500">Solo los administradores del centro pueden gestionar el equipo.</p>;
  if (falta) return (
    <div className="max-w-xl rounded-xl bg-white p-4 text-sm shadow-sm">
      Falta activar el equipo en Supabase: ejecuta el SQL <b>0008_equipo</b> en el SQL Editor y recarga esta página.
    </div>
  );

  async function invitar(e: React.FormEvent) {
    e.preventDefault();
    const correo = email.trim().toLowerCase();
    if (!correo) return;
    if (miembros.some((m) => m.email.toLowerCase() === correo)) { setAviso(`${correo} ya está en el equipo.`); return; }
    const { error } = await supabase.from("invitaciones").upsert({ centro_id: centro.id, email: correo, rol });
    if (error) { alert(error.message); return; }
    setEmail(""); setAviso(`Invitación guardada para ${correo}. Ahora crea su cuenta en Supabase (pasos de abajo).`);
    cargar();
  }
  async function borrarInvitacion(correo: string) {
    const { error } = await supabase.from("invitaciones").delete().eq("centro_id", centro.id).eq("email", correo);
    if (error) alert(error.message); else cargar();
  }
  async function cambiarRol(m: Miembro, nuevo: Rol) {
    const { error } = await supabase.rpc("cambiar_rol", { c: centro.id, usuario: m.usuario_id, nuevo });
    if (error) alert(error.message); else cargar();
  }
  async function quitar(m: Miembro) {
    if (!confirm(`¿Quitar a ${m.email} del centro? Dejará de ver la programación.`)) return;
    const { error } = await supabase.rpc("quitar_miembro", { c: centro.id, usuario: m.usuario_id });
    if (error) alert(error.message); else cargar();
  }

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-xl font-semibold">Equipo</h1>

      <form onSubmit={invitar} className="space-y-3 rounded-xl bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold">Invitar a alguien</h2>
        <div className="flex flex-wrap gap-2">
          <input type="email" required className="campo w-72 bg-white" placeholder="email@ejemplo.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <select className="campo w-auto bg-white" value={rol} onChange={(e) => setRol(e.target.value as Rol)}>
            {ROLES.map((r) => <option key={r.rol} value={r.rol}>{r.nombre}</option>)}
          </select>
          <button className="boton">Invitar</button>
        </div>
        <ul className="space-y-0.5 text-xs text-slate-500">
          {ROLES.map((r) => <li key={r.rol}><b className="text-slate-700">{r.nombre}</b>: {r.texto}.</li>)}
        </ul>
        {aviso && <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{aviso}</p>}
      </form>

      <div className="rounded-xl bg-white p-4 text-sm text-slate-600 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold text-slate-800">Después de invitar: crear su cuenta</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>En Supabase, ve a <b>Authentication → Users</b> y pulsa <b>Add user → Create new user</b>.</li>
          <li>Pon <b>el mismo email</b> que has invitado y una contraseña provisional. Deja marcado <b>Auto Confirm User</b>.</li>
          <li>Pásale a la persona la dirección de la app, su email y la contraseña. Al entrar por primera vez queda unida al centro, y puede cambiar la contraseña con el botón «Contraseña» de arriba.</li>
        </ol>
      </div>

      {invitaciones.length > 0 && (
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-sm font-semibold">Pendientes de entrar por primera vez</h2>
          {invitaciones.map((i) => (
            <div key={i.email} className="flex items-center gap-3 border-t border-slate-100 py-1.5 text-sm">
              <span className="flex-1">{i.email}</span>
              <span className="text-slate-500">{nombreRol(i.rol)}</span>
              <button className="boton-mini" onClick={() => borrarInvitacion(i.email)}>Anular</button>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold">En el equipo</h2>
        {miembros.map((m) => (
          <div key={m.usuario_id} className="flex items-center gap-3 border-t border-slate-100 py-1.5 text-sm">
            <span className="flex-1">{m.email}{m.usuario_id === yo && <span className="ml-2 text-xs text-slate-400">(tú)</span>}</span>
            {m.usuario_id === yo ? <span className="text-slate-500">{nombreRol(m.rol)}</span> : (
              <>
                <select className="campo w-auto bg-white" value={m.rol} onChange={(e) => cambiarRol(m, e.target.value as Rol)}>
                  {ROLES.map((r) => <option key={r.rol} value={r.rol}>{r.nombre}</option>)}
                </select>
                <button className="boton-mini" onClick={() => quitar(m)}>Quitar</button>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
