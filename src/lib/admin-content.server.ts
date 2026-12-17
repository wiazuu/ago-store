import "@tanstack/react-start/server-only";
import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { appearance, homeConfig, institutional } from "@/data/defaults";
import type {
  AppearanceConfig,
  Banner,
  HomeConfig,
  InstitutionalContent,
  SiteContent,
} from "@/data/types";
import { homeSections, siteBanners, siteCoupons } from "@/db/schema";
import { getDatabase, hasDatabase, type Transaction } from "@/db/client.server";
import { readSettings, saveSetting } from "@/lib/settings.server";

/* --------------------------------- leitura -------------------------------- */

const merge = <T extends object>(base: T, saved: unknown): T =>
  saved && typeof saved === "object" ? { ...base, ...(saved as Partial<T>) } : base;

export async function readSiteContent(): Promise<SiteContent> {
  if (!hasDatabase()) {
    if (process.env.NODE_ENV === "production")
      throw new Error("DATABASE_URL é obrigatória em produção.");
    return { home: homeConfig, institutional, appearance, banners: [] };
  }
  const [settings, banners] = await Promise.all([
    readSettings(["home", "institutional", "appearance"]),
    getDatabase()
      .select({ data: siteBanners.data })
      .from(siteBanners)
      .orderBy(asc(siteBanners.sortOrder)),
  ]);
  return {
    home: merge<HomeConfig>(homeConfig, settings.get("home")?.data),
    institutional: merge<InstitutionalContent>(institutional, settings.get("institutional")?.data),
    appearance: merge<AppearanceConfig>(appearance, settings.get("appearance")?.data),
    banners: banners.map((row) => row.data),
  };
}

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Manaus" }).format(new Date());
export function publicBanners(banners: Banner[], day = today()) {
  return banners.filter(
    (banner) =>
      banner.active &&
      (!banner.startDate || banner.startDate <= day) &&
      (!banner.endDate || banner.endDate >= day),
  );
}

/* -------------------------------- validação ------------------------------- */

const text = (max: number) => z.string().max(max).default("");
/** Bloqueia javascript: e outros esquemas perigosos em qualquer link editável. */
export const linkSchema = z
  .string()
  .trim()
  .max(500)
  .default("")
  .refine((value) => !value || /^(https:\/\/|mailto:|tel:|\/(?!\/)|#)/.test(value), {
    message: "Use um endereço da loja (/produtos) ou https://",
  });
const image = z
  .string()
  .trim()
  .max(2000)
  .default("")
  .refine((value) => !value || /^(https:\/\/|\/)/.test(value), "Envie uma imagem ou use https://");
const id = z.string().min(1).max(80);

export const homeSchema = z.object({
  promoBar: z.object({ active: z.boolean(), text: text(160), link: linkSchema }),
  hero: z.object({
    title: text(160),
    subtitle: text(400),
    image,
    ctaText: text(40),
    ctaLink: linkSchema,
    ctaSecondaryText: text(40),
    ctaSecondaryLink: linkSchema,
  }),
  benefits: z
    .array(z.object({ id, icon: text(40), title: text(80), description: text(240) }))
    .max(12),
  midBanner: z.object({
    active: z.boolean(),
    title: text(160),
    subtitle: text(400),
    image,
    ctaText: text(40),
    ctaLink: linkSchema,
  }),
  howItWorks: z
    .array(
      z.object({
        id,
        step: z.number().int().min(0).max(20),
        title: text(80),
        description: text(300),
        icon: text(40),
      }),
    )
    .max(12),
  testimonials: z
    .array(
      z.object({
        id,
        name: text(80),
        role: text(80),
        text: text(600),
        rating: z.number().min(0).max(5),
      }),
    )
    .max(30),
  aboutShort: z.object({ title: text(160), text: text(2000), image }),
  faq: z.array(z.object({ id, question: text(200), answer: text(2000) })).max(40),
  seoTitle: text(120),
  seoDescription: text(300),
});

export const institutionalSchema = z.object({
  about: text(20_000),
  howItWorks: text(20_000),
  deliveryArea: text(20_000),
  privacy: text(60_000),
  terms: text(60_000),
  paymentMethods: text(2000),
  support: z.object({ email: text(160), phone: text(40), whatsapp: text(40), hours: text(160) }),
  socials: z.object({
    instagram: linkSchema,
    facebook: linkSchema,
    tiktok: linkSchema,
    youtube: linkSchema,
  }),
});

const color = z
  .string()
  .trim()
  .max(80)
  .regex(/^[#a-zA-Z0-9 .,%()/-]+$/, "Cor inválida.");
export const appearanceSchema = z.object({
  brandName: text(60),
  slogan: text(160),
  logoText: text(60),
  logoUrl: image.optional(),
  faviconUrl: image.optional(),
  primary: color,
  secondary: color,
  background: color,
  buttonColor: color,
  fontDisplay: z
    .string()
    .max(60)
    .regex(/^[\w -]+$/),
  fontSans: z
    .string()
    .max(60)
    .regex(/^[\w -]+$/),
  radius: z
    .string()
    .max(8)
    .regex(/^[\d.]+$/),
  buttonStyle: z.enum(["rounded", "pill", "square"]),
});

export const bannerSchema = z.object({
  id: id.optional(),
  location: z.enum(["home-hero", "home-mid", "category"]),
  title: z.string().trim().min(2).max(160),
  subtitle: text(400),
  image,
  link: linkSchema,
  ctaText: text(40),
  startDate: z.string().max(10).optional(),
  endDate: z.string().max(10).optional(),
  active: z.boolean(),
  order: z.number().int().min(0).max(999),
});

export const couponSchema = z
  .object({
    id: id.optional(),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,40}$/, "Use letras, números, hífen ou sublinhado."),
    type: z.enum(["percent", "fixed"]),
    value: z.number().positive().max(100_000),
    validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a validade."),
    minSubtotal: z.number().min(0).max(1_000_000),
    usageLimit: z.number().int().min(1).max(1_000_000),
    active: z.boolean(),
  })
  .refine((value) => value.type !== "percent" || value.value <= 100, {
    message: "O desconto não pode passar de 100%.",
    path: ["value"],
  });

