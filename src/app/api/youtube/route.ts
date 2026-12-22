import { createClient } from "@supabase/supabase-js";

/**
 * Lista los vídeos de un canal de YouTube (título y enlace) para enlazarlos con los ejercicios.
 * La clave de la API de YouTube vive solo en el servidor (variable YOUTUBE_API_KEY en Vercel).
 * Solo responde a usuarios con sesión en la app, para que nadie gaste la cuota desde fuera.
 *
 * GET /api/youtube?canal=@micanal   (también vale el enlace del canal o un id UC…)
 * Cabecera: Authorization: Bearer <token de sesión de Supabase>
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://undjaslgiwttvqoztkfz.supabase.co";
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY || "sb_publishable_m9s9-xNKFpw9kbNH9IsVww_ZYRJUJh6";
const API = "https://www.googleapis.com/youtube/v3";

export type VideoYoutube = { id: string; titulo: string; url: string; miniatura: string | null };

/** De «https://www.youtube.com/@hma», «@hma», «youtube.com/channel/UC…» o «UC…» saca el parámetro de búsqueda. */
function leerCanal(texto: string): { forHandle: string } | { id: string } | null {
  const t = texto.trim();
  const id = t.match(/(UC[\w-]{22})/);
  if (id) return { id: id[1] };
  const handle = t.match(/@([\w.\-·]+)/);
  if (handle) return { forHandle: "@" + handle[1] };
  if (/^[\w.\-]+$/.test(t)) return { forHandle: "@" + t };
  return null;
}

const error = (mensaje: string, status = 400) => Response.json({ error: mensaje }, { status });

export async function GET(req: Request) {
  const clave = process.env.YOUTUBE_API_KEY;
  if (!clave) return error("Falta la clave de YouTube: añade YOUTUBE_API_KEY en Vercel → Settings → Environment Variables y vuelve a publicar.", 500);

  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return error("Hay que entrar en la app.", 401);
  const { data: usuario } = await createClient(SUPABASE_URL, SUPABASE_KEY).auth.getUser(token);
  if (!usuario.user) return error("Hay que entrar en la app.", 401);

  const canal = leerCanal(new URL(req.url).searchParams.get("canal") ?? "");
  if (!canal) return error("No reconozco el canal. Pega el enlace del canal, por ejemplo youtube.com/@tucanal.");

  const pedir = async (ruta: string, params: Record<string, string>) => {
    const r = await fetch(`${API}/${ruta}?${new URLSearchParams({ ...params, key: clave })}`, { cache: "no-store" });
    const j = await r.json();
    if (!r.ok) throw new Error(j?.error?.message ?? `YouTube respondió ${r.status}`);
    return j;
  };

  try {
    const c = await pedir("channels", { part: "contentDetails,snippet", ...canal });
    const subidas: string | undefined = c.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
    if (!subidas) return error("No encuentro ese canal en YouTube.", 404);

    const videos: VideoYoutube[] = [];
    let pagina: string | undefined;
    do {
      const p = await pedir("playlistItems", { part: "snippet", playlistId: subidas, maxResults: "50", ...(pagina ? { pageToken: pagina } : {}) });
      for (const it of p.items ?? []) {
        const id = it.snippet?.resourceId?.videoId;
        if (!id) continue;
        videos.push({ id, titulo: it.snippet.title ?? "", url: `https://youtu.be/${id}`,
          miniatura: it.snippet.thumbnails?.default?.url ?? null });
      }
      pagina = p.nextPageToken;
    } while (pagina && videos.length < 5000);

    return Response.json({ canal: c.items[0].snippet?.title ?? "", videos });
  } catch (e) {
    return error("Error de YouTube: " + (e as Error).message, 502);
  }
}
