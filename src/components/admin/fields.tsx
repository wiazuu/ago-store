import { createContext, useContext, useEffect, useId, useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { AdminApiError } from "@/lib/admin-client";
import { cn } from "@/lib/utils";

const ErrorsContext = createContext<AdminApiError | null>(null);

/** Envolve um formulário: destaca os campos recusados pelo servidor e mostra o motivo. */
export function FormErrors({
  error,
  children,
}: {
  error: AdminApiError | null;
  children: ReactNode;
}) {
  return <ErrorsContext.Provider value={error}>{children}</ErrorsContext.Provider>;
}

export function ErrorMessage() {
  const error = useContext(ErrorsContext);
  return error ? (
    <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
      {error.message}
    </p>
  ) : null;
}

const useInvalid = (name?: string) => {
  const error = useContext(ErrorsContext);
  return Boolean(
    name && error?.fields.some((field) => field === name || field.startsWith(`${name}.`)),
  );
};

type Base = { label: string; hint?: ReactNode; name?: string; className?: string };

function Field({
  label,
  hint,
  className,
  children,
  id,
}: Base & { id: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-medium leading-none">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

const invalidClass = "border-destructive ring-1 ring-destructive";

export function TextField({
  value,
  onChange,
  type = "text",
  placeholder,
  maxLength,
  required,
  autoComplete = "off",
  list,
  disabled,
  ...base
}: Base & {
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  maxLength?: number;
  required?: boolean;
  autoComplete?: string;
  list?: string[];
  disabled?: boolean;
}) {
  const id = useId();
  const invalid = useInvalid(base.name);
  return (
    <Field id={id} {...base}>
      <Input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        required={required}
        disabled={disabled}
        autoComplete={autoComplete}
        list={list ? `${id}-list` : undefined}
        aria-invalid={invalid}
        aria-describedby={base.hint ? `${id}-hint` : undefined}
        className={cn(invalid && invalidClass)}
        onChange={(event) => onChange(event.target.value)}
      />
      {list && (
        <datalist id={`${id}-list`}>
          {list.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
      )}
    </Field>
  );
}

export function TextAreaField({
  value,
  onChange,
  rows = 3,
  maxLength,
  placeholder,
  ...base
}: Base & {
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  maxLength?: number;
  placeholder?: string;
}) {
  const id = useId();
  const invalid = useInvalid(base.name);
  return (
    <Field id={id} {...base}>
      <Textarea
        id={id}
        rows={rows}
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-invalid={invalid}
        aria-describedby={base.hint ? `${id}-hint` : undefined}
        className={cn("mt-1.5 rounded-xl bg-background/70", invalid && invalidClass)}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

const parse = (text: string, scale: number) => {
  const clean = text.trim().replace(/[R$\s]/g, "");
  if (!clean) return null;
  const plain = /^-?\d{1,3}(\.\d{3})+$/.test(clean)
    ? clean.replace(/\./g, "")
    : clean.includes(",")
      ? clean.replace(/\./g, "").replace(",", ".")
      : clean;
  const value = Number(plain);
  return Number.isFinite(value) ? Math.round(value * scale) : null;
};

/** Número digitado em português. `scale` guarda o valor inteiro: 100 para centavos. */
export function NumberField({
  value,
  onChange,
  scale = 1,
  prefix,
  suffix,
  required,
  placeholder,
  disabled,
  ...base
}: Base & {
  value: number | null;
  onChange: (value: number | null) => void;
  scale?: number;
  prefix?: string;
  suffix?: string;
  required?: boolean;
  placeholder?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const invalid = useInvalid(base.name);
  const format = (number: number | null) =>
    number === null
      ? ""
      : (number / scale).toLocaleString("pt-BR", {
          minimumFractionDigits: scale === 100 ? 2 : 0,
          maximumFractionDigits: scale === 100 ? 2 : 3,
          useGrouping: false,
        });
  const [text, setText] = useState(() => format(value));
  const shown = parse(text, scale) === value ? text : format(value);
  return (
    <Field id={id} {...base}>
      <div className="relative">
        {prefix && (
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
            {prefix}
          </span>
        )}
        <Input
          id={id}
          inputMode={scale === 1 ? "numeric" : "decimal"}
          value={shown}
          required={required}
          disabled={disabled}
          placeholder={placeholder}
          autoComplete="off"
          aria-invalid={invalid}
          aria-describedby={base.hint ? `${id}-hint` : undefined}
          className={cn(prefix && "pl-10", suffix && "pr-12", invalid && invalidClass)}
          onChange={(event) => {
            const next = event.target.value.replace(/[^\d.,-]/g, "");
            setText(next);
            onChange(parse(next, scale));
          }}
          onBlur={() => setText(format(value))}
        />
        {suffix && (
          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
            {suffix}
          </span>
        )}
      </div>
    </Field>
  );
}

export const MoneyField = (props: Omit<Parameters<typeof NumberField>[0], "scale" | "prefix">) => (
  <NumberField {...props} scale={100} prefix="R$" />
);

export const selectClass =
  "mt-1.5 h-11 w-full rounded-xl border border-input bg-background/70 px-3 text-sm shadow-sm focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 disabled:opacity-50";

export function SelectField<T extends string>({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  ...base
}: Base & {
  value: T | "";
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
  placeholder?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const invalid = useInvalid(base.name);
  return (
    <Field id={id} {...base}>
      <select
        id={id}
        value={value}
        disabled={disabled}
        aria-invalid={invalid}
        aria-describedby={base.hint ? `${id}-hint` : undefined}
        className={cn(selectClass, invalid && invalidClass)}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function SwitchField({
  label,
  hint,
  checked,
  onChange,
  disabled,
  className,
}: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn("flex items-start justify-between gap-4", className)}>
      <div>
        <label htmlFor={id} className="cursor-pointer text-sm font-medium">
          {label}
        </label>
        {hint && (
          <p id={`${id}-hint`} className="mt-0.5 text-xs text-muted-foreground">
            {hint}
          </p>
        )}
      </div>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onCheckedChange={onChange}
      />
    </div>
  );
}

/** Data e hora locais de Manaus, gravadas com fuso. */
export function DateTimeField({
  value,
  onChange,
  ...base
}: Base & { value: string | null; onChange: (value: string | null) => void }) {
  const local = value
    ? new Intl.DateTimeFormat("sv-SE", {
        timeZone: "America/Manaus",
        dateStyle: "short",
        timeStyle: "short",
      })
        .format(new Date(value))
        .replace(" ", "T")
    : "";
  return (
    <TextField
      {...base}
      type="datetime-local"
      value={local}
      onChange={(next) => onChange(next ? `${next.slice(0, 16)}:00-04:00` : null)}
    />
  );
}

/** Espera a digitação parar antes de pesquisar. */
export function useDebounced<T>(value: T, delay = 300) {
  const [current, setCurrent] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setCurrent(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return current;
}
