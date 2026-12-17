import { createFileRoute } from "@tanstack/react-router";
import { ProductList, productListSearch } from "@/components/admin/ProductList";

export const Route = createFileRoute("/central-agons-92x/combos")({
  validateSearch: productListSearch,
  component: Page,
});

function Page() {
  return <ProductList search={Route.useSearch()} combos />;
}
