import "@tanstack/react-start/server-only";
import {
  and,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  lte,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import {
  auditLogs,
  customerSubscriptions,
  customerUsers,
  loyaltyTransactions,
  orderStatusHistory,
  products,
  productVariants,
  shopOrders,
  siteCoupons,
  stripeEvents,
} from "@/db/schema";
import { getDatabase, hasDatabase, type Transaction } from "@/db/client.server";
import { CheckoutError, type CartQuote, type OrderLine } from "@/lib/checkout-business";
import type { CheckoutRequest } from "@/lib/checkout-schema";
import { evaluateCoupon } from "@/lib/commerce";
import {
  sendLatePaymentAdminEmail,
  sendLowStockEmail,
  sendNewOrderAdminEmail,
  sendOrderStatusEmail,
  sendSubscriptionStatusEmail,
  type OrderEmailEvent,
} from "@/lib/email.server";
import {
  confirmReservations,
  expandDemand,
  releaseReservations,
  reserveStock,
  returnReservations,
} from "@/lib/inventory.server";
import {
  finalStatuses,
  hasShipped,
  isPaid,
  nextStatuses,
  orderStatusLabel,
} from "@/lib/order-status";
import { getLoyalty } from "@/lib/settings.server";
import { getStripe } from "@/lib/stripe.server";

export const PAYMENT_TIMEOUT_MINUTES = 15;
const PAYMENT_TIMEOUT_MS = PAYMENT_TIMEOUT_MINUTES * 60 * 1000;
let expirationSweep: Promise<{ cancelled: number; paid: number }> | null = null;

type Order = typeof shopOrders.$inferSelect;
const orderLines = (order: Pick<Order, "items">): Partial<OrderLine>[] =>
  Array.isArray(order.items)
    ? order.items.filter((item) => Boolean(item && typeof item === "object"))
    : [];

async function lockOrder(tx: Transaction, id: string) {
  const [order] = await tx.select().from(shopOrders).where(eq(shopOrders.id, id)).for("update");
  return order as Order | undefined;
}

/* ------------------------------ criação do pedido -------------------------- */

/**
 * Cria o pedido, ocupa o uso do cupom e reserva o estoque na mesma transação.
 * Se faltar qualquer item, nada é gravado.
 */
export async function createPendingOrder(input: {
  id: string;
  customerUserId?: string | null;
  payload: CheckoutRequest;
  lines: OrderLine[];
  summary: CartQuote["summary"];
}) {
  return getDatabase().transaction(async (tx) => {
    const { payload, lines, summary } = input;
    const [inserted] = await tx
      .insert(shopOrders)
      .values({
        id: input.id,
        customerUserId: input.customerUserId || null,
        customer: payload.customer,
        delivery: payload.delivery,
        items: lines,
        subtotalCents: summary.subtotalCents,
        shippingCents: summary.shippingCents,
        discountCents: summary.discountCents,
        totalCents: summary.totalCents,
        coupon: summary.coupon,
        couponHeld: Boolean(summary.coupon),
        fulfillmentType: payload.delivery.fulfillmentType,
        deliveryDate: payload.delivery.scheduledDate,
        deliveryWindow: payload.delivery.deliveryWindow,
      })
      .onConflictDoNothing()
      .returning({ id: shopOrders.id });
    if (!inserted) {
      const existing = await lockOrder(tx, input.id);
      const signature = (items: Partial<OrderLine>[]) =>
        items
          .map((item) => `${item.variantId}:${item.qty}`)
          .sort()
          .join("|");
      if (
        existing?.status === "aguardando-pagamento" &&
        existing.totalCents === summary.totalCents &&
        signature(orderLines(existing)) === signature(lines)
      )
        return;
      throw new CheckoutError("Esta tentativa de compra já foi encerrada. Tente novamente.");
    }
    if (summary.coupon) {
      const [row] = await tx
        .select()
        .from(siteCoupons)
        .where(eq(siteCoupons.code, summary.coupon.toUpperCase()))
        .for("update");
      const check = evaluateCoupon(summary.coupon, summary.subtotalCents, row ? [row.data] : []);
      if (!row || check.error || check.discountCents !== summary.discountCents)
        throw new CheckoutError(check.error || "Este cupom mudou. Aplique-o novamente.");
      await changeCouponUse(tx, row.code, 1);
    }
    await reserveStock(
      tx,
      input.id,
      await expandDemand(
        tx,
        lines.map((line) => ({ ...line, quantity: line.qty })),
      ),
      new Date(Date.now() + PAYMENT_TIMEOUT_MS),
    );
    await tx
      .insert(orderStatusHistory)
      .values({ orderId: input.id, status: "aguardando-pagamento", actorType: "system" });
  });
}

async function changeCouponUse(tx: Transaction, code: string, delta: 1 | -1) {
  await tx
    .update(siteCoupons)
    .set({
      data: sql`jsonb_set(${siteCoupons.data}, '{used}',
        to_jsonb(greatest(0, coalesce((${siteCoupons.data}->>'used')::int, 0) + ${delta}::int)))`,
    })
    .where(eq(siteCoupons.code, code));
}

/** Pedido que não foi pago: libera o uso do cupom e a reserva de estoque. */
async function releaseHolds(tx: Transaction, order: Order) {
  if (order.couponHeld && order.coupon) {
    await changeCouponUse(tx, order.coupon, -1);
    await tx.update(shopOrders).set({ couponHeld: false }).where(eq(shopOrders.id, order.id));
  }
  await releaseReservations(tx, order.id);
}

export async function attachStripeSession(id: string, stripeSessionId: string) {
  await getDatabase()
    .update(shopOrders)
    .set({ stripeSessionId, updatedAt: new Date() })
    .where(eq(shopOrders.id, id));
}

export async function isKnownStripeSession(sessionId: string) {
  const [row] = await getDatabase()
    .select({ id: shopOrders.id })
    .from(shopOrders)
    .where(eq(shopOrders.stripeSessionId, sessionId))
    .limit(1);
  return Boolean(row);
}

export async function cancelUnpaidOrder(
  id: string,
  options: { note: string; paymentStatus?: string; actorId?: string },
) {
  return getDatabase().transaction(async (tx) => {
    const order = await lockOrder(tx, id);
    if (!order || order.status !== "aguardando-pagamento" || isPaid(order.paymentStatus))
      return null;
    await releaseHolds(tx, order);
    const [row] = await tx
      .update(shopOrders)
      .set({
        status: "cancelado",
        paymentStatus: options.paymentStatus ?? "expired",
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(shopOrders.id, id))
      .returning();
    await tx.insert(orderStatusHistory).values({
      orderId: id,
      status: "cancelado",
      actorType: options.actorId ? "admin" : "system",
      actorId: options.actorId ?? null,
      note: options.note,
    });
    return row;
  });
}

/** Fecha a página de pagamento na Stripe antes de liberar o estoque do pedido. */
async function closeStripeSession(order: Pick<Order, "stripeSessionId">) {
  if (!order.stripeSessionId) return "closed" as const;
  const settled = ["paid", "no_payment_required"];
  let session = await getStripe().checkout.sessions.retrieve(order.stripeSessionId);
  if (session.status === "open" && !settled.includes(session.payment_status))
    session = await getStripe().checkout.sessions.expire(session.id);
  if (settled.includes(session.payment_status)) {
    await reconcileStripeCheckoutSession(session);
    return "paid" as const;
  }
  // "complete" sem pagamento é boleto emitido: a reserva continua até a resposta do banco.
  return session.status === "expired" ? ("closed" as const) : ("pending" as const);
}

/** O cliente voltou da Stripe e vai tentar de novo: a tentativa anterior devolve o estoque. */
export async function abandonAttempt(attemptId: string) {
  const id = `ago_${attemptId}`;
  const [order] = await getDatabase().select().from(shopOrders).where(eq(shopOrders.id, id));
  if (!order || order.status !== "aguardando-pagamento") return;
  if ((await closeStripeSession(order)) === "closed")
    await cancelUnpaidOrder(id, { note: "Tentativa substituída pelo cliente" });
}

/* --------------------------------- pagamento ------------------------------- */

async function changeSoldCount(tx: Transaction, order: Order, sign: 1 | -1) {
  for (const line of orderLines(order))
    if (line.productId && line.variantId && line.qty)
      await tx
        .update(products)
        .set({ soldCount: sql`greatest(0, ${products.soldCount} + ${sign * line.qty}::int)` })
        .where(eq(products.id, line.productId));
}

async function markPaid(
  tx: Transaction,
  order: Order,
  input: { sessionId: string; paymentStatus: string; note: string },
): Promise<{ order: Order; outcome: "paid" | "late" }> {
  const late = ["cancelado", "pagamento-falhou"].includes(order.status);
  const [row] = await tx
    .update(shopOrders)
    .set({
      stripeSessionId: input.sessionId,
      paymentStatus: input.paymentStatus,
      status: late ? order.status : "recebido",
      paidAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(shopOrders.id, order.id))
    .returning();
  if (!late) {
    await confirmReservations(tx, order.id);
    await changeSoldCount(tx, order, 1);
  }
  await tx.insert(orderStatusHistory).values({
    orderId: order.id,
    status: row.status,
    actorType: "stripe",
    note: late ? "Pagamento recebido após o encerramento. Reembolse o cliente." : input.note,
  });
  return { order: row, outcome: late ? "late" : "paid" };
}

async function notifyPayment(result: { order: Order; outcome: "paid" | "late" }) {
  if (result.outcome === "late") return sendLatePaymentAdminEmail(result.order);
  await sendOrderStatusEmail(result.order, "paid");
  await sendNewOrderAdminEmail(result.order);
  await alertLowStock(result.order.id);
}

async function alertLowStock(orderId: string) {
  const { rows } = await getDatabase().execute<{ id: string; name: string; available: number }>(sql`
    select v.id, p.name || case when v.name <> '' then ' · ' || v.name else '' end as name,
      v.stock_on_hand - v.stock_reserved as available
    from inventory_reservations r join product_variants v on v.id = r.variant_id
    join emporium_products p on p.id = v.product_id
    where r.order_id = ${orderId} and p.active and v.active
      and v.stock_on_hand - v.stock_reserved <= v.min_stock`);
  for (const row of rows)
    await sendLowStockEmail({ variantId: row.id, productName: row.name, stock: row.available });
}

export async function applyStripeEvent(event: {
  id: string;
  type: string;
  orderId: string | null;
  sessionId: string;
  paymentStatus?: string | null;
  subscriptionId?: string | null;
}) {
  if (!event.orderId || !hasDatabase()) return;
  const orderId = event.orderId;
  const result = await getDatabase().transaction(async (tx) => {
    const inserted = await tx
      .insert(stripeEvents)
      .values({ id: event.id, type: event.type })
      .onConflictDoNothing()
      .returning({ id: stripeEvents.id });
    if (!inserted.length) return null;
    const current = await lockOrder(tx, orderId);
    if (!current || isPaid(current.paymentStatus) || current.paymentStatus === "refunded")
      return null;
    if (current.stripeSessionId && current.stripeSessionId !== event.sessionId) return null;

    const paid =
      isPaid(event.paymentStatus ?? "") ||
      event.type === "checkout.session.async_payment_succeeded";
    if (paid) {
      const outcome = await markPaid(tx, current, {
        sessionId: event.sessionId,
        paymentStatus:
          event.paymentStatus === "no_payment_required" ? "no_payment_required" : "paid",
        note: event.type,
      });
      // Assinaturas do modelo antigo cujo pagamento já estava em andamento na virada.
      const firstItem = orderLines(current)[0];
      if (
        event.subscriptionId &&
        current.customerUserId &&
        current.subscriptionInterval &&
        firstItem?.productId
      )
        await tx
          .insert(customerSubscriptions)
          .values({
            userId: current.customerUserId,
            kitId: firstItem.productId,
            interval: current.subscriptionInterval,
            status: "active",
            nextDeliveryDate: current.deliveryDate,
            stripeSubscriptionId: event.subscriptionId,
          })
          .onConflictDoNothing();
      return outcome;
    }
    if (current.status !== "aguardando-pagamento") return null;

    const failed = event.type === "checkout.session.async_payment_failed";
    if (failed) await releaseHolds(tx, current);
    const [order] = await tx
      .update(shopOrders)
      .set({
        stripeSessionId: event.sessionId,
        paymentStatus: failed ? "failed" : "processing",
        status: failed ? "pagamento-falhou" : current.status,
        completedAt: failed ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(shopOrders.id, orderId))
      .returning();
    await tx.insert(orderStatusHistory).values({
      orderId,
      status: order.status,
      actorType: "stripe",
      note: failed ? event.type : "Pagamento em processamento",
    });
    return failed ? { order, outcome: "failed" as const } : null;
  });
  if (!result) return;
  if (result.outcome === "failed") await sendOrderStatusEmail(result.order, "payment_failed");
  else await notifyPayment({ order: result.order, outcome: result.outcome });
}

/** Evento "session.expired": a Stripe encerrou a página antes da nossa varredura. */
export async function applyStripeSessionExpired(event: { id: string; orderId: string | null }) {
  if (!event.orderId || !hasDatabase()) return;
  const order = await cancelUnpaidOrder(event.orderId, { note: "Prazo de pagamento encerrado" });
  if (order) await sendOrderStatusEmail(order, "cancelled");
}

export async function reconcileStripeCheckoutSession(session: {
  id: string;
  client_reference_id: string | null;
  payment_status: string;
}) {
  if (!hasDatabase() || !session.client_reference_id) return;
  if (!isPaid(session.payment_status)) return;
  const orderId = session.client_reference_id;
  const result = await getDatabase().transaction(async (tx) => {
    const current = await lockOrder(tx, orderId);
    if (!current || isPaid(current.paymentStatus) || current.paymentStatus === "refunded")
      return null;
    if (current.stripeSessionId && current.stripeSessionId !== session.id) return null;
    return markPaid(tx, current, {
      sessionId: session.id,
      paymentStatus: session.payment_status,
      note: "Pagamento conferido na Stripe",
    });
  });
  if (result) await notifyPayment(result);
}

export async function expireStalePendingOrders() {
  if (!hasDatabase()) return { cancelled: 0, paid: 0 };
  if (expirationSweep) return expirationSweep;
  expirationSweep = (async () => {
    const pending = await getDatabase()
      .select()
      .from(shopOrders)
      .where(
        and(
          eq(shopOrders.paymentStatus, "unpaid"),
          eq(shopOrders.status, "aguardando-pagamento"),
          lte(shopOrders.createdAt, new Date(Date.now() - PAYMENT_TIMEOUT_MS)),
        ),
      )
      .orderBy(shopOrders.createdAt)
      .limit(100);
    let cancelled = 0;
    let paid = 0;
    for (const order of pending) {
      try {
        const session = await closeStripeSession(order);
        if (session === "paid") paid++;
        // Boleto emitido sai da fila, senão ocuparia a varredura no lugar dos abandonados.
        if (session === "pending")
          await getDatabase()
            .update(shopOrders)
            .set({ paymentStatus: "processing", updatedAt: new Date() })
            .where(and(eq(shopOrders.id, order.id), eq(shopOrders.paymentStatus, "unpaid")));
        if (session !== "closed") continue;
      } catch (error) {
        console.error("ago.checkout.expiration_failed", {
          orderId: order.id,
          sessionId: order.stripeSessionId,
          error: error instanceof Error ? error.message : String(error),
        });
        continue;
      }
      const row = await cancelUnpaidOrder(order.id, {
        note: `Sem pagamento em ${PAYMENT_TIMEOUT_MINUTES} minutos`,
      });
      if (row) {
        cancelled++;
        await sendOrderStatusEmail(row, "cancelled");
      }
    }
    return { cancelled, paid };
  })();
  try {
    return await expirationSweep;
  } finally {
    expirationSweep = null;
  }
}

let lastReconciliation = 0;
/** Rede de segurança para webhooks que não chegaram. No máximo uma vez por minuto. */
async function reconcileRecentStripePayments() {
  if (!process.env.STRIPE_SECRET_KEY || Date.now() - lastReconciliation < 60_000) return;
  lastReconciliation = Date.now();
  const pending = await getDatabase()
    .select({ stripeSessionId: shopOrders.stripeSessionId })
    .from(shopOrders)
    .where(
      and(
        eq(shopOrders.status, "aguardando-pagamento"),
        isNotNull(shopOrders.stripeSessionId),
        gte(shopOrders.createdAt, new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)),
      ),
    )
    .orderBy(desc(shopOrders.createdAt))
    .limit(20);
  await Promise.allSettled(
    pending.map(async ({ stripeSessionId }) => {
      if (!stripeSessionId) return;
      const session = await getStripe().checkout.sessions.retrieve(stripeSessionId);
      await reconcileStripeCheckoutSession(session);
    }),
  );
}

/* ---------------------- assinaturas do modelo anterior --------------------- */

export async function applyStripeSubscriptionEvent(input: {
  id: string;
  type: "customer.subscription.updated" | "customer.subscription.deleted";
  subscriptionId: string;
  status: string;
}) {
  if (!hasDatabase()) return;
  const status =
    input.type === "customer.subscription.deleted" || input.status === "canceled"
      ? "cancelled"
      : input.status === "trialing"
        ? "active"
        : input.status;
  const recipient = await getDatabase().transaction(async (tx) => {
    const inserted = await tx
      .insert(stripeEvents)
      .values({ id: input.id, type: input.type })
      .onConflictDoNothing()
      .returning({ id: stripeEvents.id });
    if (!inserted.length) return null;
    const [current] = await tx
      .select({
        id: customerSubscriptions.id,
        status: customerSubscriptions.status,
        name: customerUsers.name,
        email: customerUsers.email,
      })
      .from(customerSubscriptions)
      .innerJoin(customerUsers, eq(customerSubscriptions.userId, customerUsers.id))
      .where(eq(customerSubscriptions.stripeSubscriptionId, input.subscriptionId))
      .for("update", { of: customerSubscriptions });
    // Quem cancela pela conta já está "cancelled" aqui e ainda precisa da confirmação.
    if (!current || (current.status === status && status !== "cancelled")) return null;
    await tx
      .update(customerSubscriptions)
      .set({ status, updatedAt: new Date() })
      .where(eq(customerSubscriptions.id, current.id));
    return { ...current, previous: current.status };
  });
  if (!recipient) return;
  // O fim da renovação é avisado pela equipe; aqui só saem mudanças que o cliente reconhece.
  const event =
    status === "cancelled"
      ? "cancelled"
      : status === "paused"
        ? "paused"
        : status === "active" && recipient.previous === "paused"
          ? "resumed"
          : null;
  if (event)
    await sendSubscriptionStatusEmail({
      eventId: input.id,
      to: recipient.email,
      name: recipient.name,
      event,
    });
}
export async function applyStripeInvoiceEvent(input: {
  id: string;
  type: "invoice.upcoming" | "invoice.payment_failed";
  subscriptionId: string | null;
}) {
  if (!hasDatabase() || !input.subscriptionId) return;
  const inserted = await getDatabase()
    .insert(stripeEvents)
    .values({ id: input.id, type: input.type })
    .onConflictDoNothing()
    .returning({ id: stripeEvents.id });
  if (!inserted.length) return;
  const [recipient] = await getDatabase()
    .select({ name: customerUsers.name, email: customerUsers.email })
    .from(customerSubscriptions)
    .innerJoin(customerUsers, eq(customerSubscriptions.userId, customerUsers.id))
    .where(eq(customerSubscriptions.stripeSubscriptionId, input.subscriptionId))
    .limit(1);
  if (recipient)
    await sendSubscriptionStatusEmail({
      eventId: input.id,
      to: recipient.email,
      name: recipient.name,
      event: input.type === "invoice.upcoming" ? "upcoming" : "payment_failed",
    });
}
/* --------------------------- reembolso e devolução ------------------------- */

async function reverseLoyalty(tx: Transaction, order: Order) {
  if (!order.customerUserId) return;
  const [earned] = await tx
    .select({ points: loyaltyTransactions.points })
    .from(loyaltyTransactions)
    .where(
      and(eq(loyaltyTransactions.orderId, order.id), eq(loyaltyTransactions.type, "order_earned")),
    );
  if (!earned) return;
  const reversed = await tx
    .insert(loyaltyTransactions)
    .values({
      userId: order.customerUserId,
      orderId: order.id,
      type: "order_reversed",
      points: -earned.points,
      description: `Pedido ${order.id} devolvido ou reembolsado`,
    })
    .onConflictDoNothing()
    .returning({ id: loyaltyTransactions.id });
  if (reversed.length)
    await tx
      .update(customerUsers)
      .set({
        loyaltyPoints: sql`greatest(0, ${customerUsers.loyaltyPoints} - ${earned.points}::int)`,
      })
      .where(eq(customerUsers.id, order.customerUserId));
}

/** Antes do envio a mercadoria ainda está na loja e volta ao saldo; depois, só com "devolvido". */
async function restock(
  tx: Transaction,
  order: Order,
  reason: string,
  actorId: string | null = null,
) {
  const returned = await returnReservations(tx, order.id, reason, {
    type: actorId ? "admin" : "system",
    id: actorId,
  });
  if (returned) await changeSoldCount(tx, order, -1);
}

export async function applyStripeRefundEvent(input: {
  id: string;
  type: string;
  orderId: string | null;
  refundStatus?: string | null;
  refundedCents: number;
}) {
  if (!hasDatabase() || !input.orderId) return;
  if (input.refundStatus === "failed" || input.refundStatus === "canceled") return;
  const orderId = input.orderId;
  const result = await getDatabase().transaction(async (tx) => {
    const inserted = await tx
      .insert(stripeEvents)
      .values({ id: input.id, type: input.type })
      .onConflictDoNothing()
      .returning({ id: stripeEvents.id });
    if (!inserted.length) return null;
    const current = await lockOrder(tx, orderId);
    if (!current || current.paymentStatus === "refunded") return null;
    if (input.refundedCents < current.totalCents) {
      if (input.type === "refund.created")
        await tx.insert(orderStatusHistory).values({
          orderId,
          status: current.status,
          actorType: "stripe",
          note: `Reembolso parcial de R$ ${(input.refundedCents / 100).toFixed(2).replace(".", ",")}`,
        });
      return null;
    }
    return markRefunded(tx, current, { type: "stripe", note: "Reembolso confirmado pela Stripe" });
  });
  if (result) await sendOrderStatusEmail(result, "refunded");
}

async function markRefunded(
  tx: Transaction,
  current: Order,
  actor: { type: "stripe" | "admin"; id?: string; note?: string },
) {
  // Reembolso que chegou antes do aviso de pagamento: a reserva ainda está aberta.
  if (!isPaid(current.paymentStatus)) await releaseHolds(tx, current);
  if (!hasShipped(current.status)) await restock(tx, current, "Pedido reembolsado", actor.id);
  await reverseLoyalty(tx, current);
  const [order] = await tx
    .update(shopOrders)
    .set({
      status: "reembolsado",
      paymentStatus: "refunded",
      completedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(shopOrders.id, current.id))
    .returning();
  await tx.insert(orderStatusHistory).values({
    orderId: current.id,
    status: "reembolsado",
    actorType: actor.type,
    actorId: actor.id ?? null,
    note: actor.note ?? null,
  });
  return order;
}

/* ---------------------------------- painel --------------------------------- */

export async function listOrders(filter: {
  status?: string;
  busca?: string;
  de?: string;
  ate?: string;
  pagina?: number;
  porPagina?: number;
}) {
  await expireStalePendingOrders();
  await reconcileRecentStripePayments();
  const db = getDatabase();
  const pageSize = Math.min(200, filter.porPagina ?? 25);
  const page = Math.max(1, filter.pagina ?? 1);
  const conditions: (SQL | undefined)[] = [];
  const groups: Record<string, string[]> = {
    separar: ["recebido", "em-separacao", "em-preparacao"],
    enviar: ["embalado", "pronto"],
    caminho: ["enviado", "saiu-para-entrega", "pronto-retirada"],
    concluidos: ["entregue", "retirado"],
    encerrados: ["cancelado", "pagamento-falhou", "reembolsado", "devolvido"],
  };
  if (filter.status === "reembolsar")
    conditions.push(
      and(
        inArray(shopOrders.status, ["cancelado", "pagamento-falhou", "devolvido"]),
        eq(shopOrders.paymentStatus, "paid"),
      ),
    );
  else if (filter.status === "abertos")
    conditions.push(notInArray(shopOrders.status, [...finalStatuses, "pagamento-falhou"]));
  else if (filter.status)
    conditions.push(inArray(shopOrders.status, groups[filter.status] ?? [filter.status]));
  if (filter.busca) {
    const term = `%${filter.busca.replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(
      or(
        ilike(shopOrders.id, term),
        sql`${shopOrders.customer}->>'name' ilike ${term}`,
        sql`${shopOrders.customer}->>'email' ilike ${term}`,
        sql`${shopOrders.customer}->>'phone' ilike ${term}`,
      ),
    );
  }
  if (filter.de)
    conditions.push(gte(shopOrders.createdAt, new Date(`${filter.de}T00:00:00-04:00`)));
  if (filter.ate)
    conditions.push(lte(shopOrders.createdAt, new Date(`${filter.ate}T23:59:59.999-04:00`)));
  const where = and(...conditions);
  const [orders, [{ total }]] = await Promise.all([
    db
      .select()
      .from(shopOrders)
      .where(where)
      .orderBy(desc(shopOrders.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(shopOrders)
      .where(where),
  ]);
  return { orders, total, page, pages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getOrderDetail(id: string) {
  const db = getDatabase();
  const [[order], history] = await Promise.all([
    db.select().from(shopOrders).where(eq(shopOrders.id, id)),
    db
      .select()
      .from(orderStatusHistory)
      .where(eq(orderStatusHistory.orderId, id))
      .orderBy(desc(orderStatusHistory.createdAt)),
  ]);
  if (!order) return null;
  const variantIds = orderLines(order).flatMap((line) => [
    ...(line.variantId ? [line.variantId] : []),
    ...(line.components ?? []).map((item) => item.variantId),
  ]);
  const barcodes = variantIds.length
    ? await db
        .select({ id: productVariants.id, barcode: productVariants.barcode })
        .from(productVariants)
        .where(inArray(productVariants.id, variantIds))
    : [];
  return {
    order,
    history,
    barcodes: Object.fromEntries(
      barcodes.flatMap((row) => (row.barcode ? [[row.id, row.barcode]] : [])),
    ),
    nextStatuses: nextStatuses(order),
  };
}

export async function savePicking(id: string, picking: Record<string, number>) {
  const [row] = await getDatabase()
    .update(shopOrders)
    .set({ picking, updatedAt: new Date() })
    .where(
      and(
        eq(shopOrders.id, id),
        inArray(shopOrders.status, ["recebido", "em-separacao", "em-preparacao"]),
      ),
    )
    .returning({ id: shopOrders.id });
  return Boolean(row);
}

const statusEmails: Record<string, OrderEmailEvent> = {
  "em-separacao": "preparing",
  "pronto-retirada": "ready",
  enviado: "out_for_delivery",
  entregue: "delivered",
  retirado: "picked_up",
  cancelado: "cancelled",
  devolvido: "returned",
  reembolsado: "refunded",
};

export async function updateOrderStatus(
  id: string,
  status: string,
  actorId: string,
  ipHash: string,
  note?: string,
) {
  const db = getDatabase();
  const [before] = await db.select().from(shopOrders).where(eq(shopOrders.id, id));
  if (!before) return null;
  const assertAllowed = (order: Order) => {
    if (!nextStatuses(order).includes(status))
      throw new Error(
        `O pedido está em "${orderStatusLabel(order.status)}" e não pode ir para "${orderStatusLabel(status)}".`,
      );
  };
  assertAllowed(before);

  if (status === "cancelado") {
    const session = await closeStripeSession(before);
    if (session === "paid")
      throw new Error("O pagamento acabou de ser confirmado. Atualize a lista.");
    if (session === "pending")
      throw new Error("Há um boleto emitido para este pedido. Aguarde o vencimento.");
  }
  if (status === "reembolsado" && before.totalCents > 0) {
    if (!before.stripeSessionId) throw new Error("Este pedido não tem pagamento na Stripe.");
    const session = await getStripe().checkout.sessions.retrieve(before.stripeSessionId);
    const paymentIntent =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id;
    if (!paymentIntent)
      throw new Error(
        "A Stripe não localizou o pagamento. Faça o reembolso pelo painel da Stripe.",
      );
    await getStripe().refunds.create(
      { payment_intent: paymentIntent, metadata: { order_id: id, source: "ago_admin" } },
      { idempotencyKey: `${id}:refund` },
    );
  }

  const loyalty = await getLoyalty();
  const order = await db.transaction(async (tx) => {
    const current = await lockOrder(tx, id);
    if (!current) return null;
    // O webhook do reembolso pode chegar antes deste ponto; nesse caso já está tudo gravado.
    if (status === "reembolsado" && current.paymentStatus === "refunded") return current;
    assertAllowed(current);
    await tx.insert(auditLogs).values({
      actorId,
      action: "order.status",
      entity: "shop_order",
      entityId: id,
      details: { from: current.status, status, ...(note ? { note } : {}) },
      ipHash,
    });
    if (status === "reembolsado")
      return markRefunded(tx, current, { type: "admin", id: actorId, note });
    if (status === "cancelado") await releaseHolds(tx, current);
    if (status === "devolvido") {
      await restock(tx, current, "Mercadoria devolvida", actorId);
      await reverseLoyalty(tx, current);
    }
    const [row] = await tx
      .update(shopOrders)
      .set({
        status,
        ...(status === "cancelado" ? { paymentStatus: "expired" } : {}),
        completedAt: finalStatuses.includes(status) ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(shopOrders.id, id))
      .returning();
    await tx
      .insert(orderStatusHistory)
      .values({ orderId: id, status, actorType: "admin", actorId, note: note || null });
    if (["entregue", "retirado"].includes(status) && row.customerUserId && loyalty.active) {
      const points = Math.floor((row.totalCents / 100) * loyalty.pointsPerReal);
      const earned = points
        ? await tx
            .insert(loyaltyTransactions)
            .values({
              userId: row.customerUserId,
              orderId: id,
              type: "order_earned",
              points,
              description: `Pedido ${id} concluído`,
            })
            .onConflictDoNothing()
            .returning({ id: loyaltyTransactions.id })
        : [];
      if (earned.length)
        await tx
          .update(customerUsers)
          .set({ loyaltyPoints: sql`${customerUsers.loyaltyPoints} + ${points}::int` })
          .where(eq(customerUsers.id, row.customerUserId));
    }
    return row;
  });
  if (order && statusEmails[status]) await sendOrderStatusEmail(order, statusEmails[status]);
  return order;
}

type PaymentExpirationRuntime = typeof globalThis & {
  __agoPaymentExpirationTimer?: ReturnType<typeof setInterval>;
};
const paymentExpirationRuntime = globalThis as PaymentExpirationRuntime;
if (!paymentExpirationRuntime.__agoPaymentExpirationTimer) {
  const timer = setInterval(() => {
    void expireStalePendingOrders().catch((error) =>
      console.error(
        "ago.checkout.expiration_sweep_failed",
        error instanceof Error ? error.message : error,
      ),
    );
  }, 60_000);
  timer.unref?.();
  paymentExpirationRuntime.__agoPaymentExpirationTimer = timer;
}
