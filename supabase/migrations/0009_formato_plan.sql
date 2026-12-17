-- Formato propio de cada plan (periodo, bloques de la sesión, columnas, checklist…) y tipo de cada bloque.
alter table planes add column if not exists formato jsonb;
alter table bloques add column if not exists tipo text;
