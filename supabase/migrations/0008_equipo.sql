-- Equipo: invitar personas al centro por email y gestionar sus permisos.
-- La persona invitada entra con su cuenta y queda unida al centro automáticamente.

create table if not exists invitaciones (
  centro_id  uuid not null references centros(id) on delete cascade,
  email      text not null,
  rol        rol_centro not null default 'entrenador',
  creado_en  timestamptz not null default now(),
  primary key (centro_id, email)
);
alter table invitaciones enable row level security;

create or replace function es_admin(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from miembros where centro_id = c and usuario_id = auth.uid() and rol = 'admin');
$$;

drop policy if exists admin on invitaciones;
create policy admin on invitaciones for all using (es_admin(centro_id)) with check (es_admin(centro_id));

-- Al entrar: si hay invitaciones para mi email, me une a esos centros.
create or replace function aceptar_invitaciones() returns integer
language plpgsql security definer set search_path = public as $$
declare
  correo text := lower(coalesce(auth.jwt() ->> 'email', ''));
  n integer;
begin
  if auth.uid() is null or correo = '' then return 0; end if;
  insert into miembros (centro_id, usuario_id, rol)
    select centro_id, auth.uid(), rol from invitaciones where lower(email) = correo
    on conflict (centro_id, usuario_id) do nothing;
  get diagnostics n = row_count;
  delete from invitaciones where lower(email) = correo;
  return n;
end $$;

-- Lista del equipo con su email (solo para administradores del centro).
create or replace function equipo_del_centro(c uuid)
returns table (usuario_id uuid, email text, rol rol_centro)
language sql stable security definer set search_path = public as $$
  select m.usuario_id, u.email::text, m.rol
  from miembros m join auth.users u on u.id = m.usuario_id
  where m.centro_id = c and es_admin(c)
  order by lower(u.email);
$$;

-- Cambiar el permiso o quitar a alguien (no a uno mismo, para no quedarse sin administrador).
create or replace function cambiar_rol(c uuid, usuario uuid, nuevo rol_centro) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_admin(c) then raise exception 'Solo un administrador puede cambiar permisos'; end if;
  if usuario = auth.uid() then raise exception 'No puedes cambiar tu propio permiso'; end if;
  update miembros set rol = nuevo where centro_id = c and usuario_id = usuario;
end $$;

create or replace function quitar_miembro(c uuid, usuario uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_admin(c) then raise exception 'Solo un administrador puede quitar personas'; end if;
  if usuario = auth.uid() then raise exception 'No puedes quitarte a ti mismo'; end if;
  delete from miembros where centro_id = c and usuario_id = usuario;
end $$;

revoke all on function aceptar_invitaciones() from public, anon;
revoke all on function equipo_del_centro(uuid) from public, anon;
revoke all on function cambiar_rol(uuid, uuid, rol_centro) from public, anon;
revoke all on function quitar_miembro(uuid, uuid) from public, anon;
grant execute on function aceptar_invitaciones() to authenticated;
grant execute on function equipo_del_centro(uuid) to authenticated;
grant execute on function cambiar_rol(uuid, uuid, rol_centro) to authenticated;
grant execute on function quitar_miembro(uuid, uuid) to authenticated;
