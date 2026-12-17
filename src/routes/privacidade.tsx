import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/shop/InfoPage";
import { useStoreContent } from "@/hooks/use-store-content";

export const Route = createFileRoute("/privacidade")({
  head: () => ({ meta: [{ title: "Política de privacidade | agô" }] }),
  component: Privacy,
});

function Privacy() {
  const { institutional } = useStoreContent();
  return (
    <InfoPage kicker="Agô" title="Política de privacidade e LGPD">
      <p>
        Utilizamos os dados fornecidos pelo cliente para criar a conta, processar pagamentos,
        separar pedidos, realizar entregas e prestar atendimento. Dados financeiros são processados
        pela Stripe e não são armazenados pela Agô.
      </p>
      <p>
        O cliente pode solicitar correção ou exclusão de seus dados pelo canal de atendimento
        informado no site, respeitadas as obrigações legais e fiscais de conservação.
      </p>
      {institutional.privacy && <p className="whitespace-pre-line">{institutional.privacy}</p>}
    </InfoPage>
  );
}
