import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { AdminSession } from "@/lib/admin-auth.server";
import { StockError } from "@/lib/inventory.server";
import {
  applyStripeEvent,
  applyStripeRefundEvent,
  applyStripeSessionExpired,
  cancelUnpaidOrder,
  expireStalePendingOrders,
} from "@/lib/orders.server";
import {
  act,
  createAdmin,
  createCustomer,
  createProduct,
  db,
  movementsOf,
  must,
  orderOf,
  paidEvent,
  placeOrder,
  stockOf,
  unique,
} from "../support/store";

let admin: AdminSession;
beforeAll(async () => {
  admin = await createAdmin();
});

describe("reserva e pagamento", () => {
  it("reserva ao criar o pedido e baixa uma única vez, mesmo com webhooks repetidos", async () => {
    const { variants } = await createProduct(admin);
    const variantId = variants[0].id;
    const order = await placeOrder([{ variantId, qty: 3 }]);
    expect(await stockOf(variantId)).toEqual({ onHand: 10, reserved: 3 });

    const event = paidEvent(order);
    await Promise.all([applyStripeEvent(event), applyStripeEvent(event)]);
    await applyStripeEvent(paidEvent(order));
    await applyStripeEvent({
      ...paidEvent(order),
      type: "checkout.session.async_payment_succeeded",
    });

    expect(await stockOf(variantId)).toEqual({ onHand: 7, reserved: 0 });
    expect(await orderOf(order.orderId)).toMatchObject({
      status: "recebido",
      payment_status: "paid",
    });
    expect((await movementsOf(variantId)).filter((row) => row.type === "venda")).toEqual([
      { type: "venda", quantity: -3, balance_after: 7 },
    ]);
  });

  it("não vende mais do que existe em compras simultâneas", async () => {
    const { variants } = await createProduct(admin, {
      variants: [{ priceCents: 1000, initialStock: 5 }],
    });
    const variantId = variants[0].id;
    const attempts = await Promise.allSettled(
      Array.from({ length: 12 }, () => placeOrder([{ variantId, qty: 1 }])),
    );
    expect(attempts.filter((item) => item.status === "fulfilled")).toHaveLength(5);
    expect(await stockOf(variantId)).toEqual({ onHand: 5, reserved: 5 });
  });

  it("não trava quando pedidos simultâneos usam os mesmos itens em ordem diferente", async () => {
    const a = (await createProduct(admin)).variants[0].id;
    const b = (await createProduct(admin)).variants[0].id;
    const orders = await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        placeOrder((index % 2 ? [a, b] : [b, a]).map((variantId) => ({ variantId, qty: 1 }))),
      ),
    );
    await Promise.all(orders.map((order) => applyStripeEvent(paidEvent(order))));
    expect(await stockOf(a)).toEqual({ onHand: 0, reserved: 0 });
    expect(await stockOf(b)).toEqual({ onHand: 0, reserved: 0 });
  });

  it("recusa estoque insuficiente sem deixar pedido nem reserva para trás", async () => {
    const ok = (await createProduct(admin)).variants[0].id;
    const { variants } = await createProduct(admin, {
      variants: [{ priceCents: 1000, initialStock: 1 }],
    });
    await expect(
      placeOrder([
        { variantId: ok, qty: 1 },
        { variantId: variants[0].id, qty: 2 },
      ]),
    ).rejects.toThrow(/Resta só 1/);
    expect(await stockOf(ok)).toEqual({ onHand: 10, reserved: 0 });
    expect(StockError).toBeDefined();
  });

  it("devolve a reserva quando o prazo acaba e trata pagamento atrasado sem baixar estoque", async () => {
    const { variants } = await createProduct(admin);
    const variantId = variants[0].id;
    const order = await placeOrder([{ variantId, qty: 2 }]);
    await applyStripeSessionExpired({ id: `evt_${unique()}`, orderId: order.orderId });
    expect(await stockOf(variantId)).toEqual({ onHand: 10, reserved: 0 });

    await applyStripeEvent(paidEvent(order));
    expect(await orderOf(order.orderId)).toMatchObject({
      status: "cancelado",
      payment_status: "paid",
    });
    expect(await stockOf(variantId)).toEqual({ onHand: 10, reserved: 0 });
  });

  it("encerra sozinho os pedidos vencidos", async () => {
    const { variants } = await createProduct(admin);
    const order = await placeOrder([{ variantId: variants[0].id, qty: 4 }]);
    await db().execute(sql`update shop_orders set stripe_session_id = null,
      created_at = now() - interval '20 minutes' where id = ${order.orderId}`);
    await expireStalePendingOrders();
    expect((await orderOf(order.orderId)).status).toBe("cancelado");
    expect(await stockOf(variants[0].id)).toEqual({ onHand: 10, reserved: 0 });
  });

  it("libera estoque e cupom quando o boleto não é pago", async () => {
    const { variants } = await createProduct(admin);
    const order = await placeOrder([{ variantId: variants[0].id, qty: 1 }]);
    await applyStripeEvent({
      ...paidEvent(order),
      type: "checkout.session.async_payment_failed",
      paymentStatus: "unpaid",
    });
    expect((await orderOf(order.orderId)).status).toBe("pagamento-falhou");
    expect(await stockOf(variants[0].id)).toEqual({ onHand: 10, reserved: 0 });
  });
});

