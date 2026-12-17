import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { getCustomerSession } from "@/lib/customer-auth.server";
import { verifyCustomerEmail } from "@/lib/customer-verification.server";
import { allowRequest } from "@/lib/rate-limit.server";

const schema = z.object({ conta: z.string().uuid(), token: z.string().min(20).max(100) });

export const Route = createFileRoute("/api/customer-verify")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const parsed = schema.safeParse(Object.fromEntries(url.searchParams));
        // Abrir o link não basta: alguém pode ter criado a conta com o e-mail de outra pessoa.
        // Só confirma quem também sabe a senha, senão os pedidos da vítima iriam para o invasor.
        const session = await getCustomerSession(request);
        if (parsed.success && session?.userId !== parsed.data.conta)
          return new Response(null, {
            status: 303,
            headers: {
              Location: `/login?${new URLSearchParams(parsed.data)}`,
              "Cache-Control": "no-store",
            },
          });
        const verified =
          parsed.success &&
          allowRequest(request, "customer-verify", 20, 60 * 60 * 1000) &&
          (await verifyCustomerEmail(parsed.data.conta, parsed.data.token));
        return new Response(null, {
          status: 303,
          headers: {
            Location: `/minha-conta?email=${verified ? "confirmado" : "invalido"}`,
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});
