import "@tanstack/react-start/server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  inventoryLots,
  inventoryMovements,
  inventoryReservations,
  productBundleItems,
  productVariants,
  products,
} from "@/db/schema";
import type { Transaction } from "@/db/client.server";

export class StockError extends Error {
  constructor(
    message: string,
    readonly variantId?: string,
  ) {
    super(message);
  }
}

export type StockDemand = { variantId: string; quantity: number };
type Actor = { type: "admin" | "system"; id?: string | null };
const system: Actor = { type: "system" };

/** Soma a demanda por variação e troca cada combo pelos seus componentes. */
export async function expandDemand(
  tx: Transaction,
  lines: { productId: string; variantId: string; type: string; quantity: number }[],
): Promise<StockDemand[]> {
  const comboIds = lines.filter((line) => line.type === "combo").map((line) => line.productId);
  const components = comboIds.length
    ? await tx
        .select()
        .from(productBundleItems)
        .where(inArray(productBundleItems.bundleProductId, comboIds))
    : [];
  const demand = new Map<string, number>();
  const add = (variantId: string, quantity: number) =>
    demand.set(variantId, (demand.get(variantId) ?? 0) + quantity);
  for (const line of lines) {
    if (line.type !== "combo") {
      add(line.variantId, line.quantity);
      continue;
    }
    const items = components.filter((item) => item.bundleProductId === line.productId);
    if (!items.length) throw new StockError("Este combo está sem itens e não pode ser vendido.");
    for (const item of items) add(item.variantId, item.quantity * line.quantity);
  }
  return [...demand].map(([variantId, quantity]) => ({ variantId, quantity }));
}

/** Trava as variações sempre na mesma ordem, o que evita deadlock entre compras simultâneas. */
async function lockVariants(tx: Transaction, ids: string[]) {
  if (!ids.length) return new Map<string, typeof productVariants.$inferSelect>();
  const rows = await tx
    .select()
    .from(productVariants)
    .where(inArray(productVariants.id, ids))
    .orderBy(asc(productVariants.id))
    .for("update");
  return new Map(rows.map((row) => [row.id, row]));
}

async function productLabel(tx: Transaction, variantId: string) {
  const [row] = await tx
    .select({ product: products.name, variant: productVariants.name })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(productVariants.id, variantId));
  return row ? [row.product, row.variant].filter(Boolean).join(" · ") : "um dos itens";
}

/** Reserva o estoque do pedido. Chamar de novo para o mesmo pedido não reserva em dobro. */
export async function reserveStock(
  tx: Transaction,
  orderId: string,
  demand: StockDemand[],
  expiresAt: Date,
) {
  const variants = await lockVariants(
    tx,
    demand.map((item) => item.variantId),
  );
  for (const { variantId, quantity } of demand) {
    const [inserted] = await tx
      .insert(inventoryReservations)
      .values({ orderId, variantId, quantity, expiresAt })
      .onConflictDoNothing()
      .returning({ id: inventoryReservations.id });
    if (!inserted) continue;
    const variant = variants.get(variantId);
    const available = variant ? variant.stockOnHand - variant.stockReserved : 0;
    if (!variant || available < quantity)
      throw new StockError(
        available > 0
          ? `Restam ${available} unidades de ${await productLabel(tx, variantId)}.`
          : `${await productLabel(tx, variantId)} está esgotado.`,
        variantId,
      );
    await tx
      .update(productVariants)
      .set({ stockReserved: sql`${productVariants.stockReserved} + ${quantity}` })
      .where(eq(productVariants.id, variantId));
  }
}

async function reservationsOf(tx: Transaction, orderId: string, status: "active" | "confirmed") {
  return tx
    .select()
    .from(inventoryReservations)
    .where(
      and(eq(inventoryReservations.orderId, orderId), eq(inventoryReservations.status, status)),
    )
    .orderBy(asc(inventoryReservations.variantId))
    .for("update");
}

async function setReservationStatus(
  tx: Transaction,
  ids: string[],
  status: "confirmed" | "released" | "returned",
) {
  if (ids.length)
    await tx
      .update(inventoryReservations)
      .set({ status, updatedAt: new Date() })
      .where(inArray(inventoryReservations.id, ids));
}

