import { Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { move, MoveButtons } from "@/components/admin/pickers";
import { Button } from "@/components/ui/button";

/** Lista de itens editáveis: adicionar, ordenar e remover. */
export function ItemList<T extends { id: string }>({
  items,
  onChange,
  create,
  addLabel,
  itemLabel,
  children,
}: {
  items: T[];
  onChange: (items: T[]) => void;
  create: () => T;
  addLabel: string;
  itemLabel: string;
  children: (item: T, update: (changes: Partial<T>) => void, index: number) => ReactNode;
}) {
  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <div key={item.id} className="flex items-start gap-2 rounded-2xl border p-4">
          <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
            {children(
              item,
              (changes) =>
                onChange(
                  items.map((entry) => (entry.id === item.id ? { ...entry, ...changes } : entry)),
                ),
              index,
            )}
          </div>
          <div className="flex shrink-0 flex-col items-center sm:flex-row">
            <MoveButtons
              index={index}
              count={items.length}
              name={`${itemLabel} ${index + 1}`}
              onMove={(to) => onChange(move(items, index, to))}
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={`Remover ${itemLabel} ${index + 1}`}
              onClick={() => onChange(items.filter((entry) => entry.id !== item.id))}
            >
              <Trash2 />
            </Button>
          </div>
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => onChange([...items, create()])}
      >
        <Plus /> {addLabel}
      </Button>
    </div>
  );
}
