import { Link, useNavigate } from "@tanstack/react-router";
import { Archive, ExternalLink, Pencil, Plus, RotateCcw, Star } from "lucide-react";
import { z } from "zod";
import { selectClass } from "@/components/admin/fields";
import { categoryOptions } from "@/components/admin/pickers";
import {
  Badge,
  DataTable,
  EmptyState,
  FilterPills,
  PageHeader,
  Pager,
  QueryState,
  SearchInput,
} from "@/components/admin/ui";
import { ProductImage } from "@/components/shop/ProductImage";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAdminAction, useAdminQuery } from "@/lib/admin-client";
import { money } from "@/lib/format";

const situations = [
  { value: "todos", label: "Todos" },
  { value: "ativos", label: "Ativos" },
  { value: "inativos", label: "Inativos" },
  { value: "promocao", label: "Em promoção" },
  { value: "baixo", label: "Estoque baixo" },
  { value: "esgotados", label: "Esgotados" },
  { value: "arquivados", label: "Arquivados" },
] as const;

export const productListSearch = z.object({
  busca: z.coerce.string().max(100).optional().catch(undefined),
  categoria: z.string().max(80).optional().catch(undefined),
  marca: z.string().max(80).optional().catch(undefined),
  situacao: z
    .enum(["ativos", "inativos", "promocao", "baixo", "esgotados", "arquivados"])
    .optional()
    .catch(undefined),
  pagina: z.number().int().min(1).optional().catch(undefined),
});
type Search = z.infer<typeof productListSearch>;

