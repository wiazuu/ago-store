import "@tanstack/react-start/server-only";
import { and, asc, eq, inArray, isNull, notInArray, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import {
  attributes,
  brands,
  categories,
  categoryAttributes,
  collectionProducts,
  collections,
  productAttributeValues,
  productBundleItems,
  productCategories,
  productImages,
  productVariants,
  products,
  relatedProducts,
} from "@/db/schema";
import { getDatabase, type Transaction } from "@/db/client.server";
import { availableSql, effectivePriceSql } from "@/lib/catalog.server";
import { moveStock } from "@/lib/inventory.server";
import { normalizeText, slugify } from "@/lib/text";

export class AdminError extends Error {}

const text = (max: number) => z.string().trim().max(max).default("");
const imageUrl = z
  .string()
  .trim()
  .max(2000)
  .default("")
  .refine(
    (value) => !value || /^(https:\/\/|\/)/.test(value),
    "Use uma imagem enviada ou https://",
  );
const slug = z
  .string()
  .trim()
  .max(140)
  .default("")
  .transform((value) => slugify(value));
const uuid = z.string().uuid();
const slugFor = (input: { slug: string; name: string }) => {
  const value = input.slug || slugify(input.name);
  if (!value) throw new AdminError("Informe um nome com letras ou números.");
  return value;
};

/* ------------------------------- categorias ------------------------------- */

export const categorySchema = z.object({
  id: z.string().max(80).optional(),
  parentId: z.string().max(80).nullable().default(null),
  name: z.string().trim().min(2).max(80),
  slug,
  description: text(500),
  image: imageUrl,
  icon: text(40),
  active: z.boolean().default(true),
  showInMenu: z.boolean().default(true),
  featured: z.boolean().default(false),
  seoTitle: text(120),
  seoDescription: text(300),
  seoText: text(5000),
  attributes: z
    .array(
      z.object({
        attributeId: uuid,
        required: z.boolean(),
        showOnProduct: z.boolean(),
        filterable: z.boolean(),
      }),
    )
    .max(60)
    .default([]),
});

async function lockCategories(tx: Transaction) {
  // Duas mudanças simultâneas de categoria-pai poderiam formar um ciclo juntas.
  await tx.execute(sql`lock table catalog_categories in share row exclusive mode`);
  const rows = await tx
    .select({
      id: categories.id,
      parentId: categories.parentId,
      name: categories.name,
      archivedAt: categories.archivedAt,
    })
    .from(categories);
  return new Map(rows.map((row) => [row.id, row]));
}

export async function saveCategory(
  tx: Transaction,
  input: z.infer<typeof categorySchema>,
  actorId: string,
) {
  const all = await lockCategories(tx);
  if (input.id && !all.has(input.id)) throw new AdminError("Categoria não encontrada.");
  for (let cursor = input.parentId, hops = 0; cursor; hops++) {
    const parent = all.get(cursor);
    if (!parent || parent.archivedAt) throw new AdminError("A categoria-mãe não existe mais.");
    if (cursor === input.id || hops > 50)
      throw new AdminError("Uma categoria não pode ficar dentro dela mesma.");
    cursor = parent.parentId;
  }
  const { attributes: links, id, ...fields } = input;
  const values = { ...fields, slug: slugFor(input), updatedBy: actorId, updatedAt: new Date() };
  let saved: typeof categories.$inferSelect;
  if (id)
    [saved] = await tx.update(categories).set(values).where(eq(categories.id, id)).returning();
  else {
    const [{ next }] = await tx
      .select({ next: sql<number>`coalesce(max(${categories.sortOrder}), 0)::int + 1` })
      .from(categories)
      .where(
        input.parentId ? eq(categories.parentId, input.parentId) : isNull(categories.parentId),
      );
    [saved] = await tx
      .insert(categories)
      .values({ id: crypto.randomUUID(), ...values, sortOrder: next })
      .returning();
  }
  await tx.delete(categoryAttributes).where(eq(categoryAttributes.categoryId, saved.id));
  if (links.length)
    await tx
      .insert(categoryAttributes)
      .values(links.map((link, sortOrder) => ({ ...link, categoryId: saved.id, sortOrder })));
  await refreshSearchText(tx, sql`p.category_id = ${saved.id}`);
  return saved;
}

export const categoryOrderSchema = z.object({ ids: z.array(z.string().max(80)).min(1).max(500) });
export async function reorderCategories(tx: Transaction, ids: string[]) {
  for (const [index, id] of ids.entries())
    await tx
      .update(categories)
      .set({ sortOrder: index + 1 })
      .where(eq(categories.id, id));
}

export const categoryArchiveSchema = z.object({
  id: z.string().max(80),
  moveProductsTo: z.string().max(80).nullable().default(null),
});
export async function archiveCategory(
  tx: Transaction,
  input: z.infer<typeof categoryArchiveSchema>,
) {
  const all = await lockCategories(tx);
  const target = input.moveProductsTo;
  if (!all.has(input.id)) throw new AdminError("Categoria não encontrada.");
  if ([...all.values()].some((row) => row.parentId === input.id && !row.archivedAt))
    throw new AdminError("Mova ou arquive as subcategorias antes desta categoria.");
  if (target) {
    const destination = all.get(target);
    if (!destination || destination.archivedAt || target === input.id)
      throw new AdminError("Escolha outra categoria para receber os produtos.");
    await tx.update(products).set({ categoryId: target }).where(eq(products.categoryId, input.id));
    await tx.execute(sql`insert into product_categories (product_id, category_id)
      select product_id, ${target} from product_categories where category_id = ${input.id}
      on conflict do nothing`);
    await tx.delete(productCategories).where(eq(productCategories.categoryId, input.id));
    await refreshSearchText(tx, sql`p.category_id = ${target}`);
  }
  await tx
    .update(categories)
    .set({ archivedAt: new Date(), active: false })
    .where(eq(categories.id, input.id));
}

export async function restoreCategory(tx: Transaction, id: string) {
  const all = await lockCategories(tx);
  const row = all.get(id);
  if (!row) throw new AdminError("Categoria não encontrada.");
  const parent = row.parentId ? all.get(row.parentId) : null;
  await tx
    .update(categories)
    .set({ archivedAt: null, active: true, ...(parent?.archivedAt ? { parentId: null } : {}) })
    .where(eq(categories.id, id));
}

export async function listAdminCategories() {
  const db = getDatabase();
  const [rows, links, counts] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.name)),
    db.select().from(categoryAttributes).orderBy(asc(categoryAttributes.sortOrder)),
    // "total" soma as subcategorias; "count" conta só o que está ligado à própria categoria.
    db.execute<{ category_id: string; count: number; total: number }>(sql`
      with recursive up as (
        select id as origin, id, parent_id from catalog_categories
        union all select up.origin, c.id, c.parent_id from catalog_categories c join up on c.id = up.parent_id),
      owned as (
        select category_id, id as product_id from emporium_products where archived_at is null and category_id is not null
        union select pc.category_id, pc.product_id from product_categories pc
        join emporium_products p on p.id = pc.product_id and p.archived_at is null)
      select up.id as category_id, count(distinct o.product_id)::int as total,
        (count(distinct o.product_id) filter (where up.origin = up.id))::int as count
      from owned o join up on up.origin = o.category_id group by 1`),
  ]);
  const countBy = new Map(counts.rows.map((row) => [row.category_id, row]));
  return rows.map(({ data: _data, ...row }) => ({
    ...row,
    productCount: countBy.get(row.id)?.count ?? 0,
    totalCount: countBy.get(row.id)?.total ?? 0,
    attributes: links.filter((link) => link.categoryId === row.id),
  }));
}

