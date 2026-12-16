import type { APIRoute } from "astro";
import { query } from "../../lib/db";
import { nullableText } from "../../lib/gymkanaSchema";
import { parishSlug, vaticanStatsSchema } from "../../lib/estadisticasVaticano";

export const prerender = false;

const ACCESS_CODE = process.env.ESTADISTICAS_CODIGO ?? "";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

export const POST: APIRoute = async ({ request }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "El cuerpo de la solicitud debe ser JSON." }, 400);
  }

  const parsed = vaticanStatsSchema.safeParse(body);
  if (!parsed.success) {
    return json(
      {
        ok: false,
        error: "Revise los campos marcados antes de enviar.",
        issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      },
      400,
    );
  }

  const input = parsed.data;
  if (input.website) return json({ ok: true });

  if (ACCESS_CODE && input.codigo?.trim() !== ACCESS_CODE) {
    return json(
      { ok: false, error: "El código de acceso no es correcto.", issues: [{ path: "codigo", message: "Código incorrecto." }] },
      403,
    );
  }

  const slug = parishSlug(input.parroquia);
  if (!slug) return json({ ok: false, error: "Nombre de parroquia no válido." }, 400);

  try {
    const result = await query<{ id: string; submissions: number }>(
      `INSERT INTO vatican_statistics (
        report_year, parish_slug, parish_name, responsible_name, contact_phone,
        population, pct_catholic, pct_non_catholic, data
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
      ON CONFLICT (report_year, parish_slug) DO UPDATE SET
        parish_name = EXCLUDED.parish_name,
        responsible_name = EXCLUDED.responsible_name,
        contact_phone = EXCLUDED.contact_phone,
        population = EXCLUDED.population,
        pct_catholic = EXCLUDED.pct_catholic,
        pct_non_catholic = EXCLUDED.pct_non_catholic,
        data = EXCLUDED.data,
        submissions = vatican_statistics.submissions + 1,
        updated_at = now()
      RETURNING id, submissions`,
      [
        input.anio,
        slug,
        input.parroquia,
        input.responsable,
        nullableText(input.telefono),
        input.poblacion,
        input.pct_catolicos,
        input.pct_no_catolicos,
        JSON.stringify(input.datos),
      ],
    );
    const row = result.rows[0];
    return json({ ok: true, id: row?.id, actualizado: (row?.submissions ?? 1) > 1 });
  } catch (error) {
    console.error("vatican_statistics upsert failed", error);
    return json({ ok: false, error: "No se pudo guardar. Inténtelo nuevamente o comuníquese con la curia." }, 500);
  }
};
