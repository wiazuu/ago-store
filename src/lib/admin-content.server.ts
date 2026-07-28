import "@tanstack/react-start/server-only";
import { eq, notInArray, sql } from "drizzle-orm";
import {
  appearance,
  banners,
  categories,
  coupons,
  homeConfig,
  institutional,
  kits,
  objectives,
  orders,
  products,
} from "@/data/mock";
import {
  auditLogs,
  catalogCategories,
  catalogKits,
  catalogObjectives,
  catalogProducts,
  siteBanners,
  siteContent,
  siteCoupons,
  siteSettings,
} from "@/db/schema";
import { getDatabase, hasDatabase } from "@/db/client.server";
import type { AdminData, PublicAdminData } from "@/store/admin-store";

export type StoredAdminData = { data: AdminData; updatedAt: string; version: number };
declare global {
  var __agoAdminContent: StoredAdminData | undefined;
}

const seed: AdminData = {
  categories,
  objectives,
  products,
  kits,
  banners,
  coupons,
  orders,
  home: homeConfig,
  institutional,
  appearance,
};

export function looksLikeAdminData(value: unknown): value is AdminData {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<AdminData>;
  return (
    Array.isArray(candidate.categories) &&
    Array.isArray(candidate.objectives) &&
    Array.isArray(candidate.products) &&
    Array.isArray(candidate.kits) &&
    Array.isArray(candidate.banners) &&
    Array.isArray(candidate.coupons) &&
    Array.isArray(candidate.orders) &&
    Boolean(candidate.home && candidate.institutional && candidate.appearance)
  );
}

function sanitizedClone(data: AdminData): AdminData {
  const clean = JSON.parse(
    JSON.stringify(data, (_key, value) =>
      typeof value === "string"
        ? value
            .replaceAll("\u0000", "")
            .slice(0, value.startsWith("data:image/") ? 900_000 : 200_000)
        : value,
    ),
  ) as AdminData;
  if (!looksLikeAdminData(clean)) throw new Error("Conteúdo administrativo inválido.");
  return clean;
}

async function contentFilePath() {
  const path = await import("node:path");
  return path.join(process.cwd(), ".data", "ago-admin-content.json");
}

async function readDevelopmentFallback(): Promise<StoredAdminData> {
  if (globalThis.__agoAdminContent) return globalThis.__agoAdminContent;
  try {
    const fs = await import("node:fs/promises");
    const parsed = JSON.parse(
      await fs.readFile(await contentFilePath(), "utf8"),
    ) as StoredAdminData;
    if (looksLikeAdminData(parsed.data) && typeof parsed.updatedAt === "string")
      return (globalThis.__agoAdminContent = { ...parsed, version: parsed.version || 1 });
  } catch {
    // A primeira execução local começa com o conteúdo padrão.
  }
  return (globalThis.__agoAdminContent = {
    data: structuredClone(seed),
    updatedAt: new Date(0).toISOString(),
    version: 1,
  });
}

