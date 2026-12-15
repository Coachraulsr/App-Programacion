-- Material propio de cada sala ("Mi material"): elementos guardados para reutilizar en el plano.
alter table salas add column if not exists catalogo jsonb not null default '[]'::jsonb;
