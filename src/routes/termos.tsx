import { createFileRoute, Link } from "@tanstack/react-router";
import { InfoPage } from "@/components/shop/InfoPage";
import { useStoreContent } from "@/hooks/use-store-content";

export const Route = createFileRoute("/termos")({
  head: () => ({ meta: [{ title: "Termos de uso e compra | agô" }] }),
  component: Terms,
});

function Terms() {
  const { institutional } = useStoreContent();
  return (
    <InfoPage kicker="Transparência" title="Termos de uso e compra">
      <p>
        Ao concluir um pedido, o cliente confirma que revisou os itens, dados de contato, forma de
        recebimento, endereço, data e período escolhidos.
      </p>
      <p>
        Preços e disponibilidade são conferidos no momento do pagamento. Alterações e cancelamentos
        seguem as condições da{" "}
        <Link to="/entregas" className="font-semibold text-primary-dark hover:underline">
          política de entrega
        </Link>
        .
      </p>
      <p>
        As imagens são ilustrativas e as embalagens podem mudar conforme o fabricante. Pessoas com
        alergias devem consultar os alergênicos na página e no rótulo de cada produto antes de
        consumir.
      </p>
      {institutional.terms && <p className="whitespace-pre-line">{institutional.terms}</p>}
    </InfoPage>
  );
}
