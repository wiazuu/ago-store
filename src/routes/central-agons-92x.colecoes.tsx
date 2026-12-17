import { createFileRoute } from "@tanstack/react-router";
import { Archive, Pencil, Plus, RotateCcw } from "lucide-react";
import { useState } from "react";
import { SwitchField, TextAreaField, TextField } from "@/components/admin/fields";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
import { ChosenList, ProductSearch, type Choice } from "@/components/admin/pickers";
import {
  Badge,
  DataTable,
  EmptyState,
  FormPanel,
  PageHeader,
  QueryState,
  same,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { useAdminAction, useAdminQuery, type ActionInput } from "@/lib/admin-client";

export const Route = createFileRoute("/central-agons-92x/colecoes")({ component: Collections });

type Form = Omit<ActionInput<"collection.save">, "productIds"> & { products: Choice[] };
const blank: Form = { name: "", slug: "", description: "", image: "", active: true, products: [] };

function Collections() {
  const query = useAdminQuery("collections");
  const [editing, setEditing] = useState<Form | null>(null);
  const archive = useAdminAction("catalog.archive", { success: "Coleção atualizada." });
  return (
    <>
      <PageHeader
        title="Coleções"
        description="Seleções de produtos de qualquer categoria, como “Para presentear” ou “Noite de massas”. Cada uma tem página própria e pode virar seção da página inicial."
      >
        <Button onClick={() => setEditing(blank)}>
          <Plus /> Nova coleção
        </Button>
      </PageHeader>
      <QueryState query={query}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState title="Nenhuma coleção ainda" />
          ) : (
            <DataTable label="Coleções" head={["Coleção", "Produtos", "Situação", ""]}>
              {rows.map(({ archived, products, ...row }) => (
                <tr key={row.id} className={archived ? "opacity-60" : ""}>
                  <td>
                    <div className="font-semibold">{row.name}</div>
                    <div className="text-xs text-muted-foreground">/colecao/{row.slug}</div>
                  </td>
                  <td>{products.length}</td>
                  <td>
                    {archived ? (
                      <Badge>Arquivada</Badge>
                    ) : row.active ? (
                      <Badge tone="good">Ativa</Badge>
                    ) : (
                      <Badge tone="warn">Desativada</Badge>
                    )}
                  </td>
                  <td className="text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setEditing({
                          ...row,
                          products: products.map(({ id, name }) => ({ id, label: name })),
                        })
                      }
                    >
                      <Pencil /> Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        archive.mutate({ entity: "collection", id: row.id, archived: !archived })
                      }
                    >
                      {archived ? <RotateCcw /> : <Archive />}
                      {archived ? "Restaurar" : "Arquivar"}
                    </Button>
                  </td>
                </tr>
              ))}
            </DataTable>
          )
        }
      </QueryState>
      {editing && (
        <CollectionForm
          key={editing.id ?? "nova"}
          initial={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function CollectionForm({ initial, onClose }: { initial: Form; onClose: () => void }) {
  const [form, setForm] = useState(initial);
  const save = useAdminAction("collection.save", { success: "Coleção salva.", onDone: onClose });
  const set = (changes: Partial<Form>) => setForm((current) => ({ ...current, ...changes }));
  return (
    <FormPanel
      title={form.id ? `Editar ${initial.name}` : "Nova coleção"}
      dirty={!same(form, initial)}
      saving={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={() => {
        const { products, ...fields } = form;
        save.mutate({ ...fields, productIds: products.map((item) => item.id) });
      }}
    >
      <TextField
        label="Nome"
        name="name"
        required
        maxLength={80}
        value={form.name}
        onChange={(name) => set({ name })}
      />
      <TextAreaField
        label="Descrição"
        name="description"
        value={form.description ?? ""}
        onChange={(description) => set({ description })}
      />
      <div className="space-y-3">
        <ProductSearch
          mode="product"
          label="Adicionar produtos"
          exclude={form.products.map((item) => item.id)}
          onPick={(item) => set({ products: [...form.products, item] })}
        />
        <ChosenList
          items={form.products}
          empty="Nenhum produto escolhido."
          onChange={(products) => set({ products })}
        />
      </div>
      <ImageUploadField
        label="Imagem de capa"
        value={form.image ?? ""}
        onChange={(image) => set({ image })}
      />
      <TextField
        label="Endereço (slug)"
        name="slug"
        placeholder="criado a partir do nome"
        value={form.slug ?? ""}
        onChange={(slug) => set({ slug })}
      />
      <SwitchField
        label="Ativa"
        checked={form.active ?? true}
        onChange={(active) => set({ active })}
      />
    </FormPanel>
  );
}
