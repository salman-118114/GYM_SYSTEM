import { sql } from "@/lib/db";
import { isId } from "@/lib/store";
// Logos and gym photos are public. Each change gets a new id, so browsers can keep them for good.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, [image] = isId(id) ? await sql`select type, data from images where id = ${id}` : [];
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(image.data), { headers: { "Content-Type": image.type, "Cache-Control": "public, max-age=31536000, immutable", "Content-Security-Policy": "default-src 'none'" } });
}
