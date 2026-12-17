import { z } from "zod";

/**
 * Formato oficial de estadísticas anuales para el Vaticano.
 * Cada campo numérico se guarda como columna en `vatican_statistics.data` (JSONB)
 * y se suma por año en el panel administrativo.
 */

export type StatItem = { key: string; label: string; sub?: boolean; /** Subtítulo sin casilla que se muestra antes de este campo. */ grupo?: string };
export type StatSection = {
  id: string;
  titulo: string;
  items: StatItem[];
  /** Claves que forman el TOTAL de la sección. Si no existe, la sección no muestra total. */
  total?: string[];
};

export const statSections: StatSection[] = [
  {
    id: "sacerdotes",
    titulo: "1. Sacerdotes en la parroquia",
    items: [
      { key: "sac_diocesanos", label: "Incardinados en la diócesis", sub: true, grupo: "A) Diocesanos" },
      { key: "sac_fidei_donum", label: "Incardinados en otras diócesis (Fidei Donum)", sub: true },
      { key: "sac_religiosos", label: "B) Religiosos" },
      { key: "frailes_no_sacerdotes", label: "Frailes no sacerdotes", sub: true },
    ],
    // Sacerdotes = diocesanos (de aquí + Fidei Donum) + religiosos. Los frailes no sacerdotes no suman.
    total: ["sac_diocesanos", "sac_fidei_donum", "sac_religiosos"],
  },
  {
    id: "diaconos",
    titulo: "2. Diáconos en la parroquia",
    items: [{ key: "diaconos", label: "Diáconos" }],
  },
  {
    id: "bautismos",
    titulo: "3. Bautismos durante el año",
    items: [
      { key: "bau_0_1", label: "De 0 a 1 año" },
      { key: "bau_1_7", label: "De 1 a 7 años" },
      { key: "bau_mayor_7", label: "Mayores de 7 años" },
    ],
    total: ["bau_0_1", "bau_1_7", "bau_mayor_7"],
  },
  {
    id: "confirmaciones",
    titulo: "4. Confirmaciones durante el año",
    items: [{ key: "confirmaciones", label: "Confirmaciones" }],
  },
  {
    id: "comuniones",
    titulo: "5. Primeras comuniones durante el año",
    items: [{ key: "primeras_comuniones", label: "Primeras comuniones" }],
  },
  {
    id: "matrimonios",
    titulo: "6. Matrimonios",
    items: [
      { key: "mat_catolicos", label: "Entre católicos (bautizados)" },
      { key: "mat_mixtos", label: "Entre católico y no católico bautizado (protestante)" },
      { key: "mat_no_bautizado", label: "Entre católico y no bautizado" },
    ],
    total: ["mat_catolicos", "mat_mixtos", "mat_no_bautizado"],
  },
  {
    id: "educacion",
    titulo: "7. Centros de instrucción y educación",
    items: [
      { key: "edu_jardin", label: "Jardín de niños" },
      { key: "edu_primaria", label: "Enseñanza primaria o elemental" },
      { key: "edu_media", label: "Enseñanza media (inferior y superior)" },
    ],
    total: ["edu_jardin", "edu_primaria", "edu_media"],
  },
  {
    id: "asistenciales",
    titulo: "8. Centros asistenciales y sociales",
    items: [
      { key: "as_hospitales", label: "Hospitales" },
      { key: "as_dispensarios", label: "Dispensarios" },
      { key: "as_clinicas", label: "Clínicas" },
      { key: "as_ancianos", label: "Casa para ancianos, enfermos crónicos y minusválidos" },
      { key: "as_orfanatos", label: "Orfanato y otros centros para tutela de la infancia" },
      { key: "as_guarderias", label: "Guarderías infantiles" },
      { key: "as_emigrantes", label: "Asistencia a emigrantes, refugiados y prófugos" },
      { key: "as_otros", label: "Otros" },
    ],
    total: [
      "as_hospitales", "as_dispensarios", "as_clinicas", "as_ancianos",
      "as_orfanatos", "as_guarderias", "as_emigrantes", "as_otros",
    ],
  },
];

