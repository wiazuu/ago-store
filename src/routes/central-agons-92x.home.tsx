import { createFileRoute, Link } from "@tanstack/react-router";
import { ExternalLink, GripVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ContentForm } from "@/components/admin/ContentForm";
import { ItemList } from "@/components/admin/ItemList";
import {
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
  type Choice,
} from "@/components/admin/pickers";
import {
  Badge,
  ConfirmDialog,
  EmptyState,
  FormPanel,
  PageHeader,
  Panel,
  QueryState,
  same,
  type Confirmation,
} from "@/components/admin/ui";
import { iconOptions } from "@/components/ContentIcon";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAdminAction, useAdminQuery, type ActionInput } from "@/lib/admin-client";

export const Route = createFileRoute("/central-agons-92x/home")({ component: HomePage });

type Section = ActionInput<"home.sections">["sections"][number];
type Type = Section["type"];
type Source = NonNullable<Section["source"]>;

const types: { value: Type; label: string; hint: string }[] = [
  { value: "products", label: "Produtos", hint: "Escolha abaixo de onde eles vêm." },
  { value: "categories", label: "Categorias", hint: "Sem escolha, usa as marcadas como destaque." },
  { value: "brands", label: "Marcas", hint: "Sem escolha, usa todas as ativas." },
  {
    value: "hero",
    label: "Banner principal",
    hint: "Usa o banner principal e os banners de topo.",
  },
  { value: "banner", label: "Banner intermediário", hint: "Usa o banner intermediário." },
  { value: "benefits", label: "Diferenciais", hint: "Usa a lista de diferenciais." },
  { value: "delivery", label: "Entrega e retirada", hint: "Usa as regiões e prazos da Logística." },
  { value: "howItWorks", label: "Como funciona", hint: "Usa as etapas de atendimento." },
  { value: "testimonials", label: "Depoimentos", hint: "Usa os depoimentos." },
  { value: "about", label: "Sobre a loja", hint: "Usa o texto sobre a loja." },
  { value: "faq", label: "Perguntas frequentes", hint: "Usa as perguntas." },
];
const sources: { value: Source; label: string }[] = [
  { value: "featured", label: "Produtos em destaque" },
  { value: "new", label: "Lançamentos" },
  { value: "promo", label: "Em promoção" },
  { value: "bestsellers", label: "Mais vendidos" },
  { value: "category", label: "Uma categoria ou subcategoria" },
  { value: "brand", label: "Uma marca" },
  { value: "collection", label: "Uma coleção" },
  { value: "manual", label: "Escolhidos um a um" },
];
const typeLabel = (type: Type) => types.find((item) => item.value === type)?.label ?? type;

function HomePage() {
  return (
    <>
      <PageHeader
        title="Página inicial e SEO"
        description="Monte a página com seções na ordem que quiser e escreva os textos que elas usam."
      >
        <Button asChild variant="outline">
          <a href="/" target="_blank" rel="noreferrer">
            <ExternalLink /> Ver loja
          </a>
        </Button>
      </PageHeader>
      <Sections />
      <Texts />
    </>
  );
}

