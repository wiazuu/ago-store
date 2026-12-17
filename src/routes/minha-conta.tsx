import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  Heart,
  LogOut,
  MapPin,
  PackageCheck,
  Pause,
  RotateCcw,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useShopStore } from "@/store/shop-store";
import { ProductGrid } from "@/components/shop/ProductCard";
import type { CartQuote } from "@/lib/checkout-business";
import type { ProductCardData } from "@/lib/catalog-types";
import { money } from "@/lib/format";
import { isPaid, orderStatusLabel, orderSteps, currentStatus } from "@/lib/order-status";

type OrderItem = {
  variantId?: string;
  name: string;
  variantName?: string;
  qty: number;
};
type Order = {
  id: string;
  items: OrderItem[];
  totalCents: number;
  status: string;
  paymentStatus: string;
  fulfillmentType: string;
  deliveryDate: string | null;
  deliveryWindow: string | null;
  createdAt: string;
};
type Account = {
  profile: {
    name: string;
    email: string;
    phone: string | null;
    loyaltyPoints: number;
    referralCode: string | null;
    emailVerifiedAt: string | null;
  };
  orders: Order[];
  addresses: {
    id: string;
    label: string;
    street: string;
    number: string;
    district: string;
    city: string;
    isDefault: boolean;
  }[];
  favorites: ProductCardData[];
  histories: { orderId: string; status: string; createdAt: string }[];
  subscriptions: {
    id: string;
    kitId: string;
    interval: string;
    status: string;
    nextDeliveryDate: string | null;
  }[];
};

