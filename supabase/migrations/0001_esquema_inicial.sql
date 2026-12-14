-- Esquema inicial de la app de programación.
-- Principios:
--   * Multi-centro: todo cuelga de un centro y la seguridad por filas (RLS)
--     impide que un centro vea los datos de otro.
--   * Todo configurable: nº de meses, modelos, huecos, bloques y checklist se
--     guardan como datos, no en el código.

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

-- ───────────────────────── Patrones y biblioteca ─────────────────────────

create table patrones (
  id          uuid primary key default gen_random_uuid(),
  centro_id   uuid not null references centros(id) on delete cascade,
  nombre      text not null,              -- "Rem horitzontal bi"
  grupo       text,                       -- "Tracción", "Potencia", "Core"...
  orden       smallint not null default 0
);

create table ejercicios (
  id          uuid primary key default gen_random_uuid(),
  centro_id   uuid not null references centros(id) on delete cascade,
  nombre      text not null,
  patron_id   uuid references patrones(id) on delete set null,
  lateralidad text,                       -- bilateral, unilateral, asimétrico, lateral
  extra       jsonb not null default '{}'::jsonb,  -- campos futuros: material, vídeo...
  creado_en   timestamptz not null default now()
);
create index on ejercicios (centro_id, patron_id);

-- ───────────────────────── Plan (p. ej. 4 meses) ─────────────────────────

create table planes (
  id          uuid primary key default gen_random_uuid(),
  centro_id   uuid not null references centros(id) on delete cascade,
  nombre      text not null,              -- "SET-DES 2026"
  tipo        text not null default 'grupo',  -- grupo | individual | ...
  fecha_inicio date,
  num_meses   smallint not null default 4,
  creado_en   timestamptz not null default now()
);

create table modelos (                     -- A, B, C (o los que haga falta)
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references planes(id) on delete cascade,
  nombre      text not null,              -- "Modelo A"
  dias        text,                       -- "Dilluns-Dimarts"
  orden       smallint not null default 0
);

create table huecos (                      -- 9 por modelo hoy, editable
  id          uuid primary key default gen_random_uuid(),
  modelo_id   uuid not null references modelos(id) on delete cascade,
  orden       smallint not null default 0,
  etiqueta    text                        -- "Potencia 1", "Core", "Tracción"...
);

create table plan_celdas (                 -- patrón de un hueco en un mes
  hueco_id    uuid not null references huecos(id) on delete cascade,
  mes         smallint not null,          -- 1..num_meses
  patron_id   uuid references patrones(id) on delete set null,
  texto       text,                       -- por si se escribe a mano ("Variante")
  primary key (hueco_id, mes)
);

create table plan_meses (                  -- estructura y temática de cada mes
  plan_id     uuid not null references planes(id) on delete cascade,
  mes         smallint not null,
  nombre      text,                       -- "Desembre 26"
  estructura  text,                       -- "2-3-14'"
  tematica    text,                       -- "Cadenes"
  primary key (plan_id, mes)
);

create table checklist_reglas (            -- editable por plan
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references planes(id) on delete cascade,
  marca       text not null,              -- "S&G", "Heel Off", "Osteogènic", "Objectiu del mes"
  minimo      smallint not null default 1,
  ambito      text not null default 'modelo',  -- modelo | mes
  orden       smallint not null default 0
);

-- ───────────────────────── Programa del mes (ficha) ─────────────────────────

create table bloques (                     -- Warm Up, Potència, Bloc 1... editables
  id          uuid primary key default gen_random_uuid(),
  modelo_id   uuid not null references modelos(id) on delete cascade,
  mes         smallint not null,
  nombre      text not null,
  orden       smallint not null default 0,
  formato     text,                       -- "3 series", "AMGRAP 14'"
  timing      text,                       -- "(15-30-45-00)"
  num_semanas smallint not null default 4,
  texto_libre text                        -- p. ej. Acondicionament + Tuning
);

create table lineas (
  id          uuid primary key default gen_random_uuid(),
  bloque_id   uuid not null references bloques(id) on delete cascade,
  hueco_id    uuid references huecos(id) on delete set null,
  orden       smallint not null default 0,
  ejercicio_id uuid references ejercicios(id) on delete set null,
  texto       text,                       -- nombre escrito a mano si no está en la biblioteca
  prog_reg    text,
  semanas     text[] not null default '{}',   -- {"5c","","6c",""}
  marcas      text[] not null default '{}'    -- {"S&G","Heel Off"}
);

-- ───────────────────────── Plano de sala ─────────────────────────

create table salas (
  id          uuid primary key default gen_random_uuid(),
  centro_id   uuid not null references centros(id) on delete cascade,
  nombre      text not null,
  ancho_m     numeric not null default 10,
  largo_m     numeric not null default 10,
  base        jsonb not null default '[]'::jsonb   -- paredes, zonas fijas, material base
);

create table colocaciones (                -- plano de un modelo en un mes
  id          uuid primary key default gen_random_uuid(),
  sala_id     uuid not null references salas(id) on delete cascade,
  modelo_id   uuid not null references modelos(id) on delete cascade,
  mes         smallint not null,
  elementos   jsonb not null default '[]'::jsonb,  -- [{tipo, x, y, rot, etiqueta, bloque}]
  unique (sala_id, modelo_id, mes)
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

-- Centro de cada tabla hija, para las políticas.
create function centro_de_plan(p uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select centro_id from planes where id = p;
$$;
create function centro_de_modelo(m uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select p.centro_id from modelos m2 join planes p on p.id = m2.plan_id where m2.id = m;
$$;
create function centro_de_hueco(h uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select centro_de_modelo(modelo_id) from huecos where id = h;
$$;
create function centro_de_bloque(b uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select centro_de_modelo(modelo_id) from bloques where id = b;
$$;
create function centro_de_sala(s uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select centro_id from salas where id = s;
$$;

do $$
declare
  t record;
begin
  for t in select * from (values
    ('patrones',          'centro_id'),
    ('ejercicios',        'centro_id'),
    ('planes',            'centro_id'),
    ('salas',             'centro_id'),
    ('modelos',           'centro_de_plan(plan_id)'),
    ('plan_meses',        'centro_de_plan(plan_id)'),
    ('checklist_reglas',  'centro_de_plan(plan_id)'),
    ('huecos',            'centro_de_modelo(modelo_id)'),
    ('bloques',           'centro_de_modelo(modelo_id)'),
    ('plan_celdas',       'centro_de_hueco(hueco_id)'),
    ('lineas',            'centro_de_bloque(bloque_id)'),
    ('colocaciones',      'centro_de_sala(sala_id)')
  ) as v(tabla, expr)
  loop
    execute format('alter table %I enable row level security', t.tabla);
    execute format('create policy leer on %I for select using (es_miembro(%s))', t.tabla, t.expr);
    execute format('create policy editar on %I for all using (puede_editar(%s)) with check (puede_editar(%s))',
                   t.tabla, t.expr, t.expr);
  end loop;
end $$;

alter table centros enable row level security;
alter table miembros enable row level security;
create policy leer on centros for select using (es_miembro(id));
create policy leer on miembros for select using (es_miembro(centro_id));
