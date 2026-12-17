import { createFileRoute } from "@tanstack/react-router";
import { HomeSections } from "@/components/shop/HomeSections";
import { useStoreContent } from "@/hooks/use-store-content";
import { absoluteUrl, pageHead } from "@/lib/seo";
import { loadDeliveryInfo, loadHome } from "@/lib/store.functions";

export const Route = createFileRoute("/")({
  loader: async ({ parentMatchPromise }) => {
    const [sections, delivery, parent] = await Promise.all([
      loadHome(),
      loadDeliveryInfo(),
      parentMatchPromise,
    ]);
    return { sections, delivery, shell: parent.loaderData };
  },
  head: ({ loaderData }) => {
    const shell = loaderData?.shell;
    if (!shell) return {};
    const { home, appearance, institutional, siteUrl } = shell;
    return pageHead({
      title: home.seoTitle || appearance.brandName,
      description: home.seoDescription || appearance.slogan,
      image: home.hero.image || undefined,
      path: "/",
      siteUrl,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "Store",
          name: appearance.brandName,
          url: absoluteUrl(siteUrl, "/"),
          logo: absoluteUrl(siteUrl, appearance.logoUrl || "/icon.png"),
          ...(institutional.support.phone ? { telephone: institutional.support.phone } : {}),
          sameAs: Object.values(institutional.socials).filter(Boolean),
        },
        {
          "@context": "https://schema.org",
          "@type": "WebSite",
          url: absoluteUrl(siteUrl, "/"),
          potentialAction: {
            "@type": "SearchAction",
            target: `${absoluteUrl(siteUrl, "/produtos")}?busca={search_term_string}`,
            "query-input": "required name=search_term_string",
          },
        },
      ],
    });
  },
  component: HomePage,
});

function HomePage() {
  const { sections, delivery } = Route.useLoaderData();
  return <HomeSections sections={sections} shell={useStoreContent()} delivery={delivery} />;
}
