import { createFileRoute, notFound } from "@tanstack/react-router";
import { Catalog, CatalogPending } from "@/components/shop/Catalog";
import { catalogSearchSchema } from "@/lib/catalog-search";
import { breadcrumbLd, hasFilters, pageHead, withPage } from "@/lib/seo";
import { loadCatalog } from "@/lib/store.functions";

export const Route = createFileRoute("/categoria/$slug")({
  validateSearch: catalogSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps, params, parentMatchPromise }) => {
    const [{ category, page, facets }, parent] = await Promise.all([
      loadCatalog({ data: { search: deps, categoria: params.slug } }),
      parentMatchPromise,
    ]);
    if (!category) throw notFound();
    return { category, page, facets, search: deps, siteUrl: parent.loaderData?.siteUrl ?? "" };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { category: data, page, siteUrl, search } = loaderData;
    const path = `/categoria/${data.category.slug}`;
    return pageHead({
      title: data.seoTitle || `${data.category.name} | agô`,
      description: data.seoDescription || data.category.description,
      image: data.category.image || undefined,
      path: withPage(path, page.page),
      siteUrl,
      noindex: hasFilters(search),
      jsonLd: [
        breadcrumbLd(siteUrl, [
          { name: "Início", path: "/" },
          ...data.breadcrumbs.map((item) => ({
            name: item.name,
            path: `/categoria/${item.slug}`,
          })),
        ]),
      ],
    });
  },
  pendingComponent: CatalogPending,
  component: CategoryPage,
});

function CategoryPage() {
  const { category: data, page, facets } = Route.useLoaderData();
  const search = Route.useSearch();
  return (
    <Catalog
      title={data.category.name}
      description={data.category.description}
      image={data.category.image}
      seoText={data.seoText}
      breadcrumbs={data.breadcrumbs.map((item) => ({
        name: item.name,
        href: `/categoria/${item.slug}`,
      }))}
      subcategories={data.category.children}
      search={search}
      page={page}
      facets={facets}
    />
  );
}
