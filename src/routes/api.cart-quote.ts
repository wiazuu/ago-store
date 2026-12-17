import { createFileRoute } from "@tanstack/react-router";
import { quoteCart } from "@/lib/checkout-business";
import { quoteRequestSchema } from "@/lib/checkout-schema";
import { allowRequest } from "@/lib/rate-limit.server";
import { hasSameOrigin } from "@/lib/security.server";

/** Preço, estoque, cupom e frete do carrinho, sempre calculados no servidor. */
export const Route = createFileRoute("/api/cart-quote")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!hasSameOrigin(request))
          return Response.json({ error: "Origem não autorizada." }, { status: 403 });
        if (!allowRequest(request, "cart-quote", 240, 10 * 60 * 1000))
          return Response.json({ error: "Muitas atualizações. Aguarde." }, { status: 429 });
        const parsed = quoteRequestSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: "Carrinho inválido." }, { status: 400 });
        try {
          return Response.json(await quoteCart(parsed.data), {
            headers: { "Cache-Control": "no-store" },
          });
        } catch (error) {
          console.error("ago.cart.quote_failed", error);
          return Response.json(
            { error: "Não foi possível calcular o carrinho agora." },
            { status: 503 },
          );
        }
      },
    },
  },
});
