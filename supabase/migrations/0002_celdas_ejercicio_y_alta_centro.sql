-- En el plan, cada celda puede llevar el patrón y también el ejercicio elegido
-- para ese mes (como en la hoja SET-DES).
alter table plan_celdas add column if not exists ejercicio_id uuid references ejercicios(id) on delete set null;

-- Acondicionamiento y Tuning se planifican por mes.
alter table plan_meses add column if not exists conditioning text;
alter table plan_meses add column if not exists tuning text;

-- Alta de un centro: crea el centro y deja a quien lo crea como admin.
create or replace function crear_centro(nombre_centro text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  nuevo uuid;
begin
  if auth.uid() is null then
    raise exception 'Hay que iniciar sesión';
  end if;
  insert into centros (nombre) values (nombre_centro) returning id into nuevo;
  insert into miembros (centro_id, usuario_id, rol) values (nuevo, auth.uid(), 'admin');
  return nuevo;
end $$;

revoke all on function crear_centro(text) from public, anon;
grant execute on function crear_centro(text) to authenticated;
