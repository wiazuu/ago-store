// Arquivo histórico do segmento de refeições. Nenhuma tela ou API lê estas tabelas.
// Elas permanecem declaradas para que o drizzle-kit nunca gere um DROP e para que
// pedidos e assinaturas antigos continuem rastreáveis.
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { adminUsers } from "./schema";

export const catalogObjectives = pgTable(
  "catalog_objectives",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    data: jsonb("data").$type<Record<string, unknown>>().notNull(),
    updatedBy: uuid("updated_by").references(() => adminUsers.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("catalog_objectives_slug_unique").on(table.slug),
    index("catalog_objectives_active_order_idx").on(table.active, table.sortOrder),
  ],
);

export const catalogProducts = pgTable(
  "catalog_products",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    categoryId: text("category_id").notNull(),
    active: boolean("active").notNull().default(true),
    featured: boolean("featured").notNull().default(false),
    priceCents: integer("price_cents").notNull().default(0),
    data: jsonb("data").$type<Record<string, unknown>>().notNull(),
    updatedBy: uuid("updated_by").references(() => adminUsers.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("catalog_products_slug_unique").on(table.slug),
    index("catalog_products_category_active_idx").on(table.categoryId, table.active),
    index("catalog_products_featured_idx").on(table.featured),
  ],
);

export const catalogKits = pgTable(
  "catalog_kits",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    active: boolean("active").notNull().default(true),
    priceCents: integer("price_cents").notNull().default(0),
    data: jsonb("data").$type<Record<string, unknown>>().notNull(),
    updatedBy: uuid("updated_by").references(() => adminUsers.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("catalog_kits_slug_unique").on(table.slug),
    index("catalog_kits_active_idx").on(table.active),
  ],
);
