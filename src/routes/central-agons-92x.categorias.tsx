import { createFileRoute } from "@tanstack/react-router";
import { Archive, CornerDownRight, EyeOff, Pencil, Plus, RotateCcw, Star } from "lucide-react";
import { useState } from "react";
import { ContentIcon, iconOptions } from "@/components/ContentIcon";
import { SelectField, SwitchField, TextAreaField, TextField } from "@/components/admin/fields";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
import {
  categoryOptions,
  categoryTree,
  move,
  MoveButtons,
  type AdminCategory,
} from "@/components/admin/pickers";
import {
  Badge,
  ConfirmDialog,
  EmptyState,
  FormPanel,
  PageHeader,
  QueryState,
  same,
  type Confirmation,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { useAdminAction, useAdminQuery, type ActionInput } from "@/lib/admin-client";

export const Route = createFileRoute("/central-agons-92x/categorias")({ component: Categories });

type Input = ActionInput<"category.save">;
const blank = (parentId: string | null): Input => ({
  parentId,
  name: "",
  slug: "",
  description: "",
  image: "",
  icon: "",
  active: true,
  showInMenu: true,
  featured: false,
  seoTitle: "",
  seoDescription: "",
  seoText: "",
  attributes: [],
});
const toInput = (row: AdminCategory): Input => ({
  id: row.id,
  parentId: row.parentId,
  name: row.name,
  slug: row.slug,
  description: row.description,
  image: row.image,
  icon: row.icon,
  active: row.active,
  showInMenu: row.showInMenu,
  featured: row.featured,
  seoTitle: row.seoTitle,
  seoDescription: row.seoDescription,
  seoText: row.seoText,
  attributes: row.attributes.map(({ attributeId, required, showOnProduct, filterable }) => ({
    attributeId,
    required,
    showOnProduct,
    filterable,
  })),
});

function Categories() {
  const query = useAdminQuery("categories");
  const [editing, setEditing] = useState<Input | null>(null);
  const [archiving, setArchiving] = useState<AdminCategory | null>(null);
  const reorder = useAdminAction("category.reorder", { success: "Ordem atualizada." });
  const restore = useAdminAction("category.restore", { success: "Categoria restaurada." });

  return (
    <>
      <PageHeader
        title="Categorias e subcategorias"
        description="Monte a árvore com quantos níveis precisar. A ordem daqui é a ordem do menu da loja."
      >
        <Button onClick={() => setEditing(blank(null))}>
          <Plus /> Nova categoria
        </Button>
      </PageHeader>
      <QueryState query={query}>
        {(rows) => {
          const tree = categoryTree(rows);
          const archived = rows.filter((row) => row.archivedAt);
          const siblings = (row: AdminCategory & { depth: number }) =>
            tree.filter((item) => item.depth === row.depth && item.parentId === row.parentId);
          return (
            <>
              {tree.length === 0 ? (
                <EmptyState
                  title="Nenhuma categoria ainda"
                  action={<Button onClick={() => setEditing(blank(null))}>Criar a primeira</Button>}
                >
                  Comece pelos grandes grupos do empório, como Massas ou Bebidas.
                </EmptyState>
              ) : (
                <ul className="divide-y rounded-2xl bg-card brand-shadow" aria-label="Categorias">
                  {tree.map((row) => {
                    const group = siblings(row);
                    const index = group.findIndex((item) => item.id === row.id);
                    return (
                      <li
                        key={row.id}
                        className="flex flex-wrap items-center gap-2 py-2 pr-2"
                        style={{ paddingLeft: `${1 + row.depth * 1.5}rem` }}
                      >
                        {row.depth > 0 && (
                          <CornerDownRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        )}
                        {row.icon && (
                          <ContentIcon
                            name={row.icon}
                            className="h-4 w-4 shrink-0 text-secondary"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => setEditing(toInput(row))}
                          className="min-w-0 text-left font-semibold hover:text-primary-dark"
                        >
                          {row.name}
                        </button>
                        <span className="text-xs text-muted-foreground">
                          {row.totalCount} {row.totalCount === 1 ? "produto" : "produtos"}
                        </span>
                        {!row.active && <Badge tone="warn">Desativada</Badge>}
                        {row.active && !row.showInMenu && (
                          <Badge>
                            <EyeOff className="mr-1 h-3 w-3" /> Fora do menu
                          </Badge>
                        )}
                        {row.featured && (
                          <Badge tone="good">
                            <Star className="mr-1 h-3 w-3" /> Destaque
                          </Badge>
                        )}
                        <span className="ml-auto flex items-center">
                          <MoveButtons
                            index={index}
                            count={group.length}
                            name={row.name}
                            onMove={(to) =>
                              reorder.mutate({ ids: move(group, index, to).map((item) => item.id) })
                            }
                          />
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Nova subcategoria em ${row.name}`}
                            title="Nova subcategoria"
                            onClick={() => setEditing(blank(row.id))}
                          >
                            <Plus />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Editar ${row.name}`}
                            title="Editar"
                            onClick={() => setEditing(toInput(row))}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Arquivar ${row.name}`}
                            title="Arquivar"
                            onClick={() => setArchiving(row)}
                          >
                            <Archive />
                          </Button>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
              {archived.length > 0 && (
                <details className="mt-6 rounded-2xl bg-card p-5 brand-shadow">
                  <summary className="cursor-pointer font-semibold">
                    Arquivadas ({archived.length})
                  </summary>
                  <ul className="mt-3 divide-y">
                    {archived.map((row) => (
                      <li key={row.id} className="flex items-center justify-between gap-3 py-2">
                        <span>
                          {row.name}{" "}
                          <span className="text-xs text-muted-foreground">
                            {row.productCount} produtos
                          </span>
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => restore.mutate({ id: row.id })}
                        >
                          <RotateCcw /> Restaurar
                        </Button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {editing && (
                <CategoryForm
                  key={editing.id ?? `nova-${editing.parentId}`}
                  initial={editing}
                  rows={rows}
                  onClose={() => setEditing(null)}
                />
              )}
              <ArchiveDialog category={archiving} rows={rows} onClose={() => setArchiving(null)} />
            </>
          );
        }}
      </QueryState>
    </>
  );
}

function CategoryForm({
  initial,
  rows,
  onClose,
}: {
  initial: Input;
  rows: AdminCategory[];
  onClose: () => void;
}) {
  const [form, setForm] = useState(initial);
  const save = useAdminAction("category.save", {
    success: "Categoria salva e publicada.",
    onDone: onClose,
  });
  const attributes = useAdminQuery("attributes");
  const set = (changes: Partial<Input>) => setForm((current) => ({ ...current, ...changes }));
  const links = form.attributes ?? [];
  // Os atributos das categorias acima já valem aqui; mostrar isso evita cadastrá-los duas vezes.
  const inherited: { name: string; from: string }[] = [];
  for (let cursor = form.parentId; cursor;) {
    const parent = rows.find((row) => row.id === cursor);
    if (!parent) break;
    for (const link of parent.attributes) {
      const attribute = attributes.data?.find((item) => item.id === link.attributeId);
      if (attribute) inherited.push({ name: attribute.name, from: parent.name });
    }
    cursor = parent.parentId;
  }

  return (
    <FormPanel
      title={
        form.id ? `Editar ${initial.name}` : form.parentId ? "Nova subcategoria" : "Nova categoria"
      }
      dirty={!same(form, initial)}
      saving={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={() => save.mutate(form)}
    >
      <TextField
        label="Nome"
        name="name"
        required
        maxLength={80}
        value={form.name}
        onChange={(name) => set({ name })}
      />
      <SelectField
        label="Fica dentro de"
        name="parentId"
        value={form.parentId ?? ""}
        placeholder="Nenhuma (categoria principal)"
        options={categoryOptions(rows, form.id)}
        onChange={(parentId) => set({ parentId: parentId || null })}
      />
      <TextAreaField
        label="Descrição"
        name="description"
        maxLength={500}
        value={form.description ?? ""}
        onChange={(description) => set({ description })}
      />
      <ImageUploadField
        label="Imagem de capa"
        value={form.image ?? ""}
        onChange={(image) => set({ image })}
      />
      <div className="space-y-4 rounded-2xl border p-4">
        <SwitchField
          label="Ativa"
          hint="Desativar esconde a categoria e as subcategorias dela. Os produtos continuam à venda na busca, nas marcas e nas coleções."
          checked={form.active ?? true}
          onChange={(active) => set({ active })}
        />
        <SwitchField
          label="Mostrar no menu"
          checked={form.showInMenu ?? true}
          onChange={(showInMenu) => set({ showInMenu })}
        />
        <SwitchField
          label="Destacar na página inicial"
          checked={form.featured ?? false}
          onChange={(featured) => set({ featured })}
        />
      </div>

      <fieldset className="rounded-2xl border p-4">
        <legend className="px-1 text-sm font-semibold">Atributos dos produtos</legend>
        <p className="mb-3 text-xs text-muted-foreground">
          Valem para esta categoria e para as subcategorias dela.
        </p>
        {inherited.length > 0 && (
          <p className="mb-3 rounded-xl bg-muted p-3 text-xs">
            Já herdados: {inherited.map((item) => `${item.name} (de ${item.from})`).join(", ")}.
          </p>
        )}
        {attributes.data?.filter((item) => !item.archived).length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhum atributo cadastrado. Crie em Catálogo, Atributos.
          </p>
        )}
        <ul className="space-y-2">
          {attributes.data
            ?.filter((item) => !item.archived)
            .map((attribute) => {
              const link = links.find((item) => item.attributeId === attribute.id);
              const update = (changes: Partial<NonNullable<typeof link>>) =>
                set({
                  attributes: links.map((item) =>
                    item.attributeId === attribute.id ? { ...item, ...changes } : item,
                  ),
                });
              return (
                <li key={attribute.id} className="rounded-xl bg-muted/50 px-3 py-2">
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--secondary)]"
                      checked={Boolean(link)}
                      onChange={(event) =>
                        set({
                          attributes: event.target.checked
                            ? [
                                ...links,
                                {
                                  attributeId: attribute.id,
                                  required: false,
                                  showOnProduct: true,
                                  filterable: ["select", "multiselect", "boolean"].includes(
                                    attribute.type,
                                  ),
                                },
                              ]
                            : links.filter((item) => item.attributeId !== attribute.id),
                        })
                      }
                    />
                    {attribute.name}
                  </label>
                  {link && (
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 pl-6 text-xs">
                      {(
                        [
                          ["required", "Obrigatório"],
                          ["showOnProduct", "Mostrar no produto"],
                          ["filterable", "Usar como filtro"],
                        ] as const
                      ).map(([key, label]) => (
                        <label key={key} className="flex cursor-pointer items-center gap-1.5 py-1">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-[var(--secondary)]"
                            checked={link[key]}
                            onChange={(event) => update({ [key]: event.target.checked })}
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
        </ul>
      </fieldset>

      <details className="rounded-2xl border p-4">
        <summary className="cursor-pointer text-sm font-semibold">Endereço, ícone e SEO</summary>
        <div className="mt-4 space-y-4">
          <TextField
            label="Endereço (slug)"
            name="slug"
            value={form.slug ?? ""}
            placeholder="criado a partir do nome"
            hint={`A página fica em /categoria/${form.slug || "nome-da-categoria"}`}
            onChange={(slug) => set({ slug })}
          />
          <SelectField
            label="Ícone no menu"
            name="icon"
            value={form.icon ?? ""}
            placeholder="Sem ícone"
            options={iconOptions}
            onChange={(icon) => set({ icon })}
          />
          <TextField
            label="Título para buscadores"
            name="seoTitle"
            maxLength={120}
            value={form.seoTitle ?? ""}
            onChange={(seoTitle) => set({ seoTitle })}
          />
          <TextAreaField
            label="Descrição para buscadores"
            name="seoDescription"
            maxLength={300}
            value={form.seoDescription ?? ""}
            onChange={(seoDescription) => set({ seoDescription })}
          />
          <TextAreaField
            label="Texto no fim da página"
            name="seoText"
            rows={5}
            maxLength={5000}
            value={form.seoText ?? ""}
            onChange={(seoText) => set({ seoText })}
          />
        </div>
      </details>
    </FormPanel>
  );
}

function ArchiveDialog({
  category,
  rows,
  onClose,
}: {
  category: AdminCategory | null;
  rows: AdminCategory[];
  onClose: () => void;
}) {
  const [target, setTarget] = useState("");
  const archive = useAdminAction("category.archive", { success: "Categoria arquivada." });
  const value: Confirmation | null = category && {
    title: `Arquivar ${category.name}?`,
    description:
      category.productCount > 0
        ? `Há ${category.productCount} produtos aqui. Nenhum é apagado: escolha para onde eles vão ou deixe-os sem categoria visível.`
        : "Ela sai da loja e pode ser restaurada depois.",
    confirm: "Arquivar categoria",
    destructive: true,
    content: category.productCount > 0 && (
      <SelectField
        label="Mover os produtos para"
        value={target}
        placeholder="Não mover"
        options={categoryOptions(rows, category.id)}
        onChange={setTarget}
      />
    ),
    run: () => archive.mutate({ id: category.id, moveProductsTo: target || null }),
  };
  return (
    <ConfirmDialog
      value={value}
      onClose={() => {
        setTarget("");
        onClose();
      }}
    />
  );
}
