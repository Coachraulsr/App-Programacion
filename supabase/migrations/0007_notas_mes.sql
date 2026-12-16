-- Notas de cada mes del plan (salen en la hoja de los planos de la ficha).
alter table plan_meses add column if not exists notas text;
