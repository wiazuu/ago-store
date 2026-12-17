import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  Badge,
  DataTable,
  EmptyState,
  FilterPills,
  PageHeader,
  QueryState,
} from "@/components/admin/ui";
import { formatDate, useAdminQuery } from "@/lib/admin-client";

export const Route = createFileRoute("/central-agons-92x/lotes")({ component: Lots });

function Lots() {
  const query = useAdminQuery("lots");
  const [filter, setFilter] = useState<"todos" | "30" | "vencidos">("todos");
  return (
    <>
      <PageHeader
        title="Lotes e validade"
        description="O lote é opcional e nasce na entrada de estoque. Nas vendas, a loja baixa primeiro o que vence antes."
      />
      <QueryState query={query}>
        {(rows) => {
          const expired = rows.filter((row) => row.daysLeft !== null && row.daysLeft < 0);
          const soon = rows.filter(
            (row) => row.daysLeft !== null && row.daysLeft >= 0 && row.daysLeft <= 30,
          );
          const shown = filter === "vencidos" ? expired : filter === "30" ? soon : rows;
          return (
            <>
              <div className="mb-4">
                <FilterPills
                  label="Validade"
                  value={filter}
                  options={[
                    { value: "todos", label: "Todos", count: rows.length },
                    { value: "30", label: "Vencem em 30 dias", count: soon.length },
                    { value: "vencidos", label: "Vencidos", count: expired.length },
                  ]}
                  onChange={setFilter}
                />
              </div>
              {shown.length === 0 ? (
                <EmptyState title="Nenhum lote aqui">
                  {filter === "todos"
                    ? "Informe lote e validade ao registrar uma entrada para acompanhar por aqui."
                    : undefined}
                </EmptyState>
              ) : (
                <DataTable
                  label="Lotes"
                  head={["Produto", "Lote", "Validade", { label: "Quantidade", right: true }]}
                >
                  {shown.map((row) => (
                    <tr key={row.id}>
                      <td className="font-semibold">
                        {[row.product, row.variant].filter(Boolean).join(" · ")}
                      </td>
                      <td className="font-mono text-xs">{row.code}</td>
                      <td>
                        {formatDate(row.expiresAt)}{" "}
                        {row.daysLeft !== null && row.daysLeft < 0 ? (
                          <Badge tone="bad">Vencido</Badge>
                        ) : row.daysLeft !== null && row.daysLeft <= 30 ? (
                          <Badge tone="warn">
                            {row.daysLeft === 0 ? "Vence hoje" : `${row.daysLeft} dias`}
                          </Badge>
                        ) : null}
                      </td>
                      <td className="text-right">{row.quantity}</td>
                    </tr>
                  ))}
                </DataTable>
              )}
            </>
          );
        }}
      </QueryState>
    </>
  );
}
