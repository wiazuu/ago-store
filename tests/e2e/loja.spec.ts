import { expect, test, type Browser, type Page } from "@playwright/test";
import { expectAccessible } from "./acessibilidade";

const panel = "/central-agons-92x";
const admin = { username: "admin", password: "Senha-Local-De-Teste-1" };
const customer = {
  name: "Cliente de Teste",
  email: "cliente@example.test",
  phone: "(92) 98888-7777",
  cpf: "529.982.247-25",
  password: "Senha-De-Cliente-1",
};

let store: Page;
let shop: Page;

// Sem animações: o axe mediria o contraste no meio de uma transição.
const open = async (browser: Browser) =>
  (await browser.newContext({ reducedMotion: "reduce" })).newPage();
const dialog = (page: Page) => page.getByRole("dialog");
const saved = (page: Page) => expect(page.getByRole("dialog")).toHaveCount(0);
const go = async (page: Page, path: string) => {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
};

/** Saldo mostrado na tela de estoque: [em estoque, reservado, disponível]. */
async function stockOf(variant: string) {
  await go(store, `${panel}/estoque`);
  const cells = store.getByRole("row", { name: new RegExp(variant) }).getByRole("cell");
  const read = async (index: number) =>
    Number((await cells.nth(index).innerText()).match(/\d+/)?.[0]);
  return [await read(2), await read(3), await read(4)];
}

async function openLastOrder() {
  await go(store, `${panel}/pedidos?status=todos`);
  await store
    .getByRole("row", { name: /Cliente de Teste/ })
    .first()
    .getByRole("link")
    .first()
    .click();
}

async function checkout(page: Page) {
  await go(page, "/checkout");
  await page.getByLabel("Nome completo").fill(customer.name);
  await page.getByLabel("E-mail").fill(customer.email);
  await page.getByLabel("WhatsApp").fill(customer.phone);
  await page.getByLabel("CPF").fill(customer.cpf);
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("radio", { name: /Entrega/ }).click();
  await page.getByLabel("Data").selectOption({ index: 2 });
  await page.getByLabel("CEP").fill("69050-010");
  await page.getByLabel("Rua").fill("Rua das Flores");
  await page.getByLabel("Número").fill("100");
  await page.getByLabel("Bairro").fill("Centro");
  await page.getByLabel("Cidade").fill("Manaus");
  await page.getByLabel("UF").fill("AM");
  await expect(page.getByText("Manaus: R$ 15,00")).toBeVisible();
  await page.getByRole("button", { name: "Revisar pagamento" }).click();
  await page.getByRole("button", { name: /^Pagar R\$/ }).click();
  await expect(page.getByRole("heading", { name: "Pagamento de teste" })).toBeVisible();
}

async function addWine(page: Page, variation: string) {
  await go(page, "/produto/tinto-do-vale");
  await page.locator("label", { hasText: variation }).click();
  await page.getByRole("button", { name: "Adicionar à sacola" }).click();
}

test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ browser }) => {
  store = await open(browser);
  shop = await open(browser);
});

test("o painel exige login", async () => {
  await go(store, `${panel}/produtos`);
  await expect(store).toHaveURL(/entrar/);
  const response = await store.request.get("/api/admin?consulta=products&filtro={}");
  expect(response.status()).toBe(401);
  const write = await store.request.post("/api/admin", {
    data: { action: "brand.save", input: { name: "Invasora" } },
  });
  expect([401, 403]).toContain(write.status());
  await store.getByLabel("Usuário").fill(admin.username);
  await store.getByLabel("Senha", { exact: true }).fill(admin.password);
  await store.keyboard.press("Enter");
  await expect(store.getByRole("heading", { name: "Visão geral" })).toBeVisible();
});

