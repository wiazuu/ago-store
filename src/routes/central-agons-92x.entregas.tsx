import { createFileRoute } from "@tanstack/react-router";
import { OrderList, orderListSearch } from "@/components/admin/OrderList";
import { PageHeader } from "@/components/admin/ui";

export const Route = createFileRoute("/central-agons-92x/entregas")({
  validateSearch: orderListSearch,
  component: Deliveries,
});

function Deliveries() {
  return (
    <>
      <PageHeader
        title="Entregas e retiradas"
        description="O que já está embalado e o que está a caminho ou esperando o cliente."
      />
      <OrderList
        search={Route.useSearch()}
        defaultStatus="enviar"
        groups={[
          { value: "enviar", label: "Embalados para sair" },
          { value: "enviado", label: "A caminho" },
          { value: "pronto-retirada", label: "Prontos para retirada" },
          { value: "concluidos", label: "Concluídos" },
        ]}
      />
    </>
  );
}