/* --------------------------- marcas e coleções ----------------------------- */

export const brandSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1).max(80),
  slug,
  description: text(1000),
  logo: imageUrl,
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(9999).default(0),
});
export async function saveBrand(tx: Transaction, input: z.infer<typeof brandSchema>) {
  const values = { ...input, slug: slugFor(input), updatedAt: new Date() };
  const [row] = input.id
    ? await tx.update(brands).set(values).where(eq(brands.id, input.id)).returning()
    : await tx.insert(brands).values(values).returning();
  if (!row) throw new AdminError("Marca não encontrada.");
  await refreshSearchText(tx, sql`p.brand_id = ${row.id}`);
  return row;
}

export const collectionSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(2).max(80),
  slug,
  description: text(1000),
  image: imageUrl,
  active: z.boolean().default(true),
  productIds: z.array(uuid).max(500).default([]),
});
export async function saveCollection(tx: Transaction, input: z.infer<typeof collectionSchema>) {
  const { productIds, ...fields } = input;
  const values = { ...fields, slug: slugFor(input), updatedAt: new Date() };
  const [row] = input.id
    ? await tx.update(collections).set(values).where(eq(collections.id, input.id)).returning()
    : await tx.insert(collections).values(values).returning();
  if (!row) throw new AdminError("Coleção não encontrada.");
  await tx.delete(collectionProducts).where(eq(collectionProducts.collectionId, row.id));
  const ids = [...new Set(productIds)];
  if (ids.length)
    await tx
      .insert(collectionProducts)
      .values(ids.map((productId, sortOrder) => ({ collectionId: row.id, productId, sortOrder })));
  return row;
}

