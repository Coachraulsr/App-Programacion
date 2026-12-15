-- Acondicionament: patrones de Conditioning (Airbike, Run, Trineu, Metcon) y Tuning (Bíceps, Tríceps) con sus ejercicios,
-- y el Conditioning/Tuning del «Model 4 mesos» en formato patrón | ejercicio | campos.

-- 1) Patrones (quita los «Conditioning»/«Tuning» genéricos de la versión anterior)
delete from patrones where grupo = 'Acondicionament';
insert into patrones (centro_id, nombre, grupo, orden)
select c.id, t.nombre, t.grupo, 900 + t.o
from centros c cross join (values
  ('Airbike', 'Conditioning', 0),
  ('Run', 'Conditioning', 1),
  ('Trineu', 'Conditioning', 2),
  ('Metcon', 'Conditioning', 3),
  ('Bíceps', 'Tuning', 4),
  ('Tríceps', 'Tuning', 5)
) as t(nombre, grupo, o)
where not exists (select 1 from patrones p where p.centro_id = c.id and p.grupo = t.grupo and p.nombre = t.nombre);

-- 2) Ejercicios (los que ya existían por nombre pasan a su patrón)
drop table if exists acond_ej;
create temp table acond_ej (nombre text, patron text, grupo text);
insert into acond_ej values
  ('Airbike', 'Airbike', 'Conditioning'),
  ('Run', 'Run', 'Conditioning'),
  ('Run línies', 'Run', 'Conditioning'),
  ('Trineu empènyer', 'Trineu', 'Conditioning'),
  ('Trineu empènyer-tirar', 'Trineu', 'Conditioning'),
  ('Trineu lateral', 'Trineu', 'Conditioning'),
  ('Metcon Swing altern + Step up jump + Pull through KB plank', 'Metcon', 'Conditioning'),
  ('Metcon Inchworm + KB swing + Thruster', 'Metcon', 'Conditioning'),
  ('Bíceps paret', 'Bíceps', 'Tuning'),
  ('Bíceps de peu', 'Bíceps', 'Tuning'),
  ('Tríceps terra', 'Tríceps', 'Tuning'),
  ('Tríceps de peu', 'Tríceps', 'Tuning');
update ejercicios x set patron_id = p.id
from acond_ej e join patrones p on p.nombre = e.patron and p.grupo = e.grupo
where x.centro_id = p.centro_id and lower(x.nombre) = lower(e.nombre);
insert into ejercicios (centro_id, nombre, patron_id)
select p.centro_id, e.nombre, p.id
from acond_ej e join patrones p on p.nombre = e.patron and p.grupo = e.grupo
where not exists (select 1 from ejercicios x where x.centro_id = p.centro_id and lower(x.nombre) = lower(e.nombre));
delete from ejercicios where patron_id is null and lower(nombre) in ('bíceps', 'tríceps', 'run líneas');

