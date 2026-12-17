import { createFileRoute } from "@tanstack/react-router";
import { Archive, Pencil, Plus, RotateCcw } from "lucide-react";
import { useState } from "react";
import { NumberField, SwitchField, TextAreaField, TextField } from "@/components/admin/fields";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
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

export const Route = createFileRoute("/central-agons-92x/marcas")({ component: Brands });

type Input = ActionInput<"brand.save">;
const blank: Input = { name: "", slug: "", description: "", logo: "", active: true, sortOrder: 0 };

function Brands() {
  const query = useAdminQuery("brands");
  const [editing, setEditing] = useState<Input | null>(null);
  const archive = useAdminAction("catalog.archive", { success: "Marca atualizada." });
  return (
    <>
      <PageHeader
        title="Marcas"
        description="Usadas nos produtos, nos filtros e na página inicial."
      >
        <Button onClick={() => setEditing(blank)}>
          <Plus /> Nova marca
        </Button>
      </PageHeader>
      <QueryState query={query}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState title="Nenhuma marca cadastrada">
              Cadastre as marcas que o empório vende para o cliente filtrar por elas.
            </EmptyState>
          ) : (
            <DataTable label="Marcas" head={["Marca", "Produtos", "Situação", ""]}>
              {rows.map(({ archived, productCount, ...row }) => (
                <tr key={row.id} className={archived ? "opacity-60" : ""}>
                  <td>
                    <span className="flex items-center gap-3 font-semibold">
                      {row.logo && (
                        <img src={row.logo} alt="" className="h-9 w-14 rounded-lg object-contain" />
                      )}
                      {row.name}
                    </span>
                  </td>
                  <td>{productCount}</td>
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
                    <Button size="sm" variant="ghost" onClick={() => setEditing(row)}>
                      <Pencil /> Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        archive.mutate({ entity: "brand", id: row.id, archived: !archived })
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
        <BrandForm key={editing.id ?? "nova"} initial={editing} onClose={() => setEditing(null)} />
      )}
    </>
  );
}

function BrandForm({ initial, onClose }: { initial: Input; onClose: () => void }) {
  const [form, setForm] = useState(initial);
  const save = useAdminAction("brand.save", { success: "Marca salva.", onDone: onClose });
  const set = (changes: Partial<Input>) => setForm((current) => ({ ...current, ...changes }));
  return (
    <FormPanel
      title={form.id ? `Editar ${initial.name}` : "Nova marca"}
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
      <TextAreaField
        label="Descrição"
        name="description"
        value={form.description ?? ""}
        onChange={(description) => set({ description })}
      />
      <ImageUploadField
        label="Logotipo"
        maxDimension={600}
        value={form.logo ?? ""}
        onChange={(logo) => set({ logo })}
      />
      <TextField
        label="Endereço (slug)"
        name="slug"
        placeholder="criado a partir do nome"
        value={form.slug ?? ""}
        onChange={(slug) => set({ slug })}
      />
      <NumberField
        label="Ordem de exibição"
        name="sortOrder"
        hint="Números menores aparecem primeiro."
        value={form.sortOrder ?? 0}
        onChange={(sortOrder) => set({ sortOrder: sortOrder ?? 0 })}
      />
      <SwitchField
        label="Ativa"
        hint="Desativada, a marca sai dos filtros e da página inicial. Os produtos continuam à venda."
        checked={form.active ?? true}
        onChange={(active) => set({ active })}
      />
    </FormPanel>
  );
}
