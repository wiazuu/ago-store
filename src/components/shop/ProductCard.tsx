import { Link } from "@tanstack/react-router";
import { ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FavoriteButton } from "@/components/shop/FavoriteButton";
import { ProductImage } from "@/components/shop/ProductImage";
import type { ProductCardData } from "@/lib/catalog-types";
import { discountPercent, money } from "@/lib/format";
import { useShopStore } from "@/store/shop-store";

const badgeClass = "rounded-full px-2 py-1 text-[9px] font-bold sm:px-3 sm:text-xs";

export function ProductCard({ p }: { p: ProductCardData }) {
  const add = useShopStore((state) => state.add);
  const soldOut = p.available <= 0;
  const discount = discountPercent(p.listPriceCents, p.priceCents);
  const badge = p.isNew
    ? { label: "Novo", className: "bg-secondary text-secondary-foreground" }
    : p.type === "combo"
      ? { label: "Combo", className: "bg-charcoal text-cream" }
      : null;

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border/60 bg-card brand-shadow transition-all duration-300 hover:-translate-y-1 hover:brand-shadow-lg sm:rounded-3xl">
      <div className="relative">
        <Link
          to="/produto/$slug"
          params={{ slug: p.slug }}
          tabIndex={-1}
          aria-hidden
          className="relative block aspect-square overflow-hidden bg-muted"
        >
          <ProductImage
            src={p.image}
            alt=""
            className={`transition-transform duration-500 group-hover:scale-105 ${soldOut ? "opacity-60" : ""}`}
          />
        </Link>
        <div className="pointer-events-none absolute inset-x-2 top-2 flex justify-between gap-1 sm:inset-x-3 sm:top-3">
          <span>
            {badge && <span className={`${badgeClass} ${badge.className}`}>{badge.label}</span>}
          </span>
          {p.onSale && (
            <span className={`${badgeClass} bg-destructive text-destructive-foreground`}>
              {discount > 0 ? `-${discount}%` : "Oferta"}
            </span>
          )}
        </div>
        <FavoriteButton productId={p.id} name={p.name} className="absolute bottom-3 right-3" />
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3 sm:p-5">
        {(p.brand || p.category) && (
          <span className="max-w-full self-start truncate rounded-full bg-muted px-2 py-0.5 text-[9px] uppercase tracking-wider text-muted-foreground sm:text-[10px]">
            {p.brand || p.category}
          </span>
        )}
        <h3 className="font-display text-base leading-tight sm:text-lg">
          <Link
            to="/produto/$slug"
            params={{ slug: p.slug }}
            className="line-clamp-2 text-foreground transition hover:text-primary-dark"
          >
            {p.name}
          </Link>
        </h3>
        {p.shortDescription && (
          <p className="hidden text-sm text-muted-foreground sm:line-clamp-2">
            {p.shortDescription}
          </p>
        )}

        <div className="mt-auto flex flex-col gap-3 pt-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            {discount > 0 && (
              <div className="text-xs text-muted-foreground">
                <span className="sr-only">De </span>
                <s>{money(p.listPriceCents)}</s>
              </div>
            )}
            <div className="font-display text-lg leading-none sm:text-xl">
              {p.priceVaries && (
                <span className="text-xs font-semibold text-muted-foreground">a partir de </span>
              )}
              {money(p.priceCents)}
            </div>
            <div className="mt-1 text-[11px] text-muted-foreground">
              {soldOut ? "Esgotado" : p.available <= 5 ? `Últimas ${p.available} unidades` : " "}
            </div>
          </div>
          {p.variantCount > 1 || soldOut ? (
            <Button asChild size="sm" variant="outline" className="w-full sm:w-auto">
              <Link to="/produto/$slug" params={{ slug: p.slug }} aria-label={`Ver ${p.name}`}>
                {soldOut ? "Ver" : "Escolher"}
              </Link>
            </Button>
          ) : (
            <Button
              size="sm"
              className="w-full shrink-0 sm:h-11 sm:w-11 sm:px-0"
              aria-label={`Adicionar ${p.name} à sacola`}
              onClick={() =>
                add({
                  variantId: p.variantId,
                  productId: p.id,
                  slug: p.slug,
                  name: p.name,
                  variantName: "",
                  image: p.image,
                  priceCents: p.priceCents,
                  maxQty: p.available,
                })
              }
            >
              <ShoppingBag /> <span className="sm:hidden">Adicionar</span>
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({ products }: { products: ProductCardData[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4 lg:gap-6">
      {products.map((product) => (
        <ProductCard key={product.id} p={product} />
      ))}
    </div>
  );
}
