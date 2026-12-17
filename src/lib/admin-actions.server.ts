import "@tanstack/react-start/server-only";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import {
  adminSessions,
  adminUsers,
  auditLogs,
  customerSubscriptions,
  customerUsers,
  deliveryRegions,
  homeSections,
  loyaltyTransactions,
  productVariants,
  products,
  siteBanners,
  siteCoupons,
} from "@/db/schema";
import { getDatabase, type Transaction } from "@/db/client.server";
import { hashAdminPassword, type AdminSession } from "@/lib/admin-auth.server";
import * as catalog from "@/lib/admin-catalog.server";
import * as content from "@/lib/admin-content.server";
import * as reports from "@/lib/admin-reports.server";
import { clearCatalogCache } from "@/lib/catalog.server";
import { retryFailedTransactionalEmails } from "@/lib/email.server";
import { listFulfillmentDays, upsertFulfillmentDay } from "@/lib/fulfillment.server";
import { moveStock, StockError } from "@/lib/inventory.server";
import { listDeliveryRegions } from "@/lib/logistics.server";
import { getOrderDetail, listOrders, savePicking, updateOrderStatus } from "@/lib/orders.server";
import { adminAreaKeys, canAccess, type AdminArea } from "@/lib/permissions";
import {
  getLogistics,
  getLoyalty,
  logisticsSchema,
  loyaltySchema,
  saveSetting,
} from "@/lib/settings.server";
import { getStripe } from "@/lib/stripe.server";

const { AdminError } = catalog;
type Context = { admin: AdminSession; ipHash: string };

/** "owner" restringe a entrada ao proprietário, porque ela poderia ampliar o próprio acesso. */
type Guard = AdminArea | AdminArea[] | "owner";
type Entry<S extends z.ZodTypeAny, R> = {
  area: Guard;
  schema: S;
  run: (input: z.output<S>, context: Context) => Promise<R>;
};
const entry = <S extends z.ZodTypeAny, R>(
  area: Guard,
  schema: S,
  run: Entry<S, R>["run"],
): Entry<S, R> => ({ area, schema, run });

/** Gravação em transação, com auditoria na mesma transação e loja atualizada em seguida. */
const write = <S extends z.ZodTypeAny, R>(
  area: Guard,
  action: string,
  schema: S,
  run: (tx: Transaction, input: z.output<S>, context: Context) => Promise<R>,
  describe?: (input: z.output<S>, result: R) => { id?: string | null; details?: unknown },
) =>
  entry(area, schema, async (input: z.output<S>, context) => {
    const result = await getDatabase().transaction(async (tx) => {
      const value = await run(tx, input, context);
      const info = describe?.(input, value) ?? {
        id: (value as { id?: string } | undefined)?.id ?? (input as { id?: string })?.id,
      };
      await tx.insert(auditLogs).values({
        actorId: context.admin.userId,
        action,
        entity: action.split(".")[0],
        entityId: info.id ?? null,
        details: info.details ?? null,
        ipHash: context.ipHash,
      });
      return value;
    });
    clearCatalogCache();
    return result;
  });

const none = z.object({}).passthrough();
const uuid = z.string().uuid();
const page = z.number().int().min(1).default(1);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const range = z
  .object({ de: day, ate: day })
  .refine((value) => value.de <= value.ate, "O período é inválido.")
  .refine(
    (value) => Date.parse(value.ate) - Date.parse(value.de) <= 400 * 86_400_000,
    "Escolha um período de até 400 dias.",
  );

/* --------------------------------- consultas ------------------------------- */

