import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Copy, Plus, Trash2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { z } from "zod";
import {
  DateTimeField,
  ErrorMessage,
  FormErrors,
  MoneyField,
  NumberField,
  SelectField,
  SwitchField,
  TextAreaField,
  TextField,
} from "@/components/admin/fields";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
import {
  categoryOptions,
  ChosenList,
  move,
  MoveButtons,
  ProductSearch,
  type AdminCategory,
  type Choice,
} from "@/components/admin/pickers";
import {
  Badge,
  EmptyState,
  PageHeader,
  Panel,
  QueryState,
  same,
  SaveBar,
  useUnsavedWarning,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import {
  useAdminAction,
  useAdminQuery,
  type ActionInput,
  type QueryData,
} from "@/lib/admin-client";

export const Route = createFileRoute("/central-agons-92x/produto/$id")({
  validateSearch: z.object({ tipo: z.enum(["simple", "combo"]).optional().catch(undefined) }),
  component: ProductPage,
});

type Saved = NonNullable<QueryData<"product">>;
type Input = ActionInput<"product.save">;
type Variant = Input["variants"][number] & { key: string; onHand?: number; reserved?: number };
type AttributeValue = string | number | boolean | string[] | null;
type Form = Omit<
  Required<Input>,
  "id" | "variants" | "bundle" | "relatedIds" | "complementaryIds" | "attributes"
> & {
  id?: string;
  variants: Variant[];
  attributes: Record<string, AttributeValue>;
  bundle: (Choice & { quantity: number })[];
  related: Choice[];
  complementary: Choice[];
};

const newVariant = (): Variant => ({
  key: crypto.randomUUID(),
  name: "",
  sku: "",
  barcode: "",
  priceCents: 0,
  promoPriceCents: null,
  costCents: null,
  minStock: 0,
  weightG: null,
  volumeMl: null,
  image: "",
  active: true,
  initialStock: 0,
});

const emptyForm = (type: "simple" | "combo"): Form => ({
  type,
  name: "",
  slug: "",
  categoryId: null,
  categoryIds: [],
  brandId: null,
  shortDescription: "",
  description: "",
  image: "",
  images: [],
  unit: "un",
  maxPerOrder: null,
  promoStartsAt: null,
  promoEndsAt: null,
  dimensions: "",
  manufacturer: "",
  originCountry: "",
  ingredients: "",
  allergens: "",
  shelfLife: "",
  storage: "",
  additionalInfo: "",
  tags: [],
  active: true,
  featured: false,
  isNew: false,
  sortOrder: 0,
  seoTitle: "",
  seoDescription: "",
  seoImage: "",
  variants: [newVariant()],
  attributes: {},
  bundle: [],
  related: [],
  complementary: [],
});

const toForm = (row: Saved): Form => ({
  id: row.id,
  type: row.type,
  name: row.name,
  slug: row.slug,
  categoryId: row.categoryId,
  categoryIds: row.categoryIds,
  brandId: row.brandId,
  shortDescription: row.shortDescription,
  description: row.description,
  image: row.image,
  images: row.images,
  unit: row.unit,
  maxPerOrder: row.maxPerOrder,
  promoStartsAt: row.promoStartsAt,
  promoEndsAt: row.promoEndsAt,
  dimensions: row.dimensions,
  manufacturer: row.manufacturer,
  originCountry: row.originCountry,
  ingredients: row.ingredients,
  allergens: row.allergens,
  shelfLife: row.shelfLife,
  storage: row.storage,
  additionalInfo: row.additionalInfo,
  tags: row.tags,
  active: row.active,
  featured: row.featured,
  isNew: row.isNew,
  sortOrder: row.sortOrder,
  seoTitle: row.seoTitle,
  seoDescription: row.seoDescription,
  seoImage: row.seoImage,
  variants: row.variants.map((item) => ({
    key: item.id,
    id: item.id,
    name: item.name,
    sku: item.sku ?? "",
    barcode: item.barcode ?? "",
    priceCents: item.priceCents,
    promoPriceCents: item.promoPriceCents,
    costCents: item.costCents,
    minStock: item.minStock,
    weightG: item.weightG,
    volumeMl: item.volumeMl,
    image: item.image,
    active: item.active,
    onHand: item.stockOnHand,
    reserved: item.stockReserved,
  })),
  attributes: row.attributes as Record<string, AttributeValue>,
  bundle: row.bundle.map((item) => ({
    id: item.variantId,
    label: item.label,
    quantity: item.quantity,
  })),
  related: row.related.map(({ id, name }) => ({ id, label: name })),
  complementary: row.complementary.map(({ id, name }) => ({ id, label: name })),
});

const toInput = ({
  bundle,
  related,
  complementary,
  variants,
  attributes,
  ...form
}: Form): Input => ({
  ...form,
  variants: variants.map(({ key: _key, onHand: _onHand, reserved: _reserved, ...item }) => item),
  attributes,
  bundle:
    form.type === "combo" ? bundle.map(({ id, quantity }) => ({ variantId: id, quantity })) : [],
  relatedIds: related.map((item) => item.id),
  complementaryIds: complementary.map((item) => item.id),
});

function ProductPage() {
  const { id } = Route.useParams();
  const { tipo = "simple" } = Route.useSearch();
  const creating = id === "novo";
  const query = useAdminQuery("product", { id }, { enabled: !creating, keep: false });
  if (creating) return <ProductForm key={tipo} initial={emptyForm(tipo)} />;
  return (
    <QueryState query={query}>
      {(row) =>
        row ? (
          <ProductForm key={row.id} initial={toForm(row)} archived={Boolean(row.archivedAt)} />
        ) : (
          <EmptyState
            title="Produto não encontrado"
            action={
              <Button asChild variant="outline">
                <Link to="/central-agons-92x/produtos">Voltar para produtos</Link>
              </Button>
            }
          />
        )
      }
    </QueryState>
  );
}

function ProductForm({ initial, archived }: { initial: Form; archived?: boolean }) {
  const navigate = useNavigate();
  const [base, setBase] = useState(initial);
  const [form, setForm] = useState(initial);
  const dirty = !same(form, base);
  useUnsavedWarning(dirty);
  // Depois de salvar, os dados do servidor viram a nova base, a menos que já haja outra edição.
  const incoming = JSON.stringify(initial);
  const [seen, setSeen] = useState(incoming);
  if (incoming !== seen && initial.id) {
    setSeen(incoming);
    if (!dirty) {
      setBase(initial);
      setForm(initial);
    }
  }
  const submitted = useRef(form);
  const save = useAdminAction("product.save", {
    success: "Produto salvo e publicado.",
    onDone: (row) => {
      setBase(submitted.current);
      if (!submitted.current.id)
        void navigate({
          to: "/central-agons-92x/produto/$id",
          params: { id: row.id },
          replace: true,
          ignoreBlocker: true,
        });
    },
  });
  const categories = useAdminQuery("categories");
  const brands = useAdminQuery("brands");
  const attributes = useAdminQuery("attributes");
  const set = (changes: Partial<Form>) => setForm((current) => ({ ...current, ...changes }));
  const combo = form.type === "combo";
  const rows = useMemo(() => categories.data ?? [], [categories.data]);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submitted.current = form;
        save.mutate(toInput(form));
      }}
    >
      <FormErrors error={save.error}>
        <Link
          to={combo ? "/central-agons-92x/combos" : "/central-agons-92x/produtos"}
          className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-secondary"
        >
          <ArrowLeft className="h-4 w-4" /> {combo ? "Combos" : "Produtos"}
        </Link>
        <PageHeader title={form.name || (combo ? "Novo combo" : "Novo produto")}>
          {archived && <Badge tone="warn">Arquivado</Badge>}
          {form.id && (
            <Button asChild variant="outline">
              <a href={`/produto/${base.slug}`} target="_blank" rel="noreferrer">
                Ver na loja
              </a>
            </Button>
          )}
        </PageHeader>

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-6">
            <Panel title="Identificação">
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  className="sm:col-span-2"
                  label="Nome"
                  name="name"
                  required
                  maxLength={140}
                  value={form.name}
                  onChange={(name) => set({ name })}
                />
                <SelectField
                  label="Categoria principal"
                  name="categoryId"
                  value={form.categoryId ?? ""}
                  placeholder="Sem categoria"
                  options={categoryOptions(rows)}
                  onChange={(categoryId) => set({ categoryId: categoryId || null })}
                />
                <SelectField
                  label="Marca"
                  name="brandId"
                  value={form.brandId ?? ""}
                  placeholder="Sem marca"
                  options={(brands.data ?? [])
                    .filter((brand) => !brand.archived || brand.id === form.brandId)
                    .map((brand) => ({ value: brand.id, label: brand.name }))}
                  onChange={(brandId) => set({ brandId: brandId || null })}
                />
                <ExtraCategories
                  rows={rows}
                  value={form.categoryIds}
                  main={form.categoryId}
                  onChange={(categoryIds) => set({ categoryIds })}
                />
                <TextAreaField
                  className="sm:col-span-2"
                  label="Descrição curta"
                  name="shortDescription"
                  rows={2}
                  maxLength={240}
                  hint="Aparece nos cards e no topo da página do produto."
                  value={form.shortDescription}
                  onChange={(shortDescription) => set({ shortDescription })}
                />
                <TextAreaField
                  className="sm:col-span-2"
                  label="Descrição completa"
                  name="description"
                  rows={6}
                  maxLength={10000}
                  value={form.description}
                  onChange={(description) => set({ description })}
                />
              </div>
            </Panel>

            {combo && (
              <Panel
                title="Produtos do combo"
                description="Cada venda do combo baixa o estoque destes itens."
              >
                <div className="space-y-3">
                  <ProductSearch
                    mode="variant"
                    onlySimple
                    label="Adicionar produto"
                    exclude={form.bundle.map((item) => item.id)}
                    onPick={(item) => set({ bundle: [...form.bundle, { ...item, quantity: 1 }] })}
                  />
                  <ChosenList
                    items={form.bundle}
                    empty="Nenhum produto escolhido."
                    onChange={(items) => set({ bundle: items as Form["bundle"] })}
                    extra={(item) => (
                      <input
                        type="number"
                        min={1}
                        max={99}
                        aria-label={`Quantidade de ${item.label}`}
                        className="h-9 w-16 rounded-lg border bg-card px-2 text-center text-sm"
                        value={form.bundle.find((entry) => entry.id === item.id)?.quantity ?? 1}
                        onChange={(event) =>
                          set({
                            bundle: form.bundle.map((entry) =>
                              entry.id === item.id
                                ? {
                                    ...entry,
                                    quantity: Math.min(99, Math.max(1, Number(event.target.value))),
                                  }
                                : entry,
                            ),
                          })
                        }
                      />
                    )}
                  />
                </div>
              </Panel>
            )}

            <Variants
              combo={combo}
              variants={form.variants}
              onChange={(variants) => set({ variants })}
            />

            <Panel title="Promoção e limites">
              <div className="grid gap-4 sm:grid-cols-2">
                <DateTimeField
                  label="Início da promoção"
                  name="promoStartsAt"
                  hint="Sem datas, o preço promocional vale sempre."
                  value={form.promoStartsAt}
                  onChange={(promoStartsAt) => set({ promoStartsAt })}
                />
                <DateTimeField
                  label="Fim da promoção"
                  name="promoEndsAt"
                  value={form.promoEndsAt}
                  onChange={(promoEndsAt) => set({ promoEndsAt })}
                />
                <NumberField
                  label="Limite por compra"
                  name="maxPerOrder"
                  hint="Vazio, o limite é o estoque."
                  value={form.maxPerOrder}
                  onChange={(maxPerOrder) => set({ maxPerOrder })}
                />
                <TextField
                  label="Unidade de venda"
                  name="unit"
                  maxLength={20}
                  hint="un, kg, pacote, garrafa…"
                  value={form.unit}
                  onChange={(unit) => set({ unit })}
                />
              </div>
            </Panel>

            <AttributeFields
              rows={rows}
              attributes={attributes.data ?? []}
              categories={[form.categoryId, ...form.categoryIds]}
              values={form.attributes}
              onChange={(values) => set({ attributes: values })}
            />

            <Panel
              title="Características"
              description="Preencha o que fizer sentido. Campos vazios não aparecem na loja."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  label="Fabricante"
                  name="manufacturer"
                  value={form.manufacturer}
                  onChange={(manufacturer) => set({ manufacturer })}
                />
                <TextField
                  label="País de origem"
                  name="originCountry"
                  value={form.originCountry}
                  onChange={(originCountry) => set({ originCountry })}
                />
                <TextField
                  label="Dimensões"
                  name="dimensions"
                  placeholder="10 × 20 × 5 cm"
                  value={form.dimensions}
                  onChange={(dimensions) => set({ dimensions })}
                />
                <TextField
                  label="Validade"
                  name="shelfLife"
                  placeholder="12 meses após a fabricação"
                  value={form.shelfLife}
                  onChange={(shelfLife) => set({ shelfLife })}
                />
                <TextAreaField
                  label="Ingredientes"
                  name="ingredients"
                  value={form.ingredients}
                  onChange={(ingredients) => set({ ingredients })}
                />
                <TextAreaField
                  label="Alergênicos"
                  name="allergens"
                  value={form.allergens}
                  onChange={(allergens) => set({ allergens })}
                />
                <TextAreaField
                  label="Conservação"
                  name="storage"
                  value={form.storage}
                  onChange={(storage) => set({ storage })}
                />
                <TextAreaField
                  label="Informações adicionais"
                  name="additionalInfo"
                  value={form.additionalInfo}
                  onChange={(additionalInfo) => set({ additionalInfo })}
                />
              </div>
            </Panel>

            <Panel
              title="Produtos sugeridos"
              description="Deixe vazio para a loja escolher por categoria, marca e etiquetas."
            >
              <div className="grid gap-6 lg:grid-cols-2">
                {(
                  [
                    ["related", "Relacionados"],
                    ["complementary", "Combina com"],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="space-y-3">
                    <ProductSearch
                      mode="product"
                      label={label}
                      exclude={[...form[key].map((item) => item.id), form.id ?? ""]}
                      onPick={(item) => set({ [key]: [...form[key], item] })}
                    />
                    <ChosenList
                      items={form[key]}
                      empty="Escolha automática."
                      onChange={(items) => set({ [key]: items })}
                    />
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          <div className="space-y-6">
            <Panel title="Na loja">
              <div className="space-y-4">
                <SwitchField
                  label="À venda"
                  checked={form.active}
                  onChange={(active) => set({ active })}
                />
                <SwitchField
                  label="Produto em destaque"
                  checked={form.featured}
                  onChange={(featured) => set({ featured })}
                />
                <SwitchField
                  label="Lançamento"
                  checked={form.isNew}
                  onChange={(isNew) => set({ isNew })}
                />
                <TagsField value={form.tags} onChange={(tags) => set({ tags })} />
                <NumberField
                  label="Ordem de exibição"
                  name="sortOrder"
                  hint="Números menores aparecem primeiro."
                  value={form.sortOrder}
                  onChange={(sortOrder) => set({ sortOrder: sortOrder ?? 0 })}
                />
              </div>
            </Panel>
            <Panel title="Fotos">
              <ImageUploadField
                label="Foto principal"
                value={form.image}
                onChange={(image) => set({ image })}
              />
              <Gallery images={form.images} onChange={(images) => set({ images })} />
            </Panel>
            <Panel title="SEO e compartilhamento">
              <div className="space-y-4">
                <TextField
                  label="Endereço (slug)"
                  name="slug"
                  placeholder="criado a partir do nome"
                  value={form.slug}
                  onChange={(slug) => set({ slug })}
                />
                <TextField
                  label="Título para buscadores"
                  name="seoTitle"
                  maxLength={120}
                  value={form.seoTitle}
                  onChange={(seoTitle) => set({ seoTitle })}
                />
                <TextAreaField
                  label="Descrição para buscadores"
                  name="seoDescription"
                  maxLength={300}
                  value={form.seoDescription}
                  onChange={(seoDescription) => set({ seoDescription })}
                />
                <ImageUploadField
                  label="Imagem de compartilhamento"
                  help="Sem ela, a loja usa a foto principal."
                  value={form.seoImage}
                  onChange={(seoImage) => set({ seoImage })}
                />
              </div>
            </Panel>
          </div>
        </div>
        <div className="mt-6">
          <ErrorMessage />
        </div>
        <SaveBar
          dirty={dirty}
          saving={save.isPending}
          onReset={() => setForm(base)}
          label={form.id ? "Salvar alterações" : combo ? "Criar combo" : "Criar produto"}
        />
      </FormErrors>
    </form>
  );
}

function ExtraCategories({
  rows,
  value,
  main,
  onChange,
}: {
  rows: AdminCategory[];
  value: string[];
  main: string | null;
  onChange: (value: string[]) => void;
}) {
  const chosen = value.flatMap((id) => {
    const row = rows.find((item) => item.id === id);
    return row ? [{ id, label: row.name }] : [];
  });
  return (
    <div className="space-y-2 sm:col-span-2">
      <SelectField
        label="Categorias adicionais"
        value=""
        placeholder="Adicionar outra categoria"
        options={categoryOptions(rows).filter(
          (option) => option.value !== main && !value.includes(option.value),
        )}
        onChange={(id) => id && onChange([...value, id])}
      />
      {chosen.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {chosen.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                aria-label={`Remover ${item.label}`}
                className="rounded-full bg-muted px-3 py-1.5 text-xs font-semibold hover:bg-destructive/10 hover:text-destructive"
                onClick={() => onChange(value.filter((id) => id !== item.id))}
              >
                {item.label} ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TagsField({ value, onChange }: { value: string[]; onChange: (value: string[]) => void }) {
  const [text, setText] = useState("");
  const add = () => {
    const tags = text
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item && !value.includes(item));
    if (tags.length) onChange([...value, ...tags]);
    setText("");
  };
  return (
    <div
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          add();
        }
      }}
      onBlur={add}
    >
      <TextField
        label="Etiquetas"
        hint="Digite e tecle Enter. Ajudam na busca e nas sugestões."
        maxLength={40}
        value={text}
        onChange={setText}
      />
      {value.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {value.map((tag) => (
            <li key={tag}>
              <button
                type="button"
                aria-label={`Remover etiqueta ${tag}`}
                className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold hover:bg-destructive/10 hover:text-destructive"
                onClick={() => onChange(value.filter((item) => item !== tag))}
              >
                {tag} ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Gallery({
  images,
  onChange,
}: {
  images: Form["images"];
  onChange: (images: Form["images"]) => void;
}) {
  return (
    <div className="mt-5 space-y-3 border-t pt-5">
      {images.map((image, index) => (
        <div key={image.url} className="flex items-center gap-2">
          <img src={image.url} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover" />
          <input
            aria-label={`Descrição da foto ${index + 1}`}
            placeholder="Descreva a foto"
            maxLength={160}
            className="h-10 min-w-0 flex-1 rounded-lg border bg-background px-3 text-sm"
            value={image.alt ?? ""}
            onChange={(event) =>
              onChange(
                images.map((item, position) =>
                  position === index ? { ...item, alt: event.target.value } : item,
                ),
              )
            }
          />
          <MoveButtons
            index={index}
            count={images.length}
            name={`foto ${index + 1}`}
            onMove={(to) => onChange(move(images, index, to))}
          />
          <button
            type="button"
            aria-label={`Remover foto ${index + 1}`}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-muted hover:text-destructive"
            onClick={() => onChange(images.filter((_, position) => position !== index))}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      {images.length < 20 && (
        <GalleryUpload
          onAdd={(url) =>
            !images.some((item) => item.url === url) && onChange([...images, { url, alt: "" }])
          }
        />
      )}
    </div>
  );
}

function GalleryUpload({ onAdd }: { onAdd: (url: string) => void }) {
  const [typed, setTyped] = useState("");
  const ready = /^https:\/\/\S+\.\S+/.test(typed);
  return (
    <div className="space-y-2">
      <ImageUploadField
        label="Adicionar à galeria"
        value={typed}
        onChange={(url) => {
          // Arquivo enviado entra direto; endereço digitado espera o botão.
          if (url.startsWith("/api/media/")) onAdd(url);
          else setTyped(url);
        }}
      />
      {ready && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            onAdd(typed);
            setTyped("");
          }}
        >
          <Plus /> Adicionar esta imagem
        </Button>
      )}
    </div>
  );
}

function Variants({
  variants,
  combo,
  onChange,
}: {
  variants: Variant[];
  combo: boolean;
  onChange: (variants: Variant[]) => void;
}) {
  const many = variants.length > 1;
  const update = (index: number, changes: Partial<Variant>) =>
    onChange(variants.map((item, i) => (i === index ? { ...item, ...changes } : item)));
  return (
    <Panel
      title={combo ? "Preço do combo" : many ? "Variações" : "Preço e estoque"}
      description={
        combo
          ? undefined
          : many
            ? "Cada variação tem preço, SKU e estoque próprios."
            : "Para vender tamanhos ou sabores diferentes, adicione variações."
      }
      actions={
        !combo && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              const last = variants[variants.length - 1];
              onChange([
                ...variants,
                {
                  ...newVariant(),
                  priceCents: last?.priceCents ?? 0,
                  costCents: last?.costCents ?? null,
                  minStock: last?.minStock ?? 0,
                },
              ]);
            }}
          >
            <Plus /> Adicionar variação
          </Button>
        )
      }
    >
      <div className="space-y-5">
        {variants.map((item, index) => {
          const field = (name: string) => `variants.${index}.${name}`;
          const price = item.promoPriceCents ?? item.priceCents;
          const margin =
            item.costCents && price ? Math.round((1 - item.costCents / price) * 100) : null;
          const label = item.name || `variação ${index + 1}`;
          return (
            <fieldset key={item.key} className={many ? "rounded-2xl border p-4" : ""}>
              {many && (
                <legend className="sr-only">
                  Variação {index + 1}: {item.name}
                </legend>
              )}
              {many && (
                <div className="mb-4 flex flex-wrap items-end gap-3">
                  <TextField
                    className="min-w-48 flex-1"
                    label="Nome da variação"
                    name={field("name")}
                    placeholder="500 g, Tinto, Sem glúten…"
                    maxLength={80}
                    value={item.name ?? ""}
                    onChange={(name) => update(index, { name })}
                  />
                  <span className="flex items-center">
                    <MoveButtons
                      index={index}
                      count={variants.length}
                      name={label}
                      onMove={(to) => onChange(move(variants, index, to))}
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Duplicar ${label}`}
                      onClick={() =>
                        onChange([
                          ...variants.slice(0, index + 1),
                          {
                            ...item,
                            key: crypto.randomUUID(),
                            id: undefined,
                            name: "",
                            sku: "",
                            barcode: "",
                            initialStock: 0,
                            onHand: undefined,
                          },
                          ...variants.slice(index + 1),
                        ])
                      }
                    >
                      <Copy />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Remover ${label}`}
                      onClick={() => {
                        if (
                          !item.id ||
                          window.confirm(
                            `Remover ${label}? Ela sai da loja ao salvar. Os pedidos antigos continuam com ela no histórico.`,
                          )
                        )
                          onChange(variants.filter((_, i) => i !== index));
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </span>
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-3">
                <MoneyField
                  label="Preço de venda"
                  name={field("priceCents")}
                  required
                  value={item.priceCents || null}
                  onChange={(value) => update(index, { priceCents: value ?? 0 })}
                />
                <MoneyField
                  label="Preço promocional"
                  name={field("promoPriceCents")}
                  value={item.promoPriceCents ?? null}
                  onChange={(promoPriceCents) => update(index, { promoPriceCents })}
                />
                <MoneyField
                  label="Preço de custo"
                  name={field("costCents")}
                  hint={
                    margin === null
                      ? "Só aparece no painel."
                      : `Margem de ${margin}% sobre a venda.`
                  }
                  value={item.costCents ?? null}
                  onChange={(costCents) => update(index, { costCents })}
                />
                <TextField
                  label="SKU"
                  name={field("sku")}
                  maxLength={60}
                  value={item.sku ?? ""}
                  onChange={(sku) => update(index, { sku })}
                />
                <TextField
                  label="Código de barras"
                  name={field("barcode")}
                  maxLength={60}
                  value={item.barcode ?? ""}
                  onChange={(barcode) => update(index, { barcode })}
                />
                {!combo && (
                  <>
                    {item.id ? (
                      <div>
                        <div className="text-sm font-medium leading-none">Estoque</div>
                        <div className="mt-1.5 flex h-11 items-center justify-between rounded-xl bg-muted px-3.5 text-sm">
                          <strong>{item.onHand ?? 0}</strong>
                          <Link
                            to="/central-agons-92x/estoque"
                            search={{ busca: item.sku || undefined }}
                            className="text-xs font-bold text-primary-dark hover:underline"
                          >
                            Movimentar
                          </Link>
                        </div>
                        {Boolean(item.reserved) && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {item.reserved} em pedidos aguardando pagamento
                          </p>
                        )}
                      </div>
                    ) : (
                      <NumberField
                        label="Estoque inicial"
                        name={field("initialStock")}
                        value={item.initialStock ?? 0}
                        onChange={(value) => update(index, { initialStock: value ?? 0 })}
                      />
                    )}
                    <NumberField
                      label="Avisar com estoque até"
                      name={field("minStock")}
                      value={item.minStock ?? 0}
                      onChange={(value) => update(index, { minStock: value ?? 0 })}
                    />
                  </>
                )}
                <NumberField
                  label="Peso"
                  suffix="g"
                  name={field("weightG")}
                  value={item.weightG ?? null}
                  onChange={(weightG) => update(index, { weightG })}
                />
                <NumberField
                  label="Volume"
                  suffix="ml"
                  name={field("volumeMl")}
                  value={item.volumeMl ?? null}
                  onChange={(volumeMl) => update(index, { volumeMl })}
                />
              </div>
              {many && (
                <details className="mt-4" open={Boolean(item.image)}>
                  <summary className="cursor-pointer text-sm font-semibold">
                    Foto desta variação
                  </summary>
                  <div className="mt-3 max-w-md">
                    <ImageUploadField
                      label="Foto"
                      value={item.image ?? ""}
                      onChange={(image) => update(index, { image })}
                    />
                  </div>
                </details>
              )}
              {many && (
                <SwitchField
                  className="mt-4 max-w-xs"
                  label="Disponível para venda"
                  checked={item.active ?? true}
                  onChange={(active) => update(index, { active })}
                />
              )}
            </fieldset>
          );
        })}
      </div>
    </Panel>
  );
}

function AttributeFields({
  rows,
  attributes,
  categories,
  values,
  onChange,
}: {
  rows: AdminCategory[];
  attributes: QueryData<"attributes">;
  categories: (string | null)[];
  values: Record<string, AttributeValue>;
  onChange: (values: Record<string, AttributeValue>) => void;
}) {
  // Os atributos obrigatórios vêm da categoria principal e das que estão acima dela.
  const links = new Map<string, boolean>();
  categories.forEach((start, position) => {
    for (let cursor = start; cursor;) {
      const row = rows.find((item) => item.id === cursor);
      if (!row) break;
      for (const link of row.attributes)
        links.set(
          link.attributeId,
          Boolean(links.get(link.attributeId)) || (position === 0 && link.required),
        );
      cursor = row.parentId;
    }
  });
  const shown = attributes.filter(
    (item) => !item.archived && (links.has(item.id) || (values[item.id] ?? null) !== null),
  );
  const others = attributes.filter((item) => !item.archived && !shown.includes(item));
  const set = (id: string, value: AttributeValue) => onChange({ ...values, [id]: value });

  return (
    <Panel
      title="Atributos"
      description={
        shown.length
          ? undefined
          : "A categoria escolhida não pede atributos. Você pode ligá-los em Categorias."
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {shown.map((item) => {
          const value = values[item.id] ?? null;
          const base = {
            label: links.get(item.id) ? `${item.name} (obrigatório)` : item.name,
            name: `attributes.${item.id}`,
          };
          switch (item.type) {
            case "select":
              return (
                <SelectField
                  key={item.id}
                  {...base}
                  placeholder="Não informado"
                  value={String((Array.isArray(value) ? value[0] : value) ?? "")}
                  options={item.options.map((option) => ({ value: option, label: option }))}
                  onChange={(next) => set(item.id, next || null)}
                />
              );
            case "multiselect": {
              const chosen = Array.isArray(value) ? value : [];
              return (
                <fieldset key={item.id}>
                  <legend className="text-sm font-medium">{base.label}</legend>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
                    {item.options.map((option) => (
                      <label
                        key={option}
                        className="flex cursor-pointer items-center gap-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-[var(--secondary)]"
                          checked={chosen.includes(option)}
                          onChange={(event) => {
                            const next = event.target.checked
                              ? [...chosen, option]
                              : chosen.filter((entry) => entry !== option);
                            set(item.id, next.length ? next : null);
                          }}
                        />
                        {option}
                      </label>
                    ))}
                  </div>
                </fieldset>
              );
            }
            case "boolean":
              return (
                <SelectField
                  key={item.id}
                  {...base}
                  placeholder="Não informado"
                  value={value === null ? "" : String(value)}
                  options={[
                    { value: "true", label: "Sim" },
                    { value: "false", label: "Não" },
                  ]}
                  onChange={(next) => set(item.id, next === "" ? null : next === "true")}
                />
              );
            case "number":
            case "measure":
              return (
                <DecimalAttribute
                  key={item.id}
                  {...base}
                  unit={item.unit}
                  value={value === null ? null : Number(value)}
                  onChange={(next) => set(item.id, next)}
                />
              );
            default:
              return (
                <TextField
                  key={item.id}
                  {...base}
                  type={item.type === "date" ? "date" : "text"}
                  value={String(value ?? "")}
                  onChange={(next) => set(item.id, next || null)}
                />
              );
          }
        })}
      </div>
      {others.length > 0 && (
        <SelectField
          className="mt-4 max-w-sm"
          label="Incluir outro atributo"
          value=""
          placeholder="Escolher"
          options={others.map((item) => ({ value: item.id, label: item.name }))}
          onChange={(id) => {
            const item = others.find((entry) => entry.id === id);
            if (item)
              set(
                id,
                item.type === "boolean"
                  ? true
                  : item.type === "multiselect" || item.type === "select"
                    ? item.type === "select"
                      ? (item.options[0] ?? "")
                      : item.options.slice(0, 1)
                    : item.type === "number" || item.type === "measure"
                      ? 0
                      : "",
              );
          }}
        />
      )}
    </Panel>
  );
}

function DecimalAttribute({
  value,
  unit,
  onChange,
  ...base
}: {
  label: string;
  name: string;
  value: number | null;
  unit: string;
  onChange: (value: number | null) => void;
}) {
  // NumberField guarda inteiros; a escala de 1000 preserva três casas decimais.
  return (
    <NumberField
      {...base}
      suffix={unit || undefined}
      scale={1000}
      value={value === null ? null : Math.round(value * 1000)}
      onChange={(next) => onChange(next === null ? null : next / 1000)}
    />
  );
}
