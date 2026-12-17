import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { AdminSession } from "@/lib/admin-auth.server";
import { adminUsers, inventoryLots } from "@/db/schema";
import { ensureInitialAdmin, hashAdminPassword } from "@/lib/admin-auth.server";
import { getCustomerAccount } from "@/lib/customer-account.server";
import { createCustomerCookie, loginCustomer, registerCustomer } from "@/lib/customer-auth.server";
import { customerVerificationUrl } from "@/lib/customer-verification.server";
import { moveStock, StockError } from "@/lib/inventory.server";
import { applyStripeEvent, applyStripeRefundEvent } from "@/lib/orders.server";
import { Route as adminSessionRoute } from "@/routes/api.admin-session";
import { Route as checkoutSessionRoute } from "@/routes/api.checkout-session.$id";
import { Route as verifyRoute } from "@/routes/api.customer-verify";
import { Route as mediaRoute } from "@/routes/api.media";
import {
  createAdmin,
  createCustomer,
  createProduct,
  db,
  must,
  orderOf,
  paidEvent,
  placeOrder,
  stockOf,
  unique,
} from "../support/store";

type Handler = (context: { request: Request; params: Record<string, string> }) => Promise<Response>;
const call = (
  route: unknown,
  method: string,
  url: string,
  init: RequestInit = {},
  params: Record<string, string> = {},
) =>
  (route as { options: { server: { handlers: Record<string, Handler> } } }).options.server.handlers[
    method
  ]({
    request: new Request(new URL(url, "http://localhost"), { method, ...init }),
    params,
  });

let admin: AdminSession;
beforeAll(async () => {
  admin = await createAdmin();
});

describe("contas de clientes", () => {
  it("link de confirmação sem a sessão da conta não entrega os pedidos da vítima", async () => {
    const email = `${unique()}@exemplo.test`;
    const { variants } = await createProduct(admin);
    const order = await placeOrder([{ variantId: variants[0].id, qty: 1 }], {
      customer: { name: "Vítima", email, phone: "(92) 90000-0000", cpf: "000.000.000-00" },
    });
    const owner = async () =>
      (
        await db().execute<{ owner: string | null }>(
          sql`select customer_user_id as owner from shop_orders where id = ${order.orderId}`,
        )
      ).rows[0].owner;

    const password = "senha-de-teste-123";
    const account = (await registerCustomer({ name: "Outra pessoa", email, password }))!;
    const link = customerVerificationUrl(account.id, email);

    const opened = await call(verifyRoute, "GET", link);
    expect(opened.headers.get("location")).toMatch(/^\/login\?conta=/);
    expect(await owner()).toBeNull();

    const login = await loginCustomer(new Request("http://localhost"), email, password);
    const cookie = createCustomerCookie(new Request("http://localhost"), login!.token);
    const confirmed = await call(verifyRoute, "GET", link, {
      headers: { cookie: cookie.split(";")[0] },
    });
    expect(confirmed.headers.get("location")).toBe("/minha-conta?email=confirmado");
    expect(await owner()).toBe(account.id);
  });

  it("não mostra a observação interna da equipe ao cliente", async () => {
    const customer = await createCustomer();
    const { variants } = await createProduct(admin);
    const order = await placeOrder([{ variantId: variants[0].id, qty: 1 }], {}, customer.id);
    await applyStripeEvent(paidEvent(order));
    await must(admin, "order.status", {
      id: order.orderId,
      status: "em-separacao",
      note: "cliente difícil",
    });
    const account = await getCustomerAccount({ userId: customer.id, email: customer.email });
    expect(account.histories.map((row) => row.status)).toContain("em-separacao");
    expect(JSON.stringify(account)).not.toContain("cliente difícil");
    expect(JSON.stringify(account)).not.toContain(admin.userId);
  });
});