export async function listAdminBrands() {
  const { rows } = await getDatabase().execute<{
    id: string;
    name: string;
    slug: string;
    description: string;
    logo: string;
    active: boolean;
    sortOrder: number;
    archived: boolean;
    productCount: number;
  }>(sql`select b.id, b.name, b.slug, b.description, b.logo, b.active, b.sort_order as "sortOrder",
      b.archived_at is not null as archived,
      (select count(*)::int from emporium_products p where p.brand_id = b.id and p.archived_at is null) as "productCount"
    from brands b order by b.sort_order, b.name`);
  return rows;
}

export async function listAdminCollections() {
  const { rows } = await getDatabase().execute<{
    id: string;
    name: string;
    slug: string;
    description: string;
    image: string;
    active: boolean;
    archived: boolean;
    products: { id: string; name: string }[];
  }>(sql`select c.id, c.name, c.slug, c.description, c.image, c.active, c.archived_at is not null as archived,
      coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name) order by cp.sort_order)
        from collection_products cp join emporium_products p on p.id = cp.product_id
        where cp.collection_id = c.id and p.archived_at is null), '[]'::json) as products
    from collections c order by c.sort_order, c.name`);
  return rows;
}

/* -------------------------------- atributos -------------------------------- */

export const attributeSchema = z
  .object({
    id: uuid.optional(),
    name: z.string().trim().min(2).max(60),
    slug,
    type: z.enum(["text", "number", "select", "multiselect", "boolean", "date", "measure"]),
    unit: text(20),
    options: z
      .array(z.string().trim().min(1).max(80))
      .max(200)
      .default([])
      .transform((values) => [...new Set(values)]),
  })
  .refine((value) => !["select", "multiselect"].includes(value.type) || value.options.length, {
    message: "Cadastre ao menos uma opção.",
    path: ["options"],
  })
  .refine((value) => value.type !== "measure" || value.unit, {
    message: "Informe a unidade da medida.",
    path: ["unit"],
  });
export async function saveAttribute(tx: Transaction, input: z.infer<typeof attributeSchema>) {
  const values = { ...input, slug: slugFor(input), updatedAt: new Date() };
  if (!input.id) return (await tx.insert(attributes).values(values).returning())[0];
  const [current] = await tx.select().from(attributes).where(eq(attributes.id, input.id));
  if (!current) throw new AdminError("Atributo não encontrado.");
  if (current.type !== input.type) {
    const [used] = await tx
      .select({ id: productAttributeValues.productId })
      .from(productAttributeValues)
      .where(eq(productAttributeValues.attributeId, input.id))
      .limit(1);
    if (used)
      throw new AdminError(
        "Este atributo já está preenchido em produtos, então o tipo não pode mudar. Crie outro atributo.",
      );
  }
  return (
    await tx.update(attributes).set(values).where(eq(attributes.id, input.id)).returning()
  )[0];
}
export async function listAdminAttributes() {
  const { rows } = await getDatabase().execute<{
    id: string;
    name: string;
    slug: string;
    type: z.infer<typeof attributeSchema>["type"];
    unit: string;
    options: string[];
    archived: boolean;
    categoryCount: number;
    productCount: number;
  }>(sql`select a.id, a.name, a.slug, a.type, a.unit, a.options, a.archived_at is not null as archived,
      (select count(*)::int from category_attributes ca where ca.attribute_id = a.id) as "categoryCount",
      (select count(*)::int from product_attribute_values v where v.attribute_id = a.id) as "productCount"
    from attributes a order by a.name`);
  return rows;
}

export const archiveSchema = z.object({
  entity: z.enum(["brand", "collection", "attribute", "product"]),
  id: uuid,
  archived: z.boolean(),
});
export async function setArchived(tx: Transaction, input: z.infer<typeof archiveSchema>) {
  const archivedAt = input.archived ? new Date() : null;
  const table = {
    brand: brands,
    collection: collections,
    attribute: attributes,
    product: products,
  }[input.entity];
  const [row] = await tx
    .update(table)
    .set({ archivedAt })
    .where(eq(table.id, input.id))
    .returning({ id: table.id });
  if (!row) throw new AdminError("Registro não encontrado.");
}

/* --------------------------------- produtos -------------------------------- */

