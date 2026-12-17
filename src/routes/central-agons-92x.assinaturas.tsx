import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  Badge,
  ConfirmDialog,
  DataTable,
  EmptyState,
  PageHeader,
  QueryState,
  type Confirmation,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { formatDate, useAdminAction, useAdminQuery } from "@/lib/admin-client";

export const Route = createFileRoute("/central-agons-92x/assinaturas")({
  component: Subscriptions,
});

const labels: Record<string, string> = {
  active: "Ativa",
  paused: "Pausada",
  ending: "Termina no fim do período",
  cancelled: "Encerrada",
  canceled: "Encerrada",
  past_due: "Pagamento atrasado",
  unpaid: "Não paga",
};

function Subscriptions() {
  const query = useAdminQuery("subscriptions");
  const [confirming, setConfirming] = useState<Confirmation | null>(null);
  const end = useAdminAction("subscription.endRenewal", { success: "Renovação interrompida." });
  return (
    <>
      <PageHeader
        title="Assinaturas antigas"
        description="Contratadas antes do empório. A loja não vende novas assinaturas e não cancela nenhuma sozinha: combine com o cliente e encerre uma por vez."
      />
      <QueryState query={query}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState title="Nenhuma assinatura registrada" />
          ) : (
            <DataTable label="Assinaturas" head={["Cliente", "Desde", "Situação", ""]}>
              {rows.map((row) => {
                const closed = ["ending", "cancelled", "canceled"].includes(row.status);
                return (
                  <tr key={row.id}>
                    <td>
                      <div className="font-semibold">{row.customer}</div>
                      <div className="text-xs text-muted-foreground">{row.email}</div>
                    </td>
                    <td>{formatDate(row.createdAt)}</td>
                    <td>
                      <Badge tone={closed ? "neutral" : "warn"}>
                        {labels[row.status] ?? row.status}
                      </Badge>
                    </td>
                    <td className="text-right">
                      {!closed &&
                        (row.stripeSubscriptionId ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setConfirming({
                                title: `Encerrar a renovação de ${row.customer}?`,
                                description:
                                  "A Stripe para de cobrar no fim do período já pago. O que o cliente já pagou continua valendo.",
                                confirm: "Encerrar renovação",
                                destructive: true,
                                run: () => end.mutate({ id: row.id }),
                              })
                            }
                          >
                            Encerrar renovação
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Sem cobrança na Stripe
                          </span>
                        ))}
                    </td>
                  </tr>
                );
              })}
            </DataTable>
          )
        }
      </QueryState>
      <ConfirmDialog value={confirming} onClose={() => setConfirming(null)} />
    </>
  );
}
