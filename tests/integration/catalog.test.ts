import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { AdminSession } from "@/lib/admin-auth.server";
import {
  clearCatalogCache,
  getCategoryPage,
  getCategoryTree,
  getCollection,
  getFacets,
  getHomeSections,
  getProductDetail,
  listProducts,
  listSitemapEntries,
  suggest,
} from "@/lib/catalog.server";
import { quoteCart } from "@/lib/checkout-business";
import { applyStripeEvent } from "@/lib/orders.server";
import {
  act,
  ask,
  createAdmin,
  createProduct,
  db,
  must,
  paidEvent,
  placeOrder,
  unique,
} from "../support/store";

let admin: AdminSession;
beforeAll(async () => {
  admin = await createAdmin();
});
beforeEach(() => clearCatalogCache());

const category = (name: string, extra: Record<string, unknown> = {}) =>
  must<{ id: string; slug: string }>(admin, "category.save", {
    name: `${name} ${unique()}`,
    ...extra,
  });
const productSlug = async (id: string) =>
  (await db().execute<{ slug: string }>(sql`select slug from emporium_products where id = ${id}`))
    .rows[0].slug;

describe("categorias", () => {
  it("aceita vários níveis, soma produtos dos filhos e impede ciclos", async () => {
    const root = await category("Bebidas");
    const middle = await category("Vinhos", { parentId: root.id });
    const leaf = await category("Tintos", { parentId: middle.id });
    await createProduct(admin, { categoryId: leaf.id });
    clearCatalogCache();
    const tree = (await getCategoryTree()).find((node) => node.id === root.id);
    expect(tree?.productCount).toBe(1);
    expect(tree?.children[0].children[0].id).toBe(leaf.id);
    expect((await listProducts({ categoria: root.slug })).total).toBe(1);

    const cycle = await act(admin, "category.save", {
      id: root.id,
      name: "Bebidas",
      parentId: leaf.id,
    });
    expect(cycle.status).toBe(400);
    expect(cycle.body.error).toMatch(/dentro dela mesma/);
  });

  it("duas mudanças simultâneas não formam ciclo", async () => {
    const a = await category("A");
    const b = await category("B");
    const replies = await Promise.all([
      act(admin, "category.save", { id: a.id, name: `A ${unique()}`, parentId: b.id }),
      act(admin, "category.save", { id: b.id, name: `B ${unique()}`, parentId: a.id }),
    ]);
    expect(replies.filter((reply) => reply.status === 200)).toHaveLength(1);
  });

  it("desativar esconde a categoria e as filhas, sem perder produtos", async () => {
    const root = await category("Cafés");
    const child = await category("Grãos", { parentId: root.id });
    const product = await createProduct(admin, { categoryId: child.id, name: `Café ${unique()}` });
    await must(admin, "category.save", {
      id: root.id,
      name: "Cafés",
      slug: root.slug,
      active: false,
    });
    clearCatalogCache();
    expect(await getCategoryPage(root.slug)).toBeNull();
    expect(await getCategoryPage(child.slug)).toBeNull();
    expect((await listProducts({ ids: [product.id] })).total).toBe(1);
    expect(await getProductDetail(await productSlug(product.id))).not.toBeNull();
  });

  it("arquivar exige cuidar das filhas e pode mover os produtos", async () => {
    const root = await category("Antiga");
    const child = await category("Filha", { parentId: root.id });
    const target = await category("Nova");
    const product = await createProduct(admin, { categoryId: child.id });
    expect((await act(admin, "category.archive", { id: root.id })).status).toBe(400);
    await must(admin, "category.archive", { id: child.id, moveProductsTo: target.id });
    const saved = (await ask(admin, "product", { id: product.id })).body.data as {
      categoryId: string;
    };
    expect(saved.categoryId).toBe(target.id);
  });
});