test("admin cria atributos, marca, categoria e subcategoria", async () => {
  await go(store, `${panel}/atributos`);
  await store.getByRole("button", { name: "Novo atributo" }).click();
  await dialog(store).getByLabel("Nome").fill("Uva");
  await dialog(store).getByLabel("Tipo").selectOption({ label: "Seleção única" });
  await dialog(store).getByLabel("Opções").fill("Malbec\nMerlot");
  await dialog(store).getByRole("button", { name: "Salvar" }).click();
  await saved(store);
  await store.getByRole("button", { name: "Novo atributo" }).click();
  await dialog(store).getByLabel("Nome").fill("Teor alcoólico");
  await dialog(store).getByLabel("Tipo").selectOption({ label: "Medida com unidade" });
  await dialog(store).getByLabel("Unidade").fill("% vol");
  await dialog(store).getByRole("button", { name: "Salvar" }).click();
  await saved(store);

  await go(store, `${panel}/marcas`);
  await store.getByRole("button", { name: "Nova marca" }).click();
  await dialog(store).getByLabel("Nome").fill("Vinícola do Vale");
  await dialog(store).getByRole("button", { name: "Salvar" }).click();
  await saved(store);

  await go(store, `${panel}/categorias`);
  await store.getByRole("button", { name: "Nova categoria" }).click();
  await dialog(store).getByLabel("Nome").fill("Bebidas");
  await dialog(store).getByRole("button", { name: "Salvar" }).click();
  await saved(store);
  await store.getByRole("button", { name: "Nova subcategoria em Bebidas" }).click();
  await dialog(store).getByLabel("Nome").fill("Vinhos");
  await dialog(store).getByLabel("Uva").check();
  await dialog(store).getByLabel("Teor alcoólico").check();
  await dialog(store).getByRole("button", { name: "Salvar" }).click();
  await saved(store);
  await expect(store.getByRole("button", { name: "Editar Vinhos" })).toBeVisible();
});

test("admin cadastra produto com duas variações e estoque", async () => {
  await go(store, `${panel}/produto/novo`);
  await store.getByLabel("Nome", { exact: true }).fill("Tinto do Vale");
  const category = store.getByLabel("Categoria principal");
  const option = category.locator("option", { hasText: "Vinhos" });
  await category.selectOption(await option.getAttribute("value"));
  await store.getByLabel("Marca").selectOption({ label: "Vinícola do Vale" });
  await store.getByLabel("Descrição curta").fill("Tinto seco de corpo médio.");
  await store.getByRole("button", { name: "Adicionar variação" }).click();
  const [small, large] = [
    store.getByRole("group", { name: /^Variação 1/ }),
    store.getByRole("group", { name: /^Variação 2/ }),
  ];
  await small.getByLabel("Nome da variação").fill("375 ml");
  await small.getByLabel("Preço de venda").fill("40,00");
  await small.getByLabel("SKU").fill("TV-375");
  await small.getByLabel("Estoque inicial").fill("3");
  await large.getByLabel("Nome da variação").fill("750 ml");
  await large.getByLabel("Preço de venda").fill("70,00");
  await large.getByLabel("SKU").fill("TV-750");
  await large.getByLabel("Estoque inicial").fill("5");
  await store.getByLabel("Uva").selectOption("Malbec");
  await store.getByLabel("Teor alcoólico").fill("13,5");
  await store.getByRole("button", { name: "Criar produto" }).click();
  await expect(store).toHaveURL(/produto\/[0-9a-f-]{36}/);
  expect(await stockOf("750 ml")).toEqual([5, 0, 5]);
});

test("admin dá entrada no estoque e cria cupom", async () => {
  await go(store, `${panel}/estoque`);
  await store
    .getByRole("row", { name: /750 ml/ })
    .getByRole("button", { name: "Entrada" })
    .click();
  await dialog(store).getByLabel("Quantidade").fill("5");
  await dialog(store).getByLabel("Motivo").fill("Compra de fornecedor");
  await dialog(store).getByRole("button", { name: "Registrar entrada" }).click();
  await saved(store);
  expect(await stockOf("750 ml")).toEqual([10, 0, 10]);

  await go(store, `${panel}/cupons`);
  await store.getByRole("button", { name: "Novo cupom" }).click();
  await dialog(store).getByLabel("Código").fill("BEMVINDO10");
  await dialog(store).getByLabel("Desconto", { exact: true }).fill("10");
  await dialog(store).getByRole("button", { name: "Salvar" }).click();
  await saved(store);
});

