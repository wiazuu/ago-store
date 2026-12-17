import { useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { LoaderCircle, Search } from "lucide-react";
import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { ProductImage } from "@/components/shop/ProductImage";
import { money } from "@/lib/format";
import { loadSuggestions } from "@/lib/store.functions";
import { cn } from "@/lib/utils";

type Option = { key: string; label: string; go: () => void; content: React.ReactNode };

/** Busca com sugestões. Segue o padrão "combobox": setas escolhem, Enter abre, Esc fecha. */
export function SearchBox({
  onDone,
  autoFocus,
  className,
}: {
  onDone?: () => void;
  autoFocus?: boolean;
  className?: string;
}) {
  const id = useId();
  const navigate = useNavigate();
  const [term, setTerm] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(term.trim()), 220);
    return () => clearTimeout(timer);
  }, [term]);

  const { data, isFetching } = useQuery({
    queryKey: ["suggest", search.toLowerCase()],
    queryFn: () => loadSuggestions({ data: { term: search } }),
    enabled: search.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const finish = () => {
    setOpen(false);
    setTerm("");
    setActive(-1);
    onDone?.();
  };
  const searchAll = () => {
    if (!term.trim()) return;
    void navigate({ to: "/produtos", search: { busca: term.trim() } });
    finish();
  };

  const options: Option[] = [
    ...(data?.categories ?? []).map((item) => ({
      key: `c-${item.slug}`,
      label: item.name,
      go: () => void navigate({ to: "/categoria/$slug", params: { slug: item.slug } }),
      content: (
        <>
          <span className="truncate font-semibold">{item.name}</span>
          <span className="ml-auto shrink-0 text-xs text-muted-foreground">Categoria</span>
        </>
      ),
    })),
    ...(data?.brands ?? []).map((item) => ({
      key: `b-${item.slug}`,
      label: item.name,
      go: () => void navigate({ to: "/produtos", search: { marca: item.slug } }),
      content: (
        <>
          <span className="truncate font-semibold">{item.name}</span>
          <span className="ml-auto shrink-0 text-xs text-muted-foreground">Marca</span>
        </>
      ),
    })),
    ...(data?.products ?? []).map((item) => ({
      key: `p-${item.id}`,
      label: item.name,
      go: () => void navigate({ to: "/produto/$slug", params: { slug: item.slug } }),
      content: (
        <>
          <span className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-muted">
            <ProductImage src={item.image} alt="" />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-semibold">{item.name}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {[item.brand, money(item.priceCents)].filter(Boolean).join(" · ")}
            </span>
          </span>
        </>
      ),
    })),
  ];
  const showList = open && search.length >= 2 && Boolean(data);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && showList) {
      event.stopPropagation();
      setOpen(false);
    }
    if (!showList || !options.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (current + step + options.length + 1) % (options.length + 1));
    }
  };
  const selected = active >= 0 && active < options.length ? options[active] : null;

  return (
    <form
      role="search"
      className={cn("relative", className)}
      onSubmit={(event) => {
        event.preventDefault();
        if (selected && showList) {
          selected.go();
          finish();
        } else searchAll();
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <label htmlFor={id} className="sr-only">
        Buscar produtos
      </label>
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        id={id}
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={selected && showList ? `${id}-${active}` : undefined}
        autoComplete="off"
        autoFocus={autoFocus}
        value={term}
        maxLength={100}
        placeholder="Busque por produto, marca ou categoria"
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setTerm(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
        className="h-11 w-full rounded-full border border-border bg-card/75 pl-11 pr-11 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15 [&::-webkit-search-cancel-button]:hidden"
      />
      {isFetching && (
        <LoaderCircle className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      )}
      {showList && (
        <div className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border bg-card p-2 shadow-xl">
          <ul id={`${id}-list`} role="listbox" aria-label="Sugestões">
            {options.map((option, index) => (
              <li
                key={option.key}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === active}
                onMouseEnter={() => setActive(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  option.go();
                  finish();
                }}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm",
                  index === active && "bg-muted",
                )}
              >
                {option.content}
              </li>
            ))}
          </ul>
          {options.length ? (
            <button
              type="submit"
              onMouseEnter={() => setActive(-1)}
              className="mt-1 w-full rounded-xl px-3 py-2.5 text-left text-sm font-bold text-primary-dark hover:bg-muted"
            >
              Ver todos os resultados para “{search}”
            </button>
          ) : (
            <p className="px-3 py-3 text-sm text-muted-foreground" role="status">
              Nada encontrado para “{search}”. Tente outra palavra.
            </p>
          )}
        </div>
      )}
    </form>
  );
}