export const adminQueries = {
  dashboard: entry("dashboard", range, ({ de, ate }) => reports.getDashboard(de, ate)),
  sales: entry("dashboard", range, ({ de, ate }) => reports.getSalesReport(de, ate)),
  categories: entry(["catalogo", "estoque", "comercial", "marketing"], none, () =>
    catalog.listAdminCategories(),
  ),
  brands: entry(["catalogo", "comercial", "marketing"], none, () => catalog.listAdminBrands()),
  collections: entry(["catalogo", "comercial", "marketing"], none, () =>
    catalog.listAdminCollections(),
  ),
  attributes: entry("catalogo", none, () => catalog.listAdminAttributes()),
  products: entry(["catalogo", "comercial", "marketing"], catalog.productListSchema, (input) =>
    catalog.listAdminProducts(input),
  ),
  product: entry("catalogo", z.object({ id: uuid }), ({ id }) => catalog.getAdminProduct(id)),
  variants: entry(
    ["catalogo", "estoque", "marketing", "comercial"],
    z.object({ busca: z.string().max(100).default(""), simples: z.boolean().default(false) }),
    ({ busca, simples }) => catalog.searchVariants(busca, simples),
  ),
  inventory: entry(
    ["estoque", "catalogo"],
    z.object({
      busca: z.string().max(100).default(""),
      situacao: z.enum(["todos", "baixo", "esgotados"]).default("todos"),
      pagina: page,
    }),
    (input) => reports.listInventory(input),
  ),
  movements: entry(
    "estoque",
    z.object({
      tipo: z.enum(["", "entrada", "saida", "ajuste", "venda", "devolucao"]).default(""),
      variantId: z.union([uuid, z.literal("")]).default(""),
      pagina: page,
    }),
    (input) => reports.listMovements(input),
  ),
  lots: entry(
    "estoque",
    z.object({ variantId: z.union([uuid, z.literal("")]).default("") }),
    ({ variantId }) => reports.listLots(variantId),
  ),
  orders: entry(
    "pedidos",
    z.object({
      status: z.string().max(40).optional(),
      busca: z.string().trim().max(100).optional(),
      de: day.optional(),
      ate: day.optional(),
      pagina: page,
      porPagina: z.number().int().min(1).max(200).optional(),
    }),
    (input) => listOrders(input),
  ),
  order: entry("pedidos", z.object({ id: z.string().max(100) }), ({ id }) => getOrderDetail(id)),
  customers: entry(
    "clientes",
    z.object({ busca: z.string().max(100).default(""), pagina: page }),
    (input) => reports.listCustomers(input),
  ),
  loyalty: entry("clientes", none, () => getLoyalty()),
  subscriptions: entry("clientes", none, () => reports.listLegacySubscriptions()),
  coupons: entry("comercial", none, async () =>
    (await getDatabase().select().from(siteCoupons).orderBy(asc(siteCoupons.code))).map(
      (row) => row.data,
    ),
  ),
  logistics: entry("logistica", none, async () => ({
    settings: await getLogistics(),
    regions: await listDeliveryRegions(false),
  })),
  calendar: entry("logistica", none, () => listFulfillmentDays()),
  content: entry(["marketing", "configuracoes"], none, () => content.readSiteContent()),
  homeSections: entry("marketing", none, () =>
    getDatabase().select().from(homeSections).orderBy(asc(homeSections.sortOrder)),
  ),
  // Nomes dos produtos já escolhidos à mão em uma seção.
  sectionProducts: entry(
    "marketing",
    z.object({ ids: z.array(z.string().max(80)).max(60).default([]) }),
    async ({ ids }) => {
      const valid = ids.filter((id) => uuid.safeParse(id).success);
      if (!valid.length) return [];
      return getDatabase()
        .select({ id: products.id, name: products.name })
        .from(products)
        .where(inArray(products.id, valid));
    },
  ),
  emails: entry("marketing", none, () => reports.listEmails()),
  users: entry("owner", none, () =>
    getDatabase()
      .select({
        id: adminUsers.id,
        username: adminUsers.username,
        email: adminUsers.email,
        active: adminUsers.active,
        role: adminUsers.role,
        permissions: adminUsers.permissions,
        createdAt: adminUsers.createdAt,
      })
      .from(adminUsers)
      .orderBy(asc(adminUsers.username)),
  ),
  audit: entry("configuracoes", z.object({ pagina: page }), ({ pagina }) =>
    reports.listAudit(pagina),
  ),
};

/* ----------------------------------- ações --------------------------------- */

