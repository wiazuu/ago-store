import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const base = (process.env.PUBLIC_SITE_URL || new URL(request.url).origin).replace(
          /\/$/,
          "",
        );
        // O endereço do painel fica de fora de propósito: este arquivo é público. O servidor já
        // marca o painel com X-Robots-Tag: noindex.
        return new Response(
          [
            "User-agent: *",
            "Disallow: /api/",
            "Disallow: /checkout",
            "Disallow: /minha-conta",
            "Disallow: /pedido/",
            "",
            `Sitemap: ${base}/sitemap.xml`,
            "",
          ].join("\n"),
          {
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "Cache-Control": "public, max-age=3600",
            },
          },
        );
      },
    },
  },
});
