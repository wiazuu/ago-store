import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { ProductSearch, type Choice } from "@/components/admin/pickers";
import { StockForm, type MoveType } from "@/components/admin/StockForm";
import {
  Badge,
  DataTable,
  EmptyState,
  FilterPills,
  PageHeader,
  Pager,
  Panel,
  QueryState,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { formatDateTime, useAdminQuery } from "@/lib/admin-client";

const types = ["entrada", "saida", "ajuste", "venda", "devolucao"] as const;
const labels: Record<(typeof types)[number], string> = {
  entrada: "Entrada",
  saida: "Saída",
  ajuste: "Ajuste",
  venda: "Venda",
  devolucao: "Devolução",
};

export const Route = createFileRoute("/central-agons-92x/movimentacoes")({
  validateSearch: z.object({
    tipo: z.enum(types).optional().catch(undefined),
    variante: z.string().uuid().optional().catch(undefined),
    pagina: z.number().int().min(1).optional().catch(undefined),
  }),
  component: Movements,
});

function Movements() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const query = useAdminQuery("movements", {
    tipo: search.tipo,
    variantId: search.variante,
    pagina: search.pagina,
  });
  const [target, setTarget] = useState<Choice | null>(null);
  const [type, setType] = useState<MoveType | null>(null);
  const update = (changes: Partial<typeof search>) =>
    void navigate({
      to: "/central-agons-92x/movimentacoes",
      search: { ...search, pagina: undefined, ...changes },
      replace: true,
    });
  return (
    <>
      <PageHeader
        title="Entradas, saídas e ajustes"
        description="Todo o histórico do estoque, com motivo e responsável. Vendas e devoluções entram sozinhas."
      />
      <Panel className="mb-6" title="Nova movimentação">
        <div className="grid items-end gap-4 lg:grid-cols-[1fr_auto]">
          {target ? (
            <div className="flex h-11 items-center justify-between rounded-xl bg-muted px-4 text-sm">
              <strong>{target.label}</strong>
              <button
                type="button"
                className="font-bold text-primary-dark hover:underline"
                onClick={() => setTarget(null)}
              >
                Trocar
              </button>
            </div>
          ) : (
            <ProductSearch mode="variant" onlySimple label="Produto" onPick={setTarget} />
          )}
          <div className="flex flex-wrap gap-2">
            {(["entrada", "saida", "ajuste"] as const).map((item) => (
              <Button
                key={item}
                variant={item === "entrada" ? "default" : "outline"}
                disabled={!target}
                onClick={() => setType(item)}
              >
                <Plus /> {labels[item]}
              </Button>
            ))}
          </div>
        </div>
      </Panel>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <FilterPills
          label="Tipo de movimentação"
          value={search.tipo ?? "todas"}
          options={[
            { value: "todas" as const, label: "Todas" },
            ...types.map((value) => ({ value, label: labels[value] })),
          ]}
          onChange={(value) => update({ tipo: value === "todas" ? undefined : value })}
        />
        {search.variante && (
          <Button size="sm" variant="outline" onClick={() => update({ variante: undefined })}>
            Mostrar todos os produtos
          </Button>
        )}
      </div>
      <QueryState query={query}>
        {({ movements, total, page, pages }) =>
          movements.length === 0 ? (
            <EmptyState title="Nenhuma movimentação" />
          ) : (
            <>
              <DataTable
                label="Movimentações de estoque"
                busy={query.isPlaceholderData}
                head={[
                  "Quando",
                  "Produto",
                  "Tipo",
                  { label: "Quantidade", right: true },
                  { label: "Saldo", right: true },
                  "Motivo e responsável",
                ]}
              >
                {movements.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap text-muted-foreground">
                      {formatDateTime(row.createdAt)}
                    </td>
                    <td>
                      <div className="font-semibold">
                        {[row.product, row.variant].filter(Boolean).join(" · ")}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {[row.sku, row.lot && `lote ${row.lot}`].filter(Boolean).join(" · ")}
                      </div>
                    </td>
                    <td>
                      <Badge tone={row.quantity > 0 ? "good" : "neutral"}>
                        {labels[row.type as keyof typeof labels] ?? row.type}
                      </Badge>
                    </td>
                    <td className="text-right font-semibold">
                      {row.quantity > 0 ? "+" : ""}
                      {row.quantity}
                    </td>
                    <td className="text-right">{row.balanceAfter}</td>
                    <td>
                      {row.reason}
                      <div className="text-xs text-muted-foreground">
                        {row.orderId ? (
                          <Link
                            to="/central-agons-92x/pedido/$id"
                            params={{ id: row.orderId }}
                            className="underline hover:text-primary-dark"
                          >
                            Pedido {row.orderId}
                          </Link>
                        ) : (
                          (row.actor ?? "Sistema")
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </DataTable>
              <Pager
                page={page}
                pages={pages}
                total={total}
                unit={["movimentação", "movimentações"]}
                onPage={(pagina) => update({ pagina })}
              />
            </>
          )
        }
      </QueryState>
      {target && type && (
        <StockForm
          target={{ variantId: target.id, label: target.label }}
          type={type}
          onClose={() => setType(null)}
        />
      )}
    </>
  );
}
