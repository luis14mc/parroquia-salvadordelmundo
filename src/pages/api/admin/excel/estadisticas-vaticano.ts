import type { APIRoute } from "astro";
import ExcelJS from "exceljs";
import { defaultReportYear, statKeys, statLabels } from "../../../../lib/estadisticasVaticano";
import { loadVaticanStats } from "../estadisticas-vaticano";
import { arquidiocesis } from "../../../../config/arquidiocesis";

export const prerender = false;

const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF26348B" } };
const SECTION_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF4D1" } };
const BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFE0E0E0" } },
  left: { style: "thin", color: { argb: "FFE0E0E0" } },
  right: { style: "thin", color: { argb: "FFE0E0E0" } },
  bottom: { style: "thin", color: { argb: "FFE0E0E0" } },
};

function styleHeader(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = HEADER_FILL;
  row.alignment = { vertical: "middle", wrapText: true };
  row.height = 32;
}

export const GET: APIRoute = async ({ url }) => {
  const year = Number(url.searchParams.get("anio")) || defaultReportYear();
  try {
    const stats = await loadVaticanStats(year);
    const wb = new ExcelJS.Workbook();
    wb.creator = arquidiocesis.name;
    wb.created = new Date();

    // Hoja 1: totales con el mismo orden del formato oficial
    const res = wb.addWorksheet(`Totales ${year}`);
    res.columns = [{ width: 62 }, { width: 14 }];
    res.addRow([arquidiocesis.name.toUpperCase()]).font = { bold: true, size: 14, color: { argb: "FF26348B" } };
    res.addRow([`Estadísticas para el Vaticano — 1 de enero al 31 de diciembre de ${year}`]).font = { bold: true, size: 13 };
    res.addRow([`Parroquias que respondieron: ${stats.parroquias}`]);
    res.addRow([]);
    styleHeader(res.addRow(["Descripción", "Total"]));
    res.addRow(["Población total (aprox.)", stats.poblacion]);
    res.addRow(["Católicos (% ponderado por población)", stats.pctCatolicosPonderado ?? "—"]);
    for (const s of stats.secciones) {
      const h = res.addRow([s.titulo.toUpperCase()]);
      h.font = { bold: true, color: { argb: "FF26348B" } };
      h.fill = SECTION_FILL;
      for (const i of s.items) {
        if (i.grupo) res.addRow([i.grupo]).font = { bold: true };
        res.addRow([`${i.sub ? "     • " : ""}${i.label}`, i.valor]);
      }
      if (s.total !== null) res.addRow(["TOTAL", s.total]).font = { bold: true };
    }
    res.eachRow((r, n) => { if (n >= 4) r.eachCell((c) => (c.border = BORDER)); });

    // Hoja 2: una fila por parroquia (para tabular / pivotear)
    const det = wb.addWorksheet(`Por parroquia ${year}`, { views: [{ state: "frozen", ySplit: 1, xSplit: 1 }] });
    const headers = ["Parroquia", "Responsable", "Teléfono", "Población", "% Católicos", "% No católicos",
      ...statKeys.map((k) => statLabels[k]), "Envíos", "Última actualización"];
    det.columns = headers.map((h, i) => ({ header: h, width: i === 0 ? 32 : i < 3 ? 22 : 14 }));
    styleHeader(det.getRow(1));
    det.getRow(1).height = 60;
    for (const r of stats.rows) {
      det.addRow([
        r.parish_name, r.responsible_name, r.contact_phone ?? "", r.population,
        Number(r.pct_catholic), Number(r.pct_non_catholic),
        ...statKeys.map((k) => Number(r.data?.[k]) || 0),
        r.submissions, new Date(r.updated_at).toISOString().split("T")[0],
      ]);
    }
    const totalRow = det.addRow([
      "TOTAL", "", "", stats.poblacion, "", "", ...statKeys.map((k) => stats.totales[k]), "", "",
    ]);
    totalRow.font = { bold: true };
    totalRow.fill = SECTION_FILL;
    det.eachRow((r) => r.eachCell((c) => (c.border = BORDER)));

    const buffer = await wb.xlsx.writeBuffer();
    return new Response(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="estadisticas-vaticano-${year}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("admin vatican xlsx failed", error);
    return new Response("No se pudo generar el archivo.", { status: 500 });
  }
};
