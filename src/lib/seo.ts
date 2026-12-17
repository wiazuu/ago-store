type Meta = {
  title: string;
  description?: string;
  image?: string;
  path: string;
  siteUrl: string;
  type?: "website" | "product";
  noindex?: boolean;
  jsonLd?: object[];
};

export const absoluteUrl = (siteUrl: string, path: string) =>
  /^https?:/.test(path) ? path : `${siteUrl}${path}`;

/** Metadados de uma página: título, descrição, canonical, Open Graph e dados estruturados. */
export function pageHead({
  title,
  description,
  image,
  path,
  siteUrl,
  type = "website",
  noindex,
  jsonLd = [],
}: Meta) {
  const url = absoluteUrl(siteUrl, path);
  return {
    meta: [
      { title },
      { property: "og:title", content: title },
      { property: "og:type", content: type },
      { property: "og:url", content: url },
      ...(description
        ? [
            { name: "description", content: description },
            { property: "og:description", content: description },
          ]
        : []),
      ...(image ? [{ property: "og:image", content: absoluteUrl(siteUrl, image) }] : []),
      ...(noindex ? [{ name: "robots", content: "noindex, follow" }] : []),
      ...jsonLd.map((item) => ({ "script:ld+json": item })),
    ],
    links: [{ rel: "canonical", href: url }],
  };
}

export const breadcrumbLd = (siteUrl: string, items: { name: string; path: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.name,
    item: absoluteUrl(siteUrl, item.path),
  })),
});

/** Páginas 2, 3… têm endereço canônico próprio; filtros e buscas ficam fora do índice. */
export const withPage = (path: string, page: number) =>
  page > 1 ? `${path}?pagina=${page}` : path;
export const hasFilters = (search: Record<string, unknown>) =>
  Object.entries(search).some(([key, value]) => key !== "pagina" && value !== undefined);
