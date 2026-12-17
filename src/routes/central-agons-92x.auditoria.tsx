import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { DataTable, EmptyState, PageHeader, Pager, QueryState } from "@/components/admin/ui";
import { formatDateTime, useAdminQuery } from "@/lib/admin-client";

export const Route = createFileRoute("/central-agons-92x/auditoria")({ component: Audit });

const labels: Record<string, string> = {
  "admin.login": "Entrou no painel",
  "admin.logout": "Saiu do painel",
  "category.save": "Salvou categoria",
  "category.reorder": "Reordenou categorias",
  "category.archive": "Arquivou categoria",
  "category.restore": "Restaurou categoria",
  "brand.save": "Salvou marca",
  "attribute.save": "Salvou atributo",
  "collection.save": "Salvou coleção",
  "catalog.archive": "Arquivou ou restaurou item",
  "product.save": "Salvou produto",
  "product.flag": "Mudou produto na lista",
  "stock.move": "Movimentou estoque",
  "stock.minimum": "Mudou estoque mínimo",
  "customer.active": "Mudou acesso de cliente",
  "loyalty.settings": "Mudou regras de pontos",
  "loyalty.adjust": "Ajustou pontos",
  "subscription.endRenewal": "Encerrou renovação",
  "coupon.save": "Salvou cupom",
  "coupon.delete": "Excluiu cupom",
  "promotion.apply": "Aplicou promoção",
  "promotion.clear": "Encerrou promoção",
  "logistics.save": "Mudou regras de entrega",
  "region.save": "Salvou região",
  "region.delete": "Excluiu região",
  "calendar.save": "Mudou calendário",
  "content.home": "Editou página inicial",
  "content.institutional": "Editou dados e textos",
  "content.appearance": "Editou aparência",
  "home.sections": "Organizou seções",
  "banner.save": "Salvou banner",
  "banner.delete": "Excluiu banner",
  "emails.retry": "Reenviou e-mails",
  "user.save": "Salvou usuário",
};

function Audit() {
  const [page, setPage] = useState(1);
  const query = useAdminQuery("audit", { pagina: page });
  return (
    <>
      <PageHeader title="Auditoria" description="Quem fez o quê no painel, e quando." />
      <QueryState query={query}>
        {({ entries, total, pages, page: current }) =>
          entries.length === 0 ? (
            <EmptyState title="Nenhum registro ainda" />
          ) : (
            <>
              <DataTable
                label="Auditoria"
                busy={query.isPlaceholderData}
                head={["Quando", "Quem", "O quê", "Detalhes"]}
              >
                {entries.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap text-muted-foreground">
                      {formatDateTime(row.createdAt)}
                    </td>
                    <td className="font-semibold">{row.actor ?? "Sistema"}</td>
                    <td>{labels[row.action] ?? row.action}</td>
                    <td className="max-w-md">
                      {row.entityId && (
                        <div className="break-all font-mono text-xs text-muted-foreground">
                          {row.entityId}
                        </div>
                      )}
                      {row.details !== null && (
                        <details className="text-xs">
                          <summary className="cursor-pointer">Ver dados</summary>
                          <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-muted p-2">
                            {JSON.stringify(row.details, null, 2)}
                          </pre>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </DataTable>
              <Pager
                page={current}
                pages={pages}
                total={total}
                unit={["registro", "registros"]}
                onPage={setPage}
              />
            </>
          )
        }
      </QueryState>
    </>
  );
}
