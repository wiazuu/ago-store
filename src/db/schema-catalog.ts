import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { adminUsers, shopOrders } from "./schema";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const categories = pgTable(
  "catalog_categories",
  {
    id: text("id").primaryKey(),
    parentId: text("parent_id"),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    image: text("image").notNull().default(""),
    icon: text("icon").notNull().default(""),
    active: boolean("active").notNull().default(true),
    showInMenu: boolean("show_in_menu").notNull().default(true),
    featured: boolean("featured").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    seoTitle: text("seo_title").notNull().default(""),
    seoDescription: text("seo_description").notNull().default(""),
    seoText: text("seo_text").notNull().default(""),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    // Documento do formato antigo. Mantido para rollback; a aplicação não o lê.
    data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
    updatedBy: uuid("updated_by").references(() => adminUsers.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.parentId],
      foreignColumns: [table.id],
      name: "catalog_categories_parent_fk",
    }).onDelete("restrict"),
    check("catalog_categories_not_own_parent", sql`${table.parentId} is distinct from ${table.id}`),
    uniqueIndex("catalog_categories_slug_unique").on(table.slug),
    index("catalog_categories_active_order_idx").on(table.active, table.sortOrder),
    index("catalog_categories_parent_idx").on(table.parentId, table.sortOrder),
  ],
);

export const brands = pgTable(
  "brands",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description").notNull().default(""),
    logo: text("logo").notNull().default(""),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("brands_slug_unique").on(table.slug),
    index("brands_active_order_idx").on(table.active, table.sortOrder),
  ],
);

export const products = pgTable(
  "emporium_products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    type: text("type").$type<"simple" | "combo">().notNull().default("simple"),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "restrict" }),
    brandId: uuid("brand_id").references(() => brands.id, { onDelete: "set null" }),
    shortDescription: text("short_description").notNull(),
    description: text("description").notNull(),
    image: text("image").notNull(),
    unit: text("unit").notNull().default("un"),
    maxPerOrder: integer("max_per_order"),
    promoStartsAt: timestamp("promo_starts_at", { withTimezone: true }),
    promoEndsAt: timestamp("promo_ends_at", { withTimezone: true }),
    dimensions: text("dimensions").notNull().default(""),
    manufacturer: text("manufacturer").notNull().default(""),
    originCountry: text("origin_country").notNull().default(""),
    ingredients: text("ingredients").notNull().default(""),
    allergens: text("allergens").notNull().default(""),
    shelfLife: text("shelf_life").notNull().default(""),
    storage: text("storage").notNull().default(""),
    additionalInfo: text("additional_info").notNull().default(""),
    tags: text("tags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    active: boolean("active").notNull().default(true),
    featured: boolean("featured").notNull().default(false),
    isNew: boolean("is_new").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    soldCount: integer("sold_count").notNull().default(0),
    trackLots: boolean("track_lots").notNull().default(false),
    searchText: text("search_text").notNull().default(""),
    seoTitle: text("seo_title").notNull().default(""),
    seoDescription: text("seo_description").notNull().default(""),
    seoImage: text("seo_image").notNull().default(""),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    // Colunas do formato antigo, sem uso desde a migration 0008. Mantidas para rollback.
    legacyCategory: text("category").notNull().default(""),
    legacyPriceCents: integer("price_cents").notNull().default(0),
    legacyStock: integer("stock").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("emporium_products_slug_unique").on(table.slug),
    index("emporium_products_active_idx").on(table.active),
    index("emporium_products_category_idx").on(table.categoryId, table.active),
    index("emporium_products_brand_idx").on(table.brandId),
    index("emporium_products_created_idx").on(table.createdAt),
    index("emporium_products_sold_idx").on(table.soldCount),
    index("emporium_products_tags_idx").using("gin", table.tags),
    check(
      "emporium_products_max_per_order_positive",
      sql`${table.maxPerOrder} is null or ${table.maxPerOrder} > 0`,
    ),
  ],
);

export const productCategories = pgTable(
  "product_categories",
  {
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
  },
  (table) => [
    primaryKey({ columns: [table.productId, table.categoryId] }),
    index("product_categories_category_idx").on(table.categoryId),
  ],
);

