import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  MoneyField,
  NumberField,
  SelectField,
  SwitchField,
  TextField,
} from "@/components/admin/fields";
import {
  Badge,
  ConfirmDialog,
  DataTable,
  EmptyState,
  FormPanel,
  PageHeader,
  QueryState,
  same,
  type Confirmation,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import {
  formatDate,
  todayKey,
  useAdminAction,
  useAdminQuery,
  type ActionInput,
} from "@/lib/admin-client";
import { money } from "@/lib/format";

export const Route = createFileRoute("/central-agons-92x/cupons")({ component: Coupons });

type Input = ActionInput<"coupon.save">;

function Coupons() {
  const query = useAdminQuery("coupons");
  const [editing, setEditing] = useState<Input | null>(null);
  const [confirming, setConfirming] = useState<Confirmation | null>(null);
  const remove = useAdminAction("coupon.delete", { success: "Cupom excluído." });
  const blank: Input = {
    code: "",
    type: "percent",
    value: 10,
    validUntil: todayKey(30),
    minSubtotal: 0,
    usageLimit: 100,
    active: true,
  };
  return (
    <>
      <PageHeader title="Cupons">
        <Button onClick={() => setEditing(blank)}>
          <Plus /> Novo cupom
        </Button>
      </PageHeader>
      <QueryState query={query}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState title="Nenhum cupom ainda" />
          ) : (
            <DataTable
              label="Cupons"
              head={["Código", "Desconto", "Validade", "Usos", "Situação", ""]}
            >
              {rows.map(({ used, ...row }) => {
                const expired = row.validUntil < todayKey();
                const full = used >= row.usageLimit;
                return (
                  <tr key={row.id}>
                    <td className="font-mono font-bold">{row.code}</td>
                    <td>
                      {row.type === "percent" ? `${row.value}%` : money(row.value * 100)}
                      {row.minSubtotal > 0 && (
                        <div className="text-xs text-muted-foreground">
                          a partir de {money(row.minSubtotal * 100)}
                        </div>
                      )}
                    </td>
                    <td>{formatDate(row.validUntil)}</td>
                    <td>
                      {used} de {row.usageLimit}
                    </td>
                    <td>
                      {!row.active ? (
                        <Badge>Desativado</Badge>
                      ) : expired ? (
                        <Badge tone="warn">Vencido</Badge>
                      ) : full ? (
                        <Badge tone="warn">Esgotado</Badge>
                      ) : (
                        <Badge tone="good">Valendo</Badge>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <Button size="sm" variant="ghost" onClick={() => setEditing(row)}>
                        <Pencil /> Editar
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Excluir ${row.code}`}
                        onClick={() =>
                          setConfirming({
                            title: `Excluir o cupom ${row.code}?`,
                            description:
                              "Os pedidos que já usaram o cupom não mudam. Para apenas pausar, desative.",
                            confirm: "Excluir cupom",
                            destructive: true,
                            run: () => remove.mutate({ id: row.id }),
                          })
                        }
                      >
                        <Trash2 />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </DataTable>
          )
        }
      </QueryState>
      {editing && (
        <CouponForm key={editing.id ?? "novo"} initial={editing} onClose={() => setEditing(null)} />
      )}
      <ConfirmDialog value={confirming} onClose={() => setConfirming(null)} />
    </>
  );
}

function CouponForm({ initial, onClose }: { initial: Input; onClose: () => void }) {
  const [form, setForm] = useState(initial);
  const save = useAdminAction("coupon.save", { success: "Cupom salvo.", onDone: onClose });
  const set = (changes: Partial<Input>) => setForm((current) => ({ ...current, ...changes }));
  return (
    <FormPanel
      title={form.id ? `Editar ${initial.code}` : "Novo cupom"}
      dirty={!same(form, initial)}
      saving={save.isPending}
      error={save.error}
      onClose={onClose}
      onSubmit={() => save.mutate(form)}
    >
      <TextField
        label="Código"
        name="code"
        required
        maxLength={40}
        placeholder="BEMVINDO10"
        value={form.code}
        onChange={(code) => set({ code: code.toUpperCase() })}
      />
      <SelectField
        label="Tipo de desconto"
        name="type"
        value={form.type}
        options={[
          { value: "percent", label: "Porcentagem" },
          { value: "fixed", label: "Valor em reais" },
        ]}
        onChange={(type) => set({ type })}
      />
      {form.type === "percent" ? (
        <NumberField
          key="percent"
          label="Desconto"
          suffix="%"
          name="value"
          required
          scale={100}
          value={Math.round(form.value * 100)}
          onChange={(value) => set({ value: (value ?? 0) / 100 })}
        />
      ) : (
        <MoneyField
          key="fixed"
          label="Desconto"
          name="value"
          required
          value={Math.round(form.value * 100)}
          onChange={(value) => set({ value: (value ?? 0) / 100 })}
        />
      )}
      <MoneyField
        label="Compra mínima"
        name="minSubtotal"
        value={Math.round(form.minSubtotal * 100)}
        onChange={(value) => set({ minSubtotal: (value ?? 0) / 100 })}
      />
      <TextField
        label="Válido até"
        name="validUntil"
        type="date"
        required
        value={form.validUntil}
        onChange={(validUntil) => set({ validUntil })}
      />
      <NumberField
        label="Limite de usos"
        name="usageLimit"
        required
        value={form.usageLimit}
        onChange={(value) => set({ usageLimit: value ?? 0 })}
      />
      <SwitchField label="Ativo" checked={form.active} onChange={(active) => set({ active })} />
    </FormPanel>
  );
}
