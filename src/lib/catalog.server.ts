import "@tanstack/react-start/server-only";
import { and, asc, eq, isNull, sql, type SQL } from "drizzle-orm";
import {
  attributes,
  brands,
  categories,
  categoryAttributes,
  collections,
  homeSections,
  productAttributeValues,
  productImages,
} from "@/db/schema";
import { getDatabase, hasDatabase } from "@/db/client.server";
import { normalizeText } from "@/lib/text";
import type {
  CatalogFacets,
  CatalogPage,
  CatalogQuery,
  CategoryNode,
  HomeSectionView,
  ProductCardData,
  ProductDetail,
  ProductVariantView,
} from "@/lib/catalog-types";

/* ---------------------------------- cache --------------------------------- */

const cache = new Map<string, { value: Promise<unknown>; expiresAt: number }>();
function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value as Promise<T>;
  const value = load().catch((error) => {
    cache.delete(key);
    throw error;
  });
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}
/** Toda gravação do painel chama esta função, para a loja refletir a mudança na hora. */
export const clearCatalogCache = () => cache.clear();

/* ------------------------------- fragmentos SQL ---------------------------- */

export const effectivePriceSql = sql`case
  when v.promo_price_cents is not null
   and (p.promo_starts_at is null or p.promo_starts_at <= now())
   and (p.promo_ends_at is null or p.promo_ends_at > now())
  then v.promo_price_cents else v.price_cents end`;

/** Disponível para venda. O combo vale pelo componente mais escasso. */
export const availableSql = sql`case when p.type = 'combo' then coalesce((
    select min(case when cv.active and cv.archived_at is null and cp.archived_at is null
      then (cv.stock_on_hand - cv.stock_reserved) / bi.quantity else 0 end)
    from product_bundle_items bi
    join product_variants cv on cv.id = bi.variant_id
    join emporium_products cp on cp.id = cv.product_id
    where bi.bundle_product_id = p.id), 0)
  else v.stock_on_hand - v.stock_reserved end`;

/** Uma linha por produto publicado, com a variação mais barata disponível à frente. */
const listingSql = sql`
  select p.id, p.slug, p.name, p.type, p.image, p.short_description, p.unit, p.category_id, p.brand_id,
    p.is_new, p.featured, p.sold_count, p.sort_order, p.created_at, p.search_text,
    offer.variant_id, offer.price, offer.list_price, offer.available, offer.variant_count, offer.max_price, offer.on_sale
  from emporium_products p
  join lateral (
    select x.variant_id, x.price, x.list_price, x.available,
      count(*) over ()::int as variant_count, max(x.price) over () as max_price,
      bool_or(x.price < x.list_price) over () as on_sale
    from (
      select v.id as variant_id, v.sort_order, (${effectivePriceSql})::int as price,
        v.price_cents as list_price, (${availableSql})::int as available
      from product_variants v
      where v.product_id = p.id and v.active and v.archived_at is null
    ) x
    order by (x.available > 0) desc, x.price, x.sort_order
    limit 1
  ) offer on true
  where p.active and p.archived_at is null`;

type ListingRow = {
  id: string;
  slug: string;
  name: string;
  type: "simple" | "combo";
  image: string;
  short_description: string;
  unit: string;
  brand: string | null;
  category: string | null;
  variant_id: string;
  price: number;
  list_price: number;
  max_price: number;
  on_sale: boolean;
  available: number;
  variant_count: number;
  is_new: boolean;
  featured: boolean;
  total: number;
};

const toCard = (row: ListingRow): ProductCardData => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  type: row.type,
  image: row.image,
  shortDescription: row.short_description,
  unit: row.unit,
  brand: row.brand,
  category: row.category,
  priceCents: row.price,
  listPriceCents: row.list_price,
  priceVaries: row.max_price > row.price,
  onSale: row.on_sale,
  variantCount: row.variant_count,
  variantId: row.variant_id,
  available: Math.max(0, row.available),
  isNew: row.is_new,
  featured: row.featured,
});

/* ------------------------------- categorias ------------------------------- */

