-- Volta os dados ao formato que a versão anterior da loja lê, sem apagar nada.
-- Rode com scripts/rollback-0008.mjs, depois de um backup e com a loja fora do ar.
-- As tabelas novas continuam no banco: a versão anterior apenas as ignora.
--
-- O que a versão anterior não sabe vender fica desativado: combos e produtos com
-- mais de uma variação, porque ela só conhece um preço e um estoque por produto.

-- 1. Guarda o conteúdo do empório antes de trocar.
INSERT INTO "site_content" ("key", "data")
SELECT 'arquivo-emporio-antes-de-voltar', jsonb_build_object(
	'arquivadoEm', now(),
	'configuracoes', (SELECT jsonb_object_agg("key", "data") FROM "site_settings"),
	'banners', (SELECT jsonb_agg(to_jsonb(b)) FROM "site_banners" b),
	'categorias', (SELECT jsonb_agg(to_jsonb(c)) FROM "catalog_categories" c),
	'produtosAtivos', (SELECT jsonb_agg(p."id") FROM "emporium_products" p WHERE p."active")
)
ON CONFLICT ("key") DO NOTHING;

-- 2. Preço, estoque e categoria voltam para o cadastro do produto.
WITH v AS (
	SELECT "product_id", count(*) AS total, min("price_cents") AS price,
		sum("stock_on_hand" - "stock_reserved")::integer AS stock
	FROM "product_variants" WHERE "archived_at" IS NULL AND "active" GROUP BY "product_id"
)
UPDATE "emporium_products" p SET
	"price_cents" = COALESCE(v.price, p."price_cents"),
	"stock" = GREATEST(COALESCE(v.stock, 0), 0),
	"category" = COALESCE((SELECT c."name" FROM "catalog_categories" c WHERE c."id" = p."category_id"), NULLIF(p."category", ''), 'Outros'),
	"active" = p."active" AND p."archived_at" IS NULL AND p."type" = 'simple' AND COALESCE(v.total, 0) = 1,
	"updated_at" = now()
FROM "emporium_products" base LEFT JOIN v ON v."product_id" = base."id"
WHERE base."id" = p."id";

-- 3. Textos, aparência, banners e categorias de antes da migração.
UPDATE "site_settings" s SET "data" = old.value, "updated_at" = now()
FROM "site_content" a, jsonb_each(a."data"->'configuracoes') old
WHERE a."key" = 'arquivo-refeicoes-0008' AND old.key = s."key";

UPDATE "site_banners" SET "active" = false, "data" = jsonb_set("data", '{active}', 'false'::jsonb);
UPDATE "site_banners" b SET "active" = (old->>'active')::boolean, "data" = old->'data'
FROM "site_content" a, jsonb_array_elements(COALESCE(NULLIF(a."data"->'banners', 'null'::jsonb), '[]'::jsonb)) old
WHERE a."key" = 'arquivo-refeicoes-0008' AND old->>'id' = b."id"::text;

-- A versão anterior lê a categoria inteira da coluna "data"; as criadas no empório ganham uma cópia desativada.
UPDATE "catalog_categories" SET "active" = false, "data" = jsonb_build_object(
	'id', "id", 'slug', "slug", 'name', "name", 'description', "description",
	'image', "image", 'order', "sort_order", 'active', false);
UPDATE "catalog_categories" c SET
	"active" = (old->>'active')::boolean, "name" = old->>'name', "slug" = old->>'slug',
	"sort_order" = (old->>'sort_order')::integer, "data" = old->'data'
FROM "site_content" a, jsonb_array_elements(COALESCE(NULLIF(a."data"->'categorias', 'null'::jsonb), '[]'::jsonb)) old
WHERE a."key" = 'arquivo-refeicoes-0008' AND old->>'id' = c."id";

-- A versão anterior apaga e regrava categorias ao publicar; estes vínculos a impediriam.
ALTER TABLE "emporium_products" DROP CONSTRAINT IF EXISTS "emporium_products_category_id_catalog_categories_id_fk";
ALTER TABLE "product_categories" DROP CONSTRAINT IF EXISTS "product_categories_category_id_catalog_categories_id_fk";
ALTER TABLE "catalog_categories" DROP CONSTRAINT IF EXISTS "catalog_categories_parent_fk";

-- 4. Favoritos do empório voltam a ter o prefixo antigo.
UPDATE "customer_favorites" f SET "product_id" = 'emporium:' || f."product_id"
WHERE EXISTS (SELECT 1 FROM "emporium_products" p WHERE p."id"::text = f."product_id")
	AND NOT EXISTS (SELECT 1 FROM "customer_favorites" o
		WHERE o."user_id" = f."user_id" AND o."product_id" = 'emporium:' || f."product_id");

-- 5. Situações novas viram as equivalentes antigas; o histórico guarda a original.
CREATE TEMP TABLE "situacoes" ("nova" text PRIMARY KEY, "antiga" text NOT NULL) ON COMMIT DROP;
INSERT INTO "situacoes" VALUES
	('em-separacao', 'em-preparacao'), ('embalado', 'pronto'), ('pronto-retirada', 'pronto'),
	('enviado', 'saiu-para-entrega'), ('retirado', 'entregue'), ('devolvido', 'entregue');
INSERT INTO "order_status_history" ("id", "order_id", "status", "note", "actor_type")
SELECT gen_random_uuid(), o."id", s."antiga", 'Volta à versão anterior. Situação no empório: ' || o."status", 'system'
FROM "shop_orders" o JOIN "situacoes" s ON s."nova" = o."status";
UPDATE "shop_orders" o SET "status" = s."antiga", "updated_at" = now() FROM "situacoes" s WHERE s."nova" = o."status";
