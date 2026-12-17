import { createFileRoute } from "@tanstack/react-router";
import { InventoryTable, inventorySearch } from "@/components/admin/InventoryTable";
import { PageHeader } from "@/components/admin/ui";

export const Route = createFileRoute("/central-agons-92x/variacoes")({
  validateSearch: inventorySearch,
  component: Variants,
});

function Variants() {
  return (
    <>
      <PageHeader
        title="Variações"
        description="Cada tamanho, sabor ou versão à venda, com SKU e estoque próprios. Abra o produto para editar."
      />
      <InventoryTable search={Route.useSearch()} />
    </>
  );
}
