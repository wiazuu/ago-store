import { createFileRoute, Link } from "@tanstack/react-router";
import { RotateCcw } from "lucide-react";
import { useState } from "react";
import {
  Badge,
  DataTable,
  EmptyState,
  FilterPills,
  PageHeader,
  QueryState,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { formatDateTime, useAdminAction, useAdminQuery } from "@/lib/admin-client";
import { emailTypeLabel } from "@/lib/email-types";

export const Route = createFileRoute("/central-agons-92x/notificacoes")({
  component: Notifications,
});

const states = {
  sent: ["Enviado", "good"],
  failed: ["Não enviado", "bad"],
  pending: ["Na fila", "neutral"],
  configuration_missing: ["Envio não configurado", "warn"],
} as const;

function Notifications() {
  const query = useAdminQuery("emails", undefined, { refetchInterval: 60_000 });
  const [filter, setFilter] = useState<"todos" | "failed">("todos");
  const retry = useAdminAction("emails.retry", { success: "Reenvio concluído." });
  return (
    <>
      <PageHeader
        title="Notificações"
        description="Os últimos 200 e-mails enviados pela loja aos clientes e à equipe."
      />
      <QueryState query={query}>
        {(rows) => {
          const failed = rows.filter((row) => row.status === "failed");
          const shown = filter === "failed" ? failed : rows;
          return (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <FilterPills
                  label="Situação do e-mail"
                  value={filter}
                  options={[
                    { value: "todos", label: "Todos" },
                    { value: "failed", label: "Não enviados", count: failed.length },
                  ]}
                  onChange={setFilter}
                />
                {failed.length > 0 && (
                  <Button size="sm" disabled={retry.isPending} onClick={() => retry.mutate({})}>
                    <RotateCcw /> {retry.isPending ? "Reenviando..." : "Tentar enviar de novo"}
                  </Button>
                )}
              </div>
              {shown.length === 0 ? (
                <EmptyState
                  title={filter === "failed" ? "Nenhuma falha de envio" : "Nenhum e-mail enviado"}
                />
              ) : (
                <DataTable label="E-mails" head={["Quando", "Assunto", "Para", "Situação"]}>
                  {shown.map((row) => {
                    const [label, tone] = states[row.status as keyof typeof states] ?? [
                      row.status,
                      "neutral",
                    ];
                    return (
                      <tr key={row.eventKey}>
                        <td className="whitespace-nowrap text-muted-foreground">
                          {formatDateTime(row.createdAt)}
                        </td>
                        <td>
                          {emailTypeLabel(row.type)}
                          {row.orderId && (
                            <div className="text-xs">
                              <Link
                                to="/central-agons-92x/pedido/$id"
                                params={{ id: row.orderId }}
                                className="text-muted-foreground underline hover:text-primary-dark"
                              >
                                {row.orderId.slice(0, 16)}
                              </Link>
                            </div>
                          )}
                        </td>
                        <td className="break-all">{row.recipient}</td>
                        <td>
                          <Badge tone={tone}>{label}</Badge>
                          {row.error && (
                            <div className="mt-1 max-w-xs text-xs text-muted-foreground">
                              {row.error}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </DataTable>
              )}
            </>
          );
        }}
      </QueryState>
    </>
  );
}
