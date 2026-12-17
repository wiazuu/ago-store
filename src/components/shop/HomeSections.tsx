import { Link } from "@tanstack/react-router";
import { Store, Truck } from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { ContentIcon } from "@/components/ContentIcon";
import { Button } from "@/components/ui/button";
import { ProductGrid } from "@/components/shop/ProductCard";
import { ProductImage } from "@/components/shop/ProductImage";
import { SmartLink } from "@/components/shop/SmartLink";
import type { HomeSectionView } from "@/lib/catalog-types";
import { leadTimeLabel, money } from "@/lib/format";
import type { DeliveryInfo, StoreShell } from "@/lib/store.functions";

function Heading({ section, link }: { section: HomeSectionView; link?: string | null }) {
  if (!section.title && !section.kicker) return null;
  return (
    <div className="mb-8 flex items-end justify-between gap-4">
      <div>
        {section.kicker && <p className="section-kicker">{section.kicker}</p>}
        {section.title && (
          <h2 className="mt-1 font-display text-3xl md:text-4xl">{section.title}</h2>
        )}
        {section.subtitle && <p className="mt-2 text-muted-foreground">{section.subtitle}</p>}
      </div>
      {link && (
        <SmartLink
          href={link}
          aria-label={`Ver tudo em ${section.title}`}
          className="shrink-0 text-sm font-semibold text-primary-dark hover:underline"
        >
          Ver tudo →
        </SmartLink>
      )}
    </div>
  );
}

function CenteredHeading({ section, fallback }: { section: HomeSectionView; fallback: string }) {
  return (
    <div className="mb-10 text-center">
      {section.kicker && <p className="section-kicker mb-1">{section.kicker}</p>}
      <h2 className="font-display text-3xl md:text-4xl">{section.title || fallback}</h2>
      {section.subtitle && <p className="mt-2 text-muted-foreground">{section.subtitle}</p>}
    </div>
  );
}

type Slide = {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  actions: { text: string; link: string }[];
};

