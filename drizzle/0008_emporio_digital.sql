CREATE TABLE "attributes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"type" text NOT NULL,
	"unit" text DEFAULT '' NOT NULL,
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attributes_type_valid" CHECK ("attributes"."type" in ('text','number','select','multiselect','boolean','date','measure'))
);
--> statement-breakpoint
CREATE TABLE "brands" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"logo" text DEFAULT '' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "category_attributes" (
	"category_id" text NOT NULL,
	"attribute_id" uuid NOT NULL,
	"required" boolean DEFAULT false NOT NULL,
	"show_on_product" boolean DEFAULT true NOT NULL,
	"filterable" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "category_attributes_category_id_attribute_id_pk" PRIMARY KEY("category_id","attribute_id")
);
--> statement-breakpoint
CREATE TABLE "collection_products" (
	"collection_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "collection_products_collection_id_product_id_pk" PRIMARY KEY("collection_id","product_id")
);
--> statement-breakpoint
CREATE TABLE "collections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"image" text DEFAULT '' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "delivery_regions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"city" text NOT NULL,
	"state" text NOT NULL,
	"cep_start" text NOT NULL,
	"cep_end" text NOT NULL,
	"fee_cents" integer NOT NULL,
	"free_above_cents" integer,
	"extra_days" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_regions_fee_positive" CHECK ("delivery_regions"."fee_cents" >= 0),
	CONSTRAINT "delivery_regions_cep_range" CHECK ("delivery_regions"."cep_start" <= "delivery_regions"."cep_end")
);
--> statement-breakpoint
CREATE TABLE "home_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" text NOT NULL,
	"kicker" text DEFAULT '' NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"subtitle" text DEFAULT '' NOT NULL,
	"source" text,
	"source_id" text,
	"item_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"item_limit" integer DEFAULT 8 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "home_sections_limit_valid" CHECK ("home_sections"."item_limit" between 1 and 24)
);
--> statement-breakpoint
CREATE TABLE "inventory_lots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"variant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"expires_at" date,
	"quantity" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_lots_quantity_positive" CHECK ("inventory_lots"."quantity" >= 0)
);
--> statement-breakpoint
CREATE TABLE "inventory_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"variant_id" uuid NOT NULL,
	"lot_id" uuid,
	"type" text NOT NULL,
	"quantity" integer NOT NULL,
	"balance_after" integer NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"order_id" text,
	"actor_type" text DEFAULT 'system' NOT NULL,
	"actor_id" uuid,
	"event_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_movements_type_valid" CHECK ("inventory_movements"."type" in ('entrada','saida','ajuste','venda','devolucao'))
);
--> statement-breakpoint
CREATE TABLE "inventory_reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" text NOT NULL,
	"variant_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_reservations_quantity_positive" CHECK ("inventory_reservations"."quantity" > 0),
	CONSTRAINT "inventory_reservations_status_valid" CHECK ("inventory_reservations"."status" in ('active','confirmed','released','returned'))
);
--> statement-breakpoint
CREATE TABLE "product_attribute_values" (
	"product_id" uuid NOT NULL,
	"attribute_id" uuid NOT NULL,
	"value_text" text,
	"value_number" double precision,
	"value_boolean" boolean,
	"value_date" date,
	"value_options" text[],
	CONSTRAINT "product_attribute_values_product_id_attribute_id_pk" PRIMARY KEY("product_id","attribute_id")
);
--> statement-breakpoint
CREATE TABLE "product_bundle_items" (
	"bundle_product_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "product_bundle_items_bundle_product_id_variant_id_pk" PRIMARY KEY("bundle_product_id","variant_id"),
	CONSTRAINT "product_bundle_items_quantity_positive" CHECK ("product_bundle_items"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "product_categories" (
	"product_id" uuid NOT NULL,
	"category_id" text NOT NULL,
	CONSTRAINT "product_categories_product_id_category_id_pk" PRIMARY KEY("product_id","category_id")
);
--> statement-breakpoint
CREATE TABLE "product_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"url" text NOT NULL,
	"alt" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_variants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"sku" text,
	"barcode" text,
	"price_cents" integer NOT NULL,
	"promo_price_cents" integer,
	"cost_cents" integer,
	"stock_on_hand" integer DEFAULT 0 NOT NULL,
	"stock_reserved" integer DEFAULT 0 NOT NULL,
	"min_stock" integer DEFAULT 0 NOT NULL,
	"weight_g" integer,
	"volume_ml" integer,
	"image" text DEFAULT '' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_variants_price_positive" CHECK ("product_variants"."price_cents" >= 0),
	CONSTRAINT "product_variants_promo_below_price" CHECK ("product_variants"."promo_price_cents" is null or ("product_variants"."promo_price_cents" > 0 and "product_variants"."promo_price_cents" < "product_variants"."price_cents")),
	CONSTRAINT "product_variants_stock_consistent" CHECK ("product_variants"."stock_reserved" >= 0 and "product_variants"."stock_on_hand" >= "product_variants"."stock_reserved")
);
--> statement-breakpoint
CREATE TABLE "related_products" (
	"product_id" uuid NOT NULL,
	"related_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "related_products_product_id_related_id_kind_pk" PRIMARY KEY("product_id","related_id","kind"),
	CONSTRAINT "related_products_kind_valid" CHECK ("related_products"."kind" in ('related','complementary')),
	CONSTRAINT "related_products_not_self" CHECK ("related_products"."product_id" <> "related_products"."related_id")
);
--> statement-breakpoint
ALTER TABLE "catalog_categories" ALTER COLUMN "data" SET DEFAULT '{}'::jsonb;--> statement-breakpoint
ALTER TABLE "emporium_products" ALTER COLUMN "category" SET DEFAULT '';--> statement-breakpoint
ALTER TABLE "emporium_products" ALTER COLUMN "price_cents" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "admin_users" ADD COLUMN "role" text DEFAULT 'staff' NOT NULL;--> statement-breakpoint
ALTER TABLE "admin_users" ADD COLUMN "permissions" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "catalog_categories" ADD COLUMN "parent_id" text;--> statement-breakpoint
ALTER TABLE "catalog_categories" ADD COLUMN "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "catalog_categories" ADD COLUMN "image" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "catalog_categories" ADD COLUMN "icon" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "catalog_categories" ADD COLUMN "show_in_menu" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "catalog_categories" ADD COLUMN "featured" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "catalog_categories" ADD COLUMN "seo_title" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "catalog_categories" ADD COLUMN "seo_description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "catalog_categories" ADD COLUMN "seo_text" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "catalog_categories" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "customer_users" ADD COLUMN "email_verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "type" text DEFAULT 'simple' NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "category_id" text;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "brand_id" uuid;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "unit" text DEFAULT 'un' NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "max_per_order" integer;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "promo_starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "promo_ends_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "dimensions" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "manufacturer" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "origin_country" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "ingredients" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "allergens" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "shelf_life" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "storage" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "additional_info" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "tags" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "is_new" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "sort_order" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "sold_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "track_lots" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "search_text" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "seo_title" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "seo_description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "seo_image" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shop_orders" ADD COLUMN "coupon_held" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_orders" ADD COLUMN "picking" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "category_attributes" ADD CONSTRAINT "category_attributes_category_id_catalog_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."catalog_categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "category_attributes" ADD CONSTRAINT "category_attributes_attribute_id_attributes_id_fk" FOREIGN KEY ("attribute_id") REFERENCES "public"."attributes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_products" ADD CONSTRAINT "collection_products_collection_id_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_products" ADD CONSTRAINT "collection_products_product_id_emporium_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."emporium_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_lots" ADD CONSTRAINT "inventory_lots_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_lot_id_inventory_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."inventory_lots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_order_id_shop_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."shop_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_actor_id_admin_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_order_id_shop_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."shop_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_attribute_values" ADD CONSTRAINT "product_attribute_values_product_id_emporium_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."emporium_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_attribute_values" ADD CONSTRAINT "product_attribute_values_attribute_id_attributes_id_fk" FOREIGN KEY ("attribute_id") REFERENCES "public"."attributes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_bundle_items" ADD CONSTRAINT "product_bundle_items_bundle_product_id_emporium_products_id_fk" FOREIGN KEY ("bundle_product_id") REFERENCES "public"."emporium_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_bundle_items" ADD CONSTRAINT "product_bundle_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_product_id_emporium_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."emporium_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_category_id_catalog_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."catalog_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_emporium_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."emporium_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_emporium_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."emporium_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "related_products" ADD CONSTRAINT "related_products_product_id_emporium_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."emporium_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "related_products" ADD CONSTRAINT "related_products_related_id_emporium_products_id_fk" FOREIGN KEY ("related_id") REFERENCES "public"."emporium_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "attributes_slug_unique" ON "attributes" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "brands_slug_unique" ON "brands" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "brands_active_order_idx" ON "brands" USING btree ("active","sort_order");--> statement-breakpoint
CREATE INDEX "category_attributes_attribute_idx" ON "category_attributes" USING btree ("attribute_id");--> statement-breakpoint
CREATE INDEX "collection_products_product_idx" ON "collection_products" USING btree ("product_id");--> statement-breakpoint
CREATE UNIQUE INDEX "collections_slug_unique" ON "collections" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "delivery_regions_cep_idx" ON "delivery_regions" USING btree ("cep_start","cep_end");--> statement-breakpoint
CREATE INDEX "home_sections_order_idx" ON "home_sections" USING btree ("active","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_lots_variant_code_unique" ON "inventory_lots" USING btree ("variant_id","code");--> statement-breakpoint
CREATE INDEX "inventory_lots_expiry_idx" ON "inventory_lots" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "inventory_movements_variant_idx" ON "inventory_movements" USING btree ("variant_id","created_at");--> statement-breakpoint
CREATE INDEX "inventory_movements_created_idx" ON "inventory_movements" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "inventory_movements_order_idx" ON "inventory_movements" USING btree ("order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_movements_event_unique" ON "inventory_movements" USING btree ("event_key");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_reservations_order_variant_unique" ON "inventory_reservations" USING btree ("order_id","variant_id");--> statement-breakpoint
CREATE INDEX "inventory_reservations_variant_idx" ON "inventory_reservations" USING btree ("variant_id","status");--> statement-breakpoint
CREATE INDEX "product_attribute_values_text_idx" ON "product_attribute_values" USING btree ("attribute_id","value_text");--> statement-breakpoint
CREATE INDEX "product_attribute_values_number_idx" ON "product_attribute_values" USING btree ("attribute_id","value_number");--> statement-breakpoint
CREATE INDEX "product_attribute_values_options_idx" ON "product_attribute_values" USING gin ("value_options");--> statement-breakpoint
CREATE INDEX "product_bundle_items_variant_idx" ON "product_bundle_items" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "product_categories_category_idx" ON "product_categories" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "product_images_product_idx" ON "product_images" USING btree ("product_id","sort_order");--> statement-breakpoint
CREATE INDEX "product_variants_product_idx" ON "product_variants" USING btree ("product_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "product_variants_sku_unique" ON "product_variants" USING btree ("sku");--> statement-breakpoint
CREATE INDEX "product_variants_barcode_idx" ON "product_variants" USING btree ("barcode");--> statement-breakpoint
CREATE INDEX "related_products_related_idx" ON "related_products" USING btree ("related_id");--> statement-breakpoint
ALTER TABLE "catalog_categories" ADD CONSTRAINT "catalog_categories_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."catalog_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD CONSTRAINT "emporium_products_category_id_catalog_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."catalog_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emporium_products" ADD CONSTRAINT "emporium_products_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "catalog_categories_parent_idx" ON "catalog_categories" USING btree ("parent_id","sort_order");--> statement-breakpoint
CREATE INDEX "emporium_products_category_idx" ON "emporium_products" USING btree ("category_id","active");--> statement-breakpoint
CREATE INDEX "emporium_products_brand_idx" ON "emporium_products" USING btree ("brand_id");--> statement-breakpoint
CREATE INDEX "emporium_products_created_idx" ON "emporium_products" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "emporium_products_sold_idx" ON "emporium_products" USING btree ("sold_count");--> statement-breakpoint
CREATE INDEX "emporium_products_tags_idx" ON "emporium_products" USING gin ("tags");--> statement-breakpoint
CREATE INDEX "shop_orders_status_idx" ON "shop_orders" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "shop_orders_paid_idx" ON "shop_orders" USING btree ("paid_at");--> statement-breakpoint
ALTER TABLE "catalog_categories" ADD CONSTRAINT "catalog_categories_not_own_parent" CHECK ("catalog_categories"."parent_id" is distinct from "catalog_categories"."id");--> statement-breakpoint
ALTER TABLE "emporium_products" ADD CONSTRAINT "emporium_products_max_per_order_positive" CHECK ("emporium_products"."max_per_order" is null or "emporium_products"."max_per_order" > 0);--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- Migração de dados. Nenhuma linha é removida: o conteúdo do segmento anterior
-- é arquivado e o catálogo do empório é convertido para o novo formato.
-- ---------------------------------------------------------------------------
UPDATE "admin_users" SET "role" = 'owner';--> statement-breakpoint
INSERT INTO "site_content" ("key", "data")
SELECT 'arquivo-refeicoes-0008', jsonb_build_object(
	'arquivadoEm', now(),
	'publicado', (SELECT "data" FROM "site_content" WHERE "key" = 'published'),
	'configuracoes', (SELECT jsonb_object_agg("key", "data") FROM "site_settings"),
	'banners', (SELECT jsonb_agg(to_jsonb(b)) FROM "site_banners" b),
	'categorias', (SELECT jsonb_agg(to_jsonb(c)) FROM "catalog_categories" c)
)
ON CONFLICT ("key") DO NOTHING;--> statement-breakpoint
UPDATE "catalog_categories" SET
	"description" = COALESCE("data"->>'description', ''),
	"image" = COALESCE("data"->>'image', ''),
	"seo_title" = COALESCE("data"->>'seoTitle', ''),
	"seo_description" = COALESCE("data"->>'seoDescription', ''),
	"seo_text" = COALESCE("data"->>'seoText', '');--> statement-breakpoint
-- As categorias existentes pertenciam às refeições; as usadas pelo empório são reativadas a seguir.
UPDATE "catalog_categories" SET "active" = false, "show_in_menu" = false, "archived_at" = now();--> statement-breakpoint
INSERT INTO "catalog_categories" ("id", "slug", "name", "active", "show_in_menu", "featured", "sort_order")
SELECT 'cat-' || g.slug, g.slug, g.name, true, true, true, row_number() OVER (ORDER BY g.name)
FROM (
	SELECT slug, min(name) AS name FROM (
		SELECT btrim("category") AS name,
			btrim(regexp_replace(lower(translate(btrim("category"),
				'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
				'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')), '[^a-z0-9]+', '-', 'g'), '-') AS slug
		FROM "emporium_products"
	) raw WHERE slug <> '' GROUP BY slug
) g
ON CONFLICT ("slug") DO UPDATE SET "active" = true, "show_in_menu" = true, "archived_at" = NULL, "name" = excluded."name";--> statement-breakpoint
UPDATE "emporium_products" p SET
	"category_id" = c."id",
	"search_text" = lower(translate(p."name" || ' ' || p."category" || ' ' || p."short_description",
		'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
		'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn'))
FROM "catalog_categories" c
WHERE c."slug" = btrim(regexp_replace(lower(translate(btrim(p."category"),
	'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
	'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')), '[^a-z0-9]+', '-', 'g'), '-');--> statement-breakpoint
-- Todo produto passa a vender por uma variação; preço e estoque são levados para a variação padrão.
INSERT INTO "product_variants" ("product_id", "price_cents", "stock_on_hand", "min_stock")
SELECT p."id", p."price_cents", GREATEST(p."stock", 0), 5 FROM "emporium_products" p
WHERE NOT EXISTS (SELECT 1 FROM "product_variants" v WHERE v."product_id" = p."id");--> statement-breakpoint
INSERT INTO "inventory_movements" ("variant_id", "type", "quantity", "balance_after", "reason", "event_key")
SELECT v."id", 'ajuste', v."stock_on_hand", v."stock_on_hand", 'Saldo inicial trazido do cadastro anterior', 'migracao-0008:' || v."id"
FROM "product_variants" v
WHERE v."stock_on_hand" > 0
ON CONFLICT ("event_key") DO NOTHING;--> statement-breakpoint
-- Popularidade inicial a partir dos pedidos pagos já existentes.
UPDATE "emporium_products" p SET "sold_count" = s.qty
FROM (
	SELECT substring(line->>'productId' FROM 10) AS product_id, sum((line->>'qty')::integer)::integer AS qty
	FROM "shop_orders" o, jsonb_array_elements(CASE WHEN jsonb_typeof(o."items") = 'array' THEN o."items" ELSE '[]'::jsonb END) line
	WHERE o."payment_status" = 'paid' AND o."status" <> 'cancelado' AND line->>'productId' LIKE 'emporium:%'
	GROUP BY 1
) s
WHERE p."id"::text = s.product_id;--> statement-breakpoint
-- Favoritos do empório usavam um prefixo para não colidir com os ids das refeições.
UPDATE "customer_favorites" f SET "product_id" = substring(f."product_id" FROM 10)
WHERE f."product_id" LIKE 'emporium:%' AND NOT EXISTS (
	SELECT 1 FROM "customer_favorites" o WHERE o."user_id" = f."user_id" AND o."product_id" = substring(f."product_id" FROM 10));--> statement-breakpoint
INSERT INTO "delivery_regions" ("name", "city", "state", "cep_start", "cep_end", "fee_cents")
SELECT 'Manaus', 'Manaus', 'AM', '69000000', '69099999', 1500
WHERE NOT EXISTS (SELECT 1 FROM "delivery_regions");--> statement-breakpoint
-- A loja já operava com dois dias completos de antecedência: o prazo é mantido e passa a ser editável.
INSERT INTO "site_settings" ("key", "data")
SELECT 'logistics', '{"deliveryEnabled": true, "pickupEnabled": true, "leadDays": 3, "scheduleDays": 45, "dailyOrders": 80, "closedWeekdays": [], "pickupAddress": "", "pickupInstructions": "", "windows": [{"id": "manha", "label": "Manhã", "hours": "", "active": true}, {"id": "tarde", "label": "Tarde", "hours": "", "active": true}, {"id": "noite", "label": "Noite", "hours": "", "active": true}]}'::jsonb
WHERE EXISTS (SELECT 1 FROM "site_settings" WHERE "key" = 'home') OR EXISTS (SELECT 1 FROM "shop_orders")
ON CONFLICT ("key") DO NOTHING;--> statement-breakpoint
DO $$
DECLARE
	meal constant text := 'refei[cç][aãoõ]|marmita|card[aá]pio|assinatura|low ?carb|nutricion|\mplanos?\M|/objetivo|/kit/|/cardapio|/categoria/';
	home jsonb := (SELECT "data" FROM "site_settings" WHERE "key" = 'home');
	inst jsonb := (SELECT "data" FROM "site_settings" WHERE "key" = 'institutional');
	look jsonb := (SELECT "data" FROM "site_settings" WHERE "key" = 'appearance');
	field text;
	on_by_default boolean;
BEGIN
	IF home IS NOT NULL THEN
		FOREACH field IN ARRAY ARRAY['benefits', 'howItWorks', 'testimonials', 'faq'] LOOP
			IF jsonb_typeof(home->field) = 'array' THEN
				home := jsonb_set(home, ARRAY[field], COALESCE(
					(SELECT jsonb_agg(item ORDER BY n) FROM jsonb_array_elements(home->field) WITH ORDINALITY t(item, n) WHERE item::text !~* meal),
					'[]'::jsonb));
			END IF;
		END LOOP;
		IF (home->'hero')::text ~* meal THEN
			home := jsonb_set(home, '{hero}', (home->'hero') || jsonb_build_object(
				'title', 'Sabores escolhidos para a sua mesa.',
				'subtitle', 'Um empório com produtos selecionados para o dia a dia e para presentear.',
				'image', '',
				'ctaText', 'Ver produtos', 'ctaLink', '/produtos',
				'ctaSecondaryText', '', 'ctaSecondaryLink', ''));
		END IF;
		IF (home->'promoBar')::text ~* meal THEN
			home := jsonb_set(home, '{promoBar}', '{"active": false, "text": "", "link": ""}'::jsonb);
		END IF;
		IF (home->'midBanner')::text ~* meal THEN
			home := jsonb_set(home, '{midBanner}', '{"active": false, "title": "", "subtitle": "", "image": "", "ctaText": "", "ctaLink": ""}'::jsonb);
		END IF;
		IF (home->'aboutShort')::text ~* meal THEN
			home := jsonb_set(home, '{aboutShort}', '{"title": "", "text": "", "image": ""}'::jsonb);
		END IF;
		IF home->>'seoTitle' ~* meal THEN home := jsonb_set(home, '{seoTitle}', '""'::jsonb); END IF;
		IF home->>'seoDescription' ~* meal THEN home := jsonb_set(home, '{seoDescription}', '""'::jsonb); END IF;
		UPDATE "site_settings" SET "data" = home, "updated_at" = now() WHERE "key" = 'home';
	END IF;
	-- Privacidade e termos são textos jurídicos: não são alterados aqui, apenas sinalizados no painel.
	IF inst IS NOT NULL THEN
		FOREACH field IN ARRAY ARRAY['about', 'howItWorks', 'deliveryArea', 'paymentMethods'] LOOP
			IF inst->>field ~* meal THEN inst := jsonb_set(inst, ARRAY[field], '""'::jsonb); END IF;
		END LOOP;
		UPDATE "site_settings" SET "data" = inst, "updated_at" = now() WHERE "key" = 'institutional';
	END IF;
	IF look->>'slogan' ~* meal THEN
		UPDATE "site_settings" SET "data" = jsonb_set(look, '{slogan}', '""'::jsonb), "updated_at" = now() WHERE "key" = 'appearance';
	END IF;
	UPDATE "site_banners" SET "active" = false, "data" = jsonb_set("data", '{active}', 'false'::jsonb)
	WHERE "location" = 'objective' OR "data"::text ~* meal;

	IF NOT EXISTS (SELECT 1 FROM "home_sections") THEN
		INSERT INTO "home_sections" ("type", "kicker", "title", "subtitle", "source", "active", "sort_order")
		SELECT s.type, s.kicker, s.title, s.subtitle, s.source,
			COALESCE((SELECT (old->>'active')::boolean FROM jsonb_array_elements(COALESCE(home->'sections', '[]'::jsonb)) old WHERE old->>'key' = s.old_key LIMIT 1), true),
			s.n
		FROM (VALUES
			(1, 'hero', 'hero', '', '', '', NULL),
			(2, 'benefits', 'benefits', '', '', '', NULL),
			(3, 'categories', 'categories', 'Categorias', 'Compre por categoria', '', NULL),
			(4, 'products', 'featured', 'Seleção do empório', 'Produtos em destaque', '', 'featured'),
			(5, 'products', '', 'Acabou de chegar', 'Novidades', '', 'new'),
			(6, 'banner', 'midBanner', '', '', '', NULL),
			(7, 'products', '', 'Aproveite', 'Ofertas', '', 'promo'),
			(8, 'products', '', 'Preferidos', 'Mais vendidos', '', 'bestsellers'),
			(9, 'brands', '', 'Marcas', 'Marcas que trabalhamos', '', NULL),
			(10, 'howItWorks', 'howItWorks', 'Como funciona', 'Simples do começo ao fim', '', NULL),
			(11, 'delivery', '', 'Entrega e retirada', 'Receba em casa ou retire na loja', '', NULL),
			(12, 'testimonials', 'testimonials', 'Depoimentos', 'Quem compra, conta', '', NULL),
			(13, 'about', 'about', 'Sobre a marca', '', '', NULL),
			(14, 'faq', 'faq', 'Dúvidas', 'Perguntas frequentes', '', NULL)
		) AS s(n, type, old_key, kicker, title, subtitle, source);
	END IF;
END $$;