describe("atributos por categoria", () => {
  it("cria sem código, herda da categoria-mãe, filtra e aparece na página do produto", async () => {
    const save = (input: Record<string, unknown>) =>
      must<{ id: string; slug: string }>(admin, "attribute.save", input);
    const tag = unique();
    const shape = await save({
      name: `Formato ${tag}`,
      type: "select",
      options: ["Curta", "Longa"],
    });
    const gluten = await save({ name: `Contém glúten ${tag}`, type: "boolean" });
    const grain = await save({ name: `Teor ${tag}`, type: "measure", unit: "%" });
    const link = (attributeId: string, required = false) => ({
      attributeId,
      required,
      showOnProduct: true,
      filterable: true,
    });
    const root = await category("Massas", {
      attributes: [link(shape.id, true), link(gluten.id), link(grain.id)],
    });
    const child = await category("Secas", { parentId: root.id });

    const missing = await act(admin, "product.save", {
      name: "Sem formato",
      categoryId: child.id,
      variants: [{ priceCents: 1000 }],
    });
    expect(missing.body.error).toContain("Formato");
    const invalid = await act(admin, "product.save", {
      name: "Formato errado",
      categoryId: child.id,
      variants: [{ priceCents: 1000 }],
      attributes: { [shape.id]: "Quadrada" },
    });
    expect(invalid.status).toBe(400);

    const long = await createProduct(admin, {
      categoryId: child.id,
      attributes: { [shape.id]: "Longa", [gluten.id]: true, [grain.id]: 13.5 },
    });
    await createProduct(admin, { categoryId: child.id, attributes: { [shape.id]: "Curta" } });
    clearCatalogCache();

    const facets = await getFacets({ categoria: root.slug });
    expect(facets.attributes.find((item) => item.slug === shape.slug)?.values).toHaveLength(2);
    const page = await listProducts({
      categoria: root.slug,
      atributos: { [shape.slug]: ["Longa"] },
    });
    expect(page.products.map((item) => item.id)).toEqual([long.id]);
    const detail = await getProductDetail(await productSlug(long.id));
    expect(detail?.details).toEqual(
      expect.arrayContaining([
        { label: `Formato ${tag}`, value: "Longa" },
        { label: `Contém glúten ${tag}`, value: "Sim" },
        { label: `Teor ${tag}`, value: "13,5 %" },
      ]),
    );
  });
});

