import { createFileRoute, Link } from "@tanstack/react-router";
import { ClipboardList } from "lucide-react";
import { InventoryTable, inventorySearch } from "@/components/admin/InventoryTable";
import { PageHeader } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/central-agons-92x/estoque")({
  validateSearch: inventorySearch,
  component: Inventory,
});

function Inventory() {
  return (
    <>
      <PageHeader
        title="Estoque"
        description="Disponível é o que está na prateleira menos o que foi reservado por pedidos aguardando pagamento."
      >
        <Button asChild variant="outline">
          <Link to="/central-agons-92x/movimentacoes">
            <ClipboardList /> Movimentações
          </Link>
        </Button>
      </PageHeader>
      <InventoryTable search={Route.useSearch()} canMove />
    </>
  );
}
