import { createFileRoute, notFound } from "@tanstack/react-router";
import { Catalog, CatalogPending } from "@/components/shop/Catalog";
import { catalogSearchSchema } from "@/lib/catalog-search";
import { hasFilters, pageHead, withPage } from "@/lib/seo";
import { loadCatalog } from "@/lib/store.functions";

export const Route = createFileRoute("/colecao/$slug")({
  validateSearch: catalogSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps, params, parentMatchPromise }) => {
    const [{ collection, page, facets }, parent] = await Promise.all([
      loadCatalog({ data: { search: deps, colecao: params.slug } }),
      parentMatchPromise,
    ]);
    if (!collection) throw notFound();
    return { collection, page, facets, search: deps, siteUrl: parent.loaderData?.siteUrl ?? "" };
  },
  head: ({ loaderData }) =>
    loaderData
      ? pageHead({
          title: `${loaderData.collection.name} | agô`,
          description: loaderData.collection.description,
          image: loaderData.collection.image || undefined,
          path: withPage(`/colecao/${loaderData.collection.slug}`, loaderData.page.page),
          siteUrl: loaderData.siteUrl,
          noindex: hasFilters(loaderData.search),
        })
      : {},
  pendingComponent: CatalogPending,
  component: CollectionPage,
});

function CollectionPage() {
  const { collection, page, facets } = Route.useLoaderData();
  const search = Route.useSearch();
  return (
    <Catalog
      title={collection.name}
      description={collection.description}
      image={collection.image}
      kicker="Seleção agô"
      breadcrumbs={[{ name: collection.name }]}
      search={search}
      page={page}
      facets={facets}
    />
  );
}
