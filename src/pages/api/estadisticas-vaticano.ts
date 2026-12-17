import type { APIRoute } from "astro";
import { query } from "../../lib/db";
import { nullableText } from "../../lib/gymkanaSchema";
import { parishFullName, parishSlug, vaticanStatsSchema } from "../../lib/estadisticasVaticano";

export const prerender = false;

const ACCESS_CODE = process.env.ESTADISTICAS_CODIGO ?? "";
const DUPLICADO =
  "Esta parroquia ya envió sus estadísticas para este año. Si necesita corregir datos, comuníquese con la Curia Arquidiocesana.";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

/** Verificación en vivo: ¿ya existe "Parroquia - Lugar" para el año? */
export const GET: APIRoute = async ({ url }) => {
  const anio = Number(url.searchParams.get("anio"));
  const parroquia = url.searchParams.get("parroquia") ?? "";
  const lugar = url.searchParams.get("lugar") ?? "";
  if (!anio || parroquia.trim().length < 3 || lugar.trim().length < 2) return json({ ok: true, existe: false });
  const slug = parishSlug(parishFullName(parroquia, lugar));
  try {
    const r = await query(`SELECT 1 FROM vatican_statistics WHERE report_year = $1 AND parish_slug = $2`, [anio, slug]);
    return json({ ok: true, existe: (r.rowCount ?? 0) > 0, nombre: parishFullName(parroquia, lugar) });
  } catch (error) {
    console.error("vatican_statistics check failed", error);
    return json({ ok: false }, 500);
  }
};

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

  const nombre = parishFullName(input.parroquia, input.lugar);
  const slug = parishSlug(nombre);
  if (!slug) return json({ ok: false, error: "Nombre de parroquia no válido." }, 400);

  try {
    // ON CONFLICT DO NOTHING: la restricción UNIQUE (año, parroquia) impide duplicados incluso con envíos simultáneos.
    const result = await query<{ id: string }>(
      `INSERT INTO vatican_statistics (
        report_year, parish_slug, parish_name, responsible_name, contact_phone,
        population, pct_catholic, pct_non_catholic, data
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
      ON CONFLICT (report_year, parish_slug) DO NOTHING
      RETURNING id`,
      [
        input.anio,
        slug,
        nombre,
        input.responsable,
        nullableText(input.telefono),
        input.poblacion,
        input.pct_catolicos,
        input.pct_no_catolicos,
        JSON.stringify(input.datos),
      ],
    );
    if (!result.rows[0]) {
      return json({ ok: false, error: DUPLICADO, issues: [{ path: "parroquia", message: `"${nombre}" ya está registrada.` }] }, 409);
    }
    return json({ ok: true, id: result.rows[0].id, nombre });
  } catch (error) {
    console.error("vatican_statistics insert failed", error);
    return json({ ok: false, error: "No se pudo guardar. Inténtelo nuevamente o comuníquese con la Curia Arquidiocesana." }, 500);
  }
};
