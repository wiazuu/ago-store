import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { Check, PackageOpen, ShoppingBag, Store, Truck } from "lucide-react";
import { useState } from "react";
import { Breadcrumbs } from "@/components/shop/Breadcrumbs";
import { CatalogPending } from "@/components/shop/Catalog";
import { FavoriteButton } from "@/components/shop/FavoriteButton";
import { ProductGrid } from "@/components/shop/ProductCard";
import { ProductImage } from "@/components/shop/ProductImage";
import { QuantityPicker } from "@/components/shop/QuantityPicker";
import { Button } from "@/components/ui/button";
import type { ProductDetail } from "@/lib/catalog-types";
import { discountPercent, formatVolume, formatWeight, leadTimeLabel, money } from "@/lib/format";
import { absoluteUrl, breadcrumbLd, pageHead } from "@/lib/seo";
import { loadDeliveryInfo, loadProduct, type DeliveryInfo } from "@/lib/store.functions";
import { cn } from "@/lib/utils";
import { useShopStore } from "@/store/shop-store";

export const Route = createFileRoute("/produto/$slug")({
  loader: async ({ params, parentMatchPromise }) => {
    const [product, delivery, parent] = await Promise.all([
      loadProduct({ data: { slug: params.slug } }),
      loadDeliveryInfo(),
      parentMatchPromise,
    ]);
    if (!product) throw notFound();
    return { product, delivery, siteUrl: parent.loaderData?.siteUrl ?? "" };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { product, siteUrl } = loaderData;
    const path = `/produto/${product.slug}`;
    const description = product.seoDescription || product.shortDescription || product.description;
    const url = absoluteUrl(siteUrl, path);
    const images = product.images.map((item) => absoluteUrl(siteUrl, item.url));
    return pageHead({
      title: product.seoTitle || `${product.name} | agô`,
      description: description.slice(0, 300),
      image: product.seoImage || product.image || undefined,
      path,
      siteUrl,
      type: "product",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "Product",
          name: product.name,
          description,
          url,
          ...(images.length ? { image: images } : {}),
          ...(product.brand ? { brand: { "@type": "Brand", name: product.brand.name } } : {}),
          offers: product.variants.map((variant) => ({
            "@type": "Offer",
            url,
            priceCurrency: "BRL",
            price: (variant.priceCents / 100).toFixed(2),
            availability: `https://schema.org/${variant.available > 0 ? "InStock" : "OutOfStock"}`,
            ...(variant.sku ? { sku: variant.sku } : {}),
            ...(variant.name ? { name: `${product.name} ${variant.name}` } : {}),
          })),
        },
        breadcrumbLd(siteUrl, [
          { name: "Início", path: "/" },
          ...product.breadcrumbs.map((item) => ({
            name: item.name,
            path: `/categoria/${item.slug}`,
          })),
          { name: product.name, path },
        ]),
      ],
    });
  },
  pendingComponent: CatalogPending,
  component: ProductPage,
});

function ProductPage() {
  const { product, delivery } = Route.useLoaderData();
  return (
    <main className="container-page py-8">
      <div className="mb-6">
        <Breadcrumbs
          items={[
            ...product.breadcrumbs.map((item) => ({
              name: item.name,
              href: `/categoria/${item.slug}`,
            })),
            { name: product.name },
          ]}
        />
      </div>
      {/* A chave reinicia variação, foto e quantidade ao trocar de produto. */}
      <ProductBuyBox key={product.id} product={product} delivery={delivery} />
      {product.complementary.length > 0 && (
        <section className="mb-14">
          <h2 className="mb-6 font-display text-2xl md:text-3xl">Combina com</h2>
          <ProductGrid products={product.complementary} />
        </section>
      )}
      {product.related.length > 0 && (
        <section>
          <h2 className="mb-6 font-display text-2xl md:text-3xl">Você também vai gostar</h2>
          <ProductGrid products={product.related} />
        </section>
      )}
    </main>
  );
}

