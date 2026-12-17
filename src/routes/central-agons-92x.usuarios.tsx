import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { SelectField, SwitchField, TextField } from "@/components/admin/fields";
import { Badge, DataTable, FormPanel, PageHeader, QueryState, same } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { useAdminAction, useAdminQuery, type ActionInput } from "@/lib/admin-client";
import { adminAreaKeys, adminAreas, type AdminArea } from "@/lib/permissions";

export const Route = createFileRoute("/central-agons-92x/usuarios")({ component: Users });

type Input = Omit<ActionInput<"user.save">, "permissions"> & { permissions: AdminArea[] };

function Users() {
  const query = useAdminQuery("users");
  const [editing, setEditing] = useState<Input | null>(null);
  return (
    <>
      <PageHeader
        title="Usuários e permissões"
        description="Cada pessoa com o próprio acesso, para a auditoria mostrar quem fez o quê."
      >
        <Button
          onClick={() =>
            setEditing({
              username: "",
              email: "",
              role: "staff",
              permissions: ["pedidos"],
              active: true,
              password: "",
            })
          }
        >
          <Plus /> Novo usuário
        </Button>
      </PageHeader>
      <QueryState query={query}>
        {(rows) => (
          <DataTable label="Usuários do painel" head={["Usuário", "Acesso", "Situação", ""]}>
            {rows.map(({ createdAt: _createdAt, ...row }) => (
              <tr key={row.id}>
                <td>
                  <div className="font-semibold">{row.username}</div>
                  <div className="text-xs text-muted-foreground">{row.email}</div>
                </td>
                <td className="max-w-md">
                  {row.role === "owner"
                    ? "Acesso total"
                    : row.permissions
                        .map((key) => adminAreas[key as AdminArea] ?? key)
                        .join(", ") || "Nenhuma área"}
                </td>
                <td>
                  <Badge tone={row.active ? "good" : "neutral"}>
                    {row.active ? "Ativo" : "Suspenso"}
                  </Badge>
                </td>
                <td className="text-right">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setEditing({
                        ...row,
                        role: row.role as Input["role"],
                        email: row.email ?? "",
                        permissions: row.permissions as AdminArea[],
                        password: "",
                      })
                    }
                  >
                    <Pencil /> Editar
                  </Button>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </QueryState>
      {editing && (
        <UserForm key={editing.id ?? "novo"} initial={editing} onClose={() => setEditing(null)} />
      )}
    </>
  );
}

function UserForm({ initial, onClose }: { initial: Input; onClose: () => void }) {
  const [form, setForm] = useState(initial);
  const save = useAdminAction("user.save", { success: "Acesso salvo.", onDone: onClose });
  const set = (changes: Partial<Input>) => setForm((current) => ({ ...current, ...changes }));
  return (
    <FormPanel
      title={form.id ? `Editar ${initial.username}` : "Novo usuário"}
      dirty={!same(form, initial)}
      saving={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={() => save.mutate({ ...form, password: form.password || undefined })}
    >
      <TextField
        label="Usuário"
        name="username"
        required
        maxLength={40}
        hint="Letras minúsculas, números, ponto ou hífen."
        value={form.username}
        onChange={(username) => set({ username: username.toLowerCase() })}
      />
      <TextField
        label="E-mail"
        name="email"
        type="email"
        hint="Necessário para recuperar a senha."
        value={form.email}
        onChange={(email) => set({ email })}
      />
      <TextField
        label={form.id ? "Nova senha" : "Senha"}
        name="password"
        type="password"
        autoComplete="new-password"
        required={!form.id}
        hint={
          form.id
            ? "Vazio, a senha atual continua. Trocar encerra os acessos abertos da pessoa."
            : "Pelo menos 12 caracteres, com letras e números."
        }
        value={form.password ?? ""}
        onChange={(password) => set({ password })}
      />
      <SelectField
        label="Tipo de acesso"
        name="role"
        value={form.role}
        options={[
          { value: "staff", label: "Equipe, só as áreas marcadas" },
          { value: "owner", label: "Proprietário, acesso total" },
        ]}
        onChange={(role) => set({ role })}
      />
      {form.role === "staff" && (
        <fieldset className="rounded-2xl border p-4">
          <legend className="px-1 text-sm font-semibold">Áreas liberadas</legend>
          <div className="space-y-2">
            {adminAreaKeys.map((key) => (
              <label key={key} className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--secondary)]"
                  checked={form.permissions.includes(key)}
                  onChange={(event) =>
                    set({
                      permissions: event.target.checked
                        ? [...form.permissions, key]
                        : form.permissions.filter((item) => item !== key),
                    })
                  }
                />
                {adminAreas[key]}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <SwitchField
        label="Acesso ativo"
        checked={form.active}
        onChange={(active) => set({ active })}
      />
    </FormPanel>
  );
}
