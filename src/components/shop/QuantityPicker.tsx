import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export function QuantityPicker({
  value,
  max,
  min = 1,
  label,
  onChange,
  size = "sm",
}: {
  value: number;
  max: number;
  min?: number;
  label: string;
  onChange: (value: number) => void;
  size?: "sm" | "lg";
}) {
  const button = cn(
    "grid place-items-center rounded-full transition hover:bg-muted disabled:opacity-35",
    size === "lg" ? "h-12 w-12" : "h-9 w-9",
  );
  return (
    <div
      className="inline-flex items-center rounded-full border bg-card"
      role="group"
      aria-label={label}
    >
      <button
        type="button"
        className={button}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        aria-label="Diminuir quantidade"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span
        className={cn("min-w-7 text-center font-semibold tabular-nums", size === "sm" && "text-sm")}
        aria-live="polite"
      >
        {value}
      </span>
      <button
        type="button"
        className={button}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        aria-label="Aumentar quantidade"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