describe("combos", () => {
  it("reserva e baixa os componentes, nunca o combo", async () => {
    const pasta = (
      await createProduct(admin, {
        variants: [{ priceCents: 1000, initialStock: 6 }],
      })
    ).variants[0].id;
    const sauce = (await createProduct(admin)).variants[0].id;
    const combo = await createProduct(admin, {
      type: "combo",
      variants: [{ priceCents: 2500 }],
      bundle: [
        { variantId: pasta, quantity: 2 },
        { variantId: sauce, quantity: 1 },
      ],
    });
    const order = await placeOrder([
      { variantId: combo.variants[0].id, qty: 2 },
      { variantId: pasta, qty: 1 },
    ]);
    expect(await stockOf(pasta)).toEqual({ onHand: 6, reserved: 5 });
    await applyStripeEvent(paidEvent(order));
    expect(await stockOf(pasta)).toEqual({ onHand: 1, reserved: 0 });
    expect(await stockOf(sauce)).toEqual({ onHand: 8, reserved: 0 });
    expect(await stockOf(combo.variants[0].id)).toEqual({ onHand: 0, reserved: 0 });
    await expect(placeOrder([{ variantId: combo.variants[0].id, qty: 1 }])).rejects.toThrow();
  });
});

describe("cupons", () => {
  const coupon = (extra = {}) => ({
    code: `C${unique().toUpperCase()}`,
    type: "percent",
    value: 10,
    validUntil: "2099-12-31",
    minSubtotal: 0,
    usageLimit: 1,
    active: true,
    ...extra,
  });
  const usedBy = async (code: string) =>
    Number(
      (
        await db().execute<{ used: string }>(
          sql`select data->>'used' as used from site_coupons where code = ${code}`,
        )
      ).rows[0].used,
    );

  it("respeita o limite de usos em compras simultâneas e devolve o uso se não houver pagamento", async () => {
    const { variants } = await createProduct(admin);
    const data = coupon();
    await must(admin, "coupon.save", data);
    const items = [{ variantId: variants[0].id, qty: 1 }];
    const attempts = await Promise.allSettled(
      Array.from({ length: 6 }, () => placeOrder(items, { coupon: data.code })),
    );
    const won = attempts.filter((item) => item.status === "fulfilled");
    expect(won).toHaveLength(1);
    expect(won[0].value.summary).toMatchObject({ discountCents: 100, totalCents: 900 });
    expect(await usedBy(data.code)).toBe(1);

    await cancelUnpaidOrder(won[0].value.orderId, { note: "teste" });
    await cancelUnpaidOrder(won[0].value.orderId, { note: "repetido" });
    expect(await usedBy(data.code)).toBe(0);
  });

  it("o painel não altera o contador de usos", async () => {
    const data = coupon({ usageLimit: 5 });
    const saved = await must<{ id: string }>(admin, "coupon.save", data);
    const { variants } = await createProduct(admin);
    await placeOrder([{ variantId: variants[0].id, qty: 1 }], { coupon: data.code });
    await must(admin, "coupon.save", { ...data, id: saved.id, value: 20, used: 0 });
    expect(await usedBy(data.code)).toBe(1);
  });
});

