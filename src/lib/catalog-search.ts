import { z } from "zod";
import { sortLabels, type CatalogQuery, type SortKey } from "@/lib/catalog-types";

/** Parâmetros da vitrine na URL, para que qualquer filtro possa ser compartilhado. */
export const catalogSearchSchema = z.object({
  busca: z.coerce.string().max(100).optional().catch(undefined),
  marca: z.coerce.string().max(500).optional().catch(undefined),
  min: z.coerce.number().min(0).optional().catch(undefined),
  max: z.coerce.number().min(0).optional().catch(undefined),
  disponivel: z.coerce.boolean().optional().catch(undefined),
  oferta: z.coerce.boolean().optional().catch(undefined),
  novidade: z.coerce.boolean().optional().catch(undefined),
  filtros: z.coerce.string().max(1500).optional().catch(undefined),
  ordem: z
    .enum(Object.keys(sortLabels) as [SortKey, ...SortKey[]])
    .optional()
    .catch(undefined),
  pagina: z.coerce.number().int().min(1).max(10_000).optional().catch(undefined),
});
export type CatalogSearch = z.infer<typeof catalogSearchSchema>;

const list = (value?: string) => (value ? value.split(",").filter(Boolean) : []);

/** "tipo:seca,fresca;gluten:false" vira { tipo: ["seca", "fresca"], gluten: ["false"] }. */
export function parseAttributeFilters(value?: string): Record<string, string[]> {
  return Object.fromEntries(
    (value ?? "").split(";").flatMap((part) => {
      const index = part.indexOf(":");
      if (index < 1) return [];
      const values = list(part.slice(index + 1)).map((item) => {
        try {
          return decodeURIComponent(item);
        } catch {
          return item;
        }
      });
      return values.length ? [[part.slice(0, index), values]] : [];
    }),
  );
}
export function formatAttributeFilters(filters: Record<string, string[]>) {
  return (
    Object.entries(filters)
      .filter(([, values]) => values.length)
      .map(([slug, values]) => `${slug}:${values.map(encodeURIComponent).join(",")}`)
      .join(";") || undefined
  );
}

export const toggleValue = (values: string[], value: string) =>
  values.includes(value) ? values.filter((item) => item !== value) : [...values, value];

export const toCatalogQuery = (search: CatalogSearch): CatalogQuery => ({
  busca: search.busca,
  marca: list(search.marca),
  min: search.min,
  max: search.max,
  disponivel: search.disponivel,
  oferta: search.oferta,
  novidade: search.novidade,
  atributos: parseAttributeFilters(search.filtros),
  ordem: search.ordem,
  pagina: search.pagina,
});
export const brandList = (search: CatalogSearch) => list(search.marca);
