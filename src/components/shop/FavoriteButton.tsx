import { useNavigate } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useShopStore } from "@/store/shop-store";

export function FavoriteButton({
  productId,
  name,
  className,
}: {
  productId: string;
  name: string;
  className?: string;
}) {
  const favorites = useShopStore((state) => state.favoriteIds);
  const setFavorites = useShopStore((state) => state.setFavorites);
  const setAuth = useShopStore((state) => state.setAuth);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const saved = favorites.includes(productId);

  const toggle = async () => {
    setBusy(true);
    try {
      const response = await fetch("/api/customer-account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "favorite", productId }),
      });
      if (response.status === 401) {
        setAuth(false);
        await navigate({ to: "/login" });
        return;
      }
      if (!response.ok) return;
      const { favorite } = (await response.json()) as { favorite: boolean };
      const others = useShopStore.getState().favoriteIds.filter((id) => id !== productId);
      setFavorites(favorite ? [...others, productId] : others);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={saved}
      aria-label={saved ? `Remover ${name} dos favoritos` : `Salvar ${name} nos favoritos`}
      onClick={() => void toggle()}
      className={cn(
        "grid h-10 w-10 place-items-center rounded-full bg-card/95 shadow transition hover:scale-105 disabled:opacity-60",
        className,
      )}
    >
      <Heart className={cn("h-5 w-5", saved ? "fill-coral text-coral" : "text-charcoal")} />
    </button>
  );
}