const cents = z.number().int().min(0).max(100_000_000);
const dateTime = z.string().datetime({ offset: true }).nullable().default(null);
const variantSchema = z
  .object({
    id: uuid.optional(),
    name: text(80),
    sku: text(60).transform((value) => value || null),
    barcode: text(60).transform((value) => value || null),
    priceCents: cents.min(1, "Informe o preço."),
    promoPriceCents: cents.nullable().default(null),
    costCents: cents.nullable().default(null),
    minStock: z.number().int().min(0).max(1_000_000).default(0),
    weightG: z.number().int().min(0).max(10_000_000).nullable().default(null),
    volumeMl: z.number().int().min(0).max(10_000_000).nullable().default(null),
    image: imageUrl,
    active: z.boolean().default(true),
    initialStock: z.number().int().min(0).max(1_000_000).default(0),
  })
  .refine(
    (v) =>
      v.promoPriceCents === null || (v.promoPriceCents > 0 && v.promoPriceCents < v.priceCents),
    {
      message: "O preço promocional deve ser menor que o preço de venda.",
      path: ["promoPriceCents"],
    },
  );

export const attributeValueSchema = z.union([
  z.string().max(2000),
  z.number().finite(),
  z.boolean(),
  z.array(z.string().max(80)).max(200),
]);

export const productSchema = z
  .object({
    id: uuid.optional(),
    type: z.enum(["simple", "combo"]).default("simple"),
    name: z.string().trim().min(2).max(140),
    slug,
    categoryId: z.string().max(80).nullable().default(null),
    categoryIds: z.array(z.string().max(80)).max(30).default([]),
    brandId: uuid.nullable().default(null),
    shortDescription: text(240),
    description: text(10_000),
    image: imageUrl,
    images: z
      .array(z.object({ url: imageUrl, alt: text(160) }))
      .max(20)
      .default([]),
    unit: text(20).transform((value) => value || "un"),
    maxPerOrder: z.number().int().min(1).max(99).nullable().default(null),
    promoStartsAt: dateTime,
    promoEndsAt: dateTime,
    dimensions: text(120),
    manufacturer: text(160),
    originCountry: text(80),
    ingredients: text(3000),
    allergens: text(1000),
    shelfLife: text(300),
    storage: text(500),
    additionalInfo: text(3000),
    tags: z
      .array(z.string().trim().min(1).max(40))
      .max(40)
      .default([])
      .transform((values) => [...new Set(values.map((value) => value.toLowerCase()))]),
    active: z.boolean().default(true),
    featured: z.boolean().default(false),
    isNew: z.boolean().default(false),
    sortOrder: z.number().int().min(0).max(9999).default(0),
    seoTitle: text(120),
    seoDescription: text(300),
    seoImage: imageUrl,
    variants: z.array(variantSchema).min(1, "Cadastre ao menos uma opção de venda.").max(60),
    attributes: z.record(uuid, attributeValueSchema.nullable()).default({}),
    bundle: z
      .array(z.object({ variantId: uuid, quantity: z.number().int().min(1).max(99) }))
      .max(40)
      .default([]),
    relatedIds: z.array(uuid).max(20).default([]),
    complementaryIds: z.array(uuid).max(20).default([]),
  })
  .refine((v) => v.variants.length === 1 || v.variants.every((item) => item.name), {
    message: "Dê um nome a cada variação.",
    path: ["variants"],
  })
  .refine((v) => v.type !== "combo" || v.variants.length === 1, {
    message: "Um combo tem um único preço, sem variações.",
    path: ["variants"],
  })
  .refine((v) => v.type !== "combo" || v.bundle.length, {
    message: "Escolha os produtos que formam o combo.",
    path: ["bundle"],
  })
  .refine((v) => !v.promoStartsAt || !v.promoEndsAt || v.promoStartsAt < v.promoEndsAt, {
    message: "O fim da promoção deve ser depois do início.",
    path: ["promoEndsAt"],
  });
export type ProductInput = z.input<typeof productSchema>;

/** Atributos da categoria e de todas as categorias acima dela. */
async function inheritedAttributes(tx: Transaction, categoryId: string | null) {
  if (!categoryId) return [];
  const { rows } = await tx.execute<{ attribute_id: string; required: boolean; name: string }>(sql`
    with recursive path as (
      select id, parent_id from catalog_categories where id = ${categoryId}
      union select c.id, c.parent_id from catalog_categories c join path on c.id = path.parent_id)
    select ca.attribute_id, bool_or(ca.required) as required, a.name
    from path join category_attributes ca on ca.category_id = path.id
    join attributes a on a.id = ca.attribute_id and a.archived_at is null group by ca.attribute_id, a.name`);
  return rows;
}