export async function readAdminContent(): Promise<StoredAdminData> {
  if (!hasDatabase()) {
    if (process.env.NODE_ENV === "production")
      throw new Error("DATABASE_URL é obrigatória em produção.");
    return readDevelopmentFallback();
  }

  const db = getDatabase();
  let rows = await db.select().from(siteContent).where(eq(siteContent.key, "published")).limit(1);
  if (!rows.length) {
    await db.insert(siteContent).values({ key: "published", data: seed }).onConflictDoNothing();
    rows = await db.select().from(siteContent).where(eq(siteContent.key, "published")).limit(1);
  }
  const row = rows[0];
  if (!row || !looksLikeAdminData(row.data))
    throw new Error("Conteúdo publicado inválido no banco de dados.");

  const [storage] = await db
    .select({ key: siteSettings.key })
    .from(siteSettings)
    .where(eq(siteSettings.key, "catalog_storage"))
    .limit(1);
  if (!storage)
    return { data: row.data, updatedAt: row.updatedAt.toISOString(), version: row.version };

  const [categoryRows, objectiveRows, productRows, kitRows, bannerRows, couponRows, settings] =
    await Promise.all([
      db.select({ data: catalogCategories.data }).from(catalogCategories),
      db.select({ data: catalogObjectives.data }).from(catalogObjectives),
      db.select({ data: catalogProducts.data }).from(catalogProducts),
      db.select({ data: catalogKits.data }).from(catalogKits),
      db.select({ data: siteBanners.data }).from(siteBanners),
      db.select({ data: siteCoupons.data }).from(siteCoupons),
      db.select({ key: siteSettings.key, data: siteSettings.data }).from(siteSettings),
    ]);
  const setting = new Map(settings.map((item) => [item.key, item.data]));
  const normalized: AdminData = {
    categories: categoryRows.map((item) => item.data),
    objectives: objectiveRows.map((item) => item.data),
    products: productRows.map((item) => item.data),
    kits: kitRows.map((item) => item.data),
    banners: bannerRows.map((item) => item.data),
    coupons: couponRows.map((item) => item.data),
    orders: (setting.get("legacy_orders") as AdminData["orders"] | undefined) ?? [],
    home: (setting.get("home") as AdminData["home"] | undefined) ?? row.data.home,
    institutional:
      (setting.get("institutional") as AdminData["institutional"] | undefined) ??
      row.data.institutional,
    appearance:
      (setting.get("appearance") as AdminData["appearance"] | undefined) ?? row.data.appearance,
  };
  if (!looksLikeAdminData(normalized))
    throw new Error("Conteúdo normalizado inválido no banco de dados.");
  return { data: normalized, updatedAt: row.updatedAt.toISOString(), version: row.version };
}

