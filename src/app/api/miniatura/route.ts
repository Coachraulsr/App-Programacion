import { NextResponse } from "next/server";

// Miniatura de un vídeo de YouTube servida desde la propia app: así se puede pintar dentro del PDF
// (desde el navegador, YouTube no deja copiar sus imágenes a un PDF).
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[\w-]{11}$/.test(id)) return NextResponse.json({ error: "id no válido" }, { status: 400 });
  const r = await fetch(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`);
  if (!r.ok) return NextResponse.json({ error: "sin miniatura" }, { status: 404 });
  return new NextResponse(await r.arrayBuffer(), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400, s-maxage=604800" },
  });
}
