-- Un ejercicio puede tener varios patrones: patron_id + los de esta lista (todos cuentan igual en la app).
alter table ejercicios add column if not exists patrones_extra uuid[] not null default '{}';