/** Consome os lotes que vencem primeiro. Devolve quanto saiu de cada um (null = sem lote). */
async function consumeLots(tx: Transaction, variantId: string, quantity: number) {
  const lots = await tx
    .select()
    .from(inventoryLots)
    .where(and(eq(inventoryLots.variantId, variantId), sql`${inventoryLots.quantity} > 0`))
    .orderBy(sql`${inventoryLots.expiresAt} asc nulls last`, asc(inventoryLots.createdAt))
    .for("update");
  const parts: { lotId: string | null; quantity: number }[] = [];
  let remaining = quantity;
  for (const lot of lots) {
    if (!remaining) break;
    const taken = Math.min(lot.quantity, remaining);
    await changeLot(tx, lot.id, -taken);
    parts.push({ lotId: lot.id, quantity: taken });
    remaining -= taken;
  }
  if (remaining) parts.push({ lotId: null, quantity: remaining });
  return parts;
}

async function changeLot(tx: Transaction, lotId: string, delta: number) {
  await tx
    .update(inventoryLots)
    .set({ quantity: sql`${inventoryLots.quantity} + ${delta}`, updatedAt: new Date() })
    .where(eq(inventoryLots.id, lotId));
}

/** Pagamento confirmado: a reserva vira baixa definitiva. Seguro para eventos repetidos. */
export async function confirmReservations(tx: Transaction, orderId: string) {
  const reservations = await reservationsOf(tx, orderId, "active");
  const variants = await lockVariants(
    tx,
    reservations.map((item) => item.variantId),
  );
  for (const { variantId, quantity } of reservations) {
    let balance = variants.get(variantId)?.stockOnHand ?? 0;
    await tx
      .update(productVariants)
      .set({
        stockOnHand: sql`${productVariants.stockOnHand} - ${quantity}`,
        stockReserved: sql`${productVariants.stockReserved} - ${quantity}`,
        updatedAt: new Date(),
      })
      .where(eq(productVariants.id, variantId));
    for (const part of await consumeLots(tx, variantId, quantity)) {
      balance -= part.quantity;
      await tx.insert(inventoryMovements).values({
        variantId,
        lotId: part.lotId,
        type: "venda",
        quantity: -part.quantity,
        balanceAfter: balance,
        reason: "Pagamento confirmado",
        orderId,
        eventKey: `venda:${orderId}:${variantId}:${part.lotId ?? "-"}`,
      });
    }
  }
  await setReservationStatus(
    tx,
    reservations.map((item) => item.id),
    "confirmed",
  );
  return reservations.length;
}

/** Pedido não pago: devolve a quantidade reservada ao disponível. */
export async function releaseReservations(tx: Transaction, orderId: string) {
  const reservations = await reservationsOf(tx, orderId, "active");
  await lockVariants(
    tx,
    reservations.map((item) => item.variantId),
  );
  for (const { variantId, quantity } of reservations)
    await tx
      .update(productVariants)
      .set({ stockReserved: sql`${productVariants.stockReserved} - ${quantity}` })
      .where(eq(productVariants.id, variantId));
  await setReservationStatus(
    tx,
    reservations.map((item) => item.id),
    "released",
  );
}

/** Devolve ao estoque o que já havia sido baixado, para os mesmos lotes de origem. */
export async function returnReservations(
  tx: Transaction,
  orderId: string,
  reason: string,
  actor: Actor = system,
) {
  const reservations = await reservationsOf(tx, orderId, "confirmed");
  const variants = await lockVariants(
    tx,
    reservations.map((item) => item.variantId),
  );
  for (const { variantId, quantity } of reservations) {
    let balance = variants.get(variantId)?.stockOnHand ?? 0;
    const sales = await tx
      .select()
      .from(inventoryMovements)
      .where(
        and(
          eq(inventoryMovements.orderId, orderId),
          eq(inventoryMovements.variantId, variantId),
          eq(inventoryMovements.type, "venda"),
        ),
      );
    await tx
      .update(productVariants)
      .set({
        stockOnHand: sql`${productVariants.stockOnHand} + ${quantity}`,
        updatedAt: new Date(),
      })
      .where(eq(productVariants.id, variantId));
    for (const sale of sales) {
      balance -= sale.quantity;
      if (sale.lotId) await changeLot(tx, sale.lotId, -sale.quantity);
      await tx.insert(inventoryMovements).values({
        variantId,
        lotId: sale.lotId,
        type: "devolucao",
        quantity: -sale.quantity,
        balanceAfter: balance,
        reason,
        orderId,
        actorType: actor.type,
        actorId: actor.id ?? null,
        eventKey: `devolucao:${orderId}:${variantId}:${sale.lotId ?? "-"}`,
      });
    }
  }
  await setReservationStatus(
    tx,
    reservations.map((item) => item.id),
    "returned",
  );
  return reservations.length;
}