/* --------------------------------- gravação ------------------------------- */

export async function saveContent(
  tx: Transaction,
  key: "home" | "institutional" | "appearance",
  data: unknown,
  actorId: string,
) {
  await saveSetting(tx, key, data, actorId);
}

export async function saveBanner(
  tx: Transaction,
  input: z.infer<typeof bannerSchema>,
  actorId: string,
) {
  const data: Banner = { ...input, id: input.id ?? crypto.randomUUID() };
  const values = {
    location: data.location,
    active: data.active,
    sortOrder: data.order,
    data,
    updatedBy: actorId,
    updatedAt: new Date(),
  };
  await tx
    .insert(siteBanners)
    .values({ id: data.id, ...values })
    .onConflictDoUpdate({ target: siteBanners.id, set: values });
  return data;
}

/** "used" é mantido pelo checkout e nunca vem do painel. */
export async function saveCoupon(
  tx: Transaction,
  input: z.infer<typeof couponSchema>,
  actorId: string,
) {
  const couponId = input.id ?? crypto.randomUUID();
  const [current] = await tx
    .select()
    .from(siteCoupons)
    .where(eq(siteCoupons.id, couponId))
    .for("update");
  const data = { ...input, id: couponId, used: Number(current?.data.used ?? 0) };
  const values = {
    code: data.code,
    active: data.active,
    data,
    updatedBy: actorId,
    updatedAt: new Date(),
  };
  if (current) await tx.update(siteCoupons).set(values).where(eq(siteCoupons.id, couponId));
  else await tx.insert(siteCoupons).values({ id: couponId, ...values });
  return data;
}

/* --------------------------- seções da página inicial ---------------------- */

export const homeSectionSchema = z
  .object({
    id: z.string().uuid().optional(),
    type: z.enum([
      "hero",
      "benefits",
      "categories",
      "products",
      "brands",
      "banner",
      "howItWorks",
      "testimonials",
      "about",
      "faq",
      "delivery",
    ]),
    kicker: text(60),
    title: text(120),
    subtitle: text(240),
    source: z
      .enum([
        "featured",
        "new",
        "promo",
        "bestsellers",
        "category",
        "brand",
        "collection",
        "manual",
      ])
      .nullable()
      .default(null),
    sourceId: z.string().max(80).nullable().default(null),
    itemIds: z.array(z.string().max(80)).max(60).default([]),
    itemLimit: z.number().int().min(1).max(24).default(8),
    active: z.boolean(),
  })
  .refine((value) => value.type !== "products" || value.source, {
    message: "Escolha de onde vêm os produtos da seção.",
    path: ["source"],
  });
export const homeSectionsSchema = z.object({ sections: z.array(homeSectionSchema).max(40) });

export async function saveHomeSections(
  tx: Transaction,
  sections: z.infer<typeof homeSectionSchema>[],
) {
  const existing = await tx.select({ id: homeSections.id }).from(homeSections).for("update");
  const keep = new Set(sections.flatMap((section) => section.id ?? []));
  for (const row of existing)
    if (!keep.has(row.id)) await tx.delete(homeSections).where(eq(homeSections.id, row.id));
  for (const [index, { id: sectionId, ...section }] of sections.entries()) {
    const values = { ...section, sortOrder: index + 1, updatedAt: new Date() };
    if (sectionId && existing.some((row) => row.id === sectionId))
      await tx.update(homeSections).set(values).where(eq(homeSections.id, sectionId));
    else await tx.insert(homeSections).values(values);
  }
}

/** Textos publicados que ainda citam o segmento anterior, para a equipe revisar. */
export async function findOutdatedContent() {
  const { rows } = await getDatabase().execute<{ place: string }>(sql`
    with meal as (select 'refei[cç][aãoõ]|marmita|card[aá]pio|assinatura|low ?carb|nutricion'::text as expression)
    select 'Conteúdo institucional: ' || case f.key when 'about' then 'Sobre' when 'howItWorks' then 'Como funciona'
        when 'deliveryArea' then 'Entregas' when 'privacy' then 'Privacidade' when 'terms' then 'Termos'
        else 'Formas de pagamento' end as place
      from site_settings s, jsonb_each_text(s.data) f, meal
      where s.key = 'institutional' and f.key in ('about','howItWorks','deliveryArea','privacy','terms','paymentMethods')
        and f.value ~* meal.expression
    union all select 'Página inicial' from site_settings s, meal where s.key = 'home' and s.data::text ~* meal.expression
    union all select 'Banner: ' || (b.data->>'title') from site_banners b, meal where b.active and b.data::text ~* meal.expression
    union all select 'Categoria: ' || c.name from catalog_categories c, meal
      where c.active and c.archived_at is null and (c.name || c.description || c.seo_text) ~* meal.expression
    union all select 'Produto: ' || p.name from emporium_products p, meal
      where p.active and p.archived_at is null and (p.name || ' ' || p.short_description) ~* 'marmita|card[aá]pio|low ?carb'`);
  return rows.map((row) => row.place).slice(0, 30);
}