function Hero({ shell }: { shell: StoreShell }) {
  const { hero } = shell.home;
  const slides: Slide[] = [
    ...(hero.title.trim()
      ? [
          {
            id: "principal",
            title: hero.title,
            subtitle: hero.subtitle,
            image: hero.image,
            actions: [
              { text: hero.ctaText, link: hero.ctaLink },
              { text: hero.ctaSecondaryText, link: hero.ctaSecondaryLink },
            ],
          },
        ]
      : []),
    ...shell.banners
      .filter((banner) => banner.location === "home-hero")
      .map((banner) => ({
        id: banner.id,
        title: banner.title,
        subtitle: banner.subtitle,
        image: banner.image,
        actions: [{ text: banner.ctaText, link: banner.link }],
      })),
  ];
  const [index, setIndex] = useState(0);
  if (!slides.length) return null;
  const slide = slides[index] ?? slides[0];
  return (
    <section className="container-page pt-4 sm:pt-6 lg:pt-10">
      <div className="relative grid overflow-hidden rounded-[2rem] bg-secondary text-cream brand-shadow-lg lg:grid-cols-[1.02fr_.98fr]">
        <div className="relative z-10 flex flex-col justify-center p-7 sm:p-10 lg:min-h-[590px] lg:p-16">
          <h1 className="max-w-2xl whitespace-pre-line font-display text-[2.65rem] leading-[.98] sm:text-6xl lg:text-7xl">
            {slide.title}
          </h1>
          {slide.subtitle && (
            <p className="mt-5 max-w-xl text-base leading-relaxed text-cream/75 sm:text-lg">
              {slide.subtitle}
            </p>
          )}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            {slide.actions
              .filter((action) => action.text && action.link)
              .map((action, position) => (
                <Button
                  key={action.link + action.text}
                  asChild
                  size="lg"
                  variant={position ? "outline" : "default"}
                  className={
                    position
                      ? "w-full border-cream/30 bg-transparent text-cream hover:bg-cream hover:text-charcoal sm:w-auto"
                      : "w-full sm:w-auto"
                  }
                >
                  <SmartLink href={action.link}>{action.text}</SmartLink>
                </Button>
              ))}
          </div>
          {slides.length > 1 && (
            <div className="mt-8 flex gap-1" role="group" aria-label="Destaques">
              {slides.map((item, position) => (
                <button
                  key={item.id}
                  type="button"
                  aria-label={`Destaque ${position + 1}: ${item.title}`}
                  aria-current={item === slide}
                  onClick={() => setIndex(position)}
                  className="grid h-8 place-items-center px-1"
                >
                  <span
                    className={`h-2 rounded-full transition-all ${item === slide ? "w-8 bg-primary" : "w-4 bg-cream/40"}`}
                  />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="relative m-3 min-h-80 overflow-hidden rounded-[1.55rem] sm:m-5 lg:min-h-0">
          <div className="absolute inset-0">
            {slide.image ? (
              <ProductImage src={slide.image} alt="" eager />
            ) : (
              <div className="ago-pattern h-full w-full" />
            )}
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-charcoal/30 via-transparent to-transparent" />
        </div>
        <div className="pointer-events-none absolute -bottom-16 -left-14 h-52 w-52 rounded-full border-[34px] border-primary/15" />
      </div>
    </section>
  );
}

export function WideBanner({
  kicker,
  title,
  subtitle,
  image,
  ctaText,
  link,
}: {
  kicker?: string;
  title: string;
  subtitle: string;
  image: string;
  ctaText: string;
  link: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-[2rem] bg-charcoal text-cream brand-shadow-lg">
      {image && (
        <img
          src={image}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover opacity-40"
        />
      )}
      <div className="relative max-w-2xl p-7 sm:p-12 md:p-16">
        {kicker && <p className="section-kicker text-primary">{kicker}</p>}
        <h2 className="mb-3 font-display text-3xl md:text-5xl">{title}</h2>
        {subtitle && <p className="mb-6 text-cream/80">{subtitle}</p>}
        {ctaText && link && (
          <Button asChild size="lg">
            <SmartLink href={link}>{ctaText}</SmartLink>
          </Button>
        )}
      </div>
    </div>
  );
}

/** Devolve null quando a seção está ligada mas ainda não tem nada para mostrar. */
function renderSection(
  section: HomeSectionView,
  shell: StoreShell,
  delivery: DeliveryInfo,
): ReactNode {
  const { home } = shell;
  switch (section.type) {
    case "hero":
      return home.hero.title.trim() ||
        shell.banners.some((item) => item.location === "home-hero") ? (
        <Hero shell={shell} />
      ) : null;

    case "benefits": {
      const items = home.benefits.filter((item) => item.title.trim());
      if (!items.length) return null;
      return (
        <section className="container-page py-12 sm:py-16">
          <Heading section={section} />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5 md:gap-4">
            {items.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-border/70 bg-card/60 p-4 text-center last:odd:col-span-2 sm:p-5 md:last:odd:col-span-1"
              >
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-green-soft text-secondary">
                  <ContentIcon name={item.icon} className="h-5 w-5" />
                </div>
                <div className="mb-1 text-sm font-bold">{item.title}</div>
                <p className="text-[11px] leading-relaxed text-muted-foreground sm:text-xs">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      );
    }

    case "categories": {
      const items = section.categories.length
        ? section.categories
        : shell.categories.filter((item) => item.showInMenu).slice(0, 6);
      if (!items.length) return null;
      return (
        <section className="container-page py-10 sm:py-14">
          <Heading section={section} link="/produtos" />
          <div className="scrollbar-none -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 lg:grid-cols-6">
            {items.map((category) => (
              <Link
                key={category.id}
                to="/categoria/$slug"
                params={{ slug: category.slug }}
                className="group relative aspect-[3/4] w-[68vw] max-w-64 shrink-0 snap-center overflow-hidden rounded-3xl brand-shadow md:w-auto md:max-w-none"
              >
                <ProductImage
                  src={category.image}
                  alt=""
                  className="absolute inset-0 transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-charcoal/85 via-charcoal/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4 text-cream">
                  <div className="font-display text-xl leading-tight">{category.name}</div>
                  {category.description && (
                    <div className="mt-1 line-clamp-3 text-xs text-cream/75">
                      {category.description}
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </section>
      );
    }

    case "products":
      if (!section.products.length) return null;
      return (
        <section className="container-page py-10 sm:py-14">
          <Heading section={section} link={section.link} />
          <ProductGrid products={section.products} />
        </section>
      );

    case "brands":
      if (!section.brands.length) return null;
      return (
        <section className="container-page py-10 sm:py-14">
          <Heading section={section} />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {section.brands.map((brand) => (
              <Link
                key={brand.slug}
                to="/produtos"
                search={{ marca: brand.slug }}
                className="grid min-h-24 place-items-center rounded-2xl border border-transparent bg-card p-4 text-center font-display text-lg brand-shadow transition hover:border-secondary/20 hover:brand-shadow-lg"
              >
                {brand.logo ? (
                  <img
                    src={brand.logo}
                    alt={brand.name}
                    loading="lazy"
                    className="max-h-16 max-w-full object-contain"
                  />
                ) : (
                  brand.name
                )}
              </Link>
            ))}
          </div>
        </section>
      );

    case "banner": {
      const banners = [
        ...(home.midBanner.active && home.midBanner.title.trim()
          ? [{ ...home.midBanner, id: "meio", link: home.midBanner.ctaLink }]
          : []),
        ...shell.banners.filter((item) => item.location === "home-mid"),
      ];
      if (!banners.length) return null;
      return (
        <section className="container-page space-y-6 py-8 sm:py-12">
          {banners.map((banner) => (
            <WideBanner key={banner.id} kicker={section.kicker} {...banner} />
          ))}
        </section>
      );
    }

    case "howItWorks": {
      const items = home.howItWorks.filter((item) => item.title.trim());
      if (!items.length) return null;
      return (
        <section className="container-page py-12 sm:py-20">
          <CenteredHeading section={section} fallback="Como funciona" />
          <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            {items.map((item, index) => (
              <li
                key={item.id}
                className="relative overflow-hidden rounded-3xl bg-card p-6 text-center brand-shadow"
              >
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary font-display text-xl text-primary-foreground">
                  {item.step || index + 1}
                </div>
                <div className="mb-2">
                  <ContentIcon name={item.icon} className="mx-auto h-6 w-6 text-charcoal" />
                </div>
                <div className="mb-1 font-semibold">{item.title}</div>
                <p className="text-sm text-muted-foreground">{item.description}</p>
              </li>
            ))}
          </ol>
        </section>
      );
    }

    case "testimonials": {
      const items = home.testimonials.filter((item) => item.name.trim() && item.text.trim());
      if (!items.length) return null;
      return (
        <section className="container-page py-12 sm:py-20">
          <CenteredHeading section={section} fallback="Quem compra, conta" />
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {items.map((item) => (
              <figure key={item.id} className="rounded-3xl bg-card p-6 brand-shadow">
                <div
                  className="mb-3 flex gap-0.5 text-primary"
                  role="img"
                  aria-label={`${item.rating} de 5 estrelas`}
                >
                  {"★".repeat(Math.round(item.rating))}
                </div>
                <blockquote className="mb-4 text-sm italic">“{item.text}”</blockquote>
                <figcaption>
                  <div className="text-sm font-semibold">{item.name}</div>
                  <div className="text-xs text-muted-foreground">{item.role}</div>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      );
    }

    case "about":
      if (!home.aboutShort.title.trim() || !home.aboutShort.text.trim()) return null;
      return (
        <section className="container-page py-12 sm:py-20">
          <div className="grid items-center gap-8 md:grid-cols-2 lg:gap-14">
            <div className="aspect-[4/3] overflow-hidden rounded-[2rem] md:aspect-square">
              <ProductImage src={home.aboutShort.image} alt="" />
            </div>
            <div>
              <p className="section-kicker mb-4">{section.kicker || "Nossa história"}</p>
              <h2 className="mb-5 font-display text-3xl leading-tight md:text-5xl">
                {home.aboutShort.title}
              </h2>
              <p className="mb-6 whitespace-pre-line text-muted-foreground">
                {home.aboutShort.text}
              </p>
              <Button asChild variant="outline">
                <Link to="/sobre">Conheça a agô</Link>
              </Button>
            </div>
          </div>
        </section>
      );

    case "faq": {
      const items = home.faq.filter((item) => item.question.trim() && item.answer.trim());
      if (!items.length) return null;
      return (
        <section className="container-page py-12 sm:py-20">
          <div className="mx-auto max-w-3xl">
            <CenteredHeading section={section} fallback="Perguntas frequentes" />
            <Accordion type="single" collapsible className="space-y-2">
              {items.map((item) => (
                <AccordionItem
                  key={item.id}
                  value={item.id}
                  className="rounded-xl border bg-card px-4"
                >
                  <AccordionTrigger className="text-left">{item.question}</AccordionTrigger>
                  <AccordionContent className="whitespace-pre-line text-muted-foreground">
                    {item.answer}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </section>
      );
    }

    case "delivery": {
      if (!delivery.deliveryEnabled && !delivery.pickupEnabled) return null;
      const region = delivery.regions[0];
      return (
        <section className="container-page py-10 sm:py-14">
          <Heading section={section} link="/entregas" />
          <div className="grid gap-4 md:grid-cols-2">
            {delivery.deliveryEnabled && region && (
              <div className="rounded-3xl bg-green-soft p-6 sm:p-8">
                <Truck className="h-8 w-8 text-secondary" />
                <h3 className="mt-4 font-display text-2xl">Entrega agendada</h3>
                <p className="mt-2 text-sm leading-relaxed text-charcoal/75">
                  {region.name} por {region.feeCents ? money(region.feeCents) : "frete grátis"}
                  {delivery.regions.length > 1 ? " e outras regiões" : ""},{" "}
                  {leadTimeLabel(delivery.leadDays)}.
                  {region.freeAboveCents
                    ? ` Grátis em compras acima de ${money(region.freeAboveCents)}.`
                    : ""}
                </p>
              </div>
            )}
            {delivery.pickupEnabled && (
              <div className="rounded-3xl bg-orange-soft p-6 sm:p-8">
                <Store className="h-8 w-8 text-primary-dark" />
                <h3 className="mt-4 font-display text-2xl">Retirada sem taxa</h3>
                <p className="mt-2 text-sm leading-relaxed text-charcoal/75">
                  Escolha a data e o período na finalização da compra.
                  {delivery.pickupAddress ? ` Endereço: ${delivery.pickupAddress}.` : ""}
                </p>
              </div>
            )}
          </div>
        </section>
      );
    }
  }
}

export function HomeSections({
  sections,
  shell,
  delivery,
}: {
  sections: HomeSectionView[];
  shell: StoreShell;
  delivery: DeliveryInfo;
}) {
  const visible = sections.flatMap((section) => {
    const content = renderSection(section, shell, delivery);
    return content ? [{ id: section.id, type: section.type, content }] : [];
  });
  const hasHeadline = visible.some((item) => item.type === "hero");
  const hasCatalog = visible.some((item) =>
    ["hero", "categories", "products", "banner"].includes(item.type),
  );
  return (
    <main>
      {!hasHeadline && hasCatalog && <h1 className="sr-only">{shell.appearance.brandName}</h1>}
      {!hasCatalog && (
        <section className="container-page py-20 text-center sm:py-28">
          <p className="section-kicker">Loja em atualização</p>
          <h1 className="mx-auto mt-2 max-w-2xl font-display text-4xl sm:text-5xl">
            Nosso empório abre em breve.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
            Estamos organizando as prateleiras. Volte logo para conhecer os produtos.
          </p>
        </section>
      )}
      {visible.map((item) => (
        <div key={item.id}>{item.content}</div>
      ))}
    </main>
  );
}
