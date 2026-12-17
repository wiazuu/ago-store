import { Link } from "@tanstack/react-router";
import { ShoppingBag, Tag, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ProductImage } from "@/components/shop/ProductImage";
import { QuantityPicker } from "@/components/shop/QuantityPicker";
import { SidePanel } from "@/components/shop/SidePanel";
import { useCartQuote } from "@/hooks/use-cart-quote";
import { money } from "@/lib/format";
import { useShopStore } from "@/store/shop-store";

export function CartDrawer() {
  const open = useShopStore((state) => state.drawerOpen);
  const close = useShopStore((state) => state.closeDrawer);
  const items = useShopStore((state) => state.items);
  const setQty = useShopStore((state) => state.setQty);
  const remove = useShopStore((state) => state.remove);
  const { quote, isError, isFetching, refetch } = useCartQuote({ enabled: open });

  const unavailable = quote?.unavailable ?? [];
  const blocked =
    unavailable.some((id) => items.some((item) => item.variantId === id)) ||
    (quote?.lines.some((line) => line.problem) ?? false);

  return (
    <SidePanel
      open={open}
      onOpenChange={(value) => !value && close()}
      side="right"
      label="Sua sacola"
    >
      <div className="flex items-center justify-between border-b p-5">
        <h2 className="font-display text-xl">Sua sacola</h2>
        <button
          type="button"
          onClick={close}
          aria-label="Fechar sacola"
          className="grid h-10 w-10 place-items-center rounded-full hover:bg-muted"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-muted">
            <ShoppingBag className="h-8 w-8 text-muted-foreground" />
          </div>
          <div className="font-display text-lg">Sua sacola está vazia</div>
          <p className="text-sm text-muted-foreground">
            Escolha seus produtos e eles aparecem aqui
          </p>
          <Button asChild className="mt-2">
            <Link to="/produtos" onClick={close}>
              Explorar produtos
            </Link>
          </Button>
        </div>
      ) : (
        <>
          <ul className="flex-1 space-y-4 overflow-y-auto p-5">
            {items.map((item) => {
              const problem = unavailable.includes(item.variantId)
                ? "Este item saiu do catálogo."
                : quote?.lines.find((line) => line.variantId === item.variantId)?.problem;
              return (
                <li key={item.variantId} className="flex gap-3">
                  <Link
                    to="/produto/$slug"
                    params={{ slug: item.slug }}
                    onClick={close}
                    tabIndex={-1}
                    aria-hidden
                    className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-muted"
                  >
                    <ProductImage src={item.image} alt="" />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Link
                      to="/produto/$slug"
                      params={{ slug: item.slug }}
                      onClick={close}
                      className="text-sm font-medium leading-tight hover:text-primary-dark"
                    >
                      {item.name}
                    </Link>
                    {item.variantName && (
                      <div className="text-xs text-muted-foreground">{item.variantName}</div>
                    )}
                    <div className="text-sm text-muted-foreground">{money(item.priceCents)}</div>
                    {problem && (
                      <p className="mt-1 text-xs font-semibold text-destructive" role="status">
                        {problem}
                      </p>
                    )}
                    <div className="mt-2 flex items-center justify-between">
                      <QuantityPicker
                        value={item.qty}
                        max={item.maxQty}
                        label={`Quantidade de ${item.name}`}
                        onChange={(qty) => setQty(item.variantId, qty)}
                      />
                      <button
                        type="button"
                        onClick={() => remove(item.variantId)}
                        aria-label={`Remover ${item.name}`}
                        className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="space-y-3 border-t p-5">
            <CouponField
              error={quote?.summary.error ?? null}
              applied={quote?.summary.coupon ?? null}
            />
            <dl className={`space-y-1 text-sm transition ${isFetching ? "opacity-60" : ""}`}>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd>{quote ? money(quote.summary.subtotalCents) : "…"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Entrega ou retirada</dt>
                <dd>Escolha na próxima etapa</dd>
              </div>
              {quote && quote.summary.discountCents > 0 && (
                <div className="flex justify-between text-secondary">
                  <dt>Desconto</dt>
                  <dd>-{money(quote.summary.discountCents)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t pt-2 font-display text-lg">
                <dt>Total</dt>
                <dd>{quote ? money(quote.summary.totalCents) : "…"}</dd>
              </div>
            </dl>
            {isError && (
              <p className="text-xs text-destructive" role="alert">
                Não foi possível conferir os preços.{" "}
                <button
                  type="button"
                  className="font-bold underline"
                  onClick={() => void refetch()}
                >
                  Tentar de novo
                </button>
              </p>
            )}
            {blocked ? (
              <p
                className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive"
                role="status"
              >
                Ajuste os itens marcados para continuar.
              </p>
            ) : (
              <Button asChild className="h-12 w-full text-base">
                <Link to="/checkout" onClick={close}>
                  Finalizar compra
                </Link>
              </Button>
            )}
          </div>
        </>
      )}
    </SidePanel>
  );
}

export function CouponField({ error, applied }: { error: string | null; applied: string | null }) {
  const coupon = useShopStore((state) => state.coupon);
  const setCoupon = useShopStore((state) => state.setCoupon);
  const [value, setValue] = useState(coupon ?? "");
  if (applied)
    return (
      <div className="flex items-center justify-between rounded-full bg-green-soft py-1.5 pl-4 pr-1.5 text-sm text-secondary">
        <span className="flex items-center gap-2 font-semibold">
          <Tag className="h-4 w-4" /> Cupom {applied} aplicado
        </span>
        <button
          type="button"
          aria-label="Remover cupom"
          onClick={() => {
            setCoupon(null);
            setValue("");
          }}
          className="grid h-8 w-8 place-items-center rounded-full hover:bg-card"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setCoupon(value.trim() ? value.trim().toUpperCase() : null);
      }}
    >
      <div className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Cupom de desconto</span>
          <Tag className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={value}
            onChange={(event) => setValue(event.target.value)}
            maxLength={40}
            placeholder="Cupom"
            className="h-11 w-full rounded-full bg-muted pl-9 pr-3 text-sm uppercase outline-none placeholder:normal-case focus:ring-2 focus:ring-primary/40"
          />
        </label>
        <Button type="submit" variant="outline">
          Aplicar
        </Button>
      </div>
      {coupon && error && (
        <p className="mt-2 text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
