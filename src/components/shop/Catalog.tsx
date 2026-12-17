import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { SearchX, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Breadcrumbs } from "@/components/shop/Breadcrumbs";
import { WideBanner } from "@/components/shop/HomeSections";
import { ProductCard } from "@/components/shop/ProductCard";
import { ProductImage } from "@/components/shop/ProductImage";
import { SidePanel } from "@/components/shop/SidePanel";
import { useStoreContent } from "@/hooks/use-store-content";
import {
  brandList,
  formatAttributeFilters,
  parseAttributeFilters,
  toggleValue,
  type CatalogSearch,
} from "@/lib/catalog-search";
import {
  sortLabels,
  type CatalogFacets,
  type CatalogPage,
  type CategoryNode,
  type SortKey,
} from "@/lib/catalog-types";
import { brl } from "@/lib/format";
import { cn } from "@/lib/utils";

type Props = {
  title: string;
  description?: string;
  kicker?: string;
  image?: string;
  seoText?: string;
  breadcrumbs: { name: string; href?: string }[];
  subcategories?: CategoryNode[];
  search: CatalogSearch;
  page: CatalogPage;
  facets: CatalogFacets;
};

export function Catalog(props: Props) {
  const { title, search, page, facets, subcategories = [] } = props;
  const { banners } = useStoreContent();
  const navigate = useNavigate();
  const loading = useRouterState({ select: (state) => state.isLoading });
  const [filtersOpen, setFiltersOpen] = useState(false);

  const update = (changes: Partial<CatalogSearch>) =>
    void navigate({
      to: ".",
      search: { ...search, pagina: undefined, ...changes } as never,
      resetScroll: false,
    });
  const clear = () =>
    void navigate({
      to: ".",
      search: { busca: search.busca, ordem: search.ordem } as never,
      resetScroll: false,
    });
  const chips = activeFilters(search, facets, update);
  const filters = <Filters search={search} facets={facets} update={update} />;
  const banner = banners.find((item) => item.location === "category");

  return (
    <main>
      <Hero {...props} />
      <div className="container-page py-8 lg:py-10">
        {subcategories.length > 0 && (
          <nav aria-label="Subcategorias" className="mb-8">
            <ul className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
              {subcategories.map((item) => (
                <li key={item.id} className="shrink-0">
                  <Link
                    to="/categoria/$slug"
                    params={{ slug: item.slug }}
                    className="inline-flex h-11 items-center gap-2 rounded-full border bg-card px-5 text-sm font-semibold transition hover:border-secondary hover:text-secondary"
                  >
                    {item.name}
                    <span className="text-xs font-normal text-muted-foreground">
                      {item.productCount}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {banner && !search.pagina && (
          <div className="mb-8">
            <WideBanner {...banner} />
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[260px_1fr]">
          <aside
            aria-label="Filtros"
            className="hidden max-h-[calc(100vh-9rem)] overflow-y-auto rounded-3xl bg-card p-5 brand-shadow lg:sticky lg:top-32 lg:block lg:self-start"
          >
            {filters}
          </aside>

          <section aria-label={`Produtos: ${title}`} aria-busy={loading}>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground" role="status">
                {page.total === 1 ? "1 produto" : `${page.total} produtos`}
                {search.busca ? ` para “${search.busca}”` : ""}
              </p>
              <div className="flex w-full gap-2 sm:w-auto">
                <button
                  type="button"
                  onClick={() => setFiltersOpen(true)}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full border bg-card px-4 text-sm font-semibold lg:hidden"
                >
                  <SlidersHorizontal className="h-4 w-4" /> Filtros
                  {chips.length > 0 && (
                    <span className="rounded-full bg-primary px-1.5 text-xs">{chips.length}</span>
                  )}
                </button>
                <label className="flex-1 sm:w-56">
                  <span className="sr-only">Ordenar por</span>
                  <select
                    value={search.ordem ?? "relevancia"}
                    onChange={(event) =>
                      update({
                        ordem:
                          event.target.value === "relevancia"
                            ? undefined
                            : (event.target.value as SortKey),
                      })
                    }
                    className="h-11 w-full rounded-full border border-input bg-card px-4 text-sm font-semibold"
                  >
                    {Object.entries(sortLabels).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {chips.length > 0 && (
              <ul className="mb-6 flex flex-wrap gap-2" aria-label="Filtros aplicados">
                {chips.map((chip) => (
                  <li key={chip.key}>
                    <button
                      type="button"
                      onClick={chip.remove}
                      aria-label={`Remover filtro ${chip.label}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-green-soft px-3.5 text-xs font-bold text-secondary hover:bg-secondary hover:text-cream"
                    >
                      {chip.label} <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={clear}
                    className="h-9 px-2 text-xs font-bold text-primary-dark hover:underline"
                  >
                    Limpar filtros
                  </button>
                </li>
              </ul>
            )}

            {page.products.length === 0 ? (
              <div className="rounded-3xl border border-dashed bg-card p-10 text-center">
                <SearchX className="mx-auto h-10 w-10 text-primary" />
                <h2 className="mt-3 font-display text-2xl">
                  {chips.length || search.busca
                    ? "Nenhum produto encontrado"
                    : "Novidades chegando"}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {chips.length
                    ? "Retire um dos filtros para ver mais opções."
                    : search.busca
                      ? "Confira a escrita ou procure por uma palavra mais curta."
                      : "Ainda não há produtos aqui. Veja o restante do empório."}
                </p>
                {chips.length ? (
                  <Button variant="outline" className="mt-5" onClick={clear}>
                    Limpar filtros
                  </Button>
                ) : (
                  <Button asChild variant="outline" className="mt-5">
                    <Link to="/produtos">Ver todos os produtos</Link>
                  </Button>
                )}
              </div>
            ) : (
              <div
                className={cn(
                  "grid grid-cols-2 gap-3 transition-opacity sm:gap-5 xl:grid-cols-3 xl:gap-6",
                  loading && "opacity-50",
                )}
              >
                {page.products.map((product) => (
                  <ProductCard key={product.id} p={product} />
                ))}
              </div>
            )}
            <Pagination page={page.page} pages={page.pages} search={search} />
          </section>
        </div>
      </div>

      {props.seoText && (
        <section className="container-page pb-8">
          <div className="mx-auto max-w-3xl text-sm leading-relaxed text-muted-foreground">
            <h2 className="mb-3 font-display text-2xl text-foreground">{title}</h2>
            <p className="whitespace-pre-line">{props.seoText}</p>
          </div>
        </section>
      )}

      <SidePanel open={filtersOpen} onOpenChange={setFiltersOpen} side="right" label="Filtros">
        <div className="flex items-center justify-between border-b bg-card p-5">
          <h2 className="font-display text-xl">Filtros</h2>
          <button
            type="button"
            onClick={() => setFiltersOpen(false)}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-muted"
            aria-label="Fechar filtros"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{filters}</div>
        <div className="border-t bg-card p-4">
          <Button className="w-full" onClick={() => setFiltersOpen(false)}>
            Ver {page.total === 1 ? "1 produto" : `${page.total} produtos`}
          </Button>
        </div>
      </SidePanel>
    </main>
  );
}

function Hero({ title, description, kicker, image, breadcrumbs }: Props) {
  if (!image)
    return (
      <div className="border-b bg-gradient-to-br from-orange-soft via-background to-green-soft">
        <div className="container-page py-8 sm:py-12">
          <Breadcrumbs items={breadcrumbs} />
          {kicker && <p className="section-kicker mt-4">{kicker}</p>}
          <h1 className="mt-1 max-w-3xl font-display text-4xl leading-tight sm:text-5xl">
            {title}
          </h1>
          {description && <p className="mt-3 max-w-2xl text-muted-foreground">{description}</p>}
        </div>
      </div>
    );
  return (
    <div className="relative h-56 overflow-hidden sm:h-64 md:h-80">
      <div className="absolute inset-0">
        <ProductImage src={image} alt="" eager />
      </div>
      <div className="absolute inset-0 bg-gradient-to-r from-charcoal/80 to-charcoal/30" />
      <div className="container-page relative flex h-full flex-col justify-end pb-8 text-cream">
        <Breadcrumbs items={breadcrumbs} inverse />
        <h1 className="mt-2 font-display text-4xl md:text-6xl">{title}</h1>
        {description && <p className="mt-2 line-clamp-3 max-w-xl">{description}</p>}
      </div>
    </div>
  );
}

type Update = (changes: Partial<CatalogSearch>) => void;

function activeFilters(search: CatalogSearch, facets: CatalogFacets, update: Update) {
  const brands = brandList(search);
  const attributes = parseAttributeFilters(search.filtros);
  return [
    ...brands.map((slug) => ({
      key: `marca-${slug}`,
      label: facets.brands.find((item) => item.slug === slug)?.name ?? slug,
      remove: () => update({ marca: toggleValue(brands, slug).join(",") || undefined }),
    })),
    ...(search.min !== undefined || search.max !== undefined
      ? [
          {
            key: "preco",
            label: [
              search.min !== undefined && `a partir de ${brl(search.min)}`,
              search.max !== undefined && `até ${brl(search.max)}`,
            ]
              .filter(Boolean)
              .join(" "),
            remove: () => update({ min: undefined, max: undefined }),
          },
        ]
      : []),
    ...(search.disponivel
      ? [{ key: "d", label: "Em estoque", remove: () => update({ disponivel: undefined }) }]
      : []),
    ...(search.oferta
      ? [{ key: "o", label: "Em oferta", remove: () => update({ oferta: undefined }) }]
      : []),
    ...(search.novidade
      ? [{ key: "n", label: "Novidades", remove: () => update({ novidade: undefined }) }]
      : []),
    ...Object.entries(attributes).flatMap(([slug, values]) => {
      const attribute = facets.attributes.find((item) => item.slug === slug);
      return values.map((value) => ({
        key: `${slug}-${value}`,
        label: `${attribute?.name ?? slug}: ${attribute?.values.find((item) => item.value === value)?.label ?? value}`,
        remove: () =>
          update({
            filtros: formatAttributeFilters({ ...attributes, [slug]: toggleValue(values, value) }),
          }),
      }));
    }),
  ];
}

function Filters({
  search,
  facets,
  update,
}: {
  search: CatalogSearch;
  facets: CatalogFacets;
  update: Update;
}) {
  const brands = brandList(search);
  const attributes = parseAttributeFilters(search.filtros);
  return (
    <div className="space-y-7">
      <FilterGroup title="Disponibilidade">
        <FilterOption
          label="Em estoque"
          checked={Boolean(search.disponivel)}
          onChange={(value) => update({ disponivel: value || undefined })}
        />
        <FilterOption
          label="Em oferta"
          checked={Boolean(search.oferta)}
          onChange={(value) => update({ oferta: value || undefined })}
        />
        <FilterOption
          label="Novidades"
          checked={Boolean(search.novidade)}
          onChange={(value) => update({ novidade: value || undefined })}
        />
      </FilterGroup>
      <PriceFilter search={search} facets={facets} update={update} />
      {facets.brands.length > 0 && (
        <FilterGroup title="Marca">
          {facets.brands.map((brand) => (
            <FilterOption
              key={brand.slug}
              label={brand.name}
              count={brand.count}
              checked={brands.includes(brand.slug)}
              onChange={() =>
                update({ marca: toggleValue(brands, brand.slug).join(",") || undefined })
              }
            />
          ))}
        </FilterGroup>
      )}
      {facets.attributes
        .filter((attribute) => attribute.values.length)
        .map((attribute) => (
          <FilterGroup key={attribute.slug} title={attribute.name}>
            {attribute.values.map((option) => (
              <FilterOption
                key={option.value}
                label={option.label}
                count={option.count}
                checked={attributes[attribute.slug]?.includes(option.value) ?? false}
                onChange={() =>
                  update({
                    filtros: formatAttributeFilters({
                      ...attributes,
                      [attribute.slug]: toggleValue(attributes[attribute.slug] ?? [], option.value),
                    }),
                  })
                }
              />
            ))}
          </FilterGroup>
        ))}
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </legend>
      <div className="max-h-64 space-y-0.5 overflow-y-auto">{children}</div>
    </fieldset>
  );
}

function FilterOption({
  label,
  count,
  checked,
  onChange,
}: {
  label: string;
  count?: number;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  // A marca aparece no clique; o endereço só muda quando a nova lista chega.
  const [marked, setMarked] = useState(checked);
  useEffect(() => setMarked(checked), [checked]);
  return (
    <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
      <Checkbox
        checked={marked}
        onCheckedChange={(value) => {
          setMarked(value === true);
          onChange(value === true);
        }}
      />
      <span className="flex-1">{label}</span>
      {count !== undefined && <span className="text-xs text-muted-foreground">{count}</span>}
    </label>
  );
}

function PriceFilter({
  search,
  facets,
  update,
}: {
  search: CatalogSearch;
  facets: CatalogFacets;
  update: Update;
}) {
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  useEffect(() => {
    setMin(search.min?.toString() ?? "");
    setMax(search.max?.toString() ?? "");
  }, [search.min, search.max]);
  if (!facets.price && search.min === undefined && search.max === undefined) return null;
  const number = (value: string) => {
    const parsed = Number(value.replace(",", "."));
    return value.trim() && Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
  };
  const field =
    "h-10 w-full min-w-0 rounded-full border border-input bg-background px-3 text-sm outline-none focus:border-primary";
  return (
    <FilterGroup title="Preço">
      <form
        className="flex items-center gap-2 p-0.5"
        onSubmit={(event) => {
          event.preventDefault();
          update({ min: number(min), max: number(max) });
        }}
      >
        <input
          aria-label="Preço mínimo em reais"
          inputMode="decimal"
          placeholder={facets.price ? String(Math.floor(facets.price.minCents / 100)) : "Mín."}
          value={min}
          onChange={(event) => setMin(event.target.value)}
          className={field}
        />
        <span className="text-xs text-muted-foreground">a</span>
        <input
          aria-label="Preço máximo em reais"
          inputMode="decimal"
          placeholder={facets.price ? String(Math.ceil(facets.price.maxCents / 100)) : "Máx."}
          value={max}
          onChange={(event) => setMax(event.target.value)}
          className={field}
        />
        <Button type="submit" size="sm" variant="outline" className="h-10 px-3">
          Filtrar
        </Button>
      </form>
    </FilterGroup>
  );
}

function Pagination({
  page,
  pages,
  search,
}: {
  page: number;
  pages: number;
  search: CatalogSearch;
}) {
  if (pages <= 1) return null;
  const numbers = [...new Set([1, page - 1, page, page + 1, pages])].filter(
    (item) => item >= 1 && item <= pages,
  );
  const link = (target: number) => ({
    to: "." as const,
    search: { ...search, pagina: target === 1 ? undefined : target } as never,
  });
  const base =
    "grid h-11 min-w-11 place-items-center rounded-full border bg-card px-3 text-sm font-bold hover:border-secondary";
  return (
    <nav aria-label="Páginas" className="mt-10 flex flex-wrap items-center justify-center gap-2">
      {page > 1 && (
        <Link {...link(page - 1)} className={base}>
          Anterior
        </Link>
      )}
      {numbers.map((number, index) => (
        <span key={number} className="flex items-center gap-2">
          {index > 0 && number - numbers[index - 1] > 1 && (
            <span className="text-muted-foreground">…</span>
          )}
          <Link
            {...link(number)}
            aria-current={number === page ? "page" : undefined}
            aria-label={`Página ${number}`}
            className={cn(
              base,
              number === page && "border-secondary bg-secondary text-cream hover:bg-secondary",
            )}
          >
            {number}
          </Link>
        </span>
      ))}
      {page < pages && (
        <Link {...link(page + 1)} className={base}>
          Próxima
        </Link>
      )}
    </nav>
  );
}

export function CatalogPending() {
  return (
    <main className="container-page py-12" aria-busy>
      <div className="mb-8 h-10 w-64 animate-pulse rounded-full bg-muted" />
      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4" aria-hidden>
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="aspect-[3/4] animate-pulse rounded-3xl bg-muted" />
        ))}
      </div>
      <span className="sr-only" role="status">
        Carregando produtos
      </span>
    </main>
  );
}
