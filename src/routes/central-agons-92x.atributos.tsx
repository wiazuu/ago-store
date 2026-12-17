import { createFileRoute } from "@tanstack/react-router";
import { Archive, Pencil, Plus, RotateCcw } from "lucide-react";
import { useState } from "react";
import { SelectField, TextAreaField, TextField } from "@/components/admin/fields";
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
import type { AttributeType } from "@/lib/catalog-types";

export const Route = createFileRoute("/central-agons-92x/atributos")({ component: Attributes });

type Input = ActionInput<"attribute.save">;
const types: { value: AttributeType; label: string }[] = [
  { value: "text", label: "Texto" },
  { value: "number", label: "Número" },
  { value: "select", label: "Seleção única" },
  { value: "multiselect", label: "Seleção múltipla" },
  { value: "boolean", label: "Sim ou não" },
  { value: "date", label: "Data" },
  { value: "measure", label: "Medida com unidade" },
];
const blank: Input = { name: "", slug: "", type: "select", unit: "", options: [] };

function Attributes() {
  const query = useAdminQuery("attributes");
  const [editing, setEditing] = useState<{ value: Input; used: number } | null>(null);
  const archive = useAdminAction("catalog.archive", { success: "Atributo atualizado." });
  return (
    <>
      <PageHeader
        title="Atributos"
        description="Características próprias de cada tipo de produto, como teor alcoólico ou tipo de grão. Depois de criar, ligue o atributo a uma categoria."
      >
        <Button onClick={() => setEditing({ value: blank, used: 0 })}>
          <Plus /> Novo atributo
        </Button>
      </PageHeader>
      <QueryState query={query}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState title="Nenhum atributo ainda">
              Crie, por exemplo, “Tipo de massa” com as opções Curta, Longa e Recheada.
            </EmptyState>
          ) : (
            <DataTable label="Atributos" head={["Atributo", "Tipo", "Uso", "Situação", ""]}>
              {rows.map(({ archived, categoryCount, productCount, ...row }) => (
                <tr key={row.id} className={archived ? "opacity-60" : ""}>
                  <td>
                    <div className="font-semibold">{row.name}</div>
                    {row.options.length > 0 && (
                      <div className="max-w-xs truncate text-xs text-muted-foreground">
                        {row.options.join(", ")}
                      </div>
                    )}
                  </td>
                  <td>
                    {types.find((item) => item.value === row.type)?.label}
                    {row.unit && ` (${row.unit})`}
                  </td>
                  <td className="text-muted-foreground">
                    {categoryCount} {categoryCount === 1 ? "categoria" : "categorias"} ·{" "}
                    {productCount} {productCount === 1 ? "produto" : "produtos"}
                  </td>
                  <td>{archived ? <Badge>Arquivado</Badge> : <Badge tone="good">Ativo</Badge>}</td>
                  <td className="text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditing({ value: row, used: productCount })}
                    >
                      <Pencil /> Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        archive.mutate({ entity: "attribute", id: row.id, archived: !archived })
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
        <AttributeForm
          key={editing.value.id ?? "novo"}
          initial={editing.value}
          used={editing.used}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function AttributeForm({
  initial,
  used,
  onClose,
}: {
  initial: Input;
  used: number;
  onClose: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [options, setOptions] = useState((initial.options ?? []).join("\n"));
  const save = useAdminAction("attribute.save", { success: "Atributo salvo.", onDone: onClose });
  const set = (changes: Partial<Input>) => setForm((current) => ({ ...current, ...changes }));
  const choice = form.type === "select" || form.type === "multiselect";
  const input: Input = {
    ...form,
    unit: form.type === "measure" || form.type === "number" ? form.unit : "",
    options: choice
      ? options
          .split("\n")
          .map((item) => item.trim())
          .filter(Boolean)
      : [],
  };
  return (
    <FormPanel
      title={form.id ? `Editar ${initial.name}` : "Novo atributo"}
      dirty={!same(form, initial) || options !== (initial.options ?? []).join("\n")}
      saving={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={() => save.mutate(input)}
    >
      <TextField
        label="Nome"
        name="name"
        required
        maxLength={60}
        value={form.name}
        onChange={(name) => set({ name })}
      />
      <SelectField
        label="Tipo"
        name="type"
        value={form.type}
        options={types}
        disabled={used > 0}
        hint={
          used > 0 ? `Preenchido em ${used} produtos, por isso o tipo não pode mudar.` : undefined
        }
        onChange={(type) => set({ type })}
      />
      {(form.type === "measure" || form.type === "number") && (
        <TextField
          label={form.type === "measure" ? "Unidade" : "Unidade (opcional)"}
          name="unit"
          maxLength={20}
          placeholder="% vol, °C, anos"
          value={form.unit ?? ""}
          onChange={(unit) => set({ unit })}
        />
      )}
      {choice && (
        <TextAreaField
          label="Opções"
          name="options"
          rows={7}
          hint="Uma por linha."
          value={options}
          onChange={setOptions}
        />
      )}
    </FormPanel>
  );
}
