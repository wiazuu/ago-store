import type { AppearanceConfig, HomeConfig, InstitutionalContent } from "./types";

// Instalações novas começam sem textos ou informações comerciais inventadas.
// Todo o conteúdo público é criado e publicado pela Central de gestão.
export const homeConfig: HomeConfig = {
  promoBar: { active: false, text: "", link: "" },
  hero: {
    title: "",
    subtitle: "",
    image: "",
    ctaText: "",
    ctaLink: "",
    ctaSecondaryText: "",
    ctaSecondaryLink: "",
  },
  benefits: [],
  midBanner: {
    active: false,
    title: "",
    subtitle: "",
    image: "",
    ctaText: "",
    ctaLink: "",
  },
  howItWorks: [],
  testimonials: [],
  aboutShort: { title: "", text: "", image: "" },
  faq: [],
  seoTitle: "agô",
  seoDescription: "",
};

export const institutional: InstitutionalContent = {
  about: "",
  howItWorks: "",
  deliveryArea: "",
  privacy: "",
  terms: "",
  paymentMethods: "",
  support: { email: "", phone: "", whatsapp: "", hours: "" },
  socials: { instagram: "", facebook: "", tiktok: "", youtube: "" },
};

export const appearance: AppearanceConfig = {
  brandName: "agô",
  slogan: "",
  logoText: "agô",
  primary: "#F5A623",
  secondary: "#2E6B5F",
  background: "#FFF6E6",
  buttonColor: "#F5A623",
  fontDisplay: "Nunito Sans",
  fontSans: "Manrope",
  radius: "0.875",
  buttonStyle: "pill",
};