export async function getCategoryTree(): Promise<CategoryNode[]> {
  if (!hasDatabase()) return [];
  return cached("categories", 15_000, async () => {
    const db = getDatabase();
    const [rows, counts] = await Promise.all([
      db
        .select()
        .from(categories)
        .where(and(eq(categories.active, true), isNull(categories.archivedAt)))
        .orderBy(asc(categories.sortOrder), asc(categories.name)),
      db.execute<{ category_id: string; product_id: string }>(sql`
        select p.category_id, p.id as product_id from emporium_products p
        where p.active and p.archived_at is null and p.category_id is not null
        union
        select pc.category_id, p.id from product_categories pc
        join emporium_products p on p.id = pc.product_id
        where p.active and p.archived_at is null`),
    ]);
    const direct = new Map<string, Set<string>>();
    for (const row of counts.rows) {
      const set = direct.get(row.category_id) ?? new Set<string>();
      set.add(row.product_id);
      direct.set(row.category_id, set);
    }
    // Uma subcategoria só aparece se toda a linha acima dela também estiver ativa.
    const build = (parentId: string | null): { node: CategoryNode; ids: Set<string> }[] =>
      rows
        .filter((row) => row.parentId === parentId)
        .map((row) => {
          const children = build(row.id);
          const ids = new Set(direct.get(row.id));
          for (const child of children) for (const id of child.ids) ids.add(id);
          return {
            ids,
            node: {
              id: row.id,
              parentId: row.parentId,
              slug: row.slug,
              name: row.name,
              description: row.description,
              image: row.image,
              icon: row.icon,
              showInMenu: row.showInMenu,
              featured: row.featured,
              productCount: ids.size,
              children: children.map((child) => child.node),
            },
          };
        });
    return build(null).map((item) => item.node);
  });
}

export function findCategoryPath(
  tree: CategoryNode[],
  match: (node: CategoryNode) => boolean,
): CategoryNode[] {
  for (const node of tree) {
    if (match(node)) return [node];
    const below = findCategoryPath(node.children, match);
    if (below.length) return [node, ...below];
  }
  return [];
}
const withDescendants = (node: CategoryNode): string[] => [
  node.id,
  ...node.children.flatMap(withDescendants),
];
const idList = (ids: string[]) =>
  sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );

export async function getCategoryPage(slug: string) {
  const path = findCategoryPath(await getCategoryTree(), (node) => node.slug === slug);
  const node = path.at(-1);
  if (!node) return null;
  const [row] = await getDatabase()
    .select({
      seoTitle: categories.seoTitle,
      seoDescription: categories.seoDescription,
      seoText: categories.seoText,
    })
    .from(categories)
    .where(eq(categories.id, node.id));
  return {
    category: node,
    breadcrumbs: path.map(({ name, slug: itemSlug }) => ({ name, slug: itemSlug })),
    ...row,
  };
}

/* --------------------------------- listagem -------------------------------- */

