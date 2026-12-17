import { todayKey } from "@/lib/admin-client";

export type Period = { de: string; ate: string };
export const lastDays = (days: number): Period => ({ de: todayKey(1 - days), ate: todayKey() });

export function PeriodPicker({
  value,
  onChange,
}: {
  value: Period;
  onChange: (value: Period) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {[7, 30, 90].map((days) => {
        const period = lastDays(days);
        const active = period.de === value.de && period.ate === value.ate;
        return (
          <button
            key={days}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(period)}
            className={`rounded-full px-3.5 py-2 text-xs font-bold ${active ? "bg-secondary text-secondary-foreground" : "bg-card hover:bg-muted"}`}
          >
            {days} dias
          </button>
        );
      })}
      {(["de", "ate"] as const).map((key) => (
        <label key={key} className="flex items-center gap-2 text-muted-foreground">
          {key === "de" ? "De" : "até"}
          <input
            type="date"
            required
            max={todayKey()}
            value={value[key]}
            className="h-10 rounded-full border border-input bg-card px-3 text-foreground"
            onChange={(event) => {
              const date = event.target.value;
              if (!/^20\d{2}-/.test(date)) return;
              const next = { ...value, [key]: date };
              // Datas trocadas viram um período de um dia em vez de erro.
              if (next.de > next.ate) next[key === "de" ? "ate" : "de"] = date;
              onChange(next);
            }}
          />
        </label>
      ))}
    </div>
  );
}
