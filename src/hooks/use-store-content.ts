import { useLoaderData, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

/** Conteúdo publicado da loja, carregado uma vez pela rota raiz (igual no servidor e no navegador). */
export const useStoreContent = () => useLoaderData({ from: "__root__" });

const REFRESH_AFTER = 60_000;

/** Ao voltar para a aba depois de um tempo, busca de novo preços, estoque e textos. */
export function useFreshContent(enabled: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!enabled) return;
    let last = Date.now();
    const refresh = () => {
      if (document.visibilityState === "hidden" || Date.now() - last < REFRESH_AFTER) return;
      last = Date.now();
      void router.invalidate();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [enabled, router]);
}
