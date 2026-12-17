import { createFileRoute } from "@tanstack/react-router";
import { OrderList, orderListSearch } from "@/components/admin/OrderList";
import { PageHeader } from "@/components/admin/ui";

export const Route = createFileRoute("/central-agons-92x/pedidos")({
  validateSearch: orderListSearch,
  component: Orders,
});

function Orders() {
  return (
    <>
      <PageHeader title="Pedidos" description="Abra um pedido para separar, conferir e embalar." />
      <OrderList
        search={Route.useSearch()}
        defaultStatus="abertos"
        groups={[
          { value: "abertos", label: "Em aberto" },
          { value: "aguardando-pagamento", label: "Aguardando pagamento" },
          { value: "separar", label: "Separar" },
          { value: "enviar", label: "Embalados" },
          { value: "caminho", label: "Enviados ou prontos" },
          { value: "concluidos", label: "Concluídos" },
          { value: "encerrados", label: "Encerrados" },
          { value: "reembolsar", label: "Reembolsar" },
          { value: "todos", label: "Todos" },
        ]}
      />
    </>
  );
}
