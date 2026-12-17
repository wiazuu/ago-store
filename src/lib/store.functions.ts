import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { appearance, homeConfig, institutional } from "@/data/defaults";
import type { SiteContent } from "@/data/types";
import { catalogSearchSchema, toCatalogQuery } from "@/lib/catalog-search";
import type { CategoryNode } from "@/lib/catalog-types";

const slug = z.string().min(1).max(160);

export type StoreShell = SiteContent & { categories: CategoryNode[]; siteUrl: string };

export const loadShell = createServerFn({ method: "GET" }).handler(
  async (): Promise<StoreShell> => {
    const siteUrl = (process.env.PUBLIC_SITE_URL || "").replace(/\/$/, "");
    try {
      const [{ publicBanners, readSiteContent }, { getCategoryTree }] = await Promise.all([
        import("@/lib/admin-content.server"),
        import("@/lib/catalog.server"),
      ]);
      const [content, categories] = await Promise.all([readSiteContent(), getCategoryTree()]);
      return { ...content, banners: publicBanners(content.banners), categories, siteUrl };
    } catch (error) {
      console.error("ago.store.shell_failed", error);
      return {
        home: homeConfig,
        institutional,
        appearance,
        banners: [],
        categories: [],
        siteUrl,
      };
    }
  },
);

export const loadHome = createServerFn({ method: "GET" }).handler(async () => {
  const { getHomeSections } = await import("@/lib/catalog.server");
  return getHomeSections();
});

export const loadCatalog = createServerFn({ method: "GET" })
  .validator(
    z.object({
      search: catalogSearchSchema,
      categoria: slug.optional(),
      colecao: slug.optional(),
    }),
  )
  .handler(async ({ data }) => {
    const catalog = await import("@/lib/catalog.server");
    const query = {
      ...toCatalogQuery(data.search),
      categoria: data.categoria,
      colecao: data.colecao,
    };
    const [category, collection, page, facets] = await Promise.all([
      data.categoria ? catalog.getCategoryPage(data.categoria) : null,
      data.colecao ? catalog.getCollection(data.colecao) : null,
      catalog.listProducts(query),
      catalog.getFacets(query),
    ]);
    return { category, collection, page, facets };
  });

export const loadProduct = createServerFn({ method: "GET" })
  .validator(z.object({ slug }))
  .handler(async ({ data }) => {
    const { getProductDetail } = await import("@/lib/catalog.server");
    return getProductDetail(data.slug);
  });

export const loadSuggestions = createServerFn({ method: "GET" })
  .validator(z.object({ term: z.string().max(100) }))
  .handler(async ({ data }) => {
    const { suggest } = await import("@/lib/catalog.server");
    return suggest(data.term);
  });

export const loadDeliveryInfo = createServerFn({ method: "GET" }).handler(async () => {
  const [{ listDeliveryRegions }, { getLogistics }] = await Promise.all([
    import("@/lib/logistics.server"),
    import("@/lib/settings.server"),
  ]);
  const [regions, settings] = await Promise.all([listDeliveryRegions(), getLogistics()]);
  return {
    deliveryEnabled: settings.deliveryEnabled,
    pickupEnabled: settings.pickupEnabled,
    leadDays: settings.leadDays,
    pickupAddress: settings.pickupAddress,
    pickupInstructions: settings.pickupInstructions,
    windows: settings.windows
      .filter((item) => item.active)
      .map(({ id, label, hours }) => ({ id, label, hours })),
    regions: regions.map(({ name, feeCents, freeAboveCents, extraDays }) => ({
      name,
      feeCents,
      freeAboveCents,
      extraDays,
    })),
  };
});
export type DeliveryInfo = Awaited<ReturnType<typeof loadDeliveryInfo>>;
