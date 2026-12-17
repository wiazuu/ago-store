import { createFileRoute } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useState } from "react";
import { lastDays, PeriodPicker } from "@/components/admin/PeriodPicker";
import { RevenueChart } from "@/components/admin/SalesCharts";
import { DataTable, PageHeader, Panel, QueryState } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { downloadCsv, formatDate, useAdminQuery } from "@/lib/admin-client";
import { money } from "@/lib/format";

export const Route = createFileRoute("/central-agons-92x/relatorios")({ component: Reports });

function Reports() {
  const [period, setPeriod] = useState(() => lastDays(30));
  const query = useAdminQuery("sales", period);
  const suffix = `${period.de}-a-${period.ate}`;
  const csv = (label: string, run: () => void) => (
    <Button size="sm" variant="outline" onClick={run} aria-label={`Baixar CSV de ${label}`}>
      <Download /> CSV
    </Button>
  );
  return (
    <>
      <PageHeader
        title="Relatórios"
        description="Só entram pedidos pagos. Cancelados, devolvidos e reembolsados ficam de fora."
      >
        <PeriodPicker value={period} onChange={setPeriod} />
      </PageHeader>
      <QueryState query={query}>
        {(sales) => (
          <div className="space-y-6">
            <Panel
              title="Faturamento"
              actions={csv("faturamento", () =>
                downloadCsv(
                  `faturamento-${suffix}`,
                  ["Dia", "Pedidos", "Faturamento"],
                  sales.series.map((row) => [
                    formatDate(row.day),
                    row.orders,
                    row.revenueCents / 100,
                  ]),
                ),
              )}
            >
              <dl className="mb-5 flex flex-wrap gap-x-10 gap-y-3">
                {[
                  ["Total", money(sales.revenueCents)],
                  ["Pedidos", sales.orders],
                  ["Ticket médio", money(sales.averageTicketCents)],
                  ["Frete", money(sales.shippingCents)],
                  ["Descontos", money(sales.discountCents)],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="font-display text-xl">{value}</dd>
                  </div>
                ))}
              </dl>
              <RevenueChart series={sales.series} />
            </Panel>
            <div className="grid items-start gap-6 xl:grid-cols-2">
              <Panel
                title="Produtos"
                description={
                  sales.products.length === 50 ? "Os 50 mais vendidos do período." : undefined
                }
                actions={csv("produtos", () =>
                  downloadCsv(
                    `produtos-${suffix}`,
                    ["Produto", "SKU", "Quantidade", "Vendas"],
                    sales.products.map((row) => [
                      row.name,
                      row.sku ?? "",
                      row.qty,
                      row.revenueCents / 100,
                    ]),
                  ),
                )}
              >
                <DataTable
                  label="Vendas por produto"
                  head={[
                    "Produto",
                    { label: "Qtd.", right: true },
                    { label: "Vendas", right: true },
                  ]}
                >
                  {sales.products.map((row) => (
                    <tr key={row.name + row.sku}>
                      <td>
                        {row.name}
                        {row.sku && (
                          <div className="font-mono text-xs text-muted-foreground">{row.sku}</div>
                        )}
                      </td>
                      <td className="text-right">{row.qty}</td>
                      <td className="whitespace-nowrap text-right">{money(row.revenueCents)}</td>
                    </tr>
                  ))}
                </DataTable>
              </Panel>
              <Panel
                title="Categorias"
                actions={csv("categorias", () =>
                  downloadCsv(
                    `categorias-${suffix}`,
                    ["Categoria", "Quantidade", "Vendas"],
                    sales.categories.map((row) => [row.name, row.qty, row.revenueCents / 100]),
                  ),
                )}
              >
                <DataTable
                  label="Vendas por categoria"
                  head={[
                    "Categoria",
                    { label: "Qtd.", right: true },
                    { label: "Vendas", right: true },
                  ]}
                >
                  {sales.categories.map((row) => (
                    <tr key={row.name}>
                      <td>{row.name}</td>
                      <td className="text-right">{row.qty}</td>
                      <td className="whitespace-nowrap text-right">{money(row.revenueCents)}</td>
                    </tr>
                  ))}
                </DataTable>
              </Panel>
            </div>
          </div>
        )}
      </QueryState>
    </>
  );
}
