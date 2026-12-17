import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, History } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { StockForm, type MoveType, type StockTarget } from "@/components/admin/StockForm";
import {
  Badge,
  DataTable,
  EmptyState,
  FilterPills,
  Pager,
  QueryState,
  SearchInput,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { useAdminAction, useAdminQuery } from "@/lib/admin-client";
import { money } from "@/lib/format";

export const inventorySearch = z.object({
  busca: z.coerce.string().max(100).optional().catch(undefined),
  situacao: z.enum(["baixo", "esgotados"]).optional().catch(undefined),
  pagina: z.number().int().min(1).optional().catch(undefined),
});
type Search = z.infer<typeof inventorySearch>;

/** Uma linha por variação. No catálogo só consulta; no estoque também movimenta. */
export function InventoryTable({ search, canMove }: { search: Search; canMove?: boolean }) {
  const navigate = useNavigate();
  const query = useAdminQuery("inventory", search);
  const [moving, setMoving] = useState<{ target: StockTarget; type: MoveType } | null>(null);
  const minimum = useAdminAction("stock.minimum", { success: "Estoque mínimo atualizado." });
  const update = (changes: Partial<Search>) =>
    void navigate({
      to: ".",
      search: { ...search, pagina: undefined, ...changes } as never,
      replace: true,
    });

  return (
    <QueryState query={query}>
      {({ items, summary, total, page, pages }) => (
        <>
          {canMove && (
            <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
              {[
                ["Unidades em estoque", summary.units.toLocaleString("pt-BR")],
                ["Reservadas em pedidos", summary.reserved.toLocaleString("pt-BR")],
                ["Valor de custo", money(summary.costCents)],
                ["Estoque baixo", String(summary.low)],
                ["Esgotados", String(summary.soldOut)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl bg-card p-4 brand-shadow">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-1 font-display text-2xl">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <SearchInput
              value={search.busca ?? ""}
              placeholder="Produto, SKU ou código de barras"
              onSearch={(busca) => update({ busca: busca || undefined })}
            />
            <FilterPills
              label="Situação do estoque"
              value={search.situacao ?? "todos"}
              options={[
                { value: "todos", label: "Todos" },
                { value: "baixo", label: "Repor" },
                { value: "esgotados", label: "Esgotados" },
              ]}
              onChange={(value) => update({ situacao: value === "todos" ? undefined : value })}
            />
          </div>
          {items.length === 0 ? (
            <EmptyState
              title={
                search.situacao && !search.busca
                  ? "Nenhum alerta de estoque"
                  : "Nenhuma variação encontrada"
              }
            >
              {search.situacao && !search.busca
                ? "Todos os produtos estão acima do mínimo definido."
                : undefined}
            </EmptyState>
          ) : (
            <>
              <DataTable
                label="Estoque por variação"
                busy={query.isPlaceholderData}
                head={[
                  "Produto",
                  "SKU",
                  { label: "Em estoque", right: true },
                  { label: "Reservado", right: true },
                  { label: "Disponível", right: true },
                  { label: "Mínimo", right: true },
                  "",
                ]}
              >
                {items.map((row) => {
                  const label = [row.product, row.variant].filter(Boolean).join(" · ");
                  const target = { variantId: row.variantId, label, onHand: row.onHand };
                  return (
                    <tr key={row.variantId}>
                      <td>
                        <Link
                          to="/central-agons-92x/produto/$id"
                          params={{ id: row.productId }}
                          className="font-semibold hover:text-primary-dark"
                        >
                          {label}
                        </Link>
                        {!row.active && (
                          <span className="ml-2">
                            <Badge>Fora da loja</Badge>
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap font-mono text-xs">{row.sku ?? "—"}</td>
                      <td className="text-right">{row.onHand}</td>
                      <td className="text-right text-muted-foreground">{row.reserved}</td>
                      <td className="text-right">
                        {row.available <= 0 ? (
                          <Badge tone="bad">Esgotado</Badge>
                        ) : row.available <= row.minStock ? (
                          <Badge tone="warn">{row.available} · repor</Badge>
                        ) : (
                          <strong>{row.available}</strong>
                        )}
                      </td>
                      <td className="text-right">
                        {canMove ? (
                          <input
                            key={row.minStock}
                            type="number"
                            min={0}
                            defaultValue={row.minStock}
                            aria-label={`Estoque mínimo de ${label}`}
                            className="h-9 w-20 rounded-lg border bg-background px-2 text-right text-sm"
                            onKeyDown={(event) =>
                              event.key === "Enter" && event.currentTarget.blur()
                            }
                            onBlur={(event) => {
                              const value = Math.max(0, Math.round(Number(event.target.value)));
                              if (value !== row.minStock)
                                minimum.mutate({ variantId: row.variantId, minStock: value });
                            }}
                          />
                        ) : (
                          row.minStock
                        )}
                      </td>
                      <td className="whitespace-nowrap text-right">
                        {canMove && (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setMoving({ target, type: "entrada" })}
                            >
                              <ArrowDownToLine /> Entrada
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setMoving({ target, type: "saida" })}
                            >
                              <ArrowUpFromLine /> Saída
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setMoving({ target, type: "ajuste" })}
                            >
                              <ClipboardCheck /> Ajuste
                            </Button>
                            <Button asChild size="icon" variant="ghost">
                              <Link
                                to="/central-agons-92x/movimentacoes"
                                search={{ variante: row.variantId }}
                                aria-label={`Histórico de ${label}`}
                              >
                                <History />
                              </Link>
                            </Button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </DataTable>
              <Pager
                page={page}
                pages={pages}
                total={total}
                unit={["variação", "variações"]}
                onPage={(pagina) => update({ pagina })}
              />
            </>
          )}
          {moving && <StockForm {...moving} onClose={() => setMoving(null)} />}
        </>
      )}
    </QueryState>
  );
}
