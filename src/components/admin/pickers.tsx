import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { selectClass, useDebounced } from "@/components/admin/fields";
import { useAdminQuery, type QueryData } from "@/lib/admin-client";
import { cn } from "@/lib/utils";

export type AdminCategory = QueryData<"categories">[number];

/** Categorias na ordem da árvore, com a profundidade de cada uma. */
export function categoryTree(rows: AdminCategory[], archived = false) {
  const visible = rows.filter((row) => Boolean(row.archivedAt) === archived);
  const ids = new Set(visible.map((row) => row.id));
  const walk = (parent: string | null, depth: number): (AdminCategory & { depth: number })[] =>
    visible
      .filter((row) =>
        parent === null ? !row.parentId || !ids.has(row.parentId) : row.parentId === parent,
      )
      .flatMap((row) => [{ ...row, depth }, ...walk(row.id, depth + 1)]);
  return walk(null, 0);
}

export const categoryOptions = (rows: AdminCategory[], exclude?: string) => {
  const tree = categoryTree(rows);
  const hidden = new Set<string>();
  if (exclude) {
    hidden.add(exclude);
    for (const row of tree) if (row.parentId && hidden.has(row.parentId)) hidden.add(row.id);
  }
  return tree
    .filter((row) => !hidden.has(row.id))
    .map((row) => ({
      value: row.id,
      label: `${" ".repeat(row.depth)}${row.name}${row.active ? "" : " (desativada)"}`,
    }));
};

export type Choice = { id: string; label: string; detail?: string };

/** Pesquisa produtos ou variações e devolve o escolhido. */
export function ProductSearch({
  mode,
  onlySimple,
  exclude = [],
  onPick,
  label,
}: {
  mode: "product" | "variant";
  onlySimple?: boolean;
  exclude?: string[];
  onPick: (choice: Choice) => void;
  label: string;
}) {
  const id = useId();
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const busca = useDebounced(term.trim(), 250);
  const { data } = useAdminQuery("variants", { busca, simples: onlySimple }, { enabled: open });
  const choices = [
    ...new Map(
      (data ?? []).map((row) => {
        const choice: Choice =
          mode === "product"
            ? { id: row.productId, label: row.product }
            : {
                id: row.variantId,
                label: [row.product, row.variant].filter(Boolean).join(" · "),
                detail: [row.sku, `${row.available} disponíveis`].filter(Boolean).join(" · "),
              };
        return [choice.id, choice] as const;
      }),
    ).values(),
  ].filter((choice) => !exclude.includes(choice.id));
  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        value={term}
        autoComplete="off"
        placeholder="Nome, marca ou SKU"
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setTerm(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
          if (event.key === "Escape" && open) {
            event.stopPropagation();
            setOpen(false);
          }
        }}
        className={selectClass}
      />
      {open && data && (
        <ul className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-xl border bg-card p-1 shadow-xl">
          {choices.length ? (
            choices.map((choice) => (
              <li key={choice.id}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(choice);
                    setTerm("");
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted focus:bg-muted"
                >
                  <Plus className="h-4 w-4 shrink-0 text-secondary" />
                  <span className="min-w-0 flex-1 truncate">{choice.label}</span>
                  {choice.detail && (
                    <span className="shrink-0 text-xs text-muted-foreground">{choice.detail}</span>
                  )}
                </button>
              </li>
            ))
          ) : (
            <li className="px-3 py-2 text-sm text-muted-foreground">Nada encontrado.</li>
          )}
        </ul>
      )}
    </div>
  );
}

export const move = <T,>(items: T[], from: number, to: number) => {
  if (to < 0 || to >= items.length) return items;
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

export function MoveButtons({
  index,
  count,
  name,
  onMove,
}: {
  index: number;
  count: number;
  name: string;
  onMove: (to: number) => void;
}) {
  const className =
    "grid h-9 w-9 place-items-center rounded-full hover:bg-muted disabled:opacity-25";
  return (
    <span className="inline-flex">
      <button
        type="button"
        className={className}
        disabled={index === 0}
        aria-label={`Subir ${name}`}
        onClick={() => onMove(index - 1)}
      >
        <ArrowUp className="h-4 w-4" />
      </button>
      <button
        type="button"
        className={className}
        disabled={index === count - 1}
        aria-label={`Descer ${name}`}
        onClick={() => onMove(index + 1)}
      >
        <ArrowDown className="h-4 w-4" />
      </button>
    </span>
  );
}

/** Lista ordenável de itens escolhidos. */
export function ChosenList({
  items,
  onChange,
  empty,
  extra,
}: {
  items: Choice[];
  onChange: (items: Choice[]) => void;
  empty: string;
  extra?: (item: Choice, index: number) => ReactNode;
}) {
  if (!items.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="space-y-1.5">
      {items.map((item, index) => (
        <li
          key={item.id}
          className={cn("flex items-center gap-2 rounded-xl bg-muted/60 py-1 pl-3 pr-1 text-sm")}
        >
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {extra?.(item, index)}
          <MoveButtons
            index={index}
            count={items.length}
            name={item.label}
            onMove={(to) => onChange(move(items, index, to))}
          />
          <button
            type="button"
            aria-label={`Remover ${item.label}`}
            className="grid h-9 w-9 place-items-center rounded-full hover:bg-card hover:text-destructive"
            onClick={() => onChange(items.filter((entry) => entry.id !== item.id))}
          >
            <X className="h-4 w-4" />
          </button>
        </li>
      ))}
    </ul>
  );
}
