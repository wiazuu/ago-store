import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, ChevronDown, Menu, ShoppingBag, User, X } from "lucide-react";
import { ContentIcon } from "@/components/ContentIcon";
import { BrandLogo } from "@/components/shop/BrandLogo";
import { ProductImage } from "@/components/shop/ProductImage";
import { SearchBox } from "@/components/shop/SearchBox";
import { SidePanel } from "@/components/shop/SidePanel";
import { SmartLink } from "@/components/shop/SmartLink";
import { useStoreContent } from "@/hooks/use-store-content";
import type { CategoryNode } from "@/lib/catalog-types";
import { useCartCount, useShopStore } from "@/store/shop-store";

const inMenu = (nodes: CategoryNode[]) => nodes.filter((node) => node.showInMenu);

export function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const count = useCartCount();
  const openCart = useShopStore((state) => state.openDrawer);
  const customerAuthed = useShopStore((state) => state.authed);
  const { home, categories } = useStoreContent();
  const menu = inMenu(categories);

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/95 backdrop-blur-xl">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-full focus:bg-charcoal focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-cream"
      >
        Pular para o conteúdo
      </a>
      {home.promoBar.active && home.promoBar.text.trim() && (
        <div className="bg-secondary px-4 py-2 text-center text-[11px] font-semibold tracking-wide text-cream sm:text-xs">
          {home.promoBar.link ? (
            <SmartLink href={home.promoBar.link} className="hover:text-primary">
              {home.promoBar.text}
            </SmartLink>
          ) : (
            <span>{home.promoBar.text}</span>
          )}
        </div>
      )}

      <div className="container-page flex h-[72px] items-center gap-2 sm:gap-4">
        <button
          type="button"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-muted lg:hidden"
          onClick={() => setMobileOpen(true)}
          aria-label="Abrir menu"
          aria-expanded={mobileOpen}
        >
          <Menu className="h-5 w-5" />
        </button>

        <Link to="/" className="shrink-0" aria-label="agô — página inicial">
          <BrandLogo compact={false} className="max-sm:[&_.ago-wordmark]:hidden" />
        </Link>

        <SearchBox className="mx-auto hidden w-full max-w-xl md:block" />

        <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
          <Link
            to={customerAuthed ? "/minha-conta" : "/login"}
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-muted hover:text-secondary"
            aria-label="Minha conta"
          >
            <User className="h-5 w-5" />
          </Link>
          <button
            type="button"
            onClick={openCart}
            className="relative flex h-11 w-11 items-center justify-center rounded-full hover:bg-muted hover:text-secondary"
            aria-label={`Sacola com ${count} ${count === 1 ? "item" : "itens"}`}
          >
            <ShoppingBag className="h-5 w-5" />
            {count > 0 && (
              <span className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-extrabold text-charcoal">
                {count}
              </span>
            )}
          </button>
        </div>
      </div>

      <CategoryNav menu={menu} />
      <MobileMenu
        open={mobileOpen}
        onOpenChange={setMobileOpen}
        menu={menu}
        count={count}
        customerAuthed={customerAuthed}
        openCart={openCart}
      />
    </header>
  );
}

const linkClass = "shrink-0 whitespace-nowrap transition-colors hover:text-primary-dark";