export async function writeAdminContent(
  data: AdminData,
  actorId?: string,
  ipHash = "system",
): Promise<StoredAdminData> {
  const clean = sanitizedClone(data);
  const now = new Date();
  if (!hasDatabase()) {
    if (process.env.NODE_ENV === "production")
      throw new Error("DATABASE_URL é obrigatória em produção.");
    const current = await readDevelopmentFallback();
    const next = { data: clean, updatedAt: now.toISOString(), version: current.version + 1 };
    globalThis.__agoAdminContent = next;
    const fs = await import("node:fs/promises");
    const path = await contentFilePath();
    const pathModule = await import("node:path");
    await fs.mkdir(pathModule.dirname(path), { recursive: true });
    await fs.writeFile(path, JSON.stringify(next, null, 2), "utf8");
    return next;
  }

  const db = getDatabase();
  const [row] = await db.transaction(async (tx) => {
    for (const category of clean.categories)
      await tx
        .insert(catalogCategories)
        .values({
          id: category.id,
          slug: category.slug,
          name: category.name,
          active: category.active,
          sortOrder: category.order,
          data: category,
          updatedBy: actorId,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: catalogCategories.id,
          set: {
            slug: category.slug,
            name: category.name,
            active: category.active,
            sortOrder: category.order,
            data: category,
            updatedBy: actorId,
            updatedAt: now,
          },
        });
    if (clean.categories.length)
      await tx.delete(catalogCategories).where(
        notInArray(
          catalogCategories.id,
          clean.categories.map((item) => item.id),
        ),
      );
    else await tx.delete(catalogCategories);

    for (const objective of clean.objectives)
      await tx
        .insert(catalogObjectives)
        .values({
          id: objective.id,
          slug: objective.slug,
          name: objective.name,
          active: objective.active,
          sortOrder: objective.order,
          data: objective,
          updatedBy: actorId,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: catalogObjectives.id,
          set: {
            slug: objective.slug,
            name: objective.name,
            active: objective.active,
            sortOrder: objective.order,
            data: objective,
            updatedBy: actorId,
            updatedAt: now,
          },
        });
    if (clean.objectives.length)
      await tx.delete(catalogObjectives).where(
        notInArray(
          catalogObjectives.id,
          clean.objectives.map((item) => item.id),
        ),
      );
    else await tx.delete(catalogObjectives);

    for (const product of clean.products)
      await tx
        .insert(catalogProducts)
        .values({
          id: product.id,
          slug: product.slug,
          name: product.name,
          categoryId: product.categoryId,
          active: product.active,
          featured: product.featured,
          priceCents: Math.round(product.price * 100),
          data: product,
          updatedBy: actorId,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: catalogProducts.id,
          set: {
            slug: product.slug,
            name: product.name,
            categoryId: product.categoryId,
            active: product.active,
            featured: product.featured,
            priceCents: Math.round(product.price * 100),
            data: product,
            updatedBy: actorId,
            updatedAt: now,
          },
        });
    if (clean.products.length)
      await tx.delete(catalogProducts).where(
        notInArray(
          catalogProducts.id,
          clean.products.map((item) => item.id),
        ),
      );
    else await tx.delete(catalogProducts);

    for (const kit of clean.kits)
      await tx
        .insert(catalogKits)
        .values({
          id: kit.id,
          slug: kit.slug,
          name: kit.name,
          active: kit.active,
          priceCents: Math.round(kit.price * 100),
          data: kit,
          updatedBy: actorId,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: catalogKits.id,
          set: {
            slug: kit.slug,
            name: kit.name,
            active: kit.active,
            priceCents: Math.round(kit.price * 100),
            data: kit,
            updatedBy: actorId,
            updatedAt: now,
          },
        });
    if (clean.kits.length)
      await tx.delete(catalogKits).where(
        notInArray(
          catalogKits.id,
          clean.kits.map((item) => item.id),
        ),
      );
    else await tx.delete(catalogKits);

    for (const banner of clean.banners)
      await tx
        .insert(siteBanners)
        .values({
          id: banner.id,
          location: banner.location,
          active: banner.active,
          sortOrder: banner.order,
          data: banner,
          updatedBy: actorId,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: siteBanners.id,
          set: {
            location: banner.location,
            active: banner.active,
            sortOrder: banner.order,
            data: banner,
            updatedBy: actorId,
            updatedAt: now,
          },
        });
    if (clean.banners.length)
      await tx.delete(siteBanners).where(
        notInArray(
          siteBanners.id,
          clean.banners.map((item) => item.id),
        ),
      );
    else await tx.delete(siteBanners);

    for (const coupon of clean.coupons) {
      const normalizedCoupon = { ...coupon, code: coupon.code.toUpperCase() };
      await tx
        .insert(siteCoupons)
        .values({
          id: coupon.id,
          code: normalizedCoupon.code,
          active: coupon.active,
          data: normalizedCoupon,
          updatedBy: actorId,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: siteCoupons.id,
          set: {
            code: normalizedCoupon.code,
            active: coupon.active,
            data: normalizedCoupon,
            updatedBy: actorId,
            updatedAt: now,
          },
        });
    }
    if (clean.coupons.length)
      await tx.delete(siteCoupons).where(
        notInArray(
          siteCoupons.id,
          clean.coupons.map((item) => item.id),
        ),
      );
    else await tx.delete(siteCoupons);

    const saveSetting = async (key: string, value: (typeof siteSettings.$inferInsert)["data"]) =>
      tx
        .insert(siteSettings)
        .values({ key, data: value, updatedBy: actorId, updatedAt: now })
        .onConflictDoUpdate({
          target: siteSettings.key,
          set: { data: value, updatedBy: actorId, updatedAt: now },
        });
    await saveSetting("home", clean.home);
    await saveSetting("institutional", clean.institutional);
    await saveSetting("appearance", clean.appearance);
    await saveSetting("legacy_orders", clean.orders);
    await saveSetting("catalog_storage", { normalized: true });

    const updated = await tx
      .insert(siteContent)
      .values({ key: "published", data: clean, updatedBy: actorId, updatedAt: now })
      .onConflictDoUpdate({
        target: siteContent.key,
        set: {
          data: clean,
          updatedBy: actorId,
          updatedAt: now,
          version: sql`${siteContent.version} + 1`,
        },
      })
      .returning();
    await tx.insert(auditLogs).values({
      actorId,
      action: "site.autosave",
      entity: "site_content",
      entityId: "published",
      details: { version: updated[0]?.version, storage: "normalized" },
      ipHash,
    });
    return updated;
  });
  if (!row) throw new Error("Não foi possível salvar o conteúdo.");
  return {
    data: row.data as AdminData,
    updatedAt: row.updatedAt.toISOString(),
    version: row.version,
  };
}

export function publicAdminContent(data: AdminData): PublicAdminData {
  return {
    categories: data.categories,
    objectives: data.objectives,
    products: data.products,
    kits: data.kits,
    banners: data.banners,
    home: data.home,
    institutional: data.institutional,
    appearance: data.appearance,
  };
}
