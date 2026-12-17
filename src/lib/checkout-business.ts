import "@tanstack/react-start/server-only";
import { sql } from "drizzle-orm";
import { siteCoupons } from "@/db/schema";
import { getDatabase } from "@/db/client.server";
import { availableSql, effectivePriceSql } from "@/lib/catalog.server";
import { calculateOrderSummary, type OrderSummary } from "@/lib/commerce";
import { MAX_ITEM_QUANTITY, type CheckoutRequest, type QuoteRequest } from "@/lib/checkout-schema";
import { findDeliveryRegion, regionFee } from "@/lib/logistics.server";
import { digitsOnly } from "@/lib/text";

/** Fotografia do item gravada no pedido. "unitPrice" segue em reais, como nos pedidos antigos. */
export type OrderLine = {
  productId: string;
  variantId: string;
  type: "simple" | "combo";
  name: string;
  variantName: string;
  sku: string | null;
  slug: string;
  categoryId: string | null;
  categoryName: string | null;
  description: string;
  image: string;
  qty: number;
  unitPrice: number;
  components?: { variantId: string; name: string; sku: string | null; qty: number }[];
};

export type QuoteLine = OrderLine & {
  unitCents: number;
  listCents: number;
  available: number;
  maxQty: number;
  problem: string | null;
};

export type CartQuote = {
  lines: QuoteLine[];
  /** Itens que saíram do catálogo e devem ser retirados do carrinho. */
  unavailable: string[];
  summary: Omit<OrderSummary, "coupon"> & { coupon: string | null };
  shipping: {
    status: "pickup" | "pending" | "unavailable" | "ok";
    region: string | null;
    freeAboveCents: number | null;
    extraDays: number;
  };
};

type Row = {
  variant_id: string;
  product_id: string;
  type: "simple" | "combo";
  name: string;
  variant_name: string;
  sku: string | null;
  slug: string;
  category_id: string | null;
  category_name: string | null;
  short_description: string;
  image: string;
  price: number;
  list_price: number;
  available: number;
  max_per_order: number | null;
  components: OrderLine["components"] | null;
};

