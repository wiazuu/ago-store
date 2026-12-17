import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { lastDays, PeriodPicker } from "@/components/admin/PeriodPicker";
import { RankedList, RevenueChart } from "@/components/admin/SalesCharts";
import { PageHeader, Panel, QueryState } from "@/components/admin/ui";
import { useAdminQuery } from "@/lib/admin-client";
import { money } from "@/lib/format";

export const Route = createFileRoute("/central-agons-92x/")({ component: Dashboard });

const base = "/central-agons-92x";

function Dashboard() {
  const [period, setPeriod] = useState(() => lastDays(30));
  const query = useAdminQuery("dashboard", period, { refetchInterval: 60_000 });
  return (
    <>
      <PageHeader title="Visão geral">
        <PeriodPicker value={period} onChange={setPeriod} />
      </PageHeader>
      <QueryState query={query}>
        {(data) => {
          const { sales, attention } = data;
          const alerts: {
            show: number;
            text: string[];
            to: string;
            search?: object;
          }[] = [
            {
              show: attention.toPick,
              text: ["pedido para separar", "pedidos para separar"],
              to: "pedidos",
              search: { status: "separar" },
            },
            {
              show: attention.toShip,
              text: ["pedido embalado esperando saída", "pedidos embalados esperando saída"],
              to: "entregas",
            },
            {
              show: attention.toRefund,
              text: ["pedido com reembolso pendente", "pedidos com reembolso pendente"],
              to: "pedidos",
              search: { status: "reembolsar" },
            },
            {
              show: data.soldOut,
              text: ["variação esgotada", "variações esgotadas"],
              to: "estoque",
              search: { situacao: "esgotados" },
            },
            {
              show: data.low,
              text: ["variação com estoque baixo", "variações com estoque baixo"],
              to: "estoque",
              search: { situacao: "baixo" },
            },
            {
              show: attention.failedEmails,
              text: ["e-mail não enviado", "e-mails não enviados"],
              to: "notificacoes",
            },
            {
              show: attention.subscriptions,
              text: ["assinatura antiga ainda ativa", "assinaturas antigas ainda ativas"],
              to: "assinaturas",
            },
          ].filter((item) => item.show > 0);
          return (
            <div className="space-y-6">
              <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {(
                  [
                    ["Faturamento", money(sales.revenueCents)],
                    ["Pedidos pagos", sales.orders],
                    ["Ticket médio", money(sales.averageTicketCents)],
                    ["Novos clientes", `${data.newCustomers} de ${data.customers}`],
                    ["Produtos à venda", data.activeProducts],
                    ["Variações esgotadas", data.soldOut],
                    ["Estoque baixo", data.low],
                    ["Descontos dados", money(sales.discountCents)],
                  ] as [string, ReactNode][]
                ).map(([label, value]) => (
                  <div key={label} className="rounded-2xl bg-card p-4 brand-shadow sm:p-5">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="mt-1 font-display text-2xl">{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
                <Panel title="Faturamento">
                  <RevenueChart series={sales.series} />
                </Panel>
                <section className="rounded-2xl bg-charcoal p-5 text-cream sm:p-6">
                  <h2 className="font-display text-xl">Precisa de você</h2>
                  {alerts.length ? (
                    <ul className="mt-3 divide-y divide-cream/15">
                      {alerts.map((item) => (
                        <li key={item.text[1]}>
                          <Link
                            to={`${base}/${item.to}` as string}
                            search={item.search as never}
                            className="flex items-center gap-3 py-3 text-sm hover:text-primary"
                          >
                            <strong className="min-w-10 font-display text-2xl text-primary">
                              {item.show}
                            </strong>
                            <span className="flex-1">{item.text[item.show === 1 ? 0 : 1]}</span>
                            <ChevronRight className="h-4 w-4" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm text-cream/75">Nada pendente agora.</p>
                  )}
                </section>
              </div>

              <div className="grid items-start gap-6 lg:grid-cols-2">
                <Panel title="Mais vendidos">
                  <RankedList
                    empty="Nenhuma venda no período."
                    rows={sales.products.slice(0, 8).map((row) => ({
                      name: row.name,
                      detail: row.sku ?? "",
                      value: row.qty,
                      text: `${row.qty} un`,
                    }))}
                  />
                </Panel>
                <Panel title="Vendas por categoria">
                  <RankedList
                    empty="Nenhuma venda no período."
                    rows={sales.categories.slice(0, 8).map((row) => ({
                      name: row.name,
                      value: row.revenueCents,
                      text: money(row.revenueCents),
                    }))}
                  />
                </Panel>
              </div>

              {data.outdated.length > 0 && (
                <section className="rounded-2xl border border-primary/40 bg-orange-soft p-5">
                  <h2 className="flex items-center gap-2 font-display text-xl">
                    <AlertTriangle className="h-5 w-5" /> Textos que ainda falam de refeições
                  </h2>
                  <p className="mt-1 text-sm">
                    Foram escritos antes da mudança para empório. Revise e publique a nova versão.
                  </p>
                  <ul className="mt-3 list-inside list-disc text-sm">
                    {data.outdated.map((place) => (
                      <li key={place}>{place}</li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          );
        }}
      </QueryState>
    </>
  );
}
