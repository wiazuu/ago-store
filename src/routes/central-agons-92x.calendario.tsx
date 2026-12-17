import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { DateTimeField, NumberField, SwitchField, TextField } from "@/components/admin/fields";
import { FormPanel, PageHeader, QueryState, same } from "@/components/admin/ui";
import { formatDate, useAdminAction, useAdminQuery, type QueryData } from "@/lib/admin-client";

export const Route = createFileRoute("/central-agons-92x/calendario")({ component: Calendar });

type Day = QueryData<"calendar">[number];
const noon = (day: string) => new Date(`${day}T12:00:00Z`);
const weekday = (day: string) =>
  noon(day).toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" }).replace(".", "");

function Calendar() {
  const query = useAdminQuery("calendar");
  const [editing, setEditing] = useState<Day | null>(null);
  return (
    <>
      <PageHeader
        title="Calendário de entregas e retiradas"
        description="Abra um dia para fechar, mudar o limite de pedidos ou avisar o cliente. O padrão de todos os dias fica em Regiões, taxas e prazos."
      />
      <QueryState query={query}>
        {(days) => {
          const months = [...new Set(days.map((day) => day.day.slice(0, 7)))];
          return (
            <div className="space-y-8">
              {months.map((month) => {
                const list = days.filter((day) => day.day.startsWith(month));
                return (
                  <section key={month}>
                    <h2 className="mb-3 font-display text-xl first-letter:uppercase">
                      {noon(`${month}-01`).toLocaleDateString("pt-BR", {
                        month: "long",
                        year: "numeric",
                        timeZone: "UTC",
                      })}
                    </h2>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                      {list.map((day, index) => {
                        const closed = !day.deliveryOpen && !day.pickupOpen;
                        const full = day.reserved >= day.capacity;
                        return (
                          <button
                            key={day.day}
                            type="button"
                            onClick={() => setEditing(day)}
                            style={
                              index === 0
                                ? ({ "--start": noon(day.day).getUTCDay() + 1 } as object)
                                : undefined
                            }
                            className={`rounded-2xl border p-3 text-left text-xs transition hover:border-secondary ${index === 0 ? "lg:[grid-column-start:var(--start)]" : ""} ${closed ? "border-dashed bg-transparent text-muted-foreground" : "bg-card"}`}
                          >
                            <div className="flex items-baseline justify-between">
                              <strong className="font-display text-xl">{day.day.slice(8)}</strong>
                              <span className="capitalize text-muted-foreground">
                                {weekday(day.day)}
                              </span>
                            </div>
                            <div className="mt-1 font-semibold">
                              {day.reserved} de {day.capacity} pedidos
                            </div>
                            <div className="mt-0.5">
                              {closed
                                ? "Fechado"
                                : full
                                  ? "Lotado"
                                  : day.deliveryOpen && day.pickupOpen
                                    ? "Entrega e retirada"
                                    : day.deliveryOpen
                                      ? "Só entrega"
                                      : "Só retirada"}
                            </div>
                            {day.note && <div className="mt-1 line-clamp-2 italic">{day.note}</div>}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          );
        }}
      </QueryState>
      {editing && <DayForm key={editing.day} day={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function DayForm({ day, onClose }: { day: Day; onClose: () => void }) {
  const initial = {
    day: day.day,
    deliveryEnabled: day.deliveryOpen,
    pickupEnabled: day.pickupOpen,
    capacity: day.capacity,
    cutoffAt: day.cutoffAt,
    note: day.note ?? "",
  };
  const [form, setForm] = useState(initial);
  const save = useAdminAction("calendar.save", { success: "Dia atualizado.", onDone: onClose });
  const set = (changes: Partial<typeof form>) => setForm((current) => ({ ...current, ...changes }));
  return (
    <FormPanel
      title={formatDate(day.day)}
      description={`${day.reserved} ${day.reserved === 1 ? "pedido marcado" : "pedidos marcados"}`}
      dirty={!same(form, initial)}
      saving={save.isPending}
      error={save.error}
      submitLabel="Salvar dia"
      onClose={onClose}
      onSubmit={() => save.mutate(form)}
    >
      <SwitchField
        label="Entregar neste dia"
        checked={form.deliveryEnabled}
        onChange={(deliveryEnabled) => set({ deliveryEnabled })}
      />
      <SwitchField
        label="Permitir retirada"
        checked={form.pickupEnabled}
        onChange={(pickupEnabled) => set({ pickupEnabled })}
      />
      <NumberField
        label="Limite de pedidos"
        name="capacity"
        required
        value={form.capacity}
        onChange={(value) => set({ capacity: value ?? 0 })}
      />
      <DateTimeField
        label="Aceitar pedidos até"
        name="cutoffAt"
        hint="Vazio, aceita enquanto houver vaga."
        value={form.cutoffAt}
        onChange={(cutoffAt) => set({ cutoffAt })}
      />
      <TextField
        label="Aviso para o cliente"
        name="note"
        maxLength={200}
        value={form.note}
        onChange={(note) => set({ note })}
      />
      {day.reserved > 0 && (
        <p className="rounded-xl bg-orange-soft p-3 text-sm">
          Fechar o dia não altera os pedidos já marcados. Combine a nova data com esses clientes.
        </p>
      )}
    </FormPanel>
  );
}
