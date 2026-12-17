import {
  BadgePercent,
  BarChart3,
  Boxes,
  Building2,
  CalendarDays,
  ClipboardList,
  FileText,
  FolderTree,
  Heart,
  History,
  Home,
  Image,
  Layers3,
  LayoutDashboard,
  Mail,
  Package,
  PackageOpen,
  Palette,
  ShoppingCart,
  SlidersHorizontal,
  Tag,
  Ticket,
  Truck,
  UserCog,
  Users,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import type { AdminArea } from "@/lib/permissions";

const base = "/central-agons-92x" as const;

export type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  areas: AdminArea[] | "owner";
};

export const adminNav: { group: string; items: NavItem[] }[] = [
  {
    group: "",
    items: [{ to: base, label: "Dashboard", icon: LayoutDashboard, areas: ["dashboard"] }],
  },
  {
    group: "Catálogo",
    items: [
      { to: `${base}/produtos`, label: "Produtos", icon: Package, areas: ["catalogo"] },
      { to: `${base}/variacoes`, label: "Variações", icon: Layers3, areas: ["catalogo"] },
      {
        to: `${base}/categorias`,
        label: "Categorias e subcategorias",
        icon: FolderTree,
        areas: ["catalogo"],
      },
      { to: `${base}/marcas`, label: "Marcas", icon: Tag, areas: ["catalogo"] },
      { to: `${base}/atributos`, label: "Atributos", icon: SlidersHorizontal, areas: ["catalogo"] },
      {
        to: `${base}/colecoes`,
        label: "Coleções",
        icon: Boxes,
        areas: ["catalogo", "marketing"],
      },
      { to: `${base}/combos`, label: "Combos", icon: PackageOpen, areas: ["catalogo"] },
    ],
  },
  {
    group: "Estoque",
    items: [
      {
        to: `${base}/estoque`,
        label: "Visão geral e alertas",
        icon: Warehouse,
        areas: ["estoque"],
      },
      {
        to: `${base}/movimentacoes`,
        label: "Entradas, saídas e ajustes",
        icon: ClipboardList,
        areas: ["estoque"],
      },
      { to: `${base}/lotes`, label: "Lotes e validade", icon: CalendarDays, areas: ["estoque"] },
    ],
  },
  {
    group: "Comercial",
    items: [
      { to: `${base}/pedidos`, label: "Pedidos", icon: ShoppingCart, areas: ["pedidos"] },
      { to: `${base}/clientes`, label: "Clientes", icon: Users, areas: ["clientes"] },
      { to: `${base}/fidelidade`, label: "Fidelidade", icon: Heart, areas: ["clientes"] },
      { to: `${base}/cupons`, label: "Cupons", icon: Ticket, areas: ["comercial"] },
      { to: `${base}/promocoes`, label: "Promoções", icon: BadgePercent, areas: ["comercial"] },
      { to: `${base}/relatorios`, label: "Relatórios", icon: BarChart3, areas: ["dashboard"] },
    ],
  },
  {
    group: "Logística",
    items: [
      { to: `${base}/entregas`, label: "Entregas e retiradas", icon: Truck, areas: ["pedidos"] },
      {
        to: `${base}/logistica`,
        label: "Regiões, taxas e prazos",
        icon: SlidersHorizontal,
        areas: ["logistica"],
      },
      { to: `${base}/calendario`, label: "Calendário", icon: CalendarDays, areas: ["logistica"] },
    ],
  },
  {
    group: "Marketing",
    items: [
      { to: `${base}/home`, label: "Página inicial e SEO", icon: Home, areas: ["marketing"] },
      { to: `${base}/banners`, label: "Banners e campanhas", icon: Image, areas: ["marketing"] },
      {
        to: `${base}/conteudo`,
        label: "Conteúdo institucional",
        icon: FileText,
        areas: ["marketing"],
      },
      { to: `${base}/notificacoes`, label: "Notificações", icon: Mail, areas: ["marketing"] },
    ],
  },
  {
    group: "Configurações",
    items: [
      {
        to: `${base}/empresa`,
        label: "Empresa, contato e pagamento",
        icon: Building2,
        areas: ["configuracoes"],
      },
      { to: `${base}/aparencia`, label: "Aparência", icon: Palette, areas: ["configuracoes"] },
      { to: `${base}/usuarios`, label: "Usuários e permissões", icon: UserCog, areas: "owner" },
      { to: `${base}/auditoria`, label: "Auditoria", icon: History, areas: ["configuracoes"] },
    ],
  },
];
