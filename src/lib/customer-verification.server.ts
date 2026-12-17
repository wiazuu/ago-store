import "@tanstack/react-start/server-only";
import { createHmac } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { customerUsers, shopOrders } from "@/db/schema";
import { getDatabase } from "@/db/client.server";
import { safeEqual, serverSecret } from "@/lib/security.server";

const signature = (userId: string, email: string) =>
  createHmac("sha256", serverSecret())
    .update(`customer-email:${userId}:${email.toLowerCase()}`)
    .digest("base64url");

export function customerVerificationUrl(userId: string, email: string) {
  const base = (process.env.PUBLIC_SITE_URL || "https://agogf.com.br").replace(/\/$/, "");
  return `${base}/api/customer-verify?conta=${userId}&token=${signature(userId, email)}`;
}

/** Só quem recebe o e-mail consegue vincular os pedidos feitos como visitante àquele endereço. */
export async function verifyCustomerEmail(userId: string, token: string) {
  const db = getDatabase();
  const [user] = await db.select().from(customerUsers).where(eq(customerUsers.id, userId));
  if (!user || !safeEqual(token, signature(user.id, user.email))) return false;
  if (!user.emailVerifiedAt)
    await db
      .update(customerUsers)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(customerUsers.id, user.id));
  await linkGuestOrders(user.id, user.email);
  return true;
}

export async function linkGuestOrders(userId: string, email: string) {
  await getDatabase()
    .update(shopOrders)
    .set({ customerUserId: userId })
    .where(
      and(
        sql`lower(${shopOrders.customer}->>'email') = ${email.toLowerCase()}`,
        isNull(shopOrders.customerUserId),
      ),
    );
}