function attributeColumns(
  attribute: typeof attributes.$inferSelect,
  value: z.infer<typeof attributeValueSchema> | null | undefined,
) {
  const empty =
    value === null ||
    value === undefined ||
    value === "" ||
    (Array.isArray(value) && !value.length);
  if (empty) return null;
  const invalid = (reason: string) => new AdminError(`${attribute.name}: ${reason}`);
  const columns = {
    valueText: null as string | null,
    valueNumber: null as number | null,
    valueBoolean: null as boolean | null,
    valueDate: null as string | null,
    valueOptions: null as string[] | null,
  };
  switch (attribute.type) {
    case "number":
    case "measure": {
      const number = Number(value);
      if (!Number.isFinite(number)) throw invalid("informe um número.");
      return { ...columns, valueNumber: number };
    }
    case "boolean":
      return { ...columns, valueBoolean: value === true || value === "true" };
    case "date":
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) throw invalid("informe uma data.");
      return { ...columns, valueDate: String(value) };
    case "select":
      if (!attribute.options.includes(String(value))) throw invalid("escolha uma das opções.");
      return { ...columns, valueText: String(value) };
    case "multiselect": {
      const list = (Array.isArray(value) ? value : [value]).map(String);
      if (list.some((item) => !attribute.options.includes(item)))
        throw invalid("escolha apenas opções cadastradas.");
      return { ...columns, valueOptions: list };
    }
    default:
      return { ...columns, valueText: String(value) };
  }
}

export async function refreshSearchText(tx: Transaction, condition: SQL) {
  const { rows } = await tx.execute<{ id: string; content: string }>(sql`
    select p.id, concat_ws(' ', p.name, b.name, c.name, array_to_string(p.tags, ' '), p.short_description,
      (select string_agg(concat_ws(' ', v.name, v.sku, v.barcode), ' ') from product_variants v
        where v.product_id = p.id and v.archived_at is null)) as content
    from emporium_products p left join brands b on b.id = p.brand_id
    left join catalog_categories c on c.id = p.category_id where ${condition}`);
  for (let start = 0; start < rows.length; start += 500) {
    const batch = rows.slice(start, start + 500);
    await tx.execute(sql`update emporium_products p set search_text = x.content
      from (values ${sql.join(
        batch.map((row) => sql`(${row.id}::uuid, ${normalizeText(row.content)}::text)`),
        sql`, `,
      )}) as x(id, content) where p.id = x.id`);
  }
}

