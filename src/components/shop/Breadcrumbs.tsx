import { cn } from "@/lib/utils";
import { SmartLink } from "@/components/shop/SmartLink";

export function Breadcrumbs({
  items,
  inverse,
}: {
  items: { name: string; href?: string }[];
  inverse?: boolean;
}) {
  return (
    <nav aria-label="Você está em">
      <ol
        className={cn(
          "flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs",
          inverse ? "text-cream/80" : "text-muted-foreground",
        )}
      >
        {[{ name: "Início", href: "/" }, ...items].map((item, index, all) => (
          <li key={`${index}-${item.name}`} className="flex items-center gap-1.5">
            {index > 0 && <span aria-hidden>/</span>}
            {item.href && index < all.length - 1 ? (
              <SmartLink
                href={item.href}
                className={inverse ? "hover:text-primary" : "hover:text-primary-dark"}
              >
                {item.name}
              </SmartLink>
            ) : (
              <span aria-current={index === all.length - 1 ? "page" : undefined}>{item.name}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
