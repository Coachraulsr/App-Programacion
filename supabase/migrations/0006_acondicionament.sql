-- 1) Tipos Conditioning y Tuning en la biblioteca
insert into patrones (centro_id, nombre, grupo, orden)
select c.id, t.nombre, 'Acondicionament', 900 + t.o
from centros c cross join (values ('Conditioning', 0), ('Tuning', 1)) as t(nombre, o)
where not exists (select 1 from patrones p where p.centro_id = c.id and p.grupo = 'Acondicionament' and p.nombre = t.nombre);

-- 2) Sus ejercicios
insert into ejercicios (centro_id, nombre, patron_id)
select p.centro_id, e.nombre, p.id
from (values
  ('Airbike', 'Conditioning'),
  ('Run', 'Conditioning'),
  ('Run líneas', 'Conditioning'),
  ('Trineu empènyer', 'Conditioning'),
  ('Trineu empènyer-tirar', 'Conditioning'),
  ('Trineu lateral', 'Conditioning'),
  ('Metcon Swing altern + Step up jump + Pull through KB plank', 'Conditioning'),
  ('Metcon Inchworm + KB swing + Thruster', 'Conditioning'),
  ('Bíceps paret', 'Tuning'),
  ('Tríceps terra', 'Tuning'),
  ('Tríceps de peu', 'Tuning'),
  ('Bíceps', 'Tuning'),
  ('Tríceps', 'Tuning')
) as e(nombre, tipo)
join patrones p on p.grupo = 'Acondicionament' and p.nombre = e.tipo
where not exists (select 1 from ejercicios x where x.centro_id = p.centro_id and lower(x.nombre) = lower(e.nombre));

-- 2b) Si alguno ya existía sin tipo, se le pone
update ejercicios x set patron_id = p.id
from (values
  ('Airbike', 'Conditioning'),
  ('Run', 'Conditioning'),
  ('Run líneas', 'Conditioning'),
  ('Trineu empènyer', 'Conditioning'),
  ('Trineu empènyer-tirar', 'Conditioning'),
  ('Trineu lateral', 'Conditioning'),
  ('Metcon Swing altern + Step up jump + Pull through KB plank', 'Conditioning'),
  ('Metcon Inchworm + KB swing + Thruster', 'Conditioning'),
  ('Bíceps paret', 'Tuning'),
  ('Tríceps terra', 'Tuning'),
  ('Tríceps de peu', 'Tuning'),
  ('Bíceps', 'Tuning'),
  ('Tríceps', 'Tuning')
) as e(nombre, tipo)
join patrones p on p.grupo = 'Acondicionament' and p.nombre = e.tipo
where x.centro_id = p.centro_id and lower(x.nombre) = lower(e.nombre) and x.patron_id is null;

-- 3) Conditioning y Tuning del plan como ejercicios + dosis (solo donde estaba vacío o con lo que te pasé antes)
drop table if exists acond_v;
create temp table acond_v (mes int, viejo_c text, viejo_t text, nuevo_c text, nuevo_t text);
insert into acond_v values
  (1, $a$Airbike 10/20 x8
Run 6x20m x8
Trineu Empènyer 4x20m 20"$a$, $b$Biceps paret x10
Tríceps terra x10$b$, $c$Airbike | 10/20 x8
Run | 6x20m x8
Trineu empènyer | 4x20m 20"$c$, $d$Bíceps paret | x10
Tríceps terra | x10$d$),
  (2, $a$Airbike 20/10 x8
Run 8x20m x6
Trineu Empènyer-Tirar 4x20m 20"
Metcon Swing Altern-Step Up Jump-Pull Through KB Plank (10-8-6-4) 20" de descans$a$, $b$Bíceps paret 5-5-5 parcials
Tríceps terra 5-5-5 parcials$b$, $c$Airbike | 20/10 x8
Run | 8x20m x6
Trineu empènyer-tirar | 4x20m 20"
Metcon Swing altern + Step up jump + Pull through KB plank | 10-8-6-4, 20" de descans$c$, $d$Bíceps paret | 5-5-5 parcials
Tríceps terra | 5-5-5 parcials$d$),
  (3, $a$Airbike 90-60-45-30-15" amb 30" de descans
Airbike 10-15 cal x4 amb 30" de descans
Calories
Run 90-60-45-30-15" amb 30" de descans
Trineu Empènyer 3-2-2-1 20" de descans$a$, $b$Bíceps paret 15" iso 90º + 10 reps
Tríceps de peu 15" iso 90º + 10 reps$b$, $c$Airbike | 90-60-45-30-15" amb 30" de descans
Airbike | 10-15 cal x4 amb 30" de descans
Run | 90-60-45-30-15" amb 30" de descans
Trineu empènyer | 3-2-2-1, 20" de descans$c$, $d$Bíceps paret | 15" iso 90º + 10 reps
Tríceps de peu | 15" iso 90º + 10 reps$d$),
  (4, $a$Airbike 30/30 x6
Airbike 15/15 x8
Calories 15-10-10-5
Run Líneas x8 20" de descans
Trineu Lateral 4x20m 20"
Metcon Inchworm-KB Swing-Thruster (10-20-10 -2 reps fins 4-8-4) 20" descans$a$, $b$Biceps Drop set 10 reps x3
Tríceps Drop set 10 reps x3$b$, $c$Airbike | 30/30 x6
Airbike | 15/15 x8
Airbike | Calories 15-10-10-5
Run líneas | x8, 20" de descans
Trineu lateral | 4x20m 20"
Metcon Inchworm + KB swing + Thruster | 10-20-10 (-2 reps fins 4-8-4), 20" de descans$c$, $d$Bíceps | Drop set 10 reps x3
Tríceps | Drop set 10 reps x3$d$);

update plan_meses pm set conditioning = v.nuevo_c, tuning = v.nuevo_t
from acond_v v
where pm.mes = v.mes
  and ((coalesce(trim(pm.conditioning), '') = '' and coalesce(trim(pm.tuning), '') = '')
    or (pm.conditioning = v.viejo_c and pm.tuning = v.viejo_t));

-- 4) Sesiones ya generadas: el bloque de Acondicionament en texto se vacía y la app lo convierte en ejercicios al abrirlo
update bloques b set texto_libre = ''
from acond_v v
where b.mes = v.mes and b.nombre like 'Acondicionament%' and b.texto_libre = v.viejo_c || E'\n\nTuning\n' || v.viejo_t;
