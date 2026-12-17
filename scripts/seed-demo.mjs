// Catálogo de demonstração, criado pela própria API do painel.
// Uso: com o servidor local aberto, node scripts/seed-demo.mjs [http://localhost:8080]
// Só roda em endereço local e não apaga nada. Rodar de novo não duplica os cadastros.
const base = (process.argv[2] || process.env.PUBLIC_SITE_URL || "http://localhost:8080").replace(
  /\/$/,
  "",
);
const { hostname } = new URL(base);
if (process.env.NODE_ENV === "production")
  throw new Error("Dados de demonstração não entram em produção.");
if (!["localhost", "127.0.0.1", "[::1]"].includes(hostname))
  throw new Error(`Dados de demonstração só entram em um servidor local, não em ${hostname}.`);

const username = process.env.ADMIN_INITIAL_USERNAME;
const password = process.env.ADMIN_INITIAL_PASSWORD;
if (!username || !password)
  throw new Error("Defina ADMIN_INITIAL_USERNAME e ADMIN_INITIAL_PASSWORD.");

const login = await fetch(`${base}/api/admin-session`, {
  method: "POST",
  headers: { "Content-Type": "application/json", origin: base },
  body: JSON.stringify({ username, password }),
});
const session = await login.json().catch(() => ({}));
if (!login.ok) throw new Error(`Não foi possível entrar no painel: ${session.error}`);
const cookie = login.headers
  .getSetCookie()
  .map((item) => item.split(";")[0])
  .join("; ");

async function api(path, init) {
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": session.csrfToken,
      origin: base,
      cookie,
    },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(`${body.error} ${body.fields?.join(", ") ?? ""}`);
  return body.data;
}
const ask = (name, filter = {}) =>
  api(`/api/admin?consulta=${name}&filtro=${encodeURIComponent(JSON.stringify(filter))}`);
const act = async (action, input) => {
  try {
    return await api("/api/admin", { method: "POST", body: JSON.stringify({ action, input }) });
  } catch (error) {
    throw new Error(`${action} (${input.name ?? input.code ?? ""}): ${error.message}`);
  }
};

/** Cria só o que ainda não existe com o mesmo nome. */
async function ensure(query, action, items) {
  const ids = new Map((await ask(query)).map((row) => [row.name, row.id]));
  for (const item of items)
    if (!ids.has(item.name)) ids.set(item.name, (await act(action, item)).id);
  return ids;
}

const attribute = await ensure("attributes", "attribute.save", [
  { name: "Tipo de massa", type: "select", options: ["Curta", "Longa", "Recheada", "Lasanha"] },
  { name: "Sem glúten", type: "boolean" },
  { name: "Tempo de cozimento", type: "measure", unit: "min" },
  { name: "Picância", type: "select", options: ["Suave", "Média", "Forte"] },
  { name: "Teor alcoólico", type: "measure", unit: "% vol" },
  { name: "Combina com", type: "multiselect", options: ["Carnes", "Peixes", "Queijos", "Saladas"] },
  { name: "Ano da safra", type: "number" },
]);
const link = (name, extra = {}) => ({
  attributeId: attribute.get(name),
  required: false,
  showOnProduct: true,
  filterable: true,
  ...extra,
});

const category = await ensure("categories", "category.save", [
  {
    name: "Massas",
    icon: "Wheat",
    featured: true,
    description: "Secas e frescas, para o almoço de domingo ou o jantar de terça.",
    attributes: [link("Tipo de massa"), link("Sem glúten"), link("Tempo de cozimento")],
  },
  {
    name: "Molhos",
    icon: "Droplets",
    featured: true,
    description: "De tomate, de ervas e de pimenta.",
    attributes: [link("Picância"), link("Combina com")],
  },
  {
    name: "Bebidas",
    icon: "Wine",
    featured: true,
    description: "Vinhos, cervejas e opções sem álcool.",
    attributes: [link("Teor alcoólico", { filterable: false }), link("Combina com")],
  },
  {
    name: "Temperos",
    icon: "Flame",
    featured: true,
    description: "Pimentas, ervas e misturas da casa.",
    attributes: [link("Picância")],
  },
]);
const sub = (parent, name, extra = {}) => ({ name, parentId: category.get(parent), ...extra });
for (const [name, id] of await ensure("categories", "category.save", [
  sub("Massas", "Massas secas"),
  sub("Massas", "Massas frescas"),
  sub("Molhos", "Molhos de tomate"),
  sub("Molhos", "Pestos e cremes"),
  sub("Bebidas", "Vinhos", { attributes: [link("Ano da safra", { filterable: false })] }),
  sub("Bebidas", "Sem álcool"),
  sub("Temperos", "Pimentas"),
  sub("Temperos", "Ervas e especiarias"),
]))
  category.set(name, id);