export async function quoteCart(input: QuoteRequest): Promise<CartQuote> {
  const db = getDatabase();
  const wanted = new Map<string, number>();
  for (const item of input.items)
    wanted.set(item.variantId, (wanted.get(item.variantId) ?? 0) + item.qty);
  const ids = [...wanted.keys()];
  const { rows } = ids.length
    ? await db.execute<Row>(sql`
        select v.id as variant_id, p.id as product_id, p.type, p.name, v.name as variant_name, v.sku, p.slug,
          p.category_id, c.name as category_name, p.short_description,
          coalesce(nullif(v.image, ''), p.image) as image, (${effectivePriceSql})::int as price,
          v.price_cents as list_price, (${availableSql})::int as available, p.max_per_order,
          case when p.type = 'combo' then (
            select json_agg(json_build_object('variantId', cv.id, 'sku', cv.sku, 'qty', bi.quantity,
              'name', cp.name || case when cv.name <> '' then ' · ' || cv.name else '' end) order by bi.sort_order)
            from product_bundle_items bi join product_variants cv on cv.id = bi.variant_id
            join emporium_products cp on cp.id = cv.product_id where bi.bundle_product_id = p.id) end as components
        from product_variants v join emporium_products p on p.id = v.product_id
        left join catalog_categories c on c.id = p.category_id
        where v.id in (${sql.join(
          ids.map((id) => sql`${id}`),
          sql`, `,
        )}) and v.active and v.archived_at is null and p.active and p.archived_at is null`)
    : { rows: [] };
  const found = new Map(rows.map((row) => [row.variant_id, row]));

  // O limite por compra vale para o produto, somando todas as variações escolhidas.
  const perProduct = new Map<string, number>();
  for (const row of rows)
    perProduct.set(
      row.product_id,
      (perProduct.get(row.product_id) ?? 0) + (wanted.get(row.variant_id) ?? 0),
    );

  const lines = ids.flatMap((id): QuoteLine[] => {
    const row = found.get(id);
    if (!row) return [];
    const qty = wanted.get(id) ?? 1;
    const available = Math.max(0, row.available);
    const limit = row.max_per_order;
    const overLimit = limit !== null && (perProduct.get(row.product_id) ?? 0) > limit;
    const problem = !available
      ? "Esgotado no momento."
      : qty > available
        ? available === 1
          ? "Resta só 1 unidade."
          : `Restam só ${available} unidades.`
        : overLimit
          ? `Limite de ${limit} por compra.`
          : qty > MAX_ITEM_QUANTITY
            ? `Limite de ${MAX_ITEM_QUANTITY} por item.`
            : null;
    return [
      {
        productId: row.product_id,
        variantId: row.variant_id,
        type: row.type,
        name: row.name,
        variantName: row.variant_name,
        sku: row.sku,
        slug: row.slug,
        categoryId: row.category_id,
        categoryName: row.category_name,
        description: row.short_description,
        image: row.image,
        qty,
        unitPrice: row.price / 100,
        ...(row.components ? { components: row.components } : {}),
        unitCents: row.price,
        listCents: row.list_price,
        available,
        maxQty: Math.min(available, limit ?? MAX_ITEM_QUANTITY, MAX_ITEM_QUANTITY),
        problem,
      },
    ];
  });

  const subtotal = lines.reduce((sum, line) => sum + line.unitCents * line.qty, 0);
  const hasCep = digitsOnly(input.cep ?? "").length === 8;
  const region =
    input.fulfillmentType !== "pickup" && hasCep ? await findDeliveryRegion(input.cep ?? "") : null;
  const coupons = input.coupon
    ? (
        await db
          .select({ data: siteCoupons.data })
          .from(siteCoupons)
          .where(sql`${siteCoupons.code} = ${input.coupon.trim().toUpperCase()}`)
      ).map((row) => row.data)
    : [];
  const { coupon, ...summary } = calculateOrderSummary({
    lines,
    couponCode: input.coupon,
    coupons,
    shippingCents: region ? regionFee(region, subtotal) : 0,
  });
  return {
    lines,
    unavailable: ids.filter((id) => !found.has(id)),
    summary: { ...summary, coupon: coupon?.code ?? null },
    shipping: {
      status:
        input.fulfillmentType === "pickup"
          ? "pickup"
          : region
            ? "ok"
            : hasCep
              ? "unavailable"
              : "pending",
      region: region?.name ?? null,
      freeAboveCents: region?.freeAboveCents ?? null,
      extraDays: region?.extraDays ?? 0,
    },
  };
}

export class CheckoutError extends Error {
  constructor(
    message: string,
    readonly code: "cart_changed" | "total_changed" | "invalid" = "invalid",
  ) {
    super(message);
  }
}

/** Recalcula tudo no servidor. Nada do que veio do navegador define preço, desconto ou frete. */
export async function buildVerifiedCheckout(payload: CheckoutRequest) {
  const quote = await quoteCart({
    items: payload.items,
    coupon: payload.coupon,
    fulfillmentType: payload.delivery.fulfillmentType,
    cep: payload.delivery.cep,
  });
  if (quote.unavailable.length)
    throw new CheckoutError("Um dos itens do carrinho saiu do catálogo.", "cart_changed");
  const blocked = quote.lines.find((line) => line.problem);
  if (blocked) throw new CheckoutError(`${blocked.name}: ${blocked.problem}`, "cart_changed");
  if (quote.shipping.status === "unavailable")
    throw new CheckoutError("Ainda não entregamos neste CEP. Você pode escolher a retirada.");
  if (payload.coupon && quote.summary.error) throw new CheckoutError(quote.summary.error);
  if (
    payload.expectedTotalCents !== undefined &&
    payload.expectedTotalCents !== quote.summary.totalCents
  )
    throw new CheckoutError(
      "Os valores do pedido mudaram. Confira o novo total antes de pagar.",
      "total_changed",
    );
  const lines = quote.lines.map(
    ({
      unitCents: _u,
      listCents: _l,
      available: _a,
      maxQty: _m,
      problem: _p,
      ...line
    }): OrderLine => line,
  );
  return {
    lines,
    summary: quote.summary,
    extraDays: quote.shipping.extraDays,
    orderId: `ago_${payload.attemptId}`,
  };
}