function CategoryNav({ menu }: { menu: CategoryNode[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const current = menu.find((node) => node.id === openId);
  const children = current ? inMenu(current.children) : [];

  useEffect(() => {
    if (!openId) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && setOpenId(null);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [openId]);

  return (
    <nav
      className="relative border-t border-border/60 bg-card/80"
      aria-label="Categorias"
      onMouseLeave={() => setOpenId(null)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpenId(null);
      }}
    >
      <ul className="container-page scrollbar-none flex items-center gap-6 overflow-x-auto py-3 text-sm font-medium">
        <li>
          <Link to="/produtos" className={linkClass} onMouseEnter={() => setOpenId(null)}>
            Todos os produtos
          </Link>
        </li>
        {menu.map((node) => {
          const hasChildren = inMenu(node.children).length > 0;
          return (
            <li
              key={node.id}
              className="flex shrink-0 items-center gap-1"
              onMouseEnter={() => setOpenId(hasChildren ? node.id : null)}
            >
              <Link
                to="/categoria/$slug"
                params={{ slug: node.slug }}
                className={`${linkClass} inline-flex items-center gap-1.5`}
                onClick={() => setOpenId(null)}
              >
                {node.icon && <ContentIcon name={node.icon} className="h-4 w-4 text-secondary" />}
                {node.name}
              </Link>
              {hasChildren && (
                <button
                  type="button"
                  className="hidden h-5 w-5 place-items-center rounded-full hover:bg-muted lg:grid"
                  aria-expanded={openId === node.id}
                  aria-controls="submenu-categorias"
                  aria-label={`Subcategorias de ${node.name}`}
                  onClick={() => setOpenId(openId === node.id ? null : node.id)}
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition ${openId === node.id ? "rotate-180" : ""}`}
                  />
                </button>
              )}
            </li>
          );
        })}
        <li>
          <Link
            to="/produtos"
            search={{ oferta: true }}
            className="shrink-0 whitespace-nowrap font-semibold text-primary-dark"
            onMouseEnter={() => setOpenId(null)}
          >
            Ofertas
          </Link>
        </li>
      </ul>

      {current && children.length > 0 && (
        <div
          id="submenu-categorias"
          className="absolute inset-x-0 top-full hidden border-y bg-card shadow-xl lg:block"
        >
          <div className="container-page grid max-h-[60vh] grid-cols-4 gap-x-8 gap-y-6 overflow-y-auto py-8">
            {children.map((child) => (
              <div key={child.id}>
                <Link
                  to="/categoria/$slug"
                  params={{ slug: child.slug }}
                  className="font-bold hover:text-primary-dark"
                  onClick={() => setOpenId(null)}
                >
                  {child.name}
                </Link>
                <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
                  {inMenu(child.children).map((leaf) => (
                    <li key={leaf.id}>
                      <Link
                        to="/categoria/$slug"
                        params={{ slug: leaf.slug }}
                        className="hover:text-primary-dark"
                        onClick={() => setOpenId(null)}
                      >
                        {leaf.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <Link
              to="/categoria/$slug"
              params={{ slug: current.slug }}
              className="col-span-full inline-flex items-center gap-2 border-t pt-4 text-sm font-bold text-primary-dark"
              onClick={() => setOpenId(null)}
            >
              Ver tudo em {current.name} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}
    </nav>
  );
}

function MobileMenu({
  open,
  onOpenChange,
  menu,
  count,
  customerAuthed,
  openCart,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  menu: CategoryNode[];
  count: number;
  customerAuthed: boolean;
  openCart: () => void;
}) {
  const close = () => onOpenChange(false);
  return (
    <SidePanel open={open} onOpenChange={onOpenChange} side="left" label="Menu">
      <div className="flex items-center justify-between border-b bg-card px-5 py-4">
        <Link to="/" onClick={close} aria-label="agô — página inicial">
          <BrandLogo />
        </Link>
        <button
          type="button"
          onClick={close}
          className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-muted"
          aria-label="Fechar menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5">
        <SearchBox onDone={close} className="mb-6" />

        <div className="mb-4">
          <p className="section-kicker">O que você procura</p>
          <h2 className="mt-1 font-display text-2xl">Empório agô</h2>
        </div>

        {menu.length > 0 && (
          <div className="mb-6 grid grid-cols-3 gap-2">
            {menu.slice(0, 3).map((category) => (
              <Link
                key={category.id}
                to="/categoria/$slug"
                params={{ slug: category.slug }}
                onClick={close}
                className="group overflow-hidden rounded-2xl border bg-card shadow-sm"
              >
                <div className="aspect-square overflow-hidden bg-muted">
                  <ProductImage src={category.image} alt="" />
                </div>
                <span className="block min-h-12 px-2 py-2 text-center text-[11px] font-extrabold leading-tight">
                  {category.name}
                </span>
              </Link>
            ))}
          </div>
        )}

        <ul className="divide-y divide-border/70 rounded-2xl border bg-card px-2">
          <li>
            <Link
              to="/produtos"
              onClick={close}
              className="flex min-h-12 items-center justify-between rounded-xl px-3 py-3 text-sm font-bold text-primary-dark hover:bg-muted"
            >
              Todos os produtos <ArrowRight className="h-4 w-4" />
            </Link>
          </li>
          <li>
            <Link
              to="/produtos"
              search={{ oferta: true }}
              onClick={close}
              className="flex min-h-12 items-center justify-between rounded-xl px-3 py-3 text-sm font-bold text-primary-dark hover:bg-muted"
            >
              Ofertas <ArrowRight className="h-4 w-4" />
            </Link>
          </li>
          {menu.map((category) => (
            <MobileCategory key={category.id} node={category} onNavigate={close} />
          ))}
        </ul>

        <div className="mt-6 border-t pt-5">
          <p className="section-kicker mb-3">Sua conta</p>
          <Link
            to={customerAuthed ? "/minha-conta" : "/login"}
            onClick={close}
            className="block rounded-xl px-3 py-3 font-semibold hover:bg-muted"
          >
            {customerAuthed ? "Minha conta" : "Entrar"}
          </Link>
        </div>
      </div>

      <div className="border-t bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => {
            close();
            openCart();
          }}
          className="flex h-13 w-full items-center justify-between rounded-2xl bg-primary px-5 font-extrabold text-primary-foreground shadow-sm active:scale-[.98]"
        >
          <span className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5" /> Ver minha sacola
          </span>
          <span className="rounded-full bg-charcoal/10 px-2.5 py-1 text-xs">{count}</span>
        </button>
      </div>
    </SidePanel>
  );
}

function MobileCategory({ node, onNavigate }: { node: CategoryNode; onNavigate: () => void }) {
  const [open, setOpen] = useState(false);
  const children = inMenu(node.children);
  return (
    <li>
      <div className="flex items-center">
        <Link
          to="/categoria/$slug"
          params={{ slug: node.slug }}
          onClick={onNavigate}
          className="flex min-h-12 flex-1 items-center gap-2 rounded-xl px-3 py-3 text-sm font-bold hover:bg-muted hover:text-secondary"
        >
          {node.icon && <ContentIcon name={node.icon} className="h-4 w-4 text-secondary" />}
          {node.name}
        </Link>
        {children.length > 0 && (
          <button
            type="button"
            className="grid h-11 w-11 place-items-center rounded-full hover:bg-muted"
            aria-expanded={open}
            aria-label={`Subcategorias de ${node.name}`}
            onClick={() => setOpen(!open)}
          >
            <ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
          </button>
        )}
      </div>
      {open && (
        <ul className="mb-2 ml-3 border-l pl-2">
          {children.map((child) => (
            <MobileCategory key={child.id} node={child} onNavigate={onNavigate} />
          ))}
        </ul>
      )}
    </li>
  );
}