export const Route = createFileRoute("/minha-conta")({
  validateSearch: z.object({ email: z.string().optional() }),
  head: () => ({
    meta: [{ title: "Minha conta | agô" }, { name: "robots", content: "noindex" }],
  }),
  component: CustomerAccount,
});
function CustomerAccount() {
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"orders" | "profile" | "favorites" | "subscriptions">("orders");
  const { email: emailResult } = Route.useSearch();
  const [message, setMessage] = useState(
    emailResult === "confirmado"
      ? "E-mail confirmado. Pedidos feitos com ele já aparecem aqui."
      : emailResult === "invalido"
        ? "Este link de confirmação não é válido. Abra o link do e-mail mais recente."
        : "",
  );
  const setAuth = useShopStore((state) => state.setAuth);
  const setFavorites = useShopStore((state) => state.setFavorites);
  const add = useShopStore((state) => state.add);
  const navigate = useNavigate();
  const load = useCallback(
    () =>
      fetch("/api/customer-account", { cache: "no-store" })
        .then(async (response) => {
          if (response.status === 401) {
            setAuth(false);
            await navigate({ to: "/login" });
            return null;
          }
          return response.json() as Promise<Account>;
        })
        .then((data) => {
          setAccount(data);
          if (data) setFavorites(data.favorites.map((item) => item.id));
        })
        .finally(() => setLoading(false)),
    [navigate, setAuth, setFavorites],
  );
  useEffect(() => {
    void load();
  }, [load]);
  async function logout() {
    await fetch("/api/customer-session", { method: "DELETE" });
    setAuth(false);
    navigate({ to: "/" });
  }
  /** Preço, estoque e nome vêm do catálogo de hoje. O pedido antigo só diz o quê e quanto. */
  async function reorder(order: Order) {
    const items = order.items.flatMap(({ variantId, qty }) =>
      variantId ? [{ variantId, qty }] : [],
    );
    const response = items.length
      ? await fetch("/api/cart-quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items }),
        })
      : null;
    const lines = response?.ok
      ? ((await response.json()) as CartQuote).lines.filter((line) => line.maxQty > 0)
      : [];
    if (!lines.length) {
      setMessage("Os produtos deste pedido não estão disponíveis no momento.");
      return;
    }
    for (const line of lines)
      add(
        {
          variantId: line.variantId,
          productId: line.productId,
          slug: line.slug,
          name: line.name,
          variantName: line.variantName,
          image: line.image,
          priceCents: line.unitCents,
          maxQty: line.maxQty,
        },
        line.qty,
      );
    if (lines.length < order.items.length)
      setMessage("Alguns produtos deste pedido não estão disponíveis e ficaram de fora da sacola.");
  }
  async function subscription(id: string, status: "paused" | "cancelled") {
    if (
      status === "cancelled" &&
      !window.confirm("Cancelar esta assinatura? As próximas cobranças deixam de acontecer.")
    )
      return;
    const response = await fetch("/api/customer-account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "subscription", id, status }),
    });
    setMessage(
      response.ok
        ? status === "paused"
          ? "Assinatura pausada."
          : "Assinatura cancelada."
        : "Não foi possível alterar a assinatura. Fale com a nossa equipe.",
    );
    await load();
  }
  if (loading)
    return (
      <main className="container-page py-16 text-muted-foreground">Carregando sua conta...</main>
    );
  if (!account) return null;
  const lastOrder = account.orders.find((order) => isPaid(order.paymentStatus));
  return (
    <main className="container-page py-8 sm:py-14">
      <header className="flex flex-col gap-5 rounded-3xl bg-charcoal p-6 text-cream sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div className="flex items-center gap-4">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-primary text-charcoal">
            <UserRound />
          </div>
          <div>
            <p className="text-sm text-cream/60">Minha conta</p>
            <h1 className="font-display text-3xl">Olá, {account.profile.name.split(" ")[0]}</h1>
            <p className="text-sm text-cream/70">
              {account.profile.email} · {account.profile.phone || "Adicione seu WhatsApp"}
            </p>
          </div>
        </div>
        <Button variant="outline" className="text-charcoal" onClick={() => void logout()}>
          <LogOut />
          Sair
        </Button>
      </header>
      <section className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-green-soft p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-secondary">Pontos Agô</p>
          <div className="mt-1 font-display text-3xl text-secondary">
            {account.profile.loyaltyPoints}
          </div>
          <p className="mt-1 text-xs text-secondary">Você acumula pontos em pedidos concluídos.</p>
        </div>
        <div className="rounded-2xl border bg-card p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Seu código de indicação
          </p>
          <div className="mt-1 font-mono text-xl font-bold">
            {account.profile.referralCode || "Será gerado automaticamente"}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Compartilhe com amigos e acompanhe nossas campanhas.
          </p>
        </div>
      </section>
      {lastOrder && (
        <section className="mt-6 flex flex-col gap-4 rounded-3xl border border-primary/30 bg-orange-soft p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="section-kicker">Seu último pedido</p>
            <h2 className="font-display text-xl">{itemsText(lastOrder)}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {money(lastOrder.totalCents)} · {orderStatusLabel(lastOrder.status)}
            </p>
          </div>
          <Button onClick={() => void reorder(lastOrder)}>
            <RotateCcw />
            Pedir novamente
          </Button>
        </section>
      )}
      <nav className="scrollbar-none mt-6 flex gap-2 overflow-x-auto">
        {[
          ["orders", "Pedidos", PackageCheck],
          ["profile", "Dados e endereços", MapPin],
          ["favorites", "Favoritos", Heart],
          // Assinaturas antigas continuam visíveis para quem tem uma, até serem encerradas.
          ...(account.subscriptions.length ? [["subscriptions", "Assinaturas", CalendarDays]] : []),
        ].map(([key, label, Icon]) => (
          <button
            key={key as string}
            type="button"
            aria-pressed={tab === key}
            onClick={() => setTab(key as typeof tab)}
            className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-bold ${tab === key ? "bg-secondary text-white" : "bg-muted"}`}
          >
            <Icon className="h-4 w-4" />
            {label as string}
          </button>
        ))}
      </nav>
      {!account.profile.emailVerifiedAt && (
        <p className="mt-5 rounded-xl bg-orange-soft p-3 text-sm text-charcoal">
          Confirme seu e-mail pelo link que enviamos no cadastro para ver também pedidos feitos sem
          entrar na conta.
        </p>
      )}
      {message && (
        <p role="status" className="mt-5 rounded-xl bg-green-soft p-3 text-sm text-secondary">
          {message}
        </p>
      )}
      {tab === "orders" && (
        <section className="mt-6 space-y-4">
          {account.orders.length === 0 ? (
            <Empty text="Você ainda não fez nenhum pedido." />
          ) : (
            account.orders.map((order) => (
              <article key={order.id} className="rounded-2xl border bg-card p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:justify-between">
                  <div>
                    <p className="font-mono text-xs text-muted-foreground">{order.id}</p>
                    <h2 className="mt-1 font-display text-xl">{itemsText(order)}</h2>
                    <p className="mt-2 text-sm">
                      {order.fulfillmentType === "pickup" ? "Retirada" : "Entrega"}
                      {order.deliveryDate
                        ? ` em ${new Date(`${order.deliveryDate}T12:00:00`).toLocaleDateString("pt-BR")}`
                        : ""}{" "}
                      · <strong>{orderStatusLabel(order.status)}</strong>
                    </p>
                    <OrderProgress order={order} />
                  </div>
                  <div className="sm:text-right">
                    <strong>{money(order.totalCents)}</strong>
                    <Button
                      variant="outline"
                      className="mt-3 flex sm:ml-auto"
                      onClick={() => void reorder(order)}
                    >
                      <RotateCcw />
                      Repetir
                    </Button>
                  </div>
                </div>
              </article>
            ))
          )}
        </section>
      )}
      {tab === "profile" && (
        <Profile
          account={account}
          onSaved={() => {
            setMessage("Dados atualizados.");
            void load();
          }}
        />
      )}
      {tab === "favorites" && (
        <section className="mt-6">
          {account.favorites.length ? (
            <ProductGrid products={account.favorites} />
          ) : (
            <Empty text="Você ainda não salvou produtos favoritos. Toque no coração de um produto para guardá-lo aqui." />
          )}
        </section>
      )}
      {tab === "subscriptions" && (
        <section className="mt-6 space-y-4">
          <p className="rounded-2xl bg-orange-soft p-4 text-sm text-charcoal">
            Não oferecemos mais novas assinaturas. Você pode pausar ou cancelar a sua quando quiser.
          </p>
          {account.subscriptions.map((plan) => (
            <article
              key={plan.id}
              className="flex flex-col gap-4 rounded-2xl border bg-card p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <h2 className="font-display text-xl">
                  Assinatura {intervalLabels[plan.interval] ?? plan.interval}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {subscriptionLabels[plan.status] ?? plan.status}
                  {plan.nextDeliveryDate
                    ? ` · próxima entrega ${plan.nextDeliveryDate.split("-").reverse().join("/")}`
                    : ""}
                </p>
              </div>
              {plan.status !== "cancelled" && (
                <div className="flex gap-2">
                  {plan.status === "active" && (
                    <Button variant="outline" onClick={() => void subscription(plan.id, "paused")}>
                      <Pause /> Pausar
                    </Button>
                  )}
                  <Button
                    variant="destructive"
                    onClick={() => void subscription(plan.id, "cancelled")}
                  >
                    Cancelar assinatura
                  </Button>
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </main>
  );
}

const intervalLabels: Record<string, string> = {
  weekly: "semanal",
  biweekly: "quinzenal",
  monthly: "mensal",
  quarterly: "trimestral",
};
const subscriptionLabels: Record<string, string> = {
  active: "Ativa",
  paused: "Pausada",
  ending: "Termina no fim do período",
  cancelled: "Cancelada",
  past_due: "Pagamento pendente",
};

const itemsText = (order: Order) =>
  order.items
    .map((item) => `${item.qty}× ${[item.name, item.variantName].filter(Boolean).join(" ")}`)
    .join(" · ");

function OrderProgress({ order }: { order: Order }) {
  const steps = orderSteps(order.fulfillmentType);
  const current = steps.indexOf(currentStatus(order.status));
  if (current < 0) return null;
  return (
    <ol className="mt-4 flex gap-1.5" aria-label="Andamento do pedido">
      {steps.map((step, index) => (
        <li
          key={step}
          aria-current={index === current ? "step" : undefined}
          className={`h-1.5 w-10 rounded-full ${index <= current ? "bg-primary" : "bg-border"}`}
        >
          <span className="sr-only">
            {orderStatusLabel(step)}
            {index <= current ? " (concluído)" : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}
function Empty({ text }: { text: string }) {
  return (
    <div className="rounded-3xl border border-dashed bg-card p-10 text-center text-muted-foreground">
      {text}
    </div>
  );
}
function Profile({ account, onSaved }: { account: Account; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: account.profile.name,
    phone: account.profile.phone || "",
  });
  const [error, setError] = useState("");
  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/customer-account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "profile", ...form }),
    });
    if (response.ok) onSaved();
    else setError("Revise o nome e o WhatsApp com DDD.");
  }
  return (
    <section className="mt-6 grid gap-5 lg:grid-cols-2">
      <form onSubmit={save} className="rounded-2xl border bg-card p-5">
        <h2 className="font-display text-xl">Contato</h2>
        <div className="mt-4 space-y-4">
          <div>
            <Label htmlFor="conta-nome">Nome</Label>
            <Input
              id="conta-nome"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="conta-whatsapp">WhatsApp</Label>
            <Input
              id="conta-whatsapp"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button>Salvar dados</Button>
        </div>
      </form>
      <div className="rounded-2xl border bg-card p-5">
        <h2 className="font-display text-xl">Endereços</h2>
        {account.addresses.length ? (
          <ul className="mt-4 space-y-3">
            {account.addresses.map((address) => (
              <li key={address.id} className="rounded-xl bg-muted p-3 text-sm">
                <strong>
                  {address.label}
                  {address.isDefault ? " · principal" : ""}
                </strong>
                <br />
                {address.street}, {address.number} · {address.district}, {address.city}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            O endereço usado na próxima compra com entrega fica salvo aqui.
          </p>
        )}
      </div>
    </section>
  );
}
