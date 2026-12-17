import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DataTable } from "@/components/admin/ui";
import { formatDate, type QueryData } from "@/lib/admin-client";
import { money } from "@/lib/format";

type Sales = QueryData<"sales">;
type Point = { label: string; title: string; revenueCents: number; orders: number };

/** Até 45 dias mostra um por barra; acima disso agrupa por semana ou por mês. */
function group(series: Sales["series"]): { points: Point[]; unit: string } {
  if (series.length <= 45)
    return {
      unit: "dia",
      points: series.map((row) => ({
        label: formatDate(row.day).slice(0, 5),
        title: formatDate(row.day),
        revenueCents: row.revenueCents,
        orders: row.orders,
      })),
    };
  const monthly = series.length > 180;
  const points: Point[] = [];
  let key = "";
  series.forEach((row, index) => {
    const next = monthly ? row.day.slice(0, 7) : String(Math.floor(index / 7));
    if (next !== key) {
      key = next;
      points.push({
        label: monthly
          ? `${row.day.slice(5, 7)}/${row.day.slice(2, 4)}`
          : formatDate(row.day).slice(0, 5),
        title: monthly
          ? `${row.day.slice(5, 7)}/${row.day.slice(0, 4)}`
          : `Semana de ${formatDate(row.day)}`,
        revenueCents: 0,
        orders: 0,
      });
    }
    const last = points[points.length - 1];
    last.revenueCents += row.revenueCents;
    last.orders += row.orders;
  });
  return { points, unit: monthly ? "mês" : "semana" };
}

export function RevenueChart({ series }: { series: Sales["series"] }) {
  const { points, unit } = group(series);
  if (!points.some((point) => point.orders))
    return (
      <p className="grid h-40 place-items-center text-sm text-muted-foreground">
        Nenhuma venda paga neste período.
      </p>
    );
  return (
    <>
      <div className="h-64" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={points}
            margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
            barCategoryGap={2}
          >
            <CartesianGrid vertical={false} stroke="var(--border)" strokeWidth={1} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              minTickGap={24}
              tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
            />
            <YAxis
              width={64}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
              tickFormatter={(value: number) =>
                (value / 100).toLocaleString("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                  notation: "compact",
                  maximumFractionDigits: 1,
                })
              }
            />
            <Tooltip
              cursor={{ fill: "var(--muted)" }}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload as Point | undefined;
                return active && point ? (
                  <div className="rounded-xl border bg-card px-3 py-2 text-sm shadow-lg">
                    <div className="text-xs text-muted-foreground">{point.title}</div>
                    <strong>{money(point.revenueCents)}</strong>
                    <div className="text-xs">
                      {point.orders} {point.orders === 1 ? "pedido" : "pedidos"}
                    </div>
                  </div>
                ) : null;
              }}
            />
            <Bar
              dataKey="revenueCents"
              fill="var(--secondary)"
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-semibold">Ver por {unit} em tabela</summary>
        <div className="mt-3">
          <DataTable
            label={`Faturamento por ${unit}`}
            head={[
              "Período",
              { label: "Pedidos", right: true },
              { label: "Faturamento", right: true },
            ]}
          >
            {points.map((point) => (
              <tr key={point.title}>
                <td>{point.title}</td>
                <td className="text-right">{point.orders}</td>
                <td className="text-right">{money(point.revenueCents)}</td>
              </tr>
            ))}
          </DataTable>
        </div>
      </details>
    </>
  );
}

/** Lista com barra proporcional ao maior valor. O número fica sempre escrito ao lado. */
export function RankedList({
  rows,
  empty,
}: {
  rows: { name: string; value: number; text: string; detail?: string }[];
  empty: string;
}) {
  if (!rows.length) return <p className="py-6 text-sm text-muted-foreground">{empty}</p>;
  const top = Math.max(...rows.map((row) => row.value), 1);
  return (
    <ol className="space-y-3">
      {rows.map((row) => (
        <li key={row.name + row.detail} className="text-sm">
          <div className="flex justify-between gap-3">
            <span className="min-w-0 truncate">{row.name}</span>
            <span className="shrink-0 font-semibold">{row.text}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-muted" aria-hidden>
            <div
              className="h-full rounded-full bg-secondary"
              style={{ width: `${Math.max(2, (row.value / top) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}
