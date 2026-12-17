import { createFileRoute } from "@tanstack/react-router";
import { Catalog, CatalogPending } from "@/components/shop/Catalog";
import { catalogSearchSchema } from "@/lib/catalog-search";
import { hasFilters, pageHead, withPage } from "@/lib/seo";
import { loadCatalog } from "@/lib/store.functions";

export const Route = createFileRoute("/produtos")({
  validateSearch: catalogSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps, parentMatchPromise }) => {
    const [data, parent] = await Promise.all([
      loadCatalog({ data: { search: deps } }),
      parentMatchPromise,
    ]);
    return { ...data, search: deps, siteUrl: parent.loaderData?.siteUrl ?? "" };
  },
  head: ({ loaderData }) =>
    loaderData
      ? pageHead({
          title: `${heading(loaderData.search)} | agô`,
          description: "Todos os produtos do empório agô, com entrega agendada ou retirada.",
          path: withPage("/produtos", loaderData.page.page),
          siteUrl: loaderData.siteUrl,
          noindex: hasFilters(loaderData.search),
        })
      : {},
  pendingComponent: CatalogPending,
  component: ProductsPage,
});

const heading = (search: { busca?: string; oferta?: boolean; novidade?: boolean }) =>
  search.busca
    ? `Busca por “${search.busca}”`
    : search.oferta
      ? "Ofertas"
      : search.novidade
        ? "Novidades"
        : "Todos os produtos";

function ProductsPage() {
  const { page, facets } = Route.useLoaderData();
  const search = Route.useSearch();
  const title = heading(search);
  return (
    <Catalog
      title={title}
      kicker="Empório agô"
      breadcrumbs={[{ name: title }]}
      search={search}
      page={page}
      facets={facets}
    />
  );
}
