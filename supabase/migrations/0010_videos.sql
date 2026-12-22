-- Vídeo de cada ejercicio (p. ej. enlace de YouTube), para verlo desde la app y la ficha.
alter table ejercicios add column if not exists video_url text;
