import { useEffect, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Preço e limite são só a última informação exibida. O servidor recalcula tudo na cotação. */
export interface CartItem {
  variantId: string;
  productId: string;
  slug: string;
  name: string;
  variantName: string;
  image: string;
  priceCents: number;
  maxQty: number;
  qty: number;
}

interface ShopState {
  items: CartItem[];
  drawerOpen: boolean;
  coupon: string | null;
  authed: boolean;
  favoriteIds: string[];
  /** Última tentativa de pagamento enviada à Stripe, para liberar a reserva se houver outra. */
  lastAttemptId: string | null;

  add: (item: Omit<CartItem, "qty">, qty?: number) => void;
  remove: (variantId: string) => void;
  setQty: (variantId: string, qty: number) => void;
  sync: (changes: Partial<CartItem>[]) => void;
  clear: () => void;
  openDrawer: () => void;
  closeDrawer: () => void;
  setCoupon: (code: string | null) => void;
  setAuth: (value: boolean) => void;
  setFavorites: (ids: string[]) => void;
  setLastAttempt: (id: string | null) => void;
}

const clamp = (qty: number, max: number) => Math.max(1, Math.min(qty, Math.max(1, max)));

export const useShopStore = create<ShopState>()(
  persist(
    (set) => ({
      items: [],
      drawerOpen: false,
      coupon: null,
      authed: false,
      favoriteIds: [],
      lastAttemptId: null,
      add: (item, qty = 1) =>
        set((state) => {
          const existing = state.items.find((line) => line.variantId === item.variantId);
          return {
            drawerOpen: true,
            items: existing
              ? state.items.map((line) =>
                  line === existing
                    ? { ...line, ...item, qty: clamp(line.qty + qty, item.maxQty) }
                    : line,
                )
              : [...state.items, { ...item, qty: clamp(qty, item.maxQty) }],
          };
        }),
      remove: (variantId) =>
        set((state) => ({ items: state.items.filter((line) => line.variantId !== variantId) })),
      setQty: (variantId, qty) =>
        set((state) => ({
          items:
            qty <= 0
              ? state.items.filter((line) => line.variantId !== variantId)
              : state.items.map((line) =>
                  line.variantId === variantId ? { ...line, qty: clamp(qty, line.maxQty) } : line,
                ),
        })),
      sync: (changes) =>
        set((state) => ({
          items: state.items.map((line) => ({
            ...line,
            ...changes.find((change) => change.variantId === line.variantId),
          })),
        })),
      clear: () => set({ items: [], coupon: null, lastAttemptId: null }),
      openDrawer: () => set({ drawerOpen: true }),
      closeDrawer: () => set({ drawerOpen: false }),
      setCoupon: (coupon) => set({ coupon }),
      setAuth: (authed) => set({ authed }),
      setFavorites: (favoriteIds) => set({ favoriteIds }),
      setLastAttempt: (lastAttemptId) => set({ lastAttemptId }),
    }),
    {
      name: "ago-shop-v1",
      // O servidor não conhece o carrinho. A raiz chama rehydrate() depois de montar, para o HTML
      // do servidor e o do navegador serem iguais.
      skipHydration: true,
      version: 2,
      partialize: ({ items, coupon, authed, favoriteIds, lastAttemptId }) => ({
        items,
        coupon,
        authed,
        favoriteIds,
        lastAttemptId,
      }),
      // O carrinho antigo guardava refeições e kits, que não existem mais no catálogo.
      migrate: (saved) => ({
        items: [],
        coupon: null,
        authed: Boolean((saved as { authed?: boolean } | undefined)?.authed),
        favoriteIds: [],
        lastAttemptId: null,
      }),
    },
  ),
);

/** false até o carrinho salvo no navegador ser lido. */
export function useCartReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const { persist: storage } = useShopStore;
    setReady(storage.hasHydrated());
    return storage.onFinishHydration(() => setReady(true));
  }, []);
  return ready;
}

export const useCartCount = () =>
  useShopStore((state) => state.items.reduce((sum, line) => sum + line.qty, 0));