function Sections() {
  const query = useAdminQuery("homeSections");
  const [editing, setEditing] = useState<{ index: number; value: Section } | null>(null);
  const [confirming, setConfirming] = useState<Confirmation | null>(null);
  const save = useAdminAction("home.sections", { success: "Página inicial atualizada." });
  return (
    <Panel
      title="Seções"
      description="Uma seção ligada mas sem conteúdo não aparece na loja."
      actions={
        <Button
          size="sm"
          onClick={() =>
            setEditing({
              index: -1,
              value: {
                type: "products",
                kicker: "",
                title: "",
                subtitle: "",
                source: "featured",
                sourceId: null,
                itemIds: [],
                itemLimit: 8,
                active: true,
              },
            })
          }
        >
          <Plus /> Nova seção
        </Button>
      }
    >
      <QueryState query={query}>
        {(rows) => {
          const sections: Section[] = rows.map(
            ({ sortOrder: _order, createdAt: _created, updatedAt: _updated, ...row }) => row,
          );
          const publish = (next: Section[]) => save.mutate({ sections: next });
          return (
            <>
              {sections.length === 0 && <EmptyState title="A página inicial está sem seções" />}
              <ol className="divide-y">
                {sections.map((section, index) => (
                  <li key={section.id} className="flex flex-wrap items-center gap-2 py-2">
                    <GripVertical className="hidden h-4 w-4 text-muted-foreground sm:block" />
                    <Switch
                      checked={section.active}
                      disabled={save.isPending}
                      aria-label={`Mostrar ${section.title || typeLabel(section.type)}`}
                      onCheckedChange={(active) =>
                        publish(
                          sections.map((item, i) => (i === index ? { ...item, active } : item)),
                        )
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setEditing({ index, value: section })}
                      className={`min-w-0 flex-1 px-1 text-left ${section.active ? "" : "opacity-55"}`}
                    >
                      <span className="font-semibold">
                        {section.title || typeLabel(section.type)}
                      </span>{" "}
                      <Badge>
                        {section.type === "products"
                          ? sources.find((item) => item.value === section.source)?.label
                          : typeLabel(section.type)}
                      </Badge>
                    </button>
                    <MoveButtons
                      index={index}
                      count={sections.length}
                      name={section.title || typeLabel(section.type)}
                      onMove={(to) => publish(move(sections, index, to))}
                    />
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Editar ${section.title || typeLabel(section.type)}`}
                      onClick={() => setEditing({ index, value: section })}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Remover ${section.title || typeLabel(section.type)}`}
                      onClick={() =>
                        setConfirming({
                          title: `Remover a seção ${section.title || typeLabel(section.type)}?`,
                          description:
                            "Os produtos e textos que ela usa não são apagados. Para esconder por um tempo, só desligue.",
                          confirm: "Remover seção",
                          destructive: true,
                          run: () => publish(sections.filter((_, i) => i !== index)),
                        })
                      }
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ol>
              {editing && (
                <SectionForm
                  key={editing.value.id ?? "nova"}
                  initial={editing.value}
                  onClose={() => setEditing(null)}
                  sections={sections}
                  index={editing.index}
                />
              )}
              <ConfirmDialog value={confirming} onClose={() => setConfirming(null)} />
            </>
          );
        }}
      </QueryState>
    </Panel>
  );
}

function SectionForm({
  initial,
  sections,
  index,
  onClose,
}: {
  initial: Section;
  sections: Section[];
  index: number;
  onClose: () => void;
}) {
  const [form, setForm] = useState(initial);
  const save = useAdminAction("home.sections", { success: "Seção publicada.", onDone: onClose });
  const categories = useAdminQuery("categories");
  const brands = useAdminQuery("brands");
  const collections = useAdminQuery("collections");
  const manual = form.type === "products" && form.source === "manual";
  const products = useAdminQuery("sectionProducts", { ids: initial.itemIds }, { enabled: manual });
  const [picked, setPicked] = useState<Choice[]>([]);
  const set = (changes: Partial<Section>) => setForm((current) => ({ ...current, ...changes }));
  const ids = form.itemIds ?? [];
  const tree = categoryOptions(categories.data ?? []);
  const brandOptions = (brands.data ?? [])
    .filter((row) => !row.archived)
    .map((row) => ({ value: row.id, label: row.name }));
  const names = new Map(
    (manual
      ? [...(products.data ?? []).map((row) => ({ id: row.id, label: row.name })), ...picked]
      : form.type === "brands"
        ? brandOptions.map((row) => ({ id: row.value, label: row.label }))
        : tree.map((row) => ({ id: row.value, label: row.label.trim() }))
    ).map((item) => [item.id, item.label]),
  );
  const chosen = ids.map((id) => ({ id, label: names.get(id) ?? "Item indisponível" }));
  const needsTarget =
    form.type === "products" && ["category", "brand", "collection"].includes(form.source ?? "");
  const listOptions = form.type === "brands" ? brandOptions : tree;

  return (
    <FormPanel
      title={index < 0 ? "Nova seção" : "Editar seção"}
      dirty={!same(form, initial)}
      saving={save.isPending}
      error={save.error}
      submitLabel="Publicar seção"
      onClose={onClose}
      onSubmit={() =>
        save.mutate({
          sections:
            index < 0
              ? [...sections, form]
              : sections.map((item, i) => (i === index ? form : item)),
        })
      }
    >
      <SelectField
        label="Tipo"
        value={form.type}
        options={types}
        hint={types.find((item) => item.value === form.type)?.hint}
        onChange={(type) =>
          set({
            type,
            itemIds: [],
            sourceId: null,
            source: type === "products" ? "featured" : null,
          })
        }
      />
      {form.type === "products" && (
        <SelectField
          label="Origem dos produtos"
          value={form.source ?? ""}
          options={sources}
          onChange={(source) => set({ source, sourceId: null, itemIds: [] })}
        />
      )}
      {needsTarget && (
        <SelectField
          label="Qual"
          value={form.sourceId ?? ""}
          placeholder="Escolha"
          options={
            form.source === "category"
              ? tree
              : form.source === "brand"
                ? brandOptions
                : (collections.data ?? [])
                    .filter((row) => !row.archived)
                    .map((row) => ({ value: row.id, label: row.name }))
          }
          onChange={(sourceId) => set({ sourceId: sourceId || null })}
        />
      )}
      {manual && (
        <ProductSearch
          mode="product"
          label="Adicionar produto"
          exclude={ids}
          onPick={(item) => {
            setPicked([...picked, item]);
            set({ itemIds: [...ids, item.id] });
          }}
        />
      )}
      {(form.type === "categories" || form.type === "brands") && (
        <SelectField
          label={form.type === "brands" ? "Adicionar marca" : "Adicionar categoria"}
          value=""
          placeholder="Escolha"
          options={listOptions.filter((option) => !ids.includes(option.value))}
          onChange={(id) => id && set({ itemIds: [...ids, id] })}
        />
      )}
      {(manual || form.type === "categories" || form.type === "brands") && (
        <ChosenList
          items={chosen}
          empty={manual ? "Nenhum produto escolhido." : "Escolha automática."}
          onChange={(items) => set({ itemIds: items.map((item) => item.id) })}
        />
      )}
      {["products", "categories", "brands"].includes(form.type) && (
        <NumberField
          label="Quantos mostrar"
          name="itemLimit"
          hint="De 1 a 24."
          value={form.itemLimit ?? 8}
          onChange={(value) => set({ itemLimit: value ?? 0 })}
        />
      )}
      {form.type !== "hero" && (
        <>
          <TextField
            label="Título"
            maxLength={120}
            value={form.title ?? ""}
            onChange={(title) => set({ title })}
          />
          <TextField
            label="Texto acima do título"
            maxLength={60}
            value={form.kicker ?? ""}
            onChange={(kicker) => set({ kicker })}
          />
          <TextAreaField
            label="Subtítulo"
            rows={2}
            maxLength={240}
            value={form.subtitle ?? ""}
            onChange={(subtitle) => set({ subtitle })}
          />
        </>
      )}
      <SwitchField
        label="Mostrar na loja"
        checked={form.active}
        onChange={(active) => set({ active })}
      />
    </FormPanel>
  );
}

const linkHint = "Uma página da loja, como /produtos, ou um endereço com https://";

function Texts() {
  return (
    <div className="mt-8">
      <ContentForm section="home">
        {(home, set) => (
          <div className="space-y-6">
            <Panel title="Banner principal">
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-4">
                  <TextAreaField
                    label="Título"
                    name="hero.title"
                    rows={2}
                    maxLength={160}
                    value={home.hero.title}
                    onChange={(title) => set({ hero: { ...home.hero, title } })}
                  />
                  <TextAreaField
                    label="Subtítulo"
                    name="hero.subtitle"
                    rows={2}
                    maxLength={400}
                    value={home.hero.subtitle}
                    onChange={(subtitle) => set({ hero: { ...home.hero, subtitle } })}
                  />
                </div>
                <ImageUploadField
                  value={home.hero.image}
                  onChange={(image) => set({ hero: { ...home.hero, image } })}
                />
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {(
                  [
                    ["ctaText", "Texto do botão principal", 40],
                    ["ctaLink", "Link do botão principal", 500],
                    ["ctaSecondaryText", "Texto do segundo botão", 40],
                    ["ctaSecondaryLink", "Link do segundo botão", 500],
                  ] as const
                ).map(([key, label, maxLength]) => (
                  <TextField
                    key={key}
                    label={label}
                    name={`hero.${key}`}
                    maxLength={maxLength}
                    hint={key === "ctaLink" ? linkHint : undefined}
                    value={home.hero[key]}
                    onChange={(value) => set({ hero: { ...home.hero, [key]: value } })}
                  />
                ))}
              </div>
              <p className="mt-4 text-sm text-muted-foreground">
                Para mais de um destaque no topo, crie{" "}
                <Link to="/central-agons-92x/banners" className="font-bold text-primary-dark">
                  banners
                </Link>
                .
              </p>
            </Panel>

            <Panel title="Faixa de aviso no topo">
              <div className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
                <TextField
                  label="Texto"
                  name="promoBar.text"
                  maxLength={160}
                  value={home.promoBar.text}
                  onChange={(text) => set({ promoBar: { ...home.promoBar, text } })}
                />
                <TextField
                  label="Link"
                  name="promoBar.link"
                  value={home.promoBar.link}
                  onChange={(link) => set({ promoBar: { ...home.promoBar, link } })}
                />
                <SwitchField
                  className="pb-3"
                  label="Mostrar"
                  checked={home.promoBar.active}
                  onChange={(active) => set({ promoBar: { ...home.promoBar, active } })}
                />
              </div>
            </Panel>

            <Panel
              title="Diferenciais"
              description="Só o que a loja realmente oferece, como entrega própria ou seleção de produtores."
            >
              <ItemList
                items={home.benefits}
                addLabel="Adicionar diferencial"
                itemLabel="diferencial"
                create={() => ({
                  id: crypto.randomUUID(),
                  icon: "Truck",
                  title: "",
                  description: "",
                })}
                onChange={(benefits) => set({ benefits })}
              >
                {(item, update) => (
                  <>
                    <TextField
                      label="Título"
                      maxLength={80}
                      value={item.title}
                      onChange={(title) => update({ title })}
                    />
                    <IconField value={item.icon} onChange={(icon) => update({ icon })} />
                    <TextField
                      className="sm:col-span-2"
                      label="Descrição"
                      maxLength={240}
                      value={item.description}
                      onChange={(description) => update({ description })}
                    />
                  </>
                )}
              </ItemList>
            </Panel>

            <Panel title="Como funciona">
              <ItemList
                items={home.howItWorks}
                addLabel="Adicionar etapa"
                itemLabel="etapa"
                create={() => ({
                  id: crypto.randomUUID(),
                  step: home.howItWorks.length + 1,
                  icon: "ShoppingBag",
                  title: "",
                  description: "",
                })}
                onChange={(items) =>
                  set({ howItWorks: items.map((item, index) => ({ ...item, step: index + 1 })) })
                }
              >
                {(item, update) => (
                  <>
                    <TextField
                      label={`Etapa ${item.step}`}
                      maxLength={80}
                      value={item.title}
                      onChange={(title) => update({ title })}
                    />
                    <IconField value={item.icon} onChange={(icon) => update({ icon })} />
                    <TextField
                      className="sm:col-span-2"
                      label="Descrição"
                      maxLength={300}
                      value={item.description}
                      onChange={(description) => update({ description })}
                    />
                  </>
                )}
              </ItemList>
            </Panel>

            <Panel title="Sobre a loja">
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-4">
                  <TextField
                    label="Título"
                    maxLength={160}
                    value={home.aboutShort.title}
                    onChange={(title) => set({ aboutShort: { ...home.aboutShort, title } })}
                  />
                  <TextAreaField
                    label="Texto"
                    rows={6}
                    maxLength={2000}
                    value={home.aboutShort.text}
                    onChange={(text) => set({ aboutShort: { ...home.aboutShort, text } })}
                  />
                </div>
                <ImageUploadField
                  value={home.aboutShort.image}
                  onChange={(image) => set({ aboutShort: { ...home.aboutShort, image } })}
                />
              </div>
            </Panel>

            <Panel title="Banner intermediário">
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-4">
                  <SwitchField
                    label="Mostrar"
                    checked={home.midBanner.active}
                    onChange={(active) => set({ midBanner: { ...home.midBanner, active } })}
                  />
                  {(
                    [
                      ["title", "Título", 160],
                      ["subtitle", "Subtítulo", 400],
                      ["ctaText", "Texto do botão", 40],
                      ["ctaLink", "Link do botão", 500],
                    ] as const
                  ).map(([key, label, maxLength]) => (
                    <TextField
                      key={key}
                      label={label}
                      name={`midBanner.${key}`}
                      maxLength={maxLength}
                      value={home.midBanner[key]}
                      onChange={(value) => set({ midBanner: { ...home.midBanner, [key]: value } })}
                    />
                  ))}
                </div>
                <ImageUploadField
                  value={home.midBanner.image}
                  onChange={(image) => set({ midBanner: { ...home.midBanner, image } })}
                />
              </div>
            </Panel>

            <Panel title="Depoimentos" description="Publique só depoimentos reais e autorizados.">
              <ItemList
                items={home.testimonials}
                addLabel="Adicionar depoimento"
                itemLabel="depoimento"
                create={() => ({
                  id: crypto.randomUUID(),
                  name: "",
                  role: "",
                  text: "",
                  rating: 5,
                })}
                onChange={(testimonials) => set({ testimonials })}
              >
                {(item, update) => (
                  <>
                    <TextField
                      label="Nome"
                      maxLength={80}
                      value={item.name}
                      onChange={(name) => update({ name })}
                    />
                    <TextField
                      label="Cidade ou referência"
                      maxLength={80}
                      value={item.role}
                      onChange={(role) => update({ role })}
                    />
                    <TextAreaField
                      className="sm:col-span-2"
                      label="Depoimento"
                      maxLength={600}
                      value={item.text}
                      onChange={(text) => update({ text })}
                    />
                    <SelectField
                      label="Nota"
                      value={String(item.rating)}
                      options={["5", "4", "3", "2", "1"].map((value) => ({ value, label: value }))}
                      onChange={(rating) => update({ rating: Number(rating) })}
                    />
                  </>
                )}
              </ItemList>
            </Panel>

            <Panel title="Perguntas frequentes">
              <ItemList
                items={home.faq}
                addLabel="Adicionar pergunta"
                itemLabel="pergunta"
                create={() => ({ id: crypto.randomUUID(), question: "", answer: "" })}
                onChange={(faq) => set({ faq })}
              >
                {(item, update) => (
                  <>
                    <TextField
                      className="sm:col-span-2"
                      label="Pergunta"
                      maxLength={200}
                      value={item.question}
                      onChange={(question) => update({ question })}
                    />
                    <TextAreaField
                      className="sm:col-span-2"
                      label="Resposta"
                      maxLength={2000}
                      value={item.answer}
                      onChange={(answer) => update({ answer })}
                    />
                  </>
                )}
              </ItemList>
            </Panel>

            <Panel title="SEO da loja" description="Como a página inicial aparece nos buscadores.">
              <div className="grid gap-4 lg:grid-cols-2">
                <TextField
                  label="Título"
                  name="seoTitle"
                  maxLength={120}
                  value={home.seoTitle}
                  onChange={(seoTitle) => set({ seoTitle })}
                />
                <TextAreaField
                  label="Descrição"
                  name="seoDescription"
                  rows={2}
                  maxLength={300}
                  value={home.seoDescription}
                  onChange={(seoDescription) => set({ seoDescription })}
                />
              </div>
            </Panel>
          </div>
        )}
      </ContentForm>
    </div>
  );
}

function IconField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const known = iconOptions.some((option) => option.value === value);
  return (
    <SelectField
      label="Ícone"
      value={value}
      options={known || !value ? iconOptions : [{ value, label: value }, ...iconOptions]}
      onChange={onChange}
    />
  );
}
