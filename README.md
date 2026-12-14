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

- Fase 1 (hecha): planes de varios meses por patrones (modelos, huecos y meses editables, checklist configurable), biblioteca de ejercicios e importación de los datos de HMA.
- Fase 2 (hecha): programa del mes por modelo (bloques, S1-S4, marcas) y ficha imprimible.
- Fase 3 (hecha): plano 2D de la sala y colocación del material por modelo y mes.

## Base de datos

Ejecutar en orden, en el SQL Editor de Supabase, los archivos de `supabase/migrations/`.

## Arrancar en local

```bash
cp .env.example .env.local   # y rellenar con la URL y la publishable key de Supabase
npm install
npm run dev
```

Los datos de HMA se regeneran con `python3 scripts/generar_seed_hma.py <carpeta con forca.json, model.json, setdes.json>`.