const userSchema = z.object({
  id: uuid.optional(),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,40}$/, "Use de 3 a 40 letras minúsculas, números, ponto ou hífen."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(160)
    .refine((value) => !value || z.string().email().safeParse(value).success, "E-mail inválido.")
    .transform((value) => value || null),
  role: z.enum(["owner", "staff"]),
  permissions: z.array(z.enum(adminAreaKeys as [AdminArea, ...AdminArea[]])).default([]),
  active: z.boolean(),
  password: z
    .string()
    .max(200)
    .optional()
    .refine(
      (value) => !value || (value.length >= 12 && /[a-z]/.test(value) && /\d/.test(value)),
      "A senha precisa de 12 caracteres, com letras e números.",
    ),
});

const contentAction = <S extends z.ZodTypeAny>(
  area: Guard,
  key: "home" | "institutional" | "appearance",
  schema: S,
) =>
  write(
    area,
    `content.${key}`,
    schema,
    (tx, input, { admin }) => content.saveContent(tx, key, input, admin.userId),
    () => ({ id: key }),
  );

export const adminActions = {
  /* catálogo */
  "category.save": write(
    "catalogo",
    "category.save",
    catalog.categorySchema,
    (tx, input, { admin }) => catalog.saveCategory(tx, input, admin.userId),
  ),
  "category.reorder": write(
    "catalogo",
    "category.reorder",
    catalog.categoryOrderSchema,
    (tx, { ids }) => catalog.reorderCategories(tx, ids),
  ),
  "category.archive": write(
    "catalogo",
    "category.archive",
    catalog.categoryArchiveSchema,
    (tx, input) => catalog.archiveCategory(tx, input),
    (input) => ({ id: input.id, details: { moveProductsTo: input.moveProductsTo } }),
  ),
  "category.restore": write(
    "catalogo",
    "category.restore",
    z.object({ id: z.string().max(80) }),
    (tx, { id }) => catalog.restoreCategory(tx, id),
  ),
  "brand.save": write("catalogo", "brand.save", catalog.brandSchema, catalog.saveBrand),
  "attribute.save": write(
    "catalogo",
    "attribute.save",
    catalog.attributeSchema,
    catalog.saveAttribute,
  ),
  "collection.save": write(
    ["catalogo", "marketing"],
    "collection.save",
    catalog.collectionSchema,
    catalog.saveCollection,
  ),
  "catalog.archive": write(
    "catalogo",
    "catalog.archive",
    catalog.archiveSchema,
    catalog.setArchived,
    ({ id, ...details }) => ({ id, details }),
  ),
  "product.save": write(
    "catalogo",
    "product.save",
    catalog.productSchema,
    (tx, input, { admin }) => catalog.saveProduct(tx, input, admin.userId),
    (input, row) => ({
      id: row.id,
      details: {
        name: input.name,
        active: input.active,
        prices: input.variants.map((item) => [item.sku, item.priceCents, item.promoPriceCents]),
      },
    }),
  ),
  "product.flag": write(
    ["catalogo", "marketing"],
    "product.flag",
    catalog.productFlagSchema,
    async (tx, { id, field, value }) => {
      await tx
        .update(products)
        .set({ [field]: value, updatedAt: new Date() })
        .where(eq(products.id, id));
    },
    ({ id, ...details }) => ({ id, details }),
  ),

  /* estoque */
  "stock.move": write(
    "estoque",
    "stock.move",
    z.object({
      variantId: uuid,
      type: z.enum(["entrada", "saida", "ajuste"]),
      quantity: z.number().int().min(0).max(1_000_000),
      reason: z.string().trim().min(3, "Explique o motivo.").max(240),
      lotId: uuid.nullable().default(null),
      lot: z
        .object({ code: z.string().trim().min(1).max(60), expiresAt: day.nullable().default(null) })
        .nullable()
        .default(null),
    }),
    async (tx, input, { admin }) => {
      if (input.type !== "ajuste" && !input.quantity)
        throw new AdminError("Informe uma quantidade maior que zero.");
      const variant = await moveStock(tx, { ...input, actorId: admin.userId });
      return { id: variant.id, onHand: variant.stockOnHand };
    },
    ({ variantId, ...details }, result) => ({
      id: variantId,
      details: { ...details, onHand: result.onHand },
    }),
  ),
  "stock.minimum": write(
    "estoque",
    "stock.minimum",
    z.object({ variantId: uuid, minStock: z.number().int().min(0).max(1_000_000) }),
    async (tx, { variantId, minStock }) => {
      await tx.update(productVariants).set({ minStock }).where(eq(productVariants.id, variantId));
    },
    ({ variantId, minStock }) => ({ id: variantId, details: { minStock } }),
  ),

  /* pedidos: a própria função grava a auditoria, porque também fala com a Stripe */
  "order.status": entry(
    "pedidos",
    z.object({
      id: z.string().min(5).max(100),
      status: z.string().max(40),
      note: z.string().trim().max(240).optional(),
    }),
    async ({ id, status, note }, { admin, ipHash }) => {
      const order = await updateOrderStatus(id, status, admin.userId, ipHash, note);
      if (!order) throw new AdminError("Pedido não encontrado.");
      clearCatalogCache();
      return { id: order.id, status: order.status };
    },
  ),
  "order.picking": entry(
    "pedidos",
    z.object({
      id: z.string().min(5).max(100),
      picking: z.record(z.string().max(120), z.number().int().min(0).max(9999)),
    }),
    async ({ id, picking }) => {
      if (!(await savePicking(id, picking)))
        throw new AdminError("A conferência só muda enquanto o pedido está em separação.");
      return { saved: true };
    },
  ),

  /* clientes */
  "customer.active": write(
    "clientes",
    "customer.active",
    z.object({ id: uuid, active: z.boolean() }),
    async (tx, { id, active }) => {
      await tx.update(customerUsers).set({ active }).where(eq(customerUsers.id, id));
    },
    ({ id, active }) => ({ id, details: { active } }),
  ),
  "loyalty.settings": write(
    "clientes",
    "loyalty.settings",
    loyaltySchema,
    (tx, input, { admin }) => saveSetting(tx, "loyalty", input, admin.userId),
    (input) => ({ details: input }),
  ),
  "loyalty.adjust": write(
    "clientes",
    "loyalty.adjust",
    z.object({
      id: uuid,
      points: z
        .number()
        .int()
        .min(-100_000)
        .max(100_000)
        .refine((value) => value !== 0, "Informe os pontos."),
      reason: z.string().trim().min(3, "Explique o motivo.").max(160),
    }),
    async (tx, { id, points, reason }) => {
      const [row] = await tx
        .update(customerUsers)
        .set({ loyaltyPoints: sql`${customerUsers.loyaltyPoints} + ${points}::int` })
        .where(
          and(eq(customerUsers.id, id), sql`${customerUsers.loyaltyPoints} + ${points}::int >= 0`),
        )
        .returning({ id: customerUsers.id });
      if (!row) throw new AdminError("O saldo de pontos não pode ficar negativo.");
      await tx
        .insert(loyaltyTransactions)
        .values({ userId: id, type: "adjustment", points, description: reason });
    },
    ({ id, ...details }) => ({ id, details }),
  ),
  // Interrompe a renovação de UMA assinatura antiga, por decisão da equipe. Nada é automático.
  "subscription.endRenewal": write(
    "clientes",
    "subscription.endRenewal",
    z.object({ id: uuid }),
    async (tx, { id }) => {
      const [row] = await tx
        .select()
        .from(customerSubscriptions)
        .where(eq(customerSubscriptions.id, id))
        .for("update");
      if (!row) throw new AdminError("Assinatura não encontrada.");
      if (!row.stripeSubscriptionId)
        throw new AdminError("Esta assinatura não tem cobrança na Stripe.");
      await getStripe().subscriptions.update(row.stripeSubscriptionId, {
        cancel_at_period_end: true,
      });
      await tx
        .update(customerSubscriptions)
        .set({ status: "ending", updatedAt: new Date() })
        .where(eq(customerSubscriptions.id, id));
    },
  ),

  /* comercial */
  "coupon.save": write("comercial", "coupon.save", content.couponSchema, (tx, input, { admin }) =>
    content.saveCoupon(tx, input, admin.userId),
  ),
  "coupon.delete": write(
    "comercial",
    "coupon.delete",
    z.object({ id: z.string().max(80) }),
    async (tx, { id }) => {
      const [row] = await tx.delete(siteCoupons).where(eq(siteCoupons.id, id)).returning();
      return row?.data;
    },
    ({ id }, coupon) => ({ id, details: coupon }),
  ),
  "promotion.apply": write(
    "comercial",
    "promotion.apply",
    catalog.promotionSchema,
    catalog.applyPromotion,
    (input, result) => ({ details: { ...input, ...result } }),
  ),
  "promotion.clear": write(
    "comercial",
    "promotion.clear",
    z.object({ productIds: z.array(uuid).min(1).max(500) }),
    (tx, { productIds }) => catalog.clearPromotion(tx, productIds),
    (details) => ({ details }),
  ),

  /* logística */
  "logistics.save": write(
    "logistica",
    "logistics.save",
    logisticsSchema,
    (tx, input, { admin }) => saveSetting(tx, "logistics", input, admin.userId),
    (details) => ({ details }),
  ),
  "region.save": write(
    "logistica",
    "region.save",
    z
      .object({
        id: uuid.optional(),
        name: z.string().trim().min(2).max(80),
        city: z.string().trim().min(2).max(80),
        state: z.string().trim().toUpperCase().length(2, "Use a sigla do estado."),
        cepStart: z.string().regex(/^\d{8}$/, "O CEP precisa de 8 números."),
        cepEnd: z.string().regex(/^\d{8}$/, "O CEP precisa de 8 números."),
        feeCents: z.number().int().min(0).max(1_000_000),
        freeAboveCents: z.number().int().min(0).max(100_000_000).nullable(),
        extraDays: z.number().int().min(0).max(30),
        active: z.boolean(),
        sortOrder: z.number().int().min(0).max(999).default(0),
      })
      .refine((value) => value.cepStart <= value.cepEnd, {
        message: "O CEP final deve ser maior que o inicial.",
        path: ["cepEnd"],
      }),
    async (tx, { id, ...values }) => {
      const [row] = id
        ? await tx
            .update(deliveryRegions)
            .set({ ...values, updatedAt: new Date() })
            .where(eq(deliveryRegions.id, id))
            .returning()
        : await tx.insert(deliveryRegions).values(values).returning();
      if (!row) throw new AdminError("Região não encontrada.");
      return row;
    },
    (input, row) => ({ id: row.id, details: input }),
  ),
  "region.delete": write(
    "logistica",
    "region.delete",
    z.object({ id: uuid }),
    async (tx, { id }) => {
      await tx.delete(deliveryRegions).where(eq(deliveryRegions.id, id));
    },
  ),
  "calendar.save": write(
    "logistica",
    "calendar.save",
    z.object({
      day,
      deliveryEnabled: z.boolean(),
      pickupEnabled: z.boolean(),
      capacity: z.number().int().min(0).max(5000),
      cutoffAt: z.string().datetime({ offset: true }).nullable().optional(),
      note: z.string().trim().max(200).nullable().optional(),
    }),
    (tx, input) => upsertFulfillmentDay(tx, input),
    (input) => ({ id: input.day, details: input }),
  ),

  /* marketing */
  "content.home": contentAction("marketing", "home", content.homeSchema),
  "content.institutional": contentAction(
    ["marketing", "configuracoes"],
    "institutional",
    content.institutionalSchema,
  ),
  "home.sections": write(
    "marketing",
    "home.sections",
    content.homeSectionsSchema,
    (tx, { sections }) => content.saveHomeSections(tx, sections),
    ({ sections }) => ({ details: sections.map((item) => [item.type, item.title, item.active]) }),
  ),
  "banner.save": write("marketing", "banner.save", content.bannerSchema, (tx, input, { admin }) =>
    content.saveBanner(tx, input, admin.userId),
  ),
  "banner.delete": write(
    "marketing",
    "banner.delete",
    z.object({ id: z.string().max(80) }),
    async (tx, { id }) => {
      await tx.delete(siteBanners).where(eq(siteBanners.id, id));
    },
  ),
  "emails.retry": write(
    "marketing",
    "emails.retry",
    none,
    () => retryFailedTransactionalEmails(),
    (_input, details) => ({ details }),
  ),

  /* configurações */
  "content.appearance": contentAction("configuracoes", "appearance", content.appearanceSchema),
  "user.save": write(
    "owner",
    "user.save",
    userSchema,
    async (tx, { id, password, ...input }, { admin }) => {
      if (id === admin.userId && (!input.active || input.role !== "owner"))
        throw new AdminError("Você não pode retirar o seu próprio acesso.");
      if (!id && !password) throw new AdminError("Defina uma senha para o novo acesso.");
      const values = {
        ...input,
        permissions: input.role === "owner" ? [] : input.permissions,
        updatedAt: new Date(),
        ...(password
          ? { passwordHash: await hashAdminPassword(password), passwordChangedAt: new Date() }
          : {}),
      };
      const [row] = id
        ? await tx.update(adminUsers).set(values).where(eq(adminUsers.id, id)).returning()
        : await tx
            .insert(adminUsers)
            .values({ ...values, passwordHash: values.passwordHash ?? "" })
            .returning();
      if (!row) throw new AdminError("Usuário não encontrado.");
      // Senha nova ou acesso suspenso encerra as sessões abertas da pessoa.
      if (id && (password || !input.active))
        await tx
          .delete(adminSessions)
          .where(and(eq(adminSessions.userId, id), ne(adminSessions.tokenHash, admin.tokenHash)));
      return { id: row.id };
    },
    ({ password, ...details }, { id }) => ({
      id,
      details: { ...details, passwordChanged: Boolean(password) },
    }),
  ),
};