export async function saveProduct(
  tx: Transaction,
  input: z.infer<typeof productSchema>,
  actorId: string,
) {
  const {
    id,
    variants,
    images,
    attributes: attributeInput,
    bundle,
    relatedIds,
    complementaryIds,
    categoryIds,
    promoStartsAt,
    promoEndsAt,
    ...fields
  } = input;
  const values = {
    ...fields,
    slug: slugFor(input),
    promoStartsAt: promoStartsAt ? new Date(promoStartsAt) : null,
    promoEndsAt: promoEndsAt ? new Date(promoEndsAt) : null,
    updatedAt: new Date(),
  };
  const [product] = id
    ? await tx.update(products).set(values).where(eq(products.id, id)).returning()
    : await tx.insert(products).values(values).returning();
  if (!product) throw new AdminError("Produto não encontrado.");
  const productId = product.id;

  // Variações: as que saíram da lista são arquivadas, porque pedidos e estoque apontam para elas.
  const existing = await tx
    .select()
    .from(productVariants)
    .where(eq(productVariants.productId, productId))
    .for("update");
  const kept: string[] = [];
  for (const [sortOrder, { initialStock, id: variantId, ...variant }] of variants.entries()) {
    const match =
      existing.find((row) => row.id === variantId) ??
      (variant.sku ? existing.find((row) => row.archivedAt && row.sku === variant.sku) : undefined);
    if (variantId && !match) throw new AdminError("Uma das variações não pertence a este produto.");
    const data = { ...variant, sortOrder, archivedAt: null, updatedAt: new Date() };
    if (match) {
      await tx.update(productVariants).set(data).where(eq(productVariants.id, match.id));
      kept.push(match.id);
      continue;
    }
    const [created] = await tx
      .insert(productVariants)
      .values({ ...data, productId })
      .returning({ id: productVariants.id });
    kept.push(created.id);
    if (initialStock && input.type === "simple")
      await moveStock(tx, {
        variantId: created.id,
        type: "entrada",
        quantity: initialStock,
        reason: "Estoque inicial",
        actorId,
      });
  }
  await tx
    .update(productVariants)
    .set({ archivedAt: new Date(), active: false })
    .where(
      and(
        eq(productVariants.productId, productId),
        notInArray(productVariants.id, kept),
        isNull(productVariants.archivedAt),
      ),
    );

  await tx.delete(productImages).where(eq(productImages.productId, productId));
  const gallery = images.filter((item) => item.url);
  if (gallery.length)
    await tx
      .insert(productImages)
      .values(gallery.map((item, sortOrder) => ({ ...item, productId, sortOrder })));

  await tx.delete(productCategories).where(eq(productCategories.productId, productId));
  const extra = [...new Set(categoryIds)].filter((item) => item !== input.categoryId);
  if (extra.length)
    await tx
      .insert(productCategories)
      .values(extra.map((categoryId) => ({ productId, categoryId })));

  const inherited = await inheritedAttributes(tx, input.categoryId);
  const ids = Object.keys(attributeInput);
  const definitions = ids.length
    ? await tx.select().from(attributes).where(inArray(attributes.id, ids))
    : [];
  const rows = definitions.flatMap((attribute) => {
    const columns = attributeColumns(attribute, attributeInput[attribute.id]);
    return columns ? [{ productId, attributeId: attribute.id, ...columns }] : [];
  });
  const missing = inherited.filter(
    (item) => item.required && !rows.some((row) => row.attributeId === item.attribute_id),
  );
  if (input.active && missing.length)
    throw new AdminError(
      `Preencha ${missing.map((item) => item.name).join(", ")} ou salve o produto como inativo.`,
    );
  await tx.delete(productAttributeValues).where(eq(productAttributeValues.productId, productId));
  if (rows.length) await tx.insert(productAttributeValues).values(rows);

  await tx.delete(productBundleItems).where(eq(productBundleItems.bundleProductId, productId));
  if (input.type === "combo") {
    const components = await tx
      .select({ id: productVariants.id, type: products.type })
      .from(productVariants)
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(
        inArray(
          productVariants.id,
          bundle.map((item) => item.variantId),
        ),
      );
    if (components.some((item) => item.type === "combo"))
      throw new AdminError("Um combo não pode conter outro combo.");
    const quantities = new Map<string, number>();
    for (const item of bundle)
      quantities.set(item.variantId, (quantities.get(item.variantId) ?? 0) + item.quantity);
    await tx.insert(productBundleItems).values(
      [...quantities].map(([variantId, quantity], sortOrder) => ({
        bundleProductId: productId,
        variantId,
        quantity,
        sortOrder,
      })),
    );
  }

  await tx.delete(relatedProducts).where(eq(relatedProducts.productId, productId));
  const relations = (
    [
      ["related", relatedIds],
      ["complementary", complementaryIds],
    ] as const
  ).flatMap(([kind, list]) =>
    [...new Set(list)]
      .filter((relatedId) => relatedId !== productId)
      .map((relatedId, sortOrder) => ({ productId, relatedId, kind, sortOrder })),
  );
  if (relations.length) await tx.insert(relatedProducts).values(relations);

  await refreshSearchText(tx, sql`p.id = ${productId}`);
  return product;
}

export const productFlagSchema = z.object({
  id: uuid,
  field: z.enum(["active", "featured", "isNew"]),
  value: z.boolean(),
});

export async function getAdminProduct(id: string) {
  const db = getDatabase();
  const [product] = await db.select().from(products).where(eq(products.id, id));
  if (!product) return null;
  const byProduct = { product: eq(productImages.productId, id) };
  const [variants, images, extraCategories, values, bundle, relations] = await Promise.all([
    db
      .select()
      .from(productVariants)
      .where(and(eq(productVariants.productId, id), isNull(productVariants.archivedAt)))
      .orderBy(asc(productVariants.sortOrder), asc(productVariants.createdAt)),
    db.select().from(productImages).where(byProduct.product).orderBy(asc(productImages.sortOrder)),
    db.select().from(productCategories).where(eq(productCategories.productId, id)),
    db.select().from(productAttributeValues).where(eq(productAttributeValues.productId, id)),
    db.execute<{ variantId: string; quantity: number; label: string }>(sql`
      select bi.variant_id as "variantId", bi.quantity,
        p.name || case when v.name <> '' then ' · ' || v.name else '' end as label
      from product_bundle_items bi join product_variants v on v.id = bi.variant_id
      join emporium_products p on p.id = v.product_id where bi.bundle_product_id = ${id} order by bi.sort_order`),
    db.execute<{ id: string; name: string; kind: "related" | "complementary" }>(sql`
      select p.id, p.name, r.kind from related_products r join emporium_products p on p.id = r.related_id
      where r.product_id = ${id} order by r.sort_order`),
  ]);
  const {
    legacyCategory: _c,
    legacyPriceCents: _p,
    legacyStock: _s,
    searchText: _t,
    ...fields
  } = product;
  return {
    ...fields,
    variants,
    images: images.map(({ url, alt }) => ({ url, alt })),
    categoryIds: extraCategories.map((row) => row.categoryId),
    attributes: Object.fromEntries(
      values.map((row) => [
        row.attributeId,
        row.valueOptions ?? row.valueText ?? row.valueNumber ?? row.valueBoolean ?? row.valueDate,
      ]),
    ),
    bundle: bundle.rows,
    related: relations.rows.filter((row) => row.kind === "related"),
    complementary: relations.rows.filter((row) => row.kind === "complementary"),
  };
}

