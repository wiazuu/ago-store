import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/shop/InfoPage";
import { useStoreContent } from "@/hooks/use-store-content";

export const Route = createFileRoute("/sobre")({
  head: () => ({ meta: [{ title: "Sobre a agô" }] }),
  component: About,
});

function About() {
  const { institutional, home, appearance } = useStoreContent();
  return (
    <InfoPage
      kicker="Nossa história"
      title={home.aboutShort.title || `Sobre a ${appearance.brandName}`}
    >
      <p className="whitespace-pre-line">
        {institutional.about ||
          home.aboutShort.text ||
          appearance.slogan ||
          "Estamos preparando esta página. Enquanto isso, conheça nossos produtos."}
      </p>
      {institutional.howItWorks && (
        <>
          <h2 className="pt-4 font-display text-2xl text-foreground">Como funciona</h2>
          <p className="whitespace-pre-line">{institutional.howItWorks}</p>
        </>
      )}
    </InfoPage>
  );
}
