import type { APIRoute } from "astro";
import { query } from "../../../../lib/db";

export const prerender = false;

/** Elimina un envío para que la parroquia pueda volver a llenarlo (correcciones). */
export const DELETE: APIRoute = async ({ params }) => {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return new Response(JSON.stringify({ ok: false }), { status: 400 });
  try {
    const r = await query(`DELETE FROM vatican_statistics WHERE id = $1`, [id]);
    return new Response(JSON.stringify({ ok: (r.rowCount ?? 0) > 0 }), {
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  } catch (error) {
    console.error("vatican_statistics delete failed", error);
    return new Response(JSON.stringify({ ok: false }), { status: 500 });
  }
};