test("cliente cria conta, busca, filtra e escolhe a variação", async () => {
  await go(shop, "/cadastro");
  await shop.getByLabel("Nome completo").fill(customer.name);
  await shop.getByLabel("E-mail").fill(customer.email);
  await shop.getByLabel("Celular/WhatsApp").fill(customer.phone);
  await shop.getByLabel("Senha", { exact: true }).fill(customer.password);
  await shop.getByLabel("Confirmar senha").fill(customer.password);
  await shop.getByRole("button", { name: "Criar minha conta" }).click();
  await expect(shop).not.toHaveURL(/cadastro/);

  await go(shop, "/");
  await expect(
    shop.getByRole("navigation", { name: "Categorias" }).getByRole("link", { name: "Bebidas" }),
  ).toBeVisible();
  await shop.getByRole("combobox").fill("tinto");
  await expect(shop.getByRole("listbox", { name: "Sugestões" })).toContainText("Tinto do Vale");
  await shop.keyboard.press("Enter");
  await expect(shop).toHaveURL(/produtos\?busca=tinto/);

  await go(shop, "/categoria/vinhos");
  await shop.getByLabel("Malbec").check();
  await expect(shop.getByRole("list", { name: "Filtros aplicados" })).toContainText("Malbec");
  await shop.getByRole("link", { name: "Tinto do Vale", exact: true }).click();
  await expect(shop.getByRole("heading", { level: 1, name: "Tinto do Vale" })).toBeVisible();
  await expect(shop.getByText("13,5 % vol")).toBeVisible();
  await shop
    .getByRole("button", { name: /Salvar Tinto do Vale/ })
    .first()
    .click();
  await expect(shop.getByRole("button", { name: /Remover Tinto do Vale/ }).first()).toBeVisible();
});

test("cliente usa cupom, paga e recebe a confirmação", async () => {
  await addWine(shop, "750 ml");
  const bag = shop.getByRole("dialog", { name: "Sua sacola" });
  await expect(bag).toContainText("750 ml");
  await bag.getByLabel("Cupom de desconto").fill("bemvindo10");
  await bag.getByRole("button", { name: "Aplicar" }).click();
  await expect(bag).toContainText("BEMVINDO10");
  await checkout(shop);
  // 70,00 com 10% de desconto, mais 15,00 de entrega.
  await expect(shop.locator("#total")).toHaveText("7800");
  expect(await stockOf("750 ml")).toEqual([10, 1, 9]);
  await shop.getByRole("button", { name: "Pagar agora" }).click();
  await expect(shop).toHaveURL(/pedido\/confirmado/);
  await expect(shop.getByRole("heading", { level: 1 })).not.toContainText("Confirmando");
  expect(await stockOf("750 ml")).toEqual([9, 0, 9]);
  expect(await stockOf("375 ml")).toEqual([3, 0, 3]);
});

test("admin separa, embala, envia e entrega", async () => {
  await openLastOrder();
  await store.getByRole("button", { name: "Começar a separar" }).click();
  await expect(store.getByRole("heading", { name: "Separação e conferência" })).toBeVisible();
  await expect(store.getByText("TV-750")).toBeVisible();
  await store.getByLabel(/Conferir 1 de Tinto do Vale 750 ml/).check();
  await store.getByRole("button", { name: "Marcar como embalado" }).click();
  await store.getByRole("button", { name: "Marcar como enviado" }).click();
  await store.getByRole("button", { name: "Confirmar entrega" }).click();
  await expect(store.getByText("Entregue").first()).toBeVisible();

  await go(shop, "/minha-conta");
  await expect(shop.getByText("Entregue").first()).toBeVisible();
  await expect(shop.getByText(/Tinto do Vale/).first()).toBeVisible();

  await go(store, `${panel}/notificacoes`);
  await expect(store.getByText(customer.email).first()).toBeVisible();
});