/* ---------------------------------- execução ------------------------------- */

export type AdminQueries = typeof adminQueries;
export type AdminActions = typeof adminActions;

export function isAllowed(admin: AdminSession, guard: Guard) {
  if (guard === "owner") return admin.role === "owner";
  return (Array.isArray(guard) ? guard : [guard]).some((area) => canAccess(admin, area));
}

function friendlyError(error: unknown) {
  if (error instanceof AdminError || error instanceof StockError) return error.message;
  const cause = (error as { cause?: { code?: string; constraint?: string } })?.cause;
  const constraint = cause?.constraint ?? "";
  if (cause?.code === "23505") {
    if (constraint.includes("sku")) return "Já existe uma variação com esse SKU.";
    if (constraint.includes("slug")) return "Já existe um cadastro com esse endereço (slug).";
    if (constraint.includes("code")) return "Já existe um cupom com esse código.";
    if (constraint.includes("username") || constraint.includes("email"))
      return "Esse usuário ou e-mail já está em uso.";
    return "Esse registro já existe.";
  }
  if (cause?.code === "23503") return "Um dos itens escolhidos não existe mais. Atualize a página.";
  if (cause?.code) return null;
  return error instanceof Error ? error.message : null;
}

/** Única porta de entrada do painel: confere permissão, valida os dados e traduz os erros. */
export async function runAdmin(
  registry: Record<string, { area: Guard; schema: z.ZodTypeAny; run: unknown }>,
  name: string,
  input: unknown,
  context: Context,
): Promise<{ status: number; body: unknown }> {
  const item = Object.hasOwn(registry, name) ? registry[name] : undefined;
  if (!item) return { status: 404, body: { error: "Operação desconhecida." } };
  if (!isAllowed(context.admin, item.area))
    return { status: 403, body: { error: "Seu acesso não inclui esta área." } };
  const parsed = item.schema.safeParse(input ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const custom =
      issue?.message && !/^(Expected|Invalid|Required|String|Number|Array)/.test(issue.message);
    return {
      status: 400,
      body: {
        error: custom ? issue.message : "Revise os campos destacados.",
        fields: parsed.error.issues.map((item) => item.path.join(".")),
      },
    };
  }
  try {
    const run = item.run as (value: unknown, ctx: Context) => Promise<unknown>;
    return { status: 200, body: { data: (await run(parsed.data, context)) ?? null } };
  } catch (error) {
    const message = friendlyError(error);
    if (!message) console.error("ago.admin.failed", { name, error });
    return {
      status: message ? 400 : 500,
      body: { error: message ?? "Não foi possível concluir. Tente novamente." },
    };
  }
}