async function buildConditions(query: CatalogQuery) {
  const base: SQL[] = [];
  const filters: SQL[] = [];
  let categoryPath: CategoryNode[] = [];
  if (query.ids) base.push(query.ids.length ? sql`l.id in (${idList(query.ids)})` : sql`false`);
  if (query.categoria) {
    categoryPath = findCategoryPath(
      await getCategoryTree(),
      (node) => node.slug === query.categoria,
    );
    const node = categoryPath.at(-1);
    if (node) {
      const ids = idList(withDescendants(node));
      base.push(sql`(l.category_id in (${ids}) or exists (
        select 1 from product_categories pc where pc.product_id = l.id and pc.category_id in (${ids})))`);
    } else base.push(sql`false`);
  }
  if (query.colecao)
    base.push(sql`exists (select 1 from collection_products cp join collections c on c.id = cp.collection_id
      where cp.product_id = l.id and c.slug = ${query.colecao} and c.active and c.archived_at is null)`);
  for (const term of normalizeText(query.busca ?? "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 8))
    base.push(sql`l.search_text like ${`%${term.replace(/[\\%_]/g, "\\$&")}%`}`);
  if (query.oferta) base.push(sql`l.on_sale`);
  if (query.novidade) base.push(sql`l.is_new`);
  if (query.destaque) base.push(sql`l.featured`);

  if (query.marca?.length)
    filters.push(
      sql`l.brand_id in (select id from brands where slug in (${idList(query.marca)}) and active and archived_at is null)`,
    );
  if (query.min !== undefined) filters.push(sql`l.price >= ${Math.round(query.min * 100)}`);
  if (query.max !== undefined) filters.push(sql`l.price <= ${Math.round(query.max * 100)}`);
  if (query.disponivel) filters.push(sql`l.available > 0`);
  for (const [slug, values] of Object.entries(query.atributos ?? {}))
    if (values.length)
      filters.push(sql`exists (select 1 from product_attribute_values pav
        join attributes a on a.id = pav.attribute_id
        where pav.product_id = l.id and a.slug = ${slug} and a.archived_at is null and (
          pav.value_options && array[${idList(values)}]::text[]
          or pav.value_text in (${idList(values)})
          or pav.value_number::text in (${idList(values)})
          or pav.value_date::text in (${idList(values)})
          or pav.value_boolean::text in (${idList(values)})))`);
  return { base, filters, categoryPath };
}

const where = (conditions: SQL[]) =>
  conditions.length ? sql`where ${sql.join(conditions, sql` and `)}` : sql``;

export async function listProducts(query: CatalogQuery): Promise<CatalogPage> {
  const pageSize = Math.min(60, Math.max(1, query.porPagina ?? 24));
  const page = Math.max(1, query.pagina ?? 1);
  if (!hasDatabase()) return { products: [], total: 0, page, pageSize, pages: 0 };
  const { base, filters } = await buildConditions(query);
  const search = normalizeText(query.busca ?? "");
  const order = {
    "menor-preco": sql`l.price, l.name`,
    "maior-preco": sql`l.price desc, l.name`,
    novidades: sql`l.is_new desc, l.created_at desc`,
    populares: sql`l.sold_count desc, l.name`,
    relevancia: search
      ? sql`position(${search} in l.search_text) = 1 desc, position(${search} in l.search_text) = 0, l.sold_count desc, l.name`
      : query.ids
        ? sql`array_position(array[${query.ids.length ? idList(query.ids) : sql`''`}]::text[], l.id::text)`
        : sql`l.featured desc, l.sort_order, l.sold_count desc, l.name`,
  }[query.ordem ?? "relevancia"];
  const result = await getDatabase().execute<ListingRow>(sql`
    with l as (${listingSql})
    select l.*, b.name as brand, c.name as category, count(*) over ()::int as total
    from l left join brands b on b.id = l.brand_id and b.archived_at is null
    left join catalog_categories c on c.id = l.category_id
    ${where([...base, ...filters])}
    order by (l.available > 0) desc, ${order}, l.id
    limit ${pageSize} offset ${(page - 1) * pageSize}`);
  const total = result.rows[0]?.total ?? 0;
  return {
    products: result.rows.map(toCard),
    total,
    page,
    pageSize,
    pages: Math.ceil(total / pageSize),
  };
}

export async function getFacets(query: CatalogQuery): Promise<CatalogFacets> {
  if (!hasDatabase()) return { brands: [], price: null, attributes: [] };
  const { base, categoryPath } = await buildConditions(query);
  const db = getDatabase();
  const scope = sql`with l as (${listingSql}), s as (select l.* from l ${where(base)})`;
  const pathIds = categoryPath.map((node) => node.id);
  const [brandRows, priceRows, attributeRows] = await Promise.all([
    db.execute<{ slug: string; name: string; count: number }>(sql`${scope}
      select b.slug, b.name, count(*)::int as count from s join brands b on b.id = s.brand_id
      where b.active and b.archived_at is null group by b.slug, b.name order by b.name`),
    db.execute<{ min: number | null; max: number | null }>(
      sql`${scope} select min(price)::int as min, max(price)::int as max from s`,
    ),
    pathIds.length
      ? db.execute<{
          slug: string;
          name: string;
          unit: string;
          type: CatalogFacets["attributes"][number]["type"];
          options: string[];
          value: string;
          count: number;
        }>(sql`${scope}
          select a.slug, a.name, a.unit, a.type, a.options, val.value, count(distinct s.id)::int as count
          from s
          join product_attribute_values pav on pav.product_id = s.id
          join attributes a on a.id = pav.attribute_id and a.archived_at is null
          join (select attribute_id, min(sort_order) as sort_order from category_attributes
            where filterable and category_id in (${idList(pathIds)}) group by attribute_id) ca
            on ca.attribute_id = a.id
          cross join lateral unnest(coalesce(pav.value_options, array[coalesce(pav.value_text,
            pav.value_number::text, pav.value_date::text, pav.value_boolean::text)])) val(value)
          where val.value is not null and val.value <> ''
          group by a.id, ca.sort_order, val.value
          order by ca.sort_order, a.name, val.value`)
      : { rows: [] },
  ]);
  const grouped = new Map<string, CatalogFacets["attributes"][number] & { options: string[] }>();
  for (const row of attributeRows.rows) {
    const facet = grouped.get(row.slug) ?? {
      slug: row.slug,
      name: row.name,
      unit: row.unit,
      type: row.type,
      options: row.options,
      values: [],
    };
    facet.values.push({
      value: row.value,
      label: formatAttributeValue(row.type, row.value, row.unit),
      count: row.count,
    });
    grouped.set(row.slug, facet);
  }
  const price = priceRows.rows[0];
  return {
    brands: brandRows.rows,
    price:
      price?.min != null && price.max != null && price.max > price.min
        ? { minCents: price.min, maxCents: price.max }
        : null,
    attributes: [...grouped.values()].map(({ options, ...facet }) => ({
      ...facet,
      values: facet.values.sort((a, b) =>
        facet.type === "number" || facet.type === "measure"
          ? Number(a.value) - Number(b.value)
          : options.indexOf(a.value) - options.indexOf(b.value),
      ),
    })),
  };
}

export function formatAttributeValue(type: string, value: string, unit: string) {
  if (type === "boolean") return value === "true" ? "Sim" : "Não";
  if (type === "date") return value.split("-").reverse().join("/");
  // Número puro não leva ponto de milhar: ele também guarda ano, como a safra de um vinho.
  if (type === "number" || type === "measure")
    return [Number(value).toLocaleString("pt-BR", { useGrouping: type === "measure" }), unit]
      .filter(Boolean)
      .join(" ");
  return value;
}

export async function suggest(term: string) {
  const search = normalizeText(term);
  if (search.length < 2) return { products: [], categories: [], brands: [] };
  const flat = (nodes: CategoryNode[]): CategoryNode[] =>
    nodes.flatMap((node) => [node, ...flat(node.children)]);
  const [page, tree, brandRows] = await Promise.all([
    listProducts({ busca: term, porPagina: 6 }),
    getCategoryTree(),
    listBrands(),
  ]);
  return {
    products: page.products,
    categories: flat(tree)
      .filter((node) => normalizeText(node.name).includes(search))
      .slice(0, 4)
      .map(({ name, slug }) => ({ name, slug })),
    brands: brandRows
      .filter((brand) => normalizeText(brand.name).includes(search))
      .slice(0, 3)
      .map(({ name, slug }) => ({ name, slug })),
  };
}

export async function listBrands() {
  if (!hasDatabase()) return [];
  return cached("brands", 15_000, () =>
    getDatabase()
      .select({
        id: brands.id,
        name: brands.name,
        slug: brands.slug,
        logo: brands.logo,
        description: brands.description,
      })
      .from(brands)
      .where(and(eq(brands.active, true), isNull(brands.archivedAt)))
      .orderBy(asc(brands.sortOrder), asc(brands.name)),
  );
}

export async function getCollection(slug: string) {
  if (!hasDatabase()) return null;
  const [row] = await getDatabase()
    .select()
    .from(collections)
    .where(
      and(eq(collections.slug, slug), eq(collections.active, true), isNull(collections.archivedAt)),
    );
  return row
    ? { name: row.name, slug: row.slug, description: row.description, image: row.image }
    : null;
}

/* ------------------------------ página do produto -------------------------- */

async function relatedCards(
  product: { id: string; category_id: string | null; brand_id: string | null; tags: string[] },
  kind: "related" | "complementary",
) {
  const db = getDatabase();
  const manual = await db.execute<{ related_id: string }>(
    sql`select related_id from related_products where product_id = ${product.id} and kind = ${kind} order by sort_order`,
  );
  if (manual.rows.length) {
    const page = await listProducts({
      ids: manual.rows.map((row) => row.related_id),
      porPagina: 8,
    });
    if (page.products.length) return page.products;
  }
  const tags = product.tags.length
    ? sql`array[${idList(product.tags)}]::text[]`
    : sql`'{}'::text[]`;
  // Sem escolha manual: relacionados vêm da mesma categoria; complementares, de outra.
  const score =
    kind === "related"
      ? sql`(case when l.category_id = ${product.category_id} then 4 else 0 end)
          + (case when l.brand_id = ${product.brand_id} then 2 else 0 end)
          + cardinality(array(select unnest(p.tags) intersect select unnest(${tags})))`
      : sql`case when l.category_id is distinct from ${product.category_id} then
          (case when l.brand_id = ${product.brand_id} then 2 else 0 end)
          + 3 * cardinality(array(select unnest(p.tags) intersect select unnest(${tags}))) else 0 end`;
  const result = await db.execute<ListingRow>(sql`
    with l as (${listingSql}), scored as (
      select l.*, ${score} as score from l join emporium_products p on p.id = l.id where l.id <> ${product.id})
    select s.*, b.name as brand, c.name as category, 0 as total
    from scored s left join brands b on b.id = s.brand_id
    left join catalog_categories c on c.id = s.category_id
    where s.score > 0 order by (s.available > 0) desc, s.score desc, s.sold_count desc, s.id limit 4`);
  return result.rows.map(toCard);
}

export async function getProductDetail(slug: string): Promise<ProductDetail | null> {
  if (!hasDatabase()) return null;
  const db = getDatabase();
  const { rows } = await db.execute<{
    id: string;
    slug: string;
    name: string;
    type: "simple" | "combo";
    category_id: string | null;
    brand_id: string | null;
    short_description: string;
    description: string;
    image: string;
    unit: string;
    max_per_order: number | null;
    dimensions: string;
    manufacturer: string;
    origin_country: string;
    ingredients: string;
    allergens: string;
    shelf_life: string;
    storage: string;
    additional_info: string;
    tags: string[];
    is_new: boolean;
    featured: boolean;
    seo_title: string;
    seo_description: string;
    seo_image: string;
    brand_name: string | null;
    brand_slug: string | null;
  }>(sql`select p.*, b.name as brand_name, b.slug as brand_slug from emporium_products p
    left join brands b on b.id = p.brand_id and b.active and b.archived_at is null
    where p.slug = ${slug} and p.active and p.archived_at is null`);
  const product = rows[0];
  if (!product) return null;

  const [variantRows, images, attributeRows, bundle, related, complementary, tree] =
    await Promise.all([
      db.execute<{
        id: string;
        name: string;
        sku: string | null;
        image: string;
        price: number;
        list_price: number;
        available: number;
        weight_g: number | null;
        volume_ml: number | null;
      }>(sql`select v.id, v.name, v.sku, v.image, (${effectivePriceSql})::int as price,
          v.price_cents as list_price, (${availableSql})::int as available, v.weight_g, v.volume_ml
        from product_variants v join emporium_products p on p.id = v.product_id
        where p.id = ${product.id} and v.active and v.archived_at is null
        order by v.sort_order, v.created_at`),
      db
        .select({ url: productImages.url, alt: productImages.alt })
        .from(productImages)
        .where(eq(productImages.productId, product.id))
        .orderBy(asc(productImages.sortOrder)),
      db
        .select({
          id: attributes.id,
          name: attributes.name,
          type: attributes.type,
          unit: attributes.unit,
          value: productAttributeValues,
        })
        .from(productAttributeValues)
        .innerJoin(attributes, eq(attributes.id, productAttributeValues.attributeId))
        .where(and(eq(productAttributeValues.productId, product.id), isNull(attributes.archivedAt)))
        .orderBy(asc(attributes.name)),
      product.type === "combo"
        ? db.execute<{ name: string; slug: string; quantity: number }>(sql`
            select cp.name || case when cv.name <> '' then ' · ' || cv.name else '' end as name, cp.slug, bi.quantity
            from product_bundle_items bi join product_variants cv on cv.id = bi.variant_id
            join emporium_products cp on cp.id = cv.product_id
            where bi.bundle_product_id = ${product.id} order by bi.sort_order`)
        : { rows: [] },
      relatedCards(product, "related"),
      relatedCards(product, "complementary"),
      getCategoryTree(),
    ]);
  if (!variantRows.rows.length) return null;

  const path = findCategoryPath(tree, (node) => node.id === product.category_id);
  // Um atributo só some da página se a categoria pedir explicitamente para ocultá-lo.
  const hidden = path.length
    ? new Set(
        (
          await db
            .select({ id: categoryAttributes.attributeId })
            .from(categoryAttributes)
            .where(
              and(
                sql`${categoryAttributes.categoryId} in (${idList(path.map((node) => node.id))})`,
                eq(categoryAttributes.showOnProduct, false),
              ),
            )
        ).map((row) => row.id),
      )
    : new Set<string>();

  const details = [
    ...attributeRows
      .filter((row) => !hidden.has(row.id))
      .map(({ name, type, unit, value }) => ({
        label: name,
        value: value.valueOptions?.length
          ? value.valueOptions.join(", ")
          : formatAttributeValue(
              type,
              String(
                value.valueText ?? value.valueNumber ?? value.valueDate ?? value.valueBoolean ?? "",
              ),
              unit,
            ),
      })),
    { label: "Fabricante", value: product.manufacturer },
    { label: "País de origem", value: product.origin_country },
    { label: "Dimensões", value: product.dimensions },
    { label: "Ingredientes", value: product.ingredients },
    { label: "Alergênicos", value: product.allergens },
    { label: "Validade", value: product.shelf_life },
    { label: "Conservação", value: product.storage },
    { label: "Informações adicionais", value: product.additional_info },
  ].filter((item) => item.value.trim());

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    type: product.type,
    image: product.image,
    images: [{ url: product.image, alt: product.name }, ...images].filter((item) => item.url),
    shortDescription: product.short_description,
    description: product.description,
    unit: product.unit,
    maxPerOrder: product.max_per_order,
    isNew: product.is_new,
    featured: product.featured,
    tags: product.tags,
    brand:
      product.brand_name && product.brand_slug
        ? { name: product.brand_name, slug: product.brand_slug }
        : null,
    breadcrumbs: path.map(({ name, slug: itemSlug }) => ({ name, slug: itemSlug })),
    details,
    variants: variantRows.rows.map((row): ProductVariantView => ({
      id: row.id,
      name: row.name,
      sku: row.sku,
      image: row.image,
      priceCents: row.price,
      listPriceCents: row.list_price,
      available: Math.max(0, row.available),
      weightG: row.weight_g,
      volumeMl: row.volume_ml,
    })),
    bundle: bundle.rows,
    seoTitle: product.seo_title,
    seoDescription: product.seo_description,
    seoImage: product.seo_image,
    related: related.filter((card) => !complementary.some((other) => other.id === card.id)),
    complementary,
  };
}

/* ------------------------------- página inicial ---------------------------- */

async function sectionProducts(section: typeof homeSections.$inferSelect) {
  const limit = { porPagina: section.itemLimit };
  const none = { products: [] as ProductCardData[], link: null as string | null };
  const load = async (query: CatalogQuery, link: string | null) => ({
    products: (await listProducts({ ...query, ...limit })).products,
    link,
  });
  switch (section.source) {
    case "featured":
      return load({ destaque: true }, "/produtos");
    case "new":
      return load({ novidade: true, ordem: "novidades" }, "/produtos?ordem=novidades");
    case "promo":
      return load({ oferta: true }, "/produtos?oferta=true");
    case "bestsellers": {
      const { rows } = await getDatabase().execute<{ id: string }>(
        sql`select id from emporium_products where active and archived_at is null and sold_count > 0
          order by sold_count desc, name limit ${section.itemLimit}`,
      );
      return rows.length
        ? load({ ids: rows.map((row) => row.id) }, "/produtos?ordem=populares")
        : none;
    }
    case "category": {
      const node = findCategoryPath(
        await getCategoryTree(),
        (item) => item.id === section.sourceId,
      ).at(-1);
      return node ? load({ categoria: node.slug }, `/categoria/${node.slug}`) : none;
    }
    case "brand": {
      const brand = (await listBrands()).find((item) => item.id === section.sourceId);
      return brand ? load({ marca: [brand.slug] }, `/produtos?marca=${brand.slug}`) : none;
    }
    case "collection": {
      if (!section.sourceId) return none;
      const [row] = await getDatabase()
        .select({ slug: collections.slug })
        .from(collections)
        .where(eq(collections.id, section.sourceId));
      return row ? load({ colecao: row.slug }, `/colecao/${row.slug}`) : none;
    }
    case "manual":
      return section.itemIds.length ? load({ ids: section.itemIds }, null) : none;
    default:
      return none;
  }
}

export async function getHomeSections(): Promise<HomeSectionView[]> {
  if (!hasDatabase()) return [];
  return cached("home", 15_000, async () => {
    const rows = await getDatabase()
      .select()
      .from(homeSections)
      .where(eq(homeSections.active, true))
      .orderBy(asc(homeSections.sortOrder));
    return Promise.all(
      rows.map(async (section): Promise<HomeSectionView> => {
        const view: HomeSectionView = {
          id: section.id,
          type: section.type,
          kicker: section.kicker,
          title: section.title,
          subtitle: section.subtitle,
          products: [],
          categories: [],
          brands: [],
          link: null,
        };
        if (section.type === "products") Object.assign(view, await sectionProducts(section));
        if (section.type === "categories") {
          const tree = await getCategoryTree();
          const flat = (nodes: CategoryNode[]): CategoryNode[] =>
            nodes.flatMap((node) => [node, ...flat(node.children)]);
          const all = flat(tree);
          view.categories = (
            section.itemIds.length
              ? section.itemIds.flatMap((id) => all.find((node) => node.id === id) ?? [])
              : all.filter((node) => node.featured)
          )
            .slice(0, section.itemLimit)
            .map((node) => ({ ...node, children: [] }));
        }
        if (section.type === "brands")
          view.brands = (await listBrands())
            .filter((brand) => !section.itemIds.length || section.itemIds.includes(brand.id))
            .slice(0, section.itemLimit);
        return view;
      }),
    );
  });
}

export async function listSitemapEntries() {
  if (!hasDatabase()) return { products: [], categories: [], collections: [] };
  const db = getDatabase();
  const flat = (nodes: CategoryNode[]): CategoryNode[] =>
    nodes.flatMap((node) => [node, ...flat(node.children)]);
  const [productRows, tree, collectionRows] = await Promise.all([
    db.execute<{ slug: string; updated_at: Date }>(sql`
      select slug, updated_at from emporium_products where active and archived_at is null
      order by updated_at desc limit 45000`),
    getCategoryTree(),
    db
      .select({ slug: collections.slug })
      .from(collections)
      .where(and(eq(collections.active, true), isNull(collections.archivedAt))),
  ]);
  return {
    products: productRows.rows.map((row) => ({
      slug: row.slug,
      updatedAt: new Date(row.updated_at).toISOString(),
    })),
    categories: flat(tree).map((node) => node.slug),
    collections: collectionRows.map((row) => row.slug),
  };
}
