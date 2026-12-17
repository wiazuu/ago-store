import type { Coupon } from "@/data/types";

export type CouponResult = {
  coupon: Coupon | null;
  discountCents: number;
  error: string | null;
};

export type OrderSummary = CouponResult & {
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
};

const brl = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Regras do cupom. "used" já conta os pedidos que estão aguardando pagamento. */
export function evaluateCoupon(
  code: string | null | undefined,
  subtotalCents: number,
  coupons: Coupon[],
  today = new Date(),
): CouponResult {
  const none = (error: string | null) => ({ coupon: null, discountCents: 0, error });
  if (!code?.trim()) return none(null);
  const coupon = coupons.find((item) => item.code.toUpperCase() === code.trim().toUpperCase());
  if (!coupon || !coupon.active) return none("Cupom inválido ou inativo.");
  const endOfValidity = new Date(`${coupon.validUntil}T23:59:59.999-04:00`);
  if (Number.isNaN(endOfValidity.getTime()) || today > endOfValidity)
    return none("Este cupom expirou.");
  if (coupon.used >= coupon.usageLimit) return none("Este cupom atingiu o limite de usos.");
  if (subtotalCents < Math.round(coupon.minSubtotal * 100))
    return none(`Pedido mínimo de ${brl(coupon.minSubtotal)} para este cupom.`);
  const raw = coupon.type === "percent" ? (subtotalCents * coupon.value) / 100 : coupon.value * 100;
  return {
    coupon,
    discountCents: Math.max(0, Math.min(subtotalCents, Math.round(raw))),
    error: null,
  };
}

export function calculateOrderSummary({
  lines,
  couponCode,
  coupons,
  shippingCents,
  today,
}: {
  lines: { qty: number; unitCents: number }[];
  couponCode?: string | null;
  coupons: Coupon[];
  shippingCents: number;
  today?: Date;
}): OrderSummary {
  const subtotalCents = lines.reduce((sum, line) => sum + line.unitCents * line.qty, 0);
  const couponResult = evaluateCoupon(couponCode, subtotalCents, coupons, today);
  const shipping = subtotalCents === 0 ? 0 : shippingCents;
  return {
    subtotalCents,
    shippingCents: shipping,
    totalCents: Math.max(0, subtotalCents + shipping - couponResult.discountCents),
    ...couponResult,
  };
}