export const productImages = pgTable(
  "product_images",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    alt: text("alt").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [index("product_images_product_idx").on(table.productId, table.sortOrder)],
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    name: text("name").notNull().default(""),
    sku: text("sku"),
    barcode: text("barcode"),
    priceCents: integer("price_cents").notNull(),
    promoPriceCents: integer("promo_price_cents"),
    costCents: integer("cost_cents"),
    stockOnHand: integer("stock_on_hand").notNull().default(0),
    stockReserved: integer("stock_reserved").notNull().default(0),
    minStock: integer("min_stock").notNull().default(0),
    weightG: integer("weight_g"),
    volumeMl: integer("volume_ml"),
    image: text("image").notNull().default(""),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("product_variants_product_idx").on(table.productId, table.sortOrder),
    uniqueIndex("product_variants_sku_unique").on(table.sku),
    index("product_variants_barcode_idx").on(table.barcode),
    check("product_variants_price_positive", sql`${table.priceCents} >= 0`),
    check(
      "product_variants_promo_below_price",
      sql`${table.promoPriceCents} is null or (${table.promoPriceCents} > 0 and ${table.promoPriceCents} < ${table.priceCents})`,
    ),
    check(
      "product_variants_stock_consistent",
      sql`${table.stockReserved} >= 0 and ${table.stockOnHand} >= ${table.stockReserved}`,
    ),
  ],
);

export const productBundleItems = pgTable(
  "product_bundle_items",
  {
    bundleProductId: uuid("bundle_product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.bundleProductId, table.variantId] }),
    index("product_bundle_items_variant_idx").on(table.variantId),
    check("product_bundle_items_quantity_positive", sql`${table.quantity} > 0`),
  ],
);

export type AttributeType =
  "text" | "number" | "select" | "multiselect" | "boolean" | "date" | "measure";

export const attributes = pgTable(
  "attributes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    type: text("type").$type<AttributeType>().notNull(),
    unit: text("unit").notNull().default(""),
    options: jsonb("options").$type<string[]>().notNull().default([]),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("attributes_slug_unique").on(table.slug),
    check(
      "attributes_type_valid",
      sql`${table.type} in ('text','number','select','multiselect','boolean','date','measure')`,
    ),
  ],
);

export const categoryAttributes = pgTable(
  "category_attributes",
  {
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    attributeId: uuid("attribute_id")
      .notNull()
      .references(() => attributes.id, { onDelete: "cascade" }),
    required: boolean("required").notNull().default(false),
    showOnProduct: boolean("show_on_product").notNull().default(true),
    filterable: boolean("filterable").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.categoryId, table.attributeId] }),
    index("category_attributes_attribute_idx").on(table.attributeId),
  ],
);

export const productAttributeValues = pgTable(
  "product_attribute_values",
  {
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    attributeId: uuid("attribute_id")
      .notNull()
      .references(() => attributes.id, { onDelete: "restrict" }),
    valueText: text("value_text"),
    valueNumber: doublePrecision("value_number"),
    valueBoolean: boolean("value_boolean"),
    valueDate: date("value_date"),
    valueOptions: text("value_options").array(),
  },
  (table) => [
    primaryKey({ columns: [table.productId, table.attributeId] }),
    index("product_attribute_values_text_idx").on(table.attributeId, table.valueText),
    index("product_attribute_values_number_idx").on(table.attributeId, table.valueNumber),
    index("product_attribute_values_options_idx").using("gin", table.valueOptions),
  ],
);

export const collections = pgTable(
  "collections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description").notNull().default(""),
    image: text("image").notNull().default(""),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex("collections_slug_unique").on(table.slug)],
);

