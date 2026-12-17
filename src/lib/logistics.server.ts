import "@tanstack/react-start/server-only";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { deliveryRegions } from "@/db/schema";
import { getDatabase, hasDatabase } from "@/db/client.server";
import { digitsOnly } from "@/lib/text";

export async function listDeliveryRegions(onlyActive = true) {
  if (!hasDatabase()) return [];
  return getDatabase()
    .select()
    .from(deliveryRegions)
    .where(onlyActive ? eq(deliveryRegions.active, true) : undefined)
    .orderBy(asc(deliveryRegions.sortOrder), asc(deliveryRegions.name));
}

/** Quando duas faixas contêm o mesmo CEP, vale a primeira na ordem definida no painel. */
export async function findDeliveryRegion(cep: string) {
  const digits = digitsOnly(cep);
  if (digits.length !== 8 || !hasDatabase()) return null;
  const [region] = await getDatabase()
    .select()
    .from(deliveryRegions)
    .where(
      and(
        eq(deliveryRegions.active, true),
        lte(deliveryRegions.cepStart, digits),
        gte(deliveryRegions.cepEnd, digits),
      ),
    )
    .orderBy(asc(deliveryRegions.sortOrder), asc(deliveryRegions.name))
    .limit(1);
  return region ?? null;
}

export const regionFee = (
  region: { feeCents: number; freeAboveCents: number | null },
  subtotalCents: number,
) =>
  region.freeAboveCents !== null && subtotalCents >= region.freeAboveCents ? 0 : region.feeCents;