export const productListSchema = z.object({
  busca: z.string().trim().max(100).default(""),
  categoria: z.string().max(80).default(""),
  marca: z.string().max(80).default(""),
  situacao: z
    .enum(["todos", "ativos", "inativos", "promocao", "baixo", "esgotados", "arquivados", "combos"])
    .default("todos"),
  pagina: z.number().int().min(1).default(1),
  porPagina: z.number().int().min(1).max(100).default(25),
});

export async function listAdminProducts(filter: z.infer<typeof productListSchema>) {
  const conditions: SQL[] = [
    filter.situacao === "arquivados" ? sql`p.archived_at is not null` : sql`p.archived_at is null`,
  ];
  for (const term of normalizeText(filter.busca).split(" ").filter(Boolean))
    conditions.push(sql`p.search_text like ${`%${term.replace(/[\\%_]/g, "\\$&")}%`}`);
  if (filter.categoria)
    conditions.push(sql`(p.category_id in (
        with recursive tree as (select id from catalog_categories where id = ${filter.categoria}
          union select c.id from catalog_categories c join tree on c.parent_id = tree.id) select id from tree)
      or exists (select 1 from product_categories pc where pc.product_id = p.id and pc.category_id = ${filter.categoria}))`);
  if (filter.marca) conditions.push(sql`p.brand_id = ${filter.marca}`);
  const state = {
    todos: null,
    arquivados: null,
    ativos: sql`p.active`,
    inativos: sql`not p.active`,
    combos: sql`p.type = 'combo'`,
    promocao: sql`s.promo`,
    baixo: sql`s.low`,
    esgotados: sql`s.available <= 0`,
  }[filter.situacao];
  if (state) conditions.push(state);
  const { rows } = await getDatabase().execute<{
    id: string;
    name: string;
    slug: string;
    type: "simple" | "combo";
    image: string;
    active: boolean;
    featured: boolean;
    isNew: boolean;
    category: string | null;
    brand: string | null;
    sku: string | null;
    variantCount: number;
    priceCents: number | null;
    listPriceCents: number | null;
    promoPriceCents: number | null;
    promoListPriceCents: number | null;
    available: number;
    low: boolean;
    soldCount: number;
    promoStartsAt: string | null;
    promoEndsAt: string | null;
    total: number;
  }>(sql`
    select p.id, p.name, p.slug, p.type, p.image, p.active, p.featured, p.is_new as "isNew",
      c.name as category, b.name as brand, s.sku, s.variant_count as "variantCount", s.price as "priceCents",
      s.list_price as "listPriceCents", s.promo_list as "promoListPriceCents", s.promo_price as "promoPriceCents", s.available, s.low,
      p.sold_count as "soldCount", p.promo_starts_at as "promoStartsAt", p.promo_ends_at as "promoEndsAt",
      count(*) over ()::int as total
    from emporium_products p
    left join catalog_categories c on c.id = p.category_id left join brands b on b.id = p.brand_id
    left join lateral (
      select min(v.sku) as sku, count(*)::int as variant_count, min(${effectivePriceSql})::int as price,
        (array_agg(v.price_cents order by ${effectivePriceSql}))[1] as list_price,
        (array_agg(v.price_cents order by v.promo_price_cents nulls last))[1] as promo_list, min(v.promo_price_cents)::int as promo_price,
        coalesce(bool_or(v.promo_price_cents is not null), false) as promo,
        coalesce(sum(${availableSql}), 0)::int as available,
        coalesce(bool_or(p.type = 'simple' and v.stock_on_hand - v.stock_reserved <= v.min_stock), false) as low
      from product_variants v where v.product_id = p.id and v.archived_at is null) s on true
    where ${sql.join(conditions, sql` and `)}
    order by ${normalizeText(filter.busca) ? sql`p.name` : sql`p.updated_at desc`}, p.id
    limit ${filter.porPagina} offset ${(filter.pagina - 1) * filter.porPagina}`);
  const total = rows[0]?.total ?? 0;
  return {
    products: rows,
    total,
    page: filter.pagina,
    pages: Math.max(1, Math.ceil(total / filter.porPagina)),
  };
}

