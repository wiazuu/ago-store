import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, LogOut } from "lucide-react";
import { useEffect } from "react";
import { adminNav, type NavItem } from "@/components/admin/navigation";
import { Toaster } from "@/components/ui/sonner";
import { useStoreContent } from "@/hooks/use-store-content";
import { adminCsrf, SESSION_EXPIRED } from "@/lib/admin-client";
import { canAccess, type AdminIdentity } from "@/lib/permissions";

export const Route = createFileRoute("/central-agons-92x")({
  ssr: false,
  head: () => ({
    meta: [{ title: "Central de gestão" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AdminLayout,
});

const base = "/central-agons-92x";
const publicPages = ["entrar", "esqueci-senha", "redefinir-senha"].map((page) => `${base}/${page}`);
type Session = AdminIdentity & { authenticated: boolean; username: string };

function AdminLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return (
    <>
      <Toaster position="top-right" richColors closeButton />
      {publicPages.includes(pathname) ? <Outlet /> : <AdminShell pathname={pathname} />}
    </>
  );
}

const allows = (session: Session, item: NavItem) =>
  item.areas === "owner"
    ? session.role === "owner"
    : item.areas.some((area) => canAccess(session, area));

function AdminShell({ pathname }: { pathname: string }) {
  const { appearance } = useStoreContent();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { data: session, isError } = useQuery({
    queryKey: ["admin-session"],
    queryFn: async () => {
      const response = await fetch("/api/admin-session", { cache: "no-store" });
      if (!response.ok) throw new Error("session");
      return (await response.json()) as Session;
    },
    staleTime: 5 * 60_000,
  });
  const signedOut = session?.authenticated === false;

  useEffect(() => {
    const leave = () => {
      client.removeQueries({ queryKey: ["admin"] });
      client.removeQueries({ queryKey: ["admin-session"] });
      void navigate({ to: "/central-agons-92x/entrar", ignoreBlocker: true });
    };
    if (signedOut) leave();
    window.addEventListener(SESSION_EXPIRED, leave);
    return () => window.removeEventListener(SESSION_EXPIRED, leave);
  }, [client, navigate, signedOut]);

  // Com muitos itens, o da página aberta pode nascer fora da área visível do menu.
  useEffect(() => {
    for (const link of document.querySelectorAll<HTMLElement>(
      'nav[aria-label="Painel"] [aria-current="page"]',
    ))
      link.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname, session]);

  if (isError)
    return (
      <main className="grid min-h-screen place-items-center p-6 text-center">
        <p role="alert">Sem conexão com o servidor. Atualize a página para tentar de novo.</p>
      </main>
    );
  if (!session?.authenticated)
    return (
      <main className="grid min-h-screen place-items-center" aria-busy>
        <LoaderCircle className="h-8 w-8 animate-spin text-primary" />
      </main>
    );

  const groups = adminNav
    .map((group) => ({ ...group, items: group.items.filter((item) => allows(session, item)) }))
    .filter((group) => group.items.length);
  const isActive = (item: NavItem) =>
    item.to === base
      ? pathname === base
      : pathname === item.to || pathname.startsWith(`${item.to}/`);
  const items = groups.flatMap((group) => group.items);
  const current = adminNav.flatMap((group) => group.items).find(isActive);
  const allowed = !current || allows(session, current);

  const logout = async () => {
    await fetch("/api/admin-session", {
      method: "DELETE",
      headers: { "x-csrf-token": adminCsrf.get() },
    }).catch(() => undefined);
    adminCsrf.clear();
    window.location.assign("/");
  };

  return (
    <div className="flex min-h-screen bg-muted/30">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground lg:flex">
        <div className="border-b border-sidebar-border p-6">
          <div className="inline-flex rounded-xl bg-primary px-3 py-1.5 font-display text-2xl text-primary-foreground">
            {appearance.logoText}
          </div>
          <div className="mt-2 text-xs uppercase tracking-wider text-sidebar-foreground/60">
            Central de gestão
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto p-3" aria-label="Painel">
          {groups.map((group) => (
            <div key={group.group} className="mb-4 space-y-0.5">
              {group.group && (
                <div className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-sidebar-foreground/60">
                  {group.group}
                </div>
              )}
              {group.items.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={isActive(item) ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${isActive(item) ? "bg-sidebar-accent-active text-primary" : "hover:bg-sidebar-accent"}`}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <div className="truncate px-3 pb-1 text-xs text-sidebar-foreground/60">
            {session.username}
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-sidebar-accent"
          >
            <LogOut className="h-4 w-4" /> Sair
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b bg-card/95 px-4 py-3 backdrop-blur-xl sm:px-6 lg:py-4">
          <div className="font-display text-lg sm:text-xl">Painel {appearance.brandName}</div>
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <a href="/" target="_blank" rel="noreferrer" className="hover:text-primary-dark">
              Ver loja →
            </a>
            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Sair"
              className="lg:hidden"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>
        <nav
          className="scrollbar-none flex gap-1 overflow-x-auto border-b bg-card px-3 py-2 lg:hidden"
          aria-label="Painel"
        >
          {items.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              aria-current={isActive(item) ? "page" : undefined}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold ${isActive(item) ? "bg-secondary text-secondary-foreground" : "bg-muted text-foreground"}`}
            >
              <item.icon className="h-3.5 w-3.5" />
              {item.label}
            </Link>
          ))}
        </nav>
        <main className="flex-1 p-4 sm:p-6">
          {allowed ? (
            <Outlet />
          ) : (
            <div className="rounded-3xl border border-dashed bg-card p-10 text-center">
              <h1 className="font-display text-2xl">Seu acesso não inclui esta área</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Peça a permissão a quem administra os usuários do painel.
              </p>
              {items[0] && (
                <Link to={items[0].to} className="mt-4 inline-block font-bold text-primary-dark">
                  Ir para {items[0].label} →
                </Link>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
