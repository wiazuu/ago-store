import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { NumberField, SwitchField, TextField } from "@/components/admin/fields";
import {
  DataTable,
  EmptyState,
  FormPanel,
  PageHeader,
  Panel,
  QueryState,
  same,
  SearchInput,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { useAdminAction, useAdminQuery, type QueryData } from "@/lib/admin-client";

export const Route = createFileRoute("/central-agons-92x/fidelidade")({ component: Loyalty });

type Customer = QueryData<"customers">["customers"][number];

function Loyalty() {
  const settings = useAdminQuery("loyalty");
  const [busca, setBusca] = useState("");
  const customers = useAdminQuery("customers", { busca });
  const [adjusting, setAdjusting] = useState<Customer | null>(null);
  return (
    <>
      <PageHeader
        title="Fidelidade"
        description="O cliente ganha pontos quando o pagamento é confirmado e os perde se o pedido for reembolsado."
      />
      <QueryState query={settings}>
        {(value) => <Rules key={JSON.stringify(value)} initial={value} />}
      </QueryState>
      <Panel className="mt-6" title="Saldo dos clientes">
        <div className="mb-4">
          <SearchInput value={busca} placeholder="Nome ou e-mail" onSearch={setBusca} />
        </div>
        <QueryState query={customers}>
          {({ customers: rows }) =>
            rows.length === 0 ? (
              <EmptyState title="Nenhum cliente encontrado" />
            ) : (
              <DataTable
                label="Saldo de pontos"
                head={["Cliente", { label: "Pontos", right: true }, ""]}
              >
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <div className="font-semibold">{row.name}</div>
                      <div className="text-xs text-muted-foreground">{row.email}</div>
                    </td>
                    <td className="text-right font-semibold">{row.loyaltyPoints}</td>
                    <td className="text-right">
                      <Button size="sm" variant="ghost" onClick={() => setAdjusting(row)}>
                        Ajustar pontos
                      </Button>
                    </td>
                  </tr>
                ))}
              </DataTable>
            )
          }
        </QueryState>
      </Panel>
      {adjusting && <Adjust customer={adjusting} onClose={() => setAdjusting(null)} />}
    </>
  );
}

function Rules({ initial }: { initial: QueryData<"loyalty"> }) {
  const [form, setForm] = useState(initial);
  const save = useAdminAction("loyalty.settings", { success: "Regras de pontos salvas." });
  return (
    <Panel title="Regras">
      <form
        className="flex flex-wrap items-end gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(form);
        }}
      >
        <SwitchField
          className="min-w-56 pb-2"
          label="Dar pontos nas compras"
          checked={form.active}
          onChange={(active) => setForm({ ...form, active })}
        />
        <NumberField
          className="w-48"
          label="Pontos por real gasto"
          scale={100}
          value={Math.round(form.pointsPerReal * 100)}
          onChange={(value) => setForm({ ...form, pointsPerReal: (value ?? 0) / 100 })}
        />
        <Button disabled={save.isPending || same(form, initial)}>Salvar regras</Button>
      </form>
    </Panel>
  );
}

function Adjust({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const [points, setPoints] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const save = useAdminAction("loyalty.adjust", { success: "Saldo ajustado.", onDone: onClose });
  return (
    <FormPanel
      title="Ajustar pontos"
      description={`${customer.name} tem ${customer.loyaltyPoints} pontos`}
      dirty={points !== null || Boolean(reason)}
      saving={save.isPending}
      error={save.error}
      submitLabel="Ajustar saldo"
      onClose={onClose}
      onSubmit={() => save.mutate({ id: customer.id, points: points ?? 0, reason })}
    >
      <NumberField
        label="Pontos"
        name="points"
        required
        hint="Use um número negativo para retirar, como -50."
        value={points}
        onChange={setPoints}
      />
      <TextField
        label="Motivo"
        name="reason"
        required
        maxLength={160}
        value={reason}
        onChange={setReason}
      />
    </FormPanel>
  );
}
