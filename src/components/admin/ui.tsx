import { useBlocker } from "@tanstack/react-router";
import { AlertTriangle, Inbox, LoaderCircle, Search, X } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ErrorMessage, FormErrors, useDebounced } from "@/components/admin/fields";
import { SidePanel } from "@/components/shop/SidePanel";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { AdminApiError } from "@/lib/admin-client";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl">{title}</h1>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {children && <div className="flex shrink-0 flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Panel({
  title,
  description,
  actions,
  className,
  children,
}: {
  title?: string;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("min-w-0 rounded-2xl bg-card p-5 brand-shadow sm:p-6", className)}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && <h2 className="font-display text-xl">{title}</h2>}
            {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Estados de uma consulta: carregando, erro com nova tentativa, ou o conteúdo. */
export function QueryState<T>({
  query,
  children,
}: {
  query: {
    data: T | undefined;
    error: AdminApiError | null;
    isFetching: boolean;
    refetch: () => unknown;
  };
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined)
    return (
      <>
        {query.error && (
          <p
            role="alert"
            className="mb-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive"
          >
            Não foi possível atualizar. Os dados abaixo podem estar desatualizados.
          </p>
        )}
        {children(query.data)}
      </>
    );
  if (query.error)
    return (
      <div className="rounded-3xl border border-dashed bg-card p-10 text-center" role="alert">
        <AlertTriangle className="mx-auto h-8 w-8 text-coral" />
        <p className="mt-3 font-semibold">{query.error.message}</p>
        <Button variant="outline" className="mt-4" onClick={() => void query.refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  return (
    <div className="grid min-h-48 place-items-center" role="status">
      <LoaderCircle className="h-7 w-7 animate-spin text-primary" />
      <span className="sr-only">Carregando</span>
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-dashed bg-card p-10 text-center">
      <Inbox className="mx-auto h-8 w-8 text-primary" />
      <h3 className="mt-3 font-display text-xl">{title}</h3>
      {children && (
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{children}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const tones = {
  neutral: "bg-muted text-foreground",
  good: "bg-green-soft text-secondary",
  warn: "bg-orange-soft text-charcoal",
  bad: "bg-destructive/10 text-destructive",
};
export const Badge = ({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof tones;
  children: ReactNode;
}) => (
  <span
    className={cn(
      "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold",
      tones[tone],
    )}
  >
    {children}
  </span>
);

/** Tabela com rolagem própria no celular. */
export function DataTable({
  head,
  children,
  busy,
  label,
}: {
  head: (string | { label: string; right?: boolean })[];
  children: ReactNode;
  busy?: boolean;
  label: string;
}) {
  return (
    <div
      className={cn(
        "relative overflow-x-auto rounded-2xl bg-card brand-shadow transition-opacity",
        busy && "opacity-60",
      )}
      aria-busy={busy}
      role="region"
      aria-label={label}
      // Em telas estreitas a tabela rola de lado; assim ela também rola pelo teclado.
      tabIndex={0}
    >
      <table className="w-full min-w-[640px] text-sm" aria-label={label}>
        <thead>
          <tr className="border-b text-left text-xs uppercase tracking-wider text-muted-foreground">
            {head.map((item, index) => {
              const column = typeof item === "string" ? { label: item, right: false } : item;
              return (
                <th
                  key={column.label || index}
                  scope="col"
                  className={cn("px-4 py-3 font-semibold", column.right && "text-right")}
                >
                  {column.label || <span className="sr-only">Ações</span>}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y [&_td]:px-4 [&_td]:py-3 [&_td]:align-middle">{children}</tbody>
      </table>
    </div>
  );
}

export function Pager({
  page,
  pages,
  total,
  unit,
  onPage,
}: {
  page: number;
  pages: number;
  total: number;
  /** Singular e plural: ["pedido", "pedidos"]. */
  unit: [string, string];
  onPage: (page: number) => void;
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
      <span role="status">
        {total.toLocaleString("pt-BR")} {total === 1 ? unit[0] : unit[1]}
      </span>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            Anterior
          </Button>
          <span>
            {page} de {pages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= pages}
            onClick={() => onPage(page + 1)}
          >
            Próxima
          </Button>
        </div>
      )}
    </div>
  );
}

export function SearchInput({
  value,
  onSearch,
  placeholder,
}: {
  value: string;
  onSearch: (value: string) => void;
  placeholder: string;
}) {
  const [text, setText] = useState(value);
  const settled = useDebounced(text);
  useEffect(() => {
    if (settled !== value) onSearch(settled);
    // Só a digitação dispara a busca; mudanças vindas da URL não devem repeti-la.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled]);
  return (
    <div className="relative min-w-56 flex-1">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={text}
        maxLength={100}
        onChange={(event) => setText(event.target.value)}
        className="h-11 w-full rounded-full border border-input bg-card pl-10 pr-4 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/25"
      />
    </div>
  );
}

export function FilterPills<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly { value: T; label: string; count?: number }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div
      className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 py-1"
      role="group"
      aria-label={label}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            "shrink-0 rounded-full px-4 py-2 text-sm font-bold transition",
            option.value === value
              ? "bg-secondary text-secondary-foreground"
              : "bg-card text-foreground hover:bg-muted",
          )}
        >
          {option.label}
          {option.count ? <span className="ml-1.5 opacity-75">{option.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Formulário em painel lateral. Pergunta antes de descartar o que foi digitado. */
export function FormPanel({
  title,
  description,
  onClose,
  onSubmit,
  saving,
  error,
  submitLabel = "Salvar",
  dirty,
  children,
}: {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  onSubmit: () => void;
  saving: boolean;
  error: AdminApiError | null;
  submitLabel?: string;
  dirty: boolean;
  children: ReactNode;
}) {
  const close = () => {
    if (!dirty || window.confirm("Descartar as alterações que ainda não foram salvas?")) onClose();
  };
  return (
    <SidePanel
      open
      onOpenChange={(open) => !open && close()}
      side="right"
      label={title}
      className="max-w-xl"
    >
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <FormErrors error={error}>
          <div className="flex items-start justify-between gap-4 border-b bg-card p-5">
            <div>
              <h2 className="font-display text-xl">{title}</h2>
              {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="Fechar"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-muted"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex-1 space-y-5 overflow-y-auto p-5">{children}</div>
          <div className="space-y-3 border-t bg-card p-4">
            <ErrorMessage />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={close}>
                Cancelar
              </Button>
              <Button disabled={saving}>{saving ? "Salvando..." : submitLabel}</Button>
            </div>
          </div>
        </FormErrors>
      </form>
    </SidePanel>
  );
}

export type Confirmation = {
  title: string;
  description: ReactNode;
  confirm: string;
  destructive?: boolean;
  content?: ReactNode;
  run: () => void;
};
export function ConfirmDialog({
  value,
  onClose,
}: {
  value: Confirmation | null;
  onClose: () => void;
}) {
  return (
    <AlertDialog open={Boolean(value)} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent className="rounded-3xl sm:rounded-3xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display text-2xl">{value?.title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div>{value?.description}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {value?.content}
        <AlertDialogFooter>
          <AlertDialogCancel className="mt-0 h-11 rounded-full px-5 font-bold">
            Voltar
          </AlertDialogCancel>
          <Button
            variant={value?.destructive ? "destructive" : "default"}
            onClick={() => {
              value?.run();
              onClose();
            }}
          >
            {value?.confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Avisa antes de sair da página com alterações não salvas. */
export function useUnsavedWarning(dirty: boolean) {
  useBlocker({
    shouldBlockFn: () =>
      dirty && !window.confirm("Há alterações que ainda não foram salvas. Sair mesmo assim?"),
    enableBeforeUnload: () => dirty,
  });
}

/** Barra de salvar fixa no rodapé das páginas de conteúdo. */
export function SaveBar({
  dirty,
  saving,
  onReset,
  label = "Salvar alterações",
}: {
  dirty: boolean;
  saving: boolean;
  onReset?: () => void;
  label?: string;
}) {
  return (
    <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t bg-card/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <span className="mr-auto text-sm text-muted-foreground" role="status">
          {dirty ? "Há alterações não salvas" : "Tudo salvo"}
        </span>
        {dirty && onReset && (
          <Button type="button" variant="outline" onClick={onReset}>
            Descartar
          </Button>
        )}
        <Button disabled={!dirty || saving}>{saving ? "Salvando..." : label}</Button>
      </div>
    </div>
  );
}

export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