describe("vitrine", () => {
  it("busca sem acento, por SKU e marca, com sugestões, ordem e paginação", async () => {
    const tag = unique();
    const brand = await must<{ id: string; slug: string }>(admin, "brand.save", {
      name: `Vovó ${tag}`,
    });
    const cheap = await createProduct(admin, {
      name: `Molho de pimentão ${tag}`,
      brandId: brand.id,
      variants: [{ priceCents: 900, sku: `SKU-${tag}`, initialStock: 1 }],
    });
    const dear = await createProduct(admin, {
      name: `Azeite ${tag}`,
      brandId: brand.id,
      variants: [{ priceCents: 5000 }],
    });
    const ids = async (query: Parameters<typeof listProducts>[0]) =>
      (await listProducts(query)).products.map((item) => item.id);
    expect(await ids({ busca: `PIMENTAO ${tag}` })).toEqual([cheap.id]);
    expect(await ids({ busca: `sku-${tag}` })).toEqual([cheap.id]);
    expect(await ids({ busca: `vovo ${tag}`, ordem: "menor-preco" })).toEqual([cheap.id, dear.id]);
    expect(await ids({ marca: [brand.slug], disponivel: true })).toEqual([cheap.id]);
    // Esgotados ficam no fim em qualquer ordenação.
    expect(await ids({ marca: [brand.slug], ordem: "maior-preco" })).toEqual([cheap.id, dear.id]);
    await must(admin, "stock.move", {
      variantId: dear.variants[0].id,
      type: "entrada",
      quantity: 5,
      reason: "Compra",
    });
    expect(await ids({ marca: [brand.slug], ordem: "maior-preco" })).toEqual([dear.id, cheap.id]);
    expect(await ids({ marca: [brand.slug], ordem: "menor-preco" })).toEqual([cheap.id, dear.id]);
    expect(await ids({ marca: [brand.slug], max: 10 })).toEqual([cheap.id]);
    expect((await listProducts({ marca: [brand.slug], porPagina: 1, pagina: 2 })).pages).toBe(2);
    expect(JSON.stringify(await suggest(`pimentao ${tag}`))).toContain("Molho de piment");
    expect(await ids({ busca: "100%_'; drop table x; --" })).toEqual([]);
  });

  it("aplica a promoção só dentro do período", async () => {
    const past = { promoStartsAt: "2020-01-01T00:00:00Z", promoEndsAt: "2020-02-01T00:00:00Z" };
    const variants = [{ priceCents: 2000, promoPriceCents: 1500, initialStock: 5 }];
    const ended = await createProduct(admin, { variants, ...past });
    const running = await createProduct(admin, { variants });
    const price = async (id: string) => (await listProducts({ ids: [id] })).products[0].priceCents;
    expect(await price(ended.id)).toBe(2000);
    expect(await price(running.id)).toBe(1500);
    const quote = await quoteCart({
      items: [
        { variantId: ended.variants[0].id, qty: 1 },
        { variantId: running.variants[0].id, qty: 1 },
      ],
    });
    expect(quote.summary.subtotalCents).toBe(3500);
  });

  it("remove da loja o produto inativo ou arquivado e avisa o carrinho", async () => {
    const product = await createProduct(admin);
    const slug = await productSlug(product.id);
    await must(admin, "catalog.archive", { entity: "product", id: product.id, archived: true });
    clearCatalogCache();
    expect(await getProductDetail(slug)).toBeNull();
    const quote = await quoteCart({ items: [{ variantId: product.variants[0].id, qty: 1 }] });
    expect(quote).toMatchObject({ lines: [], unavailable: [product.variants[0].id] });
  });

  it("mantém variações com preço e estoque próprios e arquiva a que sai da lista", async () => {
    const tag = unique();
    const product = await createProduct(admin, {
      name: `Café ${tag}`,
      variants: [
        { name: "250 g", sku: `${tag}-250`, priceCents: 2000, weightG: 250, initialStock: 3 },
        { name: "1 kg", sku: `${tag}-1000`, priceCents: 7000, weightG: 1000 },
      ],
    });
    const [small, large] = product.variants;
    const detail = await getProductDetail(await productSlug(product.id));
    expect(detail?.variants.map((item) => [item.name, item.priceCents, item.available])).toEqual([
      ["250 g", 2000, 3],
      ["1 kg", 7000, 0],
    ]);
    const order = await placeOrder([{ variantId: small.id, qty: 1 }]);
    await applyStripeEvent(paidEvent(order));
    await must(admin, "product.save", {
      id: product.id,
      name: `Café ${tag}`,
      variants: [{ id: large.id, name: "1 kg", sku: `${tag}-1000`, priceCents: 7000 }],
    });
    const { rows } = await db().execute<{ archived: boolean; on_hand: number }>(
      sql`select archived_at is not null as archived, stock_on_hand as on_hand from product_variants where id = ${small.id}`,
    );
    expect(rows[0]).toEqual({ archived: true, on_hand: 2 });
    const duplicate = await act(admin, "product.save", {
      name: "Outro",
      variants: [{ priceCents: 100, sku: `${tag}-1000` }],
    });
    expect(duplicate.body.error).toMatch(/SKU/);
  });

  it("monta a página inicial a partir das fontes escolhidas no painel", async () => {
    const product = await createProduct(admin, { isNew: true });
    const collection = await must<{ id: string; slug: string }>(admin, "collection.save", {
      name: `Presentes ${unique()}`,
      productIds: [product.id],
    });
    await must(admin, "home.sections", {
      sections: [
        {
          type: "products",
          title: "Da coleção",
          source: "collection",
          sourceId: collection.id,
          active: true,
        },
        {
          type: "products",
          title: "Escolhidos",
          source: "manual",
          itemIds: [product.id],
          active: true,
        },
        { type: "products", title: "Novidades", source: "new", active: true },
        { type: "products", title: "Oculta", source: "featured", active: false },
      ],
    });
    const sections = await getHomeSections();
    expect(sections.map((item) => item.title)).toEqual(["Da coleção", "Escolhidos", "Novidades"]);
    expect(sections[0].products[0].id).toBe(product.id);
    expect(sections[0].link).toBe(`/colecao/${collection.slug}`);
    expect((await getCollection(collection.slug))?.name).toContain("Presentes");
    expect(JSON.stringify(await listSitemapEntries())).toContain(collection.slug);
  });

  it("relaciona produtos escolhidos e completa pela categoria", async () => {
    const group = await category("Relacionados");
    const other = await createProduct(admin, { categoryId: group.id });
    const chosen = await createProduct(admin);
    const product = await createProduct(admin, {
      categoryId: group.id,
      complementaryIds: [chosen.id],
    });
    const detail = await getProductDetail(await productSlug(product.id));
    expect(detail?.complementary.map((item) => item.id)).toEqual([chosen.id]);
    expect(detail?.related.map((item) => item.id)).toContain(other.id);
  });
});

