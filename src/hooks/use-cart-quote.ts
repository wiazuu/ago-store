import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import type { CartQuote } from "@/lib/checkout-business";
import type { QuoteRequest } from "@/lib/checkout-schema";
import { useShopStore } from "@/store/shop-store";

async function requestQuote(body: QuoteRequest, signal: AbortSignal) {
  const response = await fetch("/api/cart-quote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const payload = (await response.json().catch(() => null)) as
    (CartQuote & { error?: string }) | null;
  if (!response.ok || !payload)
    throw new Error(payload?.error || "Não foi possível atualizar o carrinho.");
  return payload;
}

/** Carrinho conferido no servidor: preço atual, estoque, cupom e frete. */
export function useCartQuote(
  options: { fulfillmentType?: "delivery" | "pickup"; cep?: string; enabled?: boolean } = {},
) {
  const { fulfillmentType = "delivery", cep = "", enabled = true } = options;
  const items = useShopStore((state) => state.items);
  const coupon = useShopStore((state) => state.coupon);
  const sync = useShopStore((state) => state.sync);
  const digits = cep.replace(/\D/g, "");
  const body = useMemo<QuoteRequest>(
    () => ({
      items: items.map(({ variantId, qty }) => ({ variantId, qty })),
      coupon,
      fulfillmentType,
      cep: digits.length === 8 ? digits : "",
    }),
    [items, coupon, fulfillmentType, digits],
  );
  const query = useQuery({
    queryKey: ["cart-quote", body],
    queryFn: ({ signal }) => requestQuote(body, signal),
    enabled: enabled && items.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 10_000,
    retry: 1,
  });
  const quote = query.data;

  useEffect(() => {
    if (!quote || query.isPlaceholderData) return;
    const current = useShopStore.getState().items;
    const changes = quote.lines.flatMap((line) => {
      const item = current.find((entry) => entry.variantId === line.variantId);
      const next = {
        variantId: line.variantId,
        name: line.name,
        variantName: line.variantName,
        slug: line.slug,
        image: line.image,
        priceCents: line.unitCents,
        maxQty: line.maxQty,
      };
      const changed =
        item &&
        Object.entries(next).some(([key, value]) => item[key as keyof typeof item] !== value);
      return changed ? [next] : [];
    });
    if (changes.length) sync(changes);
  }, [quote, query.isPlaceholderData, sync]);

  return { ...query, quote };
}
