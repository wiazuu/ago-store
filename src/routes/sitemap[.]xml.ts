import { createFileRoute } from "@tanstack/react-router";
import { listSitemapEntries } from "@/lib/catalog.server";

const escapeXml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const base = (process.env.PUBLIC_SITE_URL || new URL(request.url).origin).replace(
          /\/$/,
          "",
        );
        const { products, categories, collections } = await listSitemapEntries();
        const entries: { path: string; updatedAt?: string }[] = [
          ...["/", "/produtos", "/sobre", "/entregas", "/privacidade", "/termos"].map((path) => ({
            path,
          })),
          ...categories.map((slug) => ({ path: `/categoria/${slug}` })),
          ...collections.map((slug) => ({ path: `/colecao/${slug}` })),
          ...products.map(({ slug, updatedAt }) => ({ path: `/produto/${slug}`, updatedAt })),
        ];
        const body = entries
          .map(
            ({ path, updatedAt }) =>
              `<url><loc>${escapeXml(base + path)}</loc>${updatedAt ? `<lastmod>${updatedAt}</lastmod>` : ""}</url>`,
          )
          .join("");
        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`,
          {
            headers: {
              "Content-Type": "application/xml; charset=utf-8",
              "Cache-Control": "public, max-age=3600",
            },
          },
        );
      },
    },
  },
});
