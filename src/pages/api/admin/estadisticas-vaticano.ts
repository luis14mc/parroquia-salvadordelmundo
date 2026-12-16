import type { APIRoute } from "astro";
import { query } from "../../../lib/db";
import { defaultReportYear, statKeys, statSections } from "../../../lib/estadisticasVaticano";

export const prerender = false;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export type VaticanRow = {
  id: string;
  report_year: number;
  parish_name: string;
  responsible_name: string;
  contact_phone: string | null;
  population: number;
  pct_catholic: string;
  pct_non_catholic: string;
  data: Record<string, number>;
  submissions: number;
  created_at: string;
  updated_at: string;
};

export async function loadVaticanStats(year: number) {
  const result = await query<VaticanRow>(
    `SELECT id, report_year, parish_name, responsible_name, contact_phone, population,
            pct_catholic, pct_non_catholic, data, submissions, created_at, updated_at
     FROM vatican_statistics WHERE report_year = $1 ORDER BY parish_name`,
    [year],
  );
  const rows = result.rows;

  const totales: Record<string, number> = Object.fromEntries(
    statKeys.map((k) => [k, rows.reduce((a, r) => a + (Number(r.data?.[k]) || 0), 0)]),
  );
  const poblacion = rows.reduce((a, r) => a + (Number(r.population) || 0), 0);
  const catolicos = rows.reduce((a, r) => a + (Number(r.population) || 0) * (Number(r.pct_catholic) || 0) / 100, 0);
  const secciones = statSections.map((s) => ({
    id: s.id,
    titulo: s.titulo,
    items: s.items.map((i) => ({ ...i, valor: totales[i.key] })),
    total: s.total ? s.total.reduce((a, k) => a + totales[k], 0) : null,
  }));

  return {
    anio: year,
    parroquias: rows.length,
    poblacion,
    pctCatolicosPonderado: poblacion ? +(catolicos / poblacion * 100).toFixed(1) : null,
    totales,
    secciones,
    rows,
  };
}

export const GET: APIRoute = async ({ url }) => {
  const year = Number(url.searchParams.get("anio")) || defaultReportYear();
  try {
    const [stats, years] = await Promise.all([
      loadVaticanStats(year),
      query<{ report_year: number }>(`SELECT DISTINCT report_year FROM vatican_statistics ORDER BY report_year DESC`),
    ]);
    return json({ ok: true, anios: years.rows.map((r) => r.report_year), ...stats });
  } catch (error) {
    console.error("admin vatican stats failed", error);
    return json({ ok: false, error: "No se pudieron obtener las estadísticas." }, 500);
  }
};