test("desistir do pagamento devolve a reserva; reembolso devolve o estoque", async () => {
  await addWine(shop, "375 ml");
  await checkout(shop);
  expect(await stockOf("375 ml")).toEqual([3, 1, 2]);
  await openLastOrder();
  await store.getByRole("button", { name: "Cancelar pedido" }).click();
  await store.getByRole("alertdialog").getByRole("button", { name: "Cancelar pedido" }).click();
  await expect(store.getByText("Cancelado").first()).toBeVisible();
  expect(await stockOf("375 ml")).toEqual([3, 0, 3]);

  await checkout(shop);
  await shop.getByRole("button", { name: "Pagar agora" }).click();
  await expect(shop).toHaveURL(/pedido\/confirmado/);
  await expect.poll(() => stockOf("375 ml")).toEqual([2, 0, 2]);
  await openLastOrder();
  await store.getByRole("button", { name: "Reembolsar cliente" }).click();
  await store.getByRole("alertdialog").getByRole("button", { name: "Reembolsar cliente" }).click();
  await expect(store.getByText("Reembolsado").first()).toBeVisible();
  expect(await stockOf("375 ml")).toEqual([3, 0, 3]);
});

test("categoria desativada some do menu e o produto continua à venda", async () => {
  await go(store, `${panel}/categorias`);
  await store.getByRole("button", { name: "Editar Vinhos" }).click();
  await dialog(store).getByLabel("Ativa").click();
  await dialog(store).getByRole("button", { name: "Salvar" }).click();
  await saved(store);
  expect((await shop.request.get("/categoria/vinhos")).status()).toBe(404);
  expect((await shop.request.get("/produto/tinto-do-vale")).status()).toBe(200);
});

test("admin reordena a página inicial e a loja acompanha", async () => {
  await go(store, `${panel}/home`);
  await store.getByRole("button", { name: "Nova seção" }).click();
  await dialog(store).getByLabel("Tipo").selectOption("products");
  await dialog(store).getByLabel("Origem dos produtos").selectOption("brand");
  await dialog(store).getByLabel("Qual").selectOption({ label: "Vinícola do Vale" });
  await dialog(store).getByLabel("Título", { exact: true }).fill("Escolhas da semana");
  await dialog(store).getByRole("button", { name: "Publicar seção" }).click();
  await saved(store);
  // Sobe a seção e confere que a loja segue a mesma ordem.
  const title = shop.getByRole("heading", { name: "Escolhas da semana" });
  await go(shop, "/");
  const before = (await title.boundingBox())?.y ?? 0;
  for (let step = 0; step < 4; step++) {
    const published = store.waitForResponse((response) => response.url().endsWith("/api/admin"));
    await store.getByRole("button", { name: "Subir Escolhas da semana" }).click();
    await published;
    await store.waitForLoadState("networkidle");
  }
  await go(shop, "/");
  expect((await title.boundingBox())?.y).toBeLessThan(before);
});

test("produto arquivado sai da loja", async () => {
  await go(store, `${panel}/produtos`);
  await store.getByRole("button", { name: /Arquivar Tinto do Vale/ }).click();
  await expect
    .poll(async () => (await shop.request.get("/produto/tinto-do-vale")).status())
    .toBe(404);
  await go(shop, "/minha-conta");
  await expect(shop.getByText(/Tinto do Vale/).first()).toBeVisible();
});

test("nenhuma tela vaza no celular nem tem falha séria de acessibilidade", async () => {
  for (const [page, paths] of [
    [shop, ["/", "/produtos", "/checkout", "/minha-conta", "/entregas"]],
    [
      store,
      [
        "",
        "/produtos",
        "/produto/novo",
        "/categorias",
        "/estoque",
        "/pedidos",
        "/relatorios",
        "/home",
      ].map((path) => panel + path),
    ],
  ] as const) {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of paths) {
      await go(page, path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, path).toBeLessThanOrEqual(1);
      await expectAccessible(page, path);
    }
  }
});

test("recusa corpo grande demais, com ou sem tamanho declarado", async () => {
  const big = "x".repeat(2_000_000);
  const declared = await fetch(`${new URL(shop.url()).origin}/api/cart-quote`, {
    method: "POST",
    body: big,
  });
  expect(declared.status).toBe(413);
  const streamed = await fetch(`${new URL(shop.url()).origin}/api/cart-quote`, {
    method: "POST",
    body: new Blob([big]).stream(),
    // @ts-expect-error exigido pelo Node para corpo em fluxo, ausente nos tipos do DOM.
    duplex: "half",
  });
  expect(streamed.status).toBe(413);
});