/** Busca usada nos seletores de produto e de variação do painel. */
export async function searchVariants(term: string, onlySimple: boolean) {
  const conditions = normalizeText(term)
    .split(" ")
    .filter(Boolean)
    .map((word) => sql`p.search_text like ${`%${word.replace(/[\\%_]/g, "\\$&")}%`}`);
  const { rows } = await getDatabase().execute<{
    productId: string;
    variantId: string;
    product: string;
    variant: string;
    sku: string | null;
    available: number;
  }>(sql`select p.id as "productId", v.id as "variantId", p.name as product, v.name as variant, v.sku,
      (v.stock_on_hand - v.stock_reserved)::int as available
    from product_variants v join emporium_products p on p.id = v.product_id
    where p.archived_at is null and v.archived_at is null ${onlySimple ? sql`and p.type = 'simple'` : sql``}
      ${conditions.length ? sql`and ${sql.join(conditions, sql` and `)}` : sql``}
    order by p.name, v.sort_order limit 20`);
  return rows;
}

/* -------------------------------- promoções -------------------------------- */

export const promotionSchema = z.object({
  scope: z.enum(["category", "brand", "collection", "products"]),
  scopeId: z.string().max(80).default(""),
  productIds: z.array(uuid).max(500).default([]),
  percent: z.number().min(1).max(90),
  startsAt: dateTime,
  endsAt: dateTime,
});
async function promotionTargets(
  tx: Transaction,
  input: Pick<z.infer<typeof promotionSchema>, "scope" | "scopeId" | "productIds">,
) {
  const condition = {
    category: sql`p.category_id in (with recursive tree as (
      select id from catalog_categories where id = ${input.scopeId}
      union select c.id from catalog_categories c join tree on c.parent_id = tree.id) select id from tree)`,
    brand: sql`p.brand_id::text = ${input.scopeId}`,
    collection: sql`exists (select 1 from collection_products cp where cp.product_id = p.id and cp.collection_id::text = ${input.scopeId})`,
    products: input.productIds.length
      ? sql`p.id in (${sql.join(
          input.productIds.map((item) => sql`${item}`),
          sql`, `,
        )})`
      : sql`false`,
  }[input.scope];
  const { rows } = await tx.execute<{ id: string }>(
    sql`select p.id from emporium_products p where p.archived_at is null and ${condition}`,
  );
  if (!rows.length) throw new AdminError("Nenhum produto encontrado para esta promoção.");
  return rows.map((row) => row.id);
}

export async function applyPromotion(tx: Transaction, input: z.infer<typeof promotionSchema>) {
  if (input.startsAt && input.endsAt && input.startsAt >= input.endsAt)
    throw new AdminError("O fim da promoção deve ser depois do início.");
  const ids = await promotionTargets(tx, input);
  await tx
    .update(products)
    .set({
      promoStartsAt: input.startsAt ? new Date(input.startsAt) : null,
      promoEndsAt: input.endsAt ? new Date(input.endsAt) : null,
      updatedAt: new Date(),
    })
    .where(inArray(products.id, ids));
  await tx
    .update(productVariants)
    .set({
      promoPriceCents: sql`greatest(1, least(${productVariants.priceCents} - 1,
        round(${productVariants.priceCents} * (1 - ${input.percent}::numeric / 100))::int))`,
    })
    .where(
      and(
        inArray(productVariants.productId, ids),
        isNull(productVariants.archivedAt),
        sql`${productVariants.priceCents} > 1`,
      ),
    );
  return { products: ids.length };
}

export async function clearPromotion(tx: Transaction, productIds: string[]) {
  await tx
    .update(productVariants)
    .set({ promoPriceCents: null })
    .where(inArray(productVariants.productId, productIds));
  await tx
    .update(products)
    .set({ promoStartsAt: null, promoEndsAt: null, updatedAt: new Date() })
    .where(inArray(products.id, productIds));
}
