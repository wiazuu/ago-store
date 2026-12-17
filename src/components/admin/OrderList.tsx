import { Link, useNavigate } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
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
import {
  adminQuery,
  downloadCsv,
  formatDate,
  formatDateTime,
  useAdminQuery,
  type QueryData,
} from "@/lib/admin-client";
import { money } from "@/lib/format";
import {
  currentStatus,
  finalStatuses,
  isPaid,
  orderStatusLabel,
  paymentStatusLabel,
} from "@/lib/order-status";

export const orderListSearch = z.object({
  status: z.string().max(40).optional().catch(undefined),
  busca: z.coerce.string().max(100).optional().catch(undefined),
  de: z.string().date().optional().catch(undefined),
  ate: z.string().date().optional().catch(undefined),
  pagina: z.number().int().min(1).optional().catch(undefined),
});
type Search = z.infer<typeof orderListSearch>;
export type AdminOrder = QueryData<"orders">["orders"][number];

export const customerOf = (order: { customer: unknown }) =>
  (order.customer ?? {}) as { name?: string; email?: string; phone?: string; cpf?: string };
type Line = {
  name?: string;
  variantName?: string;
  sku?: string | null;
  qty?: number;
  unitPrice?: number;
};
export const linesOf = (order: { items: unknown }) =>
  (Array.isArray(order.items) ? order.items : []) as Line[];

export function OrderBadge({ order }: { order: { status: string; paymentStatus: string } }) {
  const status = currentStatus(order.status);
  const needsRefund =
    order.paymentStatus === "paid" &&
    ["cancelado", "pagamento-falhou", "devolvido"].includes(status);
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge
        tone={
          ["entregue", "retirado"].includes(status)
            ? "good"
            : finalStatuses.includes(status) || status === "pagamento-falhou"
              ? "neutral"
              : status === "aguardando-pagamento"
                ? "neutral"
                : "warn"
        }
      >
        {orderStatusLabel(order.status)}
      </Badge>
      {needsRefund && <Badge tone="bad">Reembolsar</Badge>}
    </span>
  );
}

