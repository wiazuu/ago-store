import type {
  AttributeType,
  HomeProductSource,
  HomeSectionType,
  InventoryMovementType,
} from "@/db/schema-catalog";

export type { AttributeType, HomeProductSource, HomeSectionType, InventoryMovementType };

export type CategoryNode = {
  id: string;
  parentId: string | null;
  slug: string;
  name: string;
  description: string;
  image: string;
  icon: string;
  showInMenu: boolean;
  featured: boolean;
  productCount: number;
  children: CategoryNode[];
};

export type ProductCardData = {
  id: string;
  slug: string;
  name: string;
  type: "simple" | "combo";
  image: string;
  shortDescription: string;
  unit: string;
  brand: string | null;
  category: string | null;
  priceCents: number;
  listPriceCents: number;
  priceVaries: boolean;
  /** Alguma variação está em promoção, mesmo que não seja a do preço mostrado. */
  onSale: boolean;
  variantCount: number;
  variantId: string;
  available: number;
  isNew: boolean;
  featured: boolean;
};

export type SortKey = "relevancia" | "menor-preco" | "maior-preco" | "novidades" | "populares";
export const sortLabels: Record<SortKey, string> = {
  relevancia: "Relevância",
  "menor-preco": "Menor preço",
  "maior-preco": "Maior preço",
  novidades: "Novidades",
  populares: "Mais vendidos",
};

export type CatalogQuery = {
  categoria?: string;
  colecao?: string;
  marca?: string[];
  busca?: string;
  min?: number;
  max?: number;
  disponivel?: boolean;
  oferta?: boolean;
  novidade?: boolean;
  destaque?: boolean;
  atributos?: Record<string, string[]>;
  ordem?: SortKey;
  pagina?: number;
  porPagina?: number;
  ids?: string[];
};

export type CatalogFacets = {
  brands: { slug: string; name: string; count: number }[];
  price: { minCents: number; maxCents: number } | null;
  attributes: {
    slug: string;
    name: string;
    unit: string;
    type: AttributeType;
    values: { value: string; label: string; count: number }[];
  }[];
};

export type CatalogPage = {
  products: ProductCardData[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
};

export type ProductVariantView = {
  id: string;
  name: string;
  sku: string | null;
  image: string;
  priceCents: number;
  listPriceCents: number;
  available: number;
  weightG: number | null;
  volumeMl: number | null;
};

export type ProductDetail = {
  id: string;
  slug: string;
  name: string;
  type: "simple" | "combo";
  image: string;
  images: { url: string; alt: string }[];
  shortDescription: string;
  description: string;
  unit: string;
  maxPerOrder: number | null;
  isNew: boolean;
  featured: boolean;
  tags: string[];
  brand: { name: string; slug: string } | null;
  breadcrumbs: { name: string; slug: string }[];
  details: { label: string; value: string }[];
  variants: ProductVariantView[];
  bundle: { name: string; slug: string; quantity: number }[];
  seoTitle: string;
  seoDescription: string;
  seoImage: string;
  related: ProductCardData[];
  complementary: ProductCardData[];
};

export type HomeSectionView = {
  id: string;
  type: HomeSectionType;
  kicker: string;
  title: string;
  subtitle: string;
  products: ProductCardData[];
  categories: CategoryNode[];
  brands: { name: string; slug: string; logo: string }[];
  link: string | null;
};
