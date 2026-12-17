import {
  Apple,
  Award,
  Banana,
  BadgePercent,
  Beef,
  Beer,
  Cake,
  CalendarCheck,
  Candy,
  Cherry,
  Circle,
  Clock,
  Coffee,
  Cookie,
  CreditCard,
  Croissant,
  Droplets,
  Fish,
  Flame,
  Gem,
  Gift,
  Globe,
  Grape,
  HandHeart,
  Heart,
  IceCreamCone,
  Leaf,
  MapPin,
  MessageCircle,
  Milk,
  Nut,
  Package,
  PackageCheck,
  Pizza,
  Salad,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Tag,
  Truck,
  Wheat,
  Wine,
  type LucideIcon,
} from "lucide-react";
import { lazy, Suspense } from "react";

const common: Record<string, [icon: LucideIcon, label: string]> = {
  Truck: [Truck, "Entrega"],
  Store: [Store, "Loja"],
  ShoppingBag: [ShoppingBag, "Sacola"],
  PackageCheck: [PackageCheck, "Pacote conferido"],
  Package: [Package, "Pacote"],
  CalendarCheck: [CalendarCheck, "Agenda"],
  Clock: [Clock, "Relógio"],
  MapPin: [MapPin, "Localização"],
  CreditCard: [CreditCard, "Cartão"],
  ShieldCheck: [ShieldCheck, "Segurança"],
  MessageCircle: [MessageCircle, "Conversa"],
  HandHeart: [HandHeart, "Cuidado"],
  Heart: [Heart, "Coração"],
  Star: [Star, "Estrela"],
  Award: [Award, "Qualidade"],
  Sparkles: [Sparkles, "Brilho"],
  Gem: [Gem, "Seleção"],
  Gift: [Gift, "Presente"],
  BadgePercent: [BadgePercent, "Oferta"],
  Tag: [Tag, "Etiqueta"],
  Globe: [Globe, "Importado"],
  Search: [Search, "Busca"],
  Leaf: [Leaf, "Natural"],
  Wheat: [Wheat, "Grãos e massas"],
  Nut: [Nut, "Castanhas"],
  Droplets: [Droplets, "Molhos e azeites"],
  Flame: [Flame, "Pimenta e temperos"],
  Wine: [Wine, "Vinhos"],
  Beer: [Beer, "Cervejas"],
  Coffee: [Coffee, "Café"],
  Milk: [Milk, "Laticínios"],
  Beef: [Beef, "Carnes"],
  Fish: [Fish, "Peixes"],
  Pizza: [Pizza, "Pizza"],
  Salad: [Salad, "Verduras"],
  Apple: [Apple, "Frutas"],
  Banana: [Banana, "Banana"],
  Cherry: [Cherry, "Cereja"],
  Grape: [Grape, "Uva"],
  Croissant: [Croissant, "Padaria"],
  Cake: [Cake, "Bolos"],
  Cookie: [Cookie, "Biscoitos"],
  Candy: [Candy, "Doces"],
  IceCreamCone: [IceCreamCone, "Sorvetes"],
  Circle: [Circle, "Ponto"],
};

export const iconOptions = Object.entries(common).map(([value, [, label]]) => ({ value, label }));

// Conteúdos antigos podem usar qualquer ícone da biblioteca. Ela só é baixada nesse caso.
const AnyIcon = lazy(() => import("@/components/AnyIcon"));

export function ContentIcon({ name, className }: { name: string; className?: string }) {
  const Icon = common[name]?.[0];
  if (Icon) return <Icon className={className} aria-hidden />;
  const fallback = <Sparkles className={className} aria-hidden />;
  return name ? (
    <Suspense fallback={fallback}>
      <AnyIcon name={name} className={className} />
    </Suspense>
  ) : (
    fallback
  );
}