describe("painel", () => {
  it("todas as consultas executam no banco", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const inputs: Record<string, unknown> = {
      dashboard: { de: today, ate: today },
      sales: { de: "2026-01-01", ate: "2026-06-30" },
      product: { id: crypto.randomUUID() },
      order: { id: "ago_inexistente" },
      orders: { status: "separar", busca: "cliente", de: today, ate: today },
      inventory: { situacao: "baixo", busca: "produto" },
      movements: { tipo: "venda" },
      customers: { busca: "a" },
    };
    const { adminQueries } = await import("@/lib/admin-actions.server");
    for (const name of Object.keys(adminQueries)) {
      const reply = await ask(admin, name, inputs[name] ?? {});
      expect([name, reply.status, reply.body.error]).toEqual([name, 200, undefined]);
    }
    for (const situacao of [
      "ativos",
      "inativos",
      "promocao",
      "baixo",
      "esgotados",
      "arquivados",
      "combos",
    ])
      expect((await ask(admin, "products", { situacao })).status).toBe(200);
  });

  it("aplica e encerra promoção por categoria, incluindo subcategorias", async () => {
    const root = await category("Promo");
    const child = await category("Filha", { parentId: root.id });
    const product = await createProduct(admin, { categoryId: child.id });
    await must(admin, "promotion.apply", { scope: "category", scopeId: root.id, percent: 25 });
    clearCatalogCache();
    expect((await listProducts({ ids: [product.id] })).products[0].priceCents).toBe(750);
    await must(admin, "promotion.clear", { productIds: [product.id] });
    clearCatalogCache();
    expect((await listProducts({ ids: [product.id] })).products[0].priceCents).toBe(1000);
  });

  it("bloqueia áreas fora da permissão e reserva usuários ao proprietário", async () => {
    const picker = await createAdmin("staff", ["pedidos"]);
    expect((await ask(picker, "orders")).status).toBe(200);
    expect((await ask(picker, "products")).status).toBe(403);
    expect((await act(picker, "product.save", {})).status).toBe(403);
    const manager = await createAdmin("staff", ["configuracoes"]);
    expect((await act(manager, "user.save", {})).status).toBe(403);
    expect((await act(admin, "constructor", {})).status).toBe(404);
    const self = await act(admin, "user.save", {
      id: admin.userId,
      username: admin.username,
      email: "",
      role: "staff",
      active: true,
    });
    expect(self.body.error).toMatch(/próprio acesso/);
  });

  it("recusa link perigoso e registra auditoria", async () => {
    const reply = await act(admin, "banner.save", {
      location: "home-hero",
      title: "Teste",
      link: "javascript:alert(1)",
      active: true,
      order: 1,
    });
    expect(reply.status).toBe(400);
    const { rows } = await db().execute<{ count: number }>(
      sql`select count(*)::int as count from audit_logs where actor_id = ${admin.userId}`,
    );
    expect(rows[0].count).toBeGreaterThan(10);
  });

  it("não deixa a saída de estoque ultrapassar o que está reservado", async () => {
    const { variants } = await createProduct(admin);
    await placeOrder([{ variantId: variants[0].id, qty: 8 }]);
    const reply = await act(admin, "stock.move", {
      variantId: variants[0].id,
      type: "saida",
      quantity: 3,
      reason: "Avaria",
    });
    expect(reply.body.error).toMatch(/reservadas/);
  });
});
