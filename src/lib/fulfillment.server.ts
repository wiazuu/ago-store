import "@tanstack/react-start/server-only";
import { and, eq, gte, inArray, lte, notInArray, or, sql } from "drizzle-orm";
import { deliveryCalendarDays, shopOrders } from "@/db/schema";
import { getDatabase, hasDatabase, type Transaction } from "@/db/client.server";
import { getLogistics } from "@/lib/settings.server";

export type FulfillmentDay = {
  day: string;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  capacity: number;
  reserved: number;
  available: number;
  cutoffAt: string | null;
  note: string | null;
  /** O que a equipe abriu ou fechou, mesmo quando o dia já lotou. */
  deliveryOpen: boolean;
  pickupOpen: boolean;
};

/** Data ou período que deixou de estar disponível. */
export class FulfillmentError extends Error {}

const TZ = "America/Manaus";
export const dayKey = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
const addDays = (date: Date, amount: number) => new Date(date.getTime() + amount * 86_400_000);
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

/** Agenda de entrega e retirada. O limite diário é contado em pedidos. */
export async function listFulfillmentDays(days?: number): Promise<FulfillmentDay[]> {
  const settings = await getLogistics();
  const length = days ?? settings.scheduleDays;
  const keys = Array.from({ length }, (_, index) =>
    dayKey(addDays(new Date(), index + settings.leadDays)),
  );
  const [start, end] = [keys[0], keys[keys.length - 1]];
  const [overrides, counts] = hasDatabase()
    ? await Promise.all([
        getDatabase()
          .select()
          .from(deliveryCalendarDays)
          .where(and(gte(deliveryCalendarDays.day, start), lte(deliveryCalendarDays.day, end))),
        getDatabase()
          .select({ day: shopOrders.deliveryDate, count: sql<number>`count(*)::int` })
          .from(shopOrders)
          .where(
            and(
              gte(shopOrders.deliveryDate, start),
              lte(shopOrders.deliveryDate, end),
              notInArray(shopOrders.status, ["cancelado", "reembolsado", "pagamento-falhou"]),
              or(
                inArray(shopOrders.paymentStatus, ["paid", "no_payment_required"]),
                eq(shopOrders.status, "aguardando-pagamento"),
              ),
            ),
          )
          .groupBy(shopOrders.deliveryDate),
      ])
    : [[], []];
  const overrideByDay = new Map(overrides.map((row) => [row.day, row]));
  const reserved = new Map(counts.map((row) => [row.day, row.count]));

  return keys.map((day) => {
    const override = overrideByDay.get(day);
    const open = !settings.closedWeekdays.includes(weekday(day));
    const capacity = override?.capacity ?? settings.dailyOrders;
    const cutoffAt = override?.cutoffAt?.toISOString() ?? null;
    const used = reserved.get(day) ?? 0;
    const deliveryOpen = override?.deliveryEnabled ?? open;
    const pickupOpen = override?.pickupEnabled ?? open;
    const bookable = used < capacity && (!cutoffAt || new Date(cutoffAt).getTime() > Date.now());
    return {
      day,
      capacity,
      cutoffAt,
      note: override?.note ?? null,
      deliveryEnabled: settings.deliveryEnabled && deliveryOpen && bookable,
      pickupEnabled: settings.pickupEnabled && pickupOpen && bookable,
      deliveryOpen,
      pickupOpen,
      reserved: used,
      available: Math.max(0, capacity - used),
    };
  });
}

export async function assertFulfillmentAvailable(input: {
  day: string;
  type: "delivery" | "pickup";
  window: string;
  extraDays: number;
}) {
  const settings = await getLogistics();
  if (!settings.windows.some((item) => item.id === input.window && item.active))
    throw new FulfillmentError("Escolha um período disponível.");
  const days = await listFulfillmentDays();
  const index = days.findIndex((item) => item.day === input.day);
  const selected = days[index];
  if (!selected) throw new FulfillmentError("Escolha uma data disponível na agenda.");
  if (input.type === "delivery" && (!selected.deliveryEnabled || index < input.extraDays))
    throw new FulfillmentError("A entrega não está disponível nessa data para o seu CEP.");
  if (input.type === "pickup" && !selected.pickupEnabled)
    throw new FulfillmentError("A retirada não está disponível nessa data.");
}

export async function upsertFulfillmentDay(
  tx: Transaction,
  input: {
    day: string;
    deliveryEnabled: boolean;
    pickupEnabled: boolean;
    capacity: number;
    cutoffAt?: string | null;
    note?: string | null;
  },
) {
  const values = {
    deliveryEnabled: input.deliveryEnabled,
    pickupEnabled: input.pickupEnabled,
    capacity: input.capacity,
    cutoffAt: input.cutoffAt ? new Date(input.cutoffAt) : null,
    note: input.note || null,
  };
  const [row] = await tx
    .insert(deliveryCalendarDays)
    .values({ day: input.day, ...values })
    .onConflictDoUpdate({
      target: deliveryCalendarDays.day,
      set: { ...values, updatedAt: new Date() },
    })
    .returning();
  return row;
}
