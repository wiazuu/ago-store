import { defaultParseSearch, Link } from "@tanstack/react-router";
import type { AnchorHTMLAttributes, ReactNode } from "react";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string;
  children: ReactNode;
};

/** Link para endereços digitados no painel: navega sem recarregar quando é uma página da loja. */
export function SmartLink({ href, children, ...props }: Props) {
  if (!href.startsWith("/") || href.startsWith("//"))
    return (
      <a
        href={href}
        {...(/^https?:/.test(href) ? { target: "_blank", rel: "noreferrer" } : {})}
        {...props}
      >
        {children}
      </a>
    );
  const [, path, search = "", hash = ""] = /^([^?#]*)(\?[^#]*)?(?:#(.*))?$/.exec(href) ?? [];
  return (
    <Link
      to={path as "/"}
      search={defaultParseSearch(search) as never}
      hash={hash || undefined}
      {...props}
    >
      {children}
    </Link>
  );
}
