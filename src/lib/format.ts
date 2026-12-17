export const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const money = (cents: number) => brl(cents / 100);
export const discountPercent = (listCents: number, priceCents: number) =>
  listCents > priceCents ? Math.round((1 - priceCents / listCents) * 100) : 0;
export const leadTimeLabel = (days: number) =>
  days === 0
    ? "no mesmo dia"
    : days === 1
      ? "a partir do dia seguinte"
      : `a partir de ${days} dias`;

const countLabel = (value: number, small: string, big: string) =>
  value >= 1000
    ? `${(value / 1000).toLocaleString("pt-BR")} ${big}`
    : `${value.toLocaleString("pt-BR")} ${small}`;
export const formatWeight = (grams: number) => countLabel(grams, "g", "kg");
export const formatVolume = (ml: number) => countLabel(ml, "ml", "L");

/** Link do WhatsApp. Aceita o número com ou sem o código do Brasil. */
export const whatsappUrl = (phone: string) => {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits.length > 11 ? digits : `55${digits}`}`;
};
