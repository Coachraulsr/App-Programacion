-- Marcas del checklist (S&G, Heel Off...) también en las celdas del plan.
alter table plan_celdas add column if not exists marcas text[] not null default '{}';
