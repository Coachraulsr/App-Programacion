# App de programación

App web para programar entrenamientos de centros: biblioteca de ejercicios,
ciclos de varias semanas (S1–S4), modelos de sesión con bloques (Warm Up,
Potència, Bloc 1, Bloc 2, Conditioning, Tuning) y ficha imprimible para los
entrenadores. Pensada desde el principio para varios centros.

## Tecnología

- **Next.js** (web, se abre en ordenador y móvil)
- **Supabase** (base de datos Postgres, usuarios e inicio de sesión)
- **Vercel** (publicación)

## Estado

Fase 0: base técnica y borrador del modelo de datos en
`supabase/migrations/0001_esquema_inicial.sql`. Pendiente de ajustar con las
bases de datos actuales de HMA.

## Arrancar en local

```bash
npm install
npm run dev
```