/** Entrada, saída ou contagem feita pela equipe. Em "ajuste", quantity é o saldo contado. */
export async function moveStock(
  tx: Transaction,
  input: {
    variantId: string;
    type: "entrada" | "saida" | "ajuste";
    quantity: number;
    reason: string;
    lotId?: string | null;
    lot?: { code: string; expiresAt: string | null } | null;
    actorId: string | null;
  },
) {
  const variant = (await lockVariants(tx, [input.variantId])).get(input.variantId);
  if (!variant) throw new StockError("Variação não encontrada.");
  const delta =
    input.type === "entrada"
      ? input.quantity
      : input.type === "saida"
        ? -input.quantity
        : input.quantity - variant.stockOnHand;
  if (!delta) return variant;
  let balance = variant.stockOnHand;
  const target = balance + delta;
  if (target < variant.stockReserved)
    throw new StockError(
      variant.stockReserved
        ? `O saldo não pode ficar abaixo de ${variant.stockReserved}, que já estão reservadas em pedidos.`
        : "A quantidade é maior que o saldo em estoque.",
      variant.id,
    );

  let parts: { lotId: string | null; quantity: number }[];
  if (delta > 0) {
    let lotId = input.lotId ?? null;
    if (input.lot) {
      const [lot] = await tx
        .insert(inventoryLots)
        .values({ variantId: variant.id, ...input.lot })
        .onConflictDoUpdate({
          target: [inventoryLots.variantId, inventoryLots.code],
          set: {
            expiresAt: sql`coalesce(excluded.expires_at, ${inventoryLots.expiresAt})`,
            updatedAt: new Date(),
          },
        })
        .returning({ id: inventoryLots.id });
      lotId = lot.id;
    } else if (lotId) {
      const [lot] = await tx
        .select({ id: inventoryLots.id })
        .from(inventoryLots)
        .where(and(eq(inventoryLots.id, lotId), eq(inventoryLots.variantId, variant.id)));
      if (!lot) throw new StockError("Este lote não pertence ao produto.", variant.id);
    }
    if (lotId) await changeLot(tx, lotId, delta);
    parts = [{ lotId, quantity: delta }];
  } else if (input.lotId) {
    const [lot] = await tx
      .select()
      .from(inventoryLots)
      .where(and(eq(inventoryLots.id, input.lotId), eq(inventoryLots.variantId, variant.id)))
      .for("update");
    if (!lot || lot.quantity < -delta)
      throw new StockError("O lote escolhido não tem essa quantidade.", variant.id);
    await changeLot(tx, lot.id, delta);
    parts = [{ lotId: lot.id, quantity: delta }];
  } else {
    parts = (await consumeLots(tx, variant.id, -delta)).map((part) => ({
      lotId: part.lotId,
      quantity: -part.quantity,
    }));
  }

  const [updated] = await tx
    .update(productVariants)
    .set({ stockOnHand: target, updatedAt: new Date() })
    .where(eq(productVariants.id, variant.id))
    .returning();
  for (const part of parts) {
    balance += part.quantity;
    await tx.insert(inventoryMovements).values({
      variantId: variant.id,
      lotId: part.lotId,
      type: input.type,
      quantity: part.quantity,
      balanceAfter: balance,
      reason: input.reason,
      actorType: input.actorId ? "admin" : "system",
      actorId: input.actorId,
    });
  }
  return updated;
}