export function OrderList({
  search,
  groups,
  defaultStatus,
}: {
  search: Search;
  groups: { value: string; label: string }[];
  defaultStatus: string;
}) {
  const navigate = useNavigate();
  const [exporting, setExporting] = useState(false);
  const status = search.status ?? defaultStatus;
  const filter = {
    status: status === "todos" ? undefined : status,
    busca: search.busca,
    de: search.de,
    ate: search.ate && search.de && search.ate < search.de ? undefined : search.ate,
  };
  const query = useAdminQuery(
    "orders",
    { ...filter, pagina: search.pagina },
    { refetchInterval: 30_000 },
  );
  const update = (changes: Partial<Search>) =>
    void navigate({
      to: ".",
      search: { ...search, pagina: undefined, ...changes } as never,
      replace: true,
    });

  const exportCsv = async () => {
    setExporting(true);
    try {
      const all: AdminOrder[] = [];
      for (let page = 1, pages = 1; page <= pages && page <= 50; page++) {
        const result = await adminQuery("orders", { ...filter, pagina: page, porPagina: 200 });
        pages = result.pages;
        all.push(...result.orders);
      }
      downloadCsv(
        `pedidos-${new Date().toISOString().slice(0, 10)}`,
        [
          "Pedido",
          "Data",
          "Cliente",
          "E-mail",
          "Telefone",
          "Situação",
          "Pagamento",
          "Recebimento",
          "Data agendada",
          "Itens",
          "Subtotal",
          "Frete",
          "Desconto",
          "Cupom",
          "Total",
        ],
        all.map((order) => {
          const customer = customerOf(order);
          return [
            order.id,
            formatDateTime(order.createdAt),
            customer.name ?? "",
            customer.email ?? "",
            customer.phone ?? "",
            orderStatusLabel(order.status),
            paymentStatusLabel(order.paymentStatus),
            order.fulfillmentType === "pickup" ? "Retirada" : "Entrega",
            order.deliveryDate ? formatDate(order.deliveryDate) : "",
            linesOf(order)
              .map(
                (line) => `${line.qty}x ${[line.name, line.variantName].filter(Boolean).join(" ")}`,
              )
              .join(" | "),
            order.subtotalCents / 100,
            order.shippingCents / 100,
            order.discountCents / 100,
            order.coupon ?? "",
            order.totalCents / 100,
          ];
        }),
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível exportar.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <SearchInput
          value={search.busca ?? ""}
          placeholder="Pedido, cliente, e-mail ou telefone"
          onSearch={(busca) => update({ busca: busca || undefined })}
        />
        {(["de", "ate"] as const).map((key) => (
          <label key={key} className="flex items-center gap-2 text-sm text-muted-foreground">
            {key === "de" ? "De" : "Até"}
            <input
              type="date"
              value={search[key] ?? ""}
              onChange={(event) => update({ [key]: event.target.value || undefined })}
              className="h-11 rounded-full border border-input bg-card px-4 text-sm text-foreground"
            />
          </label>
        ))}
        <Button variant="outline" disabled={exporting} onClick={() => void exportCsv()}>
          <Download /> {exporting ? "Gerando..." : "Exportar CSV"}
        </Button>
      </div>
      <div className="mb-4">
        <FilterPills
          label="Etapa do pedido"
          value={status}
          options={groups}
          onChange={(value) => update({ status: value === defaultStatus ? undefined : value })}
        />
      </div>
      <QueryState query={query}>
        {({ orders, total, page, pages }) =>
          orders.length === 0 ? (
            <EmptyState title="Nenhum pedido aqui">
              {search.busca || search.de || search.ate
                ? "Mude a busca ou o período para ver outros pedidos."
                : "Novos pedidos aparecem sozinhos nesta lista."}
            </EmptyState>
          ) : (
            <>
              <DataTable
                label="Pedidos"
                busy={query.isPlaceholderData}
                head={[
                  "Pedido",
                  "Cliente",
                  "Itens",
                  "Receber em",
                  "Situação",
                  { label: "Total", right: true },
                ]}
              >
                {orders.map((order) => {
                  const lines = linesOf(order);
                  return (
                    <tr key={order.id}>
                      <td>
                        <Link
                          to="/central-agons-92x/pedido/$id"
                          params={{ id: order.id }}
                          className="font-mono text-xs font-bold text-primary-dark hover:underline"
                        >
                          {order.id.slice(0, 16)}
                        </Link>
                        <div className="whitespace-nowrap text-xs text-muted-foreground">
                          {formatDateTime(order.createdAt)}
                        </div>
                      </td>
                      <td className="font-semibold">{customerOf(order).name ?? "—"}</td>
                      <td className="max-w-56">
                        <span className="line-clamp-2 text-xs">
                          {lines
                            .map((line) =>
                              [`${line.qty}×`, line.name, line.variantName]
                                .filter(Boolean)
                                .join(" "),
                            )
                            .join(", ")}
                        </span>
                      </td>
                      <td className="whitespace-nowrap">
                        {formatDate(order.deliveryDate)}
                        <div className="text-xs text-muted-foreground">
                          {order.fulfillmentType === "pickup" ? "Retirada" : "Entrega"}
                        </div>
                      </td>
                      <td>
                        <OrderBadge order={order} />
                      </td>
                      <td className="whitespace-nowrap text-right">
                        <strong>{money(order.totalCents)}</strong>
                        {!isPaid(order.paymentStatus) && (
                          <div className="text-xs text-muted-foreground">
                            {paymentStatusLabel(order.paymentStatus)}
                          </div>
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
                unit={["pedido", "pedidos"]}
                onPage={(pagina) => update({ pagina })}
              />
            </>
          )
        }
      </QueryState>
    </>
  );
}
