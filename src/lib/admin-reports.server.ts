import "@tanstack/react-start/server-only";
import { desc, eq, sql } from "drizzle-orm";
import {
  adminUsers,
  auditLogs,
  customerSubscriptions,
  customerUsers,
  emailDeliveries,
} from "@/db/schema";
import { getDatabase } from "@/db/client.server";
import { findOutdatedContent } from "@/lib/admin-content.server";
import { normalizeText } from "@/lib/text";

const MANAUS = sql`'America/Manaus'`;
const paidOrder = sql`o.payment_status in ('paid', 'no_payment_required')
  and o.status not in ('cancelado', 'pagamento-falhou', 'reembolsado', 'devolvido')`;
const lineItems = sql`jsonb_array_elements(case when jsonb_typeof(o.items) = 'array' then o.items else '[]'::jsonb end)`;
const period = (from: string, to: string) =>
  sql`coalesce(o.paid_at, o.created_at) >= (${from}::date::timestamp at time zone ${MANAUS})
    and coalesce(o.paid_at, o.created_at) < ((${to}::date + 1)::timestamp at time zone ${MANAUS})`;

export async function getSalesReport(from: string, to: string) {
  const db = getDatabase();
  const [totals, series, products, categories] = await Promise.all([
    db.execute<{
      revenueCents: number;
      orders: number;
      discountCents: number;
      shippingCents: number;
    }>(sql`
      select coalesce(sum(o.total_cents), 0)::bigint::float8 as "revenueCents", count(*)::int as orders,
        coalesce(sum(o.discount_cents), 0)::bigint::float8 as "discountCents",
        coalesce(sum(o.shipping_cents), 0)::bigint::float8 as "shippingCents"
      from shop_orders o where ${paidOrder} and ${period(from, to)}`),
    db.execute<{ day: string; revenueCents: number; orders: number }>(sql`
      select d::date::text as day, coalesce(sum(o.total_cents), 0)::float8 as "revenueCents", count(o.id)::int as orders
      from generate_series(${from}::date, ${to}::date, interval '1 day') d
      left join shop_orders o on ${paidOrder}
        and (coalesce(o.paid_at, o.created_at) at time zone ${MANAUS})::date = d::date
      group by d order by d`),
    db.execute<{ name: string; sku: string | null; qty: number; revenueCents: number }>(sql`
      select concat_ws(' · ', line->>'name', nullif(line->>'variantName', '')) as name, line->>'sku' as sku,
        sum((line->>'qty')::int)::int as qty,
        sum((line->>'qty')::int * (line->>'unitPrice')::numeric * 100)::float8 as "revenueCents"
      from shop_orders o, ${lineItems} line where ${paidOrder} and ${period(from, to)}
      group by 1, 2 order by qty desc, name limit 50`),
    db.execute<{ name: string; qty: number; revenueCents: number }>(sql`
      select coalesce(nullif(line->>'categoryName', ''), c.name,
          case when line ? 'variantId' or p.id is not null then 'Sem categoria' else 'Antes do empório' end) as name,
        sum((line->>'qty')::int)::int as qty,
        sum((line->>'qty')::int * (line->>'unitPrice')::numeric * 100)::float8 as "revenueCents"
      from shop_orders o cross join ${lineItems} line
      -- Pedidos anteriores à migração não guardavam a categoria, só o código do produto.
      left join emporium_products p on 'emporium:' || p.id = line->>'productId'
      left join catalog_categories c on c.id = p.category_id
      where ${paidOrder} and ${period(from, to)}
      group by 1 order by 3 desc limit 30`),
  ]);
  const total = totals.rows[0];
  return {
    ...total,
    averageTicketCents: total.orders ? Math.round(total.revenueCents / total.orders) : 0,
    series: series.rows,
    products: products.rows,
    categories: categories.rows,
  };
}

