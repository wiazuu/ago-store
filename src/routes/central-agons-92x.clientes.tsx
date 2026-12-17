import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import {
  Badge,
  ConfirmDialog,
  DataTable,
  EmptyState,
  PageHeader,
  Pager,
  QueryState,
  SearchInput,
  type Confirmation,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import {
  adminQuery,
  downloadCsv,
  formatDate,
  todayKey,
  useAdminAction,
  useAdminQuery,
  type QueryData,
} from "@/lib/admin-client";
import { money } from "@/lib/format";

export const Route = createFileRoute("/central-agons-92x/clientes")({
  validateSearch: z.object({
    busca: z.coerce.string().max(100).optional().catch(undefined),
    pagina: z.number().int().min(1).optional().catch(undefined),
  }),
  component: Customers,
});

function Customers() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const query = useAdminQuery("customers", search);
  const subscriptions = useAdminQuery("subscriptions");
  const [confirming, setConfirming] = useState<Confirmation | null>(null);
  const [exporting, setExporting] = useState(false);
  const toggle = useAdminAction("customer.active", { success: "Acesso atualizado." });
  const update = (changes: Partial<typeof search>) =>
    void navigate({
      to: "/central-agons-92x/clientes",
      search: { ...search, pagina: undefined, ...changes },
      replace: true,
    });
  const exportCsv = async () => {
    setExporting(true);
    try {
      const all: QueryData<"customers">["customers"] = [];
      for (let page = 1, pages = 1; page <= pages && page <= 400; page++) {
        const result = await adminQuery("customers", { busca: search.busca, pagina: page });
        pages = result.pages;
        all.push(...result.customers);
      }
      downloadCsv(
        `clientes-${todayKey()}`,
        ["Nome", "E-mail", "Telefone", "Cadastro", "Pedidos", "Total comprado", "Pontos", "Acesso"],
        all.map((row) => [
          row.name,
          row.email,
          row.phone ?? "",
          formatDate(row.createdAt),
          row.orders,
          row.spentCents / 100,
          row.loyaltyPoints,
          row.active ? "Ativo" : "Bloqueado",
        ]),
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível exportar.");
    } finally {
      setExporting(false);
    }
  };
  return (
    <>
      <PageHeader title="Clientes">
        {Boolean(subscriptions.data?.length) && (
          <Button asChild variant="outline">
            <Link to="/central-agons-92x/assinaturas">Assinaturas antigas</Link>
          </Button>
        )}
        <Button variant="outline" disabled={exporting} onClick={() => void exportCsv()}>
          <Download /> {exporting ? "Gerando..." : "Exportar CSV"}
        </Button>
      </PageHeader>
      <div className="mb-4">
        <SearchInput
          value={search.busca ?? ""}
          placeholder="Nome, e-mail ou telefone"
          onSearch={(busca) => update({ busca: busca || undefined })}
        />
      </div>
      <QueryState query={query}>
        {({ customers, total, page, pages }) =>
          customers.length === 0 ? (
            <EmptyState
              title={search.busca ? "Nenhum cliente encontrado" : "Nenhum cliente cadastrado"}
            />
          ) : (
            <>
              <DataTable
                label="Clientes"
                busy={query.isPlaceholderData}
                head={[
                  "Cliente",
                  "Cadastro",
                  { label: "Pedidos", right: true },
                  { label: "Comprou", right: true },
                  { label: "Pontos", right: true },
                  "",
                ]}
              >
                {customers.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <div className="font-semibold">
                        {row.name} {!row.active && <Badge tone="bad">Bloqueado</Badge>}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {[row.email, row.phone].filter(Boolean).join(" · ")}
                      </div>
                    </td>
                    <td>{formatDate(row.createdAt)}</td>
                    <td className="text-right">{row.orders}</td>
                    <td className="whitespace-nowrap text-right">{money(row.spentCents)}</td>
                    <td className="text-right">{row.loyaltyPoints}</td>
                    <td className="whitespace-nowrap text-right">
                      <Button asChild size="sm" variant="ghost">
                        <Link
                          to="/central-agons-92x/pedidos"
                          search={{ busca: row.email, status: "todos" }}
                        >
                          Ver pedidos
                        </Link>
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          row.active
                            ? setConfirming({
                                title: `Bloquear ${row.name}?`,
                                description:
                                  "A pessoa não consegue mais entrar na conta. Pedidos e pontos continuam guardados.",
                                confirm: "Bloquear acesso",
                                destructive: true,
                                run: () => toggle.mutate({ id: row.id, active: false }),
                              })
                            : toggle.mutate({ id: row.id, active: true })
                        }
                      >
                        {row.active ? "Bloquear" : "Desbloquear"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </DataTable>
              <Pager
                page={page}
                pages={pages}
                total={total}
                unit={["cliente", "clientes"]}
                onPage={(pagina) => update({ pagina })}
              />
            </>
          )
        }
      </QueryState>
      <ConfirmDialog value={confirming} onClose={() => setConfirming(null)} />
    </>
  );
}
