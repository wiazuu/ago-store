export const adminAreas = {
  dashboard: "Dashboard e relatórios",
  catalogo: "Catálogo",
  estoque: "Estoque",
  pedidos: "Pedidos e separação",
  clientes: "Clientes e fidelidade",
  comercial: "Cupons e promoções",
  logistica: "Logística",
  marketing: "Marketing e conteúdo",
  configuracoes: "Configurações",
} as const;

export type AdminArea = keyof typeof adminAreas;
export const adminAreaKeys = Object.keys(adminAreas) as AdminArea[];
export type AdminIdentity = { role: "owner" | "staff"; permissions: string[] };

export const canAccess = (admin: AdminIdentity, area: AdminArea) =>
  admin.role === "owner" || admin.permissions.includes(area);