export async function getDashboard(from: string, to: string) {
  const db = getDatabase();
  const [sales, counts, stock, attention, outdated] = await Promise.all([
    getSalesReport(from, to),
    db.execute<{ customers: number; newCustomers: number }>(sql`
      select count(*)::int as customers,
        count(*) filter (where (created_at at time zone ${MANAUS})::date between ${from}::date and ${to}::date)::int as "newCustomers"
      from customer_users where active`),
    db.execute<{ activeProducts: number; soldOut: number; low: number }>(sql`
      select count(distinct p.id)::int as "activeProducts",
        count(*) filter (where p.type = 'simple' and v.stock_on_hand - v.stock_reserved <= 0)::int as "soldOut",
        count(*) filter (where p.type = 'simple' and v.stock_on_hand - v.stock_reserved > 0
          and v.stock_on_hand - v.stock_reserved <= v.min_stock)::int as low
      from emporium_products p join product_variants v on v.product_id = p.id and v.active and v.archived_at is null
      where p.active and p.archived_at is null`),
    db.execute<{
      toPick: number;
      toShip: number;
      toRefund: number;
      failedEmails: number;
      subscriptions: number;
    }>(sql`
      select
        (select count(*)::int from shop_orders where status in ('recebido', 'em-separacao', 'em-preparacao')) as "toPick",
        (select count(*)::int from shop_orders where status in ('embalado', 'pronto')) as "toShip",
        (select count(*)::int from shop_orders where payment_status = 'paid'
          and status in ('cancelado', 'pagamento-falhou', 'devolvido')) as "toRefund",
        (select count(*)::int from email_deliveries where status = 'failed') as "failedEmails",
        (select count(*)::int from customer_subscriptions where status not in ('cancelled', 'canceled')) as subscriptions`),
    findOutdatedContent(),
  ]);
  return { sales, ...counts.rows[0], ...stock.rows[0], attention: attention.rows[0], outdated };
}