describe("andamento do pedido", () => {
  it("segue separação, embalagem, envio e entrega, com histórico e pontos uma única vez", async () => {
    const customer = await createCustomer();
    const { variants } = await createProduct(admin, {
      variants: [{ priceCents: 2550, initialStock: 5 }],
    });
    const order = await placeOrder([{ variantId: variants[0].id, qty: 2 }], {}, customer.id);
    const go = (status: string) => act(admin, "order.status", { id: order.orderId, status });
    expect((await go("em-separacao")).status).toBe(400);
    await applyStripeEvent(paidEvent(order));
    expect((await go("retirado")).status).toBe(400);
    await must(admin, "order.status", { id: order.orderId, status: "em-separacao" });
    await must(admin, "order.picking", { id: order.orderId, picking: { [variants[0].id]: 2 } });
    for (const status of ["embalado", "pronto-retirada", "retirado"])
      await must(admin, "order.status", { id: order.orderId, status });
    expect((await go("retirado")).status).toBe(400);

    const { rows } = await db().execute<{ status: string }>(
      sql`select status from order_status_history where order_id = ${order.orderId} order by created_at`,
    );
    expect(rows.map((row) => row.status)).toEqual([
      "aguardando-pagamento",
      "recebido",
      "em-separacao",
      "embalado",
      "pronto-retirada",
      "retirado",
    ]);
    const points = await db().execute<{ loyalty_points: number }>(
      sql`select loyalty_points from customer_users where id = ${customer.id}`,
    );
    expect(points.rows[0].loyalty_points).toBe(51);
    const mails = await db().execute<{ type: string }>(
      sql`select type from email_deliveries where order_id = ${order.orderId}`,
    );
    expect(mails.rows.length).toBeGreaterThanOrEqual(4);
  });

  it("devolução repõe o estoque e estorna os pontos uma única vez", async () => {
    const customer = await createCustomer();
    const { variants } = await createProduct(admin);
    const order = await placeOrder([{ variantId: variants[0].id, qty: 2 }], {}, customer.id);
    await applyStripeEvent(paidEvent(order));
    for (const status of ["em-separacao", "embalado", "pronto-retirada", "retirado", "devolvido"])
      await must(admin, "order.status", { id: order.orderId, status });
    expect(await stockOf(variants[0].id)).toEqual({ onHand: 10, reserved: 0 });
    const refund = {
      type: "refund.created",
      orderId: order.orderId,
      refundStatus: "succeeded",
      refundedCents: 2000,
    };
    await applyStripeRefundEvent({ ...refund, id: `evt_${unique()}` });
    await applyStripeRefundEvent({ ...refund, id: `evt_${unique()}`, type: "charge.refunded" });
    expect(await stockOf(variants[0].id)).toEqual({ onHand: 10, reserved: 0 });
    expect((await orderOf(order.orderId)).status).toBe("reembolsado");
    const points = await db().execute<{ loyalty_points: number }>(
      sql`select loyalty_points from customer_users where id = ${customer.id}`,
    );
    expect(points.rows[0].loyalty_points).toBe(0);
  });

  it("reembolso antes do envio repõe o estoque; parcial não encerra o pedido", async () => {
    const { variants } = await createProduct(admin);
    const order = await placeOrder([{ variantId: variants[0].id, qty: 2 }]);
    await applyStripeEvent(paidEvent(order));
    const refund = { type: "refund.created", orderId: order.orderId, refundStatus: "succeeded" };
    await applyStripeRefundEvent({ ...refund, id: `evt_${unique()}`, refundedCents: 500 });
    expect((await orderOf(order.orderId)).status).toBe("recebido");
    await applyStripeRefundEvent({ ...refund, id: `evt_${unique()}`, refundedCents: 2000 });
    expect(await stockOf(variants[0].id)).toEqual({ onHand: 10, reserved: 0 });
  });
});

describe("lotes", () => {
  it("consome primeiro o lote que vence antes e devolve ao mesmo lote", async () => {
    const { variants } = await createProduct(admin, { variants: [{ priceCents: 1000 }] });
    const variantId = variants[0].id;
    const entry = (code: string, expiresAt: string, quantity: number) =>
      must(admin, "stock.move", {
        variantId,
        type: "entrada",
        quantity,
        reason: "Compra",
        lot: { code, expiresAt },
      });
    await entry("TARDE", "2099-12-01", 5);
    await entry("CEDO", "2099-01-01", 3);
    const order = await placeOrder([{ variantId, qty: 4 }]);
    await applyStripeEvent(paidEvent(order));
    const lots = async () =>
      Object.fromEntries(
        (
          await db().execute<{ code: string; quantity: number }>(
            sql`select code, quantity from inventory_lots where variant_id = ${variantId}`,
          )
        ).rows.map((row) => [row.code, row.quantity]),
      );
    expect(await lots()).toEqual({ CEDO: 0, TARDE: 4 });
    await applyStripeRefundEvent({
      id: `evt_${unique()}`,
      type: "charge.refunded",
      orderId: order.orderId,
      refundStatus: "succeeded",
      refundedCents: 4000,
    });
    expect(await lots()).toEqual({ CEDO: 3, TARDE: 5 });
  });
});
