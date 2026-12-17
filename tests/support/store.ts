import { sql } from "drizzle-orm";
import { adminUsers, customerUsers } from "@/db/schema";
import { getDatabase } from "@/db/client.server";
import { adminActions, adminQueries, runAdmin } from "@/lib/admin-actions.server";
import type { AdminSession } from "@/lib/admin-auth.server";
import type { ProductInput } from "@/lib/admin-catalog.server";
import { clearCatalogCache } from "@/lib/catalog.server";
import { buildVerifiedCheckout } from "@/lib/checkout-business";
import { checkoutRequestSchema } from "@/lib/checkout-schema";
import { attachStripeSession, createPendingOrder } from "@/lib/orders.server";
import { listFulfillmentDays } from "@/lib/fulfillment.server";

export const db = () => getDatabase();
export const unique = () => crypto.randomUUID().slice(0, 8);

export async function createAdmin(
  role: "owner" | "staff" = "owner",
  permissions: string[] = [],
): Promise<AdminSession> {
  const [row] = await db()
    .insert(adminUsers)
    .values({ username: `admin-${unique()}`, passwordHash: "x", role, permissions })
    .returning();
  return { userId: row.id, username: row.username, tokenHash: "", csrfHash: "", role, permissions };
}

export async function createCustomer(email = `${unique()}@exemplo.test`) {
  const [row] = await db()
    .insert(customerUsers)
    .values({ name: "Cliente Teste", email, passwordHash: "x" })
    .returning();
  return row;
}

type Reply = { status: number; body: { data?: unknown; error?: string; fields?: string[] } };
export const act = (admin: AdminSession, name: string, input: unknown) =>
  runAdmin(adminActions, name, input, { admin, ipHash: "teste" }) as Promise<Reply>;
export const ask = (admin: AdminSession, name: string, input: unknown = {}) =>
  runAdmin(adminQueries, name, input, { admin, ipHash: "teste" }) as Promise<Reply>;

/** Executa a ação e falha o teste com a mensagem do servidor quando ela é recusada. */
export async function must<T = { id: string }>(
  admin: AdminSession,
  name: string,
  input: unknown,
): Promise<T> {
  const reply = await act(admin, name, input);
  if (reply.status !== 200)
    throw new Error(`${name}: ${reply.body.error} ${JSON.stringify(reply.body.fields ?? "")}`);
  return reply.body.data as T;
}

export async function createProduct(admin: AdminSession, input: Partial<ProductInput> = {}) {
  const { id } = await must(admin, "product.save", {
    name: `Produto ${unique()}`,
    variants: [{ priceCents: 1000, initialStock: 10 }],
    ...input,
  });
  return { id, variants: await variantsOf(id) };
}

export async function variantsOf(productId: string) {
  const { rows } = await db().execute<{
    id: string;
    name: string;
    sku: string | null;
    onHand: number;
    reserved: number;
  }>(sql`select id, name, sku, stock_on_hand as "onHand", stock_reserved as reserved
    from product_variants where product_id = ${productId} and archived_at is null order by sort_order`);
  return rows;
}
export async function stockOf(variantId: string) {
  const { rows } = await db().execute<{ onHand: number; reserved: number }>(
    sql`select stock_on_hand as "onHand", stock_reserved as reserved from product_variants where id = ${variantId}`,
  );
  return rows[0];
}
export async function orderOf(id: string) {
  const { rows } = await db().execute<{
    status: string;
    payment_status: string;
    total_cents: number;
    coupon_held: boolean;
  }>(
    sql`select status, payment_status, total_cents, coupon_held from shop_orders where id = ${id}`,
  );
  return rows[0];
}
export async function movementsOf(variantId: string) {
  const { rows } = await db().execute<{ type: string; quantity: number; balance_after: number }>(
    sql`select type, quantity, balance_after from inventory_movements where variant_id = ${variantId} order by created_at, balance_after desc`,
  );
  return rows;
}

export async function checkoutPayload(
  items: { variantId: string; qty: number }[],
  extra: Record<string, unknown> = {},
) {
  const [day] = (await listFulfillmentDays()).filter((item) => item.pickupEnabled);
  return {
    attemptId: crypto.randomUUID(),
    items,
    customer: {
      name: "Cliente Teste",
      email: "cliente@exemplo.test",
      phone: "(92) 90000-0000",
      cpf: "000.000.000-00",
    },
    delivery: { fulfillmentType: "pickup", scheduledDate: day.day, deliveryWindow: "tarde" },
    ...extra,
  };
}

/** Cria o pedido como a rota de checkout faz, sem abrir a página da Stripe. */
export async function placeOrder(
  items: { variantId: string; qty: number }[],
  extra: Record<string, unknown> = {},
  customerUserId?: string,
) {
  clearCatalogCache();
  const payload = checkoutRequestSchema.parse(await checkoutPayload(items, extra));
  const { lines, summary, orderId } = await buildVerifiedCheckout(payload);
  await createPendingOrder({ id: orderId, customerUserId, payload, lines, summary });
  const sessionId = `cs_test_${orderId.replace(/\W/g, "")}`;
  await attachStripeSession(orderId, sessionId);
  return { orderId, sessionId, lines, summary };
}

export const paidEvent = (
  order: { orderId: string; sessionId: string },
  id = `evt_${unique()}`,
) => ({
  id,
  type: "checkout.session.completed",
  orderId: order.orderId,
  sessionId: order.sessionId,
  paymentStatus: "paid",
});