export const statKeys = statSections.flatMap((s) => s.items.map((i) => i.key));

/** Etiqueta de columna (Excel, errores): incluye el subtítulo del grupo si lo hay. */
export const statLabels: Record<string, string> = Object.fromEntries(
  statSections.flatMap((s) => {
    let grupo = "";
    return s.items.map((i) => {
      if (i.grupo) grupo = i.grupo.replace(/^[A-Z]\)\s*/, "");
      else if (!i.sub) grupo = "";
      return [i.key, i.sub && grupo ? `${grupo}: ${i.label}` : i.label];
    });
  }),
);

/** Año que se reporta por defecto: hasta marzo se reporta el año anterior. */
export function defaultReportYear(now = new Date()) {
  return now.getMonth() <= 2 ? now.getFullYear() - 1 : now.getFullYear();
}

const count = z.coerce
  .number({ error: "Debe ser un número." })
  .int("Debe ser un número entero.")
  .min(0, "No puede ser negativo.")
  .max(1_000_000, "El número es demasiado grande.");

const pct = z.coerce.number().min(0, "No puede ser negativo.").max(100, "No puede pasar de 100.");

export const vaticanStatsSchema = z.object({
  anio: z.coerce.number().int().min(2000).max(2100),
  parroquia: z
    .string()
    .trim()
    .min(3, "Escriba el nombre de la parroquia.")
    .max(150)
    .refine((v) => !v.includes(" - "), "Escriba el lugar en su propio campo, no junto al nombre."),
  lugar: z.string().trim().min(2, "Escriba el lugar de la parroquia (colonia, aldea o municipio).").max(150),
  responsable: z.string().trim().min(3, "Escriba el nombre de quien llena el formulario.").max(200),
  telefono: z.string().trim().max(30).optional().or(z.literal("")),
  poblacion: count,
  pct_catolicos: pct,
  pct_no_catolicos: pct,
  datos: z.object(Object.fromEntries(statKeys.map((k) => [k, count])) as Record<string, typeof count>),
  codigo: z.string().max(100).optional().or(z.literal("")),
  website: z.string().max(500).optional().or(z.literal("")),
});

export type VaticanStatsInput = z.infer<typeof vaticanStatsSchema>;

/** Nombre oficial con formato "Parroquia - Lugar". Ej.: "Salvador del Mundo - Cerro Grande". */
export function parishFullName(parroquia: string, lugar: string) {
  const clean = (v: string) => v.trim().replace(/\s+/g, " ").replace(/^parroquia\s+/i, "");
  return `${clean(parroquia)} - ${clean(lugar)}`;
}

/** Clave estable para detectar duplicados: ignora mayúsculas, tildes, espacios y palabras como "parroquia", "de", "el". */
export function parishSlug(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\b(parroquia|de|del|la|el|los|las)\b/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 120);
}

/** Avisos (no bloquean el envío) que se muestran en la pantalla de verificación. */
export function softWarnings(d: {
  poblacion: number;
  pct_catolicos: number;
  pct_no_catolicos: number;
  datos: Record<string, number>;
}) {
  const w: string[] = [];
  const pctSum = d.pct_catolicos + d.pct_no_catolicos;
  if (pctSum && Math.abs(pctSum - 100) > 0.5) w.push(`Católicos + no católicos suman ${+pctSum.toFixed(1)}%, no 100%.`);
  if (!d.poblacion) w.push("No indicó la población de la parroquia.");
  if (statKeys.every((k) => !d.datos[k])) w.push("Todos los números están en cero.");
  const bau = d.datos.bau_0_1 + d.datos.bau_1_7 + d.datos.bau_mayor_7;
  if (d.poblacion && bau > d.poblacion) w.push("Hay más bautismos que habitantes. Revise.");
  return w;
}
