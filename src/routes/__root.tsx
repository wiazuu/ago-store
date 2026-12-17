import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  type ErrorComponentProps,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { AppearanceStyle } from "../components/AppearanceStyle";
import { CartDrawer } from "../components/shop/CartDrawer";
import { Footer } from "../components/shop/Footer";
import { Header } from "../components/shop/Header";
import { useFreshContent } from "../hooks/use-store-content";
import { absoluteUrl } from "../lib/seo";
import { loadShell } from "../lib/store.functions";
import { useShopStore } from "../store/shop-store";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-8xl text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Página não encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          A página que você procura não existe ou foi movida.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:opacity-90"
          >
            Voltar para a home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Esta página não carregou
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Algo deu errado. Tente novamente ou volte para a home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Tentar novamente
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-full border border-input bg-background px-4 py-2 text-sm font-medium text-foreground"
          >
            Ir para a home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: () => loadShell(),
  staleTime: 60_000,
  head: ({ loaderData }) => {
    const name = loaderData?.appearance.brandName || "agô";
    const title = loaderData?.home.seoTitle || name;
    const description =
      loaderData?.home.seoDescription || loaderData?.appearance.slogan || `Loja oficial ${name}.`;
    const siteUrl = loaderData?.siteUrl ?? "";
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { title },
        { name: "description", content: description },
        { name: "theme-color", content: "#f5a623" },
        { property: "og:site_name", content: name },
        { property: "og:locale", content: "pt_BR" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:image", content: absoluteUrl(siteUrl, "/icon.png") },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      links: [
        { rel: "stylesheet", href: appCss },
        loaderData?.appearance.faviconUrl
          ? { rel: "icon", href: loaderData.appearance.faviconUrl }
          : { rel: "icon", href: "/ago-mark.svg", type: "image/svg+xml" },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Nunito+Sans:opsz,wght@6..12,700;6..12,800;6..12,900;6..12,1000&display=swap",
        },
      ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const { appearance } = Route.useLoaderData();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isAdmin = pathname.startsWith("/central-agons-92x");
  const isAuth = ["/login", "/cadastro", "/esqueci-senha", "/redefinir-senha"].some((path) =>
    pathname.startsWith(path),
  );
  const showChrome = !isAdmin && !isAuth;
  useFreshContent(showChrome);
  useEffect(() => void useShopStore.persist.rehydrate(), []);

  return (
    <QueryClientProvider client={queryClient}>
      <AppearanceStyle appearance={appearance} />
      {showChrome && <Header />}
      <div id="conteudo">
        <Outlet />
      </div>
      {showChrome && <Footer />}
      {showChrome && <CartDrawer />}
    </QueryClientProvider>
  );
}