-- 3) Conditioning y Tuning de cada mes (donde estaba vacío o con lo que te pasé antes)
drop table if exists acond_v;
create temp table acond_v (mes int, c1 text, t1 text, c2 text, t2 text, c3 text, t3 text);
insert into acond_v values
  (1, $a$Airbike 10/20 x8
Run 6x20m x8
Trineu Empènyer 4x20m 20"$a$, $b$Biceps paret x10
Tríceps terra x10$b$, $c$Airbike | 10/20 x8
Run | 6x20m x8
Trineu empènyer | 4x20m 20"$c$, $d$Bíceps paret | x10
Tríceps terra | x10$d$, $e$Airbike | Airbike | 10" | 20" | x8
Run | Run | 6x20m |  | x8
Trineu | Trineu empènyer | 20m | 20" | x4$e$, $f$Bíceps | Bíceps paret | x10 | 
Tríceps | Tríceps terra | x10 | $f$),
  (2, $a$Airbike 20/10 x8
Run 8x20m x6
Trineu Empènyer-Tirar 4x20m 20"
Metcon Swing Altern-Step Up Jump-Pull Through KB Plank (10-8-6-4) 20" de descans$a$, $b$Bíceps paret 5-5-5 parcials
Tríceps terra 5-5-5 parcials$b$, $c$Airbike | 20/10 x8
Run | 8x20m x6
Trineu empènyer-tirar | 4x20m 20"
Metcon Swing altern + Step up jump + Pull through KB plank | 10-8-6-4, 20" de descans$c$, $d$Bíceps paret | 5-5-5 parcials
Tríceps terra | 5-5-5 parcials$d$, $e$Airbike | Airbike | 20" | 10" | x8
Run | Run | 8x20m |  | x6
Trineu | Trineu empènyer-tirar | 20m | 20" | x4
Metcon | Metcon Swing altern + Step up jump + Pull through KB plank | 10-8-6-4 reps | 20" | $e$, $f$Bíceps | Bíceps paret | 5-5-5 | Parcials
Tríceps | Tríceps terra | 5-5-5 | Parcials$f$),
  (3, $a$Airbike 90-60-45-30-15" amb 30" de descans
Airbike 10-15 cal x4 amb 30" de descans
Calories
Run 90-60-45-30-15" amb 30" de descans
Trineu Empènyer 3-2-2-1 20" de descans$a$, $b$Bíceps paret 15" iso 90º + 10 reps
Tríceps de peu 15" iso 90º + 10 reps$b$, $c$Airbike | 90-60-45-30-15" amb 30" de descans
Airbike | 10-15 cal x4 amb 30" de descans
Run | 90-60-45-30-15" amb 30" de descans
Trineu empènyer | 3-2-2-1, 20" de descans$c$, $d$Bíceps paret | 15" iso 90º + 10 reps
Tríceps de peu | 15" iso 90º + 10 reps$d$, $e$Airbike | Airbike | 90-60-45-30-15" | 30" | 
Airbike | Airbike | 10-15 cal | 30" | x4
Run | Run | 90-60-45-30-15" | 30" | 
Trineu | Trineu empènyer | 3-2-2-1 | 20" | $e$, $f$Bíceps | Bíceps paret | 10 reps | Iso 15" a 90º + reps
Tríceps | Tríceps de peu | 10 reps | Iso 15" a 90º + reps$f$),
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
Tríceps | Drop set 10 reps x3$d$, $e$Airbike | Airbike | 30" | 30" | x6
Airbike | Airbike | 15" | 15" | x8
Airbike | Airbike | 15-10-10-5 cal |  | 
Run | Run línies |  | 20" | x8
Trineu | Trineu lateral | 20m | 20" | x4
Metcon | Metcon Inchworm + KB swing + Thruster | 10-20-10 (-2 reps fins 4-8-4) | 20" | $e$, $f$Bíceps | Bíceps de peu | 10 reps x3 | Drop set
Tríceps | Tríceps de peu | 10 reps x3 | Drop set$f$);
update plan_meses pm set conditioning = v.c3, tuning = v.t3
from acond_v v
where pm.mes = v.mes
  and ((coalesce(trim(pm.conditioning), '') = '' and coalesce(trim(pm.tuning), '') = '')
    or (pm.conditioning = v.c1 and pm.tuning = v.t1)
    or (pm.conditioning = v.c2 and pm.tuning = v.t2));

-- 4) Sesiones de esos meses: el bloque Acondicionament se vacía y la app lo rehace con ejercicios al abrirlo
delete from lineas l using bloques b, modelos mo, plan_meses pm, acond_v v
where l.bloque_id = b.id and b.modelo_id = mo.id and pm.plan_id = mo.plan_id and pm.mes = b.mes and v.mes = b.mes
  and b.nombre like 'Acondicionament%' and pm.conditioning = v.c3;
update bloques b set texto_libre = ''
from modelos mo, plan_meses pm, acond_v v
where b.modelo_id = mo.id and pm.plan_id = mo.plan_id and pm.mes = b.mes and v.mes = b.mes
  and b.nombre like 'Acondicionament%' and pm.conditioning = v.c3;