function ProductBuyBox({ product, delivery }: { product: ProductDetail; delivery: DeliveryInfo }) {
  const add = useShopStore((state) => state.add);
  const closeDrawer = useShopStore((state) => state.closeDrawer);
  const navigate = useNavigate();
  const [variantId, setVariantId] = useState(
    () => (product.variants.find((item) => item.available > 0) ?? product.variants[0])?.id,
  );
  const [qty, setQty] = useState(1);
  const variant = product.variants.find((item) => item.id === variantId) ?? product.variants[0];

  const photos = [
    ...new Map(
      [
        { url: product.image, alt: product.name },
        ...product.images,
        ...product.variants.map((item) => ({ url: item.image, alt: item.name })),
      ]
        .filter((item) => item.url)
        .map((item) => [item.url, item]),
    ).values(),
  ];
  const [photo, setPhoto] = useState(variant?.image || product.image || photos[0]?.url || "");

  const maxQty = Math.min(variant?.available ?? 0, product.maxPerOrder ?? Infinity);
  const soldOut = maxQty <= 0;
  const discount = variant ? discountPercent(variant.listPriceCents, variant.priceCents) : 0;

  const details = [
    ...(variant?.weightG ? [{ label: "Peso", value: formatWeight(variant.weightG) }] : []),
    ...(variant?.volumeMl ? [{ label: "Volume", value: formatVolume(variant.volumeMl) }] : []),
    ...product.details,
  ];

  const addToCart = () => {
    if (!variant) return;
    add(
      {
        variantId: variant.id,
        productId: product.id,
        slug: product.slug,
        name: product.name,
        variantName: product.variants.length > 1 ? variant.name : "",
        image: variant.image || product.image,
        priceCents: variant.priceCents,
        maxQty,
      },
      qty,
    );
  };

  return (
    <div className="mb-14 grid gap-8 md:grid-cols-2 lg:gap-14">
      <div>
        <div className="relative mb-3 aspect-square overflow-hidden rounded-2xl bg-muted">
          <ProductImage
            src={photo}
            alt={photos.find((item) => item.url === photo)?.alt || product.name}
            eager
          />
          <FavoriteButton
            productId={product.id}
            name={product.name}
            className="absolute right-4 top-4 h-11 w-11"
          />
        </div>
        {photos.length > 1 && (
          <div className="grid grid-cols-5 gap-2" role="group" aria-label="Fotos do produto">
            {photos.map((item, index) => (
              <button
                key={item.url}
                type="button"
                onClick={() => setPhoto(item.url)}
                aria-label={`Ver foto ${index + 1}`}
                aria-current={photo === item.url}
                className={cn(
                  "aspect-square overflow-hidden rounded-xl border-2",
                  photo === item.url ? "border-primary" : "border-transparent",
                )}
              >
                <ProductImage src={item.url} alt="" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {product.brand && (
            <Link
              to="/produtos"
              search={{ marca: product.brand.slug }}
              className="rounded-full bg-green-soft px-3 py-1 text-xs font-bold text-secondary hover:bg-secondary hover:text-cream"
            >
              {product.brand.name}
            </Link>
          )}
          {product.isNew && (
            <span className="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-secondary-foreground">
              Novo
            </span>
          )}
          {product.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wider"
            >
              {tag}
            </span>
          ))}
        </div>
        <h1 className="mb-3 font-display text-3xl leading-tight sm:text-4xl lg:text-5xl">
          {product.name}
        </h1>
        {product.shortDescription && (
          <p className="mb-6 text-muted-foreground">{product.shortDescription}</p>
        )}

        {variant && (
          <div className="mb-6 rounded-2xl bg-orange-soft p-5">
            <div aria-live="polite">
              {discount > 0 && (
                <div className="flex items-center gap-2 text-sm text-charcoal/70">
                  <span>
                    <span className="sr-only">De </span>
                    <s>{money(variant.listPriceCents)}</s>
                  </span>
                  <span className="rounded-full bg-destructive px-2 py-0.5 text-xs font-bold text-destructive-foreground">
                    -{discount}%
                  </span>
                </div>
              )}
              <div className="font-display text-4xl">{money(variant.priceCents)}</div>
              <p
                className={cn(
                  "mt-1 text-sm font-semibold",
                  soldOut ? "text-destructive" : "text-secondary",
                )}
              >
                {soldOut
                  ? "Esgotado no momento"
                  : variant.available <= 5
                    ? `Últimas ${variant.available} unidades`
                    : "Disponível"}
              </p>
            </div>

            {product.variants.length > 1 && (
              <fieldset className="mt-5">
                <legend className="mb-2 text-sm font-semibold">Escolha a opção</legend>
                <div className="flex flex-wrap gap-2">
                  {product.variants.map((item) => (
                    <label
                      key={item.id}
                      className={cn(
                        "relative flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl border-2 bg-card px-4 py-2 text-sm font-semibold transition focus-within:ring-2 focus-within:ring-ring",
                        item.id === variant.id ? "border-primary" : "border-transparent",
                        item.available <= 0 && "text-muted-foreground",
                      )}
                    >
                      <input
                        type="radio"
                        name="variacao"
                        className="sr-only"
                        checked={item.id === variant.id}
                        onChange={() => {
                          setVariantId(item.id);
                          setQty(1);
                          if (item.image) setPhoto(item.image);
                        }}
                      />
                      {item.id === variant.id && <Check className="h-4 w-4 text-primary-dark" />}
                      <span>
                        {item.name}
                        <span className="block text-xs font-normal text-muted-foreground">
                          {item.available > 0 ? money(item.priceCents) : "Esgotado"}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <QuantityPicker
                size="lg"
                value={qty}
                max={Math.max(1, maxQty)}
                label="Quantidade"
                onChange={setQty}
              />
              <Button
                size="lg"
                variant="outline"
                className="min-w-44 flex-1"
                disabled={soldOut}
                onClick={addToCart}
              >
                <ShoppingBag /> Adicionar à sacola
              </Button>
              <Button
                size="lg"
                className="min-w-44 flex-1"
                disabled={soldOut}
                onClick={() => {
                  addToCart();
                  closeDrawer();
                  void navigate({ to: "/checkout" });
                }}
              >
                Comprar agora
              </Button>
            </div>
            {product.maxPerOrder && !soldOut && (
              <p className="mt-3 text-xs text-charcoal/70">
                Limite de {product.maxPerOrder} por compra.
              </p>
            )}
          </div>
        )}

        {(delivery.deliveryEnabled || delivery.pickupEnabled) && (
          <ul className="mb-6 space-y-2 text-sm text-muted-foreground">
            {delivery.deliveryEnabled && delivery.regions[0] && (
              <li className="flex gap-2">
                <Truck className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                <span>
                  Entrega em {delivery.regions[0].name}
                  {delivery.regions.length > 1 ? " e outras regiões" : ""}{" "}
                  {leadTimeLabel(delivery.leadDays)}.{" "}
                  <Link to="/entregas" className="font-semibold text-primary-dark hover:underline">
                    Ver taxas e prazos
                  </Link>
                </span>
              </li>
            )}
            {delivery.pickupEnabled && (
              <li className="flex gap-2">
                <Store className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                <span>Retirada sem taxa</span>
              </li>
            )}
          </ul>
        )}

        <div className="space-y-5 text-sm">
          {product.bundle.length > 0 && (
            <section>
              <h2 className="mb-2 flex items-center gap-2 font-semibold">
                <PackageOpen className="h-4 w-4 text-secondary" /> O que vem no combo
              </h2>
              <ul className="space-y-1 text-muted-foreground">
                {product.bundle.map((item, index) => (
                  <li key={`${item.slug}-${index}`}>
                    {item.quantity}×{" "}
                    <Link
                      to="/produto/$slug"
                      params={{ slug: item.slug }}
                      className="underline-offset-2 hover:text-primary-dark hover:underline"
                    >
                      {item.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {product.description && (
            <section>
              <h2 className="mb-1 font-semibold">Descrição</h2>
              <p className="whitespace-pre-line text-muted-foreground">{product.description}</p>
            </section>
          )}
          {details.length > 0 && (
            <section>
              <h2 className="mb-2 font-semibold">Detalhes</h2>
              <dl className="divide-y border-y">
                {details.map((item) => (
                  <div
                    key={item.label}
                    className="grid grid-cols-[minmax(7rem,2fr)_5fr] gap-3 py-2.5"
                  >
                    <dt className="text-muted-foreground">{item.label}</dt>
                    <dd className="whitespace-pre-line">{item.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
