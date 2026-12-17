import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Check, Mail, Phone, Printer } from "lucide-react";
import { useEffect, useState } from "react";
import { TextAreaField } from "@/components/admin/fields";
import { customerOf, OrderBadge } from "@/components/admin/OrderList";
import {
  ConfirmDialog,
  EmptyState,
  PageHeader,
  Panel,
  QueryState,
  type Confirmation,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import {
  formatDate,
  formatDateTime,
  useAdminAction,
  useAdminQuery,
  type QueryData,
} from "@/lib/admin-client";
import { money } from "@/lib/format";
import { currentStatus, isPaid, orderStatusLabel, paymentStatusLabel } from "@/lib/order-status";

export const Route = createFileRoute("/central-agons-92x/pedido/$id")({ component: OrderPage });

type Detail = NonNullable<QueryData<"order">>;
type Line = {
  variantId?: string;
  name?: string;
  variantName?: string;
  sku?: string | null;
  image?: string;
  qty: number;
  unitPrice: number;
  components?: { variantId: string; name: string; sku: string | null; qty: number }[];
};
type Delivery = Partial<
  Record<
    "cep" | "street" | "number" | "complement" | "district" | "city" | "state" | "notes",
    string
  >
>;

const windows: Record<string, string> = { manha: "Manhã", tarde: "Tarde", noite: "Noite" };
const actionLabels: Record<string, string> = {
  "em-separacao": "Começar a separar",
  embalado: "Marcar como embalado",
  "pronto-retirada": "Avisar que está pronto",
  enviado: "Marcar como enviado",
  entregue: "Confirmar entrega",
  retirado: "Confirmar retirada",
  devolvido: "Registrar devolução",
  cancelado: "Cancelar pedido",
  reembolsado: "Reembolsar cliente",
};

function OrderPage() {
  const { id } = Route.useParams();
  const query = useAdminQuery("order", { id }, { keep: false });
  return (
    <>
      <Link
        to="/central-agons-92x/pedidos"
        className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-secondary print:hidden"
      >
        <ArrowLeft className="h-4 w-4" /> Pedidos
      </Link>
      <QueryState query={query}>
        {(detail) =>
          detail ? (
            <OrderView key={detail.order.id} detail={detail} />
          ) : (
            <EmptyState title="Pedido não encontrado" />
          )
        }
      </QueryState>
    </>
  );
}

function OrderView({ detail }: { detail: Detail }) {
  const { order, history, barcodes, nextStatuses } = detail;
  const customer = customerOf(order);
  const delivery = (order.delivery ?? {}) as Delivery;
  const lines = (Array.isArray(order.items) ? order.items : []) as unknown as Line[];
  const pickup = order.fulfillmentType === "pickup";
  const status = currentStatus(order.status);
  const picking = ["recebido", "em-separacao"].includes(status) && isPaid(order.paymentStatus);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const update = useAdminAction("order.status", {
    success: (row) => `Pedido atualizado: ${orderStatusLabel(row.status)}.`,
    onDone: () => setNote(""),
  });

  const rows = lines.flatMap((line, index) => {
    const key = line.variantId ?? `linha-${index}`;
    const base = {
      image: line.image ?? "",
      combo: "",
    };
    return line.components?.length
      ? line.components.map((item) => ({
          ...base,
          key: `${key}:${item.variantId}`,
          name: item.name,
          variant: "",
          sku: item.sku,
          barcode: barcodes[item.variantId],
          qty: item.qty * line.qty,
          combo: line.name ?? "Combo",
        }))
      : [
          {
            ...base,
            key,
            name: line.name ?? "Item",
            variant: line.variantName ?? "",
            sku: line.sku ?? null,
            barcode: line.variantId ? barcodes[line.variantId] : undefined,
            qty: line.qty,
          },
        ];
  });
  const saved = order.picking as Record<string, number>;
  const [picked, setPicked] = useState(saved);
  const savePicking = useAdminAction("order.picking", { success: "Conferência salva." });
  useEffect(() => setPicked(saved), [JSON.stringify(saved)]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = rows.filter((row) => (picked[row.key] ?? 0) >= row.qty).length;
  const complete = rows.length > 0 && done === rows.length;
  const mark = (key: string, qty: number) => {
    const next = { ...picked, [key]: qty };
    setPicked(next);
    savePicking.mutate({ id: order.id, picking: next });
  };

  const [primary, ...others] = nextStatuses;
  const danger = (next: string) => ["cancelado", "reembolsado", "devolvido"].includes(next);
  const shipped = ["enviado", "entregue", "retirado", "devolvido"].includes(status);
  const confirmation: Confirmation | null = confirming
    ? {
        title: `${actionLabels[confirming] ?? orderStatusLabel(confirming)}?`,
        description:
          {
            embalado: complete
              ? "Todos os itens foram conferidos."
              : `Faltam ${rows.length - done} de ${rows.length} itens para conferir.`,
            cancelado: "O pagamento em aberto é encerrado e os produtos voltam ao estoque.",
            reembolsado: `${
              order.paymentStatus === "paid"
                ? `A Stripe devolve ${money(order.totalCents)} ao cliente. Isso não pode ser desfeito.`
                : "Não houve cobrança, então nenhum valor é devolvido."
            } ${
              shipped
                ? status === "devolvido"
                  ? ""
                  : "Os produtos não voltam ao estoque. Se eles retornaram, registre antes a devolução."
                : "Os produtos voltam ao estoque."
            }`,
            devolvido:
              "Os produtos voltam ao estoque. O dinheiro só é devolvido quando você fizer o reembolso.",
          }[confirming] ?? "O cliente recebe um e-mail com a nova situação, quando houver.",
        confirm: actionLabels[confirming] ?? "Confirmar",
        destructive: danger(confirming),
        content: (
          <TextAreaField
            label="Observação interna (opcional)"
            rows={2}
            maxLength={240}
            value={note}
            onChange={setNote}
          />
        ),
        run: () =>
          update.mutate({ id: order.id, status: confirming, note: note.trim() || undefined }),
      }
    : null;

  return (
    <>
      <PageHeader title={`Pedido de ${customer.name ?? "cliente"}`} description={order.id}>
        <OrderBadge order={order} />
        <Button variant="outline" className="print:hidden" onClick={() => window.print()}>
          <Printer /> Imprimir
        </Button>
      </PageHeader>

      {nextStatuses.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl bg-charcoal p-4 text-cream print:hidden sm:p-5">
          <p className="mr-auto text-sm">
            {danger(primary)
              ? status === "aguardando-pagamento"
                ? "O pedido avança sozinho quando o pagamento for confirmado."
                : "Este pedido foi encerrado com pagamento recebido."
              : "Próxima etapa"}
          </p>
          {[primary, ...others].map((next) => (
            <Button
              key={next}
              variant={danger(next) ? "outline" : "default"}
              className={
                danger(next)
                  ? "border-cream/30 bg-transparent text-cream hover:bg-cream hover:text-charcoal"
                  : ""
              }
              disabled={update.isPending}
              onClick={() =>
                danger(next) || (next === "embalado" && !complete)
                  ? setConfirming(next)
                  : update.mutate({ id: order.id, status: next })
              }
            >
              {actionLabels[next] ?? orderStatusLabel(next)}
            </Button>
          ))}
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel
            title={picking ? "Separação e conferência" : "Produtos"}
            description={picking ? `${done} de ${rows.length} itens conferidos` : undefined}
          >
            <ul className="divide-y">
              {rows.map((row) => {
                const count = picked[row.key] ?? 0;
                const checked = count >= row.qty;
                return (
                  <li key={row.key} className="flex flex-wrap items-center gap-3 py-3">
                    {picking && (
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        aria-label={`Conferir ${row.qty} de ${row.name} ${row.variant}`}
                        disabled={status !== "em-separacao" && status !== "recebido"}
                        onClick={() => mark(row.key, checked ? 0 : row.qty)}
                        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 transition ${checked ? "border-secondary bg-secondary text-secondary-foreground" : "border-input bg-background hover:border-secondary"}`}
                      >
                        {checked && <Check className="h-5 w-5" />}
                      </button>
                    )}
                    <strong className="w-12 shrink-0 text-center font-display text-2xl">
                      {row.qty}×
                    </strong>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">
                        {row.name}
                        {row.variant && <span className="text-primary-dark"> · {row.variant}</span>}
                      </div>
                      <div className="flex flex-wrap gap-x-3 font-mono text-xs text-muted-foreground">
                        {row.sku && <span>SKU {row.sku}</span>}
                        {row.barcode && <span>EAN {row.barcode}</span>}
                        {row.combo && <span className="font-sans">do combo {row.combo}</span>}
                      </div>
                    </div>
                    {picking && row.qty > 1 && (
                      <label className="flex items-center gap-2 text-xs text-muted-foreground">
                        Conferidos
                        <input
                          key={count}
                          type="number"
                          min={0}
                          max={row.qty}
                          defaultValue={count}
                          className="h-9 w-16 rounded-lg border bg-background px-2 text-center text-sm text-foreground"
                          onBlur={(event) => {
                            const value = Math.min(
                              row.qty,
                              Math.max(0, Math.round(Number(event.target.value))),
                            );
                            if (value !== count) mark(row.key, value);
                          }}
                        />
                      </label>
                    )}
                  </li>
                );
              })}
            </ul>
          </Panel>

          <Panel title="Valores">
            <dl className="space-y-2 text-sm">
              {lines.map((line, index) => (
                <div key={index} className="flex justify-between gap-4">
                  <dt>
                    {line.qty} × {[line.name, line.variantName].filter(Boolean).join(" · ")}
                  </dt>
                  <dd className="whitespace-nowrap">
                    {money(Math.round(line.qty * line.unitPrice * 100))}
                  </dd>
                </div>
              ))}
              <div className="flex justify-between border-t pt-2">
                <dt>Subtotal</dt>
                <dd>{money(order.subtotalCents)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>{pickup ? "Retirada" : "Frete"}</dt>
                <dd>{order.shippingCents ? money(order.shippingCents) : "Grátis"}</dd>
              </div>
              {order.discountCents > 0 && (
                <div className="flex justify-between">
                  <dt>Desconto{order.coupon && ` (${order.coupon})`}</dt>
                  <dd>−{money(order.discountCents)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t pt-2 text-base font-bold">
                <dt>Total</dt>
                <dd>{money(order.totalCents)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-sm text-muted-foreground">
              Pagamento: {paymentStatusLabel(order.paymentStatus)}
              {order.paidAt && ` em ${formatDateTime(order.paidAt)}`}
            </p>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title={pickup ? "Retirada" : "Entrega"}>
            <p className="font-semibold">
              {formatDate(order.deliveryDate)}
              {order.deliveryWindow &&
                ` · ${windows[order.deliveryWindow] ?? order.deliveryWindow}`}
            </p>
            {!pickup && (
              <address className="mt-3 text-sm not-italic leading-relaxed">
                {[delivery.street, delivery.number].filter(Boolean).join(", ")}
                {delivery.complement && <> · {delivery.complement}</>}
                <br />
                {[delivery.district, delivery.city, delivery.state].filter(Boolean).join(", ")}
                <br />
                {delivery.cep && `CEP ${delivery.cep}`}
              </address>
            )}
            {delivery.notes && (
              <p className="mt-3 rounded-xl bg-orange-soft p-3 text-sm">{delivery.notes}</p>
            )}
          </Panel>
          <Panel title="Cliente">
            <p className="font-semibold">{customer.name}</p>
            <div className="mt-2 space-y-1.5 text-sm">
              {customer.phone && (
                <a
                  href={`tel:${customer.phone.replace(/[^\d+]/g, "")}`}
                  className="flex items-center gap-2 hover:text-primary-dark"
                >
                  <Phone className="h-4 w-4" /> {customer.phone}
                </a>
              )}
              {customer.email && (
                <a
                  href={`mailto:${customer.email}`}
                  className="flex items-center gap-2 break-all hover:text-primary-dark"
                >
                  <Mail className="h-4 w-4 shrink-0" /> {customer.email}
                </a>
              )}
            </div>
          </Panel>
          <Panel title="Histórico" className="print:hidden">
            <ol className="space-y-4 border-l-2 pl-4">
              {history.map((entry) => (
                <li key={entry.id} className="relative text-sm">
                  <span className="absolute -left-[1.45rem] top-1 h-3 w-3 rounded-full border-2 border-card bg-secondary" />
                  <div className="font-semibold">{orderStatusLabel(entry.status)}</div>
                  <div className="text-xs text-muted-foreground">
                    {formatDateTime(entry.createdAt)}
                  </div>
                  {entry.note && <p className="mt-1">{entry.note}</p>}
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
      <ConfirmDialog value={confirmation} onClose={() => setConfirming(null)} />
    </>
  );
}