export function ProductList({ search, combos }: { search: Search; combos?: boolean }) {
  const navigate = useNavigate();
  const query = useAdminQuery("products", {
    busca: search.busca,
    categoria: search.categoria,
    marca: search.marca,
    situacao: combos ? "combos" : search.situacao,
    pagina: search.pagina,
  });
  const categories = useAdminQuery("categories", undefined, { enabled: !combos });
  const brands = useAdminQuery("brands", undefined, { enabled: !combos });
  const flag = useAdminAction("product.flag", { success: "Produto atualizado." });
  const archive = useAdminAction("catalog.archive", { success: "Produto atualizado." });
  const update = (changes: Partial<Search>) =>
    void navigate({
      to: ".",
      search: { ...search, pagina: undefined, ...changes } as never,
      replace: true,
    });
  const filtered = Boolean(search.busca || search.categoria || search.marca || search.situacao);
  const create = (
    <Button asChild>
      <Link
        to="/central-agons-92x/produto/$id"
        params={{ id: "novo" }}
        search={combos ? { tipo: "combo" } : {}}
      >
        <Plus /> {combos ? "Novo combo" : "Novo produto"}
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader
        title={combos ? "Combos" : "Produtos"}
        description={
          combos
            ? "Kits com preço próprio. A quantidade disponível vem do estoque dos produtos que os formam."
            : "Tudo o que a loja vende. As variações, como tamanho ou sabor, ficam dentro de cada produto."
        }
      >
        {create}
      </PageHeader>
      <div className="mb-4 flex flex-wrap gap-3">
        <SearchInput
          value={search.busca ?? ""}
          placeholder="Nome, marca, SKU ou código de barras"
          onSearch={(busca) => update({ busca: busca || undefined })}
        />
        {!combos && (
          <>
            <select
              aria-label="Categoria"
              className={`${selectClass} mt-0 w-auto max-w-60 rounded-full bg-card`}
              value={search.categoria ?? ""}
              onChange={(event) => update({ categoria: event.target.value || undefined })}
            >
              <option value="">Todas as categorias</option>
              {categoryOptions(categories.data ?? []).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Marca"
              className={`${selectClass} mt-0 w-auto max-w-60 rounded-full bg-card`}
              value={search.marca ?? ""}
              onChange={(event) => update({ marca: event.target.value || undefined })}
            >
              <option value="">Todas as marcas</option>
              {brands.data
                ?.filter((brand) => !brand.archived)
                .map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {brand.name}
                  </option>
                ))}
            </select>
          </>
        )}
      </div>
      {!combos && (
        <div className="mb-4">
          <FilterPills
            label="Situação"
            value={search.situacao ?? "todos"}
            options={situations}
            onChange={(value) => update({ situacao: value === "todos" ? undefined : value })}
          />
        </div>
      )}
      <QueryState query={query}>
        {({ products, total, page, pages }) =>
          products.length === 0 ? (
            filtered ? (
              <EmptyState
                title="Nada encontrado com esses filtros"
                action={
                  <Button
                    variant="outline"
                    onClick={() =>
                      update({
                        busca: undefined,
                        categoria: undefined,
                        marca: undefined,
                        situacao: undefined,
                      })
                    }
                  >
                    Limpar filtros
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title={combos ? "Nenhum combo ainda" : "Nenhum produto ainda"}
                action={create}
              />
            )
          ) : (
            <>
              <DataTable
                label={combos ? "Combos" : "Produtos"}
                busy={query.isPlaceholderData}
                head={[
                  "Produto",
                  { label: "Preço", right: true },
                  { label: "Disponível", right: true },
                  "Destaque",
                  "Na loja",
                  "",
                ]}
              >
                {products.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <span className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-muted">
                          <ProductImage src={row.image} alt="" />
                        </span>
                        <div className="min-w-0">
                          <Link
                            to="/central-agons-92x/produto/$id"
                            params={{ id: row.id }}
                            className="font-semibold hover:text-primary-dark"
                          >
                            {row.name}
                          </Link>
                          <div className="text-xs text-muted-foreground">
                            {[
                              row.category ?? "Sem categoria",
                              row.brand,
                              row.variantCount > 1 ? `${row.variantCount} variações` : row.sku,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap text-right">
                      {row.priceCents === null ? (
                        "—"
                      ) : (
                        <>
                          {row.variantCount > 1 && (
                            <span className="text-xs text-muted-foreground">desde </span>
                          )}
                          <strong>{money(row.priceCents)}</strong>
                          {row.listPriceCents !== null && row.listPriceCents > row.priceCents && (
                            <div className="text-xs text-muted-foreground">
                              <s>{money(row.listPriceCents)}</s>
                            </div>
                          )}
                        </>
                      )}
                    </td>
                    <td className="text-right">
                      {row.available <= 0 ? (
                        <Badge tone="bad">Esgotado</Badge>
                      ) : row.low ? (
                        <Badge tone="warn">{row.available} · baixo</Badge>
                      ) : (
                        row.available
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        aria-pressed={row.featured}
                        aria-label={`Destacar ${row.name}`}
                        className="grid h-9 w-9 place-items-center rounded-full hover:bg-muted"
                        onClick={() =>
                          flag.mutate({ id: row.id, field: "featured", value: !row.featured })
                        }
                      >
                        <Star
                          className={`h-4 w-4 ${row.featured ? "fill-primary text-primary" : "text-muted-foreground"}`}
                        />
                      </button>
                    </td>
                    <td>
                      <Switch
                        checked={row.active}
                        aria-label={`${row.name} à venda na loja`}
                        onCheckedChange={(value) =>
                          flag.mutate({ id: row.id, field: "active", value })
                        }
                      />
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <Button asChild size="icon" variant="ghost">
                        <a
                          href={`/produto/${row.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Ver ${row.name} na loja`}
                        >
                          <ExternalLink />
                        </a>
                      </Button>
                      <Button asChild size="icon" variant="ghost">
                        <Link
                          to="/central-agons-92x/produto/$id"
                          params={{ id: row.id }}
                          aria-label={`Editar ${row.name}`}
                        >
                          <Pencil />
                        </Link>
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={
                          search.situacao === "arquivados"
                            ? `Restaurar ${row.name}`
                            : `Arquivar ${row.name}`
                        }
                        onClick={() =>
                          archive.mutate({
                            entity: "product",
                            id: row.id,
                            archived: search.situacao !== "arquivados",
                          })
                        }
                      >
                        {search.situacao === "arquivados" ? <RotateCcw /> : <Archive />}
                      </Button>
                    </td>
                  </tr>
                ))}
              </DataTable>
              <Pager
                page={page}
                pages={pages}
                total={total}
                unit={combos ? ["combo", "combos"] : ["produto", "produtos"]}
                onPage={(pagina) => update({ pagina })}
              />
            </>
          )
        }
      </QueryState>
    </>
  );
}