export async function listCustomers(filter: { busca: string; pagina: number }) {
  const pageSize = 25;
  const term = `%${normalizeText(filter.busca).replace(/[\\%_]/g, "\\$&")}%`;
  const { rows } = await getDatabase().execute<{
    id: string;
    name: string;
    email: string;
    phone: string | null;
    active: boolean;
    loyaltyPoints: number;
    createdAt: string;
    orders: number;
    spentCents: number;
    lastOrderAt: string | null;
    total: number;
  }>(sql`
    select c.id, c.name, c.email, c.phone, c.active, c.loyalty_points as "loyaltyPoints", c.created_at as "createdAt",
      s.orders, s.spent as "spentCents", s.last_order as "lastOrderAt", count(*) over ()::int as total
    from customer_users c left join lateral (
      select count(*)::int as orders, coalesce(sum(o.total_cents), 0)::float8 as spent, max(o.created_at) as last_order
      from shop_orders o where o.customer_user_id = c.id and ${paidOrder}) s on true
    where lower(c.name) like ${term} or c.email like ${term} or c.phone like ${term}
    order by c.created_at desc, c.id limit ${pageSize} offset ${(filter.pagina - 1) * pageSize}`);
  const total = rows[0]?.total ?? 0;
  return {
    customers: rows,
    total,
    page: filter.pagina,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function listInventory(filter: {
  busca: string;
  situacao: "todos" | "baixo" | "esgotados";
  pagina: number;
}) {
  const pageSize = 30;
  const words = normalizeText(filter.busca).split(" ").filter(Boolean);
  const { rows } = await getDatabase().execute<{
    variantId: string;
    productId: string;
    product: string;
    variant: string;
    sku: string | null;
    barcode: string | null;
    onHand: number;
    reserved: number;
    available: number;
    minStock: number;
    costCents: number | null;
    active: boolean;
    total: number;
  }>(sql`
    select v.id as "variantId", p.id as "productId", p.name as product, v.name as variant, v.sku, v.barcode,
      v.stock_on_hand as "onHand", v.stock_reserved as reserved, v.stock_on_hand - v.stock_reserved as available,
      v.min_stock as "minStock", v.cost_cents as "costCents", p.active and v.active as active, count(*) over ()::int as total
    from product_variants v join emporium_products p on p.id = v.product_id
    where p.type = 'simple' and p.archived_at is null and v.archived_at is null
      ${filter.situacao === "baixo" ? sql`and v.stock_on_hand - v.stock_reserved <= v.min_stock` : sql``}
      ${filter.situacao === "esgotados" ? sql`and v.stock_on_hand - v.stock_reserved <= 0` : sql``}
      ${words.map((word) => sql` and p.search_text like ${`%${word.replace(/[\\%_]/g, "\\$&")}%`}`).reduce((all, item) => sql`${all}${item}`, sql``)}
    order by ${filter.situacao === "todos" ? sql`p.name` : sql`v.stock_on_hand - v.stock_reserved`}, p.name, v.sort_order
    limit ${pageSize} offset ${(filter.pagina - 1) * pageSize}`);
  const [summary] = (
    await getDatabase().execute<{
      units: number;
      reserved: number;
      costCents: number;
      low: number;
      soldOut: number;
    }>(sql`
      select coalesce(sum(v.stock_on_hand), 0)::int as units, coalesce(sum(v.stock_reserved), 0)::int as reserved,
        coalesce(sum(v.stock_on_hand::bigint * coalesce(v.cost_cents, 0)), 0)::float8 as "costCents",
        count(*) filter (where v.stock_on_hand - v.stock_reserved between 1 and v.min_stock)::int as low,
        count(*) filter (where v.stock_on_hand - v.stock_reserved <= 0)::int as "soldOut"
      from product_variants v join emporium_products p on p.id = v.product_id
      where p.type = 'simple' and p.archived_at is null and v.archived_at is null`)
  ).rows;
  const total = rows[0]?.total ?? 0;
  return {
    items: rows,
    summary,
    total,
    page: filter.pagina,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function listMovements(filter: { tipo: string; variantId: string; pagina: number }) {
  const pageSize = 40;
  const { rows } = await getDatabase().execute<{
    id: string;
    createdAt: string;
    type: string;
    quantity: number;
    balanceAfter: number;
    reason: string;
    orderId: string | null;
    product: string;
    variant: string;
    sku: string | null;
    lot: string | null;
    actor: string | null;
    total: number;
  }>(sql`
    select m.id, m.created_at as "createdAt", m.type, m.quantity, m.balance_after as "balanceAfter", m.reason,
      m.order_id as "orderId", p.name as product, v.name as variant, v.sku, l.code as lot, a.username as actor,
      count(*) over ()::int as total
    from inventory_movements m join product_variants v on v.id = m.variant_id
    join emporium_products p on p.id = v.product_id
    left join inventory_lots l on l.id = m.lot_id left join admin_users a on a.id = m.actor_id
    where true ${filter.tipo ? sql`and m.type = ${filter.tipo}` : sql``}
      ${filter.variantId ? sql`and m.variant_id = ${filter.variantId}` : sql``}
    order by m.created_at desc, m.id limit ${pageSize} offset ${(filter.pagina - 1) * pageSize}`);
  const total = rows[0]?.total ?? 0;
  return {
    movements: rows,
    total,
    page: filter.pagina,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function listLots(variantId: string) {
  const { rows } = await getDatabase().execute<{
    id: string;
    code: string;
    expiresAt: string | null;
    quantity: number;
    variantId: string;
    product: string;
    variant: string;
    daysLeft: number | null;
  }>(sql`
    select l.id, l.code, l.expires_at::text as "expiresAt", l.quantity, l.variant_id as "variantId",
      p.name as product, v.name as variant, (l.expires_at - (now() at time zone ${MANAUS})::date)::int as "daysLeft"
    from inventory_lots l join product_variants v on v.id = l.variant_id
    join emporium_products p on p.id = v.product_id
    where l.quantity > 0 ${variantId ? sql`and l.variant_id = ${variantId}` : sql``}
    order by l.expires_at asc nulls last, p.name limit 300`);
  return rows;
}

export async function listAudit(pagina: number) {
  const pageSize = 50;
  const db = getDatabase();
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entity: auditLogs.entity,
        entityId: auditLogs.entityId,
        details: auditLogs.details,
        createdAt: auditLogs.createdAt,
        actor: adminUsers.username,
      })
      .from(auditLogs)
      .leftJoin(adminUsers, eq(adminUsers.id, auditLogs.actorId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(pageSize)
      .offset((pagina - 1) * pageSize),
    db.select({ total: sql<number>`count(*)::int` }).from(auditLogs),
  ]);
  return { entries: rows, total, page: pagina, pages: Math.max(1, Math.ceil(total / pageSize)) };
}

export const listEmails = () =>
  getDatabase().select().from(emailDeliveries).orderBy(desc(emailDeliveries.createdAt)).limit(200);

export const listLegacySubscriptions = () =>
  getDatabase()
    .select({
      id: customerSubscriptions.id,
      customer: customerUsers.name,
      email: customerUsers.email,
      kitId: customerSubscriptions.kitId,
      interval: customerSubscriptions.interval,
      status: customerSubscriptions.status,
      stripeSubscriptionId: customerSubscriptions.stripeSubscriptionId,
      createdAt: customerSubscriptions.createdAt,
    })
    .from(customerSubscriptions)
    .innerJoin(customerUsers, eq(customerUsers.id, customerSubscriptions.userId))
    .orderBy(desc(customerSubscriptions.createdAt))
    .limit(500);
