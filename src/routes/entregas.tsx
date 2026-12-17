import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/shop/InfoPage";
import { useStoreContent } from "@/hooks/use-store-content";
import { leadTimeLabel, money } from "@/lib/format";
import { loadDeliveryInfo } from "@/lib/store.functions";

export const Route = createFileRoute("/entregas")({
  loader: () => loadDeliveryInfo(),
  head: () => ({ meta: [{ title: "Entregas, retiradas e cancelamentos | agô" }] }),
  component: DeliveryPolicy,
});

function DeliveryPolicy() {
  const info = Route.useLoaderData();
  const { institutional } = useStoreContent();
  return (
    <InfoPage kicker="Como você recebe" title="Entregas, retiradas e cancelamentos">
      {info.deliveryEnabled && info.regions.length > 0 && (
        <div>
          <h2 className="font-display text-xl text-foreground">Regiões e taxas de entrega</h2>
          <ul className="mt-2 divide-y border-y">
            {info.regions.map((region) => (
              <li key={region.name} className="flex flex-wrap justify-between gap-x-4 py-2.5">
                <span>
                  {region.name}
                  {region.extraDays > 0 &&
                    ` (+${region.extraDays} ${region.extraDays === 1 ? "dia" : "dias"} de prazo)`}
                </span>
                <span className="font-semibold text-foreground">
                  {region.feeCents ? money(region.feeCents) : "Grátis"}
                  {region.freeAboveCents && region.feeCents
                    ? ` · grátis acima de ${money(region.freeAboveCents)}`
                    : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {info.pickupEnabled && (
        <p>
          <strong>Retirada:</strong> sem taxa, na data e período escolhidos durante a compra.
          {info.pickupAddress ? ` Endereço: ${info.pickupAddress}.` : ""} {info.pickupInstructions}
        </p>
      )}
      <p>
        <strong>Agenda:</strong> há datas disponíveis {leadTimeLabel(info.leadDays)} após a compra.
        Datas podem fechar quando o limite de pedidos do dia for atingido.
      </p>
      {info.windows.some((item) => item.hours) && (
        <p>
          <strong>Períodos:</strong>{" "}
          {info.windows
            .map((item) => [item.label, item.hours].filter(Boolean).join(" "))
            .join(", ")}
          .
        </p>
      )}
      <p>
        <strong>Pagamento:</strong> pedidos que não forem pagos dentro do prazo são cancelados
        automaticamente e os produtos voltam para a loja.
      </p>
      <p>
        <strong>Alteração ou cancelamento:</strong> entre em contato antes do envio. Depois que o
        pedido sai para entrega ou é retirado, o caso segue como devolução.
      </p>
      {institutional.deliveryArea && (
        <p className="whitespace-pre-line">{institutional.deliveryArea}</p>
      )}
    </InfoPage>
  );
}
