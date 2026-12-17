import { describe, expect, it } from "vitest";
import { formatAttributeFilters, parseAttributeFilters } from "@/lib/catalog-search";
import { calculateOrderSummary, evaluateCoupon } from "@/lib/commerce";
import { nextStatuses } from "@/lib/order-status";
import { slugify } from "@/lib/text";

const coupon = {
  id: "1",
  code: "DEZ",
  type: "percent" as const,
  value: 10,
  validUntil: "2026-12-31",
  minSubtotal: 50,
  usageLimit: 2,
  used: 0,
  active: true,
};
const day = new Date("2026-12-17T12:00:00-04:00");

describe("cupom e total", () => {
  it("valida mínimo, validade no fuso de Manaus, limite e situação", () => {
    const check = (subtotal: number, extra = {}, today = day) =>
      evaluateCoupon(" dez ", subtotal, [{ ...coupon, ...extra }], today);
    expect(check(10_000).discountCents).toBe(1000);
    expect(check(4_999).error).toMatch(/Pedido mínimo/);
    expect(check(10_000, {}, new Date("2026-12-31T23:30:00-04:00")).error).toBeNull();
    expect(check(10_000, {}, new Date("2027-01-01T00:30:00-04:00")).error).toMatch(/expirou/);
    expect(check(10_000, { used: 2 }).error).toMatch(/limite/);
    expect(check(10_000, { active: false }).error).toMatch(/inválido/);
  });
  it("o desconto fixo nunca passa do subtotal", () => {
    const summary = calculateOrderSummary({
      lines: [{ qty: 1, unitCents: 6000 }],
      couponCode: "DEZ",
      coupons: [{ ...coupon, type: "fixed", value: 500 }],
      shippingCents: 1500,
      today: day,
    });
    expect(summary).toMatchObject({ discountCents: 6000, totalCents: 1500 });
  });
});

describe("situações do pedido", () => {
  const next = (status: string, paymentStatus = "paid", fulfillmentType = "delivery") =>
    nextStatuses({ status, paymentStatus, fulfillmentType });
  it("só avança pedido pago e separa entrega de retirada", () => {
    expect(next("aguardando-pagamento", "unpaid")).toEqual(["cancelado"]);
    expect(next("recebido", "unpaid")).toEqual([]);
    expect(next("embalado")).toContain("enviado");
    expect(next("embalado", "paid", "pickup")).toContain("pronto-retirada");
    expect(next("cancelado")).toEqual(["reembolsado"]);
    expect(next("cancelado", "expired")).toEqual([]);
  });
  it("continua pedidos criados com as situações antigas", () => {
    expect(next("em-preparacao")).toContain("embalado");
    expect(next("saiu-para-entrega")).toContain("entregue");
  });
});

describe("textos e filtros", () => {
  it("gera endereços sem acento", () => expect(slugify("Pães & Açaí 100%")).toBe("paes-acai-100"));
  it("guarda filtros na URL sem perder vírgulas e acentos", () => {
    const filters = { formato: ["Curta, com furo", "Longa"], gluten: ["false"] };
    expect(parseAttributeFilters(formatAttributeFilters(filters))).toEqual(filters);
  });
});
