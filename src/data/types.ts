export type ID = string;

export interface Banner {
  id: ID;
  location: "home-hero" | "home-mid" | "category";
  title: string;
  subtitle: string;
  image: string;
  link: string;
  ctaText: string;
  startDate?: string;
  endDate?: string;
  active: boolean;
  order: number;
}

export interface Coupon {
  id: ID;
  code: string;
  type: "percent" | "fixed";
  value: number;
  validUntil: string;
  minSubtotal: number;
  usageLimit: number;
  used: number;
  active: boolean;
}

export interface Testimonial {
  id: ID;
  name: string;
  role: string;
  text: string;
  rating: number;
}
export interface FaqItem {
  id: ID;
  question: string;
  answer: string;
}
export interface Benefit {
  id: ID;
  icon: string;
  title: string;
  description: string;
}
export interface HowStep {
  id: ID;
  step: number;
  title: string;
  description: string;
  icon: string;
}

export interface HomeConfig {
  promoBar: { active: boolean; text: string; link: string };
  hero: {
    title: string;
    subtitle: string;
    image: string;
    ctaText: string;
    ctaLink: string;
    ctaSecondaryText: string;
    ctaSecondaryLink: string;
  };
  benefits: Benefit[];
  midBanner: {
    active: boolean;
    title: string;
    subtitle: string;
    image: string;
    ctaText: string;
    ctaLink: string;
  };
  howItWorks: HowStep[];
  testimonials: Testimonial[];
  aboutShort: { title: string; text: string; image: string };
  faq: FaqItem[];
  seoTitle: string;
  seoDescription: string;
}

export interface InstitutionalContent {
  about: string;
  howItWorks: string;
  deliveryArea: string;
  privacy: string;
  terms: string;
  paymentMethods: string;
  support: { email: string; phone: string; whatsapp: string; hours: string };
  socials: { instagram: string; facebook: string; tiktok: string; youtube: string };
}

export interface AppearanceConfig {
  brandName: string;
  slogan: string;
  logoText: string; // rendered word-mark since brand is text-based
  logoUrl?: string;
  faviconUrl?: string;
  primary: string; // oklch string
  secondary: string;
  background: string;
  buttonColor: string;
  fontDisplay: string;
  fontSans: string;
  radius: string; // rem
  buttonStyle: "rounded" | "pill" | "square";
}

export interface SiteContent {
  home: HomeConfig;
  institutional: InstitutionalContent;
  appearance: AppearanceConfig;
  banners: Banner[];
}
