-- Plantillas: planes guardados para reutilizar (no generan sesiones).
alter table planes add column if not exists es_plantilla boolean not null default false;
