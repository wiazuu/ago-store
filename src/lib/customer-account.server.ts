import "@tanstack/react-start/server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import {
  customerAddresses,
  customerFavorites,
  customerSubscriptions,
  customerUsers,
  orderStatusHistory,
  shopOrders,
} from "@/db/schema";
import { getDatabase } from "@/db/client.server";
import { listProducts } from "@/lib/catalog.server";
import { linkGuestOrders } from "@/lib/customer-verification.server";
import { expireStalePendingOrders } from "@/lib/orders.server";
import { getStripe } from "@/lib/stripe.server";

export async function getCustomerAccount(user: { userId: string; email: string }) {
  await expireStalePendingOrders();
  const db = getDatabase();
  await db
    .update(customerUsers)
    .set({ referralCode: `AGO${user.userId.replace(/-/g, "").slice(0, 8).toUpperCase()}` })
    .where(and(eq(customerUsers.id, user.userId), sql`${customerUsers.referralCode} is null`));
  const [account] = await db
    .select({ verifiedAt: customerUsers.emailVerifiedAt })
    .from(customerUsers)
    .where(eq(customerUsers.id, user.userId));
  if (account?.verifiedAt) await linkGuestOrders(user.userId, user.email);
  const [profile, orders, addresses, favorites, subscriptions] = await Promise.all([
    db
      .select({
        id: customerUsers.id,
        name: customerUsers.name,
        email: customerUsers.email,
        phone: customerUsers.phone,
        loyaltyPoints: customerUsers.loyaltyPoints,
        referralCode: customerUsers.referralCode,
        createdAt: customerUsers.createdAt,
        emailVerifiedAt: customerUsers.emailVerifiedAt,
      })
      .from(customerUsers)
      .where(eq(customerUsers.id, user.userId))
      .limit(1),
    db
      .select({
        id: shopOrders.id,
        status: shopOrders.status,
        paymentStatus: shopOrders.paymentStatus,
        items: shopOrders.items,
        totalCents: shopOrders.totalCents,
        fulfillmentType: shopOrders.fulfillmentType,
        deliveryDate: shopOrders.deliveryDate,
        deliveryWindow: shopOrders.deliveryWindow,
        createdAt: shopOrders.createdAt,
      })
      .from(shopOrders)
      .where(eq(shopOrders.customerUserId, user.userId))
      .orderBy(desc(shopOrders.createdAt))
      .limit(100),
    db
      .select()
      .from(customerAddresses)
      .where(eq(customerAddresses.userId, user.userId))
      .orderBy(desc(customerAddresses.isDefault), desc(customerAddresses.updatedAt)),
    db
      .select({ productId: customerFavorites.productId })
      .from(customerFavorites)
      .where(eq(customerFavorites.userId, user.userId))
      .orderBy(desc(customerFavorites.createdAt))
      // Favoritos antigos de refeições continuam gravados, mas só produtos atuais são exibidos.
      .then((rows) => rows.map((row) => row.productId))
      .then((ids) => ids.filter((id) => z.string().uuid().safeParse(id).success))
      .then(async (ids) =>
        ids.length ? (await listProducts({ ids, porPagina: 60 })).products : [],
      ),
    db
      .select()
      .from(customerSubscriptions)
      .where(eq(customerSubscriptions.userId, user.userId))
      .orderBy(desc(customerSubscriptions.updatedAt)),
  ]);
  const histories = orders.length
    ? await db
        // A observação da equipe e o responsável são internos.
        .select({
          orderId: orderStatusHistory.orderId,
          status: orderStatusHistory.status,
          createdAt: orderStatusHistory.createdAt,
        })
        .from(orderStatusHistory)
        .where(
          sql`${orderStatusHistory.orderId} in (${sql.join(
            orders.map((order) => sql`${order.id}`),
            sql`, `,
          )})`,
        )
        .orderBy(desc(orderStatusHistory.createdAt))
    : [];
  return { profile: profile[0] || null, orders, addresses, favorites, subscriptions, histories };
}

export async function saveCustomerAddress(
  userId: string,
  input: {
    id?: string;
    label: string;
    cep: string;
    street: string;
    number: string;
    complement?: string;
    district: string;
    city: string;
    state: string;
    isDefault?: boolean;
  },
) {
  const db = getDatabase();
  if (input.isDefault)
    await db
      .update(customerAddresses)
      .set({ isDefault: false })
      .where(eq(customerAddresses.userId, userId));
  if (input.id) {
    const [row] = await db
      .update(customerAddresses)
      .set({
        label: input.label,
        cep: input.cep,
        street: input.street,
        number: input.number,
        complement: input.complement || null,
        district: input.district,
        city: input.city,
        state: input.state,
        isDefault: Boolean(input.isDefault),
        updatedAt: new Date(),
      })
      .where(and(eq(customerAddresses.id, input.id), eq(customerAddresses.userId, userId)))
      .returning();
    return row;
  }
  const [existing] = await db
    .select()
    .from(customerAddresses)
    .where(
      and(
        eq(customerAddresses.userId, userId),
        eq(customerAddresses.cep, input.cep),
        eq(customerAddresses.street, input.street),
        eq(customerAddresses.number, input.number),
      ),
    )
    .limit(1);
  if (existing) {
    const [row] = await db
      .update(customerAddresses)
      .set({
        label: input.label,
        complement: input.complement || null,
        district: input.district,
        isDefault: Boolean(input.isDefault),
        updatedAt: new Date(),
      })
      .where(eq(customerAddresses.id, existing.id))
      .returning();
    return row;
  }
  const [row] = await db
    .insert(customerAddresses)
    .values({
      userId,
      label: input.label,
      cep: input.cep,
      street: input.street,
      number: input.number,
      complement: input.complement || null,
      district: input.district,
      city: input.city,
      state: input.state,
      isDefault: Boolean(input.isDefault),
    })
    .returning();
  return row;
}

export async function toggleCustomerFavorite(userId: string, productId: string) {
  const db = getDatabase();
  const [existing] = await db
    .select()
    .from(customerFavorites)
    .where(and(eq(customerFavorites.userId, userId), eq(customerFavorites.productId, productId)))
    .limit(1);
  if (existing) {
    await db.delete(customerFavorites).where(eq(customerFavorites.id, existing.id));
    return false;
  }
  await db.insert(customerFavorites).values({ userId, productId });
  return true;
}

export async function updateCustomerSubscription(
  userId: string,
  id: string,
  status: "paused" | "cancelled",
) {
  const db = getDatabase();
  const [current] = await db
    .select()
    .from(customerSubscriptions)
    .where(and(eq(customerSubscriptions.id, id), eq(customerSubscriptions.userId, userId)))
    .limit(1);
  if (!current) return null;
  if (current.stripeSubscriptionId) {
    const stripe = getStripe();
    if (status === "cancelled") await stripe.subscriptions.cancel(current.stripeSubscriptionId);
    else
      await stripe.subscriptions.update(current.stripeSubscriptionId, {
        pause_collection: { behavior: "void" },
      });
  }
  const [row] = await db
    .update(customerSubscriptions)
    .set({ status, updatedAt: new Date() })
    .where(eq(customerSubscriptions.id, id))
    .returning();
  return row || null;
}

export async function updateCustomerProfile(
  userId: string,
  input: { name: string; phone: string },
) {
  const [row] = await getDatabase()
    .update(customerUsers)
    .set({ name: input.name, phone: input.phone, updatedAt: new Date() })
    .where(eq(customerUsers.id, userId))
    .returning({
      id: customerUsers.id,
      name: customerUsers.name,
      email: customerUsers.email,
      phone: customerUsers.phone,
    });
  return row;
}
