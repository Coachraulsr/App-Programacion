-- Esquema inicial (borrador) de la app de programación.
-- Multi-centro desde el principio: todo cuelga de un "centro" (organization)
-- y la seguridad por filas (RLS) impide que un centro vea los datos de otro.

create extension if not exists "pgcrypto";

-- ───────────────────────── Centros y personas ─────────────────────────

create table centros (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  creado_en   timestamptz not null default now()
);

create type rol_centro as enum ('admin', 'programador', 'entrenador');

create table miembros (
  centro_id   uuid not null references centros(id) on delete cascade,
  usuario_id  uuid not null references auth.users(id) on delete cascade,
  rol         rol_centro not null default 'entrenador',
  primary key (centro_id, usuario_id)
);

-- ───────────────────────── Biblioteca de ejercicios ─────────────────────────

create table ejercicios (
  id          uuid primary key default gen_random_uuid(),
  centro_id   uuid not null references centros(id) on delete cascade,
  nombre      text not null,
  patron      text,          -- p. ej. sentadilla, bisagra, empuje, tracción, core...
  nivel       smallint,      -- progresión/regresión dentro del patrón
  material    text[] default '{}',
  lugar       text,          -- turf, rack, polea, airbike...
  video_url   text,
  notas       text,
  creado_en   timestamptz not null default now()
);
create index on ejercicios (centro_id, patron);

-- ───────────────────────── Programación ─────────────────────────
-- Un "ciclo" es un bloque de N semanas (por defecto 4: S1–S4).
-- Cada ciclo tiene varias plantillas de sesión (los 3 modelos de la semana).
-- Cada sesión tiene bloques ordenados (Warm Up, Potència, Bloc 1, Bloc 2,
-- Conditioning, Tuning) y cada bloque tiene ejercicios con la prescripción
-- de cada semana.

create table ciclos (
  id          uuid primary key default gen_random_uuid(),
  centro_id   uuid not null references centros(id) on delete cascade,
  nombre      text not null,
  tipo        text not null default 'grupo',   -- grupo | individual
  fecha_inicio date,
  semanas     smallint not null default 4,
  notas       text,
  creado_en   timestamptz not null default now()
);

create table sesiones (
  id          uuid primary key default gen_random_uuid(),
  ciclo_id    uuid not null references ciclos(id) on delete cascade,
  nombre      text not null,          -- "Sessió A", "Sessió B"...
  orden       smallint not null default 0
);

create table bloques (
  id          uuid primary key default gen_random_uuid(),
  sesion_id   uuid not null references sesiones(id) on delete cascade,
  nombre      text not null,          -- Warm Up, Potència, Bloc 1...
  orden       smallint not null default 0,
  series      text,                   -- "3 series"
  duracion_min smallint,              -- minutos del bloque
  timing      text,                   -- espacio libre: "Inici __ / Fi __"
  lugar_material text                 -- Lloc / Material
);

create table bloque_ejercicios (
  id          uuid primary key default gen_random_uuid(),
  bloque_id   uuid not null references bloques(id) on delete cascade,
  ejercicio_id uuid references ejercicios(id) on delete set null,
  texto_libre text,                   -- por si se escribe algo que no está en la biblioteca
  orden       smallint not null default 0,
  -- Prescripción por semana: [{"semana":1,"texto":"3x8 @RPE7"}, ...]
  por_semana  jsonb not null default '[]'::jsonb,
  notas       text
);

-- ───────────────────────── Seguridad por filas ─────────────────────────

create function es_miembro(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from miembros where centro_id = c and usuario_id = auth.uid());
$$;

create function puede_editar(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from miembros
                 where centro_id = c and usuario_id = auth.uid()
                   and rol in ('admin', 'programador'));
$$;

alter table centros enable row level security;
alter table miembros enable row level security;
alter table ejercicios enable row level security;
alter table ciclos enable row level security;
alter table sesiones enable row level security;
alter table bloques enable row level security;
alter table bloque_ejercicios enable row level security;

create policy ver_centro on centros for select using (es_miembro(id));
create policy ver_miembros on miembros for select using (es_miembro(centro_id));

create policy leer_ejercicios on ejercicios for select using (es_miembro(centro_id));
create policy editar_ejercicios on ejercicios for all
  using (puede_editar(centro_id)) with check (puede_editar(centro_id));

create policy leer_ciclos on ciclos for select using (es_miembro(centro_id));
create policy editar_ciclos on ciclos for all
  using (puede_editar(centro_id)) with check (puede_editar(centro_id));

create policy leer_sesiones on sesiones for select
  using (es_miembro((select centro_id from ciclos where id = ciclo_id)));
create policy editar_sesiones on sesiones for all
  using (puede_editar((select centro_id from ciclos where id = ciclo_id)))
  with check (puede_editar((select centro_id from ciclos where id = ciclo_id)));

create policy leer_bloques on bloques for select
  using (es_miembro((select c.centro_id from sesiones s join ciclos c on c.id = s.ciclo_id where s.id = sesion_id)));
create policy editar_bloques on bloques for all
  using (puede_editar((select c.centro_id from sesiones s join ciclos c on c.id = s.ciclo_id where s.id = sesion_id)))
  with check (puede_editar((select c.centro_id from sesiones s join ciclos c on c.id = s.ciclo_id where s.id = sesion_id)));

create policy leer_bloque_ejercicios on bloque_ejercicios for select
  using (es_miembro((select c.centro_id from bloques b join sesiones s on s.id = b.sesion_id
                     join ciclos c on c.id = s.ciclo_id where b.id = bloque_id)));
create policy editar_bloque_ejercicios on bloque_ejercicios for all
  using (puede_editar((select c.centro_id from bloques b join sesiones s on s.id = b.sesion_id
                       join ciclos c on c.id = s.ciclo_id where b.id = bloque_id)))
  with check (puede_editar((select c.centro_id from bloques b join sesiones s on s.id = b.sesion_id
                            join ciclos c on c.id = s.ciclo_id where b.id = bloque_id)));
