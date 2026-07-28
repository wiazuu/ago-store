CREATE TABLE "catalog_categories" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"data" jsonb NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_kits" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"price_cents" integer DEFAULT 0 NOT NULL,
	"data" jsonb NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_objectives" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"data" jsonb NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_products" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"category_id" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"price_cents" integer DEFAULT 0 NOT NULL,
	"data" jsonb NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_banners" (
	"id" text PRIMARY KEY NOT NULL,
	"location" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"data" jsonb NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_coupons" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"data" jsonb NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"data" jsonb NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "catalog_categories" ADD CONSTRAINT "catalog_categories_updated_by_admin_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_kits" ADD CONSTRAINT "catalog_kits_updated_by_admin_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_objectives" ADD CONSTRAINT "catalog_objectives_updated_by_admin_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_products" ADD CONSTRAINT "catalog_products_updated_by_admin_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_banners" ADD CONSTRAINT "site_banners_updated_by_admin_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_coupons" ADD CONSTRAINT "site_coupons_updated_by_admin_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_updated_by_admin_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_categories_slug_unique" ON "catalog_categories" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "catalog_categories_active_order_idx" ON "catalog_categories" USING btree ("active","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_kits_slug_unique" ON "catalog_kits" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "catalog_kits_active_idx" ON "catalog_kits" USING btree ("active");--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_objectives_slug_unique" ON "catalog_objectives" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "catalog_objectives_active_order_idx" ON "catalog_objectives" USING btree ("active","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_products_slug_unique" ON "catalog_products" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "catalog_products_category_active_idx" ON "catalog_products" USING btree ("category_id","active");--> statement-breakpoint
CREATE INDEX "catalog_products_featured_idx" ON "catalog_products" USING btree ("featured");--> statement-breakpoint
CREATE INDEX "site_banners_location_active_idx" ON "site_banners" USING btree ("location","active");--> statement-breakpoint
CREATE UNIQUE INDEX "site_coupons_code_unique" ON "site_coupons" USING btree ("code");--> statement-breakpoint
CREATE INDEX "site_coupons_active_idx" ON "site_coupons" USING btree ("active");--> statement-breakpoint
INSERT INTO "catalog_categories" ("id", "slug", "name", "active", "sort_order", "data")
SELECT
	item->>'id',
	COALESCE(NULLIF(item->>'slug', ''), item->>'id'),
	COALESCE(NULLIF(item->>'name', ''), item->>'id'),
	COALESCE((item->>'active')::boolean, true),
	COALESCE((item->>'order')::integer, 0),
	item
FROM "site_content", jsonb_array_elements(COALESCE("data"->'categories', '[]'::jsonb)) item
WHERE "key" = 'published' AND item ? 'id'
ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint
INSERT INTO "catalog_objectives" ("id", "slug", "name", "active", "sort_order", "data")
SELECT
	item->>'id',
	COALESCE(NULLIF(item->>'slug', ''), item->>'id'),
	COALESCE(NULLIF(item->>'name', ''), item->>'id'),
	COALESCE((item->>'active')::boolean, true),
	COALESCE((item->>'order')::integer, 0),
	item
FROM "site_content", jsonb_array_elements(COALESCE("data"->'objectives', '[]'::jsonb)) item
WHERE "key" = 'published' AND item ? 'id'
ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint
INSERT INTO "catalog_products" ("id", "slug", "name", "category_id", "active", "featured", "price_cents", "data")
SELECT
	item->>'id',
	COALESCE(NULLIF(item->>'slug', ''), item->>'id'),
	COALESCE(NULLIF(item->>'name', ''), item->>'id'),
	COALESCE(item->>'categoryId', ''),
	COALESCE((item->>'active')::boolean, true),
	COALESCE((item->>'featured')::boolean, false),
	COALESCE(ROUND((item->>'price')::numeric * 100)::integer, 0),
	item
FROM "site_content", jsonb_array_elements(COALESCE("data"->'products', '[]'::jsonb)) item
WHERE "key" = 'published' AND item ? 'id'
ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint
INSERT INTO "catalog_kits" ("id", "slug", "name", "active", "price_cents", "data")
SELECT
	item->>'id',
	COALESCE(NULLIF(item->>'slug', ''), item->>'id'),
	COALESCE(NULLIF(item->>'name', ''), item->>'id'),
	COALESCE((item->>'active')::boolean, true),
	COALESCE(ROUND((item->>'price')::numeric * 100)::integer, 0),
	item
FROM "site_content", jsonb_array_elements(COALESCE("data"->'kits', '[]'::jsonb)) item
WHERE "key" = 'published' AND item ? 'id'
ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint
INSERT INTO "site_banners" ("id", "location", "active", "sort_order", "data")
SELECT
	item->>'id',
	COALESCE(item->>'location', 'home-hero'),
	COALESCE((item->>'active')::boolean, true),
	COALESCE((item->>'order')::integer, 0),
	item
FROM "site_content", jsonb_array_elements(COALESCE("data"->'banners', '[]'::jsonb)) item
WHERE "key" = 'published' AND item ? 'id'
ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint
INSERT INTO "site_coupons" ("id", "code", "active", "data")
SELECT
	item->>'id',
	UPPER(COALESCE(NULLIF(item->>'code', ''), item->>'id')),
	COALESCE((item->>'active')::boolean, true),
	item
FROM "site_content", jsonb_array_elements(COALESCE("data"->'coupons', '[]'::jsonb)) item
WHERE "key" = 'published' AND item ? 'id'
ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "data")
SELECT setting.key, setting.value
FROM "site_content",
LATERAL jsonb_each(
	jsonb_build_object(
		'home', "data"->'home',
		'institutional', "data"->'institutional',
		'appearance', "data"->'appearance',
		'legacy_orders', COALESCE("data"->'orders', '[]'::jsonb)
	)
) setting
WHERE "site_content"."key" = 'published' AND setting.value IS NOT NULL
ON CONFLICT ("key") DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "data")
VALUES ('catalog_storage', '{"normalized":true}'::jsonb)
ON CONFLICT ("key") DO NOTHING;