for (const [name, id] of await ensure("categories", "category.save", [
  sub("Vinhos", "Vinhos tintos"),
  sub("Vinhos", "Vinhos brancos"),
]))
  category.set(name, id);

const brand = await ensure("brands", "brand.save", [
  { name: "Casa Demo", active: true },
  { name: "Trattoria Exemplo", active: true },
  { name: "Vinícola Modelo", active: true },
]);

const products = [
  {
    name: "Espaguete de grano duro",
    category: "Massas secas",
    brand: "Trattoria Exemplo",
    shortDescription: "Massa longa de sêmola, com textura que segura o molho.",
    ingredients: "Sêmola de trigo de grano duro.",
    allergens: "Contém glúten.",
    storage: "Local seco e fresco.",
    featured: true,
    tags: ["massa", "italiana"],
    attributes: { "Tipo de massa": "Longa", "Sem glúten": false, "Tempo de cozimento": 9 },
    variants: [
      {
        name: "500 g",
        sku: "DEMO-ESP-500",
        priceCents: 1490,
        costCents: 820,
        weightG: 500,
        initialStock: 40,
        minStock: 8,
      },
      {
        name: "1 kg",
        sku: "DEMO-ESP-1000",
        priceCents: 2690,
        costCents: 1500,
        weightG: 1000,
        initialStock: 15,
        minStock: 5,
      },
    ],
  },
  {
    name: "Penne sem glúten",
    category: "Massas secas",
    brand: "Trattoria Exemplo",
    shortDescription: "De arroz e milho, pronto em oito minutos.",
    isNew: true,
    tags: ["massa", "sem glúten"],
    attributes: { "Tipo de massa": "Curta", "Sem glúten": true, "Tempo de cozimento": 8 },
    variants: [
      {
        sku: "DEMO-PEN-SG",
        priceCents: 1890,
        costCents: 1100,
        weightG: 400,
        initialStock: 4,
        minStock: 6,
      },
    ],
  },
  {
    name: "Ravioli de queijo",
    category: "Massas frescas",
    brand: "Casa Demo",
    shortDescription: "Recheio de queijo e noz-moscada.",
    featured: true,
    tags: ["massa", "fresca"],
    attributes: { "Tipo de massa": "Recheada", "Sem glúten": false, "Tempo de cozimento": 4 },
    variants: [
      {
        sku: "DEMO-RAV-QJ",
        priceCents: 3290,
        costCents: 1900,
        weightG: 500,
        initialStock: 12,
        minStock: 4,
      },
    ],
  },
  {
    name: "Molho de tomate rústico",
    category: "Molhos de tomate",
    brand: "Casa Demo",
    shortDescription: "Tomate, azeite e manjericão, cozidos devagar.",
    featured: true,
    tags: ["molho", "tomate"],
    attributes: { Picância: "Suave", "Combina com": ["Carnes", "Queijos"] },
    variants: [
      {
        sku: "DEMO-MOL-TOM",
        priceCents: 2190,
        promoPriceCents: 1790,
        costCents: 980,
        volumeMl: 340,
        initialStock: 30,
        minStock: 6,
      },
    ],
  },
  {
    name: "Pesto de manjericão",
    category: "Pestos e cremes",
    brand: "Trattoria Exemplo",
    shortDescription: "Manjericão, castanhas e queijo curado.",
    allergens: "Contém castanhas e leite.",
    isNew: true,
    tags: ["molho", "pesto"],
    attributes: { Picância: "Suave", "Combina com": ["Peixes", "Saladas"] },
    variants: [
      {
        sku: "DEMO-PES-MAN",
        priceCents: 2990,
        costCents: 1600,
        weightG: 180,
        initialStock: 18,
        minStock: 4,
      },
    ],
  },
  {
    name: "Vinho tinto da serra",
    category: "Vinhos tintos",
    brand: "Vinícola Modelo",
    shortDescription: "Encorpado, com final de frutas vermelhas.",
    originCountry: "Brasil",
    featured: true,
    tags: ["vinho", "presente"],
    attributes: {
      "Teor alcoólico": 13.5,
      "Combina com": ["Carnes", "Queijos"],
      "Ano da safra": 2022,
    },
    variants: [
      {
        name: "375 ml",
        sku: "DEMO-VTS-375",
        priceCents: 4590,
        costCents: 2600,
        volumeMl: 375,
        initialStock: 10,
        minStock: 3,
      },
      {
        name: "750 ml",
        sku: "DEMO-VTS-750",
        priceCents: 7990,
        promoPriceCents: 6990,
        costCents: 4400,
        volumeMl: 750,
        initialStock: 22,
        minStock: 5,
      },
    ],
  },
  {
    name: "Vinho branco leve",
    category: "Vinhos brancos",
    brand: "Vinícola Modelo",
    shortDescription: "Fresco e cítrico, para servir bem gelado.",
    originCountry: "Brasil",
    attributes: {
      "Teor alcoólico": 12,
      "Combina com": ["Peixes", "Saladas"],
      "Ano da safra": 2023,
    },
    variants: [
      {
        sku: "DEMO-VBL-750",
        priceCents: 6490,
        costCents: 3700,
        volumeMl: 750,
        initialStock: 0,
        minStock: 3,
      },
    ],
  },
  {
    name: "Suco de uva integral",
    category: "Sem álcool",
    brand: "Vinícola Modelo",
    shortDescription: "Só uva, sem açúcar adicionado.",
    variants: [
      {
        sku: "DEMO-SUC-UVA",
        priceCents: 2290,
        costCents: 1300,
        volumeMl: 1000,
        initialStock: 25,
        minStock: 6,
      },
    ],
  },
  {
    name: "Pimenta-do-reino em grãos",
    category: "Pimentas",
    brand: "Casa Demo",
    shortDescription: "Para moer na hora.",
    tags: ["tempero"],
    attributes: { Picância: "Média" },
    variants: [
      {
        name: "50 g",
        sku: "DEMO-PIM-50",
        priceCents: 990,
        costCents: 420,
        weightG: 50,
        initialStock: 35,
        minStock: 10,
      },
      {
        name: "200 g",
        sku: "DEMO-PIM-200",
        priceCents: 2990,
        costCents: 1400,
        weightG: 200,
        initialStock: 9,
        minStock: 4,
      },
    ],
  },
  {
    name: "Orégano seco",
    category: "Ervas e especiarias",
    brand: "Casa Demo",
    shortDescription: "Folhas inteiras e perfumadas.",
    tags: ["tempero", "italiana"],
    variants: [
      {
        sku: "DEMO-ORE-30",
        priceCents: 790,
        costCents: 300,
        weightG: 30,
        initialStock: 50,
        minStock: 10,
      },
    ],
  },
];
const saved = new Map();
const find = async (name) => {
  const { products: rows } = await ask("products", { busca: name, porPagina: 5 });
  return rows.find((row) => row.name === name)?.id;
};
for (const { category: categoryName, brand: brandName, attributes = {}, ...product } of products) {
  const id =
    (await find(product.name)) ??
    (
      await act("product.save", {
        ...product,
        categoryId: category.get(categoryName),
        brandId: brand.get(brandName),
        attributes: Object.fromEntries(
          Object.entries(attributes).map(([name, value]) => [attribute.get(name), value]),
        ),
      })
    ).id;
  saved.set(product.name, id);
}

const combo = "Combo noite de massas";
if (!(await find(combo))) {
  const variants = await ask("variants", { busca: "demo", simples: true });
  const bySku = (sku) => variants.find((row) => row.sku === sku)?.variantId;
  const bundle = ["DEMO-ESP-500", "DEMO-MOL-TOM", "DEMO-VTS-750"].flatMap((sku) => {
    const variantId = bySku(sku);
    return variantId ? [{ variantId, quantity: 1 }] : [];
  });
  const { id } = await act("product.save", {
    type: "combo",
    name: combo,
    shortDescription: "Espaguete, molho rústico e um tinto para acompanhar.",
    categoryId: category.get("Massas"),
    featured: true,
    variants: [{ sku: "DEMO-COMBO-MASSA", priceCents: 9990 }],
    bundle,
  });
  saved.set(combo, id);
}

await ensure("collections", "collection.save", [
  {
    name: "Para presentear",
    description: "Sugestões prontas para embrulhar.",
    active: true,
    productIds: ["Vinho tinto da serra", "Pesto de manjericão", combo].flatMap(
      (name) => saved.get(name) ?? [],
    ),
  },
]);
console.log(`Demonstração pronta: ${saved.size} produtos em ${base}.`);
