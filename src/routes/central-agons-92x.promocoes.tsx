import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  DateTimeField,
  ErrorMessage,
  FormErrors,
  NumberField,
  SelectField,
} from "@/components/admin/fields";
import {
  categoryOptions,
  ChosenList,
  ProductSearch,
  type Choice,
} from "@/components/admin/pickers";
import {
  ConfirmDialog,
  DataTable,
  EmptyState,
  PageHeader,
  Pager,
  Panel,
  QueryState,
  type Confirmation,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { useAdminAction, useAdminQuery } from "@/lib/admin-client";
import { money } from "@/lib/format";

export const Route = createFileRoute("/central-agons-92x/promocoes")({ component: Promotions });

type Scope = "category" | "brand" | "collection" | "products";

function Promotions() {
  const [page, setPage] = useState(1);
  const query = useAdminQuery("products", { situacao: "promocao", pagina: page });
  const [confirming, setConfirming] = useState<Confirmation | null>(null);
  const clear = useAdminAction("promotion.clear", { success: "Promoção encerrada." });
  return (
    <>
      <PageHeader
        title="Promoções"
        description="Aplique um desconto a vários produtos de uma vez. Para um preço exato, edite o produto."
      />
      <Apply onConfirm={setConfirming} />
      <h2 className="mb-3 mt-8 font-display text-xl">Produtos em promoção</h2>
      <QueryState query={query}>
        {({ products, total, pages, page: current }) =>
          products.length === 0 ? (
            <EmptyState title="Nenhum produto em promoção" />
          ) : (
            <>
              <div className="mb-3">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setConfirming({
                      title: `Encerrar a promoção de ${products.length} produtos?`,
                      description:
                        "Vale para os produtos desta página. Os preços normais voltam agora.",
                      confirm: "Encerrar promoções",
                      destructive: true,
                      run: () => clear.mutate({ productIds: products.map((row) => row.id) }),
                    })
                  }
                >
                  Encerrar todas desta página
                </Button>
              </div>
              <DataTable
                label="Produtos em promoção"
                head={["Produto", { label: "De", right: true }, { label: "Por", right: true }, ""]}
              >
                {products.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <Link
                        to="/central-agons-92x/produto/$id"
                        params={{ id: row.id }}
                        className="font-semibold hover:text-primary-dark"
                      >
                        {row.name}
                      </Link>
                    </td>
                    <td className="text-right text-muted-foreground">
                      <s>{money(row.promoListPriceCents ?? 0)}</s>
                    </td>
                    <td className="text-right font-semibold">{money(row.promoPriceCents ?? 0)}</td>
                    <td className="text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => clear.mutate({ productIds: [row.id] })}
                      >
                        Encerrar
                      </Button>
                    </td>
                  </tr>
                ))}
              </DataTable>
              <Pager
                page={current}
                pages={pages}
                total={total}
                unit={["produto", "produtos"]}
                onPage={setPage}
              />
            </>
          )
        }
      </QueryState>
      <ConfirmDialog value={confirming} onClose={() => setConfirming(null)} />
    </>
  );
}

function Apply({ onConfirm }: { onConfirm: (value: Confirmation) => void }) {
  const [scope, setScope] = useState<Scope>("category");
  const [scopeId, setScopeId] = useState("");
  const [chosen, setChosen] = useState<Choice[]>([]);
  const [percent, setPercent] = useState<number | null>(10);
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [endsAt, setEndsAt] = useState<string | null>(null);
  const categories = useAdminQuery("categories");
  const brands = useAdminQuery("brands");
  const collections = useAdminQuery("collections");
  const apply = useAdminAction("promotion.apply", {
    success: ({ products }) =>
      `Promoção aplicada em ${products} ${products === 1 ? "produto" : "produtos"}.`,
    onDone: () => setChosen([]),
  });
  const options =
    scope === "category"
      ? categoryOptions(categories.data ?? [])
      : ((scope === "brand" ? brands.data : collections.data) ?? [])
          .filter((row) => !row.archived)
          .map((row) => ({ value: row.id, label: row.name }));
  const ready = scope === "products" ? chosen.length > 0 : Boolean(scopeId);
  const target =
    scope === "products"
      ? `${chosen.length} produtos`
      : options.find((option) => option.value === scopeId)?.label.trim();
  return (
    <Panel title="Nova promoção">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onConfirm({
            title: `Aplicar ${percent}% em ${target}?`,
            description:
              "O preço promocional que esses produtos já tiverem é substituído. O preço normal não muda.",
            confirm: "Aplicar desconto",
            run: () =>
              apply.mutate({
                scope,
                scopeId: scope === "products" ? "" : scopeId,
                productIds: scope === "products" ? chosen.map((item) => item.id) : [],
                percent: percent ?? 0,
                startsAt,
                endsAt,
              }),
          });
        }}
      >
        <FormErrors error={apply.error}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <SelectField
              label="Aplicar em"
              value={scope}
              options={[
                { value: "category", label: "Uma categoria" },
                { value: "brand", label: "Uma marca" },
                { value: "collection", label: "Uma coleção" },
                { value: "products", label: "Produtos escolhidos" },
              ]}
              onChange={(value) => {
                setScope(value);
                setScopeId("");
              }}
            />
            {scope === "products" ? (
              <ProductSearch
                mode="product"
                label="Produtos"
                exclude={chosen.map((item) => item.id)}
                onPick={(item) => setChosen([...chosen, item])}
              />
            ) : (
              <SelectField
                label="Qual"
                name="scopeId"
                value={scopeId}
                placeholder="Escolha"
                options={options}
                hint={scope === "category" ? "Inclui as subcategorias." : undefined}
                onChange={setScopeId}
              />
            )}
            <NumberField
              label="Desconto"
              suffix="%"
              name="percent"
              required
              value={percent}
              onChange={setPercent}
            />
            <DateTimeField
              label="Começa em"
              name="startsAt"
              hint="Vazio, começa agora."
              value={startsAt}
              onChange={setStartsAt}
            />
            <DateTimeField
              label="Termina em"
              name="endsAt"
              hint="Vazio, vale até encerrar."
              value={endsAt}
              onChange={setEndsAt}
            />
          </div>
          {scope === "products" && (
            <div className="mt-4">
              <ChosenList items={chosen} empty="Nenhum produto escolhido." onChange={setChosen} />
            </div>
          )}
          <div className="mt-5 space-y-3">
            <ErrorMessage />
            <Button disabled={!ready || !percent || apply.isPending}>Aplicar promoção</Button>
          </div>
        </FormErrors>
      </form>
    </Panel>
  );
}
