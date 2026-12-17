import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { CheckCircle2, Clock3, LoaderCircle, ReceiptText, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCartReady, useShopStore } from "@/store/shop-store";
import { money } from "@/lib/format";
import { isPaid } from "@/lib/order-status";

const searchSchema = z.object({ session_id: z.string().optional() });

type SessionResult = {
  orderId: string | null;
  status: string | null;
  paymentStatus: string;
  amountSubtotal: number | null;
  amountTotal: number | null;
  shipping: number;
  discount: number;
  coupon: string | null;
  customer: { name: string; email: string; phone: string };
  items: { id: string; name: string; qty: number; amountTotal: number }[];
};

export const Route = createFileRoute("/pedido/confirmado")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [{ title: "Seu pedido | agô" }, { name: "robots", content: "noindex" }],
  }),
  component: OrderConfirmedPage,
});

function OrderConfirmedPage() {
  const { session_id: sessionId } = Route.useSearch();
  const clear = useShopStore((state) => state.clear);
  const ready = useCartReady();
  const authed = useShopStore((state) => state.authed);
  const [session, setSession] = useState<SessionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId) {
      setError("Não encontramos a sessão de pagamento.");
      return;
    }

    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let checks = 0;
    const check = async () => {
      try {
        const response = await fetch(`/api/checkout-session/${encodeURIComponent(sessionId)}`);
        const data = (await response.json()) as SessionResult & { error?: string };
        if (!response.ok) throw new Error(data.error ?? "Falha ao confirmar pagamento.");
        if (!active) return;
        setSession(data);
        // O pedido e o estoque já foram registrados no servidor. Aqui só se esvazia a sacola.
        if (data.status === "complete") clear();
        // Pix leva alguns segundos para ser confirmado: confere de novo por até dois minutos.
        if (data.paymentStatus === "unpaid" && checks++ < 24)
          timer = setTimeout(() => void check(), 5000);
      } catch (reason) {
        if (active)
          setError(reason instanceof Error ? reason.message : "Falha ao confirmar pagamento.");
      }
    };
    // A sacola salva precisa ser lida antes de ser esvaziada.
    if (ready) void check();

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [clear, ready, sessionId]);

  if (error) {
    return (
      <main className="container-page py-16 sm:py-24">
        <div className="mx-auto max-w-xl rounded-3xl border bg-card p-6 text-center brand-shadow sm:p-10">
          <ReceiptText className="mx-auto mb-4 h-12 w-12 text-coral" />
          <h1 className="font-display text-3xl">Não conseguimos confirmar agora</h1>
          <p className="mt-3 text-sm text-muted-foreground">{error}</p>
          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild>
              <Link to="/checkout">Voltar ao checkout</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/">Ir para o início</Link>
            </Button>
          </div>
        </div>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="container-page flex min-h-[60vh] items-center justify-center py-16 text-center">
        <div>
          <LoaderCircle className="mx-auto mb-4 h-10 w-10 animate-spin text-primary" />
          <h1 className="font-display text-2xl">Confirmando seu pagamento</h1>
          <p className="mt-2 text-sm text-muted-foreground">Isso leva só alguns segundos.</p>
        </div>
      </main>
    );
  }

  const paid = isPaid(session.paymentStatus);
  return (
    <main className="container-page py-12 sm:py-20">
      <div className="mx-auto max-w-2xl overflow-hidden rounded-3xl bg-card brand-shadow-lg">
        <div
          className={`ago-pattern px-6 py-10 text-center text-cream sm:px-10 ${paid ? "" : "opacity-95"}`}
        >
          {paid ? (
            <CheckCircle2 className="mx-auto mb-4 h-16 w-16 text-primary" />
          ) : (
            <Clock3 className="mx-auto mb-4 h-16 w-16 text-primary" />
          )}
          <p className="section-kicker break-all text-primary">Pedido {session.orderId}</p>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl">
            {paid ? "Pagamento confirmado!" : "Pagamento em processamento"}
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm text-cream/75">
            {paid
              ? `Enviamos o comprovante e os próximos passos para ${session.customer.email}.`
              : "Assim que a Stripe confirmar o pagamento, seu pedido entra em separação."}
          </p>
        </div>

        <div className="p-6 sm:p-10">
          <div className="space-y-3">
            {session.items.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-4 text-sm">
                <div>
                  <span className="font-semibold">{item.qty}×</span> {item.name}
                </div>
                <div className="shrink-0 font-semibold">{money(item.amountTotal)}</div>
              </div>
            ))}
          </div>
          {session.shipping > 0 && (
            <div className="mt-3 flex justify-between text-sm text-muted-foreground">
              <span>Entrega</span>
              <span>{money(session.shipping)}</span>
            </div>
          )}
          {session.discount > 0 && (
            <div className="mt-3 flex justify-between text-sm text-secondary">
              <span>Desconto {session.coupon}</span>
              <span>-{money(session.discount)}</span>
            </div>
          )}
          <div className="mt-6 flex items-center justify-between border-t pt-5">
            <span className="text-sm text-muted-foreground">{paid ? "Total pago" : "Total"}</span>
            <span className="font-display text-2xl">{money(session.amountTotal ?? 0)}</span>
          </div>
          <div className="mt-6 flex items-center gap-2 rounded-2xl bg-green-soft p-4 text-sm text-secondary">
            <ShieldCheck className="h-5 w-5 shrink-0" />
            Pagamento processado em ambiente seguro pela Stripe.
          </div>
          {authed && (
            <Button asChild variant="outline" className="mt-7 h-12 w-full">
              <Link to="/minha-conta">Acompanhar pedido</Link>
            </Button>
          )}
          <Button asChild className="mt-3 h-12 w-full">
            <Link to="/produtos">Continuar comprando</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
