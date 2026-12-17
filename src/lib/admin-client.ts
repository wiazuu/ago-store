import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { z } from "zod";
import type { AdminActions, AdminQueries } from "@/lib/admin-actions.server";

/** O mesmo dado depois de passar por JSON: datas chegam como texto. */
export type Json<T> = T extends Date
  ? string
  : T extends readonly (infer U)[]
    ? Json<U>[]
    : T extends object
      ? { [K in keyof T]: Json<T[K]> }
      : T;

type Queries = AdminQueries;
type Actions = AdminActions;
export type QueryInput<N extends keyof Queries> = z.input<Queries[N]["schema"]>;
export type QueryData<N extends keyof Queries> = Json<Awaited<ReturnType<Queries[N]["run"]>>>;
export type ActionInput<N extends keyof Actions> = z.input<Actions[N]["schema"]>;
export type ActionData<N extends keyof Actions> = Json<Awaited<ReturnType<Actions[N]["run"]>>>;

export class AdminApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Caminhos dos campos recusados, como "variants.0.priceCents". */
    readonly fields: string[] = [],
  ) {
    super(message);
  }
}

// O código anti-CSRF vale para todas as abas do painel. Sem a cookie HttpOnly ele não serve a nada.
const CSRF_KEY = "ago-admin-csrf";
export const adminCsrf = {
  get: () => localStorage.getItem(CSRF_KEY) ?? "",
  set: (value: string) => localStorage.setItem(CSRF_KEY, value),
  clear: () => localStorage.removeItem(CSRF_KEY),
};

export const SESSION_EXPIRED = "ago-admin-expired";

async function call(url: string, init?: RequestInit) {
  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store", ...init });
  } catch {
    throw new AdminApiError("Sem conexão com o servidor. Verifique a internet.", 0);
  }
  const payload = (await response.json().catch(() => null)) as {
    data?: unknown;
    error?: string;
    fields?: string[];
  } | null;
  if (response.status === 401) window.dispatchEvent(new Event(SESSION_EXPIRED));
  if (!response.ok)
    throw new AdminApiError(
      payload?.error ?? "Não foi possível concluir. Tente novamente.",
      response.status,
      payload?.fields,
    );
  return payload?.data;
}

export const adminQuery = <N extends keyof Queries>(name: N, filter?: QueryInput<N>) =>
  call(
    `/api/admin?consulta=${name}&filtro=${encodeURIComponent(JSON.stringify(filter ?? {}))}`,
  ) as Promise<QueryData<N>>;

export const adminAction = <N extends keyof Actions>(action: N, input: ActionInput<N>) =>
  call("/api/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-csrf-token": adminCsrf.get() },
    body: JSON.stringify({ action, input }),
  }) as Promise<ActionData<N>>;

export function useAdminQuery<N extends keyof Queries>(
  name: N,
  filter?: QueryInput<N>,
  options: { enabled?: boolean; refetchInterval?: number; keep?: boolean } = {},
) {
  const { keep = true, ...rest } = options;
  return useQuery<QueryData<N>, AdminApiError>({
    queryKey: ["admin", name, filter ?? {}],
    queryFn: () => adminQuery(name, filter),
    placeholderData: keep ? (keepPreviousData as never) : undefined,
    retry: (count, error) => error.status === 0 && count < 2,
    ...rest,
  });
}

/** Grava e atualiza tudo o que está aberto no painel. O erro também fica em `error`. */
export function useAdminAction<N extends keyof Actions>(
  action: N,
  options: {
    success?: string | ((data: ActionData<N>) => string);
    onDone?: (data: ActionData<N>, input: ActionInput<N>) => void;
  } = {},
) {
  const client = useQueryClient();
  return useMutation<ActionData<N>, AdminApiError, ActionInput<N>>({
    mutationFn: (input) => adminAction(action, input),
    onSuccess: (data, input) => {
      void client.invalidateQueries({ queryKey: ["admin"] });
      const { success = "Alterações salvas." } = options;
      toast.success(typeof success === "function" ? success(data) : success);
      options.onDone?.(data, input);
    },
    onError: (error) => toast.error(error.message),
  });
}

export function downloadCsv(name: string, header: string[], rows: (string | number | null)[][]) {
  const cell = (value: string | number | null) => {
    const text = typeof value === "number" ? value.toLocaleString("pt-BR") : String(value ?? "");
    // Um texto que começa com = + - @ seria executado como fórmula pela planilha.
    const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv = [header, ...rows].map((row) => row.map(cell).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: `${name}.csv` });
  link.click();
  URL.revokeObjectURL(url);
}

export const formatDate = (value: string | null | undefined) =>
  !value
    ? "—"
    : /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? value.split("-").reverse().join("/")
      : new Date(value).toLocaleDateString("pt-BR", { timeZone: "America/Manaus" });
export const formatDateTime = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleString("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "America/Manaus",
      })
    : "—";
export const todayKey = (offset = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Manaus" }).format(
    new Date(Date.now() + offset * 86_400_000),
  );
