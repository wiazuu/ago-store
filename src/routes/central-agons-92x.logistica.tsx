import { createFileRoute, Link } from "@tanstack/react-router";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  ErrorMessage,
  FormErrors,
  MoneyField,
  NumberField,
  SwitchField,
  TextAreaField,
  TextField,
} from "@/components/admin/fields";
import {
  Badge,
  ConfirmDialog,
  DataTable,
  EmptyState,
  FormPanel,
  PageHeader,
  Panel,
  QueryState,
  same,
  SaveBar,
  useUnsavedWarning,
  type Confirmation,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import {
  useAdminAction,
  useAdminQuery,
  type ActionInput,
  type QueryData,
} from "@/lib/admin-client";
import { money } from "@/lib/format";

export const Route = createFileRoute("/central-agons-92x/logistica")({ component: Logistics });

const weekdays = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
type Settings = QueryData<"logistics">["settings"];
type Region = ActionInput<"region.save">;
const cep = (value: string) => value.replace(/^(\d{5})(\d{3})$/, "$1-$2");

function Logistics() {
  const query = useAdminQuery("logistics");
  const [editing, setEditing] = useState<Region | null>(null);
  const [confirming, setConfirming] = useState<Confirmation | null>(null);
  const remove = useAdminAction("region.delete", { success: "Região excluída." });
  return (
    <>
      <PageHeader
        title="Regiões, taxas e prazos"
        description="Estas regras valem no checkout assim que você salvar."
      >
        <Button asChild variant="outline">
          <Link to="/central-agons-92x/calendario">Abrir calendário</Link>
        </Button>
      </PageHeader>
      <QueryState query={query}>
        {({ settings, regions }) => (
          <div className="space-y-6">
            <Panel
              title="Regiões de entrega"
              description="O CEP do cliente define a região. Fora delas, o checkout oferece só a retirada."
              actions={
                <Button
                  size="sm"
                  onClick={() =>
                    setEditing({
                      name: "",
                      city: "",
                      state: "",
                      cepStart: "",
                      cepEnd: "",
                      feeCents: 0,
                      freeAboveCents: null,
                      extraDays: 0,
                      active: true,
                      sortOrder: 0,
                    })
                  }
                >
                  <Plus /> Nova região
                </Button>
              }
            >
              {regions.length === 0 ? (
                <EmptyState title="Nenhuma região cadastrada">
                  Sem regiões, a loja só aceita retirada.
                </EmptyState>
              ) : (
                <DataTable
                  label="Regiões de entrega"
                  head={["Região", "CEPs", { label: "Taxa", right: true }, "Frete grátis", "", ""]}
                >
                  {regions.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <div className="font-semibold">{row.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {row.city}, {row.state}
                          {row.extraDays > 0 && ` · mais ${row.extraDays} dias de prazo`}
                        </div>
                      </td>
                      <td className="whitespace-nowrap">
                        {cep(row.cepStart)} a {cep(row.cepEnd)}
                      </td>
                      <td className="text-right font-semibold">{money(row.feeCents)}</td>
                      <td>
                        {row.freeAboveCents === null
                          ? "Não oferece"
                          : `Acima de ${money(row.freeAboveCents)}`}
                      </td>
                      <td>{!row.active && <Badge tone="warn">Desativada</Badge>}</td>
                      <td className="whitespace-nowrap text-right">
                        <Button size="sm" variant="ghost" onClick={() => setEditing(row)}>
                          <Pencil /> Editar
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Excluir ${row.name}`}
                          onClick={() =>
                            setConfirming({
                              title: `Excluir a região ${row.name}?`,
                              description:
                                "Clientes desses CEPs deixam de receber em casa. Pedidos já feitos não mudam.",
                              confirm: "Excluir região",
                              destructive: true,
                              run: () => remove.mutate({ id: row.id }),
                            })
                          }
                        >
                          <Trash2 />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </DataTable>
              )}
            </Panel>
            <SettingsForm key={JSON.stringify(settings)} initial={settings} />
          </div>
        )}
      </QueryState>
      {editing && (
        <RegionForm key={editing.id ?? "nova"} initial={editing} onClose={() => setEditing(null)} />
      )}
      <ConfirmDialog value={confirming} onClose={() => setConfirming(null)} />
    </>
  );
}

function RegionForm({ initial, onClose }: { initial: Region; onClose: () => void }) {
  const [form, setForm] = useState(initial);
  const save = useAdminAction("region.save", { success: "Região salva.", onDone: onClose });
  const set = (changes: Partial<Region>) => setForm((current) => ({ ...current, ...changes }));
  const digits = (value: string) => value.replace(/\D/g, "").slice(0, 8);
  return (
    <FormPanel
      title={form.id ? `Editar ${initial.name}` : "Nova região"}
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
        placeholder="Zona Sul"
        value={form.name}
        onChange={(name) => set({ name })}
      />
      <div className="grid grid-cols-[1fr_5rem] gap-4">
        <TextField
          label="Cidade"
          name="city"
          required
          value={form.city}
          onChange={(city) => set({ city })}
        />
        <TextField
          label="Estado"
          name="state"
          required
          maxLength={2}
          placeholder="AM"
          value={form.state}
          onChange={(state) => set({ state: state.toUpperCase() })}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <TextField
          label="CEP inicial"
          name="cepStart"
          required
          placeholder="69000-000"
          value={cep(form.cepStart)}
          onChange={(value) => set({ cepStart: digits(value) })}
        />
        <TextField
          label="CEP final"
          name="cepEnd"
          required
          placeholder="69099-999"
          value={cep(form.cepEnd)}
          onChange={(value) => set({ cepEnd: digits(value) })}
        />
      </div>
      <MoneyField
        label="Taxa de entrega"
        name="feeCents"
        required
        value={form.feeCents}
        onChange={(value) => set({ feeCents: value ?? 0 })}
      />
      <MoneyField
        label="Frete grátis a partir de"
        name="freeAboveCents"
        hint="Vazio, a região não oferece frete grátis."
        value={form.freeAboveCents}
        onChange={(freeAboveCents) => set({ freeAboveCents })}
      />
      <NumberField
        label="Dias a mais de prazo"
        name="extraDays"
        value={form.extraDays}
        onChange={(value) => set({ extraDays: value ?? 0 })}
      />
      <NumberField
        label="Prioridade"
        name="sortOrder"
        hint="Se um CEP estiver em duas regiões, vale a de menor número."
        value={form.sortOrder ?? 0}
        onChange={(value) => set({ sortOrder: value ?? 0 })}
      />
      <SwitchField
        label="Entregar nesta região"
        checked={form.active}
        onChange={(active) => set({ active })}
      />
    </FormPanel>
  );
}

function SettingsForm({ initial }: { initial: Settings }) {
  const [form, setForm] = useState(initial);
  const dirty = !same(form, initial);
  useUnsavedWarning(dirty);
  const save = useAdminAction("logistics.save", { success: "Regras de entrega salvas." });
  const set = (changes: Partial<Settings>) => setForm((current) => ({ ...current, ...changes }));
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(form);
      }}
    >
      <FormErrors error={save.error}>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Panel title="Formas de receber">
            <div className="space-y-4">
              <SwitchField
                label="Entrega em casa"
                checked={form.deliveryEnabled}
                onChange={(deliveryEnabled) => set({ deliveryEnabled })}
              />
              <SwitchField
                label="Retirada na loja"
                checked={form.pickupEnabled}
                onChange={(pickupEnabled) => set({ pickupEnabled })}
              />
              <TextField
                label="Endereço de retirada"
                name="pickupAddress"
                maxLength={240}
                value={form.pickupAddress}
                onChange={(pickupAddress) => set({ pickupAddress })}
              />
              <TextAreaField
                label="Instruções para retirar"
                name="pickupInstructions"
                maxLength={500}
                value={form.pickupInstructions}
                onChange={(pickupInstructions) => set({ pickupInstructions })}
              />
            </div>
          </Panel>
          <Panel title="Prazos e limite diário">
            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField
                label="Dias para preparar o pedido"
                name="leadDays"
                hint="Com 0, o cliente pode receber no mesmo dia."
                value={form.leadDays}
                onChange={(value) => set({ leadDays: value ?? 0 })}
              />
              <NumberField
                label="Pedidos por dia"
                name="dailyOrders"
                hint="Ao atingir o limite, a data some do checkout."
                value={form.dailyOrders}
                onChange={(value) => set({ dailyOrders: value ?? 0 })}
              />
              <NumberField
                label="Dias abertos na agenda"
                name="scheduleDays"
                hint="De 7 a 60."
                value={form.scheduleDays}
                onChange={(value) => set({ scheduleDays: value ?? 0 })}
              />
            </div>
            <fieldset className="mt-5">
              <legend className="text-sm font-medium">Dias da semana com entrega e retirada</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {weekdays.map((label, day) => {
                  const open = !form.closedWeekdays.includes(day);
                  return (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={open}
                      onClick={() =>
                        set({
                          closedWeekdays: open
                            ? [...form.closedWeekdays, day].sort()
                            : form.closedWeekdays.filter((item) => item !== day),
                        })
                      }
                      className={`rounded-full px-3.5 py-2 text-xs font-bold ${open ? "bg-secondary text-secondary-foreground" : "bg-muted text-muted-foreground line-through"}`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </Panel>
          <Panel title="Períodos do dia" className="lg:col-span-2">
            <div className="grid gap-4 md:grid-cols-3">
              {form.windows.map((item, index) => {
                const update = (changes: Partial<typeof item>) =>
                  set({
                    windows: form.windows.map((row, i) =>
                      i === index ? { ...row, ...changes } : row,
                    ),
                  });
                return (
                  <div key={item.id} className="space-y-3 rounded-2xl border p-4">
                    <SwitchField
                      label="Oferecer"
                      checked={item.active}
                      onChange={(active) => update({ active })}
                    />
                    <TextField
                      label="Nome"
                      name={`windows.${index}.label`}
                      maxLength={40}
                      value={item.label}
                      onChange={(label) => update({ label })}
                    />
                    <TextField
                      label="Horário"
                      name={`windows.${index}.hours`}
                      maxLength={40}
                      placeholder="8h às 12h"
                      value={item.hours}
                      onChange={(hours) => update({ hours })}
                    />
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
        <div className="mt-4">
          <ErrorMessage />
        </div>
        <SaveBar dirty={dirty} saving={save.isPending} onReset={() => setForm(initial)} />
      </FormErrors>
    </form>
  );
}
