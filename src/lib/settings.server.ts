import "@tanstack/react-start/server-only";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { siteSettings } from "@/db/schema";
import { getDatabase, hasDatabase, type Transaction } from "@/db/client.server";

export const logisticsSchema = z.object({
  deliveryEnabled: z.boolean(),
  pickupEnabled: z.boolean(),
  leadDays: z.number().int().min(0).max(30),
  scheduleDays: z.number().int().min(7).max(60),
  dailyOrders: z.number().int().min(1).max(10_000),
  closedWeekdays: z.array(z.number().int().min(0).max(6)).max(6),
  pickupAddress: z.string().trim().max(240),
  pickupInstructions: z.string().trim().max(500),
  windows: z
    .array(
      z.object({
        id: z.enum(["manha", "tarde", "noite"]),
        label: z.string().trim().min(2).max(40),
        hours: z.string().trim().max(40),
        active: z.boolean(),
      }),
    )
    .length(3),
});
export type LogisticsSettings = z.infer<typeof logisticsSchema>;

export const loyaltySchema = z.object({
  active: z.boolean(),
  pointsPerReal: z.number().min(0).max(100),
});
export type LoyaltySettings = z.infer<typeof loyaltySchema>;

const defaults = {
  logistics: {
    deliveryEnabled: true,
    pickupEnabled: true,
    leadDays: 1,
    scheduleDays: 45,
    dailyOrders: 80,
    closedWeekdays: [],
    pickupAddress: "",
    pickupInstructions: "",
    windows: [
      { id: "manha", label: "Manhã", hours: "", active: true },
      { id: "tarde", label: "Tarde", hours: "", active: true },
      { id: "noite", label: "Noite", hours: "", active: true },
    ],
  } satisfies LogisticsSettings,
  loyalty: { active: true, pointsPerReal: 1 } satisfies LoyaltySettings,
};

async function read(key: string) {
  if (!hasDatabase()) return undefined;
  const [row] = await getDatabase()
    .select({ data: siteSettings.data })
    .from(siteSettings)
    .where(eq(siteSettings.key, key));
  return row?.data;
}

export async function getLogistics(): Promise<LogisticsSettings> {
  const parsed = logisticsSchema.safeParse(await read("logistics"));
  return parsed.success ? parsed.data : defaults.logistics;
}

export async function getLoyalty(): Promise<LoyaltySettings> {
  const parsed = loyaltySchema.safeParse(await read("loyalty"));
  return parsed.success ? parsed.data : defaults.loyalty;
}

export async function readSettings(keys: string[]) {
  const rows = await getDatabase()
    .select({ key: siteSettings.key, data: siteSettings.data, updatedAt: siteSettings.updatedAt })
    .from(siteSettings)
    .where(inArray(siteSettings.key, keys));
  return new Map(rows.map((row) => [row.key, row]));
}

export async function saveSetting(
  tx: Transaction,
  key: string,
  data: unknown,
  actorId: string | null,
) {
  const values = { data, updatedBy: actorId, updatedAt: new Date() };
  await tx
    .insert(siteSettings)
    .values({ key, ...values })
    .onConflictDoUpdate({ target: siteSettings.key, set: values });
}