describe("painel", () => {
  it("tentativas simultâneas de senha não passam do limite", async () => {
    const username = `alvo-${unique()}`;
    const passwordHash = await hashAdminPassword("senha-de-teste-123");
    await db().insert(adminUsers).values({ username, passwordHash, role: "owner" });
    const statuses = await Promise.all(
      Array.from({ length: 20 }, () =>
        call(adminSessionRoute, "POST", "/api/admin-session", {
          headers: { origin: "http://localhost", "x-real-ip": "10.8.8.8" },
          body: JSON.stringify({ username, password: "errada" }),
        }).then((response) => response.status),
      ),
    );
    expect(statuses.filter((status) => status === 401)).toHaveLength(5);
    expect(statuses.filter((status) => status === 429)).toHaveLength(15);
  });

  it("usuário sem e-mail não derruba o login de todos", async () => {
    await createAdmin("staff");
    process.env.ADMIN_INITIAL_EMAIL = "dona@exemplo.test";
    await db()
      .insert(adminUsers)
      .values({ username: `dona-${unique()}`, email: "dona@exemplo.test", passwordHash: "x" })
      .onConflictDoNothing();
    await expect(ensureInitialAdmin()).resolves.toBeUndefined();
    delete process.env.ADMIN_INITIAL_EMAIL;
  });

  it("exige permissão para enviar imagem", async () => {
    const username = `sep-${unique()}`;
    await db()
      .insert(adminUsers)
      .values({
        username,
        passwordHash: await hashAdminPassword("senha-de-teste-123"),
        role: "staff",
        permissions: ["pedidos"],
      });
    const login = await call(adminSessionRoute, "POST", "/api/admin-session", {
      headers: { origin: "http://localhost", "x-real-ip": "10.7.7.7" },
      body: JSON.stringify({ username, password: "senha-de-teste-123" }),
    });
    const { csrfToken } = (await login.json()) as { csrfToken: string };
    const reply = await call(mediaRoute, "POST", "/api/media", {
      headers: {
        origin: "http://localhost",
        cookie: login.headers.get("set-cookie")!.split(";")[0],
        "x-csrf-token": csrfToken,
      },
      body: new FormData(),
    });
    expect(reply.status).toBe(403);
  });
});

describe("estoque e pagamento", () => {
  it("não credita o lote de outro produto", async () => {
    const [mine, other] = [await createProduct(admin), await createProduct(admin)];
    const [lot] = await db()
      .insert(inventoryLots)
      .values({ variantId: other.variants[0].id, code: unique() })
      .returning();
    await expect(
      db().transaction((tx) =>
        moveStock(tx, {
          variantId: mine.variants[0].id,
          type: "entrada",
          quantity: 5,
          reason: "teste",
          lotId: lot.id,
          actorId: null,
        }),
      ),
    ).rejects.toThrow(StockError);
  });

  it("reembolso que chega antes do pagamento devolve a reserva e o cupom", async () => {
    const code = `SEC${unique().toUpperCase()}`;
    await must(admin, "coupon.save", {
      code,
      type: "fixed",
      value: 1,
      validUntil: "2099-12-31",
      minSubtotal: 0,
      usageLimit: 1,
      active: true,
    });
    const { variants } = await createProduct(admin);
    const order = await placeOrder([{ variantId: variants[0].id, qty: 4 }], { coupon: code });
    await applyStripeRefundEvent({
      id: `evt_${unique()}`,
      type: "charge.refunded",
      orderId: order.orderId,
      refundStatus: "succeeded",
      refundedCents: 3900,
    });
    await applyStripeEvent(paidEvent(order));
    expect(await stockOf(variants[0].id)).toEqual({ onHand: 10, reserved: 0 });
    expect(await orderOf(order.orderId)).toMatchObject({
      status: "reembolsado",
      coupon_held: false,
    });
  });

  it("boleto emitido mantém a reserva e sai da fila de abandonados", async () => {
    const { variants } = await createProduct(admin);
    const order = await placeOrder([{ variantId: variants[0].id, qty: 2 }]);
    await applyStripeEvent({ ...paidEvent(order), paymentStatus: "unpaid" });
    expect((await orderOf(order.orderId)).payment_status).toBe("processing");
    expect(await stockOf(variants[0].id)).toEqual({ onHand: 10, reserved: 2 });
    await applyStripeEvent({
      ...paidEvent(order),
      type: "checkout.session.async_payment_succeeded",
    });
    expect(await stockOf(variants[0].id)).toEqual({ onHand: 8, reserved: 0 });
  });

  it("não consulta a Stripe por sessões que a loja não criou", async () => {
    const reply = await call(
      checkoutSessionRoute,
      "GET",
      "/api/checkout-session/x",
      {},
      {
        id: "cs_live_inventada",
      },
    );
    expect(reply.status).toBe(404);
  });
});