export const collectionProducts = pgTable(
  "collection_products",
  {
    collectionId: uuid("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.collectionId, table.productId] }),
    index("collection_products_product_idx").on(table.productId),
  ],
);

export const relatedProducts = pgTable(
  "related_products",
  {
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    relatedId: uuid("related_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"related" | "complementary">().notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.productId, table.relatedId, table.kind] }),
    index("related_products_related_idx").on(table.relatedId),
    check("related_products_kind_valid", sql`${table.kind} in ('related','complementary')`),
    check("related_products_not_self", sql`${table.productId} <> ${table.relatedId}`),
  ],
);

export const inventoryLots = pgTable(
  "inventory_lots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    expiresAt: date("expires_at"),
    quantity: integer("quantity").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("inventory_lots_variant_code_unique").on(table.variantId, table.code),
    index("inventory_lots_expiry_idx").on(table.expiresAt),
    check("inventory_lots_quantity_positive", sql`${table.quantity} >= 0`),
  ],
);

export type InventoryMovementType = "entrada" | "saida" | "ajuste" | "venda" | "devolucao";

export const inventoryMovements = pgTable(
  "inventory_movements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "restrict" }),
    lotId: uuid("lot_id").references(() => inventoryLots.id, { onDelete: "set null" }),
    type: text("type").$type<InventoryMovementType>().notNull(),
    quantity: integer("quantity").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    reason: text("reason").notNull().default(""),
    orderId: text("order_id").references(() => shopOrders.id, { onDelete: "set null" }),
    actorType: text("actor_type").$type<"admin" | "system">().notNull().default("system"),
    actorId: uuid("actor_id").references(() => adminUsers.id, { onDelete: "set null" }),
    // Impede que o mesmo evento (pedido + variação) movimente o estoque duas vezes.
    eventKey: text("event_key"),
    createdAt: createdAt(),
  },
  (table) => [
    index("inventory_movements_variant_idx").on(table.variantId, table.createdAt),
    index("inventory_movements_created_idx").on(table.createdAt),
    index("inventory_movements_order_idx").on(table.orderId),
    uniqueIndex("inventory_movements_event_unique").on(table.eventKey),
    check(
      "inventory_movements_type_valid",
      sql`${table.type} in ('entrada','saida','ajuste','venda','devolucao')`,
    ),
  ],
);

export type ReservationStatus = "active" | "confirmed" | "released" | "returned";

export const inventoryReservations = pgTable(
  "inventory_reservations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => shopOrders.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    status: text("status").$type<ReservationStatus>().notNull().default("active"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("inventory_reservations_order_variant_unique").on(table.orderId, table.variantId),
    index("inventory_reservations_variant_idx").on(table.variantId, table.status),
    check("inventory_reservations_quantity_positive", sql`${table.quantity} > 0`),
    check(
      "inventory_reservations_status_valid",
      sql`${table.status} in ('active','confirmed','released','returned')`,
    ),
  ],
);

export type HomeSectionType =
  | "hero"
  | "benefits"
  | "categories"
  | "products"
  | "brands"
  | "banner"
  | "howItWorks"
  | "testimonials"
  | "about"
  | "faq"
  | "delivery";
export type HomeProductSource =
  "featured" | "new" | "promo" | "bestsellers" | "category" | "brand" | "collection" | "manual";

export const homeSections = pgTable(
  "home_sections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    type: text("type").$type<HomeSectionType>().notNull(),
    kicker: text("kicker").notNull().default(""),
    title: text("title").notNull().default(""),
    subtitle: text("subtitle").notNull().default(""),
    source: text("source").$type<HomeProductSource>(),
    sourceId: text("source_id"),
    itemIds: jsonb("item_ids").$type<string[]>().notNull().default([]),
    itemLimit: integer("item_limit").notNull().default(8),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("home_sections_order_idx").on(table.active, table.sortOrder),
    check("home_sections_limit_valid", sql`${table.itemLimit} between 1 and 24`),
  ],
);

export const deliveryRegions = pgTable(
  "delivery_regions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    city: text("city").notNull(),
    state: text("state").notNull(),
    cepStart: text("cep_start").notNull(),
    cepEnd: text("cep_end").notNull(),
    feeCents: integer("fee_cents").notNull(),
    freeAboveCents: integer("free_above_cents"),
    extraDays: integer("extra_days").notNull().default(0),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("delivery_regions_cep_idx").on(table.cepStart, table.cepEnd),
    check("delivery_regions_fee_positive", sql`${table.feeCents} >= 0`),
    check("delivery_regions_cep_range", sql`${table.cepStart} <= ${table.cepEnd}`),
  ],
);
