import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { hashAdminPassword, type AdminSession } from "@/lib/admin-auth.server";
import { adminUsers, customerSubscriptions } from "@/db/schema";
import { Route as adminRoute } from "@/routes/api.admin";
import { Route as adminSessionRoute } from "@/routes/api.admin-session";
import { Route as quoteRoute } from "@/routes/api.cart-quote";
import { Route as checkoutRoute } from "@/routes/api.checkout";
import { Route as webhookRoute } from "@/routes/api.stripe-webhook";
import { signEvent } from "../support/fake-stripe.mjs";
import { FAKE_STRIPE_PORT, WEBHOOK_SECRET } from "../support/env";
import {
  checkoutPayload,
  createAdmin,
  createCustomer,
  createProduct,
  db,
  must,
  orderOf,
  stockOf,
  unique,
} from "../support/store";

type Handler = (context: { request: Request }) => Promise<Response>;
const handler = (route: unknown, method: string) =>
  (route as { options: { server: { handlers: Record<string, Handler> } } }).options.server.handlers[
    method
  ];
const origin = "http://localhost";
let ip = 0;
const post = (route: unknown, body: unknown, headers: Record<string, string> = {}) =>
  handler(
    route,
    "POST",
  )({
    request: new Request(`${origin}/api`, {
      method: "POST",
      headers: { origin, "x-real-ip": `10.0.0.${ip++}`, ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  });
const webhook = async (type: string, object: unknown, id?: string, secret = WEBHOOK_SECRET) => {
  const event = signEvent(type, object, secret, id);
  return post(webhookRoute, event.payload, { "stripe-signature": event.signature });
};
const stripeSession = async (orderId: string) => {
  const { rows } = await db().execute<{ id: string }>(
    sql`select stripe_session_id as id from shop_orders where id = ${orderId}`,
  );
  const response = await fetch(
    `http://127.0.0.1:${FAKE_STRIPE_PORT}/v1/checkout/sessions/${rows[0].id}`,
  );
  return (await response.json()) as Record<string, unknown> & { amount_total: number };
};

let admin: AdminSession;
beforeAll(async () => {
  admin = await createAdmin();
});

describe("checkout", () => {
  it("cobra o preço do banco, com frete e cupom do servidor, e confirma pelo webhook assinado", async () => {
    const { variants } = await createProduct(admin, {
      variants: [{ priceCents: 4000, promoPriceCents: 3000, initialStock: 5 }],
    });
    const code = `HTTP${unique().toUpperCase()}`;
    await must(admin, "coupon.save", {
      code,
      type: "fixed",
      value: 5,
      validUntil: "2099-12-31",
      minSubtotal: 0,
      usageLimit: 9,
      active: true,
    });
    const base = await checkoutPayload([{ variantId: variants[0].id, qty: 2 }]);
    const payload = {
      ...base,
      items: [{ variantId: variants[0].id, qty: 2, price: 1, unitCents: 1 }],
      coupon: code,
      delivery: {
        ...base.delivery,
        fulfillmentType: "delivery",
        cep: "69010-000",
        street: "Rua de Teste",
        number: "10",
        district: "Centro",
        city: "Manaus",
        state: "AM",
        shippingCents: 0,
      },
    };
    const response = await post(checkoutRoute, payload);
    const body = (await response.json()) as { url: string; orderId: string; error?: string };
    expect([response.status, body.error]).toEqual([200, undefined]);
    const session = await stripeSession(body.orderId);
    expect(session.amount_total).toBe(2 * 3000 + 1500 - 500);
    expect((await orderOf(body.orderId)).total_cents).toBe(7000);

    const paid = { ...session, payment_status: "paid" };
    expect(
      (await webhook("checkout.session.completed", paid, undefined, "whsec_errado")).status,
    ).toBe(400);
    expect((await orderOf(body.orderId)).payment_status).toBe("unpaid");
    for (let turn = 0; turn < 3; turn++)
      expect((await webhook("checkout.session.completed", paid, "evt_repetido")).status).toBe(200);
    expect((await orderOf(body.orderId)).payment_status).toBe("paid");
    expect(await stockOf(variants[0].id)).toEqual({ onHand: 3, reserved: 0 });
  });

  it("avisa quando o total mudou e quando o estoque acabou", async () => {
    const { variants } = await createProduct(admin, {
      variants: [{ priceCents: 1000, initialStock: 1 }],
    });
    const items = [{ variantId: variants[0].id, qty: 1 }];
    const changed = await post(
      checkoutRoute,
      await checkoutPayload(items, { expectedTotalCents: 1 }),
    );
    expect([changed.status, ((await changed.json()) as { code: string }).code]).toEqual([
      409,
      "total_changed",
    ]);
    const sold = await post(
      checkoutRoute,
      await checkoutPayload([{ variantId: variants[0].id, qty: 2 }]),
    );
    expect([sold.status, ((await sold.json()) as { code: string }).code]).toEqual([
      409,
      "cart_changed",
    ]);
  });

  it("uma nova tentativa libera o estoque da anterior", async () => {
    const { variants } = await createProduct(admin, {
      variants: [{ priceCents: 1000, initialStock: 1 }],
    });
    const items = [{ variantId: variants[0].id, qty: 1 }];
    const first = await checkoutPayload(items);
    expect((await post(checkoutRoute, first)).status).toBe(200);
    expect((await post(checkoutRoute, await checkoutPayload(items))).status).toBe(409);
    const retry = await checkoutPayload(items, { replacesAttemptId: first.attemptId });
    expect((await post(checkoutRoute, retry)).status).toBe(200);
    expect((await orderOf(`ago_${first.attemptId}`)).status).toBe("cancelado");
    expect(await stockOf(variants[0].id)).toEqual({ onHand: 1, reserved: 1 });
  });

  it("recusa entrega fora das regiões, data fora da agenda e origem desconhecida", async () => {
    const { variants } = await createProduct(admin);
    const base = await checkoutPayload([{ variantId: variants[0].id, qty: 1 }]);
    const far = await post(checkoutRoute, {
      ...base,
      delivery: {
        ...base.delivery,
        fulfillmentType: "delivery",
        cep: "01001000",
        street: "Praça",
        number: "1",
        district: "Sé",
        city: "São Paulo",
        state: "SP",
      },
    });
    expect(((await far.json()) as { error: string }).error).toMatch(/não entregamos/);
    const late = await post(checkoutRoute, {
      ...base,
      delivery: { ...base.delivery, scheduledDate: "2020-01-01" },
    });
    expect(late.status).toBe(409);
    expect((await post(checkoutRoute, base, { origin: "https://exemplo.test" })).status).toBe(403);
    expect(await stockOf(variants[0].id)).toEqual({ onHand: 10, reserved: 0 });
  });

  it("calcula o carrinho no servidor", async () => {
    const { variants } = await createProduct(admin);
    const response = await post(quoteRoute, {
      items: [{ variantId: variants[0].id, qty: 2 }],
      cep: "69010000",
    });
    expect(await response.json()).toMatchObject({
      summary: { subtotalCents: 2000, shippingCents: 1500, totalCents: 3500 },
      shipping: { status: "ok", region: "Manaus" },
    });
  });
});

describe("assinaturas antigas", () => {
  it("segue a Stripe sem trocar 'termina no fim do período' por 'ativa'", async () => {
    const customer = await createCustomer();
    const stripeId = `sub_${unique()}`;
    await db().insert(customerSubscriptions).values({
      userId: customer.id,
      kitId: "kit-antigo",
      status: "ending",
      stripeSubscriptionId: stripeId,
    });
    const statusAfter = async (type: string, fields: Record<string, unknown>) => {
      const response = await webhook(`customer.subscription.${type}`, {
        id: stripeId,
        object: "subscription",
        status: "active",
        ...fields,
      });
      expect(response.status).toBe(200);
      const { rows } = await db().execute<{ status: string }>(
        sql`select status from customer_subscriptions where stripe_subscription_id = ${stripeId}`,
      );
      return rows[0].status;
    };
    expect(await statusAfter("updated", { cancel_at_period_end: true })).toBe("ending");
    expect(await statusAfter("updated", { pause_collection: { behavior: "void" } })).toBe("paused");
    expect(await statusAfter("updated", {})).toBe("active");
    expect(await statusAfter("updated", { status: "past_due" })).toBe("past_due");
    expect(await statusAfter("deleted", { status: "canceled" })).toBe("cancelled");
  });
});

describe("painel administrativo", () => {
  it("exige sessão e token CSRF", async () => {
    const payload = { action: "brand.save", input: { name: `Marca ${unique()}` } };
    expect((await post(adminRoute, payload)).status).toBe(401);

    const username = `dona-${unique()}`;
    await db()
      .insert(adminUsers)
      .values({
        username,
        passwordHash: await hashAdminPassword("senha-de-teste-123"),
        role: "owner",
      });
    const login = await post(adminSessionRoute, { username, password: "senha-de-teste-123" });
    const { csrfToken } = (await login.json()) as { csrfToken: string };
    const cookie = login.headers.get("set-cookie")!.split(";")[0];
    expect(login.headers.get("set-cookie")).toMatch(/HttpOnly/i);

    expect((await post(adminRoute, payload, { cookie })).status).toBe(401);
    expect((await post(adminRoute, payload, { cookie, "x-csrf-token": "outro" })).status).toBe(401);
    expect(
      (
        await post(adminRoute, payload, {
          cookie,
          "x-csrf-token": csrfToken,
          origin: "https://exemplo.test",
        })
      ).status,
    ).toBe(401);
    expect((await post(adminRoute, payload, { cookie, "x-csrf-token": csrfToken })).status).toBe(
      200,
    );
  });

  it("bloqueia tentativas repetidas de senha", async () => {
    const statuses: number[] = [];
    for (let turn = 0; turn < 7; turn++)
      statuses.push(
        (
          await post(
            adminSessionRoute,
            { username: "ninguem", password: "errada" },
            { "x-real-ip": "10.9.9.9" },
          )
        ).status,
      );
    expect(statuses.at(-1)).toBe(429);
  });
});
